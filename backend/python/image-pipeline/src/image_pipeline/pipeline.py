import hashlib
import logging
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from .metadata import extract
from .people import describe_people
from .schemas import Analysis, Stage
from .vision import PROMPT_VERSION

logger = logging.getLogger(__name__)
MAX_BYTES = 20 * 1024 * 1024
MAX_PIXELS = 25_000_000


class InvalidImage(ValueError):
    pass


class Pipeline:
    def __init__(self, vision=None, metadata_backend="auto", detector=None):
        if metadata_backend not in ("auto", "pillow", "exiftool"):
            raise ValueError("Unknown metadata backend")
        self.vision = vision
        self.metadata_backend = metadata_backend
        self.detector = detector

    def analyze(self, path: Path, include_vision=True, include_people=False, describe_person_crops=False) -> Analysis:
        path = Path(path)
        if not path.is_file() or not 0 < path.stat().st_size <= MAX_BYTES:
            raise InvalidImage("Expected a nonempty image no larger than 20 MiB")
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        try:
            image = Image.open(path)
        except (OSError, UnidentifiedImageError, Image.DecompressionBombError) as exc:
            raise InvalidImage("Cannot decode image") from exc
        with image:
            if image.format not in ("JPEG", "PNG") or image.width * image.height > MAX_PIXELS:
                raise InvalidImage("Expected JPEG or PNG with at most 25 million pixels")
            try:
                image.load()
            except (OSError, ValueError) as exc:
                raise InvalidImage("Image is damaged") from exc
            metadata, context, people = None, None, None
            stages = {}
            try:
                metadata = extract(path, image, self.metadata_backend)
                stages["metadata"] = Stage(status="complete")
            except Exception:
                logger.exception("Metadata extraction failed for %s", digest)
                stages["metadata"] = Stage(status="failed", error_code="metadata_extraction_failed")
            stages["person_detection"] = Stage(status="skipped")
            stages["person_attributes"] = Stage(status="skipped")
            if include_people:
                try:
                    if self.detector is None:
                        raise RuntimeError("Person detector is not configured")
                    with ImageOps.exif_transpose(image) as oriented:
                        with oriented.convert("RGB") as rgb:
                            people = self.detector.detect(rgb)
                            stages["person_detection"] = Stage(status="complete")
                            if describe_person_crops:
                                if self.vision is None:
                                    stages["person_attributes"] = Stage(status="failed", error_code="vision_not_configured")
                                else:
                                    describe_people(people, rgb, self.vision)
                                    errors = any(p.attributes_status == "failed" for p in people.people)
                                    stages["person_attributes"] = Stage(status="failed" if errors else "complete",
                                        error_code="person_description_failed" if errors else None)
                except Exception:
                    logger.exception("Person detection failed for %s", digest)
                    stages["person_detection"] = Stage(status="failed", error_code="person_detection_failed")
            elif describe_person_crops:
                stages["person_attributes"] = Stage(status="failed", error_code="person_detection_required")
            if not include_vision:
                stages["vision"] = Stage(status="skipped")
            elif self.vision is None:
                stages["vision"] = Stage(status="failed", error_code="vision_not_configured")
            else:
                try:
                    with ImageOps.exif_transpose(image) as oriented:
                        with oriented.convert("RGB") as rgb:
                            rgb.thumbnail((1280, 1280))
                            context = self.vision.analyze(rgb)
                    stages["vision"] = Stage(status="complete")
                except Exception:
                    logger.exception("Vision analysis failed for %s", digest)
                    stages["vision"] = Stage(status="failed", error_code="vision_analysis_failed")
        failed = any(s.status == "failed" for s in stages.values())
        completed = any(s.status == "complete" for s in stages.values())
        return Analysis(
            image_sha256=digest, status=("partial" if completed else "failed") if failed else "complete",
            metadata=metadata, context=context, stages=stages,
            model_id=getattr(self.vision, "model_id", None) if include_vision else None,
            model_revision=getattr(self.vision, "revision", None) if include_vision else None,
            prompt_version=PROMPT_VERSION if include_vision and self.vision else None,
            person_detection=people,
        )
