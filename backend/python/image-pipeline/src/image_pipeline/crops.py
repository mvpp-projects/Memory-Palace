"""Export existing detector results without running models again."""
import argparse
import hashlib
import html
import math
from pathlib import Path

from PIL import Image, ImageOps

from .schemas import Analysis


def export_crops(image_path: Path, analysis: Analysis, output: Path) -> Path:
    detection = analysis.person_detection
    if detection is None:
        raise ValueError("Analysis has no person detection result")
    with image_path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != analysis.image_sha256:
            raise ValueError("Image does not match the analysis image hash")
    # A new directory avoids stale crops and accidental replacement of user files.
    output.mkdir(parents=True, exist_ok=False)
    cards = []
    with Image.open(image_path) as original, ImageOps.exif_transpose(original) as oriented:
        if oriented.size != (detection.image_width, detection.image_height):
            raise ValueError("Oriented image dimensions do not match the detections")
        with oriented.convert("RGB") as image:
            for index, person in enumerate(detection.people, 1):
                x1, y1, x2, y2 = person.box_xyxy
                if not all(math.isfinite(v) for v in (x1, y1, x2, y2)):
                    raise ValueError("Non-finite crop coordinates")
                box = (max(0, math.floor(x1)), max(0, math.floor(y1)),
                       min(image.width, math.ceil(x2)), min(image.height, math.ceil(y2)))
                if box[2] <= box[0] or box[3] <= box[1]:
                    raise ValueError("Empty or out-of-bounds crop")
                filename = f"person_{index:03d}.png"
                with image.crop(box) as crop:
                    crop.save(output / filename)
                    width, height = crop.size
                label = html.escape(person.person_id)
                reason = html.escape(person.attributes_reason or person.attributes_status)
                cards.append(f'<article><h2>{label}</h2><a href="{filename}"><img src="{filename}" '
                             f'alt="{label}" height="300"></a><p>{width} × {height} source pixels</p>'
                             f'<p>Detection score: {person.detection_score:.4f}</p><p>{reason}</p></article>')
    page = output / "index.html"
    page.write_text('<!doctype html><html lang="en"><meta charset="utf-8"><title>Person crops</title>'
        '<style>body{font:16px system-ui;background:#f4f4f4;padding:24px;color:#222}'
        'main{display:flex;flex-wrap:wrap;gap:20px}article{background:white;padding:16px;border-radius:8px}'
        'img{image-rendering:pixelated;max-width:600px;object-fit:contain}h2{font-size:18px}</style>'
        '<h1>Detected person crops</h1><p>Previews are enlarged for inspection; no detail has been added. '
        'Click a preview to open the original-resolution PNG.</p><main>'
        + (''.join(cards) or '<p>No people detected.</p>') + '</main></html>', encoding="utf-8")
    return page


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("analysis", type=Path)
    parser.add_argument("output", type=Path, help="New directory for PNG crops and an HTML gallery")
    args = parser.parse_args()
    try:
        # Windows PowerShell redirection may write UTF-16; bytes lets Pydantic detect encoding poorly,
        # so explicitly decode the BOM before parsing JSON.
        raw = args.analysis.read_bytes()
        encoding = "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
        analysis = Analysis.model_validate_json(raw.decode(encoding))
        print(export_crops(args.image, analysis, args.output).resolve())
    except (OSError, ValueError) as exc:
        parser.exit(2, f"{exc}\n")


if __name__ == "__main__":
    main()
