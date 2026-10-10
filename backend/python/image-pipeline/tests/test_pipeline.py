import json
import subprocess
import threading

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from image_pipeline.api import create_app
from image_pipeline.metadata import normalize
from image_pipeline.pipeline import InvalidImage, Pipeline
from image_pipeline.schemas import Context
from image_pipeline.vision import parse_context


def photo(path, exif=None):
    with Image.new("RGB", (80, 40), "blue") as image:
        image.save(path, "JPEG", exif=exif or Image.Exif())
    return path


def metadata(tags):
    return normalize(tags, width=80, height=40, format="JPEG", extractor="test")


def test_capture_time_without_offset_is_not_assumed_utc():
    result = metadata({"DateTimeOriginal": "2024:01:02 03:04:05"})
    assert result.captured_at_local == "2024-01-02T03:04:05"
    assert result.captured_at_utc is None
    assert result.warnings


def test_phone_details_from_real_exif(tmp_path):
    exif = Image.Exif()
    exif[271] = "motorola"
    exif[272] = "motorola edge 60 pro"
    exif[305] = "Camera software 1.0"
    exif[34665] = {42035: "Example lens maker", 42036: "Wide camera"}
    result = Pipeline(metadata_backend="pillow").analyze(photo(tmp_path / "original", exif), False)
    assert result.metadata.camera_make == "motorola"
    assert result.metadata.camera_model == "motorola edge 60 pro"
    assert result.metadata.software == "Camera software 1.0"
    assert result.metadata.lens_make == "Example lens maker"
    assert result.metadata.lens_model == "Wide camera"
    assert result.schema_version == "1.5"


def test_capture_time_offset_and_subseconds():
    result = metadata({"DateTimeOriginal": "2024:01:02 03:04:05", "OffsetTimeOriginal": "+05:30", "SubSecTimeOriginal": "123"})
    assert result.captured_at_utc == "2024-01-01T21:34:05.123000+00:00"


@pytest.mark.parametrize("offset", ["+05:99", "+99:00", "bad"])
def test_invalid_offset_does_not_invent_utc(offset):
    assert metadata({"DateTimeOriginal": "2024:01:02 03:04:05", "OffsetTimeOriginal": offset}).captured_at_utc is None


def test_bad_gps_and_zero_coordinates():
    assert metadata({"GPSLatitude": 0, "GPSLongitude": 0}).location.latitude == 0
    assert metadata({"GPSLatitude": 99, "GPSLongitude": 0}).location is None
    assert metadata({"GPSLatitude": "nan", "GPSLongitude": 0}).location is None


def test_real_jpeg_exif_and_southern_western_gps(tmp_path):
    exif = Image.Exif()
    exif[34665] = {36867: "2024:01:02 03:04:05", 36881: "-03:00"}
    exif[34853] = {1: "S", 2: (23, 30, 0), 3: "W", 4: (46, 30, 0)}
    result = Pipeline(metadata_backend="pillow").analyze(photo(tmp_path / "original", exif), False)
    assert result.status == "complete"
    assert result.metadata.location.latitude == -23.5
    assert result.metadata.location.longitude == -46.5
    assert result.metadata.captured_at_utc == "2024-01-02T06:04:05+00:00"


def test_no_exif_is_success_and_hash_is_stable(tmp_path):
    path = photo(tmp_path / "original")
    pipeline = Pipeline(metadata_backend="pillow")
    first = pipeline.analyze(path, False)
    assert first.status == "complete"
    assert first.metadata.location is None
    assert first.metadata.captured_at_local is None
    assert first.image_sha256 == pipeline.analyze(path, False).image_sha256
    assert first.stages["vision"].status == "skipped"


def test_model_failure_preserves_metadata(tmp_path):
    class BrokenVision:
        def analyze(self, image):
            raise RuntimeError("GPU unavailable")
    result = Pipeline(BrokenVision(), "pillow").analyze(photo(tmp_path / "original"))
    assert result.status == "partial"
    assert result.metadata.width == 80
    assert result.stages["vision"].error_code == "vision_analysis_failed"


def test_orientation_applied_to_model_input(tmp_path):
    class Vision:
        def analyze(self, image):
            assert image.size == (40, 80)
            return parse_context(json.dumps(context_data()))
    exif = Image.Exif()
    exif[274] = 6
    result = Pipeline(Vision(), "pillow").analyze(photo(tmp_path / "original", exif))
    assert result.status == "complete"
    assert result.metadata.width == 80


def context_data():
    return dict(caption="A blue image", scene=None, setting="unknown", objects=[], activities=[],
                visible_text=[], people=[], suggested_categories=[], uncertainties=[])


def test_context_validation_accepts_free_form_categories():
    data = context_data()
    assert isinstance(parse_context("```json\n" + json.dumps(data) + "\n```"), Context)
    data["suggested_categories"] = ["  street photography  ", "graduation ceremony", "family"]
    assert parse_context(json.dumps(data)).suggested_categories == [
        "street photography", "graduation ceremony", "family"]
    assert "enum" not in Context.model_json_schema()["properties"]["suggested_categories"]["items"]


@pytest.mark.parametrize("category", ["", "   ", "x" * 33, 123])
def test_context_validation_rejects_invalid_category_labels(category):
    data = context_data()
    data["suggested_categories"] = [category]
    with pytest.raises(ValueError):
        parse_context(json.dumps(data))


