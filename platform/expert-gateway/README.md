# 物小智专家网关

`app.py` 对应服务模块 `octop_expert_gateway.app`。沿用 FastAPI、httpx、websockets 及外置 `config.json`，可用 `OCTOP_GATEWAY_CONFIG` 指定配置文件。不要把实际配置或密钥提交到仓库。此版本按 Octop 1.0.3b1 的接口实现。

## 分工与权限

物小智后端验证登录学生、实验场次、会话及 Octop 线程归属，再使用 `X-Octop-App` 和 `Authorization: Bearer <应用密钥>` 调用网关。浏览器不得持有应用密钥。网关校验 `apps.<应用名>.sha256` 和 `experts` 白名单。线程创建及历史读取仍由原有会话服务处理。

每次对话都会重新读取专家已启用的技能、已挂载的知识库及 MCP 连接器。新配置在下一轮生效。应用可选配 `apps.<应用名>.expert_policies`，进一步缩小可用范围。以下是仅开放问答、禁用 MCP 的示例，键名需对应白名单中的专家 ID。

```json
{
  "expert_policies": {
    "physics": {
      "modes": ["ask"],
      "default_mode": "ask",
      "mcp_servers": [],
      "max_file_bytes": 10485760,
      "max_files": 20
    }
  }
}
```

省略模式限制时开放 `ask`、`plan`、`craft`，默认模式依次采用有效的策略设置、专家设置或首个允许的模式。策略中的 `skills`、`knowledge_base_ids`、`mcp_servers` 均接受 ID 数组，只能取专家已授权资源的子集。空数组表示禁用对应资源。配置文件修改后需要重启网关。

## 请求约定

下列路径均以 `/v1/experts/{expert}` 开头。

| 接口 | 约定 |
| --- | --- |
| `GET /capabilities` | 返回 `name`、`modes`、`defaultMode`、`maxFileBytes`、`maxFiles` 及 `skills`、`knowledgeBases`、`mcpServers` 三组 `{id, name}`。 |
| `POST /upload` | 每个文件单独发送原始字节流。请求头带 `X-User-Id`、`X-Conversation-Id`（UUID）、`X-Filename`（UTF-8 URL 编码的相对路径）及 `Content-Type`。返回 `{id, name, size, mediaType}`。文件夹按文件逐一上传，保留相对名称供对话使用。 |
| `WS /stream` | 首帧沿用 `type=user_turn`、`user_id`、`conversation_id`、`thread_id`、`text` 和 `conversation_mode`。可附加 `attachment_ids`、`skills`、`knowledge_base_ids`、`mcp_servers`、`reasoning_mode`（`auto`、`enabled`、`disabled`）和 `lab_context`。后续可发 `type=cancel`。 |

提问最多 16000 字符，有附件时可为空。教学上下文最多 6000 字符，序列化为单行 JSON 字符串，带 `[WXZ_LAB_CONTEXT]` 前缀并与问题换行分隔。展示历史时可去掉该行。未指定资源时沿用专家授权范围及应用限制，显式空数组表示该轮不使用相应资源。

## 附件与试点边界

- 每轮最多 500 个附件。单文件上限读取 Octop 设置并缓存 60 秒，读取失败时采用 100 MiB。应用可进一步调低上限。大于 1 MiB 的请求体写入临时文件，转发结束或请求失败后自动关闭。
- 附件凭证绑定应用、专家、用户与会话，仅在当前网关进程保留 30 分钟。整批校验通过后一次性使用，转发失败、过期或重启后需重新上传。当前应使用单进程单 worker。扩容前需实现跨进程共享及原子消费。
- 网关不接受客户端指定 Octop 工作区路径。凭证失效不会删除 Octop 工作区中的原始文件。上游专家的文件工具和连接器仍可能共享工作区。真实班级接入前应验证账号间文件隔离、工具权限、清理周期与审批流程。受控演示请使用无敏感信息的样本。

## 离线自检

在仓库根目录使用 Python 3.11 及以上和网关依赖运行 `python -B platform/expert-gateway/test_gateway.py -v`。测试使用临时配置与模拟的 HTTP 和 WebSocket 服务，无需真实凭据。离线通过仍需用目标环境核对上传、资源选择、线程隔离与历史展示。
