import assert from 'node:assert/strict';
import test from 'node:test';
import { testPlan } from '../../src/server/ios/xctest.js';

for (const simulator of [true, false]) {
  test('XCTest runs inside the target app on ' + (simulator ? 'simulator' : 'device'), () => {
    const appId = 'com.example.demo';
    const { MEUTestHost: plan } = testPlan({ appId, simulator });
    assert.equal(plan.TestHostBundleIdentifier, appId);
    assert.equal(plan.IsAppHostedTestBundle, true);
    assert.equal(plan.IsUITestBundle, true);
    const bundle = '__TESTHOST__/PlugIns/MEUTestHost.xctest';
    if (simulator) {
      assert.equal(plan.TestHostPath, '__TESTROOT__/Host.app');
      assert.equal(plan.TestBundlePath, bundle);
      assert.equal(plan.UseDestinationArtifacts, undefined);
    } else {
      assert.equal(plan.UseDestinationArtifacts, true);
      assert.equal(plan.TestBundleDestinationRelativePath, bundle);
      assert.equal(plan.UITargetAppBundleIdentifier, appId);
    }
  });
}
