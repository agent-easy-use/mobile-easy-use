import ObjC from 'frida-objc-bridge';

const storeWeak = new NativeFunction(Module.getGlobalExportByName('objc_storeWeak'), 'pointer', ['pointer', 'pointer']);
const loadWeak = new NativeFunction(Module.getGlobalExportByName('objc_loadWeak'), 'pointer', ['pointer']);
const views = new Map();
const byAddress = new Map();
let sequence = 0;
let sweepAt = 1024;

// Unregister live weak slots before the script releases their storage.
Script.bindWeak(views, () => {
  for (const { slot } of views.values()) storeWeak(slot, NULL);
});

function remove(id) {
  const { slot, address } = views.get(id);
  storeWeak(slot, NULL);
  views.delete(id);
  byAddress.delete(address);
}

export function registerView(view) {
  const address = view.handle.toString();
  const previous = byAddress.get(address);
  if (previous !== undefined) {
    // A new UIView may occupy the address of a released instance.
    if (loadWeak(views.get(previous).slot).equals(view.handle)) return previous;
    remove(previous);
  }

  if (views.size >= sweepAt) {
    for (const [id, { slot }] of views) {
      if (slot.readPointer().isNull()) remove(id);
    }
    sweepAt = Math.max(1024, views.size * 2);
  }
  const slot = Memory.alloc(Process.pointerSize);
  storeWeak(slot, view.handle);
  const id = ++sequence;
  views.set(id, { slot, address });
  byAddress.set(address, id);
  return id;
}

export function findByMeuId(id) {
  const entry = views.get(id);
  if (!entry) return null;
  const handle = loadWeak(entry.slot);
  if (!handle.isNull()) return new ObjC.Object(handle);
  remove(id);
  return null;
}
