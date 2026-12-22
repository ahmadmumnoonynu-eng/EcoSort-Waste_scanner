"""Checks for the photo preparation and the model output.

Run inside the backend folder with:  python -m unittest discover -s tests -v
"""

import unittest
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

import main
from model import LABELS, MAX_BYTES, BadImage, load_image, needs_review, predict, to_tensor

client = TestClient(main.app)


def jpeg(width=300, height=300):
    buffer = BytesIO()
    Image.new("RGB", (width, height), (120, 120, 120)).save(buffer, "JPEG")
    return buffer.getvalue()


class ImageTest(unittest.TestCase):
    def test_reads_a_photo(self):
        image = load_image(jpeg())
        self.assertEqual(image.size, (300, 300))
        self.assertEqual(image.mode, "RGB")

    def test_rejects_text(self):
        with self.assertRaises(BadImage):
            load_image(b"this is not a photo")

    def test_rejects_tiny_photo(self):
        with self.assertRaises(BadImage):
            load_image(jpeg(20, 20))

    def test_rejects_big_file(self):
        with self.assertRaises(BadImage):
            load_image(b"0" * (MAX_BYTES + 1))


class ModelTest(unittest.TestCase):
    def test_tensor_is_224_and_scaled(self):
        tensor = to_tensor(load_image(jpeg()))
        self.assertEqual(tensor.shape, (224, 224, 3))
        self.assertGreaterEqual(float(tensor.min()), -1)
        self.assertLessEqual(float(tensor.max()), 1)

    def test_prediction_has_three_candidates(self):
        result = predict(jpeg())
        self.assertIn(result["predicted"], LABELS)
        self.assertEqual(len(result["top3"]), 3)
        scores = [item["score"] for item in result["top3"]]
        self.assertEqual(scores, sorted(scores, reverse=True))

    def test_review_rule(self):
        self.assertTrue(needs_review("other", 0.95))
        self.assertTrue(needs_review("paper", 0.50))
        self.assertFalse(needs_review("paper", 0.80))


class ApiTest(unittest.TestCase):
    """These need the database, so start the stack first."""

    def test_health(self):
        response = client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")

    def test_rejects_text_upload(self):
        files = {"file": ("notes.txt", b"hello", "text/plain")}
        response = client.post("/api/scans", files=files)
        self.assertEqual(response.status_code, 400)

    def test_scan_review_and_delete(self):
        photo = Path(__file__).with_name("can.jpg").read_bytes()
        created = client.post("/api/scans", files={"file": ("can.jpg", photo, "image/jpeg")})
        self.assertEqual(created.status_code, 201)
        scan = created.json()
        self.assertIn(scan["predicted"], LABELS)

        reviewed = client.patch("/api/scans/%s" % scan["id"], json={"feedback": "glass"})
        self.assertEqual(reviewed.json()["feedback"], "glass")

        self.assertEqual(client.delete("/api/scans/%s" % scan["id"]).status_code, 204)
        self.assertEqual(client.get("/api/scans/%s" % scan["id"]).status_code, 404)


if __name__ == "__main__":
    unittest.main()
