import { watchCleanup } from '../common/helpers/cleanup.js';
import ObjC from 'frida-objc-bridge';
const { describe, test, afterEach, expect, run } = Test.create();
export { run };
const watchers = watchCleanup();
describe('inspect.log', () => {
  afterEach(() => watchers.clear());
  test('exact tags, overlapping subscriptions and independent stop preserve evidence', async () => {
    const primary = await inspect.log.watch(['MEU.ApiDemo']);
    watchers.add(primary);
    const combined = await inspect.log.watch(['MEU.ApiDemo', 'MEU.ApiDemo.Other']);
    watchers.add(combined);
    const state = ObjC.classes.APISDKFixtureState.sharedState();
    // These native methods emit synchronously: no arbitrary sleep before reading.
    state.emitPrimaryLog(); state.emitSecondaryLog();
    const combinedSnapshot = await inspect.current(combined);
    expect(Object.keys(combinedSnapshot)).toEqual(['data']);
    expect(Object.keys(combinedSnapshot.data[0]).sort()).toEqual(['level', 'message', 'tag', 'threadId', 'threadName', 'timestamp']);
    const first = await inspect.current(primary);
    expect(first.error).toBe(undefined);
    expect(first.data.map(record => record.message)).toEqual(['[MEU.ApiDemo] chain-primary value=42']);
    expect(first.data.every(record => record.tag === 'MEU.ApiDemo')).toBe(true);
    const record = first.data[0];
    expect(Number.isFinite(Date.parse(record.timestamp))).toBe(true);
    expect(record.threadId).toBeGreaterThan(0);
    expect(typeof record.threadName === 'string' || record.threadName === null).toBe(true);
    expect(record.level).toBe(null);
    const both = await inspect.current(combined);
    expect(both.error).toBe(undefined);
    expect(both.data.length).toBe(2);
    expect(both.data[both.data.length - 1].tag).toBe('MEU.ApiDemo.Other');
    const stopped = await watchers.stop(primary);
    expect(stopped).toEqual(first);
    state.emitPrimaryLog();
    expect(await inspect.stop(primary).catch(error => error.message)).toContain('Unknown watch ID');
    expect(await inspect.current(primary).catch(error => error.message)).toContain('Unknown watch ID');
    const remaining = await watchers.stop(combined);
    expect(remaining.error).toBe(undefined);
    expect(remaining.data.length).toBe(both.data.length + 1);
    expect(both.data.length).toBe(2);
  });
  test('C NSLog, NSLogv and Swift NSLog capture once and preserve variadic arguments', async () => {
    const watchId = await inspect.log.watch(['MEU.ApiDemo']);
    watchers.add(watchId);
    const state = ObjC.classes.APISDKFixtureState.sharedState();
    state.emitPrimaryLog();
    state.emitLogv();
    ObjC.classes.APILogSwiftFixture.emitLogs();
    const result = await watchers.stop(watchId);
    expect(result.error).toBe(undefined);
    expect(result.data.map(record => record.message)).toEqual([
      '[MEU.ApiDemo] chain-primary value=42',
      '[MEU.ApiDemo] direct-v object=value integer=42 float=1.25',
      '[MEU.ApiDemo]dynamic-v value=7',
      '[MEU.ApiDemo] swift object=value integer=42 float=1.25',
      '[MEU.ApiDemo]swift-dynamic value=7',
    ]);
  });
  test('capacity does not unregister peer subscriptions', async () => {
    const full = await inspect.log.watch(['MEU.ApiDemo']); watchers.add(full);
    const state = ObjC.classes.APISDKFixtureState.sharedState();
    for (let i = 0; i < 10001; i++) state.emitPrimaryLog();
    const result = await inspect.current(full);
    expect(typeof result.error).toBe('string');
    expect(result.error).toContain('limit');
    expect(result.data.length).toBe(10000);
    const peer = await inspect.log.watch(['MEU.ApiDemo']); watchers.add(peer);
    state.emitPrimaryLog();
    expect((await watchers.stop(peer)).data.length).toBe(1);
    expect((await watchers.stop(full, /limit|capacity/i)).data.length).toBe(10000);
  });
  test('native worker logs retain their emitting thread and survive subscription churn', async () => {
    const state = ObjC.classes.APIChainCaptureFixture.sharedState();
    const primary = await inspect.log.watch(['MEU.Context']); watchers.add(primary);
    for (let round = 0; round < 10; round++) {
      const peer = await inspect.log.watch(['MEU.Context']); watchers.add(peer);
      state.startWorkers();
      await watchers.stop(peer);
      await drive.waitUntil(() => Number(state.workersDone()) === 2);
    }
    const result = await watchers.stop(primary);
    expect(result.error).toBe(undefined);
    expect(result.data.length).toBe(20);
    expect([...new Set(result.data.map(record => record.threadName))].sort()).toEqual(['capture-worker-1', 'capture-worker-2']);
  });

  test('concurrent native log bursts survive repeated registration and removal', async () => {
    const state = ObjC.classes.APIChainCaptureFixture.sharedState();
    const primary = await inspect.log.watch(['MEU.Context']); watchers.add(primary);
    state.startLogWorkers_(1000);
    for (let i = 0; i < 50; i++) {
      const peer = await inspect.log.watch(['MEU.Context']); watchers.add(peer);
      await watchers.stop(peer);
    }
    await drive.waitUntil(() => Number(state.workersDone()) === 2);
    const result = await watchers.stop(primary);
    expect(result.error).toBe(undefined);
    expect(result.data.length).toBe(2000);
    expect(new Set(result.data.map(record => record.message)).size).toBe(2000);
  });

});
