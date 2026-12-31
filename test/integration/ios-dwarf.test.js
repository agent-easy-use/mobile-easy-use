import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { realpath, mkdtemp, mkdir, rename, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveSource } from '../../src/server/ios/dwarf/index.js';
import { parseFunction, methodInfo } from '../../src/server/ios/dwarf/parser.js';

function iosSession(activeCwd, loadedImages, appId) {
  return { activeCwd, target: { platform: 'ios', appId }, state: 'ready', sdkScript: { exports: { loadedImages } } };
}

test('DWARF function bounds cannot come from a nested scope', () => {
  const text = '0x00: DW_TAG_compile_unit\n DW_AT_language (DW_LANG_ObjC)\n\n'
    + '0x01: DW_TAG_subprogram\n DW_AT_low_pc (0x10)\n DW_AT_high_pc (0x30)\n\n'
    + '0x02:   DW_TAG_lexical_block\n DW_AT_high_pc (0x20)';
  assert.deepEqual(parseFunction(text, 0x25), { id: '0x01', language: 'objc', optimized: false });
  const optimized = text.replace('DW_AT_language', 'DW_AT_APPLE_optimized (true)\n DW_AT_language');
  assert.deepEqual(parseFunction(optimized, 0x25), { id: '0x01', language: 'objc', optimized: true });
  assert.throws(() => parseFunction(text, 0x30), /outside DWARF function/);
  assert.throws(() => parseFunction(text.replace(' DW_AT_high_pc (0x30)', ''), 0x25), /bounds/);
  assert.throws(() => parseFunction(text.replace('lexical_block', 'inlined_subroutine'), 0x25), /Cannot identify a single function/);
});

test('inner locals shadow outer slots only after declaration, including unavailable values', () => {
  const method = `0x01: DW_TAG_subprogram
    DW_AT_frame_base (DW_OP_reg29 W29)

0x02:   DW_TAG_variable
    DW_AT_name ("price")
    DW_AT_decl_line (3)
    DW_AT_location (DW_OP_breg31 WSP+16)

0x03:   DW_TAG_lexical_block
    DW_AT_ranges (0x01
      [0x20, 0x28)
      [0x30, 0x50))

0x04:     DW_TAG_variable
    DW_AT_name ("price")
    DW_AT_decl_line (6)
    DW_AT_location (0x10:
      [0x30, 0x34): DW_OP_reg0 W0
      [0x34, 0x38): DW_OP_fbreg -8, DW_OP_piece 0x4)

0x05:   DW_TAG_variable
    DW_AT_name ("count")
    DW_AT_location (DW_OP_fbreg -32, DW_OP_deref, DW_OP_plus_uconst 0x30)`;
  const vars = (pc, line) => methodInfo(method, pc, line).variables;
  assert.equal(vars(0x20, 5).price.register, 31);
  assert.equal(vars(0x24, 6).price.register, undefined);
  assert.equal(vars(0x30, 7).price.register, 0);
  assert.equal(vars(0x34, 7).price.register, undefined);
  assert.equal(vars(0x38, 7).price.register, undefined);
  assert.deepEqual(vars(0x50, 9).price.offsets, [16]);
  assert.deepEqual(vars(0x30, 7).count.offsets, [-32, 48]);
});

