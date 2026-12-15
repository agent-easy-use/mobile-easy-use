# Mobile Easy Use

**Beyond UI control. Deep runtime exploration.**

[English](README.md) · [简体中文](./docs/README.zh.md) · [Français](./docs/README.fr.md) · [Русский](./docs/README.ru.md) · [Español](./docs/README.es.md) · [العربية](./docs/README.ar.md)

Give AI agents runtime access to Android and iOS apps through MCP: inspect native objects and state, trace and override method calls, control the UI, and interact directly with a running app.

The recording shows an AI agent operating a mobile app, tracing call paths and method timing.

https://github.com/user-attachments/assets/e956fdbf-da6a-4608-a877-11a107f70760

## Why runtime exploration matters in AI coding

In complex projects, app behavior depends on runtime data, configuration, caches, and call timing. Source code explains the implementation; runtime exploration reveals which branch actually ran, what state objects are in, and where a failure occurred. Together, they give the agent evidence for coding decisions.

Runtime observations guide the agent through the coding loop:

- **Research and before coding:** Read source alongside calls, data, and state in the running app to understand how it actually works.
- **Validate a technical approach:** Temporarily change configuration, fields, or method returns in the running app to check assumptions, then restore them.
- **Investigate problems:** Reproduce the issue in the app and connect actual calls, state changes, and UI behavior to locate the failure.
- **After coding:** Run the updated app and replay the scenario to verify the result. Confirmed expectations can become regression tests.

For example, ask the agent to investigate a list that does not update:

```text
Use to-android-probe to investigate why this list does not update after a successful request.
```

The agent can inspect the following information, depending on the platform and app implementation:

| Runtime information | What it tells you |
| --- | --- |
| Business objects and state | Current data, caches, configuration, and business state, including changes after an action |
| Method calls | Which methods run, their arguments, return values, call stacks, and execution threads |
| Method duration | Elapsed time for observed method calls |
| Business logs | How far execution progresses and what clues point to a failure |
| UI and control state | Control presence, visibility, position, and properties |
| Window and element screenshots | Actual appearance and visual changes after an action |

## Enhanced UI automation testing

Mobile Easy Use can also serve as an enhanced UI automation testing tool. Its access to app internals lets tests go beyond UI interactions and screenshot checks to verify business state, control runtime behavior, and investigate failures.

1. **Deeper assertions:** Verify UI, screenshots, and native business state together. After refreshing a list, check both the displayed content and the underlying data and cache.
2. **More control over scenarios:** Temporarily override fields or method returns to exercise empty data, failures, or specific configuration branches.
3. **Clearer failure diagnosis:** Connect actual method calls, arguments, return values, and state changes. When a list fails to update, determine whether data was stored or the UI failed to refresh.

### Example: one click, business state, UI, and screenshot checks

```text
Use to-android-test-script to generate an ApiDemo test: click FIRST and verify that the counter is 1, the button shows FIRST:1, and its screenshot matches the baseline.
```

This generates a JavaScript test file, which you can then run with `to-android-test`.

Run from the initial **UI → Class names and subclasses** page, with a reviewed post-click baseline at `baselines/first-clicked.jpg`, relative to the test file.

```javascript
const { describe, test, expect, run } = Test.create();
export { run };

describe('Counter button', () => {
  test('updates state, UI, and appearance', async () => {
    const button = R.id.api_ui_class_first;
    const clicked = await drive.click(button);
    expect(clicked.ok).toBe(true);

    const completed = await drive.waitUntil(() => common.runOnMainThread(() =>
      Java.use('com.agenteasyuse.mobileeasyuse.apidemo.state.ApiDemoState')
        .getInstance().getClickCount() > 0));
    expect(completed.ok, 'Native handler completed').toBe(true);

    // UI state
    expect(await inspect.ui.isVisible(button)).toBe(true);
    const view = await element.findUiView(button);
    const text = await common.runOnMainThread(() => String(view.getText()));
    expect(text).toBe('FIRST:1');

    // Screenshot
    await expect(button).toMatchElementScreenshot('baselines/first-clicked.jpg');

    // Native business state: access native types and read fields or call getters
    const count = await common.runOnMainThread(() => Java.use(
      'com.agenteasyuse.mobileeasyuse.apidemo.state.ApiDemoState'
    ).getInstance().getClickCount());
    expect(Number(count)).toBe(1);
  });
});
```

