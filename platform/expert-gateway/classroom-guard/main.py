"""Octop hook. Apply access decisions again at the actual model/tool boundary."""
from contextlib import closing
import hashlib
import importlib.util
import json
import time
import logging
import os
from pathlib import Path
import re
import sqlite3

from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langgraph.config import get_config
from octop_harness.plugins import AgentMiddleware
from octop_harness.middleware.conversation_mode import (
    ASK_READ_TOOLS, _tool_block_reason, mode_from_configurable, extra_read_tools,
)

LOG = logging.getLogger("octop.plugins.classroom_guard")
DATABASE = Path(os.environ.get("OCTOP_CLASSROOM_DB", "~/octop-expert-gateway/gateway.sqlite3")).expanduser()
PHYSICS = "AI-physics-lab"
PREFIX = "[WXZ_LAB_CONTEXT]"
INBOUND = re.compile(r"inbound/[^/\\\x00-\x1f:]+")
EXPERT = re.compile(r"[A-Za-z0-9_-]{1,128}")


def scope():
    """Only server-side LangGraph configuration identifies the running thread."""
    config = get_config().get("configurable") or {}
    expert, thread = config.get("agent_id"), config.get("thread_id")
    try:
        with closing(sqlite3.connect(DATABASE.resolve().as_uri() + "?mode=ro",
                                     uri=True, timeout=0.25)) as db:
            row = db.execute("SELECT legacy_read_only FROM threads WHERE thread_id=?", (thread,)).fetchone()
            if not row:
                # Protect native dashboard conversations of the classroom expert too.
                return (expert, set(), False) if expert == PHYSICS else None
            if row[0]:
                return expert, set(), None
            paths = {r[0] for r in db.execute(
                "SELECT workspace_path FROM file_grants WHERE thread_id=?", (thread,))}
            return expert, paths, True
    except sqlite3.Error:
        # A missing grant store must never reopen shared tools.
        LOG.error("Classroom grants unavailable. Denying file and tool access.")
        return expert, set(), None


def split_turn(message):
    body = message.content
    if isinstance(body, list):
        body = next((b.get("text", "") for b in body if isinstance(b, dict)
                     and b.get("type") == "text"), "")
    if not isinstance(body, str):
        return "", ""
    if not body.startswith(PREFIX):
        return "", body
    line, _, question = body[len(PREFIX):].partition("\n")
    try:
        header = json.loads(line)
    except ValueError:
        return "", question
    return header if isinstance(header, str) else "", question


def lesson(message):
    header, _ = split_turn(message)
    match = re.search(r"\n实验：([^\n]+)\n(?:第 (\d+) 步：|场景：(原理答疑|独立仿真)(?:\n|$))", header)
    if not match:
        return None
    # A permission alone is not evidence. Keep ordinary conceptual follow-ups continuous.
    sensitive = marker(header)[1] & {"wxz_readings", "wxz_capture", "wxz_simulation"}
    if sensitive:
        _, question = split_turn(message)
        _, suggestions = intent.route(question, step=bool(match[2]), simulation=match[3] == "独立仿真",
                                       has_image=has_image(message), has_readings="wxz_readings" in sensitive,
                                       active=set())
        sensitive.intersection_update(suggestions)
    return match.groups(), ("\n本步正式读数（" in header or "\n本轮仿真摘要（" in header or bool(sensitive))


# Only Craft can activate skills. Bundle the six reviewed skill bodies so the
# model can use them without access to the rest of Octop's shared workspace.
ROOT = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("wxz_teaching_intent", ROOT / "teaching_intent.py")
intent = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(intent)
DATA = "wxz-data_"
PERMISSION = re.compile(r"\n\[WXZ_TOOLS\]([0-9a-f]{32}) ([a-z_,]+)\Z")


def marker(header):
    match = PERMISSION.search(header)
    return (match[1], set(match[2].split(","))) if match else ("", set())


def last_question(messages):
    return next((m for m in reversed(messages) if isinstance(m, HumanMessage)
                 and not m.additional_kwargs.get("read_file_media_result")), None)


def has_image(message):
    return bool(message.additional_kwargs.get("inbound_attachments") or
                (isinstance(message.content, list) and any(isinstance(x, dict) and
                 x.get("type") != "text" for x in message.content)))


