# Call a project function

Connect to Android ApiDemo, open the input screen, and run this from your app project root.

```sh
meu exec ./.meu/presets/android/input-page/index.js#isInputPageVisible
```

When visible, the JSON `result` is `true`. The function reports the observed value. The caller or [test](../test/) decides whether it meets expectations.
