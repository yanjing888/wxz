import asyncio
from contextlib import asynccontextmanager, closing
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import sys
from tempfile import SpooledTemporaryFile
import time
from urllib.parse import quote, unquote_plus, urlencode
from uuid import UUID

import httpx
from fastapi import FastAPI, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from starlette.requests import ClientDisconnect
from websockets.asyncio.client import connect
from websockets.exceptions import InvalidStatus, WebSocketException

if __package__:
    from .data_bridge import Bridge, Turn, DATA_TOOLS
else:
    from data_bridge import Bridge, Turn, DATA_TOOLS


config_path = Path(os.environ.get("OCTOP_GATEWAY_CONFIG", "config.json"))
config = json.loads(config_path.read_text(encoding="utf-8-sig"))
upstream = config["upstream"].rstrip("/")
socket_base = upstream.replace("http", "ws", 1)
MODES = ("ask", "plan", "craft")
# The isolation contract follows major.minor. Only stable patch releases qualify.
GUARD_VERSION = re.compile(r"1\.3\.(?:0|[1-9][0-9]*)")
MAX_FILES = 500
DEFAULT_FILE_BYTES = 100 * 1024 * 1024
RESOURCE_KEYS = {"skills": "skills", "knowledge_base_ids": "knowledgeBases", "mcp_servers": "mcpServers"}
THREAD_MISMATCH = "专家会话不匹配，请重新选择对话"
LEGACY_MESSAGE = "历史对话只读，请新建对话"
MEMORY_MESSAGE = "专家记忆隔离未就绪，请联系管理员"
GUARD_MESSAGE = "专家工具隔离未就绪，请联系管理员"
IDENTIFIER = re.compile(r"[a-zA-Z0-9_.@-]{1,128}")
THREAD = re.compile(r"thr_[a-zA-Z0-9]{1,128}")
DATABASE_PATH = config_path.parent / config.get("database_path", "gateway.sqlite3")


class InvalidTurn(ValueError):
    """Only gateway-authored messages may be exposed to the remote client."""


