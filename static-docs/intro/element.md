# Locating elements

To tap Submit next to a search field, prefer a stable ID. If multiple panels contain Submit, locate the search panel first and find the button inside it. Use coordinates only for gestures at known positions.

## Choose a target

| Target | Android example | iOS example | Supported operations |
| --- | --- | --- | --- |
| Control ID | `R.id.search_submit` | `search.submit` | Gestures, waits, UI checks |
| Temporary ID | `meuId::12` | `meuId::12` | Gestures, waits, UI checks |
| Lookup path | `["id::R.id.search_panel","text::Submit"]` | `["identifier::search.panel","label::Submit"]` | Gestures, waits, UI checks |
| Screen coordinates | `{"x":540,"y":900}` in physical pixels | `{"x":180,"y":320}`，points | Tap, long press, input, scroll |

On Android, write an app resource such as `@+id/search_submit` as `R.id.search_submit`. For system resources, use `android.R.id.content` or another Android system ID. On iOS, native control IDs match a UIView’s `accessibilityIdentifier`. Use `label::` in a path for screen reader labels.

Coordinates identify a position. Checking existence requires an element, so use an ID or path for `drive wait`, `inspect ui` element checks, and element screenshots. Omit the target for a full-window screenshot.

## Locate a view with a temporary meuId {#meuid}

Inspect the parent’s UI tree to find a node by its place in the hierarchy, identifier or text. Its `meuId` identifies that exact view even when several controls share the same attributes. For a node with `meuId` 12, pass `meuId::12` as a standalone `target` string to `inspect.ui` or `drive` to inspect its layout or tap it.

```sh
meu inspect ui tree --target R.id.search_panel
meu inspect ui layout --target meuId::12
meu drive click --target meuId::12
```

The same view instance keeps its `meuId` throughout the session. A list can reuse that view to show a different item. It expires when the view is released, the session ends or the app exits. For reusable scripts, prefer a stable resource name, accessibility identifier or path.

## A visible control cannot be found

Check the native View or UIView hierarchy. Compose `testTag` values, SwiftUI accessibility elements, and virtual nodes may exist only in semantic trees. Inspect the subtree of a native parent with a known ID.

For native controls without stable IDs, reuse or add an Android resource ID while preserving app View tags. On iOS, set `accessibilityIdentifier` and keep the user-facing accessibility label.

## How paths work

A path is a nonempty array evaluated from outside in. Consider `["identifier::search.panel","label::Submit"]`.

1. Find the first UIView with ID `search.panel` in the current window.
2. Search that panel and its descendants for the first UIView labeled Submit.
3. If there is no match, stop. The search never backtracks to another panel.

Android starts at the root view of the window with input focus. iOS prefers the key window. Paths can skip levels, so include just enough containers to identify the control.

| Platform | Path step | Matching rule |
| --- | --- | --- |
| Android | `id::R.id.search_panel` | Resource ID, also accepts `id::android.R.id.content` or `id::<positive integer resource ID>` |
| Android | `text::Submit` | Android text search, which may match substrings |
| Android | `tag::submit` | String tag on the View |
| Android | `class::android.widget.Button` | Fully qualified runtime class name, including subclasses |
| iOS | `identifier::search.panel` | Exact case-sensitive accessibilityIdentifier |
| iOS | `label::Submit` | Exact case-sensitive accessibilityLabel |
| iOS | `class::UIButton` | Runtime class name, including subclasses |

iOS searches native UIViews. A label alone may fail for a virtual accessibility element without a corresponding UIView.

## Check a target and tap it

Replace the Android panel ID and text below with your own. Inspect the panel tree, then use the same path to check visibility and tap.

```sh
meu inspect ui tree --target R.id.search_panel --depth 3
meu inspect ui visible --target '["id::R.id.search_panel","text::Submit"]'
meu drive click --target '["id::R.id.search_panel","text::Submit"]'
```

Pass arrays and coordinate objects as single CLI arguments using single quotes around JSON. MCP accepts JSON directly. Here is the equivalent iOS target for `drive.click`.

```json
{
  "target": ["identifier::search.panel", "label::Submit"]
}
```

After navigation, use `drive wait --state visible` to resolve the target on each check. If the wrong button matches, inspect its position with `inspect ui screenshot --target … --in-window` and narrow the parent scope.

## Access native controls in SDK scripts

Pass IDs or paths directly to `drive` and `inspect.ui`. For native objects, use `element.findUiView` in an in-app script. This function accepts `{"target":"search.submit"}` and checks whether the iOS control exists.

```js
export default async function({ target }) {
  const view = await element.findUiView(target)
  return { found: view !== null }
}
```

A match returns a Java wrapper for an Android View or an Objective-C wrapper for a UIView. A valid query with no match returns null. Android scripts also accept numeric resource IDs and synchronous path getters that return the next View from the current one. Keep native objects and getters inside scripts. Use strings, paths, or coordinates with CLI and MCP.
