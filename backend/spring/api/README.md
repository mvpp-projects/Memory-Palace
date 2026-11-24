# Memory Palace API

Selected stack: Spring Boot, Spring Security, JPA, and MySQL. The existing service contains account, folder, file metadata/version, and tag endpoints. React talks directly to Spring Boot; no Express service is needed.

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

`./mvnw.cmd -Dtest=AuthSecurityTests test` runs focused HTTP security tests without a database. The full `./mvnw.cmd test` also boots the application and requires configured MySQL. Java 17 can run the focused tests using `-Djava.version=17`; the default project target remains Java 21.

## Remaining work

- Versioned MySQL migrations and database integration tests.
- Define how files/tags map to the 13 brain categories and photo metadata.
- RTK Query integration for durable library data and pagination.
- Additional image formats, EXIF orientation, and background thumbnail processing.
- Expired-session handling during library use, account recovery, and login rate limits.
- Browser acceptance tests and production deployment.

## Local image uploads

## Python analysis and automatic categories

Upload completion queues analysis atomically with the upload records. Set `IMAGE_ANALYSIS_ENABLED=true` to run the dedicated single-thread background worker. It sends the original bytes to `IMAGE_ANALYSIS_PYTHON_URL` (default `http://127.0.0.1:8001`) outside a database transaction. Start the Python service with vision enabled and its weights cached first. Person detection/descriptions are requested by default: enable `IMAGE_PEOPLE_ENABLED=1` in Python, or set `IMAGE_ANALYSIS_INCLUDE_PEOPLE=false` in Java for scene-only categorisation.

The queue has a 15-minute claim lease, a 10-minute request timeout, and at most three attempts with 30/60-second retry delays. An expired claim can be recovered after a restart. A claim token prevents stale results from overwriting newer attempts. Deleted images discard late results. Python's busy responses are retried like other request failures. Run one Java worker instance per local GPU for the initial setup.

Submit `categoryId: "auto"` to opt into automatic placement. The initial category is `everyday`; a valid vision result replaces it with the first supported non-everyday suggestion, or everyday if that is the only supported suggestion. This is an explicit ordering rule, not a confidence ranking. Family/friends are never inferred automatically. User-selected categories are preserved, while `suggestedCategoryId` exposes the model's primary suggestion. All suggested categories and the entire Python response (EXIF, people, context, versions, unknown future fields) remain in `analysis_json`. Partial outputs are retained and retried; later successful output replaces the snapshot, rather than keeping attempt history.

`GET /api/uploads/{id}/analysis` returns status, attempts, error code, primary suggestion, and full output. `POST /api/uploads/{id}/analysis/retry` queues existing/unprocessed or failed images (requires session and CSRF). Both routes enforce ownership. Upload listings also expose analysis status and suggested category. Existing images are not automatically backfilled. The frontend still needs to offer `auto` and refresh/poll for results; this change implements the backend contract.

## Standalone Java CLI

The same executable JAR supports a non-web CLI. It directly calls Spring services, without starting Tomcat or requiring the frontend. MySQL and Python remain required dependencies; Python inference is not embedded in Java. CLI commands verify the existing account's BCrypt password before accessing images. Database credentials are still required to run this local tool.

### First-run walkthrough

#### Native Java multithreading demo: batch upload

After `cli login`, choose **12 — Batch upload folder** and enter a directory containing JPEG/PNG files. Only immediate files are scanned, not subfolders or symbolic links. Three named platform threads (`upload-worker-1` through `upload-worker-3`) validate/store different images concurrently. Every successful upload prints its upload ID; failures are isolated and progress reports finished/saved/failed counts. Files are checked by content during upload, so an invalid `.jpg` is reported as a failure. All batch uploads use `auto` categorisation.

Implementation: `BatchImageUploader` uses `Executors.newFixedThreadPool(3)`, `Future` results, `AtomicInteger` work/progress counters, a `ConcurrentLinkedQueue` for results, and synchronized progress output. Only three worker tasks are submitted, and each takes the next image; the executor task queue does not grow with the number of images. Each worker calls Spring's proxied upload service with the authenticated account, obtaining its own transaction. The pool shuts down after the batch. No Python inference is performed inside the upload pool.