test('Xcode resolves a real arm64 dSYM relative to the active project', {
  skip: process.platform !== 'darwin',
}, async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'meu-symbols-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const session = iosSession(cwd, async () => []);
  const location = { file: 'Probe.m', line: 4 };
  await assert.rejects(resolveSource(location, null, session), { code: 'ENOENT' });
  await mkdir(join(cwd, '.meu'));
  await writeFile(join(cwd, '.meu/config.json'), JSON.stringify({
    ios: { debugger: { dsymPaths: ['../Probe.dylib.dSYM'] } },
  }));
  await writeFile(join(cwd, location.file), [
    'extern void sink(long);',
    'void probe(long input) {',
    '  long price = input + 1;',
    '  sink(price);',
    '}',
  ].join('\n'));
  const xcrun = (...args) => execFileSync('xcrun', args, { cwd });
  xcrun('clang', '-arch', 'arm64', '-g', '-O0', '-c', 'Probe.m', '-o', 'Probe.o');
  xcrun('clang', '-arch', 'arm64', '-dynamiclib', '-undefined', 'dynamic_lookup', 'Probe.o', '-o', 'Probe.dylib');
  xcrun('dsymutil', 'Probe.dylib');
  const result = await resolveSource(location, null, session);
  assert.equal(result.module, 'Probe.dylib');
  // LLDB may slide a breakpoint past the function declaration or onto its epilogue.
  for (const line of [1, 2, 5, 100]) {
    await assert.rejects(resolveSource({ ...location, line }, null, session), /No executable statement|Choose an earlier executable line/);
  }
  assert.match(result.uuid, /^[a-f0-9]{32}$/);
  assert.equal(result.method, 'probe');
  assert.equal(result.variables.input.parameter, true);
  assert.ok(result.variables.price.offsets.length);
  assert.deepEqual(await resolveSource(location, null, session), result);

  // A flat dSYM can have an arbitrary file name. Hook the loaded module by UUID.
  xcrun('dsymutil', '--flat', 'Probe.dylib', '-o', 'Renamed.dwarf');
  await writeFile(join(cwd, '.meu/config.json'), JSON.stringify({
    ios: { debugger: { dsymPaths: ['../Renamed.dwarf'] } },
  }));
  const loaded = iosSession(cwd, async () => [{ path: 'Frameworks/Probe.dylib', uuid: result.uuid }]);
  assert.deepEqual(await resolveSource(location, null, loaded), result);

  const mismatch = iosSession(cwd, async () => [{ path: 'Probe.dylib', uuid: '0'.repeat(32) }]);
  await assert.rejects(resolveSource(location, null, mismatch), /No configured dSYM.*#symbols$/);

  // A new command in a subdirectory uses the same session and dSYM.
  const subdir = join(cwd, 'tools');
  await mkdir(join(subdir, '.meu'), { recursive: true });
  session.activeCwd = subdir;
  await writeFile(join(subdir, 'Probe.m'), '// unrelated file with the same name');
  const config = join(subdir, '.meu/config.json');
  const debuggerConfig = { dsymPaths: ['../../Probe.dylib.dSYM'], projectRootPath: '..' };
  await writeFile(config, JSON.stringify({ ios: { debugger: debuggerConfig } }));
  await assert.rejects(resolveSource(location, null, session), /Could not find .*Probe\.m in the build\..*#paths$/);
  const parent = { file: '../Probe.m', line: 4 };
  assert.deepEqual(await resolveSource(parent, null, session), result);

  // Each query uses the current source map.
  debuggerConfig.sourceMap = { [cwd]: 'tools', [await realpath(cwd)]: 'tools', '.': 'tools' };
  await writeFile(config, JSON.stringify({ ios: { debugger: debuggerConfig } }));
  assert.deepEqual(await resolveSource(location, null, session), result);
  await assert.rejects(resolveSource(parent, null, session), /Could not find .*Probe\.m in the build\..*#paths$/);

  // Link the same source into two images. Neither is safe to select by path.
  xcrun('clang', '-arch', 'arm64', '-dynamiclib', '-undefined', 'dynamic_lookup', 'Probe.o', '-o', 'Other.dylib');
  xcrun('dsymutil', 'Other.dylib');
  debuggerConfig.dsymPaths.push('../../Other.dylib.dSYM');
  await writeFile(config, JSON.stringify({ ios: { debugger: debuggerConfig } }));
  const ambiguous = iosSession(subdir, async () => []);
  await assert.rejects(resolveSource(location, null, ambiguous), /Multiple matches .*Probe\.m in the build\..*#ambiguous$/);
});

test('Swift Optionals resolve through dSYM wrappers and preserve let and parameter restrictions', {
  skip: process.platform !== 'darwin',
}, async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'meu-optionals-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, '.meu'));
  await writeFile(join(cwd, '.meu/config.json'), JSON.stringify({
    ios: { debugger: { dsymPaths: ['../Probe.dylib.dSYM'] } },
  }));
  await writeFile(join(cwd, 'Probe.swift'), [
    'public func probe(_ input: Int?) {',
    '  let page = input',
    '  var query: String? = nil',
    '  var enabled: Bool? = true',
    '  var unsupported: [Int]? = nil',
    '  print(page as Any, query as Any, enabled as Any, unsupported as Any)',
    '  query = "done"; enabled = nil; unsupported = []',
    '  print([1, 2].map { $0 + 1 })',
    '}',
  ].join('\n'));
  const run = (...args) => execFileSync('xcrun', args, { cwd });
  run('swiftc', '-target', 'arm64-apple-macosx14.0', '-g', '-Onone', '-parse-as-library', '-c', 'Probe.swift', '-o', 'Probe.o');
  run('swiftc', '-target', 'arm64-apple-macosx14.0', '-emit-library', 'Probe.o', '-o', 'Probe.dylib');
  run('dsymutil', 'Probe.dylib');
  const session = iosSession(cwd, async () => []);
  const { language, optimized, variables } = await resolveSource({ file: 'Probe.swift', line: 6 }, null, session);
  await assert.rejects(resolveSource({ file: 'Probe.swift', line: 8 }, null, session), /Multiple executable locations/);
  assert.equal(variables.input.parameter, true);
  assert.equal(language, 'swift');
  assert.equal(optimized, false);
  assert.equal(variables.page.type, 'const Swift::Int?');
  assert.equal(variables.query.type, 'Swift::String?');
  assert.equal(variables.enabled.type, 'Swift::Bool?');
  assert.equal('local' in variables.enabled, false);
  assert.doesNotMatch(variables.unsupported.type, /Int\?$/);
});

test('discover an Xcode build and relocate the first statement from a static library', {
  skip: process.platform !== 'darwin',
}, async t => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'meu debug map-')));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const home = process.env.MEU_HOME;
  process.env.MEU_HOME = join(cwd, 'meu-home');
  t.after(() => {
    if (home === undefined) delete process.env.MEU_HOME;
    else process.env.MEU_HOME = home;
  });
  const app = join(cwd, 'DerivedData/Probe/Build/Products/Debug/Probe.app');
  const appId = 'org.meu.test.' + process.pid;
  await mkdir(app, { recursive: true });
  // A different host bundle can contain the exact same module. An incomplete
  // dSYM from another target must not prevent discovery of a valid build.
  await writeFile(join(app, 'Info.plist'), JSON.stringify({ CFBundleIdentifier: appId + '.other' }));
  await mkdir(join(app, '../Incomplete.dSYM'));
  await writeFile(join(cwd, 'Probe.m'), [
    'extern void sink(long);',
    'void probe(long input) {',
    '  long price = input + 1;',
    '  sink(price); sink(price + 1);',
    '}',
  ].join('\n'));
  const run = (...args) => execFileSync('xcrun', args, { cwd, encoding: 'utf8' });
  run('clang', '-arch', 'arm64', '-g', '-O0', '-c', join(cwd, 'Probe.m'), '-o', 'Probe.o');
  run('libtool', '-static', '-o', 'libProbe.a', 'Probe.o');
  const binary = join(app, 'Probe');
  run('clang', '-arch', 'arm64', '-dynamiclib', '-undefined', 'dynamic_lookup',
    '-Wl,-all_load', 'libProbe.a', '-o', binary);
  const uuid = run('dwarfdump', '--uuid', binary).split(' ')[1].replaceAll('-', '').toLowerCase();
  const location = { file: 'Probe.m', line: 4 };
  let calls = 0;
  const session = iosSession(cwd, async () => {
    calls++;
    if (calls === 1) throw new Error('Image lookup failed');
    return [{ path: 'Probe', uuid }];
  }, appId);
  await assert.rejects(resolveSource(location, null, session), /Image lookup failed/);
  const result = await resolveSource(location, null, session);
  assert.equal(result.method, 'probe');
  assert.equal(result.variables.input.parameter, true);
  assert.ok(result.variables.price.offsets.length);
  const generated = join(process.env.MEU_HOME, 'dsym', uuid, 'Probe');
  assert.match(run('dwarfdump', '--uuid', generated).replaceAll('-', '').toLowerCase(), new RegExp(uuid));
  // The generated dSYM is sufficient even when the archive is no longer present.
  await rename(join(cwd, 'libProbe.a'), join(cwd, 'hidden.a'));
  const repeated = await resolveSource(location, null, session);
  await rename(join(cwd, 'hidden.a'), join(cwd, 'libProbe.a'));
  assert.notEqual(repeated, result);
  assert.deepEqual(repeated, result);
  await resolveSource({ ...location, line: 3 }, null, session);
  assert.equal(calls, 4, 'each query sees the currently loaded images');
  const other = iosSession(cwd, async () => [{ path: 'Probe', uuid: '0'.repeat(32) }], appId);
  await assert.rejects(resolveSource(location, null, other), /No matching Xcode build.*#build$/);
  // A different executable UUID must not hide a matching framework.
  const path = 'Frameworks/Search.framework/Search';
  await mkdir(join(app, 'Frameworks/Search.framework'), { recursive: true });
  run('clang', '-arch', 'arm64', '-dynamiclib', '-undefined', 'dynamic_lookup', 'Probe.o', '-o', join(app, path));
  const framework = run('dwarfdump', '--uuid', join(app, path)).split(' ')[1].replaceAll('-', '').toLowerCase();
  // Loading another framework after the first query must expose duplicate sources.
  const originalImages = session.sdkScript.exports.loadedImages;
  session.sdkScript.exports.loadedImages = async () => [{ path: 'Probe', uuid }, { path, uuid: framework }];
  await assert.rejects(resolveSource(location, null, session), /Multiple matches .*Probe\.m in the build\..*#ambiguous$/);
  session.sdkScript.exports.loadedImages = originalImages;
  const mixed = iosSession(cwd, async () => [
    { path: 'Probe', uuid: '0'.repeat(32) }, { path, uuid: framework },
  ], appId);
  assert.equal((await resolveSource(location, null, mixed)).uuid, framework);

  run('dsymutil', binary, '-o', app + '.dSYM');
  // Only the adjacent dSYM can resolve the source now.
  await rm(generated);
  await rm(join(cwd, 'libProbe.a'));
  const binaryOnly = iosSession(cwd, async () => [{ path: 'Probe', uuid }], appId);
  await rename(app + '.dSYM', join(cwd, 'saved.dSYM'));
  await assert.rejects(resolveSource(location, null, binaryOnly), /Could not generate.*#symbols$/);
  await rename(join(cwd, 'saved.dSYM'), app + '.dSYM');
  const fresh = iosSession(cwd, session.sdkScript.exports.loadedImages, appId);
  const linked = await resolveSource(location, null, fresh);
  assert.equal(calls, 5);
  assert.equal(Number(linked.address), Number(result.address));

  // The original static library is gone. A matching dSYM in another products directory
  // must win even when the binary is encountered first.
  const products = join(app, '../..');
  for (const name of ['ZSymbols', 'ASymbols']) {
    const dir = join(products, name);
    await mkdir(dir);
    const dsym = join(dir, 'Probe.dSYM');
    await rename(app + '.dSYM', dsym);
    assert.deepEqual(await resolveSource(location, null, fresh), linked);
    await rename(dsym, app + '.dSYM');
  }

  const newSession = () => iosSession(cwd, session.sdkScript.exports.loadedImages, appId);
  const config = join(cwd, '.meu/config.json');
  await mkdir(join(cwd, '.meu'));
  const custom = 'ios/DerivedData';
  const options = JSON.stringify({ ios: { debugger: { derivedDataPath: custom } } });
  await writeFile(config, options);
  // The default build is still present, but an explicit path disables fallback.
  await assert.rejects(resolveSource(location, null, newSession()), /No matching Xcode build found in .*ios\/DerivedData.*#build$/);
  await rm(config);
  await mkdir(join(cwd, 'ios'));
  await rename(join(cwd, 'DerivedData/Probe'), join(cwd, custom));
  const retry = newSession();
  await assert.rejects(resolveSource(location, null, retry), /No matching Xcode build found for the running app\..*#build$/);
  await writeFile(config, options);
  assert.deepEqual(await resolveSource(location, null, retry), linked);
});
