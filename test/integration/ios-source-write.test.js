import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareScalarWrite, optionalIsNil } from '../../sdk/ios/common/debugger/scalar.js';
import { loadModule } from '../mcp/helpers/server-modules.js';
import { createOverride } from '../../sdk/common/override.js';

const slot = { type: 'Swift::Int', register: 29, offsets: [-32] };
const prepare = (variable, value) => prepareScalarWrite(variable, 'price', value);

test('iOS rejects parameter overrides before choosing a writer', async () => {
  const { prepareWrite } = await loadModule('../../../sdk/ios/common/debugger/write.js', {
    'frida-objc-bridge': { default: {} },
  });
  for (const variable of [slot, { type: 'BOOL', register: 0 },
    { ...slot, type: 'NSString *' }, { ...slot, type: 'Swift::String?' }]) {
    const variables = { input: { ...variable, parameter: true } };
    for (const value of [1, () => 1]) {
      assert.throws(() => prepareWrite({ variables }, 'input', value), /Cannot override a parameter: input/);
    }
  }
  assert.equal(typeof prepareWrite({ variables: { price: slot } }, 'price', 1), 'function');
});

test('reference and Optional writes require matching language and an unoptimized stack local', async () => {
  const { prepareWrite } = await loadModule('../../../sdk/ios/common/debugger/write.js', {
    'frida-objc-bridge': { default: {} },
  });
  for (const [type, language, value] of [
    ['Swift::Int?', 'swift', 1], ['Swift::String', 'swift', 'ok'], ['Swift::String?', 'swift', null],
    ['NSString *', 'objc', 'ok'], ['NSNumber *', 'objc_plus_plus', 2],
  ]) {
    const variables = { item: { ...slot, type } };
    const target = { variables, language, optimized: false };
    assert.equal(typeof prepareWrite(target, 'item', value), 'function');
    for (const optimized of [true, undefined]) {
      assert.throws(() => prepareWrite({ ...target, optimized }, 'item', value), /without optimizations/);
    }
    assert.throws(() => prepareWrite({ ...target, language: 'c' }, 'item', value), /in this language/);
    const indirect = { item: { ...slot, type, offsets: [-8, 0] } };
    assert.throws(() => prepareWrite({ ...target, variables: indirect }, 'item', value), /after initialization/);
  }
});

test('iOS validates storage and fixed values before listening', () => {
  for (const variable of [
    { ...slot, offsets: [-32, 0] }, { ...slot, register: 0 },
    { type: 'int' }, { type: 'int', register: 30 }, { type: 'float', register: 2 },
    { ...slot, type: 'Swift::String' }, { ...slot, type: 'const int' },
  ]) assert.throws(() => prepare(variable, 1), /Unsupported|Cannot modify/);
  for (const value of [1.1, NaN, Infinity, '42', true, 2 ** 53]) {
    assert.throws(() => prepare(slot, value), /integer/);
  }
  assert.throws(() => prepare({ ...slot, type: 'UInt8' }, 256), /integer/);
  assert.throws(() => prepare({ ...slot, type: 'UInt64' }, -1), /integer/);
  assert.throws(() => prepare({ ...slot, type: 'BOOL' }, 1), /boolean/);
  assert.throws(() => prepare({ ...slot, type: 'float' }, 1e50), /finite/);
});

test('iOS writes the correct width and validates each computed value', () => {
  const writes = [];
  const context = { fp: { add(offset) {
    assert.equal(offset, -32);
    return { writeS64: v => writes.push(v), writeU8: v => writes.push(v), writeFloat: v => writes.push(v) };
  } } };
  const write = prepare(slot, ({ get }) => get('count') * 2);
  write(context, () => 5);
  assert.throws(() => write(context, () => Infinity), /integer/);
  prepare({ ...slot, type: 'Swift::Bool' }, true)(context);
  prepare({ ...slot, type: 'float' }, 1.5)(context);
  assert.deepEqual(writes, [10, 1, 1.5]);
});

test('concurrent removals share an attempt and can retry a failed detach', async () => {
  let attempts = 0;
  const override = createOverride({ source: async () => async () => {
    if (++attempts === 1) throw new Error('remove failed');
  } });
  const id = await override.source({ file: 'Example.m', line: 1 }, { count: 1 });
  await Promise.all([1, 2].map(() => assert.rejects(override.remove(id), /remove failed/)));
  assert.equal(attempts, 1);
  await Promise.all([override.remove(id), override.remove(id)]);
  assert.equal(attempts, 2);
  assert.deepEqual(override.list(), []);
});

test('Swift optional tags preserve false, zero and nil without touching adjacent slots', () => {
  for (const [kind, width, value] of [['Bool', 0, false], ['UInt8', 1, 0], ['Int16', 2, 12],
    ['Float', 4, 1.5], ['Double', 8, 2], ['Int', 8, 42]]) {
    const bytes = Buffer.alloc(10, 0xff);
    const address = {
      add: i => ({ writeU8: v => bytes[i] = v, readU8: () => bytes[i] }),
      writeU8: v => bytes[0] = v, readU8: () => bytes[0],
      writeS16: v => bytes.writeInt16LE(v), writeFloat: v => bytes.writeFloatLE(v),
      writeDouble: v => bytes.writeDoubleLE(v), writeS64: v => bytes.writeBigInt64LE(BigInt(v)),
    };
    const local = { ...slot, type: 'Swift::' + kind + '?' };
    const context = { fp: { add: () => address } };
    for (const input of [null, value, null]) {
      prepare(local, input)(context);
      assert.equal(optionalIsNil(address, kind), input === null);
      assert.equal(bytes[width + 1], 0xff);
    }
    assert.throws(() => prepare({ ...local, offsets: [-32, 0] }, null), /after initialization/);
  }
});
