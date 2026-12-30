# 多平台专家网关

业务后端负责核实登录身份、实验分配、步骤和读数。网关按应用、学校、专家、用户及实验场次、对话五项检查请求，并独立保存 Octop 线程归属。Octop 负责生成回复，保存完整消息和附件。浏览器不接触应用密钥、Octop 服务账号或网关数据库。

## 部署前准备

本目录的 `app.py`、`data_bridge.py` 一起放入 `octop_expert_gateway` 包，启动模块为 `octop_expert_gateway.app`，对接 Octop 1.0.3b1。使用 Python 3.11 及以上，沿用网关的 FastAPI、httpx、websockets 和 uvicorn 环境。管理端和业务端必须配套升级。升级前暂停新提问，等待进行中的上传和回答结束，备份网关程序、配置、数据库和 Octop 专家设置，并备份业务平台的对话映射。对运行中的 SQLite 使用 SQLite 在线备份或停服后一致性备份。

1. 为每个学校的每个业务平台创建独立应用和独立随机密钥。将密钥只交给相应的业务后端。网关配置只保存该密钥的 SHA-256 小写十六进制摘要。保持应用 ID 和学校 ID 稳定，轮换密钥时仅替换该应用的摘要和后端密钥。
2. 在 Octop 专家的「记忆 → 设置」里关闭「存储记忆」并保存，等专家完成重载。正式教学同时开启下文两项隔离检查。旧对话可能带有历次模型请求的记忆快照，只允许查看。
3. 从固定校验 1.3.0 的旧网关升级时，先更新并重启网关，用旧插件验证专家可用，再更新课堂插件。当前网关只接受唯一注册、已启用、已加载且类型为 hook 的课堂插件，兼容 1.3.x 正式补丁版本。跨主次版本、测试后缀、重复登记或检测失败均拒绝。升级前仍需验证新插件的隔离行为。回退时先恢复原插件、提示词和教学规则，再回退网关。
   将 [classroom-guard](classroom-guard) 目录内容打包，ZIP 根目录必须有 `plugin.yaml`、`main.py`、`teaching_intent.py`、`experiments.json` 和 `skills/`，排除缓存文件，通过 Octop 插件管理后台上传，确认目标专家加载并启用 `wxz-classroom-guard` 1.3.2。检查插件所在的 Octop 进程可只读访问网关的 SQLite 文件。默认位置为 `~/octop-expert-gateway/gateway.sqlite3`。自定义位置时，在 Octop 进程设置 `OCTOP_CLASSROOM_DB`，与网关 `database_path` 指向同一文件。先在隔离环境以两个身份验证附件边界。
4. 配置并启动网关。升级已有服务时先离线导入旧映射，再启用对应的业务后端。对其他平台只开放受保护的 HTTPS/WSS 入口或专用隧道。后台访问日志避免记录密钥、提问、文件内容或实验读数。

## 谁维护课程

- 物小智根据当前学生、分配和实验会话，提供本轮课程、场景、所选步骤、指导书和可用字段。对读数和设备另做当轮授权。新增普通实验只在物小智维护教学内容和数据配置。现有场景协议沿用“独立仿真”标识仿真预习。
- Octop 课堂插件根据已核验的场景和提问选择教学方法。物小智提供的内容不再叠加 `experiments.json` 的旧条目。此文件只给原生 Octop 问答提供通用背景，且问题必须能确定唯一课程。没有可信步骤就先向学生核实情况。
- 网关校验学校、应用、用户和会话归属，转发被许可的当轮请求。课程增删和步骤调整不依赖网关发布。若要增加新工具、仪器驱动、仿真引擎或数据权限，仍需单独开发和验收。
- 检查新增课程时，可用不在插件索引中的测试课程，为同一课分别发送三个场景。核对实操只参考所选步骤，仿真只引用授权摘要，原理答疑不猜进度。再用两名学生测试相同会话编号、不同读数以及撤销授权。

## 物理导师的配置

