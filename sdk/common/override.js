// Native instances and callbacks stay in the app. Only describe serializable target fields.
export function createOverride({ method, field, source }) {
  const entries = new Map();
  const prefix = 'ov-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  let sequence = 0;

  function install(operation) {
    return async (definition, ...args) => {
      const remove = await operation(definition, ...args);
      const { instance, filter, condition, ...target } = definition;
      const id = prefix + '-' + ++sequence;
      entries.set(id, { remove, definition: target });
      return id;
    };
  }

  return Object.freeze({
    method: install(method),
    field: install(field),
    source: install(source),
    list() {
      return Array.from(entries, ([overrideId, { definition, error }]) => ({
        overrideId, definition, ...(error ? { error } : {}),
      }));
    },
    async remove(id) {
      const entry = entries.get(id);
      if (!entry) throw new Error('Unknown override ID: ' + id);
      try {
        entry.pending ??= Promise.resolve().then(() => entry.remove());
        await entry.pending;
        entries.delete(id);
      } catch (error) {
        entry.error = String(error);
        delete entry.pending;
        throw error;
      }
    },
  });
}
