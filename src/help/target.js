export function formatTargetHelp(surface) {
  function example(target, tree = false) {
    const value = JSON.stringify(target);
    if (surface === 'cli') {
      const argument = typeof target === 'string' ? target : "'" + value + "'";
      return (tree ? 'meu inspect ui tree' : 'meu drive click') + ' --target ' + argument;
    }
    return (tree ? 'inspect.ui.tree' : 'drive.click') + ' arguments: ' + JSON.stringify({ target });
  }
  return `UI target syntax

Use an identifier, a path, or a screen point.
${surface === 'cli' ? 'Pass one --target value. In the shell, wrap JSON arrays and objects in single quotes.' : 'Pass target as a JSON string, array, or object in the tool arguments.'}

1. Identifier — Use a plain string.
   Android: for @+id/search_submit, use R.id.search_submit.
     ${example("R.id.search_submit")}
   iOS: use the accessibilityIdentifier value.
     ${example("search.submit")}

2. Path — Use a nonempty JSON array of "kind::value" strings.
   Each step takes the first match. The next step searches that view and its
   descendants. Use a container first when several controls match.

   Android steps: id::, text::, tag::, class::
     ${example(["id::R.id.search_panel", "text::Submit"])}
   iOS steps: identifier::, label::, class::
     ${example(["identifier::search.panel", "label::Submit"])}

   tag:: matches an Android View's default string tag exactly (e.g. setTag("submit")).
   Tags stored with setTag(key, value) are separate.
     ${example(["tag::submit"])}

   class:: matches a runtime class and its subclasses. Use a fully qualified
   Java name on Android (class::android.widget.Button) or an Objective-C
   runtime name on iOS (class::UIButton).
     ${example(["identifier::search.panel", "class::UIButton"])}

3. Screen point — Use a JSON object with nonnegative x and y coordinates.
   Android uses physical pixels. iOS uses points.
     ${example({"x": 180, "y": 320})}

If a visible control cannot be found, check the native View or UIView hierarchy.
A Compose testTag or a SwiftUI accessibility element alone may have no matching native view.
Prefer an existing stable ID. When adding one, preserve tags used by app logic and accessibility labels.

Click, long-press, input, and scroll accept all three forms.
For ${surface === 'cli' ? 'drive wait' : 'drive.wait'} and inspect ui element queries, use an identifier or path:
  ${example("R.id.search_panel", true)}`;
}
