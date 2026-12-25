import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

async function loadTree(platform, mocks) {
  const source = await fs.readFile(new URL(`../../sdk/${platform}/inspect/ui/tree.js`, import.meta.url), 'utf8');
  const mod = new vm.SourceTextModule(source, { identifier: `${platform}-tree.js` });
  await mod.link(specifier => {
    const mock = mocks[specifier];
    if (!mock) throw new Error(`Unexpected import: ${specifier}`);
    const synthetic = new vm.SyntheticModule(Object.keys(mock), function () {
      for (const [k, v] of Object.entries(mock)) this.setExport(k, v);
    });
    return synthetic;
  });
  await mod.evaluate();
  return mod.namespace.tree;
}

test('Android tree includes semantic fields only when present', async () => {
  const appPkg = 'com.example.demo';
  const resources = {
    getResourceTypeName: id => (id === 100 || id === 200 ? 'id' : (() => { throw new Error('NotFoundException'); })()),
    getResourceEntryName: id => (id === 100 ? 'refresh' : id === 200 ? 'text1' : (() => { throw new Error('NotFoundException'); })()),
    getResourcePackageName: id => (id === 100 ? appPkg : id === 200 ? 'android' : (() => { throw new Error('NotFoundException'); })()),
  };
  const makeView = (cls, opts = {}) => ({
    $className: cls,
    getId: () => opts.id ?? -1,
    getResources: () => opts.resources ?? resources,
    getText: () => opts.text ?? null,
    getContentDescription: () => opts.desc ?? null,
    isClickable: () => Boolean(opts.clickable),
    getWidth: () => opts.width ?? 100,
    getHeight: () => opts.height ?? 50,
    getChildCount: () => (opts.children ?? []).length,
    getChildAt: i => opts.children[i],
  });

  const button = makeView('android.widget.Button', { id: 100, text: 'Refresh', desc: 'Reload feed', clickable: true });
  const sysText = makeView('android.widget.TextView', { id: 200, text: 'Title' });
  const dynamic = makeView('android.widget.TextView', { id: 999, text: '' });
  const root = makeView('android.widget.FrameLayout', { children: [button, sysText, dynamic] });

  const Group = { class: { isInstance: v => v.getChildCount() > 0 } };
  const TextView = { class: { isInstance: v => v.$className.includes('TextView') || v.$className.includes('Button') } };
  const ActivityThread = { currentApplication: () => ({ getPackageName: () => appPkg }) };
  const classes = {
    'android.view.ViewGroup': Group,
    'android.widget.TextView': TextView,
    'android.app.ActivityThread': ActivityThread,
  };
  const Java = {
    use: name => classes[name] ?? { name },
    cast: view => view,
  };

  const tree = await loadTree('android', {
    'frida-java-bridge': { default: Java },
    '../../common/main-thread.js': { runOnMainThread: fn => Promise.resolve(fn()) },
    '../../element/target.js': { resolveView: () => root },
    './layout.js': { localBounds: v => ({ x: 0, y: 0, width: v.getWidth(), height: v.getHeight() }) },
  });

  const result = await tree('R.id.root', 2);
  assert.deepEqual(Object.keys(result).sort(), ['bounds', 'children', 'className', 'target']);

  const [b, s, d] = result.children;
  assert.equal(b.resourceId, 'R.id.refresh');
  assert.equal(b.text, 'Refresh');
  assert.equal(b.contentDescription, 'Reload feed');
  assert.equal(b.clickable, true);

  assert.equal(s.resourceId, 'android:id/text1');
  assert.equal(s.text, 'Title');
  assert.equal('contentDescription' in s, false);
  assert.equal('clickable' in s, false);

  assert.equal('resourceId' in d, false);
  assert.equal('text' in d, false);
  assert.equal('contentDescription' in d, false);
  assert.equal('clickable' in d, false);
});

test('iOS tree includes semantic fields only when present', async () => {
  const UIControl = { kind: 'UIControl' };
  const makeView = (cls, opts = {}) => ({
    $className: cls,
    accessibilityIdentifier: () => opts.identifier ?? null,
    accessibilityLabel: () => opts.label ?? null,
    respondsToSelector_: sel => (sel === 'text' && 'text' in opts) || (sel === 'currentTitle' && 'title' in opts),
    text: () => opts.text ?? null,
    currentTitle: () => opts.title ?? null,
    isKindOfClass_: c => c === UIControl && Boolean(opts.control),
    isUserInteractionEnabled: () => opts.interactive ?? true,
    bounds: () => ({ width: 80, height: 40 }),
    subviews: () => ({ count: () => (opts.children ?? []).length, objectAtIndex_: i => opts.children[i] }),
  });

  const button = makeView('UIButton', { identifier: 'pay.submit', label: 'Pay', title: 'Submit', control: true, interactive: true });
  const label = makeView('UILabel', { text: 'Total' });
  const disabledCtrl = makeView('UISwitch', { identifier: 'toggle', control: true, interactive: false });
  const container = makeView('UIView', { children: [button, label, disabledCtrl] });

  const ObjC = {
    classes: { UIControl },
    selector: name => name,
  };

  const tree = await loadTree('ios', {
    'frida-objc-bridge': { default: ObjC },
    '../../common/main-thread.js': { runOnMainThread: fn => Promise.resolve(fn()) },
    '../../element/target.js': { resolveView: () => container },
    './layout.js': {
      rect: r => ({ x: 0, y: 0, width: r.width, height: r.height }),
      pixels: (r, scale) => ({ x: r.x * scale, y: r.y * scale, width: r.width * scale, height: r.height * scale }),
      scaleFor: () => 2,
    },
  });

  const result = await tree('root', 2);
  assert.deepEqual(Object.keys(result).sort(), ['bounds', 'children', 'className', 'target']);

  const [b, l, c] = result.children;
  assert.equal(b.identifier, 'pay.submit');
  assert.equal(b.label, 'Pay');
  assert.equal(b.text, 'Submit');
  assert.equal(b.clickable, true);

  assert.equal(l.text, 'Total');
  assert.equal('identifier' in l, false);
  assert.equal('label' in l, false);
  assert.equal('clickable' in l, false);

  assert.equal(c.identifier, 'toggle');
  assert.equal('clickable' in c, false);
});
