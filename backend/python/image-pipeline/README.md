# Memory Palace image pipeline

Python owns extraction and inference. Java owns durable asynchronous jobs, retries, authorization, and persistence: the Spring Boot API's background worker (`ImageAnalysisWorker` / `PythonImageAnalyzer`) calls this service's `POST /v1/analyze` and stores the result. This service processes one request at a time; it is not a durable job queue.

## Install and run metadata extraction

Use Python 3.11+; Python 3.12 is the suggested GPU environment. The lightweight metadata/API tests also run on Python 3.14. From this directory in PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e '.[test]'
.\.venv\Scripts\image-pipeline.exe 'C:\photos\example.jpg'
.\.venv\Scripts\python.exe -m pytest
```

The CLI writes JSON to stdout, diagnostics to stderr, and exits 0 for complete, 1 for partial/failed analysis, or 2 for invalid input. Metadata-only is the CLI default. `--metadata-backend auto` uses ExifTool if available on PATH and otherwise Pillow. Install [ExifTool](https://exiftool.org/) separately for broader metadata support; `--metadata-backend exiftool` requires it explicitly. No metadata is written back to the source.

Supported inputs match the current Java uploader: JPEG/PNG, at most 20 MiB and 25 million pixels. Originals can have no filename extension. EXIF is read before orientation correction and model resizing. Source dimensions remain unchanged in the metadata. Missing metadata remains null; file modification time and upload time are never substituted for capture time. UTC is populated only with a valid EXIF timezone offset. GPS is returned as decimal coordinates; reverse geocoding is not yet implemented.

Phone/device details are returned as `camera_make` (manufacturer), `camera_model`, `software`, `lens_make`, and `lens_model` when present in EXIF. These fields work for both phones and dedicated cameras. `software` is the recorded capture/editing software string, not a verified OS version. Missing fields remain null; device details are not guessed from image content. Re-run extraction to update previously saved JSON. The response schema version is now `1.3`.

## Person detection

To view crops from an existing analysis without loading any models:

```powershell
.\.venv\Scripts\python.exe -m image_pipeline.crops .\tests\test1.jpeg .\analysis.json .\outputs\test1-crops
```

Open `outputs/test1-crops/index.html` in your browser. Every detection, including `crop_too_small`, has an original-resolution PNG and an enlarged preview. Enlarging does not restore missing detail. The exporter checks the source image hash and applies EXIF orientation before cropping. Choose a new output directory for each export to avoid overwriting files. You can also add `--save-person-crops .\outputs\new-crops` to a regular `--people` CLI run.

Install the vision dependencies and matching CUDA Torch/Torchvision builds described below. The detector uses Torchvision Faster R-CNN ResNet50 FPN v2, COCO_V1 weights (about 167 MB). It does not require Qwen for detection alone. Run locally:

```powershell
# First run: permit the detector weight download; include tiles for distant people.
.\.venv\Scripts\image-pipeline.exe 'C:\photos\example.jpg' --people --people-tiles --allow-download > people.json

