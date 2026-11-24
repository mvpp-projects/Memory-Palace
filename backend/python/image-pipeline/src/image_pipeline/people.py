"""Person boxes in EXIF-oriented original pixels, with optional tiled inference."""
import logging
import math
import threading
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image

from .schemas import DetectedPerson, PersonDetection

logger = logging.getLogger(__name__)


def tile_boxes(width, height, size=1024, overlap=256):
    if size <= 0 or not 0 <= overlap < size:
        raise ValueError("Invalid tile size/overlap")
    def starts(length):
        last = max(0, length - size)
        return sorted(set([*range(0, last + 1, size - overlap), last]))
    return [(x, y, min(x + size, width), min(y + size, height))
            for y in starts(height) for x in starts(width)]


def merge_boxes(candidates, width, height, threshold, iou_threshold=0.5, limit=100):
    """Clip boxes and remove duplicate full-frame/tile detections using global NMS."""
    valid = []
    for box, score in candidates:
        if not all(math.isfinite(float(v)) for v in (*box, score)) or not threshold <= score <= 1:
            continue
        x1, y1, x2, y2 = box
        box = (max(0, min(width, x1)), max(0, min(height, y1)),
               max(0, min(width, x2)), max(0, min(height, y2)))
        if box[2] > box[0] and box[3] > box[1]:
            valid.append((box, score))
    def iou(a, b):
        intersection = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
        area = lambda r: (r[2] - r[0]) * (r[3] - r[1])
        union_overlap = intersection / (area(a) + area(b) - intersection)
        # Tile-edge fragments can be nested in a full-body box with a low IoU.
        # Require closely aligned horizontal centers to preserve adjacent people.
        contained = intersection / min(area(a), area(b)) >= 0.85
        aligned = abs((a[0] + a[2]) / 2 - (b[0] + b[2]) / 2) <= 0.2 * min(a[2] - a[0], b[2] - b[0])
        return 1.0 if contained and aligned else union_overlap
    kept = []
    for candidate in sorted(valid, key=lambda item: item[1], reverse=True):
        if all(iou(candidate[0], previous[0]) <= iou_threshold for previous in kept):
            kept.append(candidate)
    return kept[:limit], len(kept) > limit


class PersonDetector:
    model_id = "torchvision/fasterrcnn_resnet50_fpn_v2"
    revision = "COCO_V1"

    def __init__(self, allow_download=False, tiled=False, threshold=0.5, device="cuda:0"):
        if not 0 < threshold <= 1:
            raise ValueError("Person threshold must be greater than 0 and at most 1")
        self.allow_download, self.tiled, self.threshold, self.device = allow_download, tiled, threshold, device
        self.model = None
        self.lock = threading.Lock()

    @property
    def loaded(self):
        return self.model is not None

    def detect(self, image):
        import torch
        from torchvision.models.detection import FasterRCNN_ResNet50_FPN_V2_Weights, fasterrcnn_resnet50_fpn_v2
        from torchvision.transforms.functional import to_tensor

        with self.lock:
            if self.model is None:
                weights = FasterRCNN_ResNet50_FPN_V2_Weights.COCO_V1
                checkpoint = Path(torch.hub.get_dir()) / "checkpoints" / Path(urlparse(weights.url).path).name
                if not checkpoint.is_file() and not self.allow_download:
                    raise RuntimeError("Detector weights are not cached. Run once with --people --allow-download.")
                self.model = fasterrcnn_resnet50_fpn_v2(weights=weights, box_score_thresh=self.threshold).to(self.device).eval()
            width, height = image.size
            regions = [(0, 0, width, height)]
            if self.tiled:
                regions += [r for r in tile_boxes(width, height) if r != regions[0]]
            candidates = []
            with torch.inference_mode():
                for left, top, right, bottom in regions:
                    with image.crop((left, top, right, bottom)) as crop:
                        tensor = to_tensor(crop).to(self.device)
                        prediction = self.model([tensor])[0]
                        selected = (prediction["labels"] == 1) & (prediction["scores"] >= self.threshold)
                        boxes = prediction["boxes"][selected].cpu().tolist()
                        scores = prediction["scores"][selected].cpu().tolist()
                        candidates.extend(((x1 + left, y1 + top, x2 + left, y2 + top), score)
                                          for (x1, y1, x2, y2), score in zip(boxes, scores))
                        del prediction, tensor, selected
            merged, truncated = merge_boxes(candidates, width, height, self.threshold)
            return PersonDetection(
                detector=self.model_id, weights=self.revision, image_width=width, image_height=height,
                score_threshold=self.threshold, nms_iou_threshold=0.5, tiled=self.tiled,
                detected_count=len(merged), truncated=truncated,
                people=[DetectedPerson(person_id=f"person_{i + 1}", box_xyxy=box, detection_score=score)
                        for i, (box, score) in enumerate(merged)],
            )


def describe_people(result, image, vision, max_descriptions=20):
    """Describe crops, enlarging small inputs with ordinary bicubic interpolation."""
    attempted = 0
    for person in result.people:
        x1, y1, x2, y2 = person.box_xyxy
        if attempted >= max_descriptions:
            person.attributes_reason = "description_limit"
            continue
        attempted += 1
        try:
            with image.crop((math.floor(x1), math.floor(y1), math.ceil(x2), math.ceil(y2))) as crop:
                source_size = crop.size
                scale = 4 if crop.width < 32 or crop.height < 64 else 1
                scale = min(scale, 768 / max(crop.size))
                size = tuple(max(1, round(dimension * scale)) for dimension in crop.size)
                with crop.resize(size, Image.Resampling.BICUBIC) as prepared:
                    person.attributes = vision.describe_person(prepared, source_size=source_size)
            person.attributes_status = "complete"
        except Exception:
            logger.exception("Person description failed for %s", person.person_id)
            person.attributes_status = "failed"
            person.attributes_reason = "description_failed"
    result.attributes_model_id = getattr(vision, "model_id", None)
    result.attributes_model_revision = getattr(vision, "revision", None)
    result.attributes_prompt_version = "3"
