import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { registerView, sweep } from '../../element/meu-id.js';
import { requireView } from '../../element/target.js';
import { localBounds, projectInto, projectToScreen } from './layout.js';

function nonEmptyString(value) {
  if (value === null || value === undefined) return null;
  const text = value.toString();
  return text.length > 0 ? text : null;
}

function readResourceId(view, appPackage) {
  const id = Number(view.getId());
  if (!Number.isInteger(id) || id <= 0) return null;
  const resources = view.getResources();
  if (resources === null) return null;
  try {
    const fullName = resources.getResourceName(id).toString();
    if (appPackage !== null && fullName.startsWith(`${appPackage}:id/`)) {
      return `R.id.${fullName.slice(appPackage.length + 4)}`;
    }
    if (fullName.startsWith('android:id/')) {
      return `android.R.id.${fullName.slice('android:id/'.length)}`;
    }
    return fullName;
  } catch {
    return null;
  }
}

function isPasswordField(textView, PasswordTransformationMethod) {
  const transformation = textView.getTransformationMethod();
  if (transformation !== null && PasswordTransformationMethod.class.isInstance(transformation)) return true;
  const inputType = Number(textView.getInputType());
  const inputClass = inputType & 0x0f;
  const variation = inputType & 0x0ff0;
  if (inputClass === 0x01 && (variation === 0x80 || variation === 0x90 || variation === 0xe0)) return true;
  return inputClass === 0x02 && variation === 0x10;
}

function treeBounds(root, space) {
  if (space === 'local') return localBounds;
  if (space === 'target') return projectInto(root);
  if (space === 'parent') {
    const View = Java.use('android.view.View');
    return view => {
      const parent = view.getParent();
      return parent && View.class.isInstance(parent)
        ? projectInto(Java.cast(parent, View))(view) : localBounds(view);
    };
  }
  if (!root.isAttachedToWindow()) throw new Error('View is not attached to a window');
  const decor = root.getRootView();
  if (space === 'screen') return projectToScreen(decor);
  const offset = Java.array('int', [0, 0]);
  decor.getLocationInWindow(offset);
  const project = projectInto(decor);
  return view => {
    const box = project(view);
    return { ...box, x: box.x + Number(offset[0]), y: box.y + Number(offset[1]) };
  };
}

export async function tree(target, depth = 3, space) {
  if (!Number.isInteger(depth) || depth < 0 || depth > 64) {
    throw new TypeError('tree depth must be an integer from 0 to 64');
  }
  if (space !== undefined && !['local', 'parent', 'target', 'window', 'screen'].includes(space))
    throw new TypeError('Invalid tree space');
  return runOnMainThread(() => {
    sweep();
    const root = requireView(target);
    const bounds = space === undefined ? null : treeBounds(root, space);
    const Group = Java.use('android.view.ViewGroup');
    const TextView = Java.use('android.widget.TextView');
    const PasswordTransformationMethod = Java.use('android.text.method.PasswordTransformationMethod');
    const application = Java.use('android.app.ActivityThread').currentApplication();
    const appPackage = application === null ? null : nonEmptyString(application.getPackageName());
    function visit(view, level) {
      const wrapper = Java.cast(view, Java.use(view.$className));
      const node = { className: wrapper.$className, meuId: registerView(view), target: wrapper, children: [] };
      if (bounds) node.bounds = bounds(view);
      const resourceId = readResourceId(wrapper, appPackage);
      if (resourceId !== null) node.resourceId = resourceId;
      if (TextView.class.isInstance(wrapper)) {
        const textView = Java.cast(wrapper, TextView);
        if (!isPasswordField(textView, PasswordTransformationMethod)) {
          const text = nonEmptyString(textView.getText());
          if (text !== null) node.text = text;
        }
      }
      const contentDescription = nonEmptyString(wrapper.getContentDescription());
      if (contentDescription !== null) node.contentDescription = contentDescription;
      if (level < depth && Group.class.isInstance(view)) {
        const group = Java.cast(view, Group);
        for (let i = 0; i < group.getChildCount(); i++) node.children.push(visit(group.getChildAt(i), level + 1));
      }
      return node;
    }
    return visit(root, 0);
  });
}
