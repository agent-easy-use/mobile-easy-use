# Reuse a session

Connect to Android ApiDemo with [session.connect](./session.md#connect) and stay on the home screen. Ask your agent to perform this check.

> List MEU sessions and select Android ApiDemo. Tap the input demo, wait for its screen to appear, and report the result. Keep the session open.

The corresponding calls follow. With multiple sessions, set `session` in the last three calls to the `sessionId` from the first call.

The sample `target` uses Android resource names. See [Locating elements](../intro/element.md) for alternatives.

| Tool | Parameter |
| --- | --- |
| session.list | `{}` |
| `drive.click` | `{"target":"R.id.api_menu_input"}` |
| `drive.wait` | `{"target":"R.id.api_input_root","state":"visible"}` |
| `inspect.ui.state` | `{"state":"visible","target":"R.id.api_input_root"}` |

To disconnect, pass the ID as `session` to `session.close`.
