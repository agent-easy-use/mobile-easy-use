// Android's ResStringPool_header, ResXMLTree_attrExt and ResXMLTree_attribute:
// https://android.googlesource.com/platform/frameworks/base/+/master/libs/androidfw/include/androidfw/ResourceTypes.h
const POOL = 1, XML = 3, NAMESPACE = 0x100, START = 0x102, END = 0x103, MAP = 0x180;
const NONE = 0xffffffff, STRING = 3, BOOLEAN = 0x12;
const android = 'http://schemas.android.com/apk/res/android';
// Match Android attributes by their public android.R.attr IDs.
const ids = {
  name: 0x01010003, exported: 0x01010010,
  authorities: 0x01010018, targetPackage: 0x01010021, maxSdkVersion: 0x01010271,
};

function check(valid) {
  if (!valid) throw new Error('Invalid or unsupported binary AndroidManifest.xml');
}

function chunk(type, headerSize, size) {
  const b = Buffer.alloc(size);
  b.writeUInt16LE(type);
  b.writeUInt16LE(headerSize, 2);
  b.writeUInt32LE(size, 4);
  return b;
}

function blockAt(data, offset) {
  check(offset + 8 <= data.length);
  const size = data.readUInt32LE(offset + 4);
  check(size >= 8 && size % 4 === 0 && offset + size <= data.length);
  return data.subarray(offset, offset + size);
}

// Keep every original string index and byte offset. Append new offsets before
// the string data and new strings after it. No host node needs remapping.
function stringPool(pool, map) {
  check(pool.readUInt16LE() === POOL && pool.readUInt16LE(2) === 28 && !pool.readUInt32LE(12));
  const count = pool.readUInt32LE(8), start = pool.readUInt32LE(20);
  check(start >= 28 + count * 4 && start <= pool.length && map.length <= 8 + count * 4);
  const utf8 = Boolean(pool.readUInt32LE(16) & 0x100);
  const encoding = utf8 ? 'utf8' : 'utf16le';
  const added = [];

  function read(index) {
    check(index < count);
    let pos = start + pool.readUInt32LE(28 + index * 4);
    // UTF-8 entries carry both a UTF-16 character count and a byte count.
    function length8() {
      const n = pool.readUInt8(pos++);
      return n & 128 ? (n & 127) * 256 + pool.readUInt8(pos++) : n;
    }
    let bytes;
    if (utf8) {
      length8();
      bytes = length8();
    } else {
      let n = pool.readUInt16LE(pos);
      pos += 2;
      if (n & 0x8000) {
        n = (n & 0x7fff) * 65536 + pool.readUInt16LE(pos);
        pos += 2;
      }
      bytes = n * 2;
    }
    check(pos + bytes < pool.length);
    return pool.toString(encoding, pos, pos + bytes);
  }

  function add(text, id = 0) {
    const index = added.findIndex(s => s.text === text && s.id === id);
    if (index >= 0) return count + index;
    const data = Buffer.from(text, encoding);
    check(text.length < 0x8000 && (!utf8 || data.length < 0x8000));
    const length8 = n => n < 128 ? [n] : [128 | (n >> 8), n & 255];
    const prefix = utf8 ? [...length8(text.length), ...length8(data.length)] : [text.length & 255, text.length >> 8];
    added.push({ text, id, bytes: Buffer.concat([Buffer.from(prefix), data, Buffer.alloc(utf8 ? 1 : 2)]) });
    return count + added.length - 1;
  }

  function finish() {
    const total = count + added.length;
    const offsets = Buffer.alloc(added.length * 4);
    // Resource IDs are indexed by attribute name string index. Ordinary
    // strings have ID zero, including the gap after the original map.
    const resources = chunk(MAP, 8, 8 + total * 4);
    map.copy(resources, 8, 8);
    let offset = pool.length - start;
    for (const [i, item] of added.entries()) {
      offsets.writeUInt32LE(offset, i * 4);
      resources.writeUInt32LE(item.id, 8 + (count + i) * 4);
      offset += item.bytes.length;
    }
    const strings = Buffer.concat([pool.subarray(0, start), offsets, pool.subarray(start),
      ...added.map(s => s.bytes), Buffer.alloc((4 - offset % 4) % 4)]);
    strings.writeUInt32LE(strings.length, 4);
    strings.writeUInt32LE(total, 8);
    strings.writeUInt32LE(pool.readUInt32LE(16) & ~1, 16); // Appending clears SORTED_FLAG.
    strings.writeUInt32LE(start + offsets.length, 20);
    return [strings, resources];
  }
  return { read, add, finish };
}

