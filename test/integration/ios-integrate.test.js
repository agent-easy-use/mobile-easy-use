import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'plist';
import { selectIdentity, validateProfile } from '../../src/cli/integrate/ios.js';

test('iOS checks team, exact or wildcard application ID, expiry and requested debug entitlement', () => {
  const original = {
    'application-identifier': 'PREFIX.org.example.app',
    'com.apple.developer.team-identifier': 'TEAM',
    'get-task-allow': true,
  };
  const profile = {
    TeamIdentifier: ['TEAM'], ExpirationDate: new Date('2100-01-01'),
    Entitlements: { 'application-identifier': 'PREFIX.org.example.*', 'get-task-allow': true },
  };
  validateProfile(profile, original);
  validateProfile({ ...profile, Entitlements: original }, original);
  assert.throws(() => validateProfile({ ...profile, ExpirationDate: new Date(0) }, original), /valid profile/);
  assert.throws(() => validateProfile({ ...profile, TeamIdentifier: ['OTHER'] }, original), /valid profile/);
  assert.throws(() => validateProfile(profile, { ...original, 'application-identifier': 'PREFIX.org.example2.app' }), /valid profile/);
  const distribution = { ...profile, Entitlements: { ...profile.Entitlements, 'get-task-allow': false } };
  assert.throws(() => validateProfile(distribution, original), /debug entitlement/);
  validateProfile(distribution, { ...original, 'get-task-allow': false });
});

test('iOS selects a unique profile-authorized identity by name or fingerprint', () => {
  const certs = [Buffer.from('first'), Buffer.from('second')];
  const [a, b] = certs.map(c => createHash('sha1').update(c).digest('hex').toUpperCase());
  const identities = `1) ${a} "Example"\n2) ${b} "Example"`;
  assert.equal(selectIdentity(a.toLowerCase(), certs, identities), a);
  assert.equal(selectIdentity('Example', [certs[1]], identities), b);
  assert.throws(() => selectIdentity('Example', certs, identities), /one matching/);
  assert.throws(() => selectIdentity(a, [certs[1]], identities), /one matching/);
});

// Opt in with a signed fixture whose original signing key is in the local Keychain.
test('iOS preserves main app entitlements for local and external signing', t => {
  const input = process.env.MEU_TEST_IPA;
  if (!input || process.platform !== 'darwin') return t.skip('Set MEU_TEST_IPA to a signed iOS fixture on macOS');
  const dir = mkdtempSync(join(tmpdir(), 'meu-ipa-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function extract(file, folder) {
    const path = join(dir, folder);
    execFileSync('ditto', ['-x', '-k', file, path]);
    const payload = join(path, 'Payload');
    return join(payload, readdirSync(payload).find(name => name.endsWith('.app')));
  }
  function entitlements(app) {
    return execFileSync('codesign', ['-d', '--entitlements', '-', '--xml', app], { stdio: ['ignore', 'pipe', 'pipe'] });
  }
  const original = entitlements(extract(input, 'original'));
  for (const mode of ['local', 'external']) {
    const output = join(dir, mode + '.ipa');
    const args = ['src/cli/main.js', 'integrate', input, '--output', output];
    if (mode === 'external') args.push('--no-sign');
    const result = JSON.parse(execFileSync(process.execPath, args));
    assert.equal(result.signed, mode === 'local');
    const app = extract(output, mode);
    const plist = join(dir, mode, 'MEU-Entitlements.plist');
    assert.ok(existsSync(join(app, 'MobileEasyUseRuntime.config')));
    if (mode === 'local') {
      assert.ok(!existsSync(plist));
      execFileSync('codesign', ['--verify', '--deep', '--strict', app]);
      assert.deepEqual(parse(entitlements(app).toString()), parse(original.toString()));
    } else {
      assert.deepEqual(readFileSync(plist), original);
      for (const path of [app, join(app, 'Frameworks/MobileEasyUse.dylib'), join(app, 'Frameworks/MobileEasyUseRuntime.dylib')]) {
        assert.ok(existsSync(path));
        assert.throws(() => execFileSync('codesign', ['-d', path], { stdio: 'pipe' }), /not signed/);
      }
    }
  }
});
