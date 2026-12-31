import * as info from '../../help/inspect.js';
import { callbackSyntax } from '../../help/javascript.js';

const session = 'Use --session <id> when multiple sessions are ready.';
const target = 'For element identifiers and paths, run: meu help target';
const js = callbackSyntax + '\nFor the JavaScript guide, run: meu help js';
const cleanup = 'Stop the watch as soon as you finish observing, even if the app action fails.\nAn active watch keeps collecting events from later actions and can affect app timing.';
const watch = `Save watchId, then trigger the app behavior. In the same session:
  meu inspect current <watchId>    Optional: read accumulated records while collecting.
  meu inspect stop <watchId>       Finish and read the records in data.
${cleanup}`;

export const help = `Usage: meu inspect <action> [options]

Observe a connected app. Read the UI as it is now, or start a watch
before an app action to record what happens during that action.

Choose what to inspect
  ui       What is on screen? Check an element’s state, explore its subtree,
           inspect its layout or style, or save a screenshot.
  log      What did the app log? Record new messages with the tags you select.
  method   Was a method called? Watch a Java method or Objective-C selector
           and optionally capture arguments and return values.
  source   Did execution reach this line? Watch a line in the source file
           matching the running build and optionally capture local values.

Read the UI now
  meu inspect ui screenshot
    Save a screenshot of the current window. Its path is in filePath.

  meu inspect ui tree --target R.id.checkout
    Read the subtree rooted at this element. Replace the Android ID with
    your own target. For identifiers and paths, run: meu help target

Watch an app action
  1. Start a watch using a tag your app emits:
       meu inspect log --tag Checkout
     Save watchId from the response.

  2. Trigger the action in the app. To read the records collected so far:
       meu inspect current <watchId>
     This read is optional. The watch keeps collecting.

  3. When finished, stop the watch in the same session:
       meu inspect stop <watchId>
     This releases the watch and returns all collected records in data.

For log, method, and source watches:
${cleanup}
For platform examples and options, run: meu inspect <action> --help
With multiple ready sessions, pass --session <id> from meu session list.`;

const ui = `Usage: meu inspect ui <operation> [options]

Explore the current UI and check how controls appear on screen.

Choose what to inspect
  tree         Explore a subtree and compare positions, sizes and spacing.
  layout       ${info.layout}
  style        Check visibility, visual styles and text.
  screenshot   Capture a window or a single control.

  exists, visible, hidden, focused, enabled
               Check a control’s current state (boolean).

Target a control
  Use a known identifier or path directly.
    meu inspect ui visible --target R.id.submit

  To find a control, explore its container by class name, ID or text.
    meu inspect ui tree --target R.id.checkout

  Add --space target to compare controls relative to the container.
    meu inspect ui tree --target R.id.checkout --space target

  Each tree query assigns a temporary meuId to each returned node.
  If the selected node has meuId 12, use meuId::12 in the same session.

Inspect that exact control
  Explore its children
    meu inspect ui tree --target meuId::12
  Investigate unexpected sizing or spacing
    meu inspect ui layout --target meuId::12
  Check why it looks faded or only partly visible
    meu inspect ui style --target meuId::12
  Check for overlap with nearby controls
    meu inspect ui screenshot --target meuId::12 --in-window

Capture the whole window
  meu inspect ui screenshot

For operation-specific options, run: meu inspect ui <operation> --help
${target}`;

