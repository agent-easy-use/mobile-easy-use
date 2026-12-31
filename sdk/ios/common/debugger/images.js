// Read the Mach-O load commands in memory. LC_UUID identifies the exact
// build and __TEXT.vmaddr is the origin for the linker's file addresses.
export function imageIdentity(image) {
  const header = image.base;
  const count = header.add(16).readU32();
  let command = header.add(32), text, id;
  for (let i = 0; i < count; i++) {
    const kind = command.readU32();
    if (kind === 0x1b) {
      id = Array.from(new Uint8Array(command.add(8).readByteArray(16)),
        b => b.toString(16).padStart(2, '0')).join('');
    }
    if (kind === 0x19 && command.add(8).readCString() === '__TEXT') text = command.add(24).readPointer();
    command = command.add(command.add(4).readU32());
  }
  return { uuid: id, text };
}

// Use bundle-relative paths because the host and device install paths differ.
export function loadedImages() {
  const path = Process.mainModule.path;
  const root = path.slice(0, path.lastIndexOf('/') + 1);
  return Process.enumerateModules()
    .filter(image => image.path.startsWith(root))
    .map(image => ({ path: image.path.slice(root.length), uuid: imageIdentity(image).uuid }))
    .filter(image => image.uuid);
}