- 将 [physics-core.md](physics-core.md) 保存为 `AI-physics-lab` 的系统提示词。将[完整教学规则](physics-mentor.md)保存为该专家工作区的 `AGENTS.md`，替换默认通用模板。Octop 会为对话保留快照，修改后请用新对话验收。课堂插件只在模型请求副本中识别并替换本次升级前的原始通用模板，路径可用 `WXZ_MENTOR_FILE` 指定。将 [skills](classroom-guard/skills) 下六份 `SKILL.md` 分别按目录名装入该专家的技能。两处使用同一版内容。修改技能时同步更新 Octop 里的技能与插件里的副本。
- 将 [physics_tools.py](physics_tools.py) 放入网关服务目录。在 Octop 的自定义 MCP 中配置 `wxz-physics`，传输方式为 stdio，命令为含 MCP SDK 的 Octop Python 绝对路径，参数依次为 `-I`、`-B` 和脚本绝对路径。关闭全局默认和共享，仅绑定该导师。连接测试应列出 `wxz_fit_line`、`wxz_repeat_stats`。不传学生标识或任何网关密钥。
- 将 [mentor_data.py](mentor_data.py) 放入网关数据库所在目录，使用同一 Octop Python 和参数配置另一个 stdio 服务 `wxz-data`，只绑定物理导师，关闭默认共享。Octop 连接测试应列出 5 项工具。只在 Linux 单实例网关、Octop 和 MCP 同一受保护服务账户下启用。网关创建权限 0600 的 `mentor.sock`，服务目录及数据库不向学生开放。此连接器不新开网络端口，不把数据库连接交给模型。
- 教学平台沿用专家的默认模式。Ask 和 Plan 服从 Octop 原生资源过滤，Craft 按所选范围加载。课堂插件在模型调用时只把选中的教学方法与当前课程提示加入本轮。只给明确授权的教学连接器提供计算权限。增加连接器时同步检查工具是否需要额外的学生数据授权。
- 文件操作使用按线程隔离的虚拟目录 `classroom-files/<thread_id>`，与网关数据库同级。计划文件按 Octop 版本自带的模式校验处理。共享主机上的命令、跨对话工作区和委派不向学生开放。将该目录纳入服务账号权限、备份、容量检查和清理方案。插件调用 Octop 的模式校验函数，升级 Octop 时先在相同环境运行 `test_classroom_guard.py` 和 `test_physics_tools.py` 再联调。

## 应用配置

由 `OCTOP_GATEWAY_CONFIG` 指定外置 `config.json`，默认读取工作目录的同名文件。以下示例中的上游地址、登录信息、学校和摘要都要替换为实际值。配置和数据库仅允许所需的服务账号访问，勿放入源码或安装包。

```json
{
  "upstream": "http://127.0.0.1:8000",
  "octop": {
    "username": "<Octop服务账号>",
    "password": "<Octop服务账号密码>"
  },
  "database_path": "gateway.sqlite3",
  "apps": {
    "wuxiaozhi": {
      "school_id": "campus-a",
      "sha256": "<应用密钥的64位十六进制摘要>",
      "experts": ["AI-physics-lab"],
      "expert_policies": {
        "AI-physics-lab": {
          "require_memory_off": true,
          "require_guard": true,
          "modes": ["ask", "plan", "craft"],
          "skills": ["wxz-inquiry", "wxz-operation", "wxz-image", "wxz-measurement", "wxz-fit", "wxz-simulation"],
          "knowledge_base_ids": [],
          "mcp_servers": ["wxz-physics", "wxz-data"],
          "max_file_bytes": 10485760,
          "max_files": 10
        }
      }
    }
  }
}
```

