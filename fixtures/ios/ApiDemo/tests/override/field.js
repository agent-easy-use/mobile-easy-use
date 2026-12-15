import ObjC from 'frida-objc-bridge';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
let state, removals;
async function removeField(id) {
  await override.remove(id);
  removals.delete(id);
}
describe('override.field', () => {
  beforeEach(() => {
    state = ObjC.classes.APIOverrideFieldsFixture.alloc().init();
    removals = new Set();
  });
  afterEach(async () => {
    try { for (const overrideId of [...removals].reverse()) await override.remove(overrideId); }
    finally { state.release(); }
  });
  test('scalar and strong properties are assigned through setters and restored', async () => {
    const removeMode = await override.field({ instance: state, property: 'mode' }, 3);
    removals.add(removeMode);
    const removeRegion = await override.field({ instance: state, property: 'region' }, ObjC.classes.NSString.stringWithString_('JP'));
    removals.add(removeRegion);
    expect(Number(state.mode())).toBe(3);
    expect(String(state.region())).toBe('JP');
    expect(Boolean(state.scalarsRestored())).toBe(false);
    expect(Boolean(state.objectsRestored())).toBe(false);
    await removeField(removeRegion);
    await removeField(removeMode);
    expect(Boolean(state.scalarsRestored())).toBe(true);
    expect(Boolean(state.objectsRestored())).toBe(true);
    expect(await override.remove(removeMode).catch(error => error.message)).toContain('Unknown override ID');
  });
  test('inherited property is resolved and its object identity is restored', async () => {
    const overrideId = await override.field({ instance: state, property: 'inheritedText' }, ObjC.classes.NSString.stringWithString_('new'));
    removals.add(overrideId);
    expect(String(state.inheritedText())).toBe('new');
    await removeField(overrideId);
    expect(Boolean(state.objectsRestored())).toBe(true);
  });
  test('a duplicate property override is rejected without changing the active value', async () => {
    const overrideId = await override.field({ instance: state, property: 'mode' }, 3);
    removals.add(overrideId);
    let error;
    try { removals.add(await override.field({ instance: state, property: 'mode' }, 8)); }
    catch (caught) { error = caught; }
    expect(String(error)).toContain('already has an override');
    expect(Number(state.mode())).toBe(3);
    await removeField(overrideId);
    expect(Boolean(state.scalarsRestored())).toBe(true);
  });
  test('remove restores the saved value after an intervening App write', async () => {
    const overrideId = await override.field({ instance: state, property: 'mode' }, 3);
    removals.add(overrideId);
    state.setMode_(9);
    expect(Number(state.mode())).toBe(9);
    await removeField(overrideId);
    expect(Number(state.mode())).toBe(2);
  });

  test('weak replacement is not retained and the original is held until restoration', async () => {
    // Weak loads and bridge calls may create autoreleased temporary owners.
    // Drain those before asserting ownership, independently of SDK cleanup.
    const pool = ObjC.classes.NSAutoreleasePool.alloc().init();
    let replacement, overrideId;
    try {
      replacement = state.makeMock();
      overrideId = await override.field({ instance: state, property: 'weakPolicy' }, replacement);
      removals.add(overrideId);
      expect(Boolean(state.weakHasMock())).toBe(true);
      state.dropOriginalOwner();
      expect(Boolean(state.originalAlive())).toBe(true);
      state.dropMockOwner();
    } finally {
      if (replacement) replacement.release();
      pool.drain();
    }
    expect(Boolean(state.mockAlive()), 'Replacement has no remaining owner').toBe(false);
    expect(Boolean(state.weakEmpty())).toBe(true);
    const restorePool = ObjC.classes.NSAutoreleasePool.alloc().init();
    try { await removeField(overrideId); } finally { restorePool.drain(); }
    expect(Boolean(state.originalAlive()), 'Original is released after restoration').toBe(false);
    expect(Boolean(state.weakEmpty())).toBe(true);
  });
  test('a rejected bridge value releases field ownership for the next override', async () => {
    let error;
    try { await override.field({ instance: state, property: 'mode' }, {}); }
    catch (caught) { error = caught; }
    expect(error !== undefined, 'Frida rejects an object for an NSInteger property').toBe(true);
    expect(Number(state.mode())).toBe(2);
    const overrideId = await override.field({ instance: state, property: 'mode' }, 3);
    removals.add(overrideId);
    expect(Number(state.mode())).toBe(3);
    await removeField(overrideId);
    expect(Boolean(state.scalarsRestored())).toBe(true);
  });
  test('missing properties reject without preventing a valid override', async () => {
    let error;
    try { await override.field({ instance: state, property: 'doesNotExist' }, 1); }
    catch (caught) { error = caught; }
    expect(String(error)).toContain('property not found');
    const overrideId = await override.field({ instance: state, property: 'mode' }, 3);
    removals.add(overrideId);
    expect(Number(state.mode())).toBe(3);
    await removeField(overrideId);
    expect(Boolean(state.scalarsRestored())).toBe(true);
  });

});

describe('override.field metadata', () => {
  test('property metadata selects custom accessors and rejects readonly properties', async () => {
    const state = ObjC.classes.APIOverrideFieldsFixture.alloc().init();
    let overrideId;
    try {
      overrideId = await override.field({ instance: state, property: 'customMode' }, 42);
      expect(Number(state.readCustomMode())).toBe(42);
      await override.remove(overrideId);
      overrideId = undefined;
      expect(Number(state.readCustomMode())).toBe(0);
      let error;
      try { await override.field({ instance: state, property: 'readonlyMode' }, 9); }
      catch (caught) { error = caught; }
      expect(String(error)).toContain('readonly');
      expect(Number(state.readonlyMode())).toBe(2);
    } finally { if (overrideId) await override.remove(overrideId); state.release(); }
  });
});
