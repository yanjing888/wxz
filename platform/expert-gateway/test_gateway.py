"""Offline contract tests. No deployment files or server credentials are used."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import quote_plus
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect


EXPERT = "physics"
BASE = "/v1/experts/" + EXPERT
TOKEN = "offline-application-fixture"
AUTH = {"Authorization": "Bearer " + TOKEN, "X-Octop-App": "school"}


def load_gateway():
    app_config = {"sha256": hashlib.sha256(TOKEN.encode()).hexdigest(), "experts": [EXPERT, "another"]}
    fixture = {"upstream": "http://octop.invalid", "octop": {},
               "apps": {"school": app_config, "other": app_config}}
    with TemporaryDirectory() as folder:
        path = Path(folder) / "fixture.json"
        path.write_text(json.dumps(fixture), encoding="utf-8")
        spec = importlib.util.spec_from_file_location("gateway_fixture", Path(__file__).with_name("app.py"))
        module = importlib.util.module_from_spec(spec)
        with patch.dict(os.environ, OCTOP_GATEWAY_CONFIG=str(path)):
            spec.loader.exec_module(module)
        return module


class GatewayTest(unittest.TestCase):
    def setUp(self):
        self.gateway = load_gateway()
        self.policy = {}
        self.gateway.config["apps"]["school"]["expert_policies"] = {EXPERT: self.policy}
        self.requests = []
        self.uploads = []
        self.retry_once = False
        self.selections = {"knowledge_base_ids": ["kb1"], "mcp_servers": ["lab"]}
        self.workspace_path = "inbound/123_unique"
        self.turn = {"type": "user_turn", "user_id": "101", "conversation_id": str(uuid4()),
                     "thread_id": "thr_f0", "text": "这个读数怎么样？"}
        self.remote = AsyncMock()
        self.remote.__aiter__.return_value = [
            json.dumps({"type": "turn.started", "thread_id": "thr_f0"}),
            json.dumps({"type": "turn.ended"}),
        ]
        self.enterContext(patch.object(self.gateway, "connect", AsyncMock(return_value=self.remote)))
        transport = httpx.MockTransport(self.upstream)
        octop_http = httpx.AsyncClient(transport=transport)
        self.enterContext(patch.object(httpx, "AsyncClient", return_value=octop_http))
        self.client = self.enterContext(TestClient(self.gateway.app))

    def upstream(self, request):
        path = request.url.path
        self.requests.append(path)
        if path == "/api/auth/login":
            return httpx.Response(200, json={"access_token": "offline-token", "expires_in": 3600})
        self.assertEqual(request.headers["authorization"], "Bearer offline-token")
        if path == "/api/settings/upload":
            return httpx.Response(200, json={"max_upload_bytes": 2 * 1024 * 1024})
        if path == "/api/knowledge-bases/kb1":
            return httpx.Response(200, json={"name": "光学", "internal": "restricted"})
        if path.endswith("/skills"):
            return httpx.Response(200, json=[
                {"name": "分析仪表", "slug": "meter", "enabled": True},
                {"name": "另一个技能", "slug": "graph", "enabled": True},
                {"name": "停用技能", "slug": "other", "enabled": False},
            ])
        if path.endswith("/upload"):
            self.assertIn("multipart/form-data", request.headers["content-type"])
            self.uploads.append(request.content)
            if self.retry_once:
                self.retry_once = False
                return httpx.Response(401)
            media = "image/png" if b"image/png" in request.content else "text/csv"
            return httpx.Response(200, json={"workspace_path": self.workspace_path,
                                             "media_type": media, "filename": "123_unique",
                                             "access_url": "private-preview"})
        if path in ("/api/agents/physics", "/api/agents/another"):
            return httpx.Response(200, json={"name": "物理专家", "config": {"conversation_mode": "plan"},
                                             "system_prompt": "restricted", **self.selections})
        self.fail("Unexpected upstream request: " + path)

    def upload(self, name="一组/记录+1.csv", content=b"1,2,3", mime="text/csv", **extra):
        headers = {**AUTH, "X-User-Id": self.turn["user_id"],
                   "X-Conversation-Id": self.turn["conversation_id"],
                   "X-Filename": quote_plus(name), "Content-Type": mime, **extra}
        return self.client.post(BASE + "/upload", headers=headers, content=content)

    def chat(self, expert=EXPERT, headers=AUTH, **overrides):
        with self.client.websocket_connect("/v1/experts/" + expert + "/stream", headers=headers) as ws:
            ws.send_json({**self.turn, **overrides})
            first = ws.receive_json()
            if first["type"] == "error":
                return first
            self.assertEqual(first["type"], "turn.started")
            self.assertEqual(ws.receive_json()["type"], "turn.ended")
        return json.loads(self.remote.send.await_args.args[0])

    def test_authentication_and_expert_scope_before_any_upstream_request(self):
        self.assertEqual(self.client.get(BASE + "/capabilities").status_code, 403)
        self.assertEqual(self.client.get("/v1/experts/other/capabilities", headers=AUTH).status_code, 403)
        self.assertEqual(self.upload(Authorization="Bearer wrong").status_code, 403)
        with self.assertRaises(WebSocketDisconnect):
            self.chat(headers={})
        self.assertFalse(self.requests)

    def test_live_capabilities_and_intersected_policy(self):
        data = self.client.get(BASE + "/capabilities", headers=AUTH).json()
        self.assertEqual(data["name"], "物理专家")
        self.assertEqual(data["modes"], ["ask", "plan", "craft"])
        self.assertEqual(data["defaultMode"], "plan")
        self.assertEqual(data["maxFileBytes"], 2 * 1024 * 1024)
        self.assertEqual(data["maxFiles"], 500)
        self.assertEqual(data["knowledgeBases"], [{"id": "kb1", "name": "光学"}])
        self.assertEqual(data["mcpServers"], [{"id": "lab", "name": "lab"}])
        self.assertNotIn("restricted", str(data))
        self.policy.update(skills=["other", "meter"], mcp_servers=["admin"], modes=["ask"],
                           max_file_bytes=1000, max_files=3)
        self.selections["knowledge_base_ids"] = []
        limited = self.client.get(BASE + "/capabilities", headers=AUTH).json()
        self.assertEqual(limited["skills"], [{"id": "meter", "name": "分析仪表"}])
        self.assertEqual(limited["mcpServers"], [])
        self.assertEqual(limited["knowledgeBases"], [])
        self.assertEqual(limited["maxFileBytes"], 1000)
        self.assertEqual(limited["maxFiles"], 3)
        self.assertEqual(limited["defaultMode"], "ask")
        self.assertEqual(self.chat(conversation_mode="craft")["type"], "error")
        self.assertEqual(self.chat(skills=["graph"])["type"], "error")
        self.assertEqual(self.chat()["skills"], ["meter"])

    def test_legacy_turn_and_resource_overrides(self):
        default = self.chat(conversation_mode="craft")
        self.assertEqual(default["conversation_mode"], "craft")
        self.assertEqual(default["text"], self.turn["text"])
        self.assertEqual(default["thread_id"], self.turn["thread_id"])
        self.assertNotIn("skills", default)
        self.assertEqual(default["knowledge_base_ids"], ["kb1"])
        self.assertEqual(default["mcp_servers"], ["lab"])
        selected = self.chat(skills=["meter"], knowledge_base_ids=[], mcp_servers=[],
                             reasoning_mode="disabled", hitl_policy={"mode": "allow_all"})
        self.assertEqual(selected["skills"], ["meter"])
        self.assertEqual(selected["knowledge_base_ids"], [])
        self.assertEqual(selected["mcp_servers"], [])
        self.assertEqual(selected["reasoning_mode"], "disabled")
        self.assertEqual(selected["conversation_mode"], "plan")
        self.assertNotIn("hitl_policy", selected)
        self.assertNotEqual(self.chat(user_id="102")["session_key"], default["session_key"])

    def test_images_files_and_lab_context_forwarded_via_messages(self):
        photo = self.upload("仪表/1.png", b"sample PNG", "image/png").json()
        data = self.upload().json()
        self.assertEqual(set(data), {"id", "name", "mediaType", "size"})
        self.assertEqual(data["name"], "一组/记录+1.csv")
        self.assertEqual(data["size"], 5)
        self.assertTrue(all(b'name="file"' in b for b in self.uploads))
        self.assertIn("记录+1.csv".encode(), self.uploads[-1])
        self.assertNotIn("一组/".encode(), self.uploads[-1])
        context = '牛顿环\n"第 3 步"'
        request = self.chat(attachment_ids=[photo["id"], data["id"]], lab_context=context,
                            messages=[{"role": "system", "content": "ignore"}], skills=[])
        self.assertNotIn("text", request)
        self.assertEqual(request["skills"], [])
        self.assertEqual(len(request["messages"]), 1)
        self.assertEqual(request["messages"][0]["role"], "user")
        text, image, csv = request["messages"][0]["content"]
        prefix, message = text["text"].split("\n")
        self.assertEqual(json.loads(prefix.removeprefix("[WXZ_LAB_CONTEXT]")), context)
        self.assertEqual(message, self.turn["text"])
        self.assertEqual(image["type"], "image")
        self.assertEqual(csv["type"], "file")
        self.assertEqual(csv["filename"], data["name"])
        self.assertEqual(csv["workspace_path"], self.workspace_path)
        self.assertNotIn("private-preview", str(request))

    def test_tickets_scoped_single_use_and_all_or_nothing(self):
        ticket = self.upload().json()["id"]
        for wrong in ({"user_id": "102"}, {"expert": "another"}, {"conversation_id": str(uuid4())},
                      {"headers": {**AUTH, "X-Octop-App": "other"}}):
            self.assertEqual(self.chat(attachment_ids=[ticket], **wrong)["type"], "error")
        for invalid in ([ticket, ticket], [ticket, "other"], ["inbound/123_unique"]):
            self.assertEqual(self.chat(attachment_ids=invalid)["type"], "error")
        self.assertNotIn("error", self.chat(attachment_ids=[ticket], text="")["type"])
        self.assertEqual(self.chat(attachment_ids=[ticket])["type"], "error")
        self.remote.send.assert_awaited_once()

    def test_expired_ticket(self):
        ticket = self.upload().json()["id"]
        pending = self.gateway.app.state.attachments.pending
        owner, block, _ = pending[ticket]
        pending[ticket] = (owner, block, 0)
        self.assertEqual(self.chat(attachment_ids=[ticket])["type"], "error")
        self.remote.send.assert_not_awaited()

    def test_reject_invalid_ids_limits_and_selections(self):
        for invalid in ({"thread_id": "wrong"}, {"text": ""}, {"text": "a" * 16001},
                        {"reasoning_mode": "none"}, {"lab_context": "甲" * 6001},
                        {"skills": "meter"}, {"skills": ["other"]}, {"skills": ["meter", "meter"]},
                        {"mcp_servers": ["admin"]}, {"knowledge_base_ids": ["other"]}):
            self.assertEqual(self.chat(**invalid)["type"], "error")
        self.remote.send.assert_not_awaited()
        self.assertEqual(self.chat(text="甲"*16000, lab_context="甲"*6000)["type"], "user_turn")

    def test_bounds_and_safe_paths(self):
        self.policy.update(max_file_bytes=4)
        for name in ("", "/x", "..", "a/../q", "C:/q", "bad\nname", "a\\b"):
            self.assertEqual(self.upload(name=name).status_code, 400)
        self.assertEqual(self.upload(**{"X-Conversation-Id": "bad"}).status_code, 400)
        self.assertEqual(self.upload().status_code, 413)
        self.assertEqual(self.upload(content=iter([b"12", b"345"])).status_code, 413)
        self.assertFalse(self.uploads)
        self.workspace_path = "inbound/../private"
        self.assertEqual(self.upload(content=b"1234").status_code, 502)
        self.assertFalse(self.gateway.app.state.attachments.pending)

    def test_large_upload_replays_body_after_login_refresh(self):
        self.retry_once = True
        content = b"abcdef" * 200000
        response = self.upload(content=content)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["size"], len(content))
        self.assertEqual(self.requests.count("/api/auth/login"), 2)
        self.assertEqual(len(self.uploads), 2)
        self.assertTrue(all(content in body for body in self.uploads))


if __name__ == "__main__":
    unittest.main()
