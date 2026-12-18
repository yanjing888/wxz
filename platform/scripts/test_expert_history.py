"""Offline checks for gateway selection and student-facing Octop history."""
import json
import unittest

from expert_history_proxy import history_message, select_expert


class ExpertHistoryTest(unittest.TestCase):
    def test_relay_and_history_use_the_same_authorized_expert(self):
        allowed = ['wxz-coding-tutor']
        gateway = {'apps': {'wuxiaozhi': {'experts': allowed}}}
        self.assertEqual(select_expert({}, gateway), 'wxz-coding-tutor')
        allowed.append('AI-physics-lab')
        self.assertEqual(select_expert({}, gateway), 'AI-physics-lab')
        self.assertEqual(select_expert({'expertId': 'wxz-coding-tutor'}, gateway), 'wxz-coding-tutor')
        with self.assertRaises(ValueError):
            select_expert({'expertId': 'unknown'}, gateway)

    def test_lab_history_keeps_question_and_labels_but_no_context_or_file_paths(self):
        context = '现场实验\n第 3 步：直径\n本步正式读数（共 1 条）：\n{"直径":"3.5"}'
        question = '请看这张图\n怎么复测？'
        result = history_message({
            'role': 'user',
            'content': [{'type': 'text', 'text': '[WXZ_LAB_CONTEXT]' + json.dumps(context) + '\n' + question}],
            'inbound_attachments': [{'filename': '第一组/环纹.jpg', 'workspace_path': 'inbound/secret.jpg'}],
        })
        self.assertEqual(result['text'], question)
        self.assertEqual(result['stepId'], 3)
        self.assertTrue(result['includeReadings'])
        self.assertEqual(result['attachments'], [{'name': '第一组/环纹.jpg'}])
        self.assertNotIn('inbound/', str(result))

    def test_legacy_messages_and_attachment_only_history(self):
        self.assertEqual(history_message({'role': 'user', 'content': '原问题'})['text'], '原问题')
        self.assertIsNone(history_message({'role': 'tool', 'content': 'internal'}))
        file = {'type': 'file', 'filename': '数据.csv', 'url': 'private'}
        self.assertEqual(history_message({'role': 'user', 'content': [file]})['attachments'], [{'name': '数据.csv'}])


if __name__ == '__main__':
    unittest.main()