After uploads finish, the CLI asks whether to run analysis sequentially (default yes). The analysis phase displays saved categories and status for each upload, retaining failed jobs for retry. Choose `n` to leave them queued, then use menu 4 or the enabled Spring web worker. CLI mode itself has no background scheduler. Python must be running for analysis, but is not needed to upload/queue. Upload completion means bytes/database records are saved, not that categorisation is finished. Re-running the folder creates new uploads; no cross-upload deduplication is performed.

For a demonstration, use a folder with several images; include an invalid JPEG-named file to demonstrate isolated failure. Worker output order is intentionally nondeterministic. Large images can use significant memory with three decoders active. Tests verify overlapping execution, the three-worker limit, per-file failure handling, discovery and empty batches without requiring MySQL or GPU inference.

After login, a numbered demo menu appears. Choose **1** to upload and categorise: enter the local image path and press Enter at the category prompt for `auto`. The CLI shows validation, upload starting, upload saved with its ID, Python analysis running, and the final saved/suggested category. If analysis fails or is queued, that status is shown explicitly; the image remains saved. Menu upload shows a concise summary; choose analysis/export to inspect the full result.

Menu actions cover uploaded images (list, analysis, retry, JSON export, original/thumbnail export, soft delete), files (list/create/detail/rename/move/delete/versions/add or remove tags), folders (list/create/rename/move/delete), tags (list/create/rename/delete), and your account profile. Deletions require `yes` confirmation. Exports require a new destination file and do not overwrite existing files. Type `menu` to redisplay options or `0` to log out. Existing text commands still work.

This is a demonstration of backend service operations, not an HTTP endpoint client. Upload creation and content upload are combined into one guided action. Session login/logout use the CLI's own process session; registration remains in the web app, and browser-specific CSRF and HTTP health routes are not menu operations. Files' numeric IDs differ from uploads' UUIDs; the upload list displays both. Image categories and general file tags are separate concepts.