# Add scene context and per-person crop descriptions using your cached Qwen model.
.\.venv\Scripts\image-pipeline.exe 'C:\photos\example.jpg' --people --people-tiles --describe-people --vision > analysis.json
```

`person_detection.people` contains per-image IDs, `box_xyxy` pixel boxes, detection scores, and optional attributes. Coordinates refer to the **EXIF-oriented original image**, whose dimensions are explicitly included, not the stored unrotated dimensions in `metadata`. IDs are not identities across photos. `detected_count` is the number of retained detections, not a guaranteed ground-truth count. Detector scores are not calibrated attribute probabilities.

The full image runs first. `--people-tiles` adds 1024-pixel tiles with 256-pixel overlap. Each region is resized internally by the detector, and boxes are mapped back before global IoU NMS at 0.5. Tiles cost additional inference time and can still produce partial/duplicate boxes at boundaries or suppress overlapping people. Evaluate these cases on your photos. The default score threshold is 0.5; `--person-threshold 0.35` trades more false positives for potentially more distant detections. At most 100 merged boxes are returned; `truncated` reports this final cap (the detector also has internal proposal/detection limits).

Descriptions use crops from original-resolution oriented pixels, reduced to at most 768 pixels per edge. Crops narrower than 32 pixels or shorter than 64 pixels are enlarged 4x with bicubic interpolation, capped at 768 pixels per edge, and sent for attribute inference. The prompt includes the original crop dimensions; resizing does not recover detail. At most 20 usable crops are described per request. Each person has an attribute status/reason; detection boxes survive description failures. Descriptions include clothing, accessories, activity, posture, visibility and uncertain apparent build. Height remains null: there is no calibrated scale. Tiny detections do not imply usable appearance details. Detection/crop description is separate from Qwen's scene-level `context.people` list.

To enable detection in the resident API, pre-cache its weights via the CLI above, then set:

```powershell
$env:IMAGE_PEOPLE_ENABLED = '1'
$env:IMAGE_PEOPLE_TILES = '1'
$env:IMAGE_VISION_ENABLED = '1' # needed only for Qwen context/crop descriptions
.\.venv\Scripts\python.exe -m uvicorn image_pipeline.api:create_app --factory --host 127.0.0.1 --port 8001 --workers 1
curl.exe --request POST 'http://127.0.0.1:8001/v1/analyze?include_vision=false&include_people=true&describe_people=true' --header 'Content-Type: application/octet-stream' --data-binary '@C:\photos\example.jpg' --output people.json
```

`IMAGE_PERSON_THRESHOLD` configures the API threshold. Both models stay resident when used; CUDA memory usage with both models must be checked on your GPU. API downloads remain disabled. The metadata/API test suite uses fake detector outputs; real detector accuracy and latency require your local run. No model weights are downloaded by tests. [Detector documentation](https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.detection.fasterrcnn_resnet50_fpn_v2.html).

## Local API for the Java background worker

The API enables Qwen vision, person detection, and tiled detection by default. Start it with the command below; no enablement environment variables are needed. Vision dependencies and cached model weights are still required for inference. To disable a feature, explicitly set `IMAGE_VISION_ENABLED`, `IMAGE_PEOPLE_ENABLED`, or `IMAGE_PEOPLE_TILES` to `0` before starting the server. Models load lazily when requested; request flags still control which stages run (`include_people` and `describe_people` default to false for direct API calls).

```powershell
.\.venv\Scripts\python.exe -m uvicorn image_pipeline.api:create_app --factory --host 127.0.0.1 --port 8001 --workers 1
curl.exe --request POST 'http://127.0.0.1:8001/v1/analyze?include_vision=false' --header 'Content-Type: application/octet-stream' --data-binary '@C:\photos\example.jpg'
```

`GET /health` reports process health, vision configuration, and whether the model has loaded; it does not certify model readiness. `/docs` and `/openapi.json` describe the response contract. POST the original bytes, not multipart form data or a path. The service does not accept remote URLs or caller-selected filesystem paths. Bind to localhost: this initial service has no authentication and is intended for a trusted local Java caller.

HTTP 200 includes `status` and per-stage outcomes: Java must inspect these, not just the HTTP status. A failed vision stage retains valid metadata. Invalid images return 422, oversized requests 413, and concurrent requests 503 with `Retry-After`. Run exactly one worker to avoid multiple model copies. The API defaults to requesting vision; use `include_vision=false` for metadata-only calls. A request for disabled vision produces a partial result, not fabricated context.

## Enable Qwen vision

Use a CUDA-capable NVIDIA GPU and install an appropriate CUDA-enabled PyTorch build using the [PyTorch installer](https://pytorch.org/get-started/locally/). Then install the optional dependencies in the same environment:

```powershell
.\.venv\Scripts\python.exe -m pip install -e '.[vision]'
.\.venv\Scripts\image-pipeline.exe 'C:\photos\example.jpg' --vision --allow-download
$env:IMAGE_VISION_ENABLED = '1'
.\.venv\Scripts\python.exe -m uvicorn image_pipeline.api:create_app --factory --host 127.0.0.1 --port 8001 --workers 1
```

`--allow-download` permits the first large model download; subsequent CLI calls and all API inference use local cached files only. The service loads lazily on the first vision request and keeps the model resident. Allow a longer Java timeout for the first request. The default is `Qwen/Qwen3-VL-8B-Instruct`, BF16 when supported (FP16 otherwise), SDPA attention, one image at a time, a maximum 1280-pixel longest edge and 2048 output tokens. No CPU fallback is attempted. GPU inference has to be validated on the target machine; memory and throughput are not yet measured.

If PyTorch reports `+cpu` or `torch.version.cuda` is `None`, the installed wheel has no CUDA support even if `nvidia-smi` works. For the project's Windows/Python 3.14 environment, the official CUDA 12.8 index provides this replacement:

```powershell
.\.venv\Scripts\python.exe -m pip install 'torch==2.11.0+cu128' 'torchvision==0.26.0+cu128' --index-url https://download.pytorch.org/whl/cu128
.\.venv\Scripts\python.exe -c "import torch; print(torch.__version__, torch.version.cuda); x = torch.ones(3, device='cuda'); print((x + x).tolist())"
```

Expected arithmetic result: `[2.0, 2.0, 2.0]`. This checks CUDA execution, not full model inference.

Qwen's AutoProcessor also initializes a video processor, so `torchvision` is required even for still images. Install it from the same CUDA index with a version matching PyTorch, as above. The Hugging Face symlink warning on Windows does not prevent inference; caching still works but can use more disk space.

Set `IMAGE_MODEL_ID`, `IMAGE_MODEL_REVISION`, and `IMAGE_METADATA_BACKEND` for the API; CLI equivalents are `--model`, `--revision`, and `--metadata-backend`. Pin a model commit through the revision option for reproducibility. The resolved model commit is included when available. Dependency ranges are declared in pyproject.toml; this is not yet a locked GPU environment.

Context contains multi-sentence captions, evidence-backed likely/possible events, scene/setting, visible objects, activities, text, people observations, suggested categories, and uncertainties. Output is validated against a strict Pydantic schema. Invalid/truncated model JSON fails the vision stage. Model suggestions are not verified facts or calibrated confidence estimates. The schema intentionally excludes inferred identity, demographic traits, and family/friend relationships. Scene-level people entries describe clothing/action/position; the separate person detection stage supplies boxes. Face embeddings and cross-image identity grouping remain future work.

## Contract and integration

Results include `schema_version`, `pipeline_version`, `image_sha256`, model revision, prompt version, `metadata`, `context`, and `stages`. Java should persist results by file version plus pipeline/model configuration, preserve user edits, and retry only appropriate failed stages/jobs. Python does not write to Java's database or enqueue work. Metadata failures and vision failures are reported independently. Internal diagnostic details stay in local logs; API errors use stable codes.

Tests cover generated EXIF-bearing JPEGs, timezones, GPS hemispheres, missing metadata, orientation, invalid model JSON, partial results, API limits, and concurrency. Tests use a fake vision adapter, not downloaded weights. ExifTool and real CUDA inference need separate integration validation.

References: [Qwen model card](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct), [Transformers Qwen3-VL](https://huggingface.co/docs/transformers/model_doc/qwen3_vl).


### Repetition and face details

Generation now uses compact unique-list instructions, a mild repetition penalty, and one shorter retry after invalid JSON. Greedy decoding uses neutral sampling settings. Two failed outputs still fail the stage; truncated JSON is never accepted as complete.

Duplicate suppression also removes highly contained boxes (at least 85% of the smaller box) when horizontal centers are within 20% of the smaller width. This targets tile fragments but can suppress genuinely overlapping people; inspect crowded images. It does not identify the same person across photos.

Person attributes include an optional `face` object with visibility, face shape, hair, eyebrows, eyes, nose, mouth, facial hair, eyewear, visible expression, and distinctive visible features. Unresolved details remain null. This uses the person crop, not a separate face detector; distant faces cannot acquire real detail through resizing. Schema version is 1.5, scene prompt version 4, and person prompt version 3. These changes have unit coverage; GPU quality must be evaluated locally.


### Rich scene and event context

Scene analysis requests a 4?6 sentence narrative when supported by the image, covering setting, actions, interactions, background details, and a qualified interpretation of the occasion. Simple or unclear images may receive shorter descriptions. `context.events` contains up to three objects with `label`, `likelihood` (`likely` or `possible`), and nonempty visible `evidence`. Examples include a get-together, party, shared meal, picnic, or meeting; these are suggestions, not a fixed taxonomy. Ambiguous occasions remain qualified, and no supported occasion produces an empty events array. Older stored outputs without events remain readable.

Scene generation allows 3072 output tokens; person descriptions retain 2048. Restart the Python server to load the updated prompt. Previously stored analyses are unchanged and need a fresh analysis to gain this context. Prompt changes and schema validation do not guarantee model accuracy; inspect real-image results locally.
