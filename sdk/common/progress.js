const ignoreProgress = () => {};
let currentReporter = ignoreProgress;

// Capture once when an SDK operation starts, before scheduling asynchronous work.
export function getProgressReporter() {
  return currentReporter;
}

// The server runs one operation at a time in each SDK script.
export async function withProgress(requestId, execute) {
  if (requestId === undefined) return execute();

  function report(event) {
    // A callback kept past the end of its original call can no longer send events.
    if (currentReporter === report) {
      send({ source: 'mobile-easy-use', channel: 'progress', requestId, payload: event });
    }
  }

  currentReporter = report;
  try {
    return await execute();
  } finally {
    currentReporter = ignoreProgress;
  }
}
