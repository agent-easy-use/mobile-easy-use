# meu session connect

Connect to an app with MEU integrated. Connecting to the same app on the same device reuses the session.

On iOS, MEU starts the app on the first connection and restarts it if it’s already running. Later connections reuse the running app when possible.

MEU selects the only available device on the requested platform. If several are available on that platform, specify `--device`.

## Example

Replace `com.example.shop` with the ID of your installed app.

```sh
meu session connect --platform android --app com.example.shop
```

Example response

```json
{"sessionId":"s-k7m2","reused":false}
```

When several Android devices are available, add `--device emulator-5554` with the serial from `adb devices -l`.

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--platform` | Required | android or ios. |
| `--device` | Optional | Android serial or iOS UDID. |
| `--app` | Required | Android application ID or iOS bundle ID. |
| `--progress` | Optional | Print progress to stderr (default on iOS). |
| `--no-progress` | Optional | Disable progress. Takes precedence when both flags are set. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `sessionId` | string | The prefix `s-` followed by four lowercase letters or digits, such as `s-k7m2`. Use this ID for subsequent operations. |
| `reused` | boolean | True for a reused session. |

`MULTIPLE_DEVICES` lists the candidates. For `TARGET_CONFLICT`, close the conflicting session first.

For `DEVICE_UNAVAILABLE`, see [Prepare a device](../../intro/device.md) or use `meu help device` for USB and Wi-Fi instructions.
