import Java from 'frida-java-bridge';
const { ui } = inspect;
const { runOnMainThread } = common;
import { requestController } from '../../../../../sdk/common/controller.js';
import { createScene, removeScene, disposeTree, treeBounds } from './helpers/ui-scene.js';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
let scene;
const buttonPath = ['tag::inspect.ui.panel', 'tag::inspect.ui.button'];

describe('inspect.ui', () => {
  beforeEach(async () => { scene = await createScene(); });
  afterEach(async () => { await removeScene(scene); scene = null; });

  test('state predicates read real Views and missing targets', async () => {
    expect(await ui.isExisting(buttonPath)).toBe(true);
    const resourceId = await runOnMainThread(() => Number(scene.button.getId()));
    expect(await ui.isExisting(resourceId)).toBe(true);
    expect(await ui.isVisible(scene.button)).toBe(true);
    expect(await ui.isHidden(scene.button)).toBe(false);
    expect(await ui.isEnabled(scene.button)).toBe(true);
    await runOnMainThread(() => { scene.button.setEnabled(false); scene.button.setVisibility(4); });
    expect(await ui.isEnabled(buttonPath)).toBe(false);
    expect(await ui.isVisible(buttonPath)).toBe(false);
    expect(await ui.isHidden(buttonPath)).toBe(true);
    await runOnMainThread(() => scene.field.requestFocus());
    expect(await ui.isFocused(scene.field)).toBe(true);
    for (const name of ['isExisting', 'isVisible', 'isHidden', 'isFocused', 'isEnabled']) {
      expect(await ui[name](['tag::inspect.ui.missing']), name).toBe(false);
    }
  });

  test('tree, layout and targeted screenshots report ELEMENT_NOT_FOUND for a missing View', async () => {
    for (const name of ['tree', 'layout', 'screenshotElement', 'screenshotElementInWindow']) {
      const error = await ui[name](['tag::inspect.ui.missing']).catch(e => e);
      expect(error.code, name).toBe('ELEMENT_NOT_FOUND');
    }
  });

  test('wait accepts native Views and observes changes on the same object', async () => {
    await drive.wait(scene.button, 'exists');
    await drive.wait(scene.button, 'visible');
    await runOnMainThread(() => scene.button.setEnabled(false));
    let update;
    const timer = setTimeout(() => {
      update = runOnMainThread(() => scene.button.setEnabled(true));
    }, 100);
    try {
      await drive.wait(scene.button, 'enabled', { timeoutMs: 2000, intervalMs: 20 });
    } finally {
      clearTimeout(timer);
      if (update) await update;
    }
    await runOnMainThread(() => scene.button.setVisibility(4));
    await drive.wait(scene.button, 'hidden');
    const invisible = await drive.wait(scene.button, 'visible', { timeoutMs: 100, intervalMs: 20 }).catch(error => error);
    expect(invisible instanceof Error).toBe(true);
    expect(invisible.code).toBe('TIMEOUT');
    await runOnMainThread(() => scene.field.requestFocus());
    await drive.wait(scene.field, 'focused');
  });

  test('tree omits bounds by default and retains semantic fields in each space', async () => {
    for (const space of [undefined, 'local', 'parent', 'target', 'window', 'screen']) {
      const tree = await ui.tree(scene.panel, 2, space);
      try {
        const parent = tree.children[0];
        const button = parent.children[0];
        expect(button.text).toBe('Inspect');
        for (const node of [tree, parent, button]) {
          expect('bounds' in node).toBe(space !== undefined);
        }
        if (space === 'target') {
          expect(button.bounds).toEqual({ x: 32, y: 56, width: 80, height: 40 });
        } else if (space === 'parent') {
          expect(button.bounds).toEqual({ x: 12, y: 16, width: 80, height: 40 });
        } else if (space === 'window') {
          expect(button.bounds).toEqual(await treeBounds(scene.button, 'window'));
        } else if (space === 'screen') {
          expect(button.bounds).toEqual(await treeBounds(scene.button, 'screen'));
        }
      } finally { disposeTree(tree); }
    }
    const error = await ui.tree(scene.panel, 1, 'global').catch(e => e);
    expect(error instanceof TypeError).toBe(true);
  });

  test('tree preserves native identity and depth and nodes feed other APIs', async () => {
    const root = await ui.tree(['tag::inspect.ui.panel'], 1, 'local');
    try {
      expect(Object.keys(root).sort()).toEqual(['bounds', 'children', 'className', 'meuId', 'target']);
      expect(root.className).toBe('android.widget.FrameLayout');
      expect(Number.isSafeInteger(root.meuId)).toBe(true);
      expect(root.children[0].meuId).toBe(root.meuId + 1);
      const target = 'meuId::' + root.meuId;
      const again = await ui.tree(target, 0);
      try {
        expect(again.meuId > root.meuId).toBe(true);
        expect(await ui.isExisting(target)).toBe(true);
        expect(await ui.isExisting('meuId::' + again.meuId)).toBe(true);
      } finally { disposeTree(again); }
      expect(await ui.isExisting('meuId::' + root.children[1].meuId)).toBe(true);
      expect(await ui.isExisting('meuId::999999')).toBe(false);
      const error = await ui.isExisting([target]).catch(e => e);
      expect(error.message).toBe('Invalid UI path step: ' + target);
      expect(root.bounds).toEqual({ x: 0, y: 0, width: 320, height: 400 });
      expect(root.children[0].bounds).toEqual({ x: 0, y: 0, width: 240, height: 160 });
      expect(root.children.length).toBe(2);
      expect(root.children[0].children.length).toBe(0);
      expect(await runOnMainThread(() => root.children[0].target.equals(scene.parent))).toBe(true);
      const subtree = await ui.tree(root.children[0].target, 1, 'local');
      try {
        expect(subtree.children.length).toBe(1);
        expect(subtree.children[0].className).toBe('android.widget.Button');
        expect(subtree.children[0].text).toBe('Inspect');
        expect(subtree.children[0].bounds).toEqual({ x: 0, y: 0, width: 80, height: 40 });
        expect(await ui.isEnabled(subtree.children[0].target)).toBe(true);
        expect((await ui.layout(subtree.children[0].target)).width).toBe(80);
      } finally { disposeTree(subtree); }
    } finally { disposeTree(root); }
    let rejected = false;
    try { await ui.tree(scene.panel, -1); } catch (_) { rejected = true; }
    expect(rejected).toBe(true);
  });

  test('tree exposes semantic fields, omits password text, and formats resource IDs', async () => {
    const Str = Java.use('java.lang.String');
    const TextView = Java.use('android.widget.TextView');
    const InputType = Java.use('android.text.InputType');
    const PasswordTransformationMethod = Java.use('android.text.method.PasswordTransformationMethod');
    const originalInputType = await runOnMainThread(() => Number(scene.field.getInputType()));
    const originalTransform = await runOnMainThread(() => {
      const m = scene.field.getTransformationMethod();
      return m === null ? null : Java.retain(m);
    });
    const textPasswordType = InputType.TYPE_CLASS_TEXT.value | InputType.TYPE_TEXT_VARIATION_PASSWORD.value;
    const visiblePasswordType = InputType.TYPE_CLASS_TEXT.value | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD.value;
    const numberPasswordType = InputType.TYPE_CLASS_NUMBER.value | InputType.TYPE_NUMBER_VARIATION_PASSWORD.value;
    try {
      await runOnMainThread(() => {
        scene.button.setContentDescription(Str.$new('Inspect button'));
        Java.cast(scene.field, TextView).setText(Str.$new('secret123'));
      });
      const plainPanel = await ui.tree(scene.panel, 2);
      try {
        const button = plainPanel.children[0].children[0];
        expect(button.text).toBe('Inspect');
        expect(button.contentDescription).toBe('Inspect button');
        expect('resourceId' in button).toBe(false);
        expect('clickable' in button).toBe(false);
        expect(plainPanel.children[1].text).toBe('secret123');
      } finally { disposeTree(plainPanel); }

      for (const mode of [
        () => scene.field.setInputType(textPasswordType),
        () => scene.field.setInputType(visiblePasswordType),
        () => scene.field.setInputType(numberPasswordType),
        () => {
          scene.field.setInputType(originalInputType);
          scene.field.setTransformationMethod(PasswordTransformationMethod.getInstance());
        },
      ]) {
        await runOnMainThread(() => {
          mode();
          Java.cast(scene.field, TextView).setText(Str.$new('secret123'));
        });
        const masked = await ui.tree(scene.field, 0);
        try {
          expect('text' in masked).toBe(false);
        } finally { disposeTree(masked); }
      }
    } finally {
      await runOnMainThread(() => {
        scene.button.setContentDescription(null);
        scene.field.setInputType(originalInputType);
        scene.field.setTransformationMethod(originalTransform);
        if (originalTransform !== null) originalTransform.$dispose();
        Java.cast(scene.field, TextView).setText(Str.$new(''));
      });
    }

    // The first row stays attached on smaller displays.
    const menu = await ui.tree(R.id.api_menu_input, 1);
    try {
      expect(menu.resourceId).toBe('R.id.api_menu_input');
      expect(menu.contentDescription).toBe('capability:input');
      expect('clickable' in menu).toBe(false);
      expect(menu.children[0].text).toBe('Input');
    } finally { disposeTree(menu); }

    const content = await ui.tree('android.R.id.content', 0);
    try {
      expect(content.resourceId).toBe('android.R.id.content');
    } finally { disposeTree(content); }
  });

  test('layout reads actual size, padding and margin independently of layout rules', async () => {
    const density = await runOnMainThread(() => {
      scene.button.setPadding(0, 2, 3, 0);
      return Number(scene.button.getResources().getDisplayMetrics().density.value);
    });
    const own = await ui.layout(scene.button);
    expect(own.unit).toBe('px');
    expect(own.density).toBe(density);
    expect(own.width).toBe(80);
    expect(own.height).toBe(40);
    expect(own.padding).toEqual({ left: 0, top: 2, right: 3, bottom: 0 });
    expect(own.margin).toEqual({ left: 12, top: 16, right: 0, bottom: 0 });
    expect(own.layoutParams.width).toBe(80);
    for (const key of ['parentMeuId', 'bounds', 'transform', 'visibleBounds', 'scroll'])
      expect(key in own, key).toBe(false);
    const parent = await ui.layout(scene.parent);
    expect(parent.width).toBe(240);
    expect(parent.height).toBe(160);
    expect(parent.clipping.clipChildren).toBe(true);
  });

  test('tree coordinates match native window and screen positions', async () => {
    const locations = await runOnMainThread(() => {
      const w = Java.array('int', [0, 0]), s = Java.array('int', [0, 0]);
      scene.button.getLocationInWindow(w);
      scene.button.getLocationOnScreen(s);
      return { window: Array.from(w), screen: Array.from(s) };
    });
    for (const space of ['window', 'screen']) {
      const bounds = await treeBounds(scene.button, space);
      expect([bounds.x, bounds.y]).toEqual(locations[space]);
    }
  });

  test('layout reports partial and complete clipping in local pixels', async () => {
    await runOnMainThread(() => scene.button.setTranslationX(-32));
    const partial = await ui.layout(scene.button);
    expect(partial.visibleBounds).toEqual({ x: 20, y: 0, width: 60, height: 40 });
    expect(partial.transform).toEqual({ translationX: -32 });
    await runOnMainThread(() => scene.button.setTranslationX(-120));
    const hidden = await ui.layout(scene.button);
    expect(hidden.visibleBounds).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    await runOnMainThread(() => {
      scene.button.setTranslationX(0);
      scene.button.setClipBounds(Java.use('android.graphics.Rect').$new(0, 0, 20, 30));
    });
    const clipped = await ui.layout(scene.button);
    expect(clipped.visibleBounds).toEqual({ x: 0, y: 0, width: 20, height: 30 });
    expect(clipped.clipping.clipBounds).toEqual(clipped.visibleBounds);
  });

  test('layout keeps false scroll directions at the end of a ScrollView', async () => {
    const scroll = await runOnMainThread(() => {
      const context = scene.panel.getContext();
      const view = Java.use('android.widget.ScrollView').$new(context);
      const params = Java.use('android.widget.FrameLayout$LayoutParams');
      const child = Java.use('android.view.View').$new(context);
      child.setMinimumHeight(300);
      view.addView(child, params.$new(100, -2));
      scene.panel.addView(view, params.$new(100, 80));
      return Java.retain(view);
    });
    try {
      await drive.waitUntil(() => runOnMainThread(() => scroll.getHeight() === 80));
      await runOnMainThread(() => scroll.scrollTo(0, 220));
      const layout = await ui.layout(scroll);
      expect(layout.scroll.offset.y).toBe(220);
      expect(layout.scroll.contentSize.height).toBe(300);
      expect(layout.scroll.viewportSize.height).toBe(80);
      expect(layout.scroll.canScroll).toEqual({ left: false, right: false, up: true, down: false });
    } finally { scroll.$dispose(); }
  });

  test('layout maps scaling, rotation and scrolled parents', async () => {
    await runOnMainThread(() => { scene.button.setPivotX(0); scene.button.setPivotY(0); scene.button.setScaleX(2); scene.parent.scrollTo(5, 7); });
    const scaled = await treeBounds(scene.button, 'parent');
    expect(scaled).toEqual({ x: 7, y: 9, width: 160, height: 40 });
    await runOnMainThread(() => { scene.button.setScaleX(1); scene.button.setRotation(90); });
    const transformed = await ui.layout(scene.button);
    expect(transformed.transform.rotation).toBe(90);
    const rotated = await treeBounds(scene.button, 'parent');
    expect(Math.abs(rotated.width - 40)).toBeLessThan(0.01);
    expect(Math.abs(rotated.height - 80)).toBeLessThan(0.01);
    expect((await ui.layout(scene.button)).width).toBe(80);
  });

  test('element screenshot returns a local image and supports visual assertions', async () => {
    const element = await ui.screenshotElement(scene.button, { detailed: true });
    const window = await ui.screenshotElementInWindow(scene.button, false, { detailed: true });
    expect(element.highlight, 'Element image has no annotation').toBe(null);
    expect(element.width, 'Element image has positive width').toBeGreaterThan(0);
    expect(element.height, 'Element image has positive height').toBeGreaterThan(0);
    expect(element.width < window.width, 'Element image is narrower than the window').toBe(true);
    expect(element.height < window.height, 'Element image is shorter than the window').toBe(true);
    expect(element.sourceBounds.width, 'Crop width matches native bounds').toBe(element.width);
    expect(element.sourceBounds.height, 'Crop height matches native bounds').toBe(element.height);
    await expect(scene.button).toMatchElementScreenshot(element.filePath, { maxDiffPixelRatio: 0 });
    await expect(scene.button).not.toMatchElementScreenshot(window.filePath);
    const currentWindow = await ui.screenshotWindow({ detailed: true });
    await expect().toMatchWindowScreenshot(currentWindow.filePath, { maxDiffPixelRatio: 0 });
  });

  test('element screenshot rejects missing and hidden targets', async () => {
    let missing = false;
    try { await ui.screenshotElement(['tag::inspect.ui.missing']); } catch (_) { missing = true; }
    expect(missing, 'Missing element cannot be captured').toBe(true);
    await runOnMainThread(() => scene.button.setVisibility(4));
    let hidden = false;
    try { await ui.screenshotElement(scene.button, { detailed: true }); } catch (_) { hidden = true; }
    expect(hidden, 'Hidden element cannot be captured').toBe(true);
  });

  test('screenshot saves a window image and highlights the tree target without altering App', async () => {
    const root = await ui.tree(scene.parent, 1);
    try {
      const before = await treeBounds(scene.button, 'window');
      const original = await ui.screenshotWindow({ detailed: true });
      const marked = await ui.screenshotElementInWindow(root.children[0].target, true, { detailed: true });
      expect(original.highlight).toBe(null);
      expect(marked.format).toBe('png');
      expect(marked.width).toBe(original.width);
      expect(marked.height).toBe(original.height);
      expect(marked.highlight.width).toBe(80);
      expect(marked.highlight.height).toBe(40);
      expect(marked.highlight.x).toBe(before.x - marked.sourceBounds.x);
      expect(marked.highlight.y).toBe(before.y - marked.sourceBounds.y);
      const compared = await requestController('screenshot.compare', { actualPath: marked.filePath, baselinePath: original.filePath, options: { maxDiffPixelRatio: 0 } });
      expect(compared.ok).toBe(true);
      expect(compared.responsePayload.matches).toBe(false);
      expect(compared.responsePayload.diffPixelRatio).toBeGreaterThan(0);
      expect(await treeBounds(scene.button, 'window')).toEqual(before);
    } finally { disposeTree(root); }
  });

  test('screenshot clips highlight at the window edge and rejects missing targets', async () => {
    await runOnMainThread(() => scene.button.setTranslationX(-60));
    const image = await ui.screenshotElementInWindow(scene.button, true, { detailed: true });
    expect(image.highlight.x).toBe(0);
    expect(image.highlight.width).toBeLessThan(80);
    let rejected = false;
    try { await ui.screenshotElementInWindow(['tag::inspect.ui.missing']); } catch (_) { rejected = true; }
    expect(rejected).toBe(true);
    let invalid = false;
    try { await ui.screenshotElementInWindow(); } catch (_) { invalid = true; }
    expect(invalid).toBe(true);
  });
  test('screenshot uses the native target owning popup window', async () => {
    let popup, content;
    try {
      await runOnMainThread(() => {
        const context = scene.panel.getContext();
        content = Java.retain(Java.use('android.widget.FrameLayout').$new(context));
        content.setBackgroundColor(-1);
        popup = Java.retain(Java.use('android.widget.PopupWindow').$new(content, 200, 150, false));
        popup.showAtLocation(scene.panel, 51, 40, 80); // Gravity.TOP | Gravity.LEFT
      });
      const deadline = Date.now() + 5000;
      while (!(await runOnMainThread(() => content.isAttachedToWindow() && content.getWidth() === 200))) {
        if (Date.now() >= deadline) throw new Error('Popup did not layout');
        await new Promise(resolve => setTimeout(resolve, 16));
      }
      const image = await ui.screenshotElementInWindow(content, true, { detailed: true });
      expect(image.width).toBe(200);
      expect(image.height).toBe(150);
      expect(image.highlight).toEqual({ x: 0, y: 0, width: 200, height: 150 });
      const screen = await treeBounds(content, 'screen');
      expect(image.region).toEqual(screen);
    } finally {
      if (popup) {
        await runOnMainThread(() => popup.dismiss());
        popup.$dispose();
      }
      if (content) content.$dispose();
    }
  });

  test('depth zero returns only root and unavailable layouts reject', async () => {
    const root = await ui.tree(scene.panel, 0);
    try { expect(root.children.length).toBe(0); }
    finally { disposeTree(root); }
    for (const depth of [NaN, Infinity, 1.5, 65]) {
      let rejected = false;
      try { await ui.tree(scene.panel, depth); } catch (_) { rejected = true; }
      expect(rejected, `Invalid depth ${depth}`).toBe(true);
    }
    await runOnMainThread(() => scene.parent.removeView(scene.button));
    const detached = await ui.layout(scene.button);
    expect(detached.visibleBounds).toEqual({ unavailable: true });
    for (const [name, read] of [
      ['window', () => ui.tree(scene.button, 0, 'window')],
      ['screen', () => ui.tree(scene.button, 0, 'screen')],
      ['screenshotElementInWindow', () => ui.screenshotElementInWindow(scene.button)],
    ]) {
      let rejected = false;
      try { await read(); } catch (_) { rejected = true; }
      expect(rejected, name).toBe(true);
    }
  });

  test('visibility accounts for transparent ancestors and detached native Views', async () => {
    expect(await ui.isVisible(scene.button)).toBe(true);
    await runOnMainThread(() => scene.parent.setAlpha(0));
    expect(await ui.isVisible(scene.button)).toBe(false);
    await runOnMainThread(() => scene.parent.setAlpha(1));
    expect(await ui.isVisible(scene.button)).toBe(true);
    await runOnMainThread(() => scene.parent.removeView(scene.button));
    expect(await ui.isVisible(scene.button)).toBe(false);
    expect(await ui.isExisting(scene.button)).toBe(true);
  });

});