## Runtime API

The SDK exposes globals inside the App's Frida runtime. Use the platform declarations for exact signatures: [Android](./sdk/android/index.d.ts) / [iOS](./sdk/ios/index.d.ts).

| Capability | Purpose |
| --- | --- |
| `drive` | Reach a scene using click, input, longPress, scroll, wait and waitUntil |
| `inspect` | Read UI state/images; watch logs, methods and code locations |
| `override` | Temporarily change a dependency to help establish a scene |
| Direct Frida | Execute App functions and read native objects/variables; compose with the SDK |
| `Test.create()` | Register tests and assert observed values |

Supporting globals are `element.findUiView`, `common.runOnMainThread`, `common.currentThreadName` and `runtimeStatus`. Android additionally exposes `Java` and top-level `R`; iOS exposes `ObjC`, `Swift` and `common.findClass`.

Input/waits return promises; check their `ok` before continuing. UI inspection returns its value directly through a promise. Log/method/source watches return a watchId. Pass it to `inspect.current(watchId)` or `inspect.stop(watchId)` to get `{ok, data, error}`, with an array of records and a string/null error. Override installers return an overrideId for `override.remove(overrideId)`. Stop watchers and remove overrides in finally after dependent work; cleanup does not reset business state.

Compose ordinary functions without action wrappers or a mandatory scope. Read native state directly rather than through an inspect.state API. Android method callbacks use Java bridge values; iOS method callbacks use raw NativeCallback ABI arguments/results. See the [API guide](./static-docs/sdk/index.md) for platform differences.

### Returning results to the Agent

Return the needed plain values from the selected ES module export. Frida RPC serializes them for Host; ordinary objects do not need manual JSON.stringify. For native objects, prefer extracting JSON-compatible business values: default serialization may return only an object description.

MCP `exec` returns `{result: value}` in structuredContent on success and a structured error on failure; undefined results become null. The MCP response includes structuredContent, an equivalent JSON text content, and isError. A returned `{ok: false}` is still a normal script return; throwing/rejecting marks execution failure. There is no separate evidence manifest. Screenshot results contain Host filePath values.

## Getting started

Prepare Node.js 20+.

Android requires ADB and an available device or emulator. iOS requires macOS, Xcode and its command-line tools; physical devices also require `iproxy` and development signing for the XCTest Runner used for input actions.

### 1. Install Skills

Run from the target app project root:

```bash
npx skills add agent-easy-use/mobile-easy-use --skill '*'
```

