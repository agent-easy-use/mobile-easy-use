import { createOutput } from '../output.js';

// Only stderr carries progress. This timer reports waiting, not backend activity.
export function startProgress() {
  const output = createOutput(process.stderr);
  const started = performance.now();
  let pending;
  const labels = { backend: 'Server', app: 'App', connect: 'Session' };
  const format = (stage, message) =>
    `[${((performance.now() - started) / 1000).toFixed(1)}s] ${labels[stage] ?? stage}: ${message}`;
  function update({ stage, message, done = false }) {
    pending = done ? null : { stage, message, since: performance.now() };
    output.line(format(stage, message));
  }
  update({ stage: 'backend', message: 'Connecting to the local server (starts automatically if needed)' });
  const timer = setInterval(() => {
    if (!pending) return;
    const { stage, message, since } = pending;
    const seconds = Math.floor((performance.now() - since) / 1000);
    if (seconds >= 5) output.status(format(stage, `${message} (waiting for ${seconds}s)`));
  }, 5000);
  timer.unref();
  function stop() {
    clearInterval(timer);
    output.clear();
  }
  return { update, stop };
}
