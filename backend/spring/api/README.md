# Memory Palace API

Selected stack: Spring Boot, Spring Security, JPA, and MySQL. The existing service contains account, image upload, and image analysis endpoints. React talks directly to Spring Boot; no Express service is needed.

## Local startup

1. Install JDK 21 and select it with `JAVA_HOME`.
2. Start MySQL and apply the SQL in [the database schema](../../../memorypalace/DATABASE-STRUCTURE-README.md) to a new database. Existing databases must already match that schema. Hibernate validates tables; it does not create or alter them.
3. Apply `schema/002_image_uploads.sql`, then `schema/003_image_analysis.sql` to the same database once, after the base schema.
4. Set `DB_USERNAME` and `DB_PASSWORD` in your process environment. Optionally set `DB_URL` (default `jdbc:mysql://localhost:3306/memory_palace`). Do not commit credentials.
5. In this directory run `./mvnw.cmd spring-boot:run` on Windows, or `./mvnw spring-boot:run` elsewhere.
6. In `memorypalace/`, run `npm ci` and `npm run dev`. Vite proxies `/api` to port 8080. Open the Vite URL and create an account on the login screen.

For production, route `/api` to Spring Boot behind the same HTTPS origin as the frontend and set `SESSION_COOKIE_SECURE=true`. Vite's development proxy is not part of the production build.

## Authentication milestone

The frontend now uses real registration/login, session restoration through `GET /api/users/me`, and server logout. Brain access requires a session. Session Context owns the authenticated user; no authentication secret is stored in browser storage. Sessions expire after 30 minutes of inactivity. Persistent remember-me is not implemented.

Before every mutation, the API client fetches `/api/auth/csrf` and sends its token in `X-CSRF-TOKEN`. The server uses session-backed CSRF protection. This follows the [Spring Security JavaScript integration guidance](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html).

The in-memory image cache is cleared at login/logout, and the retained palace unmounts on logout. Uploaded images now persist in MySQL and local storage and are reloaded on library mount. Sample photos remain visible; favorites are still session-only.

## Verification

Run `./mvnw.cmd clean package` with JDK 21 to test and package the application. Search tests include a real local embedding-model paraphrase check; MySQL and Python are not required for these tests.

## Semantic image search in Java

CLI menu **10** searches the logged-in user's analyzed images. Try `someone strolling through woodland` or `people wearing red shirts`.

The authenticated API is `GET /api/uploads/search?q=people%20walking%20outside&limit=20&minScore=0.3`. The query must contain 1–500 characters, limit is 1–100, and minScore is 0–1. Responses include the model name, threshold, total matches, and ranked results with upload IDs, image URLs, cosine similarity scores, source field names, and a context snippet. Scores are similarities, not confidence probabilities; source fields identify the best matching chunk, not a generated explanation. Empty results are valid. Tune the threshold on your own photos.

Java extracts descriptive text from saved `analysis_json`: captions, scene, setting, objects, activities, visible text, categories, and people's clothing/accessories/posture/activity. Pipeline diagnostics, detection coordinates, and uncertainty lists are excluded. Missing or malformed JSON is skipped; usable partial analysis remains searchable. No re-analysis or database migration is required for existing JSON.

