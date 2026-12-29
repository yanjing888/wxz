"""wxz-data: stdio only. The Octop hook supplies the internal binding, never the student."""
import asyncio
import base64
import json
from pathlib import Path
import re

from mcp.server.fastmcp import FastMCP
from mcp.types import ImageContent, TextContent

mcp = FastMCP("物小智实验数据")
SOCKET = Path(__file__).resolve().with_name("mentor.sock")


async def query(tool, binding):
    if not re.fullmatch("[a-f0-9]{64}", binding):
        raise ValueError("仅支持物小智当前已授权的对话。")
    try:
        async with asyncio.timeout(30):
            reader, writer = await asyncio.open_unix_connection(str(SOCKET), limit=13 * 1024 * 1024)
            try:
                writer.write(json.dumps({"tool": tool, "token": binding}).encode() + b"\n")
                await writer.drain()
                result = json.loads(await reader.readline())
            finally:
                writer.close()
    except (TimeoutError, OSError, ValueError):
        raise ValueError("本次查询未成功，无法判断实验状态。请在实验台核对。") from None
    if result.get("error"):
        raise ValueError(result["text"])
    return result


@mcp.tool()
async def wxz_current_step(binding: str = "") -> str:
    """重新核对实验台当前步骤与标题。参数留空。所选步骤不代表已完成。"""
    return (await query("wxz_current_step", binding))["text"]


@mcp.tool()
async def wxz_readings(binding: str = "") -> str:
    """核对本人本步已保存的正式数据，最近至多十条。无需参数。不含草稿和其他步骤。"""
    return (await query("wxz_readings", binding))["text"]


@mcp.tool()
async def wxz_instrument(binding: str = "") -> str:
    """确认当前步骤支持的采集方式和工位配置。参数留空。不启动设备。"""
    return (await query("wxz_instrument", binding))["text"]


@mcp.tool()
async def wxz_simulation(binding: str = "") -> str:
    """读取本人本次仿真已同步的必做项计数和记录条数。参数留空。"""
    return (await query("wxz_simulation", binding))["text"]


@mcp.tool(structured_output=False)
async def wxz_capture(binding: str = "") -> list[TextContent | ImageContent]:
    """授权后拍一张当前工位仪器视野照片用于排查。参数留空。不保存为读数。"""
    result = await query("wxz_capture", binding)
    image = result.get("image_base64", "")
    if not base64.b64decode(image, validate=True).startswith(b"\xff\xd8\xff"):
        raise ValueError("未收到有效仪器照片。")
    return [TextContent(type="text", text=result["text"]),
            ImageContent(type="image", data=image, mimeType="image/jpeg")]


if __name__ == "__main__":
    mcp.run(transport="stdio")
