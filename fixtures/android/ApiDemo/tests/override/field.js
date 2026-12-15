import Java from 'frida-java-bridge';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
const className = 'com.agenteasyuse.mobileeasyuse.apidemo.state.OverrideFieldsFixture';
let state, removals;
async function removeField(id) {
  await override.remove(id);
  removals.delete(id);
}
describe('override.field', () => {
  beforeEach(() => {
    state = Java.use(className).$new();
    removals = new Set();
  });
  afterEach(async () => {
    try { for (const overrideId of [...removals].reverse()) await override.remove(overrideId); }
    finally { state.$dispose(); }
  });
  test('instance primitive and reference fields restore their original values', async () => {
    const removeMode = await override.field({ instance: state, field: 'mode' }, 3);
    removals.add(removeMode);
    const removeRegion = await override.field({ instance: state, field: 'region' }, 'JP');
    removals.add(removeRegion);
    // Read actual Java fields, then use the native fixture to verify restoration.
    expect(Number(state.mode.value)).toBe(3);
    expect(String(state.region.value)).toBe('JP');
    expect(Boolean(state.restored())).toBe(false);
    await removeField(removeRegion);
    await removeField(removeMode);
    // Frida converts Java String fields to JS strings: restoration guarantees value, not String identity.
    expect(Number(state.mode.value)).toBe(2);
    expect(String(state.region.value)).toBe('original-region');
    expect(await override.remove(removeMode).catch(error => error.message)).toContain('Unknown override ID');
    expect(Number(state.mode.value)).toBe(2);
  });
  test('static fields affect the class and remove restores them', async () => {
    const owner = Java.use(className);
    const overrideId = await override.field({ className, field: 'staticEnabled' }, true);
    removals.add(overrideId);
    expect(Boolean(owner.staticEnabled.value)).toBe(true);
    expect(Boolean(state.restored())).toBe(false);
    await removeField(overrideId);
    expect(Boolean(owner.staticEnabled.value)).toBe(false);
    expect(Boolean(state.restored())).toBe(true);
  });
  test('a duplicate field override is rejected without replacing the active value', async () => {
    const overrideId = await override.field({ instance: state, field: 'mode' }, 3);
    removals.add(overrideId);
    let error;
    try { removals.add(await override.field({ instance: state, field: 'mode' }, 8)); }
    catch (caught) { error = caught; }
    expect(String(error)).toContain('already has an override');
    expect(Number(state.mode.value)).toBe(3);
    await removeField(overrideId);
    expect(Boolean(state.restored())).toBe(true);
  });
  test('ordinary Java object fields restore the original reference', async () => {
    const original = state.policy.value;
    const replacement = Java.use('java.lang.Object').$new();
    try {
      const overrideId = await override.field({ instance: state, field: 'policy' }, replacement);
      removals.add(overrideId);
      expect(state.policy.value.$isSameObject(replacement)).toBe(true);
      await removeField(overrideId);
      expect(state.policy.value.$isSameObject(original)).toBe(true);
      expect(Boolean(state.restored())).toBe(true);
    } finally {
      original.$dispose();
      replacement.$dispose();
    }
  });
  test('remove restores the saved value after an intervening App write', async () => {
    const overrideId = await override.field({ instance: state, field: 'mode' }, 3);
    removals.add(overrideId);
    state.mode.value = 9;
    expect(Number(state.mode.value)).toBe(9);
    await removeField(overrideId);
    expect(Number(state.mode.value)).toBe(2);
  });

  test('instance field overrides are isolated and restore independently', async () => {
    const other = Java.use(className).$new();
    let removeOther;
    try {
      const overrideId = await override.field({ instance: state, field: 'mode' }, 3);
      removals.add(overrideId);
      expect(Number(other.mode.value)).toBe(2);
      removeOther = await override.field({ instance: other, field: 'mode' }, 4);
      expect(Number(state.mode.value)).toBe(3);
      expect(Number(other.mode.value)).toBe(4);
      await removeField(overrideId);
      expect(Number(state.mode.value)).toBe(2);
      expect(Number(other.mode.value)).toBe(4);
      await override.remove(removeOther);
      removeOther = undefined;
      expect(Number(other.mode.value)).toBe(2);
    } finally {
      if (removeOther) await override.remove(removeOther);
      other.$dispose();
    }
  });
  test('array and null fields accept bridge values and restore their contents', async () => {
    const removeNumbers = await override.field({ instance: state, field: 'numbers' }, Java.array('int', [8, 9]));
    removals.add(removeNumbers);
    const removeRegion = await override.field({ instance: state, field: 'region' }, null);
    removals.add(removeRegion);
    expect(Array.from(state.numbers.value)).toEqual([8, 9]);
    expect(state.region.value).toBe(null);
    await removeField(removeNumbers);
    await removeField(removeRegion);
    expect(Array.from(state.numbers.value)).toEqual([1, 2]);
    expect(String(state.region.value)).toBe('original-region');
  });

});
