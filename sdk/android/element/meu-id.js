import Java from 'frida-java-bridge';

const views = new Map();
let ids;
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
  // Initialize on the Java thread. WeakHashMap uses the View's equals and hashCode.
  ids ??= Java.use('java.util.WeakHashMap').$new();
  const existing = ids.get(view);
  if (existing !== null) {
    const id = Number(existing.toString());
    existing.$dispose();
    return id;
  }

  const id = ++sequence;
  ids.put(view, Java.use('java.lang.Integer').valueOf(id));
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