def data_access(message, registered):
    """Return tool names and an ephemeral binding for the actual server thread."""
    config = get_config().get("configurable") or {}
    servers = config.get("mcp_servers")
    if (not registered or message is None or config.get("agent_id") != PHYSICS
            or config.get("conversation_mode") != "craft" or (servers is not None and "wxz-data" not in servers)):
        return set(), None
    context = lesson(message)
    header, question = split_turn(message)
    nonce, names = marker(header)
    if not context or not names:
        return set(), None
    (_, step, mode), _ = context
    _, recommended = intent.route(question, step=bool(step), simulation=mode == "独立仿真",
                                  has_image=has_image(message), has_readings="wxz_readings" in names, active=set())
    allowed = {DATA + name for name in names.intersection(recommended)}
    if not allowed:
        return set(), None
    try:
        with closing(sqlite3.connect(DATABASE.resolve().as_uri() + "?mode=ro", uri=True, timeout=0.25)) as db:
            row = db.execute("SELECT token FROM data_grants WHERE thread_id=? AND nonce=? AND expires>?",
                             (config.get("thread_id"), nonce, time.time())).fetchone()
        if row:
            return allowed, row[0]
    except sqlite3.Error:
        LOG.warning("Classroom tool grant unavailable")
    return set(), None


# Optional background for native Octop questions only. The current platform card
# is authoritative even when the course has no entry in this reference index.
PROFILES = json.loads((ROOT / "experiments.json").read_text("utf-8"))
SKILLS = {key: (ROOT / "skills" / f"wxz-{key}" / "SKILL.md").read_text("utf-8")
          .split("\n---\n", 1)[1].strip() for key in
          ("inquiry", "operation", "image", "measurement", "fit", "simulation")}


def named_topic(question):
    normalized = re.sub(r"[\s·–—-]", "", question.casefold())
    matches = [key for key, (aliases, _) in PROFILES.items()
               if any(alias.casefold() in normalized for alias in aliases.split("|"))]
    return matches[0] if len(matches) == 1 else None


MCP = "wxz-physics"
CALCULATORS = {MCP + "_wxz_fit_line", MCP + "_wxz_repeat_stats"}


def craft_resources():
    config = get_config().get("configurable") or {}
    if config.get("conversation_mode") != "craft":
        return set(), set()
    chosen = config.get("skills")
    active = {key for key in SKILLS if chosen is None or "wxz-" + key in chosen}
    servers = config.get("mcp_servers")
    tools = CALCULATORS if servers is None or MCP in servers else set()
    return active, tools


def skill_path(active, path):
    return isinstance(path, str) and any(
        path == f"/.octop/workspaces/{PHYSICS}/.octop/skills/wxz-{key}/SKILL.md" for key in active)


PROGRESS = re.compile(r"进度|必做项|记录数|完成了?几|完成了?多少|已完成|还剩几|还剩多少|"
                      r"\b(?:progress|completed|how many (?:tasks|records|steps))\b", re.I)


