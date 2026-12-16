export function createInspect({ log, method, source, ui }) {
  const watchers = new Map();
  const prefix = 'watch-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  let sequence = 0;

  function observation(api) {
    return Object.freeze({
      async watch(...args) {
        const watcher = await api.watch(...args);
        const id = prefix + '-' + ++sequence;
        watchers.set(id, watcher);
        return id;
      },
    });
  }

  function get(id) {
    const watcher = watchers.get(id);
    if (!watcher) throw new Error('Unknown watch ID: ' + id);
    return watcher;
  }

  return Object.freeze({
    ui, log: observation(log), method: observation(method), source: observation(source),
    async current(id) {
      return get(id).current();
    },
    async stop(id) {
      const watcher = get(id);
      const snapshot = await watcher.stop();
      if (watcher.status === 'removed') watchers.delete(id);
      return snapshot;
    },
  });
}
