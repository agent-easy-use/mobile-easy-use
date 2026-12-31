# meu session close

Close a session using the ID returned by `meu session list`.

On iOS, the app and XCTest keep running after you close the session so you can reconnect. Stopping the MEU server or connecting to another app on the same device ends XCTest and may also close the app.

## Example

Use the `sessionId` you received. Here it is `s-k7m2`.

```sh
meu session close --session s-k7m2
```

```json
{"closed":true}
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--session` | Optional | Session ID. Required when multiple sessions exist, including pending connections. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `closed` | boolean | True if a session was closed. False if no sessions exist or the specified ID was not found. |
