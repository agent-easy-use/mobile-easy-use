const { source } = override;
import { breakpoint, runNative } from '../common/debugger/helpers/fixture.js';
const { describe, test, afterEach, expect, run } = Test.create();
export { run };
let overrideId;
describe('override.source', () => {
  afterEach(async () => { if (overrideId) await override.remove(overrideId); overrideId = undefined; });
  test('native writes remain active until remove and removal expires the ID', async () => {
    overrideId = await source(breakpoint(), { price: 40 });
    expect((await runNative()).values).toEqual([45]);
    const expiredId = overrideId;
    await override.remove(overrideId);
    overrideId = undefined;
    expect((await runNative()).values).toEqual([15]);
    expect(await override.remove(expiredId).catch(error => error.message)).toContain('Unknown override ID');
  });
  test('strong Objective-C locals accept matching Foundation values', async () => {
    overrideId = await source(breakpoint(), {
      label: 'banana', object: 7, items: ['one', null], config: { extra: 3 },
    });
    expect((await runNative('oc', 2)).values).toEqual([22, 22]);
  });
  test('Swift String and Optional writes reach native code and later callbacks', async () => {
    overrideId = await source(breakpoint('swift'), {
      label: 'banana', query: '🍌', empty: ({ get }) => get('query') === '🍌' && get('empty') === null ? 3 : 0,
    });
    expect((await runNative('swift', 2)).values).toEqual([20, 20]);
  });
  test('condition leaves nonmatching native execution unchanged', async () => {
    overrideId = await source({ ...breakpoint(), condition: ({ get }) => get('price') === 999 }, { price: 40 });
    expect((await runNative()).values).toEqual([15]);
    await override.remove(overrideId);
    overrideId = undefined;
    overrideId = await source({ ...breakpoint(), condition: ({ get }) => get('price') === 10 }, { price: 40 });
    expect((await runNative()).values).toEqual([45]);
  });
  test('Swift local writes affect the native caller and are removed', async () => {
    overrideId = await source(breakpoint('swift'), { price: 40 });
    expect((await runNative('swift')).values).toEqual([45]);
    await override.remove(overrideId);
    overrideId = undefined;
    expect((await runNative('swift')).values).toEqual([15]);
  });
  for (const lang of ['oc', 'swift']) {
    test(lang + ' computes values per hit and expires get', async () => {
      let saved, hits = 0;
      overrideId = await source(breakpoint(lang), {
        price: ({ get }) => { saved = get; return get('price') + ++hits; },
      });
      expect((await runNative(lang, 3)).values).toEqual([16, 17, 18]);
      let message;
      try { saved('price'); } catch (error) { message = error.message; }
      expect(message).toContain('only valid');
    });
  }
  test('rejects unsupported writes before changing any locals', async () => {
    for (const [values, reason] of [
      [{ price: 40, missing: 1 }, 'Unknown local'],
      [{ price: 40, input: 1 }, 'Cannot override a parameter: input'],
      [{ price: '40' }, 'integer'],
      [{ label: 1 }, 'Unsupported'],
      [{ price: async () => 40 }, 'synchronous'],
    ]) {
      expect(await source(breakpoint(), values).catch(e => e.message)).toContain(reason);
    }
    expect(await source(breakpoint(), undefined, 200).catch(e => e.message)).toContain('Android');
    expect((await runNative()).values).toEqual([15]);
  });
});
