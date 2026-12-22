"""Load the waste photo model and turn a photo into a material guess."""

from io import BytesIO
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

LABELS = ["can", "glass", "organic", "other", "paper", "plastic_bottle", "plastic_other"]
REVIEW_SCORE = 0.7
MAX_BYTES = 8 * 1024 * 1024
MODEL_FILE = Path(__file__).parent / "models" / "iany-waste-v1.onnx"

_session = None


class BadImage(Exception):
    """The uploaded file cannot be used as a photo."""


def load_image(data):
    if not data:
        raise BadImage("The file is empty.")
    if len(data) > MAX_BYTES:
        raise BadImage("Please use a photo smaller than 8 MB.")
    try:
        image = Image.open(BytesIO(data))
        if image.format not in ("JPEG", "PNG", "WEBP"):
            raise BadImage("Only JPEG, PNG and WebP photos work.")
        if min(image.size) < 32:
            raise BadImage("The photo is too small.")
        if image.width * image.height > 24_000_000:
            raise BadImage("The photo is too large.")
        image = ImageOps.exif_transpose(image)
    except BadImage:
        raise
    except Exception:
        raise BadImage("This file is not a photo we can read.")
    if image.mode in ("RGBA", "LA", "P"):
        image = image.convert("RGBA")
        flat = Image.new("RGB", image.size, "white")
        flat.paste(image, mask=image.split()[-1])
        return flat
    return image.convert("RGB")


def to_tensor(image):
    """Centre crop to 224x224 and scale each colour to -1..1."""
    square = ImageOps.fit(image, (224, 224))
    pixels = np.asarray(square, dtype=np.float32)
    return pixels / 127.5 - 1.0


def session():
    global _session
    if _session is None:
        _session = ort.InferenceSession(str(MODEL_FILE), providers=["CPUExecutionProvider"])
    return _session


def needs_review(predicted, score):
    return predicted == "other" or score < REVIEW_SCORE


def predict(data):
    tensor = to_tensor(load_image(data))[None, ...]
    model = session()
    scores = model.run(None, {model.get_inputs()[0].name: tensor})[0][0]
    if len(scores) != len(LABELS):
        raise RuntimeError("The model returned an unexpected number of scores.")
    order = np.argsort(scores)[::-1]
    top3 = [{"label": LABELS[i], "score": round(float(scores[i]), 4)} for i in order[:3]]
    best = top3[0]
    return {
        "predicted": best["label"],
        "score": best["score"],
        "top3": top3,
        "needs_review": needs_review(best["label"], best["score"]),
    }
