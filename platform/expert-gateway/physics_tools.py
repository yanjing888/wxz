"""物小智物理实验导师的本轮数值计算工具。只接受参数，使用标准输入输出提供 MCP 服务。"""

import math
from fractions import Fraction
from typing import Annotated

from pydantic import Field


# FastMCP uses these constraints for its JSON schema and for input validation.
_Number = Annotated[float, Field(strict=True, allow_inf_nan=False)]
_Pair = Annotated[list[_Number], Field(min_length=2, max_length=2)]
_Pairs = Annotated[list[_Pair], Field(min_length=3, max_length=10, description="按原顺序排列的同一组 [x, y] 数值对")]
_Repeats = Annotated[list[_Number], Field(min_length=2, max_length=10, description="同条件独立重复测得的同一物理量")]


def _number(value) -> Fraction:
    # Bound both direct calls and transport calls. Exact decimal arithmetic avoids
    # reporting floating-point noise as a measured residual on short classroom tables.
    if type(value) not in (int, float) or abs(value) > 1e100 or not math.isfinite(value):
        raise ValueError("只接受有限的实数读数，请核对数值与单位。")
    if value and abs(value) < 1e-100:
        raise ValueError("读数量级过小，请先统一到合适的单位。")
    return Fraction(str(value))


def _fmt(value) -> str:
    number = float(value)
    if not math.isfinite(number) or (value and not number):
        raise ValueError("结果超出可显示的数值范围，请调整单位。")
    return format(number, ".8g")


def _check_span(values, name):
    span = max(values) - min(values)
    if not span:
        raise ValueError(f"{name}全部相同，无法同时评估直线趋势与 R²。")
    if float(span) <= 64 * math.ulp(float(max(map(abs, values)))):
        raise ValueError(f"{name}变化接近数值精度极限，请检查有效位数或改用相对读数。")


def _scatter(xs, ys) -> str:
    left, right = min(xs), max(xs)
    bottom, top = min(ys), max(ys)
    x0, x1, y0, y1 = map(_fmt, (left, right, bottom, top))
    # Avoid labeling two distinct endpoints with the same rounded number.
    if x0 == x1 or y0 == y1:
        raise ValueError("坐标范围过窄，无法可靠显示。请改用相对读数。")
    width, height = max(25, len(x0) + len(x1) + 3), 7
    margin = max(len(y0), len(y1))
    cells = [[" "] * width for _ in range(height)]
    for x, y in zip(xs, ys):
        col = round((width - 1) * (x - left) / (right - left))
        row = round((height - 1) * (top - y) / (top - bottom))
        cells[row][col] = "*" if cells[row][col] == " " else "#"
    lines = ["```text", " " * margin + " y"]
    for i, row in enumerate(cells):
        tick = y1 if i == 0 else y0 if i == height - 1 else ""
        lines.append(f"{tick:>{margin}} |{''.join(row).rstrip()}")
    lines.extend([" " * margin + " +" + "-" * width + "> x",
                  " " * (margin + 2) + x0.ljust(width - len(x1)) + x1, "```"])
    return "\n".join(lines)


def wxz_fit_line(points: _Pairs) -> str:
    """对本轮同来源、控制条件一致、按行配对的 3 至 10 个 [x, y] 做带截距直线拟合，返回残差与 Markdown 散点图。

    先确认物理关系适用、横纵轴及各列单位一致，至少要有三个不同的 x。只传本轮已有数值。
    不拼接跨步骤记录，不补点，不删异常值。每列的单位由导师在回复中注明。
    """
    if not isinstance(points, list) or not 3 <= len(points) <= 10:
        raise ValueError("直线拟合需要 3 至 10 组配对读数。")
    if any(not isinstance(p, (list, tuple)) or len(p) != 2 for p in points):
        raise ValueError("每一行都必须恰有一个 x 和一个对应的 y。")
    xs = [_number(p[0]) for p in points]
    ys = [_number(p[1]) for p in points]
    if len(set(xs)) < 3:
        raise ValueError("横坐标至少需要三个不同的实测值，请补充配对读数。")
    _check_span(xs, "横坐标")
    _check_span(ys, "纵坐标")

    n = len(points)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    syy = sum((y - my) ** 2 for y in ys)
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    k = sxy / sxx
    b = my - k * mx
    residuals = [y - k * x - b for x, y in zip(xs, ys)]
    r2 = 1 - sum(e * e for e in residuals) / syy
    return (
        f"带截距最小二乘拟合 y = kx + b，共 {n} 组。\n\n"
        f"斜率 k = {_fmt(k)}，截距 b = {_fmt(b)}，R² = {_fmt(r2)}。\n\n"
        f"残差为纵坐标减拟合值，按输入顺序为 {'、'.join(map(_fmt, residuals))}。"
        f"最大绝对残差为 {_fmt(max(map(abs, residuals)))}。斜率的单位为纵轴单位除以横轴单位，截距和残差沿用纵轴单位。\n\n"
        "输入点散点图，* 表示单点，# 表示多点落在同一格。\n\n" + _scatter(xs, ys)
    )


def wxz_repeat_stats(values: _Repeats) -> str:
    """统计本轮同一对象、同条件、同单位下的 2 至 10 次独立重复测量。

    返回均值、样本标准差及均值的 A 类标准不确定度。不要合并不同级次、样品、条件或来源，
    不要对已汇总的均值再平均。传入原始数值，回复时注明单位。
    """
    if not isinstance(values, list) or not 2 <= len(values) <= 10:
        raise ValueError("请提供 2 至 10 个同条件的独立重复测量值。")
    data = [_number(v) for v in values]
    n = len(data)
    mean = sum(data) / n
    variance = sum((v - mean) ** 2 for v in data) / (n - 1)
    sd = math.sqrt(variance)
    return (
        f"同条件独立重复测量 n = {n}，均值 = {_fmt(mean)}，样本标准差 s = {_fmt(sd)}（分母 n−1）。"
        f"均值的 A 类标准不确定度 uA = s/√n = {_fmt(sd / math.sqrt(n))}。"
        "结果沿用输入单位。尚未合并仪器分辨率等 B 类分量。"
    )


def main():
    from mcp.server.fastmcp import FastMCP
    from mcp.types import ToolAnnotations

    server = FastMCP("wxz-physics")
    hints = ToolAnnotations(readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False)
    server.tool(annotations=hints)(wxz_fit_line)
    server.tool(annotations=hints)(wxz_repeat_stats)
    server.run(transport="stdio")


if __name__ == "__main__":
    main()