The bundled quantized all-MiniLM-L6-v2 model runs through ONNX in the Java process. See [LangChain4j's in-process model documentation](https://docs.langchain4j.dev/integrations/embedding-models/in-process/). Maven downloads the model and native runtime at build time; search needs no API key, Python, or external inference server. Model initialization occurs on the first search. On Windows, use a JDK with Microsoft Visual C++ runtime 14.40 or newer if ONNX reports a DLL initialization failure.

This initial implementation chunks context, embeds the query and chunks, and ranks by the best chunk's cosine similarity. A bounded, process-local cache stores up to 4,096 vectors keyed by text hashes. Changed analysis naturally uses new keys; restarts rebuild the cache. Every search reads only the authenticated owner's ready uploads, so deleted images cannot be returned from the cache. This scans the user's library and can be slow on the first search or for large libraries; persistent vectors and indexed retrieval are future work. English retrieval is the initial target.

In the frontend, open **Filters**, enter a description, and press **Search** or Enter. Results open in the collection, ordered by **Best match**, with context snippets. Search excludes sample photos and retrieves up to 100 matches; fragment, year, location, and favorite filters apply to those results. The UI reports when the result set is capped. Clear search restores normal browsing. New uploads require completed/usable analysis before they can appear; rerun search after analysis finishes. Pending requests are cancelled when replaced, cleared, or unmounted.

## Remaining work

- Versioned MySQL migrations and database integration tests.
- RTK Query integration for durable library data and pagination.
- Additional image formats, EXIF orientation, and background thumbnail processing.
- Expired-session handling during library use, account recovery, and login rate limits.
- Browser acceptance tests and production deployment.

## Local image uploads

## Python analysis and automatic categories

Upload completion queues analysis atomically with the upload records. The dedicated single-thread background worker runs by default in the Spring web backend. Set `IMAGE_ANALYSIS_ENABLED=false` only to pause automatic processing. Restart Spring after changing this setting; starting Python alone does not start the queue worker. It sends the original bytes to `IMAGE_ANALYSIS_PYTHON_URL` (default `http://127.0.0.1:8001`) outside a database transaction. Start the Python service with vision enabled and its weights cached first. Person detection/descriptions are requested by default: enable `IMAGE_PEOPLE_ENABLED=1` in Python, or set `IMAGE_ANALYSIS_INCLUDE_PEOPLE=false` in Java for scene-only categorisation.

The queue has a 15-minute claim lease, a 10-minute request timeout, and at most three attempts with 30/60-second retry delays. An expired claim can be recovered after a restart. A claim token prevents stale results from overwriting newer attempts. Deleted images discard late results. Python's busy responses are retried like other request failures. Run one Java worker instance per local GPU for the initial setup.

Submit `categoryId: "auto"` to opt into automatic placement. The initial category is empty; a valid vision result replaces it with the first nonblank free-form category suggestion (up to 32 characters, matching the existing database columns). Categories are no longer restricted to the predefined list. Python requests the most relevant suggestion first; Java preserves that order. Empty suggestions leave the existing category unchanged. Manual uploads select an existing category from the authenticated library. The frontend fetches categories from `GET /api/uploads/categories` and assigns them to the available brain fragments. New libraries have no categories. User-selected categories are preserved, while `suggestedCategoryId` exposes the model's primary suggestion. All suggested categories and the entire Python response (EXIF, people, context, versions, unknown future fields) remain in `analysis_json`. Partial outputs are retained and retried; later successful output replaces the snapshot, rather than keeping attempt history.

`GET /api/uploads/{id}/analysis` returns status, attempts, error code, primary suggestion, and full output. `POST /api/uploads/{id}/analysis/retry` queues existing/unprocessed or failed images (requires session and CSRF). Both routes enforce ownership. Upload listings also expose analysis status and suggested category. Existing images are not automatically backfilled. Existing queued jobs are picked up after the worker starts; failed jobs need **Retry analysis**. A running job interrupted by a restart can wait for its 15-minute lease to expire before being reclaimed.

Both frontend upload dialogs offer **Choose automatically** alongside manual fragments. Uploads from All memories default to automatic categorization; uploads from a fixed fragment default to that fragment. Automatic uploads initially appear only in All memories until analysis assigns a category. While analysis is queued/running, the active library refreshes every five seconds (paused in hidden browser tabs), replacing saved category/status data while preserving session favorites. Generated categories appear in the library's Fragment filter; the 3D brain assigns fetched categories to its fixed fragment layout. **Refresh library** also retrieves changes made by the CLI or another browser.

Open an uploaded photo to inspect its analysis status, attempts, suggested categories, caption, objects, activities, available capture metadata, and full output. **Analyze photo** queues older unprocessed uploads; **Retry analysis** queues failed ones. The details view polls pending analysis and supports downloading the analysis JSON, original image, and thumbnail. **Delete photo** asks for confirmation and removes the photo from the collection and current search results after the server confirms deletion. Sample images do not offer server operations.

The Python analysis service and the Java web backend with its default-enabled worker must be running for queued web uploads/retries to finish. The UI does not start these services. Manual category choices are retained even when analysis suggests a different category. Search must be submitted again to discover newly analyzed photos.

## Standalone Java CLI

The same executable JAR supports a non-web CLI. It directly calls Spring services, without starting Tomcat or requiring the frontend. MySQL and Python remain required dependencies; Python inference is not embedded in Java. CLI commands verify the existing account's BCrypt password before accessing images. Database credentials are still required to run this local tool.

### CLI signup and command syntax

Run `java -jar .\target\api-0.0.1-SNAPSHOT.jar cli signup` to create an account. Signup prompts for an email, display name, password, and password confirmation, applies web registration validation and BCrypt hashing, then opens the logged-in menu automatically. Existing emails are rejected. MySQL must be running and configured.

Only `cli login`, `cli signup`, and `cli help` are supported. Login and signup always prompt for email; extra command-line arguments are rejected. After login or signup, use the numbered menu. For single uploads (1) and batch uploads (9), the analysis prompt accepts Enter to analyze immediately or `--defer` to save and queue for later. No image-operation commands are accepted on the command line or at the menu prompt.

### First-run walkthrough

#### Native Java multithreading demo: batch upload

After `cli login`, choose **9 - Batch upload folder** and enter a directory containing JPEG/PNG files. Only immediate files are scanned, not subfolders or symbolic links. Three named platform threads (`upload-worker-1` through `upload-worker-3`) validate/store different images concurrently. Every successful upload prints its upload ID; failures are isolated and progress reports finished/saved/failed counts. Files are checked by content during upload, so an invalid `.jpg` is reported as a failure. All batch uploads use `auto` categorisation.

Implementation: `BatchImageUploader` uses `Executors.newFixedThreadPool(3)`, `Future` results, `AtomicInteger` work/progress counters, a `ConcurrentLinkedQueue` for results, and synchronized progress output. Only three worker tasks are submitted, and each takes the next image; the executor task queue does not grow with the number of images. Each worker calls Spring's proxied upload service with the authenticated account, obtaining its own transaction. The pool shuts down after the batch. No Python inference is performed inside the upload pool.

Before uploading, the analysis prompt accepts Enter to run analysis sequentially after upload or `--defer` to queue it for later. The analysis phase displays saved categories and status for each upload, retaining failed jobs for retry. Choose `--defer` to leave them queued, then use menu 4 or the enabled Spring web worker. CLI mode itself has no background scheduler. Python must be running for analysis, but is not needed to upload/queue. Upload completion means bytes/database records are saved, not that categorisation is finished. Re-running the folder creates new uploads; no cross-upload deduplication is performed.

For a demonstration, use a folder with several images; include an invalid JPEG-named file to demonstrate isolated failure. Worker output order is intentionally nondeterministic. Large images can use significant memory with three decoders active.

After login, a numbered demo menu appears. Choose **1** to upload and categorise: enter the local image path and press Enter at the category prompt for `auto`. At the analysis prompt, press Enter to analyze now or type `--defer` to save and queue only. The CLI shows validation, upload starting, upload saved with its ID, Python analysis running, and the final saved/suggested category. If analysis fails or is queued, that status is shown explicitly; the image remains saved. Menu upload shows a concise summary; choose analysis/export to inspect the full result.

Menu actions cover uploaded images (list, analysis, retry, JSON export, original/thumbnail export, soft delete), batch upload, and your account profile. Deletions require `yes` confirmation. Exports require a new destination file and do not overwrite existing files. Type `menu` to redisplay options or `0` to log out. Use `help` for CLI usage.

This is a demonstration of backend service operations, not an HTTP endpoint client. Upload creation and content upload are combined into one guided action. Session login/logout use the CLI's own process session; registration is available through `cli signup` or the web app, and browser-specific CSRF and HTTP health routes are not menu operations. Uploads are identified by UUIDs.

1. Start MySQL with the base schema and an existing registered account. Apply `schema/002_image_uploads.sql` and `schema/003_image_analysis.sql` once, in order, if not already applied. Do not reapply the ALTER script on each startup. The CLI logs in existing accounts; create one with `cli signup` or through the web app.

2. Open PowerShell at `backend/python/image-pipeline` and start Python with the model weights cached from your earlier tests:

```powershell
$env:IMAGE_VISION_ENABLED = '1'
$env:IMAGE_PEOPLE_ENABLED = '1'
$env:IMAGE_PEOPLE_TILES = '1'
.\.venv\Scripts\python.exe -m uvicorn image_pipeline.api:create_app --factory --host 127.0.0.1 --port 8001 --workers 1
```

Leave this terminal running. Models load on the first analysis request.

3. Open a second PowerShell terminal at `backend/spring/api`. Configure MySQL and storage:

```powershell
$env:DB_URL = 'jdbc:mysql://localhost:3306/memory_palace'
$env:DB_USERNAME = 'your_mysql_username'
$dbSecret = Read-Host 'MySQL password' -AsSecureString
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', $dbSecret).Password
Remove-Variable dbSecret
$env:STORAGE_ROOT = Join-Path (Get-Location).Path 'data/images'
$env:IMAGE_ANALYSIS_PYTHON_URL = 'http://127.0.0.1:8001'
$env:IMAGE_ANALYSIS_INCLUDE_PEOPLE = 'true'
```

Use the same absolute storage directory as the web backend if you already have uploaded files. The MySQL password is separate from your Memory Palace account password.

4. Build with JDK 21 and Maven. Rebuild after Java code changes, not for each image:

```powershell
mvn package
```

This command compiles and packages the application.

5. Start an authenticated interactive session in the same terminal:

```powershell
java -jar .\target\api-0.0.1-SNAPSHOT.jar cli login
```

6. Enter your account email and password. Choose **1** for single upload or **9** for batch upload, provide the path, and enter `--defer` at the analysis prompt if you want to queue analysis for later. Press Enter there to analyze immediately. Use **3** to view analysis, **4** to retry, and **0** or `logout` to exit. Stop Python separately with Ctrl+C when finished.

### Why an executable JAR?

Java compilation produces JVM bytecode (`.class` files). Packaging creates a JAR containing those classes and resources. Spring Boot's executable JAR also bundles the runtime dependencies and launcher, so `java -jar` can run the backend without manually listing Spring, Hibernate, MySQL driver, and other libraries on the classpath.

The JAR does not include Java itself, MySQL, Python, or model weights. `cli login` selects non-web mode; running the same JAR without `cli` starts the normal web backend.

A JAR is convenient for standalone execution, but it is not required during development. You can run the web backend from your IDE or with `mvn spring-boot:run` without packaging first; Java code is still compiled. For the interactive CLI, `java -jar` is the documented route. Hidden password input uses `System.console()` when available; otherwise the CLI uses ordinary typed input.

The authenticated account is fixed for this session; switching requires logout and a new login. Login lasts only for the current process: no password or login token is saved to disk. When `System.console()` is unavailable, login and commands use ordinary stdin. Password input is visible in that mode, with a notice before the prompt. Password arguments are not supported. Path prompts accept quoted paths; shell operators and redirection are not supported.

Build from `backend/spring/api` with JDK 21:

```powershell
mvn package
java -jar .\target\api-0.0.1-SNAPSHOT.jar cli help
```

Apply schema scripts 002 and 003 first and set `DB_USERNAME`, `DB_PASSWORD`, and optionally `DB_URL`. Set an absolute `STORAGE_ROOT` so web and CLI runs share the same files. Start the Python API in another terminal with `IMAGE_VISION_ENABLED=1` and, for full analysis, `IMAGE_PEOPLE_ENABLED=1`. Then start `cli login` or `cli signup` and use the numbered menu.

Deferred single and batch uploads remain queued. Use menu **4** to process them later, or enable the Spring web worker. CLI mode has no background scheduler. Deferring skips the CLI's immediate analysis attempt; an enabled web worker may still process queued images. Menu **5** exports saved analysis as JSON. Exit codes are 0 for help or normal logout, 1 for signup/login/runtime failure, and 2 for invalid startup arguments. Help needs neither MySQL nor Python.

## Upload storage

Set `STORAGE_ROOT` to an absolute private directory for predictable storage across launches. The default is `./data/images`, relative to the backend working directory (ignored by Git). Never point it at the frontend public directory. Back up this directory together with MySQL.

- `POST /api/uploads`: JSON `{filename, mediaType, sizeBytes, categoryId}` returns an upload ID, authenticated `uploadUrl`, and 15-minute expiry.
- `PUT /api/uploads/{id}/content`: multipart field `file`; requires the same user's session and CSRF header. Completion verifies content, saves the original, generates a thumbnail synchronously, updates the upload record, and returns ready image URLs. Retrying a successful upload returns its existing result.
- `GET /api/uploads`: the current user's ready, undeleted uploads.
- `GET /api/uploads/{id}/thumbnail` and `/original`: ownership-checked images with `Cache-Control: no-store`.
- `DELETE /api/uploads/{id}`: soft deletion; image access is revoked but disk objects remain for future trash recovery/cleanup.

JPEG and PNG only, at most 20 MiB and 25 million pixels. The decoder checks actual content rather than trusting extensions or browser MIME types. Thumbnails are PNG, preserve transparency and aspect ratio, fit in 480 x 480, and do not upscale. Original bytes remain unchanged. Java ImageIO performs decoding and resizing; see [ImageIO documentation](https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/javax/imageio/ImageIO.html). EXIF orientation is not applied yet, so some phone-image thumbnails may appear rotated. No metadata extraction is performed.

Storage keys are generated on the server. The old metadata-only version-creation endpoint has been removed. The local upload URL is an authenticated API route, not a bearer signed URL. There is no separate completion request: the PUT response confirms completion. Invalid uploads can retry within their expiry; expired pending rows and soft-deleted objects require a future retention job. Transaction rollback removes newly written objects; process crashes can still leave orphaned disk objects that need reconciliation.

The development upload list is not paginated yet.

## Existing databases

For an existing database, apply `schema/004_independent_uploads.sql` once before running this version. It preserves deletion status from legacy file records and removes the upload foreign key and file ID column. Legacy file, version, folder, and tag tables are no longer used; their data is left intact. New databases use scripts 002 and 003 and do not need 004. Upload responses no longer include `fileId`; use the upload `id`.