def validate_apps():
    # A credential identifies exactly one application/school pair. Tenant identity
    # must never come from browser input, a query string or a user-supplied header.
    hashes = set()
    for app_id, entry in config["apps"].items():
        digest = entry["sha256"]
        if (not IDENTIFIER.fullmatch(app_id) or not IDENTIFIER.fullmatch(entry.get("school_id", ""))
                or not re.fullmatch(r"[0-9a-f]{64}", digest) or digest in hashes
                or digest == hashlib.sha256(b"").hexdigest()
                or not isinstance(entry["experts"], list)
                or not all(re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", name) for name in entry["experts"])):
            raise ValueError("Invalid gateway application, school, expert or duplicate credential")
        for policy in entry.get("expert_policies", {}).values():
            if not all(isinstance(policy.get(key, True), bool) for key in ("require_memory_off", "require_guard")):
                raise ValueError("Invalid isolation policy")
        hashes.add(digest)


def owner_key(app_id, expert, user, conversation):
    if not isinstance(user, str) or not IDENTIFIER.fullmatch(user):
        raise InvalidTurn("用户编号无效")
    if not isinstance(conversation, str):
        raise InvalidTurn("对话编号无效")
    school_id = config["apps"][app_id]["school_id"]
    namespace = json.dumps([app_id, school_id, expert, user, str(UUID(conversation))], separators=(",", ":"))
    return "expert-gateway:" + hashlib.sha256(namespace.encode()).hexdigest()


class ThreadBindings:
    """Local authority over the upstream thread. No questions or readings stored here."""

    def __init__(self):
        validate_apps()
        if not DATABASE_PATH.exists():
            DATABASE_PATH.touch(mode=0o600)
        self.db = sqlite3.connect(DATABASE_PATH, timeout=3)
        try:
            self.db.execute("PRAGMA foreign_keys=ON")
            self.db.execute("""CREATE TABLE IF NOT EXISTS threads(
                owner_key TEXT PRIMARY KEY NOT NULL, thread_id TEXT NOT NULL UNIQUE,
                legacy_read_only INTEGER NOT NULL CHECK (legacy_read_only IN (0,1)),
                created_at INTEGER NOT NULL)""")
            self.db.execute("""CREATE TABLE IF NOT EXISTS file_grants(
                thread_id TEXT NOT NULL REFERENCES threads(thread_id),
                workspace_path TEXT NOT NULL UNIQUE)""")
            self.db.execute("""CREATE TABLE IF NOT EXISTS data_grants(
                thread_id TEXT PRIMARY KEY NOT NULL REFERENCES threads(thread_id),
                nonce TEXT NOT NULL, token TEXT NOT NULL, expires REAL NOT NULL)""")
            self.db.execute("CREATE INDEX IF NOT EXISTS grants_by_thread ON file_grants(thread_id)")
            self.db.execute("CREATE TABLE IF NOT EXISTS spent_files(digest TEXT PRIMARY KEY NOT NULL)")
        except BaseException:
            self.db.close()
            raise
        # Serialize simultaneous first turns for one owner, with bounded lock
        # storage. No transaction or database lock is held across a network await.
        self.creation_locks = [asyncio.Lock() for _ in range(256)]
        self.streaming = set()

    def close(self):
        self.db.close()

    def clear_interrupted_grants(self):
        # Only the single serving process runs startup cleanup. Opening a database
        # for migration must not invalidate an active request.
        with self.db:
            self.db.executemany("INSERT OR IGNORE INTO spent_files VALUES (?)",
                                ((hashlib.sha256(path.encode()).hexdigest(),)
                                 for path, in self.db.execute("SELECT workspace_path FROM file_grants")))
            self.db.execute("DELETE FROM file_grants")
            self.db.execute("DELETE FROM data_grants")

    def get(self, owner, assertion=None):
        try:
            row = self.db.execute("SELECT thread_id,legacy_read_only FROM threads WHERE owner_key=?",
                                  (owner,)).fetchone()
        except sqlite3.Error as exc:
            raise HTTPException(503, "会话归属校验暂不可用") from exc
        if not row or not THREAD.fullmatch(row[0]) or (assertion is not None and row[0] != assertion):
            raise HTTPException(404, THREAD_MISMATCH)
        return {"thread_id": row[0], "legacy_read_only": bool(row[1])}

    async def ensure(self, owner, expert, policy, assertion):
        async with self.creation_locks[int(owner[-2:], 16)]:
            try:
                existing = self.get(owner, assertion)
            except HTTPException as exc:
                if assertion is not None or exc.status_code != 404:
                    raise
            else:
                if not existing["legacy_read_only"]:
                    await verify_isolation(expert, policy)
                return existing
            await verify_isolation(expert, policy)
            data = await app.state.octop.request("/agents/" + quote(expert, safe="") + "/threads", create=True)
            thread = data["thread_id"]
            if not isinstance(thread, str) or not THREAD.fullmatch(thread):
                raise ValueError("Invalid upstream thread")
            with self.db:
                self.db.execute("INSERT INTO threads VALUES (?, ?, 0, ?) ON CONFLICT(owner_key) DO NOTHING",
                                (owner, thread, int(time.time())))
            return self.get(owner)

    def grant_attachments(self, turn):
        # Only the gateway constructs these blocks, from verified single-use tickets.
        # Grant at dispatch, never at upload, so unsubmitted drafts stay inaccessible.
        paths = [block["workspace_path"] for message in turn.get("messages", [])
                 for block in message["content"] if block["type"] in ("file", "image")]
        if not paths:
            return []
        with self.db:
            # Reject reused upstream paths even after the short-lived grant is gone.
            self.db.executemany("INSERT INTO spent_files VALUES (?)",
                                [(hashlib.sha256(path.encode()).hexdigest(),) for path in paths])
            self.db.executemany("INSERT INTO file_grants(thread_id, workspace_path) VALUES (?, ?)",
                                [(turn["thread_id"], path) for path in paths])
        return paths

    def revoke_attachments(self, thread, paths):
        if not paths:
            return
        with self.db:
            self.db.executemany("DELETE FROM file_grants WHERE thread_id=? AND workspace_path=?",
                                [(thread, path) for path in paths])

    def import_legacy(self, records):
        """Offline only. Never expose an API that binds a client-supplied thread ID."""
        if not isinstance(records, list):
            raise ValueError("Expected an array of trusted legacy mappings")
        inserted = 0
        with self.db:
            for record in records:
                app_id, expert, thread = record["app_id"], record["expert"], record["thread_id"]
                entry = config["apps"][app_id]
                if (record["school_id"] != entry["school_id"] or expert not in entry["experts"]
                        or not isinstance(thread, str) or not THREAD.fullmatch(thread)):
                    raise ValueError("Unauthorized legacy mapping")
                owner = owner_key(app_id, expert, record["user_id"], record["conversation_id"])
                cursor = self.db.execute("INSERT OR IGNORE INTO threads VALUES (?, ?, 1, ?)",
                                         (owner, thread, int(time.time())))
                if not cursor.rowcount:
                    if not self.get(owner, thread)["legacy_read_only"]:
                        raise ValueError("A live binding cannot be overwritten")
                else:
                    inserted += 1
        return inserted


class AttachmentTickets:
    """Per-process, single-use references. No file contents or service tokens are retained."""

    def __init__(self):
        self.pending = {}

    def issue(self, owner, block):
        ticket = secrets.token_urlsafe(32)
        self.pending[ticket] = (owner, block, time.monotonic() + 1800)
        asyncio.get_running_loop().call_later(1800, self.pending.pop, ticket, None)
        return ticket

    def take(self, owner, tickets):
        # No await between checking and consuming the entire set.
        blocks = []
        for ticket in tickets:
            entry = self.pending.get(ticket)
            if not entry or owner != entry[0] or entry[2] <= time.monotonic():
                raise InvalidTurn("附件凭证无效或已过期，请重新上传")
            blocks.append(entry[1])
        for ticket in tickets:
            del self.pending[ticket]
        return blocks


class OctopAuth:
    def __init__(self, client):
        self.client = client
        self.token = None
        self.refresh_at = 0
        self.lock = asyncio.Lock()
        self.upload_limit = None

    async def get(self, rejected=None):
        async with self.lock:
            if self.token and self.token != rejected and time.monotonic() < self.refresh_at:
                return self.token
            response = await self.client.post(upstream + "/api/auth/login", json=config["octop"])
            response.raise_for_status()
            data = response.json()
            token = data["access_token"]
            if not isinstance(token, str) or not token:
                raise ValueError("Octop login did not return a token")
            self.token = token
            self.refresh_at = time.monotonic() + max(0, int(data["expires_in"]) - 60)
            return token

    async def request(self, path, file=None, *, create=False):
        token = await self.get()
        for attempt in range(2):
            args = {}
            if create:
                args["json"] = {}
            if file:
                file[1].seek(0)
                args["files"] = {"file": file}
                args["timeout"] = 90
            response = await self.client.request(
                "POST" if file or create else "GET", upstream + "/api" + path,
                headers={"Authorization": "Bearer " + token}, **args)
            if not attempt and response.status_code in (401, 403):
                token = await self.get(rejected=token)
                continue
            response.raise_for_status()
            return response.json()

    async def file_bytes(self, policy):
        if not self.upload_limit or time.monotonic() >= self.upload_limit[0]:
            try:
                settings = await self.request("/settings/upload")
                limit = int(settings["max_upload_bytes"])
            except (httpx.HTTPError, KeyError, TypeError, ValueError):
                limit = DEFAULT_FILE_BYTES
            self.upload_limit = (time.monotonic() + 60, limit if limit > 0 else DEFAULT_FILE_BYTES)
        limit = self.upload_limit[1]
        return min(limit, policy.get("max_file_bytes", limit))

    async def socket(self, expert):
        token = await self.get()
        for attempt in range(2):
            url = f"{socket_base}/api/agents/{quote(expert, safe='')}/chat/ws?{urlencode({'token': token})}"
            try:
                return await connect(url, open_timeout=8, close_timeout=2, max_size=2**24)
            except InvalidStatus as error:
                if attempt or error.response.status_code not in (401, 403):
                    raise
                token = await self.get(rejected=token)


@asynccontextmanager
async def lifespan(app):
    with closing(ThreadBindings()) as bindings:
        bindings.clear_interrupted_grants()
        async with httpx.AsyncClient(timeout=15, trust_env=False) as client:
            app.state.bindings = bindings
            app.state.octop = OctopAuth(client)
            app.state.attachments = AttachmentTickets()
            app.state.bridge = Bridge(bindings.db, DATABASE_PATH.parent)
            policy = config["apps"].get("wuxiaozhi", {}).get("expert_policies", {}).get("AI-physics-lab", {})
            async with app.state.bridge.serve("wxz-data" in policy.get("mcp_servers", [])):
                yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
async def health():
    return {"status": "ok"}


def get_app(headers):
    name = headers.get("x-octop-app", "")
    entry = config["apps"].get(name)
    authorization = headers.get("authorization", "")
    if (not entry or not authorization.startswith("Bearer ") or len(authorization) == 7
            or any(h in headers for h in ("x-school-id", "x-tenant-id", "x-octop-school", "x-octop-school-id"))):
        return None
    digest = hashlib.sha256(authorization[7:].encode()).hexdigest()
    if not hmac.compare_digest(digest, entry["sha256"]):
        return None
    return name, entry


def authorized(headers, expert):
    identity = get_app(headers)
    if not identity or expert not in identity[1]["experts"]:
        raise HTTPException(403, "未获专家访问授权")
    name, entry = identity
    return name, entry.get("expert_policies", {}).get(expert, {})


def guard_ready(plugins):
    """Reject ambiguous registrations during a plugin reload."""
    if not isinstance(plugins, list) or not all(isinstance(p, dict) for p in plugins):
        return False
    guards = [p for p in plugins if p.get("id") == "wxz-classroom-guard"]
    if len(guards) != 1:
        return False
    guard = guards[0]
    version = guard.get("version")
    return (isinstance(version, str) and GUARD_VERSION.fullmatch(version) is not None
            and guard.get("kind") == "hook"
            and guard.get("enabled") is True and guard.get("loaded") is True)


async def verify_isolation(expert, policy):
    # Do not cache: Octop can reload settings while a conversation is in progress.
    name = quote(expert, safe="")
    if policy.get("require_memory_off", True):
        try:
            state = await app.state.octop.request("/agents/" + name + "/memory/extract-config")
            if not isinstance(state, dict) or state.get("memory_enabled") is not False:
                raise HTTPException(503, MEMORY_MESSAGE)
        except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError) as exc:
            raise HTTPException(503, MEMORY_MESSAGE) from exc
    if policy.get("require_guard", True):
        try:
            plugins = (await app.state.octop.request("/plugins/agents/" + name))["plugins"]
            if not guard_ready(plugins):
                raise HTTPException(503, GUARD_MESSAGE)
        except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError) as exc:
            raise HTTPException(503, GUARD_MESSAGE) from exc


