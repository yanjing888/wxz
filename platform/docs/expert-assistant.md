# 物理专家接入与对话归档

## 2026-12-19 本机启用

原「专家顾问」更名为「物理专家」，入口位置不变。本机开发环境的 SSH 隧道和 Java 后端已重新加载，学生端 5174 经后端 8082 接入 `AI-physics-lab`。学校部署包未发布。使用演示账号验证了真实消息收发、刷新加载、归档、查看、恢复。测试消息及其映射已经清理。实验台的右侧栏、失败重试及窄屏交互使用模拟实验会话验证。

在「实验台 → 物小智 → 物理专家」选择右侧对话的「归档」。记录会移到「已归档」，仍可查看，点「恢复」后可接着提问。窄屏从对话选择器切换列表。「原理答疑」中的物理专家使用历史下拉框。归档只改变本人的对话映射，不归档实验会话，不删除 Octop 消息，不修改仪器读数、报告或成绩。实验结束后的只读限制仍有效。

欢迎页显示 AI 助手与「@物理专家」。实验台提问仍附带经过校验的步骤，聊天界面省略重复的实验与步骤说明。快速开始会填入可编辑草稿。加号可切换模式、拍照或附带读数，闪电选择资源，回形针选择文件及文件夹。物理专家回复正文 12.5px，小标题 14px。其他问答的字号保持原样。

### 实验助教与物理专家的首页

实验台和独立原理答疑页都沿用原有的两个助手。实验助教在首次提问前提供 3 个可编辑的常见问题，牛顿环实验使用与现场操作或原理答疑对应的问题。底部输入框保持原位置，不再重复列出问题。实验台仍支持发图。独立原理答疑页的实验助教接口只接收文本，保留语音转文字，隐藏未接入的图片按钮。

鼠标移入欢迎图时，实验助教的放大镜和干涉环依次亮起，物理专家眨眼挥手。动画只播放一次，移出再进入可重播。开启系统减少动态效果时保持静止。实验助教使用内置 imagegen 生成透明底素材，等尺寸转为 [WebP](../frontend/src/components/chat/lab-assistant.webp)。生成提示词如下。

> 为大学物理实验助手创作一张独立的透明底 3D 插图。珍珠白的小型 AI 实验员，戴通透的湖蓝色护目镜，温和聪慧的眼睛和微笑，微微侧头，手持一把精致的放大镜观察一小片呈同心干涉环的圆形玻璃片。专业的蓝白配色，少量橙黄细节，柔和棚拍光，细腻的磨砂陶瓷和玻璃反射。居中的半身构图，轮廓完整，适合缩小放在白色界面上。仅角色与手持器材，透明背景，无文字、标志、气泡或其他装饰。

### 实验助教归档

- 实验台按本人和当前实验读取「已归档」，沿用 `lab_sessions.history_archived`。选择记录只读预览，返回后保留当前对话草稿。恢复只把原记录放回「最近对话」，不会切换当前实验会话或重开已完成的实验。归档正在使用的实验会话仍会新建会话，操作前提示原读数留在旧会话中。需要接着查看旧读数时，先恢复，再从「最近对话」选择原会话。
- 独立原理答疑按本人及 `explore` 工具保存历史，不按实验拆分，与实验台的会话分开。历史下拉列表可选择已归档记录。归档仅写入 `ai_conversations.archived_at`，恢复后方可继续提问。升级前已备份本机该表。
- 本机只读接口检查确认可以读取原有实验台归档。通过模拟数据验证实验台和独立页的预览、恢复、失败重试与草稿保留，未改写教学记录。Chrome 电脑端检查了 1280×720、1366×768、1440×900、1920×1080 的实验台布局，以及两处欢迎图悬停、复播与减少动态效果。前端回归入口为 `npm run test:assistant-welcome`，后端新增 `LabSessionArchiveTest` 和 `AiConversationArchiveTest`。以上为开发环境验证，未做学校课堂验收。

## 2026-12-18 受控演示

服务器上的物小智专家网关已允许 `AI-physics-lab`（物小智·物理实验导师）和 `wxz-coding-tutor`（原编程导师）。只更新并重启了专家网关。教学平台的前端、Java 后端和隧道脚本改动留在本地，尚未发布。没有变更 Octop 专家的模型、知识库、连接器和技能配置。

**一个物理专家服务多个实物实验。** 实验台把实验会话和当前步骤交给物小智后端。后端校验学生、当前分配和可达步骤，从实验配置取名称、步骤与操作要点。现场提示要求留在仪器旁核实能观察的现象，不引导返回仿真。专家回复仍需教师用样例复核。两项独立仿真不走这个实物实验入口。

