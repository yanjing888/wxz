"""Private socket and MCP contract. Local synthetic records, no live devices."""
import asyncio
import base64
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import mentor_data


class MentorDataTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.calls = []
        self.reply = {"text": "fixture"}
        path = Path(self.enterContext(TemporaryDirectory())) / "test.sock"
        self.enterContext(patch.object(mentor_data, "SOCKET", path))
        self.server = await asyncio.start_unix_server(self.respond, path=str(path))
        await self.enterAsyncContext(self.server)

    async def respond(self, reader, writer):
        try:
            self.calls.append(json.loads(await reader.readline()))
            writer.write(json.dumps(self.reply).encode() + b"\n")
            await writer.drain()
        finally:
            writer.close()

    async def test_schemas_exclude_identity_and_device_controls(self):
        tools = await mentor_data.mcp.list_tools()
        self.assertEqual({t.name for t in tools}, {"wxz_capture", "wxz_instrument", "wxz_current_step",
                                                 "wxz_simulation", "wxz_readings"})
        for tool in tools:
            self.assertEqual(list(tool.inputSchema["properties"]), ["binding"])
            with self.assertRaises(ValueError):
                await getattr(mentor_data, tool.name)()
        self.assertEqual(self.calls, [])

    async def test_no_student_id_or_freeform_parameters(self):
        for name in ("wxz_current_step", "wxz_instrument", "wxz_simulation", "wxz_readings"):
            self.assertEqual(await getattr(mentor_data, name)("a" * 64), "fixture")
            self.assertEqual(self.calls[-1], {"tool": name, "token": "a" * 64})

    async def test_denial_is_not_a_successful_read(self):
        self.reply = {"text": "任务变更", "error": True}
        with self.assertRaisesRegex(ValueError, "任务变更"):
            await mentor_data.wxz_readings("a" * 64)

    async def test_photo_only_as_image_block(self):
        self.reply["image_base64"] = base64.b64encode(b"not a photo").decode()
        with self.assertRaises(ValueError):
            await mentor_data.wxz_capture("a" * 64)
        self.reply["image_base64"] = base64.b64encode(b"\xff\xd8\xfffixture").decode()
        text, image = await mentor_data.wxz_capture("a" * 64)
        self.assertEqual(text.text, "fixture")
        self.assertEqual(image.mimeType, "image/jpeg")


if __name__ == "__main__":
    unittest.main()
