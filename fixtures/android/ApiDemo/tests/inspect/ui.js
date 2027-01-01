import Java from 'frida-java-bridge';
const { ui } = inspect;
const { runOnMainThread } = common;
import { execInspectUi } from '../../../../../sdk/common/cli/inspect-ui.js';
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

  test('tree, layout, style and targeted screenshots report ELEMENT_NOT_FOUND for a missing View', async () => {
    for (const name of ['tree', 'layout', 'style', 'screenshotElement', 'screenshotElementInWindow']) {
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
    const root = await ui.tree(['tag::inspect.ui.panel'], 1, 'local');
    try {
      expect(Object.keys(root).sort()).toEqual(['bounds', 'children', 'className', 'meuId', 'target']);
      expect(root.className).toBe('android.widget.FrameLayout');
      expect(Number.isSafeInteger(root.meuId)).toBe(true);
      expect(root.children[0].meuId === root.meuId).toBe(false);
      const target = 'meuId::' + root.meuId;
      const again = await ui.tree(target, 1);
      try {
        expect(again.meuId).toBe(root.meuId);
        expect(await ui.isExisting(target)).toBe(true);
        expect(again.children.map(node => node.meuId)).toEqual(root.children.map(node => node.meuId));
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
        const style = await ui.style(scene.field);
        expect('text' in style).toBe(false);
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

  test('style omits layout fields for an empty input without a placeholder', async () => {
    expect(await runOnMainThread(() => scene.field.getLayout() !== null)).toBe(true);
    const { text } = await ui.style(scene.field);
    expect(text.content).toBe('');
    for (const key of ['placeholder', 'lineCount', 'lineWidths', 'ellipsized', 'displayedText']) {
      expect(key in text).toBe(false);
    }
  });

  test('style distinguishes the placeholder from current input and restores it after clearing', async () => {
    const setInput = value => runOnMainThread(() => {
      Java.cast(scene.field, Java.use('android.widget.TextView')).setText(Java.use('java.lang.String').$new(value));
    });
    await runOnMainThread(() => {
      scene.field.setHint(Java.use('java.lang.String').$new('请输入名称'));
    });
    const empty = await ui.style(scene.field);
    expect(empty.text.content).toBe('');
    expect(empty.text.placeholder).toBe('请输入名称');
    for (const key of ['lineCount', 'lineWidths', 'ellipsized', 'displayedText']) {
      expect(key in empty.text).toBe(false);
    }

    await setInput('小明');
    const filled = await ui.style(scene.field);
    expect(filled.text.content).toBe('小明');
    expect('placeholder' in filled.text).toBe(false);

    await setInput('');
    expect((await ui.style(scene.field)).text.placeholder).toBe('请输入名称');
  });

  test('style reads source text before layout and reports line widths once laid out', async () => {
    const label = await runOnMainThread(() => {
      const view = Java.use('android.widget.TextView').$new(scene.panel.getContext());
      view.setTextSize(0, 32); // px
      view.setTextColor(0xff112233 | 0);
      view.setText(Java.use('java.lang.String').$new('你好\nHello'));
      return Java.retain(view);
    });
    try {
      const before = await ui.style(label);
      expect(before.text).toEqual({ content: '你好\nHello', fontSize: 32, color: '#FF112233' });
      await runOnMainThread(() => {
        label.measure(1073741824 + 400, 0); // Exactly 400 px wide, unconstrained height.
        label.layout(0, 0, 400, label.getMeasuredHeight());
      });
      const { text } = await ui.style(label);
      expect(text.lineCount).toBe(2);
      expect(text.lineWidths.length).toBe(2);
      expect(text.lineWidths.every(width => width > 0 && width <= 400)).toBe(true);
      expect(text.ellipsized).toBe(false);
      expect('displayedText' in text).toBe(false);
    } finally { label.$dispose(); }
  });

  test('style preserves native ellipses, emoji and explicit breaks without leaking hidden paragraphs', async () => {
    const cases = [
      ['START', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 1, /^…[A-Z]+Z$/],
      ['MIDDLE', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 1, /^A[A-Z]+…[A-Z]+Z$/],
      ['END', '👩🏽‍💻中文商品标题很长很长', 1, /^👩🏽‍💻中文.*…$/],
      ['END', 'A\uFEFFBCDEFGHIJKLMNOP', 1, /^A\uFEFFB[A-Z]+…$/],
      ['END', '第一行\n第二行\n第三行', 2, /^第一行\n第二行…$/],
    ];
    for (const [mode, content, lines, expected] of cases) {
      const label = await runOnMainThread(() => {
        const view = Java.use('android.widget.TextView').$new(scene.panel.getContext());
        view.setTextSize(0, 32);
        view.setMaxLines(lines);
        view.setEllipsize(Java.use('android.text.TextUtils$TruncateAt')[mode].value);
        view.setText(Java.use('java.lang.String').$new(content));
        view.measure(1073741824 + 206, 0); // Exactly 206 px wide.
        view.layout(0, 0, 206, view.getMeasuredHeight());
        return Java.retain(view);
      });
      try {
        const { text } = await ui.style(label);
        expect(text.content).toBe(content);
        expect(text.ellipsized).toBe(true);
        expect(expected.test(text.displayedText), text.displayedText).toBe(true);
      } finally { label.$dispose(); }
    }
  });

  test('style reports the current bitmap size and keeps scaleType for non-bitmap images', async () => {
    const imageView = await runOnMainThread(() => {
      const view = Java.use('android.widget.ImageView').$new(scene.panel.getContext());
      view.setScaleType(Java.use('android.widget.ImageView$ScaleType').CENTER_CROP.value);
      scene.panel.addView(view, 80, 80);
      return Java.retain(view);
    });
    try {
      const empty = await ui.style(imageView);
      expect('image' in empty).toBe(false);
      await runOnMainThread(() => {
        const Bitmap = Java.use('android.graphics.Bitmap');
        const config = Java.use('android.graphics.Bitmap$Config').ARGB_8888.value;
        imageView.setImageBitmap(Bitmap.createBitmap(60, 40, config));
      });
      const node = await ui.tree(imageView, 0);
      const target = `meuId::${node.meuId}`;
      disposeTree(node);
      const loaded = await ui.style(target);
      expect(loaded.image).toEqual({ bitmapWidth: 60, bitmapHeight: 40, scaleType: 'CENTER_CROP' });
      expect('text' in loaded).toBe(false);
      await runOnMainThread(() => {
        imageView.setImageDrawable(Java.use('android.graphics.drawable.ColorDrawable').$new(-1));
      });
      const solid = await ui.style(target);
      expect(solid.image).toEqual({ scaleType: 'CENTER_CROP' });
    } finally { imageView.$dispose(); }
  });

  test('style reads the target’s transform and current background by meuId', async () => {
    const node = await ui.tree(scene.button, 0);
    const target = `meuId::${node.meuId}`;
    disposeTree(node);
    // Keep the fixture below the status bar in edge-to-edge windows.
    await runOnMainThread(() => scene.panel.setTranslationY(160));
    const initial = await ui.style(target);
    expect(initial.unit).toBe('px');
    expect(initial.visible).toBe('full');
    expect(initial.alpha).toBe(1);
    for (const key of ['visibleBounds', 'visibilityReason', 'effectiveAlpha', 'clipping', 'border'])
      expect(key in initial, key).toBe(false);
    expect('transform' in initial).toBe(false);
    await runOnMainThread(() => {
      scene.button.setBackgroundColor(0x7f112233);
      scene.button.setTranslationX(-12);
      scene.button.setPivotX(5);
      scene.button.setPivotY(0);
      scene.button.setScaleY(0.5);
      scene.button.setRotation(90);
    });
    const style = await ui.style(target);
    expect(style.backgroundColor).toBe('#7F112233');
    expect(style.transform).toEqual({ translationX: -12, scaleY: 0.5, rotation: 90, pivotX: 5, pivotY: 0 });
    const parent = await ui.style(scene.parent);
    expect('transform' in parent).toBe(false);
  });

  test('visibility maps local clipBounds through scaling, scrolling and parent clipping', async () => {
    await runOnMainThread(() => {
      scene.panel.setTranslationY(160);
      scene.parent.scrollTo(4, 0);
      scene.button.setPivotX(0);
      scene.button.setScaleX(2);
      scene.button.setClipBounds(Java.use('android.graphics.Rect').$new(5, 6, 35, 30));
    });
    const parent = await treeBounds(scene.parent, 'screen');
    const partial = await ui.style(scene.button);
    expect(partial.visible).toBe('partial');
    expect(partial.visibilityReason).toBe('clipped');
    expect(partial.visibleBounds).toEqual({ x: parent.x + 18, y: parent.y + 22, width: 60, height: 24 });
    expect(await ui.isVisible(scene.button)).toBe(true);
    expect(await ui.isHidden(scene.button)).toBe(false);

    await runOnMainThread(() => scene.parent.setClipBounds(Java.use('android.graphics.Rect').$new(0, 0, 40, 160)));
    expect((await ui.style(scene.button)).visibleBounds.width).toBe(22);
  });

  test('empty or disjoint clipBounds hide a View until its clip is cleared', async () => {
    await runOnMainThread(() => scene.panel.setTranslationY(160));
    for (const edges of [[5, 5, 5, 20], [90, 0, 120, 40]]) {
      await runOnMainThread(() => scene.button.setClipBounds(Java.use('android.graphics.Rect').$new(...edges)));
      const hidden = await ui.style(scene.button);
      expect(hidden.visible).toBe('none');
      expect(hidden.visibilityReason).toBe('clipped');
      expect('visibleBounds' in hidden).toBe(false);
      expect(await ui.isVisible(scene.button)).toBe(false);
      expect(await ui.isHidden(scene.button)).toBe(true);
    }
    await runOnMainThread(() => scene.button.setClipBounds(null));
    expect((await ui.style(scene.button)).visible).toBe('full');
  });

  test('style reports partial bounds in screen pixels and shares visibility with state', async () => {
    await runOnMainThread(() => {
      scene.panel.setTranslationY(160);
      scene.parent.setAlpha(0.5);
      scene.button.setAlpha(0.5);
      scene.button.setTranslationX(-32);
    });
    const parent = await treeBounds(scene.parent, 'screen');
    const partial = await ui.style(scene.button);
    expect(partial.visible).toBe('partial');
    expect(partial.visibilityReason).toBe('clipped');
    expect(partial.alpha).toBe(0.5);
    expect(partial.effectiveAlpha).toBe(0.25);
    expect(partial.visibleBounds).toEqual({
      x: parent.x, y: parent.y + 16, width: 60, height: 40,
    });
    expect(await ui.isVisible(scene.button)).toBe(true);
    await runOnMainThread(() => scene.button.setTranslationX(-120));
    const hidden = await ui.style(scene.button);
    expect(hidden.visible).toBe('none');
    expect(hidden.visibilityReason).toBe('clipped');
    expect('visibleBounds' in hidden).toBe(false);
    expect(await ui.isVisible(scene.button)).toBe(false);
  });

  test('style resolves the active solid background and a hidden ancestor', async () => {
    await runOnMainThread(() => {
      const colors = Java.use('android.content.res.ColorStateList').$new(
        Java.array('[I', [Java.array('int', [16842910]), Java.array('int', [])]),
        Java.array('int', [0x7f112233, 0x00112233]));
      const drawable = Java.use('android.graphics.drawable.GradientDrawable').$new();
      drawable.setColor(colors);
      scene.button.setBackground(drawable);
    });
    expect((await ui.style(scene.button)).backgroundColor).toBe('#7F112233');
    await runOnMainThread(() => scene.button.setEnabled(false));
    expect((await ui.style(scene.button)).backgroundColor).toBe('#00112233');
    await runOnMainThread(() => scene.parent.setVisibility(4));
    expect((await ui.style(scene.button)).visibilityReason).toBe('ancestorHidden');
    expect(await ui.isVisible(scene.button)).toBe(false);
  });

  test('layout reads actual size and padding independently of layout rules', async () => {
    const density = await runOnMainThread(() => {
      scene.button.setPadding(0, 2, 3, 0);
      scene.button.setMinimumWidth(10);
      scene.button.setMinimumHeight(12);
      scene.button.setMinWidth(20);
      scene.button.setMinHeight(24);
      scene.button.setMaxWidth(100);
      scene.button.setMaxHeight(60);
      return Number(scene.button.getResources().getDisplayMetrics().density.value);
    });
    const own = await ui.layout(scene.button);
    expect(own.unit).toBe('px');
    expect(own.density).toBe(density);
    expect(own.width).toBe(80);
    expect(own.height).toBe(40);
    expect(own.minWidth).toBe(10);
    expect(own.minHeight).toBe(12);
    expect(own.padding).toEqual({ left: 0, top: 2, right: 3, bottom: 0 });
    expect('margin' in own).toBe(false);
    expect(own.layoutParams).toEqual({ width: 80, height: 40 });
    for (const key of ['parentMeuId', 'bounds', 'layoutDirection', 'transform', 'visibleBounds', 'scroll'])
      expect(key in own, key).toBe(false);
    for (const key of ['gravity', 'textAlignment', 'orientation', 'maxWidth', 'maxHeight'])
      expect(key in own, key).toBe(false);
    const parent = await ui.layout(scene.parent);
    expect(parent.width).toBe(240);
    expect(parent.height).toBe(160);
    expect('clipping' in parent).toBe(false);
  });

  test('layout reports only common size rules for weighted layout parameters', async () => {
    const view = await runOnMainThread(() => {
      const child = Java.use('android.view.View').$new(scene.panel.getContext());
      const params = Java.use('android.widget.LinearLayout$LayoutParams').$new(-1, -2);
      params.weight.value = 1;
      params.gravity.value = 17;
      child.setLayoutParams(params);
      const spec = Java.use('android.view.View$MeasureSpec');
      const exact = size => spec.makeMeasureSpec(size, spec.EXACTLY.value);
      child.measure(exact(120), exact(60));
      child.layout(0, 0, 80, 40);
      return Java.retain(child);
    });
    try {
      const layout = await ui.layout(view);
      expect(layout.width).toBe(80);
      expect(layout.height).toBe(40);
      expect('measuredWidth' in layout).toBe(false);
      expect('measuredHeight' in layout).toBe(false);
      expect(layout.layoutParams).toEqual({ width: 'match_parent', height: 'wrap_content' });
    } finally { view.$dispose(); }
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

  test('tree maps scaling, rotation and scrolled parents', async () => {
    await runOnMainThread(() => { scene.button.setPivotX(0); scene.button.setPivotY(0); scene.button.setScaleX(2); scene.parent.scrollTo(5, 7); });
    const scaled = await treeBounds(scene.button, 'parent');
    expect(scaled).toEqual({ x: 7, y: 9, width: 160, height: 40 });
    await runOnMainThread(() => { scene.button.setScaleX(1); scene.button.setRotation(90); });
    const rotated = await treeBounds(scene.button, 'parent');
    expect(Math.abs(rotated.width - 40)).toBeLessThan(0.01);
    expect(Math.abs(rotated.height - 80)).toBeLessThan(0.01);
    const layout = await ui.layout(scene.button);
    expect('transform' in layout).toBe(false);
    expect(layout.width).toBe(80);
  });

  test('element screenshot returns a local image and supports visual assertions', async () => {
    const element = await ui.screenshotElement(scene.button);
    const window = await ui.screenshotElementInWindow(scene.button, false);
    expect('highlight' in element).toBe(false);
    expect(element.width, 'Element image has positive width').toBeGreaterThan(0);
    expect(element.height, 'Element image has positive height').toBeGreaterThan(0);
    expect(element.width < window.width, 'Element image is narrower than the window').toBe(true);
    expect(element.height < window.height, 'Element image is shorter than the window').toBe(true);
    const screen = await treeBounds(scene.button, 'screen');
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
    try { await ui.screenshotElement(['tag::inspect.ui.missing']); } catch (_) { missing = true; }
    expect(missing, 'Missing element cannot be captured').toBe(true);
    await runOnMainThread(() => scene.button.setVisibility(4));
    let hidden = false;
    try { await ui.screenshotElement(scene.button); } catch (_) { hidden = true; }
    expect(hidden, 'Hidden element cannot be captured').toBe(true);
  });

  test('screenshot saves a window image and highlights the tree target without altering App', async () => {
    const root = await ui.tree(scene.parent, 1);
    try {
      const before = await treeBounds(scene.button, 'window');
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
      expect(await treeBounds(scene.button, 'window')).toEqual(before);
    } finally { disposeTree(root); }
  });

  test('screenshot clips highlight at the window edge and rejects missing targets', async () => {
    await runOnMainThread(() => scene.button.setTranslationX(-60));
    const image = await ui.screenshotElementInWindow(scene.button);
    expect(image.highlight).toBe(true);
    const crop = await ui.screenshotElement(scene.button);
    const screen = await treeBounds(scene.button, 'screen');
    expect(crop.screenX).toBe(image.screenX);
    expect(crop.screenY).toBe(screen.y);
    expect(crop.width).toBe(screen.x + screen.width - image.screenX);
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
      const image = await ui.screenshotElementInWindow(content);
      expect(image.width).toBe(200);
      expect(image.height).toBe(150);
      expect(image.highlight).toBe(true);
      const screen = await treeBounds(content, 'screen');
      expect(image.screenX).toBe(screen.x);
      expect(image.screenY).toBe(screen.y);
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
    expect(detached.width).toBe(80);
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
    const transparent = await ui.style(scene.button);
    expect(transparent.visible).toBe('none');
    expect(transparent.effectiveAlpha).toBe(0);
    expect(transparent.visibilityReason).toBe('transparent');
    await runOnMainThread(() => scene.parent.setAlpha(1));
    expect(await ui.isVisible(scene.button)).toBe(true);
    await runOnMainThread(() => scene.parent.removeView(scene.button));
    expect(await ui.isVisible(scene.button)).toBe(false);
    expect(await ui.isExisting(scene.button)).toBe(true);
    expect((await ui.style(scene.button)).visibilityReason).toBe('detached');
  });

});
