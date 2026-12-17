# meu session close

Close a session and release its resources. Replace the sample ID with one from list.

## Example

```sh
meu session close --session SESSION_ID
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--session` | Optional | Session ID. Omit only if the service has exactly one session record. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `closed` | boolean | True on success, false if the specified ID does not exist. |