- 实验台首次保留实验助教，主动选择物理专家后记住用户偏好。「检查读数」仍由原实验助教处理。切换助手不会把另一侧的草稿自动发送。
- 新对话读取 Octop 的可用模式和默认模式。验证当日物理专家默认为 Craft，有 24 个已启用的通用技能，尚未绑定知识库和 MCP。设置中可选 Ask、Plan、Craft 和可用的技能、知识库、连接器。设置页在面板加载时获取列表，管理员修改后重新打开面板刷新。网关发送每一轮前重新核验所选资源。审批仍在 Octop 处理。
- 附件支持相机、CCD 图片、普通文件与文件夹。选择后先预览，发送时按文件上传。相对路径保留为名称，服务器不重建文件夹。单文件取 Octop 与 Spring 上传上限的较小值，另为表单预留 32 KiB。500 是网关每轮文件数上限，大批量还受所用模型、上下文和凭证有效期限制。未做大批量压测。
- 只有主动勾选才附带当前步骤最近最多 10 条可用正式读数。只选择配置列与单位，按时间升序，总量受上下文长度限制。没有可用读数时提示先保存或取消勾选。切换步骤清除勾选。已经发送的内容会进入该次 Octop 对话历史，取消勾选不会撤回历史。
- 工作区由同一服务账号使用。凭证限制应用、专家、学生、实验场次和对话，不能单凭凭证隔离上游工具读取的文件。Ask 也需要核实工具可读范围。只使用非敏感演示材料，正式进班前验证工作区隔离、文件留存与删除、权限和审计。详见[网关协议与边界](../expert-gateway/README.md)。

### 验证记录

| 范围 | 结果 |
| --- | --- |
| 实际服务器 | 新旧专家能力接口成功。物理专家 Ask、Plan、Craft 均返回预期短回复。用合成 PNG、CSV 和中文目录相对名称做了上传与 Ask 消息联调，历史保留两个附件。未授权、跨实验、跨对话及凭证重放被拒绝。合成文件按名称与内容核对后移除，测试线程已清理。 |
| 本地临时副本连接实际网关 | 用模拟会话映射和步骤，Java 通过 SSH 读取能力、在指定测试线程中追问，通过 SSE 收到回复，再由历史代理恢复上下两轮。未连接教学数据库。 |
| 本地离线 | 网关 9 项、历史代理 3 项、后端控制器及上下文和历史 10 项、已有过程考核 3 项测试通过。前端做了内存构建和模拟接口交互检查。 |
| 仍待验证 | 真机拍照与 CCD、真实课堂及并发、真实学校数据库迁移、专家的物理判断质量、技能实际执行和审批。知识库及连接器待管理员配置后再验收。 |

### 后续教学平台部署准备

1. 同步前端、后端与两个 Python 脚本。配置中显式的 `expertId` 优先。未指定时，隧道优先选已获授权的 `AI-physics-lab`，旧网关只授权编程导师时选用 `wxz-coding-tutor`。切换专家会分开显示历史，原记录保留。使用既有隧道进程不会重新生成配置，需在获准的教学平台更新窗口重新启动隧道并重新加载后端配置。
2. 在测试库确认 `expert_conversation_links` 的实验场次和归档时间列均可空。自动建表更新关闭且已有旧表缺列时，先按学校迁移流程备份并仅执行缺列对应的 SQL。历史数据保留空值，不猜测所属实验。未归档记录的归档时间为空。

   ```sql
   ALTER TABLE expert_conversation_links ADD COLUMN lab_session_id BIGINT NULL;
   ALTER TABLE expert_conversation_links ADD COLUMN archived_at DATETIME(6) NULL;
   ```

3. 核验专家名、会话恢复、两人两实验切换、空读数、附件失败后重试。模拟断开网关，确认 Dify 和正式数据保存可独立使用。用[过程评价审查清单](process-assessment-review.md)核对教师端。学校课堂启用需单独验收。

### 本次服务器回滚点

仅供该次网关回退。备份目录为 `/home/mhw/octop-expert-gateway/backups/before-physics-20261218T151824Z`，包含原 `app.py`、`config.json`、用户服务单元及 `SHA256SUMS`。配置含密钥，仅服务器账号可读。新版本代码 SHA-256 为 `373bf04e9024c05eb6fb94a6b60c85778c0639fd8b6ccfbf6ef711f727faa8ab`。

