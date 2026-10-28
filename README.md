# Memory Palace

Explore your memories through an interactive 3D brain.

## Problem statement

Personal photo collections grow quickly, leaving meaningful moments scattered across folders and chronological feeds. Finding a memory becomes difficult when you remember its context, such as a trip or a person, but cannot recall its filename or date.

Memory Palace explores a spatial approach to photo browsing: associate categories with visible fragments of a brain, then use those fragments to revisit related memories. It aims to make discovery more engaging while retaining familiar search, filtering, and gallery controls.

## Introduction

Memory Palace is a full-stack application made of three parts:

| Part | Location | Role |
| --- | --- | --- |
| Web app | [`memorypalace/`](memorypalace/) | React + Three.js 3D brain, photo library, login, uploads |
| API | [`backend/spring/api/`](backend/spring/api/README.md) | Spring Boot + MySQL: accounts, sessions, uploads, thumbnails, files/folders/tags, analysis queue, CLI |
| Image pipeline | [`backend/python/image-pipeline/`](backend/python/image-pipeline/README.md) | Local Python service: EXIF metadata, person detection, Qwen vision scene analysis, category suggestions |

Clicking the brain plays an explosion animation and reveals glowing fragments. Each highlighted fragment opens one of 13 memory categories: Everyday, Travel, Family, Friends, Nature, Celebrations, Food, Pets, City life, Adventure, Art & culture, Work & learning, and Quiet moments.

```
React (Vite, :5173) ──/api──▶ Spring Boot (:8080) ──▶ MySQL + local image storage
                                     │ background worker
                                     ▼
                          Python image pipeline (:8001)
                   EXIF · person detection · Qwen3-VL scene analysis
```

## Project status

### Accomplished

**Web app**
- Interactive brain: animated GLB model, explosion, glowing outlines, bloom, camera transitions, and Rapier physics on passive fragments. Scene state is preserved across navigation.
- Photo library with search, filters (year, location, favorites), sorting, and photo details.
- Real registration, login, logout, and session restore (`/api/users/me`) through `AuthContext`; the brain requires a session.
- API client that fetches a CSRF token before every mutation.
- Uploads go to the backend and persist: uploaded photos are reloaded from `GET /api/uploads` and can be deleted.

**Spring Boot API**
- Session authentication with Spring Security, BCrypt, CSRF protection, and a 30-minute idle timeout.
- REST endpoints for accounts, folders, files (with versions), and tags.
- Image upload flow: create upload → `PUT` content → content verification, original storage, synchronous 480×480 PNG thumbnail, file/version records. JPEG/PNG only, up to 20 MiB and 25 MP. Soft delete with ownership-checked image routes.
- Durable background analysis queue (schema `003_image_analysis.sql`): queued atomically with the upload, single-thread worker, 15-minute lease, up to 3 attempts with backoff, claim tokens against stale results.
- Automatic categorisation with `categoryId: "auto"`. Family/Friends are never inferred; user-chosen categories are kept; the full Python response is stored in `analysis_json`.
- `GET /api/uploads/{id}/analysis` and `POST /api/uploads/{id}/analysis/retry`.
- Standalone CLI in the same JAR (`java -jar ... cli login`): an interactive menu covering upload + analysis, exports, files, folders, tags, and profile, without starting the web server.

**Python image pipeline**
- EXIF extraction (capture time, timezone, GPS, camera/lens) through Pillow or ExifTool, with no guessed values.
- Person detection (Faster R-CNN, optional tiling for distant people) with crop export and per-person/face descriptions.
- Qwen3-VL-8B scene context: captions, objects, activities, and suggested categories, validated against a strict schema (version 1.3).
- Local FastAPI service (`POST /v1/analyze`, `GET /health`) called by the Java worker, plus a standalone CLI.

### Verified (2026-11-24)

| Suite | Result |
| --- | --- |
| Frontend unit tests (`node --test`) | 13 / 13 pass |
| Spring focused tests (auth, upload, storage, analysis, CLI) | 33 / 33 pass |
| Python pipeline tests | 26 / 26 pass |

`ApiApplicationTests` (full context boot) requires a running MySQL database and was not part of this run. Real GPU inference and a full MySQL → Java → Python run need local end-to-end validation.

### Still to do

- **Frontend for AI results:** offer the "auto" category on upload and poll/refresh to show analysis status and suggested categories.
- Persist favorites; they are still session-only.
- Show extracted metadata (date, location, people) in photo details instead of upload date / "Not specified".
- Versioned database migrations (Flyway/Liquibase) and database integration tests.
- EXIF orientation for thumbnails, more image formats, upload list pagination, and cleanup of orphaned or expired uploads.
- Reverse geocoding, face grouping across photos, and semantic search.
- Account recovery, login rate limits, browser end-to-end tests, and production deployment.

