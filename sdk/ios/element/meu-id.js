import ObjC from 'frida-objc-bridge';

const storeWeak = new NativeFunction(Module.getGlobalExportByName('objc_storeWeak'), 'pointer', ['pointer', 'pointer']);
const loadWeak = new NativeFunction(Module.getGlobalExportByName('objc_loadWeak'), 'pointer', ['pointer']);
const views = new Map();
let sequence = 0;

// Unregister live weak slots before the script releases their storage.
Script.bindWeak(views, () => {
  for (const slot of views.values()) storeWeak(slot, NULL);
});

export function sweep() {
  for (const [id, slot] of views) {
    if (slot.readPointer().isNull()) views.delete(id);
  }
}

export function registerView(view) {
  const id = ++sequence;
  const slot = Memory.alloc(Process.pointerSize);
  storeWeak(slot, view.handle);
  views.set(id, slot);
  if (views.size === 10000) sweep();
  return id;
}

export function findByMeuId(id) {
  const slot = views.get(id);
  if (!slot) return null;
  const handle = loadWeak(slot);
  if (!handle.isNull()) return new ObjC.Object(handle);
  storeWeak(slot, NULL);
  views.delete(id);
  return null;
}
