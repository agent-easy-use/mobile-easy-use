export const states = {
  exists: 'Check whether the element exists.',
  visible: 'Check whether the element is visible.',
  hidden: 'Check whether the element exists and is hidden. A missing element returns false.',
  focused: 'Check whether the element has focus.',
  enabled: 'Check whether the element is enabled.',
};

export const tree = 'Find controls in a lightweight subtree. By default, nodes include a temporary meuId and available identifiers and text, with no bounds. Use the selected node’s meuId (e.g. meuId::12) in the same session to inspect its layout or capture a screenshot. To compare nodes, set space to local (each node), parent, target (query root), window or screen for pixel bounds. Depth defaults to 3 (0–64).';
export const layout = 'Read the element’s position and size in local (default), parent, window, or screen coordinates.';
export const screenshot = 'Save a window screenshot, or supply a target to capture one element. With a target, in-window marks the element in its window. Returns filePath, width, and height.';
export const log = 'Watch new app logs that match any supplied tag exactly.';
export const logTags = `For these examples, pass Checkout as the tag:
  Android (Java)      Log.d("Checkout", "started");
  iOS (Objective-C)   NSLog(@"[Checkout] started");
  iOS (Swift)         NSLog("[Checkout] started")
Android matches the first argument to Log.d. On iOS, MEU reads the tag
from the [Checkout] prefix at the start of the NSLog message. Swift print and
os_log are outside this watch. If the snapshot is empty, start the watch before
the action and confirm the inspected build emits a matching tag.`;
export const method = 'Record subsequent calls to a Java method on Android or an Objective-C selector on iOS. For Swift, check the runtime class name and selector, and that the call uses Objective-C dispatch.';
export const source = 'Record hits on a source line. Use a local file matching the running build and a 1-based line number. Each hit records time and thread even without a capture.';
export const current = 'Read the cumulative snapshot and keep collecting. Repeated reads include earlier records.';
export const stop = 'End the watch, release its ID, and return the final cumulative snapshot.';
export const filter = 'Select calls with (...args) => boolean.';
export const enter = 'Map ({ receiver, args }) to named JSON fields on entry.';
export const leave = 'Map ({ receiver, args, result, exception }) to named JSON fields on exit.';
