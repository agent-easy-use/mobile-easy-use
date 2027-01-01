import { readers, isBoolean, optionalIsNil } from './scalar.js';
import { isNilString } from './swift-string.js';
import ObjC from 'frida-objc-bridge';

const registers = { 29: 'fp', 30: 'lr', 31: 'sp' };

// Preserve embedded NULs. An NSString may contain more than one JS call's
// worth of UTF-16 code units.
function stringValue(object) {
  const length = Number(object.length());
  const buffer = Memory.alloc(8192);
  let result = '';
  for (let i = 0; i < length; i += 4096) {
    const n = Math.min(length - i, 4096);
    object.getCharacters_range_(buffer, [i, n]);
    result += String.fromCharCode(...new Uint16Array(buffer.readByteArray(n * 2)));
  }
  return result;
}

let bridge;
function swiftString(address) {
  // arm64 Swift.String occupies two words. Let Foundation interpret them,
  // including small/heap/bridged representations, and balance its +1 return.
  bridge ??= new NativeFunction(Module.getGlobalExportByName(
    '$sSS10FoundationE19_bridgeToObjectiveCSo8NSStringCyF'), 'pointer', ['pointer', 'pointer']);
  const ns = new ObjC.Object(bridge(address.readPointer(), address.add(8).readPointer()));
  try { return stringValue(ns); }
  finally { ns.release(); }
}

function objectValue(pointer) {
  if (pointer.isNull()) return null;
  const object = new ObjC.Object(pointer);
  if (object.isKindOfClass_(ObjC.classes.NSString)) return stringValue(object);
  // ObjC.Object is a borrowed reference. Keep captures usable after the
  // native frame and watcher are gone, without keeping the wrapper alive.
  object.retain();
  Script.bindWeak(object, releaseObject(pointer));
  return object;
}

function releaseObject(pointer) {
  return () => new ObjC.Object(pointer).release();
}

// DW_OP_fbreg/breg starts at a live register. Each subsequent offset
// follows one DW_OP_deref. A pure register value gets temporary storage
// so the same typed readers can decode both representations.
function readLocation(context, register, offsets) {
  let address = context[registers[register] ?? 'x' + register];
  if (offsets) {
    address = address.add(offsets[0]);
    for (const offset of offsets.slice(1)) address = address.readPointer().add(offset);
  } else {
    // Register locations contain the value itself, not a pointer to it.
    const slot = Memory.alloc(8);
    slot.writePointer(address);
    address = slot;
  }
  return address;
}

export function readVariable(context, variables, name) {
  if (typeof name !== 'string' || !Object.hasOwn(variables, name)) throw new Error(`Unknown local: ${name}. Check the name and scope at this line.`);
  const { type, register, offsets } = variables[name];
  if (register === undefined || register > 31) {
    throw new Error(`Cannot read '${name}' here. Choose a line after initialization where the variable is still in scope.`);
  }
  const address = readLocation(context, register, offsets);
  const declared = type?.replace(/^const /, '');
  const optional = declared?.startsWith('Swift::') && declared.endsWith('?');
  if (optional && !offsets) throw new Error('Unsupported register Optional: ' + name);
  const kind = (optional ? declared.slice(0, -1) : declared)?.split('::').pop().replace(/\s*\*\s*const$/, ' *');
  if (kind === 'String' && declared.startsWith('Swift::') && offsets) {
    return optional && isNilString(address) ? null : swiftString(address);
  }
  if (Object.hasOwn(readers, kind)) {
    if (optional && optionalIsNil(address, kind)) return null;
    const reader = readers[kind];
    const value = address[reader]();
    if (isBoolean(kind)) return value !== 0;
    if (reader === 'readS64' || reader === 'readU64') {
      const number = value.toNumber();
      return Number.isSafeInteger(number) ? number : value;
    }
    return value;
  }
  // A Swift struct can share a short name with an Objective-C class.
  // Only explicit ObjC pointers and known Foundation reference types
  // justify loading a pointer and sending Objective-C messages to it.
  if (declared === 'id') return objectValue(address.readPointer());
  const pointer = kind?.match(/^(\w+)\s*\*$/);
  const foundation = declared?.match(/^Foundation::(?:\w+::)?(NSString|NSNumber|NSArray|NSDictionary)$/);
  const className = pointer?.[1] ?? foundation?.[1];
  if (className && ObjC.classes[className]) return objectValue(address.readPointer());
  throw new Error('Unsupported type for ' + name + ': ' + type);
}
