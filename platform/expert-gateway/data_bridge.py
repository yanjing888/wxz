"""Private reverse RPC. MCP never receives a student ID, URL or database credential."""
import asyncio
from contextlib import asynccontextmanager
import json
from pathlib import Path
import secrets
import time

DATA_TOOLS = {"wxz_current_step", "wxz_readings", "wxz_instrument", "wxz_capture", "wxz_simulation"}
DENIED = {"error": True, "text": "当前对话未授权该查询或授权已经失效。"}
TIMEOUT = {"error": True, "text": "本次数据查询未成功。请直接核对实验台，勿用旧数据代替。"}


class Turn:
    def __init__(self, thread, client, tools):
        self.thread, self.client, self.tools = thread, client, frozenset(tools)
        self.nonce = secrets.token_hex(16)
        self.secret = secrets.token_hex(32)
        self.deadline = time.monotonic() + 290
        self.pending = {}
        self.results = {}

    async def fetch(self, name):
        if name not in self.tools or time.monotonic() >= self.deadline:
            return DENIED
        if name not in self.results:
            self.results[name] = asyncio.create_task(self._once(name))
        return await asyncio.shield(self.results[name])

    async def _once(self, name):
        request = secrets.token_hex(16)
        future = asyncio.get_running_loop().create_future()
        self.pending[request] = (name, future)
        try:
            async with asyncio.timeout(25 if name == "wxz_capture" else 10):
                await self.client.send_json({"type": "mentor.request", "thread_id": self.thread,
                                             "tool": name, "request_id": request})
                return await future
        except (OSError, RuntimeError, TimeoutError):
            return TIMEOUT
        finally:
            self.pending.pop(request, None)

    def receive(self, event):
        match = self.pending.get(event.get("request_id"))
        if not match:
            return
        name, future = match
        if future.done():
            return
        result = event.get("result")
        if (not isinstance(result, dict) or not isinstance(result.get("text"), str)
                or not 0 < len(result["text"]) <= 6000):
            future.set_result(TIMEOUT)
            return
        out = {"text": result["text"], "error": result.get("error") is True}
        if "image_base64" in result:
            image = result["image_base64"]
            if name != "wxz_capture" or not isinstance(image, str) or len(image) > 12 * 1024 * 1024:
                future.set_result(TIMEOUT)
                return
            out["image_base64"] = image
        future.set_result(out)

    def close(self):
        self.deadline = 0
        for task in self.results.values():
            task.cancel()
        self.results.clear()


class Bridge:
    def __init__(self, db, directory):
        self.db = db
        self.path = Path(directory) / "mentor.sock"
        self.active = {}

    @asynccontextmanager
    async def serve(self, enabled):
        if not enabled:
            yield
            return
        if self.path.is_socket():
            self.path.unlink()
        server = await asyncio.start_unix_server(self.handle, path=str(self.path), limit=2048)
        try:
            self.path.chmod(0o600)
            async with server:
                yield
        finally:
            if self.path.is_socket():
                self.path.unlink()

    @asynccontextmanager
    async def grant(self, turn):
        if turn is None:
            yield
            return
        with self.db:
            self.db.execute("INSERT INTO data_grants VALUES(?,?,?,?)",
                            (turn.thread, turn.nonce, turn.secret, time.time() + 290))
        self.active[turn.secret] = turn
        try:
            yield
        finally:
            self.active.pop(turn.secret, None)
            turn.close()
            with self.db:
                self.db.execute("DELETE FROM data_grants WHERE thread_id=? AND nonce=?", (turn.thread, turn.nonce))

    async def handle(self, reader, writer):
        try:
            try:
                msg = json.loads(await asyncio.wait_for(reader.readline(), timeout=2))
                turn = self.active.get(msg.get("token"))
                result = await turn.fetch(msg["tool"]) if turn else DENIED
            except (ValueError, TypeError, KeyError, TimeoutError, AttributeError):
                result = DENIED
            writer.write(json.dumps(result, ensure_ascii=False).encode() + b"\n")
            await asyncio.wait_for(writer.drain(), timeout=5)
        except (OSError, TimeoutError):
            pass
        finally:
            writer.close()
