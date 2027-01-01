import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
// Use the same bundled TypeScript and standard library as the SDK compiler.
import ts from 'frida-compile/ext/typescript.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const lib = fileURLToPath(import.meta.resolve('frida-compile/ext/lib.es2022.d.ts'));

function check(platform, source) {
  const declaration = path.join(root, `sdk/${platform}/index.d.ts`);
  const input = path.join(root, `sdk/${platform}/declaration-check.ts`);
  const readFile = (name) => {
    if (name === input) return source;
    try { return fs.readFileSync(name, 'utf8'); } catch { return undefined; }
  };
  const host = {
    getSourceFile(name, version) {
      const text = readFile(name);
      return text === undefined ? undefined : ts.createSourceFile(name, text, version, true);
    },
    getDefaultLibFileName: () => lib,
    writeFile() {},
    getCurrentDirectory: () => root,
    getCanonicalFileName: name => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    fileExists: name => name === input || fs.existsSync(name),
    readFile,
  };
  const program = ts.createProgram([declaration, input], {
    noEmit: true,
    strict: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    types: ['frida-gum'],
    lib: [lib],
  }, host);
  assert.equal(ts.formatDiagnostics(ts.getPreEmitDiagnostics(program), host), '');
}

for (const platform of ['android', 'ios']) {
  test(`${platform} public APIs compile and reject invalid calls`, () => {
    const android = platform === 'android';
    const prefix = android ? 'Android' : 'IOS';
    const definition = android
      ? "{ className: 'Flags', method: 'enabled', argumentTypes: [] }"
      : "{ className: 'Flags', selector: '- enabled' }";
    const target = android ? 'R.id.submit' : "'submit'";
    const instance = android ? "Java.use('Flags').$new()" : 'ObjC.classes.Flags.alloc().init()';
    const field = android ? "{ instance, field: 'enabled' }" : "{ instance, property: 'enabled' }";
    check(platform, `export {};
      const platform: '${platform}' = runtimeStatus().platform;
      const target = ${target};
      const { expect, describe, test } = Test.create();
      describe('sync', () => test('case', async () => {}));
      describe('ignored sync value', () => 1);
      // @ts-expect-error registration must finish synchronously
      describe('async', async () => {});
      // @ts-expect-error an ordinary function cannot return a promise either
      describe('promise', () => Promise.resolve());
      expect(await inspect.ui.isFocused(target)).toBe(true);
      // @ts-expect-error UI observation belongs to inspect.ui
      expect(target).toExist();
      // @ts-expect-error UI observation belongs to inspect.ui
      expect(target).toBeVisible();
      // @ts-expect-error UI observation belongs to inspect.ui
      expect(target).toBeHidden();
      // @ts-expect-error UI observation belongs to inspect.ui
      expect(target).toBeFocused();
      // @ts-expect-error UI observation belongs to inspect.ui
      expect(target).toBeEnabled();
      // @ts-expect-error UI observation belongs to inspect.ui
      expect(target).toSatisfy(() => true);
      const view = await element.findUiView(target);
      if (view) await drive.click(view);
      declare const inputTarget: ${prefix}ScreenTarget;
      const click: void = await drive.click(inputTarget);
      const press: void = await drive.longPress(inputTarget);
      const input: void = await drive.input(inputTarget, 'hello');
      const scroll: void = await drive.scroll(inputTarget, 'up');
      // @ts-expect-error input targets require both coordinates
      drive.click({ x: 1 });
      await drive.click({ x: 1, y: 2 });
      await drive.input(target, 'hello');
      await drive.longPress(target);
      await drive.scroll(target, 'up');
      await drive.wait(target, 'visible');
      await drive.waitUntil(async () => true);
      const mainValue: number = await common.runOnMainThread(() => 42);
      const treeNode: ${prefix}UITreeNode = await inspect.ui.tree(target, 0);
      const layout: ${prefix}UILayout = await inspect.ui.layout(target);
      const width: number = layout.width;
      const style: ${prefix}UIStyle = await inspect.ui.style(target);
      const translation: number | undefined = style.transform?.${android ? 'translationX' : 'tx'};
      const visibility: 'full' | 'partial' | 'none' = style.visible;
      const visibleBounds: ${prefix}UIRect | undefined = style.visibleBounds;
      const background: string | null | undefined = style.backgroundColor;
      const bitmapWidth: number | undefined = style.image?.bitmapWidth;
      const bitmapHeight: number | undefined = style.image?.bitmapHeight;
      const mode: string | undefined = style.image?.${android ? 'scaleType' : 'contentMode'};
      // @ts-expect-error image scaling follows each platform's own terminology
      style.image?.${android ? 'contentMode' : 'scaleType'};
      const sourceText: string | undefined = style.text?.content;
      const fontSize: number | undefined = style.text?.fontSize;
      const textColor: string | null | undefined = style.text?.color;
      ${android ? 'const widths: number[] | undefined = style.text?.lineWidths;' : '// @ts-expect-error iOS does not report line widths\n      style.text?.lineWidths;'}
      ${android ? 'if (style.text?.ellipsized) { const displayed: string | undefined = style.text.displayedText; }' : '// @ts-expect-error iOS does not report ellipsized text\n      style.text?.displayedText;'}
      // @ts-expect-error style reports visibility instead of container flags
      style.clipping;
      // @ts-expect-error style requires a target
      await inspect.ui.style();
      const insets: ${prefix}UIInsets = layout.${android ? 'padding' : 'layoutMargins'};
      // @ts-expect-error coordinates belong to tree
      await inspect.ui.layout(target, 'screen');
      // @ts-expect-error positions use tree(target, 0, 'window')
      await inspect.ui.layoutInWindow(target);
      const treeBounds: ${prefix}UIRect | undefined = treeNode.bounds;
      await inspect.ui.tree(target, 2, 'target');
      // @ts-expect-error unknown tree coordinate space
      await inspect.ui.tree(target, 2, 'global');
      const nodeText: string | undefined = treeNode.text;
      ${android
        ? 'const nodeResId: string | undefined = treeNode.resourceId; const nodeDesc: string | undefined = treeNode.contentDescription;'
        : 'const nodeId: string | undefined = treeNode.identifier; const nodeLabel: string | undefined = treeNode.accessibilityLabel;'}
      const thread: string | null = common.currentThreadName();
      const definition: ${prefix}MethodDefinition = ${definition};
      const installation: Promise<string> = override.method(definition, ${android ? 'true' : '1'});
      const overrideId = await installation;
      const removed: Promise<void> = override.remove(overrideId);
      const instance${android ? ': Java.Wrapper' : ''} = ${instance};
      const fieldId: string = await override.field(${field}, 1);
      await override.remove(fieldId);
      declare const location: ${android ? 'AndroidSourceDefinition' : 'IOSOverrideSourceDefinition'};
      ${android ? `
      declare const overrides: Record<string, number> | undefined;
      await override.source(location, undefined, null);
      await override.source(location, overrides, null);
      ` : `
      await override.source(location, { count: ({ get }) => get('count') + 1, enabled: true });
      await override.source(location, { title: 'fruit', count: null, items: [1, 'two'], config: { enabled: true } });
      // @ts-expect-error iOS source callbacks must be synchronous
      override.source(location, { count: async () => 1 });
      // @ts-expect-error iOS cannot return early
      override.source(location, { count: 1 }, 2);
      `}
      // @ts-expect-error a location alone specifies no change
      override.source(location);
      // @ts-expect-error omitting both actions specifies no change
      override.source(location, undefined, undefined);
      const logs = await inspect.log.watch(['ApiDemo']);
      const records: ${prefix}LogSnapshot = await inspect.current(logs);
      // @ts-expect-error successful snapshots have no ok flag
      records.ok;
      // @ts-expect-error log records do not contain method status
      records.data[0].status;
      const threadId: number = (await inspect.stop(logs)).data[0].threadId;
      // @ts-expect-error log watches take only tags
      await inspect.log.watch(['ApiDemo'], { detailed: true });
      // @ts-expect-error metadata is always included in method records
      await inspect.method.watch(definition, { detailed: true });
      // @ts-expect-error metadata is always included in source records
      await inspect.source.watch(location, { detailed: true });
      const sourceId = await inspect.source.watch(location);
      const source: ${prefix}SourceSnapshot = await inspect.stop(sourceId);
      const threadName: string | null = source.data[0].threadName;
      // @ts-expect-error hits have no ID
      source.data[0].hitId;
      // @ts-expect-error a source snapshot cannot be assigned to a log snapshot
      const wrong: ${prefix}LogSnapshot = source;
      const methods = await inspect.method.watch(definition, {
        stack: 5, enter: ({ receiver, args }) => ({ receiver, args }),
        leave: ({ result, exception }) => ({ result, exception }),
      });
      const snapshot: ${prefix}MethodSnapshot = await inspect.current(methods);
      const timestamp: string = snapshot.data[0].timestamp;
      // @ts-expect-error method calls have no ID
      snapshot.data[0].callId;
      await inspect.stop(methods);
      // @ts-expect-error action-scoped overrides are no longer an entry point
      override.run([], () => {});
      // @ts-expect-error legacy types must not suggest a second override contract
      const legacy: ${prefix}OverrideApi = {};
      // @ts-expect-error installation must be awaited before removal
      installation();
      // @ts-expect-error method definitions use className
      override.method({ target: 'Flags', ${android ? "method: 'enabled'" : "selector: '- enabled'"} }, 1);
      // @ts-expect-error stack is a frame count
      inspect.method.watch(definition, { stack: true });
      // @ts-expect-error UI paths must not be empty
      element.findUiView([]);
      // @ts-expect-error waits do not accept screen coordinates
      drive.wait({ x: 1, y: 2 }, 'visible');
      // @ts-expect-error watcher results must be awaited
      const synchronous: ${prefix}LogSnapshot = inspect.current(logs);
      ${android ? `
      await override.source({ file: './Flags.java', line: 12 }, { local: 1 });
      // @ts-expect-error override.source requires a source location
      override.source({ className: 'Flags', method: 'enabled', fileLine: 12 }, { local: 1 });
      const codeWatch = await inspect.source.watch({ file: './Flags.java', line: 12 });
      const boundMethod: string | null | undefined = (await inspect.current(codeWatch)).location?.method;
      // @ts-expect-error Android inspect.source accepts source locations only
      inspect.source.watch({ className: 'Flags', method: 'enabled', fileLine: 12 });
      await drive.click('R.id.submit');
      await element.findUiView('android.R.id.content');
      await inspect.ui.tree(['id::android.R.id.content', 'id::R.id.panel']);
      await drive.wait(['id::R.id.panel', 'text::Submit'], 'visible');
      await override.field({ className: 'Flags', field: 'enabled' }, true);
      // @ts-expect-error className and instance are mutually exclusive
      override.field({ className: 'Flags', instance, field: 'enabled' }, true);
      ` : `
      await override.source({ file: '/src/Flags.m', line: 12 }, { local: 1 });
      await inspect.source.watch({ file: '/src/Flags.m', line: 12, condition: ({ get }) => get('price') > 0 },
        { capture: { value: 'price', double: ({ get }) => get('price') * 2 } });
      // @ts-expect-error conditions require synchronous callbacks
      inspect.source.watch({ file: '/src/Flags.m', line: 12, condition: 'price > 0' });
      common.findClass('Flags', ['- enabled']);
      const unknownLevel: IOSLogRecord['level'] = null;
      // @ts-expect-error iOS gesture duration is fixed
      drive.longPress(target, 800);
      // @ts-expect-error iOS gesture distance is fixed
      drive.scroll(target, 'up', 500);
      // @ts-expect-error the IOS namespace was removed
      IOS.input.click(target);
      // @ts-expect-error iOS properties require an instance
      override.field({ className: 'Flags', property: 'enabled' }, 1);
      // @ts-expect-error selectors must declare instance or class method
      override.method({ className: 'Flags', selector: 'enabled' }, 1);
      `}
    `);
  });
}