def request_owner(request, app_id, expert):
    try:
        return owner_key(app_id, expert, request.headers["x-user-id"], request.headers["x-conversation-id"])
    except (KeyError, ValueError, AttributeError, TypeError) as exc:
        raise HTTPException(400, "用户或对话编号无效") from exc


@app.post("/v1/experts/{expert}/threads")
async def threads(request: Request, expert: str):
    app_id, policy = authorized(request.headers, expert)
    owner = request_owner(request, app_id, expert)
    if request.query_params:
        raise HTTPException(400, "创建会话不接受自定义参数")
    try:
        if await request.body() and await request.json() != {}:
            raise HTTPException(400, "创建会话不接受自定义参数")
    except ValueError as exc:
        raise HTTPException(400, "请求参数无效") from exc
    try:
        return await app.state.bindings.ensure(owner, expert, policy, request.headers.get("x-thread-id"))
    except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError, sqlite3.Error) as exc:
        raise HTTPException(502, "无法创建专家会话") from exc


def bound_thread(request, expert):
    app_id, _ = authorized(request.headers, expert)
    owner = request_owner(request, app_id, expert)
    assertion = request.headers.get("x-thread-id")
    if not assertion:
        raise HTTPException(400, "请指定已绑定的专家会话")
    return app.state.bindings.get(owner, assertion)


