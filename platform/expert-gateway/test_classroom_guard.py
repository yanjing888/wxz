"""Run in the Octop environment, not the smaller gateway virtualenv."""
from contextlib import closing
import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from langchain_core.messages import AIMessage, HumanMessage

spec = importlib.util.spec_from_file_location("guard", Path(__file__).parent / "classroom-guard/main.py")
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


def turn(step=2, data=False):
    ctx = f"实验现场\n实验：牛顿环\n第 {step} 步：调节"
    if data:
        ctx += "\n本步正式读数（1 条）\nSYNTH-READING"
    return HumanMessage(content=guard.PREFIX + json.dumps(ctx) + "\n接下来怎么做？")


class ClassroomTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "registry.db"
        with closing(sqlite3.connect(self.db)) as db:
            db.executescript("""
                CREATE TABLE threads(thread_id TEXT,legacy_read_only INTEGER);
                CREATE TABLE file_grants(thread_id TEXT,workspace_path TEXT);
                INSERT INTO threads VALUES ('a',0),('b',0),('old',1);
                INSERT INTO file_grants VALUES ('a','inbound/abc.csv'), ('b','inbound/other.csv');
            """)
        self.run_config = {"thread_id": "a", "agent_id": guard.PHYSICS, "conversation_mode": "craft"}
        for mock in (patch.object(guard, "DATABASE", self.db),
                     patch.object(guard, "get_config", return_value={"configurable": self.run_config})):
            mock.start()
            self.addCleanup(mock.stop)

    def test_readings_and_replies_expire_after_turn(self):
        new = turn()
        self.assertEqual(guard.current_lesson([turn(data=True), AIMessage(content="SYNTH-READING"),
                                               new]), [new])

    def test_step_boundaries_and_normal_followups(self):
        turns = [turn(), AIMessage(content="提示"), turn()]
        self.assertEqual(guard.current_lesson(turns), turns)
        other = turn(4)
        self.assertEqual(guard.current_lesson([*turns, other]), [other])

    def test_prior_attachment_not_materialized_again(self):
        old = turn()
        old.content = [{"type": "text", "text": old.content}, {"type": "image_url"}]
        new = turn()
        self.assertEqual(guard.current_lesson([old, AIMessage(content="图片"), new]), [new])

    def test_file_grants_exact_and_other_tools_denied(self):
        def allowed(name, path):
            request = SimpleNamespace(tool_call={"name": name, "args": {"file_path": path}, "id": "1"})
            return guard.blocked(request) is None

        base = "/.octop/workspaces/AI-physics-lab/inbound/"
        self.assertTrue(allowed("read_file", base + "abc.csv"))
        self.assertFalse(allowed("read_file", base + "other.csv"))
        self.assertFalse(allowed("read_file", base + "../inbound/abc.csv"))
        for name in ("task", "execute", "memory_get"):
            self.assertFalse(allowed(name, base + "abc.csv"))
        self.run_config["thread_id"] = "b"
        self.assertFalse(allowed("read_file", base + "abc.csv"))
        self.assertTrue(allowed("read_file", base + "other.csv"))

    def test_native_mode_policy_with_per_conversation_workspace(self):
        self.run_config.update(thread_id="work")
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("INSERT INTO threads VALUES ('work', 0)")
        def invoke(name, **args):
            return guard.blocked(SimpleNamespace(tool_call={"name": name, "args": args, "id": "1"}))
        path = "plans/optics.md"
        self.run_config.update(conversation_mode="ask")
        self.assertEqual(invoke("write_file", file_path=path, content="X").status, "error")
        self.run_config.update(conversation_mode="plan")
        self.assertEqual(invoke("write_file", file_path="wrong.md", content="X").status, "error")
        self.assertEqual(invoke("write_file", file_path=path, content="TESTPLAN").status, "success")
        self.assertEqual(invoke("read_file", file_path=path).content, "TESTPLAN")
        base = "/.octop/workspaces/AI-physics-lab/"
        self.assertIn("optics.md", invoke("ls", path=base + "plans").content)
        self.assertIn("optics.md", invoke("glob", path=base, pattern=base + "plans/*.md").content)
        self.assertEqual(invoke("ls", path=base + "../other").status, "error")
        self.run_config.update(conversation_mode="craft")
        self.assertEqual(invoke("write_file", file_path="notes.md", content="data").status, "success")
        self.assertEqual(invoke("read_file", file_path="/.octop/workspaces/secret").status, "error")
        self.run_config.update(thread_id="b")
        self.assertEqual(invoke("read_file", file_path=path).status, "error")
        self.assertEqual(invoke("read_file", file_path="../a/notes.md").status, "error")

    def test_legacy_and_missing_db(self):
        self.run_config["thread_id"] = "old"
        self.assertEqual(guard.scope()[1], set())
        self.db.unlink()
        self.assertEqual(guard.scope()[1], set())

    def test_study_scope_never_carries_over_to_other_experiments(self):
        def study(code, mode="原理答疑"):
            header = f"物小智本轮课程\n实验：课程 ({code})\n场景：{mode}\n"
            return HumanMessage(content=guard.PREFIX + json.dumps(header) + "\n原理是什么")
        a, b = study("gamma", "独立仿真"), study("hall_effect")
        self.assertEqual(guard.current_lesson([a, AIMessage(content="旧课程"), b]), [b])
        self.assertEqual(guard.current_lesson([a, turn()]), [turn()])
        self.assertIn("仿真实验复盘", self.hint(a, True))
        self.assertNotIn("仿真实验复盘", self.hint(b, True))

    def test_platform_scenario_does_not_depend_on_course_codes(self):
        for code in ("gamma", "relativity", "newton_rings", "future_course_48"):
            for scene, expected in (("第 2 步：课堂记录", "实操"), ("场景：独立仿真", "仿真预习"),
                                    ("场景：原理答疑", "原理答疑")):
                with self.subTest(code=code, scene=scene):
                    header = f"物小智本轮课程\n实验：课程 ({code})\n{scene}\n本实验指导书节选（仅参考）\n本班材料"
                    msg = HumanMessage(content=guard.PREFIX + json.dumps(header, ensure_ascii=False)
                                       + "\n我做过仿真了，下一步是什么？")
                    request = SimpleNamespace(messages=[msg], system_message=None, tools=[], override=lambda **kw: kw)
                    # No stale profile or reference index should affect a platform course, including a new one.
                    with patch.object(guard, "PROFILES", {"gamma": ["伽马射线吸收", "过期规则"]}), \
                            patch.object(guard, "named_topic", side_effect=AssertionError("course lookup")):
                        out = guard.model_request(request)
                    hint = out["system_message"].content
                    self.assertIn("当前是" + expected, hint)
                    self.assertEqual("仿真实验复盘" in hint, expected == "仿真预习")
                    self.assertIn("本班材料", out["messages"][-1].content)
                    for old in ("过期规则", "通用参考", "仅限仿真", "七个位置", "虚拟源", "本班材料"):
                        self.assertNotIn(old, hint)

    def test_switch_to_practical_and_no_platform_context(self):
        header = "物小智本轮课程\n实验：γ射线吸收 (gamma)\n"
        previous = HumanMessage(content=guard.PREFIX + json.dumps(header + "场景：独立仿真\n") + "\n下一步？")
        current = HumanMessage(content=guard.PREFIX + json.dumps(header + "第 3 步：核对读数\n") + "\n下一步？")
        self.assertEqual(guard.current_lesson([previous, AIMessage(content="旧仿真建议"), current]), [current])
        for msg in (previous, current):
            hint = self.hint(msg, False)
            self.assertIn("本轮没有平台步骤", hint)
            self.assertNotIn("当前是", hint)
            self.assertNotIn("仿真实验复盘", hint)
        for name in ("伽马射线吸收", "相对论效应"):
            question = HumanMessage(content=name + "的下一步是什么？")
            hint = self.hint(question, False)
            self.assertIn("通用参考", hint)
            self.assertIn("本轮没有平台步骤", hint)
            for term in ("仅限仿真", "虚拟源", "七个位置", "仿真实验复盘", "当前是实操"):
                self.assertNotIn(term, hint)
            self.assertNotIn("通用参考", self.hint(question, True))

    def test_stage_guidance_is_available_without_changing_native_modes(self):
        header = "物小智本轮课程\n实验：新课程 (future_course_48)\n场景：独立仿真\n"
        msg = HumanMessage(content=guard.PREFIX + json.dumps(header) + "\n下一步是什么？")
        for mode in ("ask", "plan", "craft"):
            with patch.dict(self.run_config, conversation_mode=mode):
                hint = self.hint(msg, True)
                self.assertIn("当前是仿真预习", hint)
                self.assertEqual("仿真实验复盘" in hint, mode == "craft")
                self.assertNotIn("本轮可用的物小智工具", hint)

    def hint(self, msg, registered):
        return guard.mentor_hint(msg, registered, *guard.craft_resources())

    def test_ask_excludes_skills_and_mcp_and_craft_obeys_selection(self):
        path = "/.octop/workspaces/AI-physics-lab/.octop/skills/wxz-fit/SKILL.md"
        def allowed(name, **args):
            return guard.blocked(SimpleNamespace(tool_call={"id": "1", "name": name, "args": args})) is None
        self.run_config.update(conversation_mode="ask", skills=["wxz-fit"], mcp_servers=["wxz-physics"])
        self.assertEqual(guard.craft_resources(), (set(), set()))
        self.assertNotIn("曲线拟合", self.hint(turn(), True))
        self.assertFalse(allowed("read_file", file_path=path))
        self.assertFalse(allowed("wxz-physics_wxz_fit_line"))
        self.run_config.update(conversation_mode="craft")
        self.assertTrue(allowed("wxz-physics_wxz_fit_line"))
        self.assertTrue(allowed("read_file", file_path=path))
        self.assertFalse(allowed("read_file", file_path=path.replace("fit", "image")))
        self.assertFalse(allowed("read_file", file_path=path.replace("fit", "fit/../fit")))
        fit = turn()
        fit.content = fit.content.replace("接下来怎么做？", "请拟合斜率")
        self.assertIn("曲线拟合", self.hint(fit, True))
        self.run_config.update(skills=[], mcp_servers=[])
        self.assertFalse(allowed("wxz-physics_wxz_fit_line"))
        self.assertFalse(allowed("read_file", file_path=path))
        self.assertNotIn("曲线拟合", self.hint(turn(), True))

    def test_craft_supplies_only_matching_skills_and_trusted_text(self):
        msg = HumanMessage(content=(
            guard.PREFIX + json.dumps("现场\n实验：牛顿环 (newton_rings)\n第 3 步：测量\n本步正式读数（1 条）\nSYNTH-READING")
            + "\n霍尔效应。帮我拟合这张图片"))
        request = SimpleNamespace(messages=[msg], system_message=guard.SystemMessage(content="原规则"),
                                  tools=[SimpleNamespace(name="execute")], override=lambda **kw: kw)
        out = guard.model_request(request)
        self.assertEqual(out["tools"], [])
        prompt = out["system_message"].content
        for term in ("原规则", "当前是实操", "数据检查", "曲线拟合", "图片分析"):
            self.assertIn(term, prompt)
        for term in ("SYNTH-READING", "同级暗环", "霍尔", "仿真实验复盘"):
            self.assertNotIn(term, prompt)
        self.assertNotIn("同级暗环", self.hint(msg, False))

    def test_native_topic_requires_unique_match_without_progress(self):
        self.assertGreaterEqual(len(guard.PROFILES), 47)
        self.assertIn("避免重复扣除", guard.PROFILES["gamma"][1])
        self.assertIn("β 能谱", guard.PROFILES["relativity"][1])
        self.assertEqual(len(guard.SKILLS), 6)
        for code, (aliases, focus) in guard.PROFILES.items():
            self.assertEqual(guard.named_topic(aliases.split("|")[0]), code)
            self.assertTrue(focus)
        self.assertIsNone(guard.named_topic("下一步？"))
        self.assertIsNone(guard.named_topic("牛顿环和空气劈尖有何异同？"))
        self.assertIn("本轮没有平台步骤", self.hint(turn(), False))
        self.assertIn("峰位", self.hint(HumanMessage(content="弗兰克–赫兹实验怎么拟合"), False))

    def test_live_grant_overrides_model_identity_and_expires(self):
        nonce = "f" * 32
        question = "请帮我检查本步已保存的读数"
        header = "实验现场\n实验：牛顿环\n第 2 步：调节\n[WXZ_TOOLS]" + nonce + " wxz_readings,wxz_capture"
        msg = HumanMessage(content=guard.PREFIX + json.dumps(header) + "\n" + question)
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("CREATE TABLE data_grants(thread_id TEXT,nonce TEXT,token TEXT,expires REAL)")
            db.execute("INSERT INTO data_grants VALUES (?,?,?,?)", ("a", nonce, "trusted", 9999999999))
        name = "wxz-data_wxz_readings"
        self.assertEqual(guard.data_access(msg, True), ({name}, "trusted"))
        self.assertEqual(guard.data_access(msg, False), (set(), None))
        self.assertNotIn(nonce, guard.model_copy(msg).content)
        self.assertIn(nonce, msg.content)
        theory = HumanMessage(content=guard.PREFIX + json.dumps(header) + "\n牛顿环是什么原理？")
        self.assertFalse(guard.lesson(theory)[1])
        call = {"id": "one", "name": name, "args": {"binding": "spoof", "user_id": 1}}
        request = SimpleNamespace(state={"messages": [msg]}, tool_call=call, override=lambda **kw: kw)
        bound = guard.ClassroomGuard().wrap_tool_call(request, lambda r: r["tool_call"]["args"])
        self.assertEqual(bound, {"binding": "trusted"})
        self.assertEqual(call["args"]["binding"], "spoof")
        self.assertEqual(guard.current_lesson([msg, AIMessage(content="Y"), turn()]), [turn()])
        for patch_config in ({"thread_id": "b"}, {"conversation_mode": "ask"},
                             {"conversation_mode": "plan"}, {"mcp_servers": []}):
            with patch.dict(self.run_config, patch_config):
                self.assertIsNotNone(guard.bind_data(request)[1])
        for text in ("请解释原理", "不要读取数据，只讲方法", "看看其他同学的读数"):
            msg.content = guard.PREFIX + json.dumps(header) + "\n" + text
            self.assertIsNotNone(guard.bind_data(request)[1])

    def test_manual_item_count_is_not_progress(self):
        header = "实验课程\n实验：γ (gamma)\n场景：独立仿真\n本实验指导书节选（仅参考）\n11 个操作"
        def ask(h):
            return HumanMessage(content=guard.PREFIX + json.dumps(h) + "\n我完成了几项必做项？")
        msg = ask(header)
        self.assertNotIn("11 个操作", guard.model_copy(msg).content)
        self.assertIn("不能核实完成项数", self.hint(msg, True))
        with_summary = ask(header + "\n本轮仿真摘要（已同步）\n必做项完成 0/8")
        self.assertIn("0/8", guard.model_copy(with_summary).content)
        self.assertNotIn("没有仿真进度授权", self.hint(with_summary, True))

    def test_other_native_agents_untouched(self):
        self.run_config.update(thread_id="unrelated", agent_id="another")
        self.assertIsNone(guard.scope())


if __name__ == "__main__":
    unittest.main()
