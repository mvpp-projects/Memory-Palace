from PIL import Image
from fastapi.testclient import TestClient

from image_pipeline.api import create_app
from image_pipeline.people import merge_boxes, tile_boxes, describe_people
from image_pipeline.pipeline import Pipeline
from image_pipeline.schemas import DetectedPerson, PersonDetection, PersonAttributes


def result(width=400, height=300, boxes=None):
    boxes = boxes if boxes is not None else [(10, 10, 60, 150)]
    return PersonDetection(detector="fake", weights="test", image_width=width, image_height=height,
        score_threshold=0.5, nms_iou_threshold=0.5, tiled=False, detected_count=len(boxes), truncated=False,
        people=[DetectedPerson(person_id=f"person_{i}", box_xyxy=b, detection_score=0.9) for i, b in enumerate(boxes)])


def test_merge_clips_filters_and_suppresses_duplicates():
    boxes, truncated = merge_boxes([
        ((-1, 0, 50, 100), .9), ((0, 0, 50, 100), .8),
        ((80, 0, 150, 100), .7), ((1, 1, 0, 0), .9),
        ((0, 0, 10, 10), .2), ((float("nan"), 0, 4, 4), .9),
    ], 100, 100, .5)
    assert boxes == [((0, 0, 50, 100), .9), ((80, 0, 100, 100), .7)]
    assert not truncated
    assert merge_boxes(boxes, 100, 100, .5, limit=1)[1]


def test_tiles_cover_edges_without_duplicate_regions():
    boxes = tile_boxes(4096, 3072)
    assert len(set(boxes)) == len(boxes)
    assert boxes[0] == (0, 0, 1024, 1024)
    assert boxes[-1][2:] == (4096, 3072)
    assert tile_boxes(100, 80) == [(0, 0, 100, 80)]


def test_merge_removes_aligned_fragments_but_preserves_neighbor():
    boxes, _ = merge_boxes([
        ((10, 0, 50, 200), .99),
        ((15, 80, 45, 140), .9),
        ((40, 30, 65, 150), .85),
    ], 300, 300, .5)
    assert len(boxes) == 2
    assert boxes[1][0] == (40, 30, 65, 150)


def test_person_attributes_resize_tiny_and_limit_calls():
    class Vision:
        def describe_person(self, crop, source_size=None):
            assert source_size == (20, 30)
            assert crop.size == (80, 120)
            return PersonAttributes(clothing=None, accessories=[], posture=None, activity=None,
                apparent_build=None, visibility="unclear", uncertainties=["blur"])
    people = result(boxes=[(0, 0, 20, 30), (10, 10, 60, 150), (100, 10, 150, 150)])
    with Image.new("RGB", (400, 300)) as image:
        describe_people(people, image, Vision(), max_descriptions=1)
    assert people.people[0].attributes_status == "complete"
    assert people.people[0].attributes_reason is None
    assert people.people[0].height_cm is None
    assert people.people[1].attributes_reason == "description_limit"
    assert people.people[2].attributes_reason == "description_limit"


def test_detector_receives_original_oriented_image_and_survives_description_failure(tmp_path):
    class Detector:
        def detect(self, image):
            assert image.size == (300, 400)
            return result(300, 400)
    class BrokenVision:
        def describe_person(self, crop, source_size=None):
            raise RuntimeError("bad JSON")
    path = tmp_path / "photo.jpg"
    exif = Image.Exif()
    exif[274] = 6
    with Image.new("RGB", (400, 300)) as image:
        image.save(path, exif=exif)
    output = Pipeline(BrokenVision(), "pillow", Detector()).analyze(path, False, True, True)
    assert output.status == "partial"
    assert output.person_detection.detected_count == 1
    assert output.stages["person_detection"].status == "complete"
    assert output.stages["person_attributes"].status == "failed"
    assert output.metadata.width == 400


def test_api_person_detection_and_disabled_stage(tmp_path):
    class Detector:
        def detect(self, image):
            return result(*image.size, boxes=[])
    path = tmp_path / "photo.jpg"
    with Image.new("RGB", (400, 300)) as image:
        image.save(path)
    with TestClient(create_app(Pipeline(detector=Detector()))) as client:
        response = client.post("/v1/analyze?include_vision=false&include_people=true", content=path.read_bytes())
        assert response.json()["person_detection"]["detected_count"] == 0
        assert response.json()["status"] == "complete"
    output = Pipeline().analyze(path, False, True)
    assert output.status == "partial"
    assert output.person_detection is None
    assert output.stages["person_detection"].status == "failed"
