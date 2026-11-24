import argparse
import logging
from pathlib import Path

from .pipeline import InvalidImage, Pipeline
from .vision import QwenVision
from .people import PersonDetector
from .crops import export_crops


def main():
    parser = argparse.ArgumentParser(description="Extract metadata and optional local visual context as JSON")
    parser.add_argument("image", type=Path)
    parser.add_argument("--vision", action="store_true", help="Enable local Qwen inference (requires CUDA and cached weights)")
    parser.add_argument("--people", action="store_true", help="Detect people with dedicated bounding boxes")
    parser.add_argument("--people-tiles", action="store_true", help="Add overlapping tiles for small/distant people")
    parser.add_argument("--person-threshold", type=float, default=0.5)
    parser.add_argument("--describe-people", action="store_true", help="Describe usable person crops with Qwen")
    parser.add_argument("--save-person-crops", type=Path, help="New output directory for person PNGs and a gallery")
    parser.add_argument("--allow-download", action="store_true", help="Allow fetching model weights from Hugging Face")
    parser.add_argument("--model", default="Qwen/Qwen3-VL-8B-Instruct")
    parser.add_argument("--revision", default="main")
    parser.add_argument("--metadata-backend", choices=["auto", "pillow", "exiftool"], default="auto")
    args = parser.parse_args()
    if (args.describe_people or args.people_tiles) and not args.people:
        parser.error("--describe-people and --people-tiles require --people")
    if args.save_person_crops and not args.people:
        parser.error("--save-person-crops requires --people")
    if args.save_person_crops and args.save_person_crops.exists():
        parser.error("Crop output directory already exists; choose a new directory")
    if not 0 < args.person_threshold <= 1:
        parser.error("--person-threshold must be greater than 0 and at most 1")
    logging.basicConfig(level=logging.INFO)
    vision = QwenVision(args.model, args.revision, not args.allow_download) if args.vision or args.describe_people else None
    detector = PersonDetector(args.allow_download, args.people_tiles, args.person_threshold) if args.people else None
    try:
        result = Pipeline(vision, args.metadata_backend, detector).analyze(args.image, args.vision, args.people, args.describe_people)
        if args.save_person_crops and result.person_detection is not None:
            gallery = export_crops(args.image, result, args.save_person_crops)
            logging.info("Person crop gallery: %s", gallery.resolve())
    except (InvalidImage, OSError) as exc:
        parser.exit(2, f"{exc}\n")
    print(result.model_dump_json(indent=2))
    raise SystemExit(0 if result.status == "complete" else 1)


if __name__ == "__main__":
    main()
