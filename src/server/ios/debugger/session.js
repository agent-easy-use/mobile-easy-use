import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DebuggerTransport } from './transport.js';

const worker = fileURLToPath(new URL('./worker.py', import.meta.url));
const quote = value => JSON.stringify(value);

// Owns LLDB startup, attach and detach. Transport only carries messages.
export class IOSDebuggerSession {
  static async start(request) {
    const session = new IOSDebuggerSession();
    try {
      await session.transport.ready;
      session.attachResult = await session.request('attach', request);
      return session;
    } catch (error) {
      // Attach can fail after stopping the App. Attempt detach before terminating LLDB.
      try { await session.close(); } catch (cleanupError) {
        session.child.kill('SIGTERM');
        throw new Error(`${error.message}; debugger cleanup failed: ${cleanupError.message}`);
      }
      throw error;
    }
  }

  constructor() {
    this.closed = false;
    this.diagnostics = '';
    this.child = spawn('xcrun', ['lldb', '--no-lldbinit', '--batch', '--source-quietly',
      '-o', `command script import ${quote(worker)}`, '-o', 'meu-debugger'],
    { stdio: ['pipe', 'pipe', 'pipe'] });
    this.transport = new DebuggerTransport({
      input: this.child.stdout, output: this.child.stdin,
    });
    this.child.stderr.on('data', chunk => { this.diagnostics = (this.diagnostics + chunk).slice(-16000); });
    this.child.on('error', error => this.transport.fail(error));
    this.child.on('close', (code, signal) => {
      if (!this.closed) this.transport.fail(new Error(`LLDB exited (${code ?? signal}): ${this.diagnostics}`));
    });
  }

  request(action, payload) {
    return this.transport.request(action, payload);
  }

  close() {
    if (this.closed) return Promise.resolve();
    // Explicit disconnect and destroyed/detached events may request cleanup concurrently.
    if (!this.closing) this.closing = this.request('detach').then(() => {
      this.closed = true;
      this.transport.end();
    }).catch(error => {
      this.closing = undefined;
      throw error;
    });
    return this.closing;
  }
}
