// Native handles are useful only inside SDK scripts.
function treeResult({ target, children, ...node }) {
  return { ...node, children: children.map(treeResult) };
}

export async function execInspectUi({ operation, target, depth, space, inWindow }) {
  const { ui } = globalThis.inspect;
  switch (operation) {
    case 'exists': return ui.isExisting(target);
    case 'visible': return ui.isVisible(target);
    case 'hidden': return ui.isHidden(target);
    case 'focused': return ui.isFocused(target);
    case 'enabled': return ui.isEnabled(target);
    case 'tree': return treeResult(await ui.tree(target, depth, space));
    case 'layout': return ui.layout(target);
    case 'style': return ui.style(target);
    case 'screenshot':
      if (inWindow) return ui.screenshotElementInWindow(target);
      return target === undefined ? ui.screenshotWindow() : ui.screenshotElement(target);
    default: throw new Error('Unknown inspect ui operation: ' + operation);
  }
}
