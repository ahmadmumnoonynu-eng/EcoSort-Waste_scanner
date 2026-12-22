"""Score the model on your own labelled photos.

Make one folder per label inside photos/ and put photos inside, then run:

    scripts/evaluate.sh

or, by hand:

    docker compose run --rm -v "${PWD}/photos:/photos" backend python evaluate.py /photos
"""

import sys
from pathlib import Path

from model import LABELS, predict

PHOTO_TYPES = (".jpg", ".jpeg", ".png", ".webp")


def main(folder):
    root = Path(folder)
    if not root.is_dir():
        print("Folder not found:", root)
        return

    total = 0
    correct = 0
    per_label = {label: [0, 0] for label in LABELS}

    for label in LABELS:
        for path in sorted((root / label).glob("*")):
            if path.suffix.lower() not in PHOTO_TYPES:
                continue
            result = predict(path.read_bytes())
            total += 1
            per_label[label][1] += 1
            if result["predicted"] == label:
                correct += 1
                per_label[label][0] += 1
            if result["needs_review"]:
                print("  flagged for review:", path.name, "->", result["predicted"])

    if total == 0:
        print("No photos found. Add folders named after the labels:", ", ".join(LABELS))
        return

    print()
    print("Photos: ", total)
    print("Correct:", correct)
    print("Accuracy:", f"{correct / total:.1%}")
    print()
    for label, (ok, n) in per_label.items():
        if n:
            print(f"  {label:15} {ok}/{n}")
    print()
    print("Look at the wrong photos too. The total alone does not explain mistakes.")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "photos")