回退前确认没有进行中的请求，且上述文件自本次升级后未另作改动。若后来新增授权或更换密钥，需保留最新值并单独复核。以下命令仅适用于这次升级的原始回退点，未在现网执行。

```bash
set -eu
cd "$HOME/octop-expert-gateway"
b="$PWD/backups/before-physics-20261218T151824Z"
(cd "$b" && sha256sum -c SHA256SUMS)
install -m 600 "$b/app.py" src/octop_expert_gateway/app.py
install -m 600 "$b/config.json" config.json
install -m 600 "$b/octop-expert-gateway.service" "$HOME/.config/systemd/user/octop-expert-gateway.service"
systemctl --user daemon-reload
systemctl --user restart octop-expert-gateway.service
systemctl --user is-active octop-expert-gateway.service
curl --retry 6 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:18089/health
```

旧网关只允许原编程导师，不含新版能力发现和上传接口。回退后需确认调用方的专家编号与旧授权一致。

## 正式发布包更新

程序更新包默认不包含 config 目录。升级时保留服务器原有的 application.yml、dify.env、expert.env 和 expert-relay.json，不能用配置模板覆盖。Windows 发布包的 start.bat 会先运行 scripts/start-expert-relay.ps1；没有 expert-relay.json 时跳过隧道，后端继续启动。有该配置时需要按下文安装本机 Python 虚拟环境及依赖。Linux 启动脚本直接启动 Java，应使用可达的网关配置或在启动前自行准备隧道。

实验台始终显示“实验助教”和“物理专家”。当后端没有启用专家接口，或可用性请求失败时，专家按钮显示“暂不可用”，不影响实验助教。实际回复需要服务器专家网关地址、身份信息及网络连接正常。

“物小智”与“原理答疑”中的回复助手可切换为实验助教或物理专家。

本机使用 SSH 隧道访问专家网关。相关脚本、配置及依赖全部位于本项目中，不依赖其他工作目录。

首次在 Windows 部署时，在 platform 目录运行：

```powershell
python -m venv .expert-relay-venv
.expert-relay-venv/Scripts/python.exe -m pip install -r scripts/expert-relay-requirements.txt
Copy-Item config/expert-relay.json.example config/expert-relay.json
```

填写 `config/expert-relay.json` 中的实际连接信息和 SSH 主机公钥。现有本机配置已恢复，无需覆盖。

日常使用 `scripts/start.bat` 或 `scripts/run-backend.bat`。后端启动前会启动隧道，读取远端应用密钥，生成 `config/expert.env`；后端自动加载该文件。重复启动复用本项目已有隧道；连接失败会明确报错。`scripts/stop.bat` 同时停止隧道。

没有隧道配置文件时，后端按原有方式启动。使用可直接访问的专家网关时，还需配置可达的线程与历史代理。核对 `config/expert.env` 中的 `octop.preview.enabled`、`octop.preview.base-url`、`octop.preview.expert-id`、`octop.preview.gateway-key` 和 `octop.preview.history-url`。历史代理必须与聊天使用同一专家。

实际 SSH 配置、生成的密钥配置及虚拟环境均被 Git 忽略。迁移机器时需安全迁移实际配置，并重新创建虚拟环境。不要将密钥放入前端代码。

连接日志：`logs/expert-relay.log`、`logs/expert-relay.err`。独立管理隧道可运行 `scripts/start-expert-relay.ps1` 与 `scripts/stop-expert-relay.ps1`。

## 会话恢复

每次“新对话”使用独立编号，对应 Octop 的一个 `thread_id`。MySQL 的 `expert_conversation_links` 保存学生账号、专家、实验会话编号、对话与线程编号、标题、模式及更新时间。完整消息仍保存在 Octop。刷新后按用户、专家与实验会话恢复对话。独立问答和旧记录的实验会话编号为空。首次发送消息时才创建线程，后续提问使用原线程。

项目内 `scripts/expert_history_proxy.py` 通过现有 SSH 连接读取 Octop 的历史接口，默认监听本机 18090，仅接受应用密钥鉴权。浏览器通过物小智后端访问；后端先验证会话归属，不向学生暴露服务账号或密钥。

`expert-gateway/app.py` 是配套专家网关源码，已补上显式 `thread_id` 转发。部署的网关也必须包含这一改动，否则旧网关可能丢弃编号并回到默认会话。旧测试阶段未保存对应关系的对话，不会被自动混入学生个人历史。
