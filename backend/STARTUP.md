# Starting the Memory Palace backend on Windows

The backend has two APIs. Spring Boot handles accounts, image uploads, storage, and analysis jobs on port **8080**. Python performs metadata extraction and GPU image analysis on port **8001**. MySQL must already be running. The launcher starts both APIs in separate terminals; it does not start MySQL or the React frontend.

## Quick start after setup

From PowerShell in the `backend` directory:

```powershell
.\start-apis.bat
```

You can also double-click `start-apis.bat`. Enter your MySQL username and password when prompted. The password is hidden and is not saved to a file. The launcher uses an existing `DB_USERNAME` and `DB_PASSWORD` from its environment if supplied. These are database credentials, not your Memory Palace account login.

The default **full** mode enables scene analysis, person detection, tiled detection, and Spring's background analysis worker. It requires the GPU dependencies and cached models described below. It builds the Java JAR before opening the API terminals and works regardless of your current directory.

For uploads and metadata without GPU setup:

```powershell
.\start-apis.bat -Mode basic
```

Basic mode disables the Spring analysis worker and Python vision/person detection. Uploads remain queued for later analysis. Java always requests vision when processing analysis, so do not use CLI analysis or manually process queued jobs in basic mode expecting a completed result. Direct metadata-only Python calls still work.

Check local prerequisites without building, requesting credentials, or starting APIs:

```powershell
.\start-apis.bat -Mode basic -Check
.\start-apis.bat -Check
```

The check verifies Python imports, Java availability, free ports, and (in full mode) CUDA availability. It does not validate database connectivity, model cache contents, or inference.

## 1. Install prerequisites

- JDK **21**, with `JAVA_HOME` pointing to the JDK and its `bin` directory on `PATH`.
- Maven on `PATH`, preferably available as `mvn.cmd`. The launcher falls back to the project's Maven wrapper if Maven is absent.
- Python **3.11 or newer**; the project recommends Python 3.12 for GPU setup.
- MySQL running locally or at your configured `DB_URL`.
- For full analysis: a compatible NVIDIA GPU, CUDA-enabled PyTorch/Torchvision, and cached model weights.

Check your tools in a new PowerShell terminal:

```powershell
java -version
mvn -version
py --list
```

## 2. Prepare the database once

Use MySQL Workbench or a MySQL client. Spring uses `ddl-auto: validate`; it does not create missing tables.

For a **new database**, create `memory_palace` and the `users` table using the `CREATE DATABASE`, `USE`, and `CREATE TABLE users` statements in [the original schema guide](../memorypalace/DATABASE-STRUCTURE-README.md). The old file, folder, version, and tag tables are no longer required. Then run these scripts in order against that database:

1. [002_image_uploads.sql](spring/api/schema/002_image_uploads.sql)
2. [003_image_analysis.sql](spring/api/schema/003_image_analysis.sql)

For an **existing database** created before file/folder/tag removal, ensure 002 and 003 were applied, then apply [004_independent_uploads.sql](spring/api/schema/004_independent_uploads.sql) once. This preserves legacy soft-deletion status and removes the upload/file relationship. Do not run 004 on a new database created with the current 002 script. Do not reapply migrations on each startup.

The launcher does not execute SQL or modify your schema. Registration creates application accounts through the web API/frontend; database setup does not create an application login.

## 3. Set up Python once

From `backend`, create the environment if it does not already exist:

```powershell
cd .\python\image-pipeline
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e .
```

Use another installed Python 3.11+ version if needed. No environment activation is required because all commands use the environment's Python directly. The base installation supports basic mode.

For full analysis, install the vision extra:

```powershell
.\.venv\Scripts\python.exe -m pip install -e '.[vision]'
```

