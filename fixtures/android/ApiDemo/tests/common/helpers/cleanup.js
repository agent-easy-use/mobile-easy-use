// One owner per test. Stop remaining watches in reverse installation order.
export function watchCleanup() {
  const pending = new Set();

  async function stop(id, expectedCaptureError) {
    const snapshot = await inspect.stop(id);
    if (snapshot.error !== undefined && !expectedCaptureError?.test(snapshot.error)) {
      throw new Error(snapshot.error);
    }
    pending.delete(id);
    return snapshot;
  }

  return {
    add: id => pending.add(id),
    stop,
    async clear() {
      const errors = [];
      for (const id of [...pending].reverse()) {
        try { await stop(id); }
        catch (error) { errors.push(error); }
      }
      if (errors.length) throw new AggregateError(errors, 'Failed to stop remaining watches');
    },
  };
}