def display_file(item):
    if not isinstance(item, dict):
        return {}
    name = item.get("filename") or item.get("name")
    if not isinstance(name, str) or name.startswith("inbound/") or name == item.get("workspace_path"):
        return {}
    try:
        return {"filename": validate_name(name)}
    except ValueError:
        return {}


def public_message(raw, *, include_reasoning):
    """Project only student-visible blocks; never expose recall metadata, tool output or workspace paths."""
    if not isinstance(raw, dict) or raw.get("role") not in ("user", "assistant"):
        return {}  # Keep the original page length for the next offset.
    role, content = raw["role"], raw.get("content")
    result = {"role": role, "content": content if isinstance(content, str) else []}
    if isinstance(content, list):
        for item in content:
            if not isinstance(item, dict):
                continue
            kind = item.get("type")
            if kind == "text" and isinstance(item.get("text"), str):
                result["content"].append({"type": kind, "text": item["text"]})
            elif include_reasoning and role == "assistant" and kind in ("thinking", "reasoning"):
                text = item.get("thinking") or item.get("text")
                if isinstance(text, str):
                    result["content"].append({"type": kind, "thinking": text})
            elif role == "user" and kind in ("image", "image_url", "file"):
                if file := display_file(item):
                    result["content"].append({"type": kind, **file})
    if role == "user" and isinstance(raw.get("inbound_attachments"), list):
        result["inbound_attachments"] = [f for item in raw["inbound_attachments"] if (f := display_file(item))]
    return result