- 每个应用固定对应一所学校。应用 ID、学校 ID、用户范围标识允许 1 至 128 个 ASCII 字母、数字或 `_.@-`。专家 ID 区分大小写，只接受 ASCII 字母、数字、下划线或短横线。缺少学校 ID、多个应用共用密钥摘要、隔离开关类型错误会阻止启动。
- `require_memory_off` 和 `require_guard` 均默认为 `true`。查询能力、创建或确认可写会话、上传和发送时，网关每次查询 Octop 的记忆开关和插件状态。记忆仍开启、插件缺失、未加载、未启用、版本不符或检测失败时，网关拒绝这些操作。历史与用量接口仍按归属提供只读查询。仅在独立的非教学环境中才考虑明确配置为 `false`。
- `modes` 默认为 `ask`、`plan`、`craft`。默认模式依次选用有效的策略值、专家设置或首个允许的模式。每轮重新读取 Octop 已启用技能及挂载的知识库和 MCP 连接器，与应用策略取交集。列表留空数组会停用对应资源，省略则沿用专家授权。课堂插件还会在模型与工具调用时执行限制，能力列表不能替代工具授权。
- `database_path` 默认是配置文件所在目录下的 `gateway.sqlite3`。相对路径以配置目录为起点。网关持久保存归属摘要、唯一线程 ID、只读标记、创建时间以及已用附件路径的摘要。文件读取授权仅当轮有效。数据库丢失会导致原线程无法访问，不能用请求者提供的线程号恢复。
- 配置变更后重启网关。现有 Linux 用户服务为 `octop-expert-gateway.service`，运行目录下已安装上述模块时，可用以下命令在同等条件下启动单个实例。已由服务管理器启动时请勿重复运行。

```bash
export OCTOP_GATEWAY_CONFIG="$HOME/octop-expert-gateway/config.json"
.venv/bin/python -m uvicorn octop_expert_gateway.app:app --host 127.0.0.1 --port 18089 --ws-max-size 1048576 --no-access-log
```

`GET /health` 只说明网关进程可响应。实际可用性还需验证登录、线程创建、插件加载、权限检查、附件及回复。

## 物小智按需工具的边界

仅 `wuxiaozhi` 应用的 `AI-physics-lab` 在 Craft 模式下支持本轮数据调用。其他应用或专家要接入，需另配可信身份和业务端回调。不要复用同一应用标识和密钥。配置示例中的学校标识为占位值，已建库的应用保留原有标识。

1. Java 先核实登录人和当前任务。浏览器只能请求是否允许按需使用。后端生成 `data_tools`，明确区分实时步骤、工位配置、当前步正式记录、当前仿真摘要及当前仪器画面。浏览器不发送 MCP 参数。仅本轮附带读数或摘要优先，附有文件时不拍照。
2. 网关校验会话归属、模式和连接器。对话中只封装当轮关联号与许可名，课堂插件在发给模型前移除该段。实际凭证保存在网关授权表中，插件依据服务器线程和关联号查询，每次调用重写全部模型参数。只有授权范围与[教学意图](classroom-guard/teaching_intent.py)相符的工具才提供给模型。规则负责缩小候选范围，是否调用由模型根据本轮证据判断。
3. MCP 通过本机套接字请求网关。网关在原有业务 WebSocket 上发送 `mentor.request`，仅受理该连接相同请求号的 `mentor.result`。物小智按原登录人复核任务和步骤，仿真只返回当前轮次同步计数。学生界面展示工具状态。MCP 结果直接回到当前模型，不向浏览器转发底层原始数据。Octop 对话历史仍可能保存工具证据和答复。
4. 每种工具每轮至多向业务端查询一次。普通查询等待 10 秒、照片 25 秒，自动拍照授权最长 120 秒，预览图去除元数据且不超过 640 KiB。对话结束、取消或断开时撤销授权，网关重启会清理残留记录。设备已执行的拍摄无法撤销。工位、密钥和教师绑定请参照[采集说明](../docs/experiment-collection.md)。
5. 验证时分别检查未授权、拒绝、普通原理题、已提供练习点、学生换班或切步、工位改绑、同一工具重复调用和仿真轮次失效。用例位于 `test_gateway.py`、`test_classroom_guard.py`、`test_teaching_intent.py`、`test_mentor_data.py` 和 `test_physics_tools.py`。网关与 Octop 用各自虚拟环境运行测试。

## 旧会话迁移