for (const [platform, prefix] of [['android', 'Android'], ['ios', 'IOS']]) {
  test(`${platform} inspect screenshot signatures distinguish element and window captures`, () => {
    check(platform, `export {};
      declare const ui: ${prefix}InspectUiApi;
      declare const target: ${prefix}ViewTarget;
      const { expect } = Test.create();
      await expect(undefined, 'window').toMatchWindowScreenshot('baseline.png');
      await expect().not.not.toMatchWindowScreenshot('baseline.png');
      await expect(target, 'element').not.toMatchElementScreenshot('baseline.png');
      expect().not.toBe(null);
      expect(false).not.toBe(true);
      // @ts-expect-error only a UI target supports an element screenshot
      expect(false).toMatchElementScreenshot('baseline.png');
      // @ts-expect-error an element screenshot requires a target
      expect().not.toMatchElementScreenshot('baseline.png');
      // @ts-expect-error a window screenshot requires an undefined actual
      expect(target).not.toMatchWindowScreenshot('baseline.png');
      const element: ${prefix}UIScreenshot = await ui.screenshotElement(target);
      const window: ${prefix}UIScreenshot = await ui.screenshotWindow();
      const screenX: number = element.screenX;
      const screenY: number = window.screenY;
      const marked = await ui.screenshotElementInWindow(target);
      const highlight: ${prefix}UIRect | undefined = marked.highlight;
      await ui.screenshotElementInWindow(target, false);
      // @ts-expect-error screenshot metadata is always returned
      await ui.screenshotWindow({ detailed: true });
      // @ts-expect-error element screenshots have no options
      await ui.screenshotElement(target, { detailed: true });
      // @ts-expect-error only the highlight toggle remains
      await ui.screenshotElementInWindow(target, true, { detailed: true });
      // @ts-expect-error the ambiguous screenshot method was removed
      ui.screenshot(target);
      // @ts-expect-error an element target is required
      ui.screenshotElement();
      // @ts-expect-error window capture does not accept a target
      ui.screenshotWindow(target);
      // @ts-expect-error highlight must be boolean
      ui.screenshotElementInWindow(target, 1);
    `);
  });
}
