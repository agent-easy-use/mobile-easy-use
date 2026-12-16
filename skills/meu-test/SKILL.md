---
name: meu-test
description: Write Android or iOS app test cases as MEU JavaScript modules and run a test file or directory with meu test.
---

# Write a MEU test

Start with the app state, the action and an observable result. For example, from an empty sign-in form, tapping **Sign in** should show the required-email error. Resolve the two targets from the app source or UI tree. Android supports resource IDs such as `R.id.sign_in`; on iOS use the corresponding accessibility identifier. Run `meu help target` for other locator forms and `meu help js` for the scripting APIs.

Save each suite as `tests/<behavior>.test.js` (or `.test.mjs`). Call `Test.create()` once per file and export its named `run` function. Register cases inside a synchronous `describe`; put app operations inside the test or its hooks.

```js
// tests/sign-in.test.js — replace these Android IDs with the app's targets.
const { describe, test, expect, run } = Test.create();
export { run };

describe('Sign in', () => {
  test('submitting an empty form shows the required-email error', async () => {
    const error = 'R.id.email_required';
    expect(await inspect.ui.isVisible(error), 'Error starts hidden').toBe(false);

    const click = await drive.click('R.id.sign_in');
    expect(click.ok, 'Tap Sign in').toBe(true);

    const shown = await drive.wait(error, 'visible');
    expect(shown.ok, 'Required-email error appears').toBe(true);
  });
});
```

- Make the starting state repeatable. In the example, reopen or reset the empty form before each run. Put shared setup in `beforeEach` and restore changed state in `afterEach`. Cases in the same session share app state.
- Check the result of a drive action, then assert the business outcome. For an asynchronous change, use `drive.wait` for UI state or `drive.waitUntil` for an app-specific predicate.
- When observing logs or calls, install the watch before the action and save the watch ID. Check the snapshot's `ok` before asserting on its data. Stop acquired watches with `await inspect.stop(id)` and remove temporary overrides with `await override.remove(id)` during cleanup, including after failures.
- For a visual expectation, use an independently reviewed baseline and await the assertion, e.g. `await expect(target).toMatchElementScreenshot('./baselines/sign-in.png')`. Relative baseline paths use the CLI working directory.

## Run with meu test

From the project root, substitute your connected device, app ID and forwarded endpoint. For iOS, pass `--platform ios`, the device UDID and the app bundle ID.

```sh
meu test --file ./tests/sign-in.test.js --platform android --device emulator-5554 --app com.example.shop --endpoint 127.0.0.1:8484
```

To run the directory, replace `--file ./tests/sign-in.test.js` with `--dir ./tests`. Directory mode finds `*.test.js` and `*.test.mjs` recursively and runs them in path order. The command closes its session when finished, including a reused session. Read the summary on stdout and failures on stderr; a nonzero exit code signals an unsuccessful run.