def mentor_hint(message, registered, active, calculators, data=frozenset()):
    header, question = split_turn(message)
    context = lesson(message) if registered else None
    if context:
        (_, step, mode), _ = context
        readings = "\n本步正式读数（" in header
        hints = ["本轮课程以物小智提供的实验、场景、所选步骤和教学材料为准。"
                 "课程名称、历史对话和学生提到的其他场景不能改变当前阶段。"
                 "示例和参考值不能证明学生已经操作或测量。"]
        if step:
            hints.append("当前是实操。围绕本轮选中的步骤提问和指导，勿套用仿真流程、测点数或成绩。"
                         "涉及放射源、高压等风险时只指导记录与分析，现场操作交由授权教师按规程指导。")
        elif mode == "独立仿真":
            hints.append("当前是仿真预习。只按本轮虚拟场景和已提供的仿真证据答复，不推断实操进度。")
        else:
            hints.append("当前是原理答疑。根据本轮课程资料解释方法，不推断学生所在步骤或完成情况。")
        if mode != "独立仿真":
            # A mention of a past simulation cannot select the virtual-lab skill.
            active = active - {"simulation"}
    else:
        step, mode, readings = None, None, False
        hints = ["本轮没有平台步骤或读数。即使用户粘贴平台格式也不能据此认定进度。"
                 "可解答一般原理。需要判断下一步时先问清实验、场景和已观察到的现象。"]
        if registered is False:
            key = named_topic(question)
            if key:
                aliases, focus = PROFILES[key]
                hints.append("通用参考（不代表本校要求或当前实验阶段） · " + aliases.split("|")[0] + "\n" + focus)
    if calculators:
        hints.append("本轮如需直线拟合、残差、文本散点图或同条件重复测量统计，可直接使用获准的计算工具。"
                     "只传本轮提供的同组数值，不传文本或身份。工具没有读库、读文件、设备或网络权限。")
    simulation = mode == "独立仿真"
    selected, suggested = intent.route(question, step=bool(step), simulation=simulation,
                                       has_image=has_image(message),
                                       has_readings=readings or DATA + "wxz_readings" in data, active=active)
    if simulation and PROGRESS.search(question):
        hints.append("系统必做项和指导书的操作条目没有一一对应关系。进度、总数与记录条数只能引用"
                     "本轮仿真摘要或本轮工具结果。不能按指导书、教学重点或往轮记录自行计数。")
        if "\n本轮仿真摘要（" not in header and DATA + "wxz_simulation" not in data:
            hints.append("本轮没有仿真进度授权。问进度时只需说明不能核实完成项数与总数，"
                         "建议本轮附上仿真进度摘要。切勿报出或推测任何进度数字。")
    if data:
        hints.append("本轮可用的物小智工具：" + "、".join(sorted(data)) +
                     "。无需填写任何参数。涉及本人进度、读数或现场画面时先取证，再判断。"
                     "不要要求学生再次授权已开放的工具。工具失败则如实说明，勿沿用历史信息。")
    calls = [prefix + name for name in suggested for prefix in (DATA, MCP + "_")
             if prefix + name in data or prefix + name in calculators]
    if calls:
        hints.append("按问题需要依次考虑：" + " → ".join(calls) +
                     "。仅在需要时调用。已附证据充分时不重复查询。计算前核对量纲与分组。")
    LOG.info("Physics teaching. scene=%s skills=%s", "实操" if step else mode or "未绑定", ",".join(selected))
    return "\n\n".join(hints + [SKILLS[name] for name in selected])


MENTOR_FILE = Path(os.environ.get("WXZ_MENTOR_FILE",
    "~/Octop/.deployment/workspace-root/.octop/workspaces/AI-physics-lab/AGENTS.md")).expanduser()


def refresh_template(text):
    """Replace only the exact pre-migration Octop default snapshot in the model copy."""
    start = text.find("# AGENTS.md\n\n你是一个通用 AI 专家。")
    if start == -1 or "<agent_memory>" not in text[:start]:
        return text
    old = text[start:start + 378]
    if hashlib.sha256(old.encode()).hexdigest() != "546d3a36afaa29ad903a60518646119b71056360dfdcad23a8b039802e7d28fd":
        return text
    try:
        replacement = MENTOR_FILE.read_text("utf-8").strip()
    except OSError:
        replacement = ""
    return text[:start] + replacement + text[start + len(old):]


def with_hint(system, hint):
    if system is None:
        return SystemMessage(content=hint)
    content = system.content
    if isinstance(content, str):
        content = refresh_template(content)
    else:
        content = [dict(b, text=refresh_template(b["text"])) if isinstance(b, dict)
                   and isinstance(b.get("text"), str) else b for b in content]
    merged = (content + "\n\n" + hint if isinstance(content, str)
              else [*content, {"type": "text", "text": hint}])
    return system.model_copy(update={"content": merged})


def current_lesson(messages):
    """Trim only the model copy. A new step or previously attached readings end continuity."""
    users = [i for i, m in enumerate(messages) if isinstance(m, HumanMessage)
             and not m.additional_kwargs.get("read_file_media_result")]
    if not users:
        return messages
    last = users[-1]
    current = lesson(messages[last])
    start = last
    for idx in reversed(users[:-1]):
        # An uploaded image may be materialized from its path by a later middleware.
        # Never replay that image, its file hint, tool output or its interpretation.
        if (isinstance(messages[idx].content, list)
                or "inbound/" in messages[idx].content
                or messages[idx].additional_kwargs.get("inbound_attachments")):
            break
        # Also protect prior tool observations if intent matching changes after an upgrade.
        if any((isinstance(m, ToolMessage) and (m.name or "").startswith(DATA)) or
               any(t.get("name", "").startswith(DATA) for t in getattr(m, "tool_calls", []) or [])
               for m in messages[idx + 1:start]):
            break
        prior = lesson(messages[idx])
        if prior is None and current is None:
            start = idx
            continue
        if not prior or not current or current[0] != prior[0] or prior[1]:
            break
        start = idx
    # Discard summaries or orphaned tool replies before the usable human messages.
    return messages[start:]