在可信业务后端导出已核实的 `expert_conversation_links` 映射。只导出原数据库中已有的用户、专家、对话和线程对应关系。实验台 `user_id` 是 `<学生编号>.lab.<实验会话编号>`，独立问答为学生编号字符串。已有数据缺少实验会话归属时不得猜测。读取同一账户的授权配置填入应用和学校。保留未能核实的原始记录，单独复核。

离线导入只接受标准输入中的 UTF-8 JSON 数组。示例如下，编号为虚构数据。

```json
[
  {
    "app_id": "wuxiaozhi",
    "school_id": "campus-a",
    "expert": "AI-physics-lab",
    "user_id": "101.lab.1024",
    "conversation_id": "94fca1a6-a3e6-4222-b99b-ffe7f6c6c7da",
    "thread_id": "thr_example123"
  }
]
```

在备份完成、旧服务已暂停后，配置与新服务一致的 `OCTOP_GATEWAY_CONFIG`。将经核实的导出流直接送入以下命令，也可从受保护的迁移文件重定向。导入结束后按学校数据管理要求清理中转文件，保留原始备份。

```bash
.venv/bin/python -B src/octop_expert_gateway/app.py import-legacy < "$TRUSTED_MAPPING_FILE"
```

导入操作只写网关 SQLite。成功返回 `{"imported": 新增数量}`。重复导入同一旧映射时新增数为零。应用未授权、学校不匹配、线程号冲突、覆盖现有可写映射等情况会整批回滚。没有在线接口可将任意线程绑定给调用方。

升级后旧对话返回 `legacy_read_only: true`。可查看历史和用量，历史保留问答正文，隐藏旧思考和推理块。不能上传或追加消息。继续实验时为当前场次创建新的业务对话 UUID。未导入的旧记录即使带正确格式的 `X-Thread-Id` 也会被拒绝，需核实并重新离线导入。

## 业务接口

以下路径都以 `/v1/experts/{expert}` 开头。HTTP 与 WebSocket 握手均提供 `X-Octop-App` 和 `Authorization: Bearer <应用密钥>`。学校由网关配置决定，调用方不得指定或覆盖。除能力列表外，HTTP 请求还必须包含 `X-User-Id` 和 `X-Conversation-Id`（UUID），由业务后端按登录用户和已授权场次构造。不同应用、学校、专家、用户或实验场次即使使用同一 UUID，仍对应不同的归属。

| 接口 | 请求和返回 |
| --- | --- |
| `GET /capabilities` | 返回专家名称、模式、默认模式、附件限制及技能、知识库、MCP 列表。 |
| `POST /threads` | 空请求体或 `{}`。首次调用不传 `X-Thread-Id`，相同归属重试返回已有映射。已绑定的业务会话必须携带 `X-Thread-Id`，此时只校验，绝不创建或改绑。返回 `thread_id` 和 `legacy_read_only`。 |
| `GET /history?limit=200&offset=0` | 必传 `X-Thread-Id`。每页 1 至 200 条，偏移 0 至 99999，返回 `messages`、`has_more`、`history_loading` 和只读标记。用原始数组长度推进偏移，非展示消息以 `{}` 占位。 |
| `GET /context-usage` | 必传 `X-Thread-Id`。只返回可用的 `used_tokens`、`max_tokens`、`segments` 和只读标记。 |
| `POST /upload` | 必须先建线程，建议传 `X-Thread-Id` 作断言。每个文件单独发送原始字节流，另带 `X-Filename`（UTF-8 URL 编码的相对名称）和 `Content-Type`。返回 `id`、`name`、`size`、`mediaType`。 |
| `WS /stream` | 首帧包含 `type=user_turn`、`user_id`、`conversation_id`、`text`。可带 `thread_id` 校验，网关始终从数据库取得实际线程。可按能力选择模式、附件和资源。同线程同时只允许一轮，取消时发 `{"type":"cancel"}`。 |

实验台首帧示例使用独立测试账号。实际业务后端应先读取本人当前有效实验和已授权步骤。

