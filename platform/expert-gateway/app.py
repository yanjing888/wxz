import asyncio
from contextlib import asynccontextmanager
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
from tempfile import SpooledTemporaryFile
import time
from urllib.parse import quote, unquote_plus, urlencode
from uuid import UUID

import httpx
from fastapi import FastAPI, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from starlette.requests import ClientDisconnect
from websockets.asyncio.client import connect
from websockets.exceptions import InvalidStatus, WebSocketException

config_path = Path(os.environ.get("OCTOP_GATEWAY_CONFIG", "config.json"))
config = json.loads(config_path.read_text(encoding="utf-8-sig"))
upstream = config["upstream"].rstrip("/")
socket_base = upstream.replace("http", "ws", 1)
MODES = ("ask", "plan", "craft")
MAX_FILES = 500
DEFAULT_FILE_BYTES = 100 * 1024 * 1024
RESOURCE_KEYS = {"skills": "skills", "knowledge_base_ids": "knowledgeBases", "mcp_servers": "mcpServers"}


class InvalidTurn(ValueError):
    """Only gateway-authored messages may be exposed to the remote client."""


def owner_key(app_id, expert, user, conversation):
    if not isinstance(user, str) or not re.fullmatch(r"[a-zA-Z0-9_.@-]{1,128}", user):
        raise InvalidTurn("用户编号无效")
    namespace = json.dumps([app_id, expert, user, str(UUID(conversation))], separators=(",", ":"))
    return "expert-gateway:" + hashlib.sha256(namespace.encode()).hexdigest()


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

    async def request(self, path, file=None):
        token = await self.get()
        for attempt in range(2):
            args = {}
            if file:
                file[1].seek(0)
                args["files"] = {"file": file}
                args["timeout"] = 90
            response = await self.client.request(
                "POST" if file else "GET", upstream + "/api" + path,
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
                return await connect(url, open_timeout=8, close_timeout=2, max_size=2**22)
            except InvalidStatus as error:
                if attempt or error.response.status_code not in (401, 403):
                    raise
                token = await self.get(rejected=token)


@asynccontextmanager
async def lifespan(app):
    async with httpx.AsyncClient(timeout=15, trust_env=False) as client:
        app.state.octop = OctopAuth(client)
        app.state.attachments = AttachmentTickets()
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
async def health():
    return {"status": "ok"}


def get_app(headers):
    name = headers.get("x-octop-app", "")
    entry = config["apps"].get(name)
    authorization = headers.get("authorization", "")
    if not entry or not authorization.startswith("Bearer "):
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
    name = unquote_plus(encoded, errors="strict")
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
    try:
        owner = owner_key(app_id, expert, headers["x-user-id"], headers["x-conversation-id"])
        name = file_name(headers["x-filename"])
        mime = media_type(headers.get("content-type", "application/octet-stream"))
        length = int(headers.get("content-length", "0"))
    except (KeyError, ValueError, AttributeError, TypeError) as exc:
        raise HTTPException(400, "附件信息无效") from exc
    octop = app.state.octop
    if policy.get("max_files", MAX_FILES) <= 0:
        raise HTTPException(403, "此专家未开放附件")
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
        if not re.fullmatch(r"inbound/[^/\\\x00-\x1f]+", path) or path in ("inbound/.", "inbound/.."):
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


def make_turn(payload, app_id, expert, caps, policy):
    owner = owner_key(app_id, expert, payload["user_id"], payload["conversation_id"])
    mode = payload.get("conversation_mode", caps["defaultMode"])
    reason = payload.get("reasoning_mode", "enabled")
    text = payload.get("text", "").strip()
    context = payload.get("lab_context", "")
    tickets = checked_ids(payload.get("attachment_ids", []), caps["maxFiles"])
    if (payload.get("type") != "user_turn" or not (text or tickets) or len(text) > 16000
            or not isinstance(context, str) or len(context) > 6000
            or mode not in caps["modes"] or reason not in ("auto", "enabled", "disabled")):
        raise InvalidTurn("对话内容或模式无效")
    turn = {"type": "user_turn", "session_key": owner, "conversation_mode": mode,
            "reasoning_mode": reason, "delivery": "follow_up"}
    if payload.get("thread_id"):
        if not re.fullmatch(r"thr_[a-zA-Z0-9]+", payload["thread_id"]):
            raise InvalidTurn("会话编号无效")
        turn["thread_id"] = payload["thread_id"]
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
    if context:
        text = "[WXZ_LAB_CONTEXT]" + json.dumps(context, ensure_ascii=False) + "\n" + text
    if tickets:
        content = [{"type": "text", "text": text}] if text else []
        content.extend(app.state.attachments.take(owner, tickets))
        turn["messages"] = [{"role": "user", "content": content}]
    else:
        turn["text"] = text
    return turn


async def relay(client, server):
    state = {"thread": None, "active": False}

    async def send_to_client():
        async for raw in server:
            event = json.loads(raw)
            kind = event.get("type")
            if kind == "turn.started":
                state.update(active=True, thread=event.get("thread_id"))
            if kind in ("turn.ended", "error", "hitl_required"):
                state["active"] = False
            await client.send_text(raw)
            if kind in ("turn.ended", "error", "hitl_required") or (
                kind == "steer.ack" and event.get("status") == "rejected"
            ):
                return

    async def wait_for_cancel():
        while True:
            event = await client.receive_json()
            if event.get("type") == "cancel":
                return

    outgoing = asyncio.create_task(send_to_client())
    incoming = asyncio.create_task(wait_for_cancel())
    try:
        done, _ = await asyncio.wait({outgoing, incoming}, timeout=295,
                                     return_when=asyncio.FIRST_COMPLETED)
        if outgoing in done:
            outgoing.result()
        if state["active"] and state["thread"]:
            await server.send(json.dumps({"type": "cancel", "thread_id": state["thread"]}))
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
    try:
        payload = await asyncio.wait_for(client.receive_json(), timeout=8)
        caps = await resources(expert, policy)
        turn = make_turn(payload, app_id, expert, caps, policy)
    except InvalidTurn as exc:
        await client.send_json({"type": "error", "message": str(exc)})
        await client.close()
        return
    except httpx.HTTPError:
        await client.send_json({"type": "error", "message": "无法获取专家能力"})
        await client.close()
        return
    except (ValueError, TypeError, AttributeError, KeyError, TimeoutError):
        await client.send_json({"type": "error", "message": "请求参数无效"})
        await client.close()
        return
    except WebSocketDisconnect:
        return

    server = None
    try:
        server = await app.state.octop.socket(expert)
        await server.send(json.dumps(turn))
        await relay(client, server)
    except WebSocketDisconnect:
        return
    except (ValueError, KeyError, httpx.HTTPError, WebSocketException, OSError, TimeoutError):
        try:
            await client.send_json({"type": "error", "message": "Octop 接入服务暂时无法完成请求"})
        except (RuntimeError, WebSocketDisconnect, OSError):
            pass
    finally:
        if server is not None:
            await server.close()
        try:
            await client.close()
        except (RuntimeError, WebSocketDisconnect, OSError):
            pass