Install matching CUDA-enabled Torch/Torchvision builds for your machine as described in [the Python setup guide](python/image-pipeline/README.md#enable-qwen-vision). Check CUDA execution before downloading models:

```powershell
.\.venv\Scripts\python.exe -c "import torch; print(torch.__version__, torch.version.cuda); print(torch.ones(1, device='cuda'))"
```

Using a real JPEG or PNG, explicitly download and cache the scene and person models once:

```powershell
.\.venv\Scripts\image-pipeline.exe 'C:\photos\example.jpg' --vision --people --people-tiles --describe-people --allow-download
```

This command also runs inference and can take time and GPU memory. The default scene model is `Qwen/Qwen3-VL-8B-Instruct`. The API uses cached weights only; it does not download missing models. Cache models under the same Windows account and model/cache settings used to launch the APIs. Models load lazily on the first analysis request.

Return to `backend` before using the launcher:

```powershell
cd ..\..
.\start-apis.bat
```

## Configuration

Set optional overrides in PowerShell before running the launcher:

```powershell
$env:DB_URL = 'jdbc:mysql://localhost:3306/memory_palace'
$env:DB_USERNAME = 'root'
$env:STORAGE_ROOT = 'C:\MemoryPalaceData\images'
.\start-apis.bat
```

Use the same storage directory as previous runs if you already uploaded images. The launcher's default is the absolute `backend\spring\api\data\images` directory. Back up storage together with MySQL. Passwords are prompted when `DB_PASSWORD` is unset; do not put them in the batch file.

The launcher fixes Spring to port 8080 and Python to 8001 and sets the Python URL accordingly. Full/basic mode sets the feature flags described above. Other settings such as `IMAGE_MODEL_ID`, `IMAGE_MODEL_REVISION`, and `IMAGE_METADATA_BACKEND` are inherited from your environment.

## Start manually in two terminals

All commands below assume each terminal initially opens in `backend`.

### Terminal 1: Python API

```powershell
cd .\python\image-pipeline
$env:IMAGE_VISION_ENABLED = '1'
$env:IMAGE_PEOPLE_ENABLED = '1'
$env:IMAGE_PEOPLE_TILES = '1'
.\.venv\Scripts\python.exe -m uvicorn image_pipeline.api:create_app --factory --host 127.0.0.1 --port 8001 --workers 1
```

Use exactly one worker to avoid duplicate GPU models. For metadata-only operation, set all three flags to `0`. Python binds to localhost and has no authentication; it is intended for local calls from Java.

### Terminal 2: Spring API

```powershell
cd .\spring\api
$env:DB_URL = 'jdbc:mysql://localhost:3306/memory_palace'
$env:DB_USERNAME = 'root'
$secret = Read-Host 'MySQL password' -AsSecureString
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
Remove-Variable secret
$env:STORAGE_ROOT = Join-Path (Get-Location).Path 'data\images'
$env:IMAGE_ANALYSIS_PYTHON_URL = 'http://127.0.0.1:8001'
$env:IMAGE_ANALYSIS_ENABLED = 'true'
$env:IMAGE_ANALYSIS_INCLUDE_PEOPLE = 'true'
mvn package
if ($LASTEXITCODE -eq 0) { java -jar .\target\api-0.0.1-SNAPSHOT.jar }
```

For basic mode, set `IMAGE_ANALYSIS_ENABLED` and `IMAGE_ANALYSIS_INCLUDE_PEOPLE` to `false`. If Maven is not installed, substitute `.\mvnw.cmd package`. For development, `mvn spring-boot:run` also starts the API.

## Verify startup

In another terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:8001/health
Invoke-RestMethod http://localhost:8080/api/health
```

Python should report `status: ok`; Spring should report `status: UP`. Python's `model_loaded: false` before the first analysis is normal. Health responses do not prove GPU inference works. Interactive Python API documentation is available at <http://127.0.0.1:8001/docs>.

Test metadata extraction with a real image (works in both modes):

```powershell
curl.exe --fail-with-body --request POST 'http://127.0.0.1:8001/v1/analyze?include_vision=false&include_people=false' --header 'Content-Type: application/octet-stream' --data-binary '@C:\photos\example.jpg'
```

For full inference, change the query to `include_vision=true&include_people=true&describe_people=true`. Inspect the JSON `status` and `stages`; HTTP 200 can contain partial results. For end-to-end verification, log in through the frontend, upload an image with category `auto`, and inspect its analysis status. Full mode processes queued images in the background.

## Stop, restart, and troubleshoot

Press **Ctrl+C in each API terminal** to stop both processes, then close the terminals. Closing only the launcher does not stop them. Restart with `start-apis.bat`; it rebuilds Java each time. The launcher opens terminals but does not wait for health checks or automatically stop one API if the other fails.

| Symptom | Action |
| --- | --- |
| Port 8001 or 8080 is occupied | Stop the existing API in its terminal before launching again. |
| Missing `.venv` or module import | Complete Python installation using the exact environment above. |
| CUDA unavailable or out of GPU memory | Check matching CUDA Torch/Torchvision builds and GPU memory; use basic mode for uploads/metadata. |
| Model files missing | Run the explicit cache/download command with the same Windows account and model settings. |
| MySQL connection refused or access denied | Start MySQL and verify database URL, username, and password. |
| Hibernate reports missing tables/columns | Apply the appropriate one-time schema scripts to the configured database. |
| Maven wrapper fails or dependencies cannot download | Use installed Maven with JDK 21 and ensure Maven Central is reachable. |
| Analysis stays queued | Full mode must be enabled; basic mode deliberately disables the worker. |
| Analysis is partial/failed | Inspect Python logs and stage results; after correcting the cause, retry through the authenticated analysis retry endpoint or Java CLI. |

The optional Java interactive CLI is separate from the Spring HTTP API. With the same database/storage environment, run `java -jar .\target\api-0.0.1-SNAPSHOT.jar cli login` from `spring\api`. It requires an existing application account. See [the Spring guide](spring/api/README.md#standalone-java-cli) for details.
