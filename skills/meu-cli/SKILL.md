---
name: meu-cli
description: Use the meu CLI to control an Android or iOS app, observe its runtime behavior, run scripts or tests, and manage app sessions.
---

# MEU CLI

Use `meu <command>` to work with an app integrated with Mobile Easy Use on a device or simulator. A **session** connects MEU to a particular app on a particular device. Commands issued in that session share the app's running state.

## Choose a command

| Command | When to use it |
| --- | --- |
| `meu session` | Find an existing connection, connect to the target app, or close a session when finished. |
| `meu drive` | Interact with the app as a user would. Click a control, enter text, scroll, or wait for a UI state. |
| `meu inspect` | Observe and retrieve app runtime information, including the current UI hierarchy and state, app logs, method calls, and source-line hits. |
| `meu override` | Temporarily change a field, method result, or behavior at a source line to see how the app responds. |
| `meu exec` | Run a JavaScript module from a file or inline source when you need custom logic or several SDK calls in one operation. |
| `meu test` | Run a saved test file or directory. This command connects to the app, runs the cases, and closes its session. |
| `meu server` | Check or manage the local MEU service, for example when troubleshooting a connection. |

## Find the right syntax

Start with `meu --help` for the command list. Append `--help` at any level to narrow the question. For example:

```sh
meu inspect --help          # What can I observe?
meu inspect ui --help       # Which UI operations are available?
meu inspect ui tree --help  # Which arguments does a tree read take?
```

When an operation takes `--target`, run `meu help target` for locator syntax. When writing a module for `exec` or a JavaScript option such as `--filter-js`, run `meu help js` for the execution environment and available APIs.

## Typical workflow

Suppose you want to know what happens when a user opens Settings. The Android example below uses illustrative IDs and a log tag. Take the actual identifiers from the app source or UI hierarchy.

1. **Select the app.** Run `meu session list`. Reuse the ready session matching the device and app. If no session matches, run `meu help device` to check USB or Wi-Fi setup and find the device ID. Confirm the intended device is ready for debugging. Leave pairing codes and trust prompts to the user. See `meu session connect --help` for connection arguments.

   ```sh
   meu session connect --platform android --device <device-id> --app <app-id>
   ```

   The commands below assume one ready session. With several ready sessions, pass `--session <sessionId>` to each app command.

2. **Capture the interaction.** Start the log watch before tapping Settings so it can capture events during navigation. Save `watchId`. After the tap, wait for an element specific to the destination screen.

   ```sh
   meu inspect log --tag Settings
   meu drive click --target R.id.open_settings
   meu drive wait --target R.id.settings_title --state visible
   meu inspect stop <watchId>
   ```

   If the click fails or the wait times out, check the current UI before clicking again. The first tap may already have changed the screen.

   Stopping the watch returns the captured records. Stop it in the same session even if the click or wait fails.

3. **Read the resulting screen.** Use the UI tree to see which controls are present. If the question only concerns the screen already on display, you can start here.

   ```sh
   meu inspect ui tree --target R.id.settings_root
   ```

4. **Try a different condition if needed.** For example, to see how Settings changes when a feature is enabled, return to the starting screen, override the app's feature check, then repeat the click, wait, and tree read. Save the returned override ID and remove it in the same session immediately after observing the effect, including after a failed action.

   ```sh
   meu override method --class <feature-class> --method <boolean-method> --return true
   # Repeat the interaction and observation with the override active.
   meu override remove <overrideId>
   ```

Session and app commands write JSON to stdout. Check the exit code. On success, read command-specific fields directly. `exec` keeps script output in `result`. On failure, read `error.code` and `error.message`. Connection progress goes to stderr.