```json
{
  "type": "user_turn",
  "user_id": "101.lab.1024",
  "conversation_id": "94fca1a6-a3e6-4222-b99b-ffe7f6c6c7da",
  "text": "下一步该做什么？",
  "conversation_mode": "ask",
  "reasoning_mode": "auto",
  "lab_context": "仅以本轮实验步骤为准。\n实验：牛顿环 (newton_rings)\n第 2 步：目镜视度调节与粗调成像",
  "attachment_ids": [],
  "skills": [],
  "knowledge_base_ids": [],
  "mcp_servers": []
}
```

- 提问最多 16000 字符，有附件时文字可为空。无实验上下文时不接受以 `/` 开头的命令。`reasoning_mode` 允许 `auto`、`enabled`、`disabled`。
- `lab_context` 最多 6000 字符。网关将其编码为单行 JSON 字符串并加上 `[WXZ_LAB_CONTEXT]` 前缀，与问题换行分隔。物小智仅在学生主动选择时附带本步读数，指定课程的原理答疑只带本课教学资料，独立仿真可选附当轮计数，无课程的普通问题不附此字段。历史接口只向已认证业务后端提供已绑定线程的内容，去除记忆元数据、工具输出和内部文件字段。业务后端应在浏览器展示前移除教学上下文首行。
- 上传文件夹时逐文件上传。每轮最多 500 个，单文件上限取应用配置和 Octop 的较小值，Octop 设置缓存 60 秒，读取失败时采用 100 MiB。大于 1 MiB 的请求体使用临时文件，完成或出错后自动关闭。
- 附件凭证绑定完整归属，在当前进程内保留 30 分钟，整批验证后一次性消费。只有即将发送给 Octop 时才写入该线程的 `file_grants`。课堂插件仅允许在此轮处理期间读取获授权文件。正常结束、取消、断连或失败时撤销授权，异常退出残留在服务重新启动时清除。离线导入不会清除运行中的授权。网关通过 `spent_files` 保存已用路径的摘要，拒绝同一路径再次授权。
- 再次读取文件须重新上传，凭证过期、重启或授权失效不会删除 Octop 原文件与对话记录。须另行落实留存与清理安排。线程绑定可跨重启，待用凭证和并发控制只在当前进程生效。保持单实例、单 worker，多人同时上课的并发能力需在目标环境另行压测。
- HTTP 403 表示应用或资源未授权，404 表示会话不匹配，409 表示旧对话只读，503 可能表示隔离检查未通过。遇到这些情况应停止本次操作并向用户提示。不能丢弃旧线程 ID 强行创建，不能绕过网关改为直连 Octop。

## 验证和回退

在仓库根目录运行 `python -B platform/expert-gateway/test_gateway.py -v`，使用临时目录、模拟 HTTP 与 WebSocket，不连接教学数据库或真实 Octop。上线前再用独立测试环境、两组测试身份和无敏感信息的合成附件演练下列情形。

1. 同一学生同时请求建会话，确认只生成一个线程。切换学生、学校、应用、专家和实验场次，沿用原线程号应拒绝读取、上传和发言。
2. 在不同步骤分别提问。只在其中一轮附带测试读数，核对下一轮、新会话和另一学生均未自动复用。分别在 Octop 原生控制台和物小智实验台检查。
3. 上传后先不发送，验证附件尚无授权。发送时核对本线程本轮能读、其他线程不能读。验证本轮结束或取消后文件授权已撤销，再检查凭证过期、重复提交、断线恢复与重启后历史读取。
4. 只在测试环境中模拟记忆检查失败、插件未加载或授权库不可用。确认受影响的写操作或工具访问被拒绝，旧会话仍受归属约束。恢复配置后重新验证。
5. 导入同一批旧映射两次，确认第二次无新增。确认旧对话可读不可续问，未导入的线程无法认领。

如需回退，先暂停专家入口，保存升级后新增的数据库和对话映射，核对回退点的一致性后再恢复对应程序与配置。不能用旧备份覆盖新教学记录。若旧版不具备所需隔离能力，保持专家入口暂停，待隔离验证通过再启用。