const uiPages = {
  tree: ['--target <target> [--depth <n>] [--space <space>]', info.tree, '--target R.id.checkout --depth 2',
    `Depth defaults to 3 (0–64). Use --depth 0 for just the selected node.

Compare positions relative to the checkout container
  meu inspect ui tree --target R.id.checkout --space target

Choose --space to add pixel bounds to each node
  target  Relative to the selected root, even across different levels
  local   Relative to each node itself
  parent  Relative to its parent (local for a parentless root)
  window  Relative to the containing window
  screen  Relative to the screen

Explore a container whose meuId in the result is 12
  meu inspect ui tree --target meuId::12`],
  layout: ['--target <target>', info.layout, '--target meuId::12', `To compare controls relative to their container, use its ID as the tree target
  meu inspect ui tree --target R.id.checkout --space target`],
  style: ['--target <target>', info.style, '--target meuId::12',
    `Use visible to check how much of the control is visible
  full      The entire control is within the visible area.
  partial   See visibilityReason and visibleBounds (screen pixels).
  none      See visibilityReason for a cause.

For text controls, read text.content, text.fontSize (px) and text.color.
On Android, check text.lineCount and text.lineWidths after layout.
When text.ellipsized is true, compare text.displayedText with text.content.

If a control looks faded, compare alpha with effectiveAlpha when present.
To check whether another control covers it, inspect the window
  meu inspect ui screenshot --target meuId::12 --in-window`],
  screenshot: ['[--target <target> [--in-window]]', info.screenshot, '--target R.id.checkout --in-window', 'Read the saved image path from filePath.'],
};

const actions = {
  ui,
  log: `Usage: meu inspect log --tag <tag> [--tag <tag> ...]
${info.log}
${info.logTags}
  meu inspect log --tag Checkout

${watch}`,
  method: `Usage: meu inspect method --class <name> (--method <name> | --selector=<selector>) [options]
${info.method}
  Android: meu inspect method --class com.example.Cart --method getCount --argument-types '[]'
           To capture its numeric return value, append:
             --leave-js 'export default ({ result }) => ({ count: Number(result) })'
           After a completed call, read data[0].leave.count from the snapshot.
  iOS:     meu inspect method --class Cart --selector='- update:'

${watch}

  --argument-types   Android parameter types for an overload. Use [] for no arguments.
  --stack <depth>    Collect stack frames (default 0).
  --filter-js        ${info.filter}
  --enter-js         ${info.enter}
  --leave-js         ${info.leave}
${js}`,
  source: `Usage: meu inspect source --file <path> --line <n> [options]
${info.source}
  meu inspect source --file ./Cart.java --line 42 --capture '{"quantity":"count"}'

${watch}

  In the example, count is the local variable. Read its value from
  data[0].capture.quantity after a matching hit.
  On Android, check location.status when the records are empty:
    waiting   The watch has yet to bind to the source location.
    bound     The watch is installed; no matching hit has been recorded.

  --capture      Map output names to Android local names or iOS LLDB expressions.
  --capture-js   Android alternative to --capture. Example: 'export default () => ({ doubled: ({ get }) => get("count") * 2 })'.
  --condition    Android callback, e.g. 'export default ({ get }) => get("count") > 0'.
                 On iOS, use an LLDB expression, e.g. 'count > 0'.
  --stack        Stack depth (default 0; iOS maximum 256).
${js}`,
};

function uiLeaf(operation) {
  const args = '--target <target>';
  const page = Object.hasOwn(info.states, operation)
    ? [args, info.states[operation], '--target R.id.checkout', `Read the boolean field ${operation}. A false value is a successful query.`]
    : Object.hasOwn(uiPages, operation) && uiPages[operation];
  if (!page) throw new Error('Unknown UI operation. Run: meu inspect ui --help');
  const [usage, description, example, result] = page;
  const command = 'meu inspect ui ' + operation;
  return `Usage: ${command} ${usage}\n${description}\n  ${command} ${example}\n\n${result}\n${target}`;
}

export function helpFor(parts) {
  const [action, operation] = parts;
  if (!action) return help;
  let page;
  if (action === 'ui' && parts.length === 2) page = uiLeaf(operation);
  else if (parts.length <= 2 && ['current', 'stop'].includes(action)) {
    page = `Usage: meu inspect ${action} <watchId>\n${info[action]}\nPass the watchId from the start response in the same session.
Read records from data. On capture failure, the command exits with code 1. Read error.message and keep any partial records in data.`;
  } else if (parts.length === 1 && Object.hasOwn(actions, action)) page = actions[action];
  else throw new Error('Unknown inspect command. Run: meu inspect --help');
  return page + '\n' + session;
}