// Only emit empty MEU elements. Android expects attributes in resource ID order.
function element(pool, namespace, tag, attrs) {
  const name = pool.add(tag);
  const keys = Object.keys(attrs).sort((a, b) => ids[a] - ids[b]);
  const start = chunk(START, 16, 36 + keys.length * 20);
  const end = chunk(END, 16, 24);
  for (const node of [start, end]) {
    node.writeUInt32LE(NONE, 12); // No comment
    node.writeUInt32LE(NONE, 16); // Unqualified tag
    node.writeUInt32LE(name, 20);
  }
  start.writeUInt16LE(20, 24); // First attribute relative to attrExt
  start.writeUInt16LE(20, 26); // Bytes per attribute
  start.writeUInt16LE(keys.length, 28);
  for (const [i, key] of keys.entries()) {
    const pos = 36 + i * 20;
    const boolean = key === 'exported';
    check(Object.hasOwn(ids, key) && (boolean ? attrs[key] === false : typeof attrs[key] === 'string'));
    const value = boolean ? 0 : pool.add(attrs[key]);
    start.writeUInt32LE(namespace, pos);
    start.writeUInt32LE(pool.add(key, ids[key]), pos + 4);
    start.writeUInt32LE(boolean ? NONE : value, pos + 8);
    start.writeUInt16LE(8, pos + 12);
    start[pos + 15] = boolean ? BOOLEAN : STRING;
    start.writeUInt32LE(value, pos + 16);
  }
  return [start, end];
}

export function readManifest(data) {
  check(data.length >= 8 && data.readUInt16LE() === XML && data.readUInt16LE(2) === 8 && data.readUInt32LE(4) === data.length);
  const strings = blockAt(data, 8);
  const map = blockAt(data, 8 + strings.length);
  check(map.readUInt16LE() === MAP && map.readUInt16LE(2) === 8);
  const pool = stringPool(strings, map);
  const nodes = 8 + strings.length + map.length;
  const host = { permissions: [], instruments: [], providers: [] };
  const stack = [];
  let open, close, namespace;

  function attributes(node, keys) {
    const attrs = Object.create(null);
    const size = node.readUInt16LE(26), count = node.readUInt16LE(28);
    let pos = 16 + node.readUInt16LE(24);
    check(size >= 20 && pos >= 36 && pos + count * size <= node.length);
    for (let i = 0; i < count; i++, pos += size) {
      const index = node.readUInt32LE(pos + 4);
      const ns = node.readUInt32LE(pos);
      let key;
      if (ns === NONE) {
        key = pool.read(index);
        if (key !== 'package' && key !== 'split') continue;
      } else {
        if (pool.read(ns) !== android || 8 + index * 4 >= map.length) continue;
        const id = map.readUInt32LE(8 + index * 4);
        key = keys.find(name => ids[name] === id);
      }
      if (!keys.includes(key)) continue;
      check(!Object.hasOwn(attrs, key));
      const type = node[pos + 15], value = node.readUInt32LE(pos + 16);
      if (key === 'maxSdkVersion' || key === 'split') attrs[key] = true;
      else {
        check(type === STRING);
        attrs[key] = pool.read(value);
      }
    }
    return attrs;
  }

  // Read only direct children at the two insertion sites. In particular,
  // <queries><provider> is unrelated to the application's own providers.
  for (let pos = nodes; pos < data.length;) {
    const node = blockAt(data, pos);
    const type = node.readUInt16LE();
    if (type === START || type === END || type === NAMESPACE) {
      check(node.readUInt16LE(2) === 16 && node.length >= (type === START ? 36 : 24));
    }
    if (type === NAMESPACE && !stack.length && pool.read(node.readUInt32LE(20)) === android) {
      namespace = node.readUInt32LE(20);
    } else if (type === START) {
      const tag = pool.read(node.readUInt32LE(20));
      if (!stack.length) {
        check(tag === 'manifest' && !host.package);
        Object.assign(host, attributes(node, ['package', 'split']));
      } else if (stack.length === 1) {
        if (tag === 'application') {
          check(!open);
          open = pos;
        } else if (tag === 'uses-permission') host.permissions.push(attributes(node, ['name', 'maxSdkVersion']));
        else if (tag === 'instrumentation') host.instruments.push(attributes(node, ['name', 'targetPackage']));
      } else if (stack.length === 2 && stack[1] === 'application' && tag === 'provider') {
        host.providers.push(attributes(node, ['name', 'authorities']));
      }
      stack.push(tag);
    } else if (type === END) {
      const tag = pool.read(node.readUInt32LE(20));
      check(stack.pop() === tag);
      if (tag === 'application' && stack.length === 1) close = pos;
    }
    pos += node.length;
  }
  if (!open || !close || host.split || !host.package) throw new Error('Expected a standalone APK');
  check(!stack.length && namespace !== undefined);

  function insert({ permission, instrumentation, provider }) {
    const before = [];
    if (permission) before.push(...element(pool, namespace, 'uses-permission', permission));
    if (instrumentation) before.push(...element(pool, namespace, 'instrumentation', instrumentation));
    const inside = element(pool, namespace, 'provider', provider);
    const result = Buffer.concat([data.subarray(0, 8), ...pool.finish(), data.subarray(nodes, open),
      ...before, data.subarray(open, close), ...inside, data.subarray(close)]);
    result.writeUInt32LE(result.length, 4);
    return result;
  }
  return { host, insert };
}
