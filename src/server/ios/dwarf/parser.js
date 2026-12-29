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

export function units(text) {
  return entries(text).map(block => ({
    file: quoted(block, 'name'), table: attr(block, 'stmt_list'),
    language: attr(block, 'language'), optimized: block.includes('DW_AT_APPLE_optimized'),
  })).filter(unit => unit.file && unit.table);
}
