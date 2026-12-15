import { createOutput } from '../output.js';

// Only stderr carries progress. This timer reports waiting, not backend activity.
export function startProgress() {
  const output = createOutput(process.stderr);
  const started = performance.now();
  const pending = new Map();
  const labels = { backend: '后台', app: 'App', runner: 'Runner', connect: '连接' };
  const format = (stage, message) =>
    `[${((performance.now() - started) / 1000).toFixed(1)}s] ${labels[stage] ?? stage}：${message}`;
  function update({ stage, message, done = false }) {
    pending.delete('backend');
    if (stage === 'connect') pending.clear();
    if (done) pending.delete(stage);
    else pending.set(stage, { message, since: performance.now() });
    output.line(format(stage, message));
  }
  update({ stage: 'backend', message: '正在连接，未启动时将自动启动' });
  const timer = setInterval(() => {
    const waiting = [];
    for (const [stage, { message, since }] of pending) {
      const seconds = Math.floor((performance.now() - since) / 1000);
      if (seconds >= 5) waiting.push(format(stage, `${message}（已等待 ${seconds}s）`));
    }
    if (waiting.length) output.status(waiting.join(' · '));
  }, 5000);
  timer.unref();
  function stop() {
    clearInterval(timer);
    output.clear();
  }
  return { update, stop };
}
