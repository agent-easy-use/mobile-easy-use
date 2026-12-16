const { source } = override;
import { breakpoint, runNative } from '../common/debugger/helpers/fixture.js';
const { describe, test, afterEach, expect, run } = Test.create();
export { run };
let overrideId;
describe('override.source', () => {
  afterEach(async () => { if (overrideId) await override.remove(overrideId); overrideId = undefined; });
  test('native writes remain active until remove and removal expires the ID', async () => {
    overrideId = await source(breakpoint(), { price: '40' });
    expect((await runNative()).values).toEqual([45]);
    const expiredId = overrideId;
    await override.remove(overrideId);
    overrideId = undefined;
    expect((await runNative()).values).toEqual([15]);
    expect(await override.remove(expiredId).catch(error => error.message)).toContain('Unknown override ID');
  });
  test('condition leaves nonmatching native execution unchanged', async () => {
    overrideId = await source({ ...breakpoint(), condition: 'price == 999' }, { price: '40' });
    expect((await runNative()).values).toEqual([15]);
    await override.remove(overrideId);
    overrideId = undefined;
    overrideId = await source({ ...breakpoint(), condition: 'price == 10' }, { price: '40' });
    expect((await runNative()).values).toEqual([45]);
  });
  test('Swift local writes affect the native caller and are removed', async () => {
    overrideId = await source(breakpoint('swift'), { price: '40' });
    expect((await runNative('swift')).values).toEqual([45]);
    await override.remove(overrideId);
    overrideId = undefined;
    expect((await runNative('swift')).values).toEqual([15]);
  });
  test('Objective-C early return bypasses the native body until remove', async () => {
    overrideId = await source(breakpoint('oc', 'BP_RETURN_INT'), undefined, '(int)200');
    const replaced = await runNative('returnInt');
    expect(replaced.values).toEqual([200]);
    expect(replaced.tail).toBe(0);
    await override.remove(overrideId);
    overrideId = undefined;
    const restored = await runNative('returnInt');
    expect(restored.values).toEqual([7]);
    expect(restored.tail).toBe(1);
  });
});