def test_context_validation_rejects_invented_fields_and_incomplete_output():
    data = context_data()
    data["invented"] = True
    with pytest.raises(ValueError):
        parse_context(json.dumps(data))
    with pytest.raises(ValueError):
        parse_context('{"caption": "unfinished"}')


def test_invalid_image_and_api(tmp_path):
    invalid = tmp_path / "invalid"
    invalid.write_text("not an image")
    with pytest.raises(InvalidImage):
        Pipeline().analyze(invalid)
    with TestClient(create_app(Pipeline(metadata_backend="pillow"))) as client:
        assert client.get("/health").json()["vision_enabled"] is False
        assert client.post("/v1/analyze", content=b"bad").status_code == 422
        image = photo(tmp_path / "original").read_bytes()
        response = client.post("/v1/analyze?include_vision=false", content=image)
        assert response.status_code == 200
        assert response.json()["status"] == "complete"
        assert client.post("/v1/analyze", content=image).json()["status"] == "partial"


def test_busy_api_rejects_concurrent_work(tmp_path):
    entered, release = threading.Event(), threading.Event()
    class BlockingVision:
        def analyze(self, image):
            entered.set()
            assert release.wait(5)
            return Context(**context_data())
    image = photo(tmp_path / "original").read_bytes()
    with TestClient(create_app(Pipeline(BlockingVision(), "pillow"))) as client:
        responses = []
        worker = threading.Thread(target=lambda: responses.append(client.post("/v1/analyze", content=image)))
        worker.start()
        try:
            assert entered.wait(5)
            response = client.post("/v1/analyze", content=image)
            assert response.status_code == 503
            assert response.headers["Retry-After"] == "5"
        finally:
            release.set()
            worker.join(5)
        assert responses[0].json()["status"] == "complete"


def test_oversized_request_releases_gate(monkeypatch):
    monkeypatch.setattr("image_pipeline.api.MAX_BYTES", 10)
    with TestClient(create_app(Pipeline())) as client:
        assert client.post("/v1/analyze", content=b"x" * 11).status_code == 413
        assert client.post("/v1/analyze", content=b"bad").status_code == 422


def test_exiftool_adapter_and_fallback(tmp_path, monkeypatch):
    path = photo(tmp_path / "original")
    monkeypatch.setattr("image_pipeline.metadata.shutil.which", lambda _: "exiftool")
    def run(command, **kwargs):
        assert command[-1] == str(path.resolve())
        assert all(tag in command for tag in ("-Software", "-LensMake", "-LensModel"))
        assert kwargs["timeout"] == 20
        return subprocess.CompletedProcess(command, 0, json.dumps([{
            "GPSLatitude": -23.5, "GPSLongitude": -46.5,
            "DateTimeOriginal": "2024:01:02 03:04:05", "OffsetTimeOriginal": "+05:30",
            "Make": "motorola", "Model": "motorola edge 60 pro", "Software": "Camera software 1.0",
            "LensMake": "Example lens maker", "LensModel": "Wide camera",
        }]))
    monkeypatch.setattr("image_pipeline.metadata.subprocess.run", run)
    result = Pipeline(metadata_backend="exiftool").analyze(path, False)
    assert result.metadata.extractor == "exiftool"
    assert result.metadata.location.latitude == -23.5
    assert result.metadata.software == "Camera software 1.0"
    assert result.metadata.lens_model == "Wide camera"
    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired("exiftool", 20)
    monkeypatch.setattr("image_pipeline.metadata.subprocess.run", timeout)
    fallback = Pipeline(metadata_backend="auto").analyze(path, False)
    assert fallback.metadata.extractor == "pillow"
    assert fallback.metadata.warnings
    assert Pipeline(metadata_backend="exiftool").analyze(path, False).status == "failed"


def test_pixel_limit_and_unsupported_format(tmp_path, monkeypatch):
    path = photo(tmp_path / "original")
    monkeypatch.setattr("image_pipeline.pipeline.MAX_PIXELS", 100)
    with pytest.raises(InvalidImage):
        Pipeline().analyze(path, False)
    with Image.new("RGB", (5, 5)) as image:
        image.save(tmp_path / "image.gif", "GIF")
    with pytest.raises(InvalidImage):
        Pipeline().analyze(tmp_path / "image.gif", False)


def test_event_context_round_trip_and_legacy_compatibility():
    data = context_data()
    assert parse_context(json.dumps(data)).events == []
    data["caption"] = "People sit around a table with snacks. Several are turned toward one another. This may be a get-together. The exact occasion is unclear."
    data["events"] = [{"label": "get-together", "likelihood": "possible",
                       "evidence": ["People gathered around a table with snacks"]}]
    result = parse_context(json.dumps(data))
    assert result.events[0].label == "get-together"
    assert parse_context(result.model_dump_json()) == result


@pytest.mark.parametrize("event", [
    {"label": "party", "likelihood": "certain", "evidence": ["cake"]},
    {"label": "party", "likelihood": "possible", "evidence": []},
    {"label": "party", "likelihood": "possible", "evidence": [" "]},
    {"label": "party", "likelihood": "possible", "evidence": ["cake"], "host": "Alice"},
])
def test_events_require_evidence_and_reject_unsupported_fields(event):
    data = context_data()
    data["events"] = [event]
    with pytest.raises(ValueError):
        parse_context(json.dumps(data))
