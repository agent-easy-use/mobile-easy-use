import ObjC from 'frida-objc-bridge';
const { ui } = inspect;
const { runOnMainThread } = common;
import { execInspectUi } from '../../../../../sdk/common/cli/inspect-ui.js';
import { requestController } from '../../../../../sdk/common/controller.js';
import { createScene, removeScene } from './helpers/ui-scene.js';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
let scene;
const buttonPath = ['identifier::inspect.ui.panel', 'identifier::inspect.ui.button'];

describe('inspect.ui', () => {
  beforeEach(async () => { scene = await createScene(); });
  afterEach(async () => { await removeScene(scene); scene = null; });

  test('state predicates read UIKit flags, first responder and missing targets', async () => {
    expect(await ui.isExisting(buttonPath)).toBe(true);
    expect(await ui.isVisible(scene.button)).toBe(true);
    expect(await ui.isHidden(scene.button)).toBe(false);
    expect(await ui.isEnabled(scene.button)).toBe(true);
    await runOnMainThread(() => { scene.button.setEnabled_(false); scene.button.setHidden_(true); });
    expect(await ui.isEnabled(buttonPath)).toBe(false);
    expect(await ui.isVisible(buttonPath)).toBe(false);
    expect(await ui.isHidden(buttonPath)).toBe(true);
    await runOnMainThread(() => scene.field.becomeFirstResponder());
    expect(await ui.isFocused(scene.field)).toBe(true);
    for (const name of ['isExisting', 'isVisible', 'isHidden', 'isFocused', 'isEnabled']) {
      expect(await ui[name]('inspect.ui.missing'), name).toBe(false);
    }
  });

  test('tree, layout, style and targeted screenshots report ELEMENT_NOT_FOUND for a missing UIView', async () => {
    for (const name of ['tree', 'layout', 'style', 'screenshotElement', 'screenshotElementInWindow']) {
      const error = await ui[name]('inspect.ui.missing').catch(e => e);
      expect(error.code, name).toBe('ELEMENT_NOT_FOUND');
    }
  });

  test('wait accepts native UIViews and observes changes on the same object', async () => {
    await drive.wait(scene.button, 'exists');
    await drive.wait(scene.button, 'visible');
    await runOnMainThread(() => scene.button.setEnabled_(false));
    let update;
    const timer = setTimeout(() => {
      update = runOnMainThread(() => scene.button.setEnabled_(true));
    }, 100);
    try {
      await drive.wait(scene.button, 'enabled', { timeoutMs: 2000, intervalMs: 20 });
    } finally {
      clearTimeout(timer);
      if (update) await update;
    }
    await runOnMainThread(() => scene.button.setHidden_(true));
    await drive.wait(scene.button, 'hidden');
    const invisible = await drive.wait(scene.button, 'visible', { timeoutMs: 100, intervalMs: 20 }).catch(error => error);
    expect(invisible instanceof Error).toBe(true);
    expect(invisible.code).toBe('TIMEOUT');
    await runOnMainThread(() => scene.field.becomeFirstResponder());
    await drive.wait(scene.field, 'focused');
  });

  test('enabled checks own UIView and UIControl flags independently of ancestors', async () => {
    await runOnMainThread(() => scene.parent.setUserInteractionEnabled_(false));
    expect(await ui.isEnabled(scene.parent)).toBe(false);
    expect(await ui.isEnabled(scene.button)).toBe(true);
    await runOnMainThread(() => scene.button.setUserInteractionEnabled_(false));
    expect(await ui.isEnabled(scene.button)).toBe(false);
    await runOnMainThread(() => { scene.button.setUserInteractionEnabled_(true); scene.button.setEnabled_(false); });
    expect(await ui.isEnabled(scene.button)).toBe(false);
  });

  test('meuId does not retain a UIView after removal', async () => {
    const view = await runOnMainThread(() => {
      const child = ObjC.classes.UIView.alloc().init();
      scene.panel.addSubview_(child);
      return child;
    });
    let target;
    try {
      target = 'meuId::' + (await ui.tree(view, 0)).meuId;
      expect(await ui.isExisting(target)).toBe(true);
    } finally {
      await runOnMainThread(() => {
        view.removeFromSuperview();
        view.release();
      });
    }
    expect(await ui.isExisting(target)).toBe(false);
  });

  test('tree omits bounds by default and retains semantic fields in each space', async () => {
    const scale = await runOnMainThread(() => Number(scene.panel.window().screen().scale()));
    for (const space of [undefined, 'local', 'parent', 'target', 'window', 'screen']) {
      const tree = await ui.tree(scene.panel, 2, space);
      const parent = tree.children[0];
      const button = parent.children[0];
      expect(button.text).toBe('Inspect');
      for (const node of [tree, parent, button]) {
        expect('bounds' in node).toBe(space !== undefined);
      }
      if (space === 'target') {
        expect(button.bounds).toEqual({ x: 32 * scale, y: 56 * scale, width: 80 * scale, height: 40 * scale });
      } else if (space === 'parent') {
        expect(button.bounds).toEqual({ x: 12 * scale, y: 16 * scale, width: 80 * scale, height: 40 * scale });
      } else if (space === 'window') {
        expect(button.bounds).toEqual({ x: 32 * scale, y: 56 * scale, width: 80 * scale, height: 40 * scale });
      } else if (space === 'screen') {
        expect(button.bounds).toEqual({ x: 32 * scale, y: 56 * scale, width: 80 * scale, height: 40 * scale });
      }
    }
    const error = await ui.tree(scene.panel, 1, 'global').catch(e => e);
    expect(error instanceof TypeError).toBe(true);
  });

  test('CLI and MCP trees omit native handles and keep IDs across subtree queries', async () => {
    const root = await execInspectUi({ operation: 'tree', target: scene.panel, depth: 2 });
    const parent = root.children[0];
    const button = parent.children[0];
    for (const node of [root, parent, button]) expect('target' in node).toBe(false);
    expect(new Set([root.meuId, parent.meuId, button.meuId]).size).toBe(3);

    const subtree = await execInspectUi({ operation: 'tree', target: 'meuId::' + parent.meuId, depth: 1, space: 'target' });
    expect(subtree.meuId).toBe(parent.meuId);
    expect(subtree.children[0].meuId).toBe(button.meuId);
    expect(subtree.children[0].text).toBe('Inspect');
    expect('bounds' in subtree.children[0]).toBe(true);
  });

  test('tree preserves native identity and depth and nodes feed other APIs', async () => {
    const root = await ui.tree('inspect.ui.panel', 1, 'local');
    expect(Object.keys(root).sort()).toEqual(['bounds', 'children', 'className', 'identifier', 'meuId', 'target']);
    expect(root.className).toBe('UIView');
    expect(root.identifier).toBe('inspect.ui.panel');
    expect(Number.isSafeInteger(root.meuId)).toBe(true);
    expect(root.children[0].meuId === root.meuId).toBe(false);
    const target = 'meuId::' + root.meuId;
    const again = await ui.tree(target, 1);
    expect(again.meuId).toBe(root.meuId);
    expect(again.target.handle.equals(scene.panel.handle)).toBe(true);
    expect(await ui.isExisting(target)).toBe(true);
    expect(again.children.map(node => node.meuId)).toEqual(root.children.map(node => node.meuId));
    expect(await ui.isExisting('meuId::999999')).toBe(false);
    const error = await ui.isExisting([target]).catch(e => e);
    expect(error.message).toBe('INVALID_TARGET: Unsupported native UI path step: meuId');
    const scale = await runOnMainThread(() => Number(scene.panel.window().screen().scale()));
    expect(root.bounds).toEqual({ x: 0, y: 0, width: 320 * scale, height: 400 * scale });
    expect(root.children[0].bounds).toEqual({ x: 0, y: 0, width: 240 * scale, height: 160 * scale });
    expect(root.children.length).toBe(2);
    expect(root.children[0].children.length).toBe(0);
    expect(root.children[0].target.handle.equals(scene.parent.handle)).toBe(true);
    const subtree = await ui.tree(root.children[0].target, 1, 'local');
    expect(subtree.children.length).toBe(1);
    expect(subtree.children[0].className).toBe('UIButton');
    expect(subtree.children[0].identifier).toBe('inspect.ui.button');
    expect(subtree.children[0].text).toBe('Inspect');
    expect(subtree.children[0].bounds).toEqual({ x: 0, y: 0, width: 80 * scale, height: 40 * scale });
    expect(await ui.isEnabled(subtree.children[0].target)).toBe(true);
    const size = await ui.layout(subtree.children[0].target);
    expect(size.width / size.scale).toBe(80);
    let rejected = false;
    try { await ui.tree(scene.panel, -1); } catch (_) { rejected = true; }
    expect(rejected).toBe(true);
  });

  test('tree exposes semantic fields, restricts text controls, and omits secure text', async () => {
    const label = await runOnMainThread(() => {
      const view = ObjC.classes.UILabel.alloc().initWithFrame_([[0, 0], [100, 20]]);
      view.setText_('Title');
      scene.panel.addSubview_(view);
      scene.button.setAccessibilityLabel_('Inspect button');
      scene.field.setText_('secret123');
      scene.field.setSecureTextEntry_(true);
      return view;
    });
    try {
      const panel = await ui.tree(scene.panel, 2);
      expect(panel.identifier).toBe('inspect.ui.panel');
      expect('accessibilityLabel' in panel).toBe(false);
      expect('text' in panel).toBe(false);
      expect('clickable' in panel).toBe(false);
      const button = panel.children[0].children[0];
      expect(button.identifier).toBe('inspect.ui.button');
      expect(button.accessibilityLabel).toBe('Inspect button');
      expect(button.text).toBe('Inspect');
      expect('clickable' in button).toBe(false);
      const field = panel.children[1];
      expect(field.identifier).toBe('inspect.ui.field');
      expect('text' in field).toBe(false);
      const labelNode = panel.children[2];
      expect(labelNode.text).toBe('Title');

      await runOnMainThread(() => scene.field.setSecureTextEntry_(false));
      const plainField = await ui.tree(scene.field, 0);
      expect(plainField.text).toBe('secret123');
    } finally {
      await runOnMainThread(() => {
        label.removeFromSuperview();
        label.release();
        scene.button.setAccessibilityLabel_(null);
        scene.field.setSecureTextEntry_(false);
        scene.field.setText_('');
      });
    }
  });

  test('style reads the label source, base font and color without guessing truncation', async () => {
    const content = '商品标题 👩🏽‍💻 Hello world';
    const label = await runOnMainThread(() => {
      const view = ObjC.classes.UILabel.alloc().initWithFrame_([[0, 0], [60, 20]]);
      view.setText_(content);
      view.setFont_(ObjC.classes.UIFont.systemFontOfSize_(16));
      view.setTextColor_(ObjC.classes.UIColor.redColor());
      scene.panel.addSubview_(view);
      return view;
    });
    try {
      const style = await ui.style(label);
      expect(style.text).toEqual({ content, fontSize: 16 * style.scale, color: '#FFFF0000' });
      await runOnMainThread(() => {
        label.setHighlightedTextColor_(ObjC.classes.UIColor.blueColor());
        label.setHighlighted_(true);
      });
      const highlighted = await ui.style(label);
      expect(highlighted.text.color).toBe('#FF0000FF');
      const parent = await ui.style(scene.panel);
      expect('text' in parent).toBe(false);
    } finally {
      await runOnMainThread(() => {
        label.removeFromSuperview();
        label.release();
      });
    }
  });

  test('style reads multiline UITextView content and omits it in secure mode', async () => {
    const view = await runOnMainThread(() => {
      const input = ObjC.classes.UITextView.alloc().initWithFrame_([[0, 0], [120, 60]]);
      input.setText_('First\n第二行');
      scene.panel.addSubview_(input);
      return input;
    });
    try {
      const plain = await ui.style(view);
      expect(plain.text.content).toBe('First\n第二行');
      await runOnMainThread(() => view.setSecureTextEntry_(true));
      const secure = await ui.style(view);
      expect('text' in secure).toBe(false);
    } finally {
      await runOnMainThread(() => {
        view.removeFromSuperview();
        view.release();
      });
    }
  });

  test('style uses the current button title and omits secure input', async () => {
    await runOnMainThread(() => {
      scene.button.setTitle_forState_('Selected', 4); // UIControlStateSelected
      scene.button.setSelected_(true);
      scene.field.setText_('sample');
    });
    const button = await ui.style(buttonPath);
    expect(button.text.content).toBe('Selected');
    const field = await ui.style(scene.field);
    expect(field.text.content).toBe('sample');
    await runOnMainThread(() => scene.field.setSecureTextEntry_(true));
    const secure = await ui.style(scene.field);
    expect('text' in secure).toBe(false);
  });

  test('style reads image pixels independently of view size, scale and highlighted state', async () => {
    const imageView = await runOnMainThread(() => {
      const view = ObjC.classes.UIImageView.alloc().initWithFrame_([[0, 0], [80, 80]]);
      view.setContentMode_(2); // scaleAspectFill
      scene.panel.addSubview_(view);
      return view;
    });
    try {
      const empty = await ui.style(imageView);
      expect('image' in empty).toBe(false);
      await runOnMainThread(() => {
        // Render at 2x so point sizes differ from both bitmap and screen pixels.
        const format = ObjC.classes.UIGraphicsImageRendererFormat.defaultFormat();
        format.setScale_(2);
        function render(width, height) {
          const renderer = ObjC.classes.UIGraphicsImageRenderer.alloc().initWithSize_format_([width, height], format);
          try {
            return renderer.imageWithActions_(new ObjC.Block({
              retType: 'void', argTypes: ['object'], implementation() {},
            }));
          } finally { renderer.release(); }
        }
        imageView.setImage_(render(30, 20));
        imageView.setHighlightedImage_(render(16, 12));
      });
      const node = await ui.tree(imageView, 0);
      const target = `meuId::${node.meuId}`;
      const normal = await ui.style(target);
      expect(normal.image).toEqual({ bitmapWidth: 60, bitmapHeight: 40, contentMode: 'scaleAspectFill' });
      expect('text' in normal).toBe(false);
      await runOnMainThread(() => imageView.setHighlighted_(true));
      const highlighted = await ui.style(target);
      expect(highlighted.image).toEqual({ bitmapWidth: 32, bitmapHeight: 24, contentMode: 'scaleAspectFill' });
    } finally {
      await runOnMainThread(() => {
        imageView.removeFromSuperview();
        imageView.release();
      });
    }
  });

  test('style reads the target’s transform and current background by meuId', async () => {
    const node = await ui.tree(scene.button, 0);
    const target = `meuId::${node.meuId}`;
    const initial = await ui.style(target);
    expect(initial.unit).toBe('px');
    expect(initial.visible).toBe('full');
    expect(initial.alpha).toBe(1);
    for (const key of ['visibleBounds', 'visibilityReason', 'effectiveAlpha', 'clipping', 'border'])
      expect(key in initial, key).toBe(false);
    expect('transform' in initial).toBe(false);
    const scale = await runOnMainThread(() => {
      scene.button.setBackgroundColor_(ObjC.classes.UIColor.colorWithRed_green_blue_alpha_(17 / 255, 34 / 255, 51 / 255, 127 / 255));
      scene.button.setTransform_([0, 1, -1, 0, 5, -3]);
      return Number(scene.button.window().screen().scale());
    });
    const style = await ui.style(target);
    expect(style.backgroundColor).toBe('#7F112233');
    expect(style.scale).toBe(scale);
    expect(style.transform).toEqual({ a: 0, b: 1, c: -1, d: 0, tx: 5 * scale, ty: -3 * scale });
    const parent = await ui.style(scene.parent);
    expect('transform' in parent).toBe(false);
  });

  test('visibility tracks a rectangular maskView as it moves and is removed', async () => {
    await runOnMainThread(() => {
      const mask = ObjC.classes.UIView.alloc().initWithFrame_([[5, 6], [30, 24]]);
      mask.setBackgroundColor_(ObjC.classes.UIColor.blackColor());
      scene.button.setMaskView_(mask);
      mask.release();
    });
    const button = (await ui.tree(scene.button, 0, 'screen')).bounds;
    const partial = await ui.style(scene.button);
    const scale = partial.scale;
    expect(partial.visible).toBe('partial');
    expect(partial.visibilityReason).toBe('clipped');
    expect(partial.visibleBounds).toEqual({
      x: button.x + 5 * scale, y: button.y + 6 * scale, width: 30 * scale, height: 24 * scale,
    });
    expect(await ui.isVisible(scene.button)).toBe(true);
    expect(await ui.isHidden(scene.button)).toBe(false);

    await runOnMainThread(() => scene.button.maskView().setFrame_([[90, 0], [30, 24]]));
    const hidden = await ui.style(scene.button);
    expect(hidden.visible).toBe('none');
    expect(hidden.visibilityReason).toBe('clipped');
    expect('visibleBounds' in hidden).toBe(false);
    expect(await ui.isVisible(scene.button)).toBe(false);
    expect(await ui.isHidden(scene.button)).toBe(true);
    await runOnMainThread(() => scene.button.setMaskView_(null));
    expect((await ui.style(scene.button)).visible).toBe('full');
  });

  test('a parent layer mask clips descendants independently of clipsToBounds', async () => {
    await runOnMainThread(() => {
      const mask = ObjC.classes.CALayer.layer();
      mask.setFrame_([[0, 0], [32, 100]]);
      mask.setBackgroundColor_(ObjC.classes.UIColor.blackColor().CGColor());
      scene.parent.setClipsToBounds_(false);
      scene.parent.layer().setMask_(mask);
    });
    const partial = await ui.style(scene.button);
    expect(partial.visible).toBe('partial');
    expect(partial.visibilityReason).toBe('ancestorClipping');
    expect(partial.visibleBounds.width).toBe(20 * partial.scale);
  });

  test('style reports partial bounds in screen pixels and shares visibility with state', async () => {
    await runOnMainThread(() => {
      scene.parent.setAlpha_(0.5);
      scene.button.setAlpha_(0.5);
      scene.parent.setClipsToBounds_(true);
      scene.button.setFrame_([[-20, 16], [80, 40]]);
    });
    const parent = (await ui.tree(scene.parent, 0, 'screen')).bounds;
    const partial = await ui.style(scene.button);
    expect(partial.visible).toBe('partial');
    expect(partial.visibilityReason).toBe('ancestorClipping');
    expect(partial.alpha).toBe(0.5);
    expect(partial.effectiveAlpha).toBe(0.25);
    const scale = partial.scale;
    expect(partial.visibleBounds).toEqual({
      x: parent.x, y: parent.y + 16 * scale, width: 60 * scale, height: 40 * scale,
    });
    expect(await ui.isVisible(scene.button)).toBe(true);
    await runOnMainThread(() => scene.button.setFrame_([[12, 170], [80, 40]]));
    const hidden = await ui.style(scene.button);
    expect(hidden.visible).toBe('none');
    expect(hidden.visibilityReason).toBe('ancestorClipping');
    expect('visibleBounds' in hidden).toBe(false);
    expect(await ui.isVisible(scene.button)).toBe(false);
  });

  test('style distinguishes the window edge from a hidden ancestor', async () => {
    await runOnMainThread(() => scene.button.setFrame_([[-40, 16], [80, 40]]));
    const style = await ui.style(scene.button);
    expect(style.visible).toBe('partial');
    expect(style.visibilityReason).toBe('outsideWindow');
    expect(style.visibleBounds.width).toBe(60 * style.scale);
    await runOnMainThread(() => scene.parent.setHidden_(true));
    expect((await ui.style(scene.button)).visibilityReason).toBe('ancestorHidden');
    expect(await ui.isVisible(scene.button)).toBe(false);
  });

  test('layout reads local size, layout margins and safe area in pixels', async () => {
    const scale = await runOnMainThread(() => {
      scene.parent.widthAnchor().constraintEqualToConstant_(240).setActive_(true);
      scene.parent.heightAnchor().constraintEqualToConstant_(160).setActive_(true);
      scene.parent.setLayoutMargins_([0, 2, 3, 0]);
      scene.parent.setInsetsLayoutMarginsFromSafeArea_(false);
      return Number(scene.button.window().screen().scale());
    });
    const own = await ui.layout(scene.button);
    expect(own.scale).toBe(scale);
    expect(own.unit).toBe('px');
    expect(own.width).toBe(80 * scale);
    expect(own.height).toBe(40 * scale);
    for (const key of ['translatesAutoresizingMaskIntoConstraints', 'contentHuggingPriority', 'compressionResistancePriority'])
      expect(key in own, key).toBe(false);
    for (const key of ['parentMeuId', 'bounds', 'layoutDirection', 'transform', 'visibleBounds', 'scroll'])
      expect(key in own, key).toBe(false);
    for (const key of ['axis', 'alignment', 'distribution', 'spacing', 'contentHorizontalAlignment', 'contentVerticalAlignment'])
      expect(key in own, key).toBe(false);
    const parent = await ui.layout(scene.parent);
    expect(parent.width).toBe(240 * scale);
    expect(parent.height).toBe(160 * scale);
    expect(parent.layoutMargins).toEqual({ top: 0, left: 2 * scale, right: 0, bottom: 3 * scale });
    const [top, left, bottom, right] = await runOnMainThread(() => scene.parent.safeAreaInsets());
    expect(parent.safeAreaInsets).toEqual([top, left, bottom, right].some(Boolean)
      ? { top: top * scale, left: left * scale, bottom: bottom * scale, right: right * scale }
      : undefined);
    expect('safeAreaInsets' in await ui.layout(scene.field)).toBe(false);
    expect('sizeConstraints' in parent).toBe(false);
    expect('intrinsicContentSize' in parent).toBe(false);
    expect('clipping' in parent).toBe(false);
  });

  test('layout reports only differing intrinsic dimensions in pixels', async () => {
    const [width, height] = await runOnMainThread(() => scene.button.intrinsicContentSize());
    const resize = (w, h) => runOnMainThread(() => scene.button.setBounds_([[0, 0], [w, h]]));
    await resize(width, height);
    const equal = await ui.layout(scene.button);
    expect('intrinsicContentSize' in equal).toBe(false);
    await resize(width + 10, height);
    expect((await ui.layout(scene.button)).intrinsicContentSize).toEqual({ width: width * equal.scale });
    await resize(width, height + 10);
    expect((await ui.layout(scene.button)).intrinsicContentSize).toEqual({ height: height * equal.scale });
  });

  test('layout uses UIView insets for text views', async () => {
    const text = await runOnMainThread(() => {
      const view = ObjC.classes.UITextView.alloc().initWithFrame_([[0, 0], [80, 40]]);
      scene.panel.addSubview_(view);
      return view;
    });
    try {
      const layout = await ui.layout(text);
      expect(layout.width).toBe(80 * layout.scale);
      expect('textContainerInset' in layout).toBe(false);
    } finally {
      await runOnMainThread(() => {
        text.removeFromSuperview();
        text.release();
      });
    }
  });

  test('tree respects nonzero bounds origin and transforms', async () => {
    await runOnMainThread(() => scene.parent.setBounds_([[5, 7], [240, 160]]));
    const parent = (await ui.tree(scene.button, 0, 'parent')).bounds;
    const scale = await runOnMainThread(() => Number(scene.button.window().screen().scale()));
    const snapshot = await ui.tree(scene.parent, 0, 'local');
    expect(snapshot.bounds).toEqual({ x: 5 * scale, y: 7 * scale, width: 240 * scale, height: 160 * scale });
    expect(snapshot.children.length).toBe(0);
    expect(parent.x).toBe(12 * scale);
    const window = (await ui.tree(scene.button, 0, 'window')).bounds;
    expect(window.x).toBe(27 * scale);
    expect(window.y).toBe(49 * scale);
    await runOnMainThread(() => scene.button.setTransform_([0, 1, -1, 0, 0, 0]));
    const rotated = (await ui.tree(scene.button, 0, 'parent')).bounds;
    expect(Math.abs(rotated.width - 40 * scale)).toBeLessThan(0.01);
    expect(Math.abs(rotated.height - 80 * scale)).toBeLessThan(0.01);
    const layout = await ui.layout(scene.button);
    expect('transform' in layout).toBe(false);
    expect(layout.width).toBe(80 * scale);
  });

  test('element screenshot returns a local image and supports visual assertions', async () => {
    const element = await ui.screenshotElement(scene.button);
    const window = await ui.screenshotElementInWindow(scene.button, false);
    expect('highlight' in element).toBe(false);
    expect(element.width, 'Element image has positive width').toBeGreaterThan(0);
    expect(element.height, 'Element image has positive height').toBeGreaterThan(0);
    expect(element.width < window.width, 'Element image is narrower than the window').toBe(true);
    expect(element.height < window.height, 'Element image is shorter than the window').toBe(true);
    const screen = (await ui.tree(scene.button, 0, 'screen')).bounds;
    expect(element.screenX).toBe(screen.x);
    expect(element.screenY).toBe(screen.y);
    expect(element.width).toBe(screen.width);
    expect(element.height).toBe(screen.height);
    await expect(scene.button).toMatchElementScreenshot(element.filePath, { maxDiffPixelRatio: 0 });
    await expect(scene.button).not.toMatchElementScreenshot(window.filePath);
    const currentWindow = await ui.screenshotWindow();
    await expect().toMatchWindowScreenshot(currentWindow.filePath, { maxDiffPixelRatio: 0 });
  });

  test('element screenshot rejects missing and hidden targets', async () => {
    let missing = false;
    try { await ui.screenshotElement('inspect.ui.missing'); } catch (_) { missing = true; }
    expect(missing, 'Missing element cannot be captured').toBe(true);
    await runOnMainThread(() => scene.button.setHidden_(true));
    let hidden = false;
    try { await ui.screenshotElement(scene.button); } catch (_) { hidden = true; }
    expect(hidden, 'Hidden element cannot be captured').toBe(true);
  });

  test('screenshot saves window original and highlights a native tree target', async () => {
    const root = await ui.tree(scene.parent, 1);
    const before = (await ui.tree(scene.button, 0, 'window')).bounds;
    const original = await ui.screenshotWindow();
    const marked = await ui.screenshotElementInWindow(root.children[0].target);
    expect('highlight' in original).toBe(false);
    expect(marked.filePath.endsWith('.png')).toBe(true);
    expect(marked.width).toBe(original.width);
    expect(marked.height).toBe(original.height);
    expect(marked.highlight).toBe(true);
    const compared = await requestController('screenshot.compare', { actualPath: marked.filePath, baselinePath: original.filePath, options: { maxDiffPixelRatio: 0 } });
    expect(compared.ok).toBe(true);
    expect(compared.responsePayload.matches).toBe(false);
    expect(compared.responsePayload.diffPixelRatio).toBeGreaterThan(0);
    expect((await ui.tree(scene.button, 0, 'window')).bounds).toEqual(before);
  });

  test('screenshot uses the target owning window and handles clipped and missing targets', async () => {
    let window, view;
    try {
      await runOnMainThread(() => {
        window = ObjC.classes.UIWindow.alloc().initWithFrame_([[40, 80], [200, 150]]);
        window.setWindowScene_(scene.panel.window().windowScene());
        window.setFrame_([[40, 80], [200, 150]]);
        window.setBackgroundColor_(ObjC.classes.UIColor.whiteColor());
        view = ObjC.classes.UIView.alloc().initWithFrame_([[-10, 20], [60, 40]]);
        window.addSubview_(view);
        window.setHidden_(false);
      });
      const image = await ui.screenshotElementInWindow(view);
      const own = await ui.layout(view);
      const geometry = (await ui.tree(view, 0, 'window')).bounds;
      expect(image.width).toBe(200 * own.scale);
      expect(image.height).toBe(150 * own.scale);
      expect(image.highlight).toBe(true);
      const screen = (await ui.tree(view, 0, 'screen')).bounds;
      expect(Math.abs(screen.x - image.screenX - geometry.x)).toBeLessThan(0.01);
      expect(Math.abs(screen.y - image.screenY - geometry.y)).toBeLessThan(0.01);
      const crop = await ui.screenshotElement(view);
      expect(crop.screenX).toBe(image.screenX);
      expect(crop.screenY).toBe(image.screenY + geometry.y);
      expect(crop.width).toBe(50 * own.scale);
    } finally {
      await runOnMainThread(() => {
        if (window) { window.setHidden_(true); window.release(); }
        if (view) view.release();
      });
    }
    let rejected = false;
    try { await ui.screenshotElementInWindow('inspect.ui.missing'); } catch (_) { rejected = true; }
    expect(rejected).toBe(true);
    let invalid = false;
    try { await ui.screenshotElementInWindow(); } catch (_) { invalid = true; }
    expect(invalid).toBe(true);
  });
  test('depth zero returns only root and detached layouts reject', async () => {
    const root = await ui.tree(scene.panel, 0);
    expect(root.children.length).toBe(0);
    for (const depth of [NaN, Infinity, 1.5, 65]) {
      let rejected = false;
      try { await ui.tree(scene.panel, depth); } catch (_) { rejected = true; }
      expect(rejected, `Invalid depth ${depth}`).toBe(true);
    }
    await runOnMainThread(() => scene.button.removeFromSuperview());
    for (const name of ['layout', 'screenshotElementInWindow']) {
      let rejected = false;
      try { await ui[name](scene.button); } catch (_) { rejected = true; }
      expect(rejected, name).toBe(true);
    }
  });

  test('visibility accounts for ancestor clipping, transparency and detachment', async () => {
    expect(await ui.isVisible(scene.button)).toBe(true);
    await runOnMainThread(() => scene.parent.setAlpha_(0));
    expect(await ui.isVisible(scene.button)).toBe(false);
    const transparent = await ui.style(scene.button);
    expect(transparent.visible).toBe('none');
    expect(transparent.effectiveAlpha).toBe(0);
    expect(transparent.visibilityReason).toBe('transparent');
    await runOnMainThread(() => {
      scene.parent.setAlpha_(1);
      scene.parent.setClipsToBounds_(true);
      scene.parent.setBounds_([[0, 0], [0, 0]]);
    });
    expect(await ui.isVisible(scene.button)).toBe(false);
    await runOnMainThread(() => scene.parent.setBounds_([[0, 0], [240, 160]]));
    expect(await ui.isVisible(scene.button)).toBe(true);
    await runOnMainThread(() => scene.button.removeFromSuperview());
    expect(await ui.isVisible(scene.button)).toBe(false);
    expect(await ui.isExisting(scene.button)).toBe(true);
    expect((await ui.style(scene.button)).visibilityReason).toBe('detached');
  });

});
