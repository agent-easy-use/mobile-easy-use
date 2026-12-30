// Xcode dwarfdump prints one DIE per paragraph. Keep offsets as strings for
// subsequent queries; indentation is the parent/child relationship in a DIE tree.
function entries(text) {
  return text.split(/\n\s*\n/).filter(block => /^0x[\da-f]+: +DW_TAG_/m.test(block));
}

function attr(block, key) {
  return block.match(new RegExp('DW_AT_' + key + '\\s+\\((.*)\\)'))?.[1];
}

function quoted(block, key) {
  return attr(block, key)?.match(/"(.+)"/)?.[1];
}

// Discovery only needs the main file of each unit with a line table.
export function* sourceFiles(text) {
  for (const block of entries(text)) {
    if (!block.includes('DW_TAG_compile_unit') || !attr(block, 'stmt_list')) continue;
    const file = quoted(block, 'name');
    if (file) yield file;
  }
}

// Restrict bounds to the function itself. A nested block has its own PC range.
export function parseFunction(text, pc) {
  const blocks = entries(text);
  const unit = blocks.find(block => block.includes('DW_TAG_compile_unit'));
  if (!unit) throw new Error('Missing DWARF compile unit');
  const functions = blocks.filter(block => block.includes('DW_TAG_subprogram'));
  if (functions.length !== 1 || blocks.some(block => block.includes('DW_TAG_inlined_subroutine'))) {
    throw new Error('Cannot identify a single function at this line. Try another executable line.');
  }
  const [fn] = functions;
  const id = fn.match(/^(0x\w+):/m)[1];
  const lowPC = Number(attr(fn, 'low_pc'));
  const highPC = Number(attr(fn, 'high_pc'));
  if (!(lowPC < highPC)) throw new Error('Missing function bounds for ' + id);
  if (!(lowPC <= pc && pc < highPC)) throw new Error('Instruction outside DWARF function at ' + pc);
  const language = attr(unit, 'language')?.replace(/^DW_LANG_/, '').toLowerCase();
  const optimized = unit.includes('DW_AT_APPLE_optimized');
  return { id, language, optimized };
}

function location(block, pc) {
  const expr = attr(block, 'location');
  if (expr) return expr;
  for (const [, lo, hi, ops] of block.matchAll(/\[(0x\w+), (0x\w+)\): (DW_OP_.+)/g)) {
    if (+lo <= pc && pc < +hi) return ops.replace(/\)$/, '');
  }
}

// Encode locations for the SDK's readLocation(). With FP as the frame base:
//   DW_OP_reg0                 → { register: 0 }                    value in X0
//   DW_OP_fbreg -32            → { register: 29, offsets: [-32] }   slot at FP - 32
//   DW_OP_fbreg -32, DW_OP_deref, DW_OP_plus_uconst 8
//                              → { register: 29, offsets: [-32, 8] } slot at *(FP - 32) + 8
// Reject the entire expression if any operation is unsupported.
function storage(expr, frame) {
  if (!expr) return;
  const [first, ...rest] = expr.split(', ');
  const reg = first.match(/^DW_OP_reg(\d+)(?: \w+)?$/);
  if (reg && !rest.length) return { register: +reg[1] };
  const base = first.match(/^DW_OP_breg(\d+) \w+([+-]\d+)$/);
  const relative = first.match(/^DW_OP_fbreg ([+-]?\d+)$/);
  if (!base && !(relative && frame)) return;
  const offsets = [Number(base ? base[2] : relative[1])];
  for (const op of rest) {
    if (op === 'DW_OP_deref') offsets.push(0);
    else if (/^DW_OP_plus_uconst (0x[\da-f]+|\d+)$/.test(op)) offsets[offsets.length - 1] += Number(op.split(' ')[1]);
    else return;
  }
  return { register: Number(base ? base[1] : frame[1]), offsets };
}

// A lexical scope may have one contiguous range or a list of disjoint ranges.
function containsAddress(block, pc) {
  if (Number(attr(block, 'low_pc')) <= pc && pc < Number(attr(block, 'high_pc'))) return true;
  for (const [, start, end] of block.matchAll(/\[(0x\w+), (0x\w+)\)/g)) {
    if (Number(start) <= pc && pc < Number(end)) return true;
  }
  return false;
}

function parseVariable(block, tag, frame, pc, line) {
  const name = quoted(block, 'name');
  const parameter = tag === 'formal_parameter';
  const declaration = Number(attr(block, 'decl_line'));
  if (!name || (!parameter && declaration > line)) return;

  const type = quoted(block, 'type');
  const variable = { type };
  // Keep parameters visible to get() but mark them so prepareWrite() rejects them.
  if (parameter) variable.parameter = true;
  // On the declaration line the initializer may not have run yet. Keep the
  // name to shadow any outer variable, but omit the local's storage location.
  if (parameter || declaration !== line) Object.assign(variable, storage(location(block, pc), frame));
  if (type?.trim().replace(/^const /, '') === 'Swift::structure') {
    variable.typeId = attr(block, 'type').split(' ')[0];
  }
  return { name, variable };
}

export function methodInfo(text, pc, line) {
  const [fn, ...children] = entries(text);
  if (!fn?.includes('DW_TAG_subprogram')) throw new Error('Missing DWARF function');
  const method = quoted(fn, 'name') ?? quoted(fn, 'specification');
  const frame = attr(fn, 'frame_base')?.match(/^DW_OP_reg(\d+)(?: \w+)?$/);
  const variables = Object.create(null);

  // dwarfdump indents descendants. Skip an inactive scope or nested function
  // until the next sibling, without building a separate tree of all DIEs.
  let skipDepth = Infinity;
  for (const block of children) {
    const [, indent, tag] = block.match(/^0x\w+:( +)DW_TAG_(\w+)/m);
    if (indent.length > skipDepth) continue;
    skipDepth = Infinity;
    if (tag === 'lexical_block' && containsAddress(block, pc)) continue;
    if (tag !== 'variable' && tag !== 'formal_parameter') {
      skipDepth = indent.length;
      continue;
    }
    const entry = parseVariable(block, tag, frame, pc, line);
    if (entry) variables[entry.name] = entry.variable;
  }
  return { method, variables };
}

// Swift emits an anonymous structure around Optional<T>. Only unwrap the
// single payload shape we know. Never infer Optional from byte size alone.
export async function optionalType(typeId, query) {
  let blocks = entries(await query(typeId));
  const constant = blocks[0]?.includes('DW_TAG_const_type');
  if (constant) {
    const id = attr(blocks[0], 'type')?.match(/^0x[\da-f]+/i)?.[0];
    if (!id) return;
    blocks = entries(await query(id));
  }
  const [wrapper, member, extra] = blocks;
  if (!wrapper?.includes('DW_TAG_structure_type') || !member?.includes('DW_TAG_member') || extra) return;
  const match = quoted(member, 'type')?.match(/^Swift::\$s\w+SgD<Swift::(String|Bool|U?Int(?:8|16|32|64)?|Float|Double)>$/);
  if (match) return (constant ? 'const ' : '') + 'Swift::' + match[1] + '?';
}