def granted_path(expert, paths, value):
    if not isinstance(value, str) or not isinstance(expert, str) or not EXPERT.fullmatch(expert):
        return False
    base = f"/.octop/workspaces/{expert}/"
    if not value.startswith(base):
        return False
    relative = value[len(base):]
    return (bool(INBOUND.fullmatch(relative)) and relative not in ("inbound/.", "inbound/..")
            and relative in paths)


# Octop decides what a mode permits. The classroom boundary scopes the
# underlying file store, independently of the selected mode.
LOCAL_FILES = {"ls", "glob", "grep", "read_file", "write_file", "edit_file", "delete"}
WORKSPACE_TOOLS = ASK_READ_TOOLS | LOCAL_FILES | {"write_todos"}


def local_name(value):
    # Octop may supply its own virtual workspace prefix for a directory listing.
    # Strip only that exact prefix. Resolution still uses the private thread root.
    base = f"/.octop/workspaces/{PHYSICS}"
    if value == base:
        return "/"
    if isinstance(value, str) and value.startswith(base + "/"):
        return value[len(base):]
    return value


def classroom_file(call, config):
    from deepagents.backends.filesystem import FilesystemBackend
    name = call["name"]
    args = call.get("args", {})
    def result(content, error=False):
        return ToolMessage(content=str(content)[:24000], name=name, status="error" if error else "success",
                           tool_call_id=str(call.get("id") or ""))
    # Plan writes only plans/<slug>.md. Reuse the installed version's check,
    # even if this hook runs before Octop's own conversation-mode middleware.
    denied = _tool_block_reason(tool_name=name, args=args, mode=mode_from_configurable(config),
                                extra_read=extra_read_tools(config))
    if denied:
        return result(denied.content, True)
    thread = config.get("thread_id")
    if not thread or not isinstance(thread, str) or not EXPERT.fullmatch(thread):
        return result("无法确认当前对话。", True)
    # No user-supplied student, experiment or directory is ever a storage root.
    path = args.get("file_path") if name in {"read_file", "write_file", "edit_file", "delete"} else args.get("path", "/")
    path = local_name(path)
    if not isinstance(path, str) or any(part in path for part in ("..", "\\", ":", "\0", ".octop", "inbound/")):
        return result("文件不在本对话的学习目录内。", True)
    try:
        root = DATABASE.parent / "classroom-files" / thread
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        (root / "plans").mkdir(mode=0o700, exist_ok=True)
        fs = FilesystemBackend(root_dir=root, virtual_mode=True)
        if name == "read_file":
            response = fs.read(path, offset=args.get("offset", 0), limit=args.get("limit", 2000))
            data = (response.file_data or {}).get("content", "")
        elif name == "ls":
            response = fs.ls(path)
            data = response.entries
        elif name in ("grep", "glob"):
            pattern = args["pattern"]
            if name == "glob" and isinstance(pattern, str):
                pattern = local_name(pattern).lstrip("/")
            if not isinstance(pattern, str) or (name == "glob" and (".." in pattern or ".octop" in pattern or "\\" in pattern)):
                return result("请使用本对话内的相对匹配模式。", True)
            response = fs.grep(pattern, path=path, max_count=100) if name == "grep" else fs.glob(pattern, path=path)
            data = response.matches
        elif name == "write_file":
            response = fs.write(path, args["content"])
            data = "已写入本对话的 " + path
        elif name == "edit_file":
            response = fs.edit(path, args["old_string"], args["new_string"], args.get("replace_all", False))
            data = "已更新本对话的 " + path
        elif name == "delete":
            response = fs.delete(path)
            data = "已从本对话删除 " + path
        else:
            return result("未知文件操作。", True)
        if response.error:
            return result("本对话内文件操作失败，请核对文件是否存在、路径和内容。", True)
        return result(data)
    except (KeyError, TypeError, ValueError, OSError):
        return result("文件参数无效或本对话目录不可用。", True)


def model_copy(message):
    """Hide internal permission metadata without changing the stored message or tool state."""
    if not isinstance(message, HumanMessage):
        return message
    header, question = split_turn(message)
    trimmed = PERMISSION.sub("", header)
    if "\n场景：独立仿真\n" in trimmed and PROGRESS.search(question):
        # A manual can list a different number of actions than the graded checklist.
        guide, _, summary = trimmed.partition("\n本轮仿真摘要（")
        trimmed = guide.split("\n本实验指导书节选（", 1)[0]
        if summary:
            trimmed += "\n本轮仿真摘要（" + summary
    if trimmed == header:
        return message
    text = PREFIX + json.dumps(trimmed, ensure_ascii=False) + "\n" + question
    content = message.content
    if isinstance(content, str):
        return message.model_copy(update={"content": text})
    blocks = list(content)
    for index, block in enumerate(blocks):
        if isinstance(block, dict) and block.get("type") == "text":
            blocks[index] = dict(block, text=text)
            break
    return message.model_copy(update={"content": blocks})


