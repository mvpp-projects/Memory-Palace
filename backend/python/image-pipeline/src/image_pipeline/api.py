import os
import tempfile
import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool

from .pipeline import InvalidImage, MAX_BYTES, Pipeline
from .schemas import Analysis
from .vision import QwenVision
from .people import PersonDetector


def create_app(pipeline=None):
    if pipeline is None:
        vision = QwenVision(
            model_id=os.getenv("IMAGE_MODEL_ID", "Qwen/Qwen3-VL-8B-Instruct"),
            revision=os.getenv("IMAGE_MODEL_REVISION", "main"),
            local_files_only=True,
        ) if os.getenv("IMAGE_VISION_ENABLED", "0") == "1" else None
        detector = PersonDetector(tiled=os.getenv("IMAGE_PEOPLE_TILES", "0") == "1",
            threshold=float(os.getenv("IMAGE_PERSON_THRESHOLD", "0.5"))) if os.getenv("IMAGE_PEOPLE_ENABLED", "0") == "1" else None
        pipeline = Pipeline(vision, os.getenv("IMAGE_METADATA_BACKEND", "auto"), detector)
    app = FastAPI(title="Memory Palace Image Pipeline", version="0.1.0")
    gate = threading.Lock()

    @app.get("/health")
    def health():
        return {"status": "ok", "vision_enabled": pipeline.vision is not None,
                "model_loaded": bool(getattr(pipeline.vision, "loaded", False)),
                "person_detector_enabled": pipeline.detector is not None,
                "person_detector_loaded": bool(getattr(pipeline.detector, "loaded", False))}

    @app.post("/v1/analyze", response_model=Analysis)
    async def analyze(request: Request, include_vision: bool = Query(default=True),
                      include_people: bool = Query(default=False), describe_people: bool = Query(default=False)):
        # Accept bytes, never arbitrary local paths or remote URLs from callers.
        if not gate.acquire(blocking=False):
            raise HTTPException(503, "Analyzer is busy; retry later", headers={"Retry-After": "5"})
        try:
            with tempfile.TemporaryDirectory(prefix="memorypalace-image-") as directory:
                path = Path(directory) / "original"
                size = 0
                with path.open("wb") as output:
                    async for chunk in request.stream():
                        size += len(chunk)
                        if size > MAX_BYTES:
                            raise HTTPException(413, "Image exceeds 20 MiB")
                        output.write(chunk)
                try:
                    return await run_in_threadpool(pipeline.analyze, path, include_vision, include_people, describe_people)
                except InvalidImage as exc:
                    raise HTTPException(422, str(exc)) from exc
        finally:
            gate.release()

    return app
