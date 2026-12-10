# server

查询和管理本机后台。CLI 和 MCP 连接相同端口时共享会话。

## 常见调用

查看后台运行状态。

```json
{"action":"status"}
```

## 可用动作

[status](#status) · [start](#start) · [stop](#stop) · [restart](#restart)

所有动作可传整数 `port` 选择后台。

下文返回值位于 `structuredContent`。业务调用失败时检查 `isError`。

## status

查看后台运行状态。

```json
{"action":"status"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `status`。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.running` | boolean | 当前是否在运行。查询已停止的后台也会成功。 |
| `structuredContent.port` | integer | 本次操作的后台端口。 |

## start

启动指定端口的后台。

```json
{"action":"start"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `start`。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.running` | boolean | 后台就绪时为 true。 |
| `structuredContent.port` | integer | 本次操作的后台端口。 |

后台独立于终端运行。自动启动时日志写入系统临时目录的 `meu-server-<port>.log`。

## stop

关闭后台及其全部会话。

```json
{"action":"stop"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `stop`。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.running` | boolean | 已停止时为 false。 |
| `structuredContent.port` | integer | 本次操作的后台端口。 |

## restart

停止旧后台后重新启动。

```json
{"action":"restart"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `action` | 必填 | 固定为 `restart`。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.running` | boolean | 旧后台停止且新后台就绪时为 true。 |
| `structuredContent.port` | integer | 本次操作的后台端口。 |
