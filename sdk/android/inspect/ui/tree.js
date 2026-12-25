import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { resolveView } from '../../element/target.js';
import { localBounds } from './layout.js';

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
    const type = resources.getResourceTypeName(id).toString();
    const entry = resources.getResourceEntryName(id).toString();
    const pkg = resources.getResourcePackageName(id).toString();
    if (type === 'id' && appPackage !== null && pkg === appPackage) return `R.id.${entry}`;
    return `${pkg}:${type}/${entry}`;
  } catch {
    return null;
  }
}

export async function tree(target, depth = 3) {
  if (!Number.isInteger(depth) || depth < 0 || depth > 64) {
    throw new TypeError('tree depth must be an integer from 0 to 64');
  }
  return runOnMainThread(() => {
    const Group = Java.use('android.view.ViewGroup');
    const TextView = Java.use('android.widget.TextView');
    const application = Java.use('android.app.ActivityThread').currentApplication();
    const appPackage = application === null ? null : nonEmptyString(application.getPackageName());
    function visit(view, level) {
      const wrapper = Java.cast(view, Java.use(view.$className));
      const node = { className: wrapper.$className, target: wrapper, bounds: localBounds(wrapper), children: [] };
      const resourceId = readResourceId(wrapper, appPackage);
      if (resourceId !== null) node.resourceId = resourceId;
      if (TextView.class.isInstance(wrapper)) {
        const text = nonEmptyString(Java.cast(wrapper, TextView).getText());
        if (text !== null) node.text = text;
      }
      const contentDescription = nonEmptyString(wrapper.getContentDescription());
      if (contentDescription !== null) node.contentDescription = contentDescription;
      if (Boolean(wrapper.isClickable())) node.clickable = true;
      if (level < depth && Group.class.isInstance(view)) {
        const group = Java.cast(view, Group);
        for (let i = 0; i < group.getChildCount(); i++) node.children.push(visit(group.getChildAt(i), level + 1));
      }
      return node;
    }
    const view = resolveView(target);
    if (view === null) throw new Error('UI target was not found');
    return visit(view, 0);
  });
}
