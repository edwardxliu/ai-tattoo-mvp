import base64
import importlib
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


os.environ.setdefault("OPENAI_API_KEY", "test-key")
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

main = importlib.import_module("main")


PNG_BYTES = base64.b64encode(b"fake-png").decode("ascii")


class FakeImages:
    def __init__(self):
        self.calls = []

    def generate(self, **kwargs):
        self.calls.append({"method": "generate", **kwargs})
        return SimpleNamespace(data=[SimpleNamespace(b64_json=PNG_BYTES)])

    def edit(self, **kwargs):
        image_paths = [getattr(image, "name", "") for image in kwargs.get("image", [])]
        self.calls.append({"method": "edit", "image_paths": image_paths, **kwargs})
        return SimpleNamespace(data=[SimpleNamespace(b64_json=PNG_BYTES)])


class FakeClient:
    def __init__(self):
        self.images = FakeImages()


def sample_answers():
    return {
        "narrative": "A quiet personal reset after a hard year",
        "symbol": "Moon and thread",
        "emotions": "Peace, Rebirth",
        "energy": "Minimal & fine-line",
        "themes": "",
        "styles": "",
        "placement": "Forearm",
        "includeAvoid": "Avoid heavy shading",
        "mantra": "Keep becoming",
        "extra": "",
    }


class GenerationFlowTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.output_dir = Path(self.temp_dir.name)
        self.fake_client = FakeClient()

        patches = [
            patch.object(main, "OUTPUT_DIR", self.output_dir),
            patch.object(main, "client", self.fake_client),
            patch.object(
                main,
                "create_design_brief",
                return_value={
                    "story": "A quiet reset represented by moon and thread.",
                    "symbols": ["moon", "thread"],
                    "emotionalTone": ["peace", "rebirth"],
                    "energy": ["minimal", "fine-line"],
                    "styleDirection": [],
                    "placement": "Forearm",
                    "mantra": "Keep becoming",
                    "compositionAdvice": "Use a vertical forearm composition.",
                },
            ),
        ]
        self.patchers = patches
        for patcher in self.patchers:
            patcher.start()

    def tearDown(self):
        for patcher in reversed(self.patchers):
            patcher.stop()
        self.temp_dir.cleanup()

    def test_generate_creates_flash_then_mockup_from_flash_reference(self):
        response = main.generate_tattoo(
            main.GenerateRequest(answers=sample_answers(), refinement_note="Make it very minimal")
        )

        calls = self.fake_client.images.calls
        self.assertEqual([call["method"] for call in calls], ["generate", "edit"])
        self.assertIn("generation_id", response)
        self.assertEqual(response["version"], 1)
        self.assertTrue(response["flash_image_url"].endswith(".png"))
        self.assertTrue(response["mockup_image_url"].endswith(".png"))
        self.assertEqual(len(calls[1]["image_paths"]), 1)
        self.assertIn("flash_", Path(calls[1]["image_paths"][0]).name)

        manifest_path = self.output_dir / f'{response["generation_id"]}.json'
        self.assertTrue(manifest_path.exists())

    def test_book_preview_and_revision_skip_generic_mockup(self):
        result = main.generate_tattoo(main.GenerateRequest(answers=sample_answers(), include_mockup=False))
        self.assertIsNone(result["mockup_image_url"])
        with patch.object(main, "create_design_brief", return_value={"story": "A lighter interpretation."}):
            revised = main.revise_tattoo(main.ReviseRequest(generation_id=result["generation_id"], answers=sample_answers(), revision_note="Lighter"))
        self.assertEqual(revised["design_summary"]["story"], "A lighter interpretation.")
        self.assertEqual([c["method"] for c in self.fake_client.images.calls], ["generate", "edit"])
        self.assertEqual(revised["version"], 2)
        self.assertIsNone(revised["mockup_image_url"])

    def test_revise_uses_current_flash_and_returns_version_two(self):
        first = main.generate_tattoo(main.GenerateRequest(answers=sample_answers(), refinement_note=""))
        self.fake_client.images.calls.clear()

        revised = main.revise_tattoo(
            main.ReviseRequest(
                generation_id=first["generation_id"],
                answers=sample_answers(),
                revision_note="Make the moon smaller and the thread more delicate",
            )
        )

        calls = self.fake_client.images.calls
        self.assertEqual([call["method"] for call in calls], ["edit", "edit"])
        self.assertEqual(revised["generation_id"], first["generation_id"])
        self.assertEqual(revised["version"], 2)
        self.assertIn("flash_", Path(calls[0]["image_paths"][0]).name)
        self.assertIn("flash_", Path(calls[1]["image_paths"][0]).name)
        self.assertNotEqual(revised["flash_image_url"], first["flash_image_url"])

    def test_flash_prompt_defaults_to_minimal_fine_line_style(self):
        prompt = main.build_flash_prompt(sample_answers(), {
            "story": "A quiet reset.",
            "symbols": ["moon"],
            "emotionalTone": ["peace"],
            "energy": [],
            "styleDirection": [],
            "placement": "Forearm",
            "mantra": "Keep becoming",
            "compositionAdvice": "Use a vertical composition.",
        }, "1024x1536", "")

        self.assertIn("minimal", prompt.lower())
        self.assertIn("fine-line", prompt.lower())
        self.assertIn("avoid heavy shading", prompt.lower())

    def test_public_base_url_rejects_literal_env_code(self):
        with self.assertRaisesRegex(RuntimeError, "API_PUBLIC_BASE_URL"):
            main.normalize_api_public_base_url('os.getenv("API_PUBLIC_BASE_URL", "http://127.0.0.1:8000")')

    def test_output_url_uses_clean_absolute_base_url(self):
        with patch.object(main, "API_PUBLIC_BASE_URL", "http://127.0.0.1:8000"):
            self.assertEqual(
                main.output_url("flash_test.png"),
                "http://127.0.0.1:8000/outputs/flash_test.png",
            )

    def test_image_method_filters_kwargs_not_supported_by_installed_sdk(self):
        captured = {}

        def legacy_generate(*, model, prompt, size, quality, n):
            captured.update({
                "model": model,
                "prompt": prompt,
                "size": size,
                "quality": quality,
                "n": n,
            })
            return SimpleNamespace(data=[SimpleNamespace(b64_json=PNG_BYTES)])

        response = main.call_image_method(
            legacy_generate,
            {
                "model": "gpt-image-2",
                "prompt": "test",
                "size": "1024x1024",
                "quality": "low",
                "n": 1,
                "output_format": "png",
                "background": "opaque",
            },
        )

        self.assertEqual(response.data[0].b64_json, PNG_BYTES)
        self.assertNotIn("output_format", captured)
        self.assertNotIn("background", captured)

    def test_generate_image_does_not_send_response_format_to_images_api(self):
        main.generate_image_to_local("minimal moon tattoo", "1024x1024", "flash")

        call = self.fake_client.images.calls[0]
        self.assertEqual(call["method"], "generate")
        self.assertNotIn("response_format", call)

    def test_image_method_retries_without_api_rejected_unknown_param(self):
        calls = []

        def api_method(**kwargs):
            calls.append(dict(kwargs))
            if "response_format" in kwargs:
                raise RuntimeError(
                    "Error code: 400 - {'error': {'message': \"Unknown parameter: 'response_format'.\", "
                    "'type': 'invalid_request_error', 'param': 'response_format', 'code': 'unknown_parameter'}}"
                )
            return SimpleNamespace(data=[SimpleNamespace(b64_json=PNG_BYTES)])

        response = main.call_image_method(
            api_method,
            {
                "model": "gpt-image-2",
                "prompt": "test",
                "size": "1024x1024",
                "quality": "low",
                "n": 1,
                "response_format": "b64_json",
            },
        )

        self.assertEqual(response.data[0].b64_json, PNG_BYTES)
        self.assertEqual(len(calls), 2)
        self.assertIn("response_format", calls[0])
        self.assertNotIn("response_format", calls[1])


if __name__ == "__main__":
    unittest.main()
