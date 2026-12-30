// arm64 Swift.String has two words. Foundation bridges the payload and Swift
// value witnesses handle both inline strings and reference-counted storage.
let string, optional, fromNSString;

function witnesses(metadata) {
  if (metadata.isNull()) throw new Error('Missing Swift string metadata');
  const table = metadata.sub(8).readPointer().strip('da');
  if (table.add(64).readU64().toNumber() !== 16) throw new Error('Unexpected Swift string layout');
  const method = (index, result, ...args) => {
    const fn = new NativeFunction(table.add(index * 8).readPointer().strip(), result, [...args, 'pointer']);
    return (...values) => fn(...values, metadata);
  };
  return {
    destroy: method(1, 'void', 'pointer'),
    assignWithCopy: method(3, 'pointer', 'pointer', 'pointer'),
    getEnumTagSinglePayload: method(6, 'uint', 'pointer', 'uint'),
    storeEnumTagSinglePayload: method(7, 'void', 'pointer', 'uint', 'uint'),
  };
}

function payload() {
  return string ??= witnesses(Module.getGlobalExportByName('$sSSN'));
}

export function isNilString(address) {
  return payload().getEnumTagSinglePayload(address, 1) === 1;
}

export function assignString(address, text, nullable) {
  const base = payload();
  if (nullable && !optional) {
    const lookup = new NativeFunction(Module.getGlobalExportByName('swift_getTypeByMangledNameInContext'),
      'pointer', ['pointer', 'ulong', 'pointer', 'pointer']);
    optional = witnesses(lookup(Memory.allocUtf8String('SSSg'), 4, NULL, NULL));
  }
  const type = nullable ? optional : base;
  const value = Memory.alloc(16);
  if (text === null) {
    base.storeEnumTagSinglePayload(value, 1, 1);
  } else {
    fromNSString ??= new NativeFunction(Module.getGlobalExportByName(
      '$sSS10FoundationE36_unconditionallyBridgeFromObjectiveCySSSo8NSStringCSgFZ'),
      ['pointer', 'pointer'], ['pointer']);
    const [first, second] = fromNSString(text.handle);
    value.writePointer(first);
    value.add(8).writePointer(second);
  }
  try { type.assignWithCopy(address, value); }
  finally { type.destroy(value); }
}