## How to run

Full setup details are in the [API README](backend/spring/api/README.md) and the [pipeline README](backend/python/image-pipeline/README.md).

### Prerequisites

- Node.js 22.12+ (or 20.19+), JDK 21, MySQL 8.
- Python 3.11+ with a CUDA-capable NVIDIA GPU for vision and person analysis (optional; uploads work without it).

### 1. Database

Create a database (default `memory_palace`). Apply the base schema from [DATABASE-STRUCTURE-README.md](memorypalace/DATABASE-STRUCTURE-README.md), then apply `backend/spring/api/schema/002_image_uploads.sql` and `003_image_analysis.sql` once, in that order.

### 2. Python pipeline (optional, for auto-categorisation)

```powershell
cd backend/python/image-pipeline
$env:IMAGE_VISION_ENABLED = '1'
$env:IMAGE_PEOPLE_ENABLED = '1'
.\.venv\Scripts\python.exe -m uvicorn image_pipeline.api:create_app --factory --host 127.0.0.1 --port 8001 --workers 1
```

### 3. Spring Boot API

```powershell
cd backend/spring/api
$env:DB_USERNAME = '...'; $env:DB_PASSWORD = '...'
$env:STORAGE_ROOT = 'C:\absolute\path\to\images'
$env:IMAGE_ANALYSIS_ENABLED = 'true'   # only if the Python service is running
.\mvnw.cmd spring-boot:run
```

### 4. Web app

```sh
cd memorypalace
npm ci
npm run dev
```

Open the Vite URL, create an account, and enter the palace. Vite forwards `/api` to port 8080.

### Tests

```sh
# Frontend
cd memorypalace && npm run lint && node --test src/data/library.test.mjs src/components/*.test.mjs src/services/api.test.mjs
# API (no database needed)
cd backend/spring/api && ./mvnw.cmd "-Dtest=AuthSecurityTests,ImageAnalysisTests,ImageUploadServiceTests,ImageUploadControllerTests,LocalImageStorageTests,ImagePipelineCliTests,Cli*Tests" test
# Pipeline
cd backend/python/image-pipeline && .\.venv\Scripts\python.exe -m pytest
```

## Using the app

1. Open Home and select **Enter the palace**; sign in or register.
2. Click the brain to start the explosion and reveal its memory fragments.
3. Click a glowing fragment or use the sidebar to explore a category. Scroll to move between views and drag to orbit.
4. Open the photo collection to search, filter, sort, and inspect memories.
5. Use **+ Add photos** in a fragment's upload panel to upload JPEG/PNG images to that category. They are stored on the server and reappear after reload.
6. Return to Home and back to Brain to continue from the preserved scene.

Sample photos (52 fictional records from Picsum Photos) are still shown alongside your uploads.

## Project structure

| Path | Responsibility |
| --- | --- |
| `memorypalace/src/App.jsx`, `Palace.jsx` | Routes, retained palace view, scene + library integration |
| `memorypalace/src/contexts/AuthContext.jsx` | Session state, login/register/logout |
| `memorypalace/src/services/api.mjs` | Fetch wrapper with CSRF handling |
| `memorypalace/src/components/` | Brain, physics, fragments, library, uploader, UI |
| `memorypalace/src/components/fragmentPhotos.mjs` | Upload store backed by `/api/uploads` |
| `memorypalace/src/data/library.js` | Categories, sample records, filtering |
| `memorypalace/docs/LLD.md` | Low-level design notes |
| `backend/spring/api/src/main/java/.../auth, user` | Registration, login, sessions, profile |
| `.../file, folder, tag` | File metadata/versions, folders, tags |
| `.../upload` | Uploads, storage, thumbnails, analysis queue/worker, Python client |
| `.../cli` | Standalone interactive CLI |
| `backend/spring/api/schema/` | SQL scripts 002 (uploads) and 003 (analysis) |
| `backend/python/image-pipeline/src/image_pipeline/` | `metadata`, `people`, `vision`, `pipeline`, `api`, `cli`, `crops` |

## Future scope

- **Smarter retrieval:** natural-language and semantic search over the stored analysis.
- **Custom palaces:** user-defined categories, configurable fragment mappings, and alternative layouts.
- **Richer memories:** notes, audio, video, and timelines alongside photographs.
- **Sharing:** private shared collections with access controls.
- **Performance and accessibility:** optimized assets, mobile controls, keyboard scene navigation, a WebGL fallback, and a lightweight gallery mode.