def thread_path(expert, mapping):
    return "/agents/" + quote(expert, safe="") + "/threads/" + mapping["thread_id"]


@app.get("/v1/experts/{expert}/history")
async def history(request: Request, expert: str, limit: int = 200, offset: int = 0):
    mapping = bound_thread(request, expert)
    if (not 1 <= limit <= 200 or not 0 <= offset < 100000
            or set(request.query_params) - {"limit", "offset"}):
        raise HTTPException(400, "历史分页参数无效")
    try:
        page = await app.state.octop.request(thread_path(expert, mapping) + f"/history?limit={limit}&offset={offset}")
        messages = page.get("messages", [] if page.get("history_loading") else None)
        if (not isinstance(messages, list) or page.get("thread_id", mapping["thread_id"]) != mapping["thread_id"]):
            raise ValueError("Unexpected history")
        legacy = mapping["legacy_read_only"]
        return {"history_loading": bool(page.get("history_loading")), "has_more": bool(page.get("has_more")),
                "legacy_read_only": legacy,
                "messages": [public_message(m, include_reasoning=not legacy) for m in messages]}
    except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError) as exc:
        raise HTTPException(502, "无法读取专家历史") from exc


@app.get("/v1/experts/{expert}/context-usage")
async def context_usage(request: Request, expert: str):
    mapping = bound_thread(request, expert)
    if request.query_params:
        raise HTTPException(400, "请求参数无效")
    try:
        data = await app.state.octop.request(thread_path(expert, mapping) + "/context-usage")
        if data.get("thread_id", mapping["thread_id"]) != mapping["thread_id"]:
            raise ValueError("Unexpected thread")
        result = {k: data[k] for k in ("used_tokens", "max_tokens") if type(data.get(k)) is int}
        segments = {"system_prompt", "tool_definitions", "rules", "skills", "mcp", "subagent_definitions",
                    "conversation"}
        result["segments"] = [{"key": s["key"], "tokens": s["tokens"]} for s in (data.get("segments") or [])
                              if isinstance(s, dict) and s.get("key") in segments and type(s.get("tokens")) is int]
        result["legacy_read_only"] = mapping["legacy_read_only"]
        return result
    except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError) as exc:
        raise HTTPException(502, "无法读取专家用量") from exc


def allowed(values, policy, key):
    restriction = policy.get(key)
    if restriction is not None and not isinstance(restriction, list):
        raise ValueError("invalid policy")
    return [v for v in values if restriction is None or v in restriction]


async def resources(expert, policy):
    octop = app.state.octop
    path = "/agents/" + quote(expert, safe="")
    detail, rows = await asyncio.gather(octop.request(path), octop.request(path + "/skills"))
    modes = allowed(MODES, policy, "modes")
    if not modes:
        raise ValueError("no authorized modes")
    default = policy.get("default_mode") or (detail.get("config") or {}).get("conversation_mode")
    result = {"name": detail.get("name") or expert, "modes": modes,
              "defaultMode": default if default in modes else modes[0],
              "maxFiles": min(MAX_FILES, policy.get("max_files", MAX_FILES))}
    skills = {(s.get("slug") or s["name"]): s["name"] for s in rows if s.get("enabled")}
    for key, field in RESOURCE_KEYS.items():
        ids = skills if key == "skills" else (detail.get(key) or [])
        if not all(isinstance(v, str) and v for v in ids) or isinstance(ids, str):
            raise ValueError("invalid resource identifiers")
        result[field] = [{"id": v, "name": skills[v] if key == "skills" else v}
                         for v in allowed(ids, policy, key)]
    return result


