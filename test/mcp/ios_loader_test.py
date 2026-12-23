"""Run with python3 -m unittest discover -s test/mcp -p '*_test.py'."""
import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import MagicMock, patch

sys.modules.setdefault("lldb", types.SimpleNamespace(
    eStateCrashed=8, eStateDetached=9, eStateExited=10))
spec = importlib.util.spec_from_file_location(
    "meu_loader", Path(__file__).parents[2] / "src/server/ios/loader/load_mobile_easy_use.py")
loader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(loader)


class DlopenCompletionTest(unittest.TestCase):
    def test_image_timeouts_respect_caller_limit(self):
        for image_name, requested, expected in [
            ("MobileEasyUseRuntime.dylib", 90, 60),
            ("MobileEasyUseRuntime.dylib", 30, 30),
            ("MobileEasyUse.dylib", 90, 10),
            ("MobileEasyUse.dylib", 5, 5),
        ]:
            with self.subTest(image=image_name, requested=requested):
                target = MagicMock()
                target.GetTriple.return_value = 'x86_64-apple-ios'
                value = target.EvaluateExpression.return_value
                value.GetError.return_value.Fail.return_value = False
                value.GetError.return_value.GetCString.return_value = None
                value.GetValue.return_value = "0x1234"
                value.GetValueAsUnsigned.return_value = 0x1234
                with patch.object(loader, "expression_options") as options, \
                        patch.object(loader, "evaluate_dlopen", return_value=value), \
                        patch.object(loader, "wait_for_inferior_call_stop") as wait:
                    loader.load_image_with_sbtarget(target, "/App/" + image_name, requested, 0x1234)
                    options.assert_called_once_with(expected)
                    wait.assert_called_once_with(
                        target.GetProcess(), target.GetProcess().GetStopID(True),
                        expected, "direct dlopen")

    def test_expression_failure_is_not_masked_by_mapped_images(self):
        target = MagicMock()
        target.GetTriple.return_value = 'x86_64-apple-ios'
        value = target.EvaluateExpression.return_value
        value.GetError.return_value.Fail.return_value = True
        value.GetError.return_value.GetCString.return_value = "interrupted: SIGSTOP"
        value.GetValue.return_value = None
        with patch.object(loader, "expression_options"), \
                patch.object(loader, "evaluate_dlopen", return_value=value), \
                patch.object(loader, "loaded_image_state", return_value=("already-loaded", {})):
            with self.assertRaisesRegex(loader.LoaderError, "interrupted: SIGSTOP"):
                loader.load_image_with_sbtarget(target, "/App/Runtime.dylib", 10, 0x1234)


if __name__ == "__main__":
    unittest.main()
