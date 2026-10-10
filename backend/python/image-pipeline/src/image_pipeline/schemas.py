from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Location(Contract):
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    source: Literal["exif_gps"] = "exif_gps"


class Metadata(Contract):
    extractor: str
    width: int
    height: int
    format: str
    orientation: int | None = None
    captured_at_local: str | None = None
    utc_offset: str | None = None
    captured_at_utc: str | None = None
    capture_time_source: str | None = None
    location: Location | None = None
    camera_make: str | None = None
    camera_model: str | None = None
    software: str | None = None
    lens_make: str | None = None
    lens_model: str | None = None
    raw_capture_time: str | None = None
    warnings: list[str] = Field(default_factory=list)


class PersonObservation(Contract):
    clothing: str | None
    activity: str | None
    position: str | None


Category = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]


class EventObservation(Contract):
    label: Category
    likelihood: Literal["likely", "possible"]
    evidence: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]] = Field(min_length=1, max_length=5)


class Context(Contract):
    caption: str = Field(max_length=2400, description="A grounded multi-sentence narrative of the scene, actions, interactions and likely occasion.")
    events: list[EventObservation] = Field(default_factory=list, max_length=3, description="Likely or possible occasions, each supported by visible evidence; empty when no occasion is supported. Likelihood is a model assessment, not a probability.")
    scene: str | None
    setting: Literal["indoor", "outdoor", "mixed", "unknown"]
    objects: list[str] = Field(max_length=50)
    activities: list[str] = Field(max_length=30)
    visible_text: list[str] = Field(max_length=30)
    people: list[PersonObservation] = Field(max_length=50)
    suggested_categories: list[Category] = Field(max_length=11)
    uncertainties: list[str] = Field(max_length=20)


class Stage(Contract):
    status: Literal["complete", "failed", "skipped"]
    error_code: str | None = None


class FaceDescription(Contract):
    visibility: Literal["clear", "partial", "too_small_or_blurry", "not_visible"]
    face_shape: str | None = None
    hair: str | None = None
    eyebrows: str | None = None
    eyes: str | None = None
    nose: str | None = None
    mouth: str | None = None
    facial_hair: str | None = None
    eyewear: str | None = None
    visible_expression: str | None = None
    distinctive_visible_features: list[str] = Field(default_factory=list, max_length=8)


class PersonAttributes(Contract):
    clothing: str | None
    accessories: list[str] = Field(max_length=10)
    posture: str | None
    activity: str | None
    apparent_build: str | None
    visibility: Literal["full_body", "partial", "unclear"]
    uncertainties: list[str]
    face: FaceDescription | None = None


class DetectedPerson(Contract):
    person_id: str
    box_xyxy: tuple[float, float, float, float]
    detection_score: float = Field(ge=0, le=1)
    attributes: PersonAttributes | None = None
    attributes_status: Literal["complete", "failed", "skipped"] = "skipped"
    attributes_reason: str | None = None
    height_cm: None = None


class PersonDetection(Contract):
    detector: str
    weights: str
    coordinate_space: Literal["exif_oriented_pixels"] = "exif_oriented_pixels"
    image_width: int
    image_height: int
    score_threshold: float
    nms_iou_threshold: float
    tiled: bool
    detected_count: int
    truncated: bool
    people: list[DetectedPerson]
    attributes_model_id: str | None = None
    attributes_model_revision: str | None = None
    attributes_prompt_version: str | None = None


class Analysis(Contract):
    schema_version: str = "1.5"
    pipeline_version: str = "0.1.0"
    image_sha256: str
    status: Literal["complete", "partial", "failed"]
    metadata: Metadata | None
    context: Context | None
    stages: dict[str, Stage]
    model_id: str | None = None
    model_revision: str | None = None
    prompt_version: str | None = None
    person_detection: PersonDetection | None = None
