import { requestController } from '../../../common/controller.js';
import { imageIdentity } from './images.js';

// Source locations need symbol resolution. Address-only watches already
// supply a runtime PC and have no variable information.
export async function prepareSourceHook({ file, line, kind = 'source', address }) {
  if (Process.arch !== 'arm64') throw new Error('iOS source debugging requires arm64');
  let target;
  if (kind === 'source') {
    const reply = await requestController('ios.source.resolve', { file, line }, 60000);
    if (!reply.ok) throw new Error(reply.responsePayload.error.message);
    target = runtimeInstruction(reply.responsePayload);
  } else if (kind === 'address' && /^0x[0-9a-f]+$/i.test(address)) {
    target = { pc: ptr(address), variables: {} };
  } else throw new Error('Expected a source line or instruction address');

  const { pc } = target;
  if (!pc.and(3).isNull() || !Process.findRangeByAddress(pc)?.protection.includes('x')) {
    throw new Error('Expected an executable arm64 instruction');
  }
  return target;
}

// Re-read the live UUID before installing the hook. Discovery may have
// taken time and a framework can be unloaded or replaced in the meantime.
function runtimeInstruction({ module, uuid, address, method, language, optimized, variables }) {
  const image = Process.getModuleByName(module);
  const header = image.base;
  const { uuid: id, text } = imageIdentity(image);
  if (id !== uuid || !text) throw new Error('Debug symbols do not match loaded image: ' + module);
  // ASLR moves the image but preserves the instruction's offset within it.
  // Runtime PC = loaded module base + (linked address - __TEXT.vmaddr).
  const pc = header.add(ptr(address).sub(text));
  if (pc.compare(header) < 0 || pc.compare(header.add(image.size)) >= 0) throw new Error('Invalid source address');
  return { pc, method, language, optimized, variables };
}

export function matchesCondition(condition, get) {
  const matched = condition({ get });
  if (typeof matched !== 'boolean') throw new TypeError('Condition must return boolean');
  return matched;
}

export function attachSourceHook(pc, callback) {
  const listener = observe(pc, callback);
  return async () => {
    listener.detach();
    // Let Frida commit removal before the next registration.
    await new Promise(resolve => setImmediate(resolve));
  };
}

// A direct BL changes only LR before the callee starts. Observing its
// destination avoids rewriting a single call instruction (Frida may crash
// allocating a short branch on the simulator). Match the exact call site.
function observe(pc, callback) {
  const instruction = Instruction.parse(pc);
  if (instruction.mnemonic === 'bl') {
    const callee = ptr(instruction.operands[0].value);
    return Interceptor.attach(callee, function () {
      if (this.context.lr.strip().equals(instruction.next)) callback(this.context);
    });
  }
  return Interceptor.attach(pc, function () { callback(this.context); });
}
