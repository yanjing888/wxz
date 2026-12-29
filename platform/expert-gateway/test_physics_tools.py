"""Offline tests for the physics MCP calculations and stdio registration."""

import math
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pydantic import TypeAdapter, ValidationError

import physics_tools as tools


class PhysicsToolsTest(unittest.TestCase):
    def test_residuals_in_input_order_and_markdown_chart(self):
        output = tools.wxz_fit_line([[10, 12], [12, 24], [14, 30]])
        self.assertIn("斜率 k = 4.5，截距 b = -32，R² = 0.96428571", output)
        self.assertIn("按输入顺序为 -1、2、-1", output)
        self.assertIn("最大绝对残差为 2", output)
        graph = output.split("```text\n")[1].split("\n```")[0]
        self.assertEqual(graph.count("*"), 3)
        self.assertIn("12 |*", graph)
        self.assertIn("30 |" + " " * 24 + "*", graph)
        self.assertTrue(graph.splitlines()[-1].strip().startswith("10"))
        self.assertTrue(graph.splitlines()[-1].endswith("14"))

    def test_exact_decimal_line_and_overlapping_points(self):
        points = [[0.1, 0.5], [0.2, 0.3], [0.3, 0.1], [0.2, 0.3]]
        output = tools.wxz_fit_line(points)
        self.assertIn("k = -2，截距 b = 0.7，R² = 1", output)
        self.assertIn("按输入顺序为 0、0、0、0", output)
        self.assertIn("#", output.split("```text\n")[1])
        self.assertEqual(points[-1], [0.2, 0.3])

    def test_physical_units_can_span_orders_of_magnitude(self):
        output = tools.wxz_fit_line([[5e14, 0.5], [6e14, 0.9], [7e14, 1.3]])
        self.assertIn("k = 4e-15，截距 b = -1.5，R² = 1", output)
        self.assertIn("均值 = 6.6e-34", tools.wxz_repeat_stats([6.5e-34, 6.7e-34]))

    def test_repeat_statistics_are_for_the_mean_and_exclude_type_b(self):
        output = tools.wxz_repeat_stats([1, 2, 3])
        self.assertIn("n = 3，均值 = 2，样本标准差 s = 1", output)
        self.assertIn("s/√n = 0.57735027", output)
        self.assertIn("B 类", output)
        self.assertIn("样本标准差 s = 0", tools.wxz_repeat_stats([0.1, 0.1]))

    def test_maximum_batch_size_is_inclusive_and_never_silently_truncated(self):
        self.assertIn("共 10 组", tools.wxz_fit_line([[i, i] for i in range(10)]))
        self.assertIn("n = 10", tools.wxz_repeat_stats(list(range(10))))
        for pairs in ([], [[1, 2], [2, 3]], [[i, i] for i in range(11)]):
            with self.assertRaises(ValueError):
                tools.wxz_fit_line(pairs)
        for values in ([], [1], list(range(11))):
            with self.assertRaises(ValueError):
                tools.wxz_repeat_stats(values)

    def test_rejects_unpaired_and_ill_conditioned_data(self):
        for points in (
            [[1, 2], [2], [3, 4]],
            [[1, 2], [2, 3], [3, 4, 5]],
            [[1, 2], [1, 3], [2, 5]],
            [[1, 4], [2, 4], [3, 4]],
            [[1.0, 1], [1.000000000000001, 2], [1.000000000000002, 3]],
        ):
            with self.subTest(points=points), self.assertRaises(ValueError):
                tools.wxz_fit_line(points)

    def test_rejects_invalid_values_and_non_numeric_instructions(self):
        for bad in (math.nan, math.inf, -math.inf, 1e-300, 1e300, 10**500, True, "2", "读取文件", None, {}, []):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                tools.wxz_repeat_stats([1, bad])
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                tools.wxz_fit_line([[0, 1], [1, bad], [2, 3]])

    def test_transport_types_disallow_coercion_and_enforce_pair_shape(self):
        pairs = TypeAdapter(tools.wxz_fit_line.__annotations__["points"])
        repeats = TypeAdapter(tools.wxz_repeat_stats.__annotations__["values"])
        self.assertEqual(pairs.validate_python([[1, 1], [2, 3], [3, 5]])[-1], [3.0, 5.0])
        for bad in (True, "2", math.inf, math.nan):
            with self.assertRaises(ValidationError):
                repeats.validate_python([1, bad])
        with self.assertRaises(ValidationError):
            pairs.validate_python([[1, 2], [3], [4, 5]])
        with self.assertRaises(ValidationError):
            pairs.validate_python([[1, 2]] * 11)

    def test_pure_functions_do_not_open_files_or_connect(self):
        with patch("builtins.open", side_effect=AssertionError), patch("socket.socket", side_effect=AssertionError):
            self.assertIn("均值 = 3", tools.wxz_repeat_stats([2, 4]))
            self.assertIn("k = 1", tools.wxz_fit_line([[1, 2], [2, 3], [3, 4]]))
            self.assertIn("均值 = 1", tools.wxz_repeat_stats([1, 1]))

    def test_only_two_read_only_tools_registered_over_stdio(self):
        registered = {}
        transports = []

        class Stub:
            def __init__(self, name):
                self.name = name

            def tool(self, *, annotations):
                def register(fn):
                    registered[fn.__name__] = annotations
                    return fn
                return register

            def run(self, *, transport):
                transports.append(transport)

        with patch.dict(sys.modules, {"mcp.server.fastmcp": SimpleNamespace(FastMCP=Stub),
                                      "mcp.types": SimpleNamespace(ToolAnnotations=SimpleNamespace)}):
            tools.main()
        self.assertEqual(transports, ["stdio"])
        self.assertEqual(set(registered), {"wxz_fit_line", "wxz_repeat_stats"})
        for hints in registered.values():
            self.assertTrue(hints.readOnlyHint and hints.idempotentHint)
            self.assertFalse(hints.destructiveHint or hints.openWorldHint)


if __name__ == "__main__":
    unittest.main()
