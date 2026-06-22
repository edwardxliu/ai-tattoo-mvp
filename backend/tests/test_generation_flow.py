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


if __name__ == "__main__":
    unittest.main()
