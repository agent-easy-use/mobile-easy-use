# meu session close

Close a session and release its resources. Replace the sample ID with one from list.

## Example

```sh
meu session close --session SESSION_ID
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--session` | Optional | Session ID. Required when multiple sessions exist, including pending connections. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `closed` | boolean | True if a session was closed. False if no sessions exist or the specified ID was not found. |