@app.get("/v1/experts/{expert}/capabilities")
async def capabilities(request: Request, expert: str):
    _, policy = authorized(request.headers, expert)
    if request.query_params:
        raise HTTPException(400, "请求参数无效")
    await verify_isolation(expert, policy)
    try:
        result = await resources(expert, policy)
        result["maxFileBytes"] = await app.state.octop.file_bytes(policy)
        for kb in result["knowledgeBases"]:
            try:
                info = await app.state.octop.request("/knowledge-bases/" + quote(kb["id"], safe=""))
                kb["name"] = info.get("name") or kb["id"]
            except (httpx.HTTPError, ValueError):
                pass  # Some Octop roles can reference a bound corpus but cannot read its metadata.
        return result
    except (httpx.HTTPError, KeyError, AttributeError, TypeError, ValueError) as exc:
        raise HTTPException(502, "无法获取专家能力") from exc


def file_name(encoded):
    return validate_name(unquote_plus(encoded, errors="strict"))


def validate_name(name):
    if (not name.strip() or len(name) > 4096 or re.search(r"[\x00-\x1f\x7f\\:]", name)
            or any(part in ("", ".", "..") for part in name.split("/"))):
        raise ValueError("invalid relative path")
    return name


def media_type(value):
    mime = value.split(";", 1)[0].strip().lower()
    if not re.fullmatch(r"[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+", mime):
        raise ValueError("invalid media type")
    return mime


@app.post("/v1/experts/{expert}/upload")
async def upload(request: Request, expert: str):
    headers = request.headers
    app_id, policy = authorized(headers, expert)
    owner = request_owner(request, app_id, expert)
    if request.query_params:
        raise HTTPException(400, "请求参数无效")
    try:
        name = file_name(headers["x-filename"])
        mime = media_type(headers.get("content-type", "application/octet-stream"))
        length = int(headers.get("content-length", "0"))
    except (KeyError, ValueError, AttributeError, TypeError) as exc:
        raise HTTPException(400, "附件信息无效") from exc
    octop = app.state.octop
    if policy.get("max_files", MAX_FILES) <= 0:
        raise HTTPException(403, "此专家未开放附件")
    if app.state.bindings.get(owner, headers.get("x-thread-id"))["legacy_read_only"]:
        raise HTTPException(409, LEGACY_MESSAGE)
    await verify_isolation(expert, policy)
    limit = await octop.file_bytes(policy)
    if length > limit:
        raise HTTPException(413, "文件超过上传大小限制")
    size = 0
    try:
        with SpooledTemporaryFile(max_size=1024 * 1024) as stream:
            body = UploadFile(file=stream)
            async for chunk in request.stream():
                size += len(chunk)
                if size > limit:
                    raise HTTPException(413, "文件超过上传大小限制")
                await body.write(chunk)
            # Octop stores all incoming files under inbound/. Use unique basenames
            # for simultaneous uploads, preserving folder names only as display metadata.
            basename = secrets.token_hex(10) + "_" + name.rsplit("/", 1)[-1]
            info = await octop.request("/agents/" + quote(expert, safe="") + "/upload",
                                       file=(basename, stream, mime))
        path = info["workspace_path"]
        if not re.fullmatch(r"inbound/[^/\\:\x00-\x1f\x7f]+", path) or path in ("inbound/.", "inbound/.."):
            raise ValueError("unsafe upload path")
        mime = media_type(info["media_type"])
        block = {"type": "image" if mime.startswith("image/") else "file",
                 "workspace_path": path, "filename": name, "media_type": mime}
        ticket = app.state.attachments.issue(owner, block)
        return {"id": ticket, "name": name, "size": size, "mediaType": mime}
    except ClientDisconnect:
        return
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        if status in (400, 413, 415, 422):
            raise HTTPException(status, "Octop 未接受此文件，请检查大小和格式") from exc
        raise HTTPException(502, "Octop 上传服务不可用") from exc
    except (httpx.HTTPError, KeyError, ValueError, AttributeError, TypeError, OSError) as exc:
        raise HTTPException(502, "Octop 上传失败") from exc


def checked_ids(items, maximum):
    if (not isinstance(items, list) or len(items) > maximum
            or not all(isinstance(x, str) and x for x in items) or len(set(items)) != len(items)):
        raise InvalidTurn("选择列表无效")
    return items


