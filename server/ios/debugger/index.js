import { resolveHostFile } from '../../controller/files.js';
import { readDebuggerSymbols } from './config.js';
import { IOSDebuggerSession } from './session.js';

export class IOSDebuggerHost {
  name = 'iOS debugger';
  attachment = null;

  constructor(pid, { physical, destinationId }) {
    this.pid = pid;
    this.device = { kind: physical ? 'device' : 'simulator', id: destinationId };
  }

  async attach(pid) {
    if (pid !== this.pid) throw new Error('Debugger PID does not match the connected App');
    if (this.attachment) throw new Error('Debugger is already attached or attaching');
    this.attachment = readDebuggerSymbols().then(symbols =>
      IOSDebuggerSession.start({ pid, device: this.device, symbols }));
    try {
      return (await this.attachment).attachResult;
    } catch (error) {
      this.attachment = null;
      throw error;
    }
  }

  async request(action, payload) {
    if (!this.attachment) throw new Error('Debugger is not attached');
    return (await this.attachment).request(action, payload);
  }

  async close() {
    if (this.attachment) {
      await (await this.attachment).close();
      this.attachment = null;
    }
    return null;
  }
}

export const debuggerActions = ['attach', 'add', 'current', 'remove', 'detach'].map(action => [
  'ios.debugger.' + action, (payload, _data, session) => {
    const host = session.iosDebugger;
    if (!host || session.state !== 'ready') throw new Error('Debugger requires a ready iOS session');
    if (action === 'attach') return host.attach(payload?.pid);
    if (action === 'detach') return host.close();
    const breakpoint = payload?.definition?.breakpoint;
    if (action === 'add' && breakpoint?.kind === 'source') {
      breakpoint.file = resolveHostFile(breakpoint.file, session.activeCwd);
    }
    return host.request(action, payload);
  },
]);
