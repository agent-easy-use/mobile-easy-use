export const readers = {
  bool: 'readU8', BOOL: 'readU8', Bool: 'readU8', _Bool: 'readU8',
  Int8: 'readS8', UInt8: 'readU8', char: 'readS8', 'unsigned char': 'readU8',
  Int16: 'readS16', UInt16: 'readU16', short: 'readS16', 'unsigned short': 'readU16',
  Int32: 'readS32', UInt32: 'readU32', int: 'readS32', 'unsigned int': 'readU32',
  Int: 'readS64', Int64: 'readS64', NSInteger: 'readS64', long: 'readS64', 'long long': 'readS64',
  UInt: 'readU64', UInt64: 'readU64', NSUInteger: 'readU64', 'unsigned long': 'readU64',
  'unsigned long long': 'readU64', Float: 'readFloat', float: 'readFloat',
  Double: 'readDouble', double: 'readDouble', CGFloat: 'readDouble',
};

export const isBoolean = kind => ['bool', 'BOOL', 'Bool', '_Bool'].includes(kind);

function encode(kind, format, value) {
  if (isBoolean(kind)) {
    if (typeof value !== 'boolean') throw new TypeError('Expected a boolean for ' + kind);
    return Number(value);
  }
  if (format === 'Float' || format === 'Double') {
    if (!Number.isFinite(value) || (format === 'Float' && !Number.isFinite(Math.fround(value)))) {
      throw new RangeError('Expected a finite ' + kind);
    }
    return value;
  }
  const signed = format[0] === 'S';
  const limit = 2 ** (Number(format.slice(1)) - Number(signed));
  if (!Number.isSafeInteger(value) || value < (signed ? -limit : 0) || value >= limit) {
    throw new RangeError('Expected a safe integer in range for ' + kind);
  }
  return value;
}

// Optional<Bool> uses the spare encoding 2. Integer and floating-point
// payloads use all bit patterns, so their enum tag follows the payload.
function tagOffset(format) {
  if (format === 'Float') return 4;
  if (format === 'Double') return 8;
  return Number(format.slice(1)) / 8;
}

export function optionalIsNil(address, kind) {
  return kind === 'Bool' ? address.readU8() === 2 : address.add(tagOffset(readers[kind].slice(4))).readU8() === 1;
}

// A writable stack slot must be a single constant offset from FP or SP.
// Compute its address on every hit since recursive calls have different frames.
export function stackSlot({ register, offsets }) {
  if (offsets?.length !== 1 || (register !== 29 && register !== 31)) return;
  const base = register === 29 ? 'fp' : 'sp';
  return context => context[base].add(offsets[0]);
}

export function prepareScalarWrite(variable, name, replacement) {
  const { type, register, offsets } = variable;
  const optional = type?.startsWith('Swift::') && type.endsWith('?');
  const slot = stackSlot(variable);
  if (optional && !slot) {
    throw new Error(`Cannot modify '${name}' here. Try another line after initialization.`);
  }
  const kind = (optional ? type.slice(0, -1) : type)?.replace(/^(Swift|ObjectiveC::NSObjCRuntime|ObjectiveC|Darwin|CoreFoundation)::/, '');
  if (!Object.hasOwn(readers, kind)) throw new Error('Unsupported write type for ' + name + ': ' + type);
  const format = readers[kind].slice(4);
  const dynamic = typeof replacement === 'function';
  const convert = value => optional && value === null ? null : encode(kind, format, value);
  const constant = dynamic ? undefined : convert(replacement);
  let store;
  if (slot) {
    store = (context, value) => {
      const address = slot(context);
      if (optional && kind === 'Bool') return address.writeU8(value ?? 2);
      if (value !== null) address['write' + format](value);
      if (optional) address.add(tagOffset(format)).writeU8(value === null ? 1 : 0);
    };
  } else if (!offsets && (register <= 15 || (register >= 19 && register <= 28)) && /^[SU]/.test(format)) {
    // Never write the platform, scratch, frame, link or stack registers.
    store = (context, value) => {
      context['x' + register] = format.endsWith('64') ? ptr(String(value)) : ptr(value >>> 0);
    };
  } else {
    throw new Error(`Cannot modify '${name}' here. Try another line after initialization.`);
  }
  return (context, get) => {
    const value = dynamic ? convert(replacement({ get })) : constant;
    store(context, value);
  };
}