def data_turn(app_id, expert, payload, thread, client, caps, policy):
    tools = checked_ids(payload.get("data_tools", []), len(DATA_TOOLS))
    if not tools:
        return None
    if (app_id != "wuxiaozhi" or expert != "AI-physics-lab" or not payload.get("lab_context")
            or not set(tools).issubset(DATA_TOOLS)
            or payload.get("conversation_mode", caps["defaultMode"]) != "craft"
            or not policy.get("require_guard", True) or not policy.get("require_memory_off", True)
            or "wxz-data" not in policy.get("mcp_servers", [])
            or "wxz-data" not in payload.get("mcp_servers", ["wxz-data"])
            or not any(item["id"] == "wxz-data" for item in caps["mcpServers"])):
        return None
    return Turn(thread, client, tools)


def make_turn(payload, owner, thread, caps, policy, data=None):
    mode = payload.get("conversation_mode", caps["defaultMode"])
    reason = payload.get("reasoning_mode", "enabled")
    text = payload.get("text", "").strip()
    context = payload.get("lab_context", "")
    tickets = checked_ids(payload.get("attachment_ids", []), caps["maxFiles"])
    if (payload.get("type") != "user_turn" or not (text or tickets) or len(text) > 16000
            or not isinstance(context, str) or len(context) > 6000
            or mode not in caps["modes"] or reason not in ("auto", "enabled", "disabled")):
        raise InvalidTurn("对话内容或模式无效")
    # Octop also accepts administrative slash commands on this socket. A lab
    # context is always serialized first; unprefixed questions must stay text.
    if not context and text.startswith("/"):
        raise InvalidTurn("专家问答不支持斜杠指令，请用自然语言提问")
    if not context and text.startswith("[WXZ_LAB_CONTEXT]"):
        raise InvalidTurn("对话内容或模式无效")
    turn = {"type": "user_turn", "session_key": owner, "thread_id": thread, "conversation_mode": mode,
            "reasoning_mode": reason, "delivery": "follow_up"}
    for key, field in RESOURCE_KEYS.items():
        available = [item["id"] for item in caps[field]]
        if key in payload:
            chosen = checked_ids(payload[key], len(available))
            if not set(chosen).issubset(available):
                raise InvalidTurn("所选专家资源不可用，请刷新后重试")
            turn[key] = chosen
        elif key != "skills" or key in policy:
            # Never inherit unrelated defaults from the shared service account.
            turn[key] = available
    if data:
        # A correlation id only. The separate credential never travels in chat messages.
        context += "\n[WXZ_TOOLS]" + data.nonce + " " + ",".join(sorted(data.tools))
    if context:
        text = "[WXZ_LAB_CONTEXT]" + json.dumps(context, ensure_ascii=False) + "\n" + text
    if tickets:
        content = [{"type": "text", "text": text}] if text else []
        content.extend(app.state.attachments.take(owner, tickets))
        turn["messages"] = [{"role": "user", "content": content}]
    else:
        turn["text"] = text
    return turn


def public_event(event):
    kind = event.get("type")
    fields = {
        "turn.started": (), "turn.ended": ("hitl_paused", "failed"), "hitl_required": (),
        "token": ("content", "text"), "delta": ("content", "text"), "reasoning": ("content",),
        "steer.ack": ("status", "reason"), "error": (),
        "tool_call_chunk": ("id", "index", "display_name", "name"), "tool_result": (),
    }
    if kind not in fields:
        return None
    out = {key: event[key] for key in ("type", "thread_id", *fields[kind])
           if type(event.get(key)) in (str, bool, int)}
    if kind == "error":
        out["message"] = "Octop 专家处理失败"
    if kind == "tool_result":
        # Keep tool status only. Tool output can contain private paths, readings and files.
        out["messages"] = []
        for message in event.get("messages") or []:
            if not isinstance(message, dict):
                continue
            result = {k: message[k] for k in ("tool_call_id", "toolCallId", "status")
                      if isinstance(message.get(k), str)}
            if "is not available in " in str(message.get("content", "")):
                result["status"] = "error"
            out["messages"].append(result)
    return out