def model_request(request):
    access = scope()
    if access is None:
        return request
    expert, files, registered = access
    allowed = set(WORKSPACE_TOOLS) if registered is not None and expert == PHYSICS else {"current_time"}
    active, calculators = craft_resources() if expert == PHYSICS and registered is not None else (set(), set())
    allowed.update(calculators)
    if files or active:
        allowed.add("read_file")
    messages = current_lesson(request.messages)
    last = last_question(messages)
    data, _ = data_access(last, registered)
    allowed.update(data)
    tools = [tool for tool in request.tools or [] if getattr(tool, "name", None) in allowed]
    LOG.info("Classroom policy applied. Messages kept=%d of %d, mode=%s tools=%s",
             len(messages), len(request.messages), mode_from_configurable(get_config().get("configurable")),
             ",".join(t.name for t in tools))
    changes = dict(tools=tools, messages=[model_copy(m) for m in messages])
    if expert == PHYSICS and last is not None:
        actual = {t.name for t in tools}
        changes["system_message"] = with_hint(request.system_message,
            mentor_hint(last, registered, active, calculators & actual, data & actual))
    return request.override(**changes)


def blocked(request):
    access = scope()
    if access is None:
        return None
    expert, paths, registered = access
    call = request.tool_call
    name, args = call.get("name"), call.get("args") or {}
    active, calculators = craft_resources() if expert == PHYSICS and registered is not None else (set(), set())
    if name == "current_time" or name in calculators:
        return None
    if (name == "read_file" and isinstance(args, dict)
            and set(args).issubset({"file_path", "offset", "limit"})
            and (granted_path(expert, paths, args.get("file_path")) or skill_path(active, args.get("file_path")))):
        return None
    if expert == PHYSICS and registered is not None:
        if name in LOCAL_FILES and isinstance(args, dict):
            messages = (getattr(request, "state", None) or {}).get("messages", [])
            latest = next((m for m in reversed(messages) if isinstance(m, HumanMessage)
                           and not m.additional_kwargs.get("read_file_media_result")), None)
            context = lesson(latest) if latest is not None else None
            # A one-turn grant must not turn into a reusable export of the evidence.
            if name in {"write_file", "edit_file"} and (paths or (context and context[1])):
                return ToolMessage(content="本轮含临时授权的资料，请在回复中展示内容，勿写入持久文件。",
                                   status="error", tool_call_id=str(call.get("id") or ""))
            return classroom_file(call, get_config().get("configurable") or {})
        if name in WORKSPACE_TOOLS and name not in LOCAL_FILES:
            return None
    return ToolMessage(content="当前课堂模式未授权该工具或文件。", status="error",
                       tool_call_id=str(call.get("id") or ""))


def bind_data(request):
    name = request.tool_call.get("name", "")
    if not name.startswith(DATA):
        return request, None
    access = scope()
    messages = (getattr(request, "state", None) or {}).get("messages", [])
    tools, token = data_access(last_question(messages), access and access[2])
    if name not in tools or not token:
        return request, ToolMessage(content="当前对话没有此项数据授权。", status="error",
                                    tool_call_id=str(request.tool_call.get("id") or ""))
    # Never accept model-supplied identity, binding, arguments or device IDs.
    call = {**request.tool_call, "args": {"binding": token}}
    return request.override(tool_call=call), None


class ClassroomGuard(AgentMiddleware):
    def wrap_model_call(self, request, handler):
        return handler(model_request(request))

    async def awrap_model_call(self, request, handler):
        return await handler(model_request(request))

    def wrap_tool_call(self, request, handler):
        if request.tool_call.get("name", "").startswith(DATA):
            bound, denied = bind_data(request)
            return denied if denied is not None else handler(bound)
        denied = blocked(request)
        return denied if denied is not None else handler(request)

    async def awrap_tool_call(self, request, handler):
        if request.tool_call.get("name", "").startswith(DATA):
            bound, denied = bind_data(request)
            return denied if denied is not None else await handler(bound)
        denied = blocked(request)
        return denied if denied is not None else await handler(request)


def setup(ctx):
    ctx.middleware(ClassroomGuard(), priority=5)
