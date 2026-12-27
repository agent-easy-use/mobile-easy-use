export const targetGuide = `UI target syntax

Use an identifier, a path, or a screen point.
Pass one --target value. In the shell, wrap JSON arrays and objects in single quotes.

1. Identifier — Use a plain string.
   Android: for @+id/search_submit, use R.id.search_submit.
     meu drive click --target R.id.search_submit
   For Android system IDs, use android.R.id.name directly or after id:: in a path.
     meu inspect ui tree --target android.R.id.content
   iOS: use the accessibilityIdentifier value.
     meu drive click --target search.submit

   Temporary identifier (Android and iOS)
   Read the node’s meuId from inspect ui tree.
   Pass meuId::<number> as a standalone string to target that exact view.
   It expires when the view is released, the session ends or the app exits.
   Use a stable ID or path for reusable scripts.
     meu inspect ui tree --target R.id.search_panel
     # If the selected node has meuId 12
     meu drive click --target meuId::12

2. Path — Use a nonempty JSON array of "kind::value" strings.
   Each step takes the first match. The next step searches that view and its
   descendants. Use a container first when several controls match.

   Android steps: id::, text::, tag::, class::
     meu drive click --target '["id::R.id.search_panel","text::Submit"]'
   iOS steps: identifier::, label::, class::
     meu drive click --target '["identifier::search.panel","label::Submit"]'

   tag:: matches an Android View's default string tag exactly (e.g. setTag("submit")).
   Tags stored with setTag(key, value) are separate.
     meu drive click --target '["tag::submit"]'

   class:: matches a runtime class and its subclasses. Use a fully qualified
   Java name on Android (class::android.widget.Button) or an Objective-C
   runtime name on iOS (class::UIButton).
     meu drive click --target '["identifier::search.panel","class::UIButton"]'

3. Screen point — Use a JSON object with nonnegative x and y coordinates.
   Android uses physical pixels. iOS uses points.
     meu drive click --target '{"x":180,"y":320}'

If a visible control cannot be found, check the native View or UIView hierarchy.
A Compose testTag or a SwiftUI accessibility element alone may have no matching native view.
Prefer an existing stable ID. When adding one, preserve tags used by app logic and accessibility labels.

Click, long-press, input, and scroll accept all three forms.
For drive wait and inspect ui element queries, use an identifier or path:
  meu inspect ui tree --target R.id.search_panel`;
