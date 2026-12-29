from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from acquisition.adapters import uvc
from acquisition.server import AcquisitionService


class UvcTest(unittest.TestCase):
    def test_every_enumeration_initializes_and_releases_com(self):
        com = Mock()
        graph = Mock()
        graph.get_input_devices.return_value = ["UVC Camera"]
        module = SimpleNamespace(FilterGraph=Mock(return_value=graph))
        with patch.object(uvc, "comtypes", com), patch.dict(sys.modules, {"pygrabber.dshow_graph": module}):
            self.assertEqual(uvc.dshow_camera_names(), ["UVC Camera"])
            self.assertEqual(uvc.dshow_camera_names(), ["UVC Camera"])
        self.assertEqual(com.CoInitialize.call_count, 2)
        self.assertEqual(com.CoUninitialize.call_count, 2)

    def test_enumeration_failure_still_releases_com(self):
        com = Mock()
        module = SimpleNamespace(FilterGraph=Mock(side_effect=ValueError("driver error")))
        with patch.object(uvc, "comtypes", com), patch.dict(sys.modules, {"pygrabber.dshow_graph": module}):
            with self.assertRaises(RuntimeError):
                uvc.dshow_camera_names()
        com.CoUninitialize.assert_called_once()

    def test_missing_microscope_never_falls_back_to_builtin_camera(self):
        config = SimpleNamespace(name_keyword="UVC")
        with patch.object(uvc, "dshow_camera_names", return_value=["FHD Camera", "Integrated UVC Camera"]):
            with self.assertRaises(RuntimeError):
                uvc.find_microscope(config, {})

    def test_duplicate_names_fail_before_open_and_status_stays_unavailable(self):
        adapter = uvc.UvcAdapter({"nameKeyword": "UVC"})
        with patch.object(uvc, "dshow_camera_names", return_value=["UVC Camera", "UVC Camera"]), \
                patch.object(uvc, "cv2", Mock()) as cv:
            self.assertFalse(adapter.status()["available"])
            self.assertFalse(uvc.describe_cameras(adapter.config, {})["microscopeAvailable"])
            with self.assertRaisesRegex(RuntimeError, "多台"):
                adapter.capture()
            cv.VideoCapture.assert_not_called()

    def test_overlapping_profiles_fail_even_if_only_one_camera_is_connected(self):
        config = dict(devices=[dict(id="a", name="A", nameKeyword="UVC"),
                               dict(id="b", name="B", nameKeyword="Scope A")])
        service = AcquisitionService(config)
        with patch.object(uvc, "dshow_camera_names", return_value=["UVC Scope A"]), \
                patch.object(uvc, "cv2", Mock()) as cv:
            self.assertFalse(any(device["available"] for device in service.list_devices()))
            for adapter in service.adapters.values():
                with self.assertRaisesRegex(RuntimeError, "多个设备配置"):
                    adapter.capture()
            cv.VideoCapture.assert_not_called()

    def test_unambiguous_directshow_uses_correct_index_and_backend(self):
        config = dict(devices=[dict(id="a", nameKeyword="Scope A"), dict(id="b", nameKeyword="SCOPE B")])
        service = AcquisitionService(config)
        names = ["", "Integrated Scope A", "UVC Scope B", "UVC Scope A"]
        with patch.object(uvc, "dshow_camera_names", return_value=names):
            self.assertEqual(uvc.find_microscope(service.adapters["a"].config, {}), (3, names[3]))
            self.assertEqual(uvc.find_microscope(service.adapters["b"].config, {}), (2, names[2]))
            with self.assertRaisesRegex(RuntimeError, "dshow"):
                uvc.find_microscope(service.adapters["b"].config, {"backend": ["msmf"]})

    def test_device_index_change_during_open_aborts_before_read_and_releases(self):
        adapter = uvc.UvcAdapter({"nameKeyword": "Scope A"})
        names = [["Scope A", "Scope B"], ["Scope B", "Scope A"]]
        with patch.object(uvc, "dshow_camera_names", side_effect=names), patch.object(uvc, "cv2", Mock()) as cv:
            with self.assertRaisesRegex(RuntimeError, "连接发生变化"):
                adapter.capture()
            cap = cv.VideoCapture.return_value
            cap.read.assert_not_called()
            cap.release.assert_called_once()


if __name__ == "__main__":
    unittest.main()