This selects all Skills in the repository. Follow the prompts to choose your agent and installation scope. See the [Skills CLI documentation](https://github.com/vercel-labs/skills#options) for the command and options.

**Install Skills and MCP separately**: Skills include Observable, Integrate, Probe, Test, Presets, and their supporting script generation and execution workflows. MCP provides tools to connect to the app and execute operations.

### 2. Integrate into the app

In the target app project, ask the agent to use the platform's Integrate Skill:

```text
Use to-android-integrate to integrate Mobile Easy Use into this app's debug variant.
```

```text
Use to-ios-integrate to integrate Mobile Easy Use into this app's internal debug configuration.
```

Integrate acquires and verifies Release artifacts, updates the project configuration, and returns an **exact compatible MCP launch command**. Android integrates an AAR that starts the Runtime automatically. iOS embeds the bridge and Runtime, which MCP loads when connecting. Scope integration to internal debug builds, then build and install the app on the target device.

Complete integration workflows: [Android Integrate Skill](./skills/to-android-integrate/SKILL.md) · [iOS Integrate Skill](./skills/to-ios-integrate/SKILL.md).

### 3. Install and configure MCP

Add `mobile-easy-use` to your agent's MCP configuration. **Use the compatible MCP version returned by the Integrate Skill in the previous step.** The version `0.3.0` below is only an example; replace it with the version in the MCP launch command returned by the Skill:

```json
{
  "mcpServers": {
    "mobile-easy-use": {
      "command": "npx",
      "args": ["-y", "@agent-easy-use/mobile-easy-use@0.3.0"]
    }
  }
}
```

`npx` fetches and starts the selected version without a separate global install. Use your client's configuration mechanism to set the working directory to the **target app project root** to resolve relative script paths. The agent and MCP need shared local filesystem access to read SDK declarations, probes, and test files.

Reload the MCP configuration and check that `tools/list` returns `session.connect`, `session.list`, `session.close`, `drive.click`, `drive.longPress`, `drive.input`, `drive.scroll`, `drive.wait`, `exec`, `help`, `inspect.ui.state`, `inspect.ui.tree`, `inspect.ui.layout`, `inspect.ui.screenshot`, `inspect.log`, `inspect.method`, `inspect.source`, `inspect.current`, `inspect.stop`, `override.method`, `override.field`, `override.source`, `override.list`, `override.remove` and `server`. See the [MCP reference](./src/mcp/README.md).

### 4. Start a probe or test

After integration, build the app debug version containing the Mobile Easy Use Runtime and install it on the target device or simulator before using Probe. Connect the device, identify the target app, and describe your question:

```text
Use to-android-probe to investigate list refresh in com.example.app on the device.
Open the list page and refresh it. Check whether the request callback runs,
the data state updates, and the list displays the new content.
```

```text
Use to-ios-probe to investigate why tapping sign-in in com.example.app
does not open the home screen. Explain using relevant method calls,
business state, and UI evidence.
```

Probe uses source code and existing Presets to generate the investigation, connect to the app through MCP, drive the scenario, and return the observations needed to answer the question. It answers the original question without requiring you to write probe scripts, distinguishing observed facts, source-based explanations, and unverified behavior.

Use separate Skills to generate and run tests:

```text
Use to-android-test-script to generate list-refresh tests that verify UI,
screenshots, and internal data state.
Use to-android-test to run this app's tests directory and summarize
passed, failed, and unrun cases.
```

For iOS, use `to-ios-test-script` and `to-ios-test`.

## Skills directory

Each platform has Skills for integration, exploration, testing, and reuse.

| Capability | When to use it | Android / iOS Skill |
| --- | --- | --- |
| **Observable** | Optional coding guidance with minimal intrusion: reuse or selectively add logs, UI identifiers, and runtime entry points so the app works better with Mobile Easy Use | [android-observable-code](./skills/android-observable-code/SKILL.md) / [ios-observable-code](./skills/ios-observable-code/SKILL.md) |
| **Integrate** | Set up or maintain debug integration, acquire Runtime artifacts, configure the project, and select a compatible MCP version; also prepare or repair iOS Runner signing | [to-android-integrate](./skills/to-android-integrate/SKILL.md) / [to-ios-integrate](./skills/to-ios-integrate/SKILL.md) |
| **Probe** | Start a runtime investigation in natural language, including script generation, execution, and interpretation of returned values | [to-android-probe](./skills/to-android-probe/SKILL.md) / [to-ios-probe](./skills/to-ios-probe/SKILL.md) |
| **Test** | Generate test files from explicit expectations; run existing tests and summarize results | Generate: [Android](./skills/to-android-test-script/SKILL.md) / [iOS](./skills/to-ios-test-script/SKILL.md); run: [Android](./skills/to-android-test/SKILL.md) / [iOS](./skills/to-ios-test/SKILL.md) |
| **Presets** | Turn common navigation, business actions, and state queries into reusable capabilities with type declarations, bundled for probes and tests | [to-android-presets](./skills/to-android-presets/SKILL.md) / [to-ios-presets](./skills/to-ios-presets/SKILL.md) |

Probe composes the platform's `to-*-probe-script` and `to-*-run` Skills for generation and execution. For everyday use, start with Probe and describe your question.

### Observable: minimal changes for better integration (optional)

Observable is not a prerequisite for using Mobile Easy Use. It prioritizes existing logs, UI identifiers, and runtime entry points, making only small, local additions when the current development task calls for them. These changes preserve business behavior while making control lookup, call observation, and state verification easier.

Invoke Observable as needed. If you want it applied during everyday coding, you can add the following rules to the target project's `AGENTS.md` or agent coding rules after installing the Skills. Keep only your platform's line if appropriate:

```markdown
When writing or modifying Android App code, apply the android-observable-code skill.
When writing or modifying iOS App code, apply the ios-observable-code skill.
```

### Turn discoveries into Presets

```text
Use to-android-presets to create reusable capabilities for opening a list page,
refreshing its content, and reading its data state.
```

The target project's `.meu/config.json` sets the base directory through `presets.directory`, defaulting to `.meu/presets`, with separate `android/` and `ios/` subdirectories. Each capability contains `index.js` and `index.d.ts`. `presets.entry.js` exports the public capabilities; the build produces `presets.dist.js`. Call a named export with `meu exec ./presets.dist.js#exportName`.

Rebuild the bundle after edits. With a device available, the Skill executes the capabilities for verification. Without one, it can generate and build them but explicitly reports runtime behavior as unverified. See the Presets Skills above for directory and build details.

### iOS debugger symbols

Local builds normally use LLDB's automatic symbol discovery, including debug-map
object files and dSYMs. No symbol configuration is required, and both Xcode
`ENABLE_DEBUG_DYLIB=YES` and `NO` layouts are supported.

For downloaded CI symbols, optionally configure the target project's `.meu/config.json`:

```json
{
  "ios": {
    "debugger": {
      "dsymPaths": ["./symbols/App.app.dSYM", "/downloads/FrameworkA.framework.dSYM"]
    }
  }
}
```

Relative symbol paths resolve from the **config file's directory**: the first
example refers to `.meu/symbols/App.app.dSYM`. Each path is passed to LLDB once,
in array order, on every debugger attach, without deduplication. Missing or empty
`dsymPaths` leaves symbol discovery entirely to LLDB. Symbols must match the loaded
modules' UUIDs. A path may identify a dSYM bundle or a DWARF file.

The debugger is attached on demand by `inspect.source` and `override.source`.
Source breakpoints are checked for resolved locations when registered; connection
errors fail attachment. The former `Probe.debugger` API has been removed.

## Inspiration

Mobile Easy Use draws inspiration from **quickjs-android**, **xLua**, and **Frida**: embedding a scripting runtime in a host application, bridging scripts with native objects, and accessing app capabilities across runtime boundaries.

**Frida is the implementation foundation and an actual dependency.** The app-side Runtime is based on Frida Gadget. MCP uses `frida` to establish runtime connections and Java / Objective-C bridges to access platform objects. Mobile Easy Use builds on these capabilities with a mobile development SDK, MCP tools, evidence collection, and Skill workflows.

```text
Developer question → AI agent + Skills → MCP → Frida Runtime in the app
                                               ↕
                                  Methods / Objects / State / Logs / UI
```

See [package.json](./package.json) for package dependency versions. App-side binary versions and notices are documented in the [Android third-party notices](./integration/android/mobile-easy-use/THIRD_PARTY_NOTICES.md) and [iOS third-party notices](./integration/ios/THIRD_PARTY_NOTICES.md). The [compatibility catalog](./distribution/README.md) maintains Runtime Release / MCP compatibility.

## Local development

```bash
npm install
npm test
npm pack --dry-run
```

npm package: `@agent-easy-use/mobile-easy-use`.

## Feedback

Tried a probe or test? [Share your use case and where you got stuck](https://github.com/agent-easy-use/mobile-easy-use/issues). If Mobile Easy Use is useful for your work, star the repository to bookmark it.
