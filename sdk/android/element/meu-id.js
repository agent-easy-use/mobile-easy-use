import Java from 'frida-java-bridge';

const views = new Map();
let sequence = 0;

function lookup(id) {
  const ref = views.get(id);
  if (!ref) return null;
  const view = ref.get();
  if (!view) {
    views.delete(id);
    ref.$dispose();
  }
  return view;
}

export function sweep() {
  for (const id of views.keys()) lookup(id)?.$dispose();
}

export function registerView(view) {
  const id = ++sequence;
  views.set(id, Java.use('java.lang.ref.WeakReference').$new(view));
  if (views.size === 10000) sweep();
  return id;
}

export function findByMeuId(id) {
  const value = lookup(id);
  if (!value) return null;
  const view = Java.cast(value, Java.use(value.$className));
  value.$dispose();
  return view;
}
