export async function execInspectUi({ operation, target, depth, space, inWindow }) {
  const { ui } = globalThis.inspect;
  switch (operation) {
    case 'exists': return ui.isExisting(target);
    case 'visible': return ui.isVisible(target);
    case 'hidden': return ui.isHidden(target);
    case 'focused': return ui.isFocused(target);
    case 'enabled': return ui.isEnabled(target);
    case 'tree': return ui.tree(target, depth, space);
    case 'layout':
      switch (space ?? 'local') {
        case 'local': return ui.layout(target);
        case 'parent': return ui.layoutInParent(target);
        case 'window': return ui.layoutInWindow(target);
        case 'screen': return ui.layoutInScreen(target);
        default: throw new Error('Unknown layout space: ' + space);
      }
    case 'screenshot':
      if (inWindow) return ui.screenshotElementInWindow(target);
      return target === undefined ? ui.screenshotWindow() : ui.screenshotElement(target);
    default: throw new Error('Unknown inspect ui operation: ' + operation);
  }
}