async def relay(client, server, thread, data=None):
    state = {"active": False}

    async def send_to_client():
        async for raw in server:
            event = json.loads(raw)
            kind = event.get("type")
            if ("thread_id" in event and event["thread_id"] != thread) or (
                    kind == "turn.started" and event.get("thread_id") != thread):
                raise InvalidTurn(THREAD_MISMATCH)
            if kind == "turn.started":
                state["active"] = True
            if not state["active"] and kind not in ("error", "hitl_required", "steer.ack"):
                continue
            if kind in ("turn.ended", "error", "hitl_required"):
                state["active"] = False
            if visible := public_event(event):
                await client.send_json(visible)
            if kind in ("turn.ended", "error", "hitl_required") or (
                kind == "steer.ack" and event.get("status") == "rejected"
            ):
                return
        raise InvalidTurn("Octop 对话连接已中断")

    async def wait_for_cancel():
        while True:
            event = await client.receive_json()
            if data and state["active"] and event.get("type") == "mentor.result":
                data.receive(event)
            if event.get("type") == "cancel":
                return

    outgoing = asyncio.create_task(send_to_client())
    incoming = asyncio.create_task(wait_for_cancel())
    try:
        done, _ = await asyncio.wait({outgoing, incoming}, timeout=295,
                                     return_when=asyncio.FIRST_COMPLETED)
        if outgoing in done:
            outgoing.result()
        if state["active"]:
            await server.send(json.dumps({"type": "cancel", "thread_id": thread}))
        if not done:
            await client.send_json({"type": "error", "message": "等待 Octop 回复超时"})
    finally:
        for task in (outgoing, incoming):
            if not task.done():
                task.cancel()
        await asyncio.gather(outgoing, incoming, return_exceptions=True)


@app.websocket("/v1/experts/{expert}/stream")
async def expert_stream(client: WebSocket, expert: str):
    try:
        app_id, policy = authorized(client.headers, expert)
    except HTTPException:
        await client.close(code=1008)
        return
    await client.accept()
    server = None
    claimed = None
    bindings = app.state.bindings
    try:
        payload = await asyncio.wait_for(client.receive_json(), timeout=8)
        if (not isinstance(payload, dict) or client.query_params
                or {"school_id", "schoolId", "tenant_id", "tenantId", "app_id", "appId", "threadId"} & payload.keys()
                or ("thread_id" in payload and not isinstance(payload["thread_id"], str))):
            raise InvalidTurn("请求参数无效")
        owner = owner_key(app_id, expert, payload["user_id"], payload["conversation_id"])
        mapping = bindings.get(owner, payload.get("thread_id"))
        if mapping["legacy_read_only"]:
            raise InvalidTurn(LEGACY_MESSAGE)
        if owner in bindings.streaming:
            raise InvalidTurn("上一轮还在运行，请等它结束后再发送")
        bindings.streaming.add(owner)
        claimed = owner
        await verify_isolation(expert, policy)
        caps = await resources(expert, policy)
        data = data_turn(app_id, expert, payload, mapping["thread_id"], client, caps, policy)
        turn = make_turn(payload, owner, mapping["thread_id"], caps, policy, data)
        server = await app.state.octop.socket(expert)
        paths = bindings.grant_attachments(turn)
        try:
            async with app.state.bridge.grant(data):
                await server.send(json.dumps(turn))
                await relay(client, server, turn["thread_id"], data)
        finally:
            bindings.revoke_attachments(turn["thread_id"], paths)
    except WebSocketDisconnect:
        return
    except (ValueError, KeyError, TypeError, AttributeError, httpx.HTTPError, HTTPException,
            sqlite3.Error, WebSocketException, OSError, TimeoutError) as exc:
        message = "Octop 接入服务暂时无法完成请求"
        if isinstance(exc, HTTPException):
            message = exc.detail
        elif isinstance(exc, InvalidTurn):
            message = str(exc)
        try:
            await client.send_json({"type": "error", "message": message})
        except (RuntimeError, WebSocketDisconnect, OSError):
            pass
    finally:
        if claimed:
            bindings.streaming.discard(claimed)
        if server is not None:
            await server.close()
        try:
            await client.close()
        except (RuntimeError, WebSocketDisconnect, OSError):
            pass


if __name__ == "__main__":
    if sys.argv[1:] != ["import-legacy"]:
        raise SystemExit("Usage: app.py import-legacy < trusted-mappings.json")
    try:
        with closing(ThreadBindings()) as bindings:
            count = bindings.import_legacy(json.loads(sys.stdin.buffer.read().decode("utf-8-sig")))
    except (KeyError, ValueError, TypeError, AttributeError, sqlite3.Error, HTTPException):
        raise SystemExit("Import rejected: invalid or conflicting legacy mappings (no changes)") from None
    print(json.dumps({"imported": count}))