1. Start MySQL with the base schema and an existing registered account. Apply `schema/002_image_uploads.sql` and `schema/003_image_analysis.sql` once, in order, if not already applied. Do not reapply the ALTER script on each startup. The CLI logs in existing accounts; registration is currently through the web app.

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
mvn -DskipTests package
```

This quick-start command skips tests; the focused verification command is below.

5. Start an authenticated interactive session in the same terminal:

```powershell
java -jar .\target\api-0.0.1-SNAPSHOT.jar cli login
```

6. Enter your existing account email and password (hidden with a Java console; otherwise visible typed input). Then run commands at the `memorypalace>` prompt without `--owner`:

```text
analyze --image="..\..\python\image-pipeline\tests\test1.jpeg" --category=auto
status --id=UPLOAD_ID
process --id=UPLOAD_ID
logout
```

Replace `UPLOAD_ID` with the `uploadId` printed by `analyze`. The analysis command waits for one Python attempt and prints the saved result. `logout` exits the Java session; stop Python separately with Ctrl+C when finished.

### Why an executable JAR?

Java compilation produces JVM bytecode (`.class` files). Packaging creates a JAR containing those classes and resources. Spring Boot's executable JAR also bundles the runtime dependencies and launcher, so `java -jar` can run the backend without manually listing Spring, Hibernate, MySQL driver, and other libraries on the classpath.

The JAR does not include Java itself, MySQL, Python, or model weights. `cli login` selects non-web mode; running the same JAR without `cli` starts the normal web backend.

A JAR is convenient for standalone execution, but it is not required during development. You can run the web backend from your IDE or with `mvn spring-boot:run` without packaging first; Java code is still compiled. For the interactive CLI, `java -jar` is the documented route. Hidden password input uses `System.console()` when available; otherwise the CLI uses ordinary typed input.

The authenticated account is fixed for this session; switching requires logout and a new login. Login lasts only for the current process: no password or login token is saved to disk. Direct analyze/process/status commands using `--owner` also prompt for that account's password. When `System.console()` is unavailable, login and commands use ordinary stdin. Password input is visible in that mode, with a notice before the prompt. Password arguments are not supported. The interactive prompt accepts quoted paths, not shell operators or redirection.

Build from `backend/spring/api` with JDK 21:

```powershell
mvn -DskipTests package
java -jar .\target\api-0.0.1-SNAPSHOT.jar cli --help
```

Apply schema scripts 002 and 003 first and set `DB_USERNAME`, `DB_PASSWORD`, and optionally `DB_URL`. Set an absolute `STORAGE_ROOT` so web and CLI runs share the same files. Start the Python API in another terminal with `IMAGE_VISION_ENABLED=1` and, for full analysis, `IMAGE_PEOPLE_ENABLED=1`. Then:

```powershell
java -jar .\target\api-0.0.1-SNAPSHOT.jar cli analyze "--image=..\..\python\image-pipeline\tests\test1.jpeg" "--owner=your-existing-account@example.com" --category=auto > result.json
```

This stores the image, queues analysis, attempts it once immediately, persists categorisation and the full response, prints `{uploadId, analysis}`, and exits. `--defer` only saves and queues. Repeating `analyze` creates a new upload; use the returned ID to inspect or retry instead:

```powershell
java -jar .\target\api-0.0.1-SNAPSHOT.jar cli status --id=UPLOAD_ID --owner=your-existing-account@example.com
java -jar .\target\api-0.0.1-SNAPSHOT.jar cli process --id=UPLOAD_ID --owner=your-existing-account@example.com
```

`process` queues a terminal job again or attempts an eligible queued job; it does not bypass an active lease or retry delay. CLI mode does not run the background scheduler. Failed attempts remain persisted for the next CLI call or enabled web worker. JSON goes to stdout and logs to stderr. Exit codes: 0 successful command, 1 runtime/incomplete analysis, 2 invalid CLI arguments. `status` returns 0 even if the stored analysis is failed. CLI help needs neither database nor Python.

Focused verification: `mvn -Dtest=ImageAnalysisTests,ImagePipelineCliTests,ImageUploadServiceTests,ImageUploadControllerTests,LocalImageStorageTests test`. These tests cover HTTP contract, job transitions, categories, ownership routes, and CLI parsing/file input; a real MySQL/Python end-to-end run is still required.

## Upload storage

Set `STORAGE_ROOT` to an absolute private directory for predictable storage across launches. The default is `./data/images`, relative to the backend working directory (ignored by Git). Never point it at the frontend public directory. Back up this directory together with MySQL.

- `POST /api/uploads`: JSON `{filename, mediaType, sizeBytes, categoryId}` returns an upload ID, authenticated `uploadUrl`, and 15-minute expiry.
- `PUT /api/uploads/{id}/content`: multipart field `file`; requires the same user's session and CSRF header. Completion verifies content, saves the original, generates a thumbnail synchronously, creates the file/version records, and returns ready image URLs. Retrying a successful upload returns its existing result.
- `GET /api/uploads`: the current user's ready, undeleted uploads.
- `GET /api/uploads/{id}/thumbnail` and `/original`: ownership-checked images with `Cache-Control: no-store`.
- `DELETE /api/uploads/{id}`: soft deletion; image access is revoked but disk objects remain for future trash recovery/cleanup.

JPEG and PNG only, at most 20 MiB and 25 million pixels. The decoder checks actual content rather than trusting extensions or browser MIME types. Thumbnails are PNG, preserve transparency and aspect ratio, fit in 480 x 480, and do not upscale. Original bytes remain unchanged. Java ImageIO performs decoding and resizing; see [ImageIO documentation](https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/javax/imageio/ImageIO.html). EXIF orientation is not applied yet, so some phone-image thumbnails may appear rotated. No metadata extraction is performed.

Storage keys are generated on the server. The old metadata-only version-creation endpoint has been removed. The local upload URL is an authenticated API route, not a bearer signed URL. There is no separate completion request: the PUT response confirms completion. Invalid uploads can retry within their expiry; expired pending rows and soft-deleted objects require a future retention job. Transaction rollback removes newly written objects; process crashes can still leave orphaned disk objects that need reconciliation.

Run focused tests with JDK 21:

```powershell
.\mvnw.cmd -Dtest=AuthSecurityTests,LocalImageStorageTests,ImageUploadServiceTests,ImageUploadControllerTests test
```

The full application startup test still needs a running MySQL database with both schema scripts applied. The development upload list is not paginated yet.
