# Memory Palace system overview

## 1. System context

The GUI and CLI flows are documented independently below. They can be performed by the same person, and Python analysis is part of Memory Palace rather than an external AI provider.

### GUI flow

```mermaid
%% GUI system-context view: the web application flow is shown independently from the CLI.
%% Local Python analysis remains inside Memory Palace; no external runtime AI provider is shown.
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#fff1f2","primaryTextColor":"#7f1d1d","primaryBorderColor":"#dc2626","secondaryColor":"#ffffff","tertiaryColor":"#fee2e2","lineColor":"#dc2626","textColor":"#7f1d1d"}}}%%
flowchart LR
    owner["Web account holder<br/>Person using the browser application"]
    palace["Memory Palace<br/>Web application flow<br/>Stores photos, presents a 3D library,<br/>and analyzes images with local AI"]

    owner -->|"Registers, signs in, uploads and browses photos"| palace
    palace -->|"Displays the photo library, stored images<br/>and analysis results"| owner

```

### CLI flow

```mermaid
%% CLI system-context view: the local command-line flow is shown independently from the GUI.
%% Local Python analysis remains inside Memory Palace; no external runtime AI provider is shown.
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#fff1f2","primaryTextColor":"#7f1d1d","primaryBorderColor":"#dc2626","secondaryColor":"#ffffff","tertiaryColor":"#fee2e2","lineColor":"#dc2626","textColor":"#7f1d1d"}}}%%
flowchart LR
    operator["Local CLI user<br/>Person with an account and local backend access"]
    palace["Memory Palace<br/>CLI application flow<br/>Stores photos and analyzes images with local AI"]

    operator -->|"Signs in, batch uploads, manages images<br/>and runs image analysis"| palace
    palace -->|"Returns upload outcomes, library data,<br/>analysis, category suggestions and exports"| operator

```

## 2. System diagram

This container-level view expands the system boundary into applications and data stores. The CLI and web backend are alternate modes of the same Java application and share service code.

```mermaid
%% Container-level system view; expands the GUI and CLI context views.
%% CLI and web modes share Java service code; CLI does not call the web API.
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#fff1f2","primaryTextColor":"#7f1d1d","primaryBorderColor":"#dc2626","secondaryColor":"#ffffff","tertiaryColor":"#fee2e2","lineColor":"#dc2626","textColor":"#7f1d1d"}}}%%
flowchart TB
    owner["Account holder"]
    operator["Local CLI user"]

    subgraph palace["Memory Palace - system boundary"]
        web["React browser application<br/>Login, photo library and 3D Palace"]
        api["Spring Boot web backend<br/>Session authentication and CSRF<br/>Upload services and optional analysis worker"]
        cli["Java CLI - alternate execution mode<br/>Account authentication and shared services<br/>Batch uploads and explicit analysis commands"]
        database[("MySQL<br/>Users, uploads, categories,<br/>analysis jobs and full result JSON")]
        images[("Private local image storage<br/>Originals and thumbnails")]
        python["Python FastAPI service<br/>Validation and metadata extraction<br/>Faster R-CNN person detection<br/>Qwen scene and person descriptions"]
        weights[("Cached model weights<br/>Loaded locally for GPU inference")]

        web -->|"HTTP /api requests<br/>Session cookie and CSRF for mutations"| api
        api -->|"JSON responses and image content"| web
        api -->|"JPA reads and writes<br/>Persists and claims analysis jobs"| database
        cli -->|"Shared JPA services<br/>Persists and claims analysis jobs"| database
        api -->|"Saves and reads image bytes"| images
        cli -->|"Saves, reads and exports image bytes"| images
        api -->|"Worker sends original bytes<br/>POST /v1/analyze"| python
        cli -->|"Command sends original bytes<br/>POST /v1/analyze"| python
        python -->|"JSON response to original request"| api
        python -->|"JSON response to original request"| cli
        python -->|"Loads model weights"| weights
    end

    owner -->|"Uses browser"| web
    operator -->|"Runs local commands"| cli

```

Analysis runs in the optional Java background worker or through explicit CLI commands. Python returns JSON on the original HTTP request; there is no callback. Java persists the results. Model weights are cached locally before runtime. Semantic search is planned and is not shown as implemented.

Editable sources: [GUI context](01a-gui-system-context.mmd), [CLI context](01b-cli-system-context.mmd), [system](02-system.mmd). These are simplified C4-style views based on the repository. Reviewed manually; not renderer-validated.

## 3. Components diagram

This view expands the Java backend into components. React, Python, MySQL and disk storage remain outside the Java boundary. CLI entry points use the shared services in non-web mode; they do not send HTTP requests to the web backend. Solid arrows represent calls or data access, and dotted arrows represent exception handling.

```mermaid
%% Component view: expands the Java backend from 02-system.mmd.
%% CLI entry points use the same services in alternate non-web mode.
%% Solid arrows show calls or data access; dotted arrows show error handling.
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#fff1f2","primaryTextColor":"#7f1d1d","primaryBorderColor":"#dc2626","secondaryColor":"#ffffff","tertiaryColor":"#fee2e2","lineColor":"#dc2626","textColor":"#7f1d1d"}}}%%
flowchart TB
    web["React frontend<br/>Neighbor application"]
    operator["Local CLI user"]

    subgraph java["Java backend - components shared by web and CLI modes"]
        subgraph http["Web entry points"]
            security["SecurityConfiguration / Spring Security<br/>Session authentication, BCrypt and CSRF"]
            auth["AuthController<br/>Register, login, logout and CSRF token"]
            users["UserController<br/>Current account profile"]
            uploads["ImageUploadController<br/>Upload, list, serve, delete and retry analysis"]
            health["HealthController<br/>Health endpoint"]
            errors["ApiExceptionHandler<br/>Maps handled exceptions to HTTP problem responses"]
        end

        subgraph cli["CLI entry points - alternate non-web mode"]
            commands["ImagePipelineCli / CliMenu<br/>Interactive commands and exports"]
            login["CliLogin<br/>Verify account password with BCrypt"]
            batch["BatchImageUploader<br/>Three concurrent upload workers"]
        end

        service["ImageUploadService<br/>Ownership and upload validation<br/>Save, list, soft-delete and queue analysis"]
        worker["ImageAnalysisWorker<br/>Optional single-thread scheduled worker"]
        jobs["ImageAnalysisJobs<br/>Claim jobs, manage leases and retries<br/>Persist results and automatic category"]
        processor["ImageAnalysisProcessor<br/>Coordinate inference and record outcome"]
        client["PythonImageAnalyzer<br/>Read original, call Python, validate response<br/>Select free-form category suggestion"]
        storage["ImageStorage / LocalImageStorage<br/>Validate image content<br/>Store originals and create thumbnails"]
        userRepo["UserAccountRepository<br/>JPA account access"]
        uploadRepo["ImageUploadRepository<br/>JPA upload access and job locking"]
    end

    database[("MySQL<br/>users and image_uploads")]
    images[("Private local disk<br/>Originals and thumbnails")]
    python["Python FastAPI service<br/>Neighbor application<br/>Metadata, person detection and Qwen inference"]

    web -->|"HTTP /api with session cookie<br/>CSRF header on mutations"| security
    security -->|"Routes allowed requests"| auth
    security --> users
    security --> uploads
    security --> health
    security -->|"Loads credentials"| userRepo
    auth -->|"Creates or reads account"| userRepo
    users -->|"Reads account"| userRepo
    auth -.->|"Handled exceptions"| errors
    uploads -.->|"Handled exceptions"| errors
    users -.->|"Handled exceptions"| errors
    uploads --> service
    uploads -->|"Reads authorized image content"| storage

    operator --> commands
    commands --> login
    login --> userRepo
    commands -->|"Profile lookup"| userRepo
    commands --> batch
    commands --> service
    batch -->|"Concurrent service calls"| service
    commands -->|"Claims requested job"| jobs
    commands -->|"Runs analysis explicitly"| processor

    service --> userRepo
    service -->|"Upload state and queued analysis"| uploadRepo
    service --> storage
    worker -->|"Claims eligible job"| jobs
    worker -->|"Processes claimed job"| processor
    processor --> client
    processor -->|"Saves outcome or schedules retry"| jobs
    jobs -->|"Locks and updates job rows"| uploadRepo
    client -->|"Reads original bytes"| storage
    client -->|"POST /v1/analyze<br/>Waits for JSON response; no callback"| python
    userRepo --> database
    uploadRepo --> database
    storage --> images

```

Editable source: [components](03-components.mmd). Manually reviewed against the Java source; not renderer-validated.

## 4. Activity diagram

Upload and analysis workflow, including failures, retries and stale-result protection. This is a simplified activity view using Mermaid flowchart notation. A repeated content request for an already-ready upload returns its existing result; that shortcut is omitted for readability.

```mermaid
%% Simplified activity diagram expressed with Mermaid flowchart notation.
%% Scope: authenticated upload and optional asynchronous analysis; no callback.
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#fff1f2","primaryTextColor":"#7f1d1d","primaryBorderColor":"#dc2626","secondaryColor":"#ffffff","tertiaryColor":"#fee2e2","lineColor":"#dc2626","textColor":"#7f1d1d"}}}%%
flowchart TD
    start(["Start"]) --> credentials["Sign in through web or CLI"]
    credentials --> authenticated{"Authentication succeeds?"}
    authenticated -->|No| loginError["Display authentication error"]
    loginError --> credentials
    authenticated -->|Yes| choose["Choose image and category<br/>CLI or API can request auto"]
    choose --> initiate["Validate upload metadata<br/>Create pending upload with expiry"]
    initiate --> content["Submit image content<br/>Web mutations require CSRF"]
    content --> valid{"Owned, pending, unexpired<br/>and valid image content?"}
    valid -->|No| uploadError["Return upload error"]
    uploadError --> choose
    valid -->|Yes| save["Save original and generate thumbnail"]
    save --> commit{"Database commit succeeds?"}
    commit -->|No| rollback["Attempt cleanup of newly stored files<br/>Return failure"]
    rollback --> choose
    commit -->|Yes| queued["Upload ready; analysis queued<br/>Image available before analysis finishes"]
    queued --> runner{"Enabled worker or explicit CLI analysis?"}
    runner -->|No| pending(["Remains queued until a runner is available"])
    runner -->|Yes| claim["Claim eligible job<br/>Increment attempt and set 15-minute lease"]
    claim --> request["Java sends original bytes to Python<br/>Waits for response up to 10 minutes"]
    request --> python["Python validates image and extracts metadata<br/>Optional person detection and descriptions<br/>Scene analysis and category suggestions"]
    python --> response{"Usable HTTP response,<br/>matching hash and schema?"}
    response -->|No| requestError["Record request failure"]
    response -->|Yes| result["Read full JSON, completion status<br/>and first valid category suggestion"]
    requestError --> current{"Claim token current and upload ready?"}
    result --> current
    current -->|No| discard(["Discard stale or deleted-upload result"])
    current -->|Yes| persist["Save available JSON and category suggestion<br/>Apply suggestion only when auto is selected"]
    persist --> complete{"Analysis complete?"}
    complete -->|Yes| success(["Mark complete"])
    complete -->|No| attempts{"Fewer than 3 attempts?"}
    attempts -->|Yes| retry["Queue retry after 30 or 60 seconds<br/>Image remains available"]
    retry --> runner
    attempts -->|No| failed(["Mark failed; retain image and available results<br/>Explicit retry can reset attempts"])

```

## 5. Data flow diagram

Logical level-1 DFD: rectangles represent external actors, rounded nodes represent processes, and cylinders represent data stores. Arrows identify data rather than execution order. D1 and D2 share MySQL; Python analysis is inside the system boundary. Frontend presentation is abstracted into the web interaction. CLI authentication is process-local, while D4 applies to web sessions.

```mermaid
%% Logical level-1 DFD of Memory Palace. Arrows carry data, not execution order.
%% Rectangles: external actors. Rounded nodes: processes. Cylinders: stores.
%% D1 and D2 are tables in the same MySQL database; D4 is web server session state.
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#fff1f2","primaryTextColor":"#7f1d1d","primaryBorderColor":"#dc2626","secondaryColor":"#ffffff","tertiaryColor":"#fee2e2","lineColor":"#dc2626","textColor":"#7f1d1d"}}}%%
flowchart TB
    browser["E1: Web account holder"]
    cli["E2: Local CLI user"]

    subgraph palace["Memory Palace - logical data processing"]
        auth("1.0 Authenticate and manage accounts<br/>Web authentication and CLI credential check")
        upload("2.0 Validate and store uploads<br/>Ownership, image validation and thumbnails")
        analyze("3.0 Coordinate analysis<br/>Claims, retries and result validation")
        python("4.0 Analyze image in Python<br/>Metadata, detection and Qwen descriptions")
        library("5.0 Retrieve and manage library<br/>Ownership checks, exports and soft deletion")

        accounts[("D1: Users<br/>Email, password hash and profile")]
        records[("D2: Image uploads<br/>Ownership, storage keys, categories,<br/>job state and analysis JSON")]
        images[("D3: Private image files<br/>Originals and thumbnails")]
        sessions[("D4: Web session state<br/>Authentication and CSRF token")]
        models[("D5: Cached model weights")]
    end

    browser -->|"Registration details or login credentials"| auth
    cli -->|"Existing account credentials"| auth
    auth -->|"Account profile, session cookie and CSRF token"| browser
    auth -->|"Authenticated account or error"| cli
    auth -->|"New account with BCrypt password hash"| accounts
    accounts -->|"Stored password hash and profile"| auth
    auth -->|"Authentication context and CSRF state"| sessions
    sessions -->|"Existing authentication context"| auth

    browser -->|"Image bytes, metadata, category, session and CSRF"| upload
    cli -->|"Image bytes, metadata, category and authenticated account"| upload
    sessions -->|"Web authentication and CSRF state"| upload
    accounts -->|"Owner account"| upload
    upload -->|"Pending or ready record and queued job fields"| records
    upload -->|"Original bytes and generated thumbnail"| images
    upload -->|"Upload ID, status, URLs or error"| browser
    upload -->|"Upload ID and save outcome"| cli

    records -->|"Eligible job, storage key and claim state"| analyze
    images -->|"Original image bytes"| analyze
    analyze -->|"Image bytes and requested analysis options"| python
    models -->|"Detector and vision model weights"| python
    python -->|"JSON response: hash, stages, descriptions and categories"| analyze
    analyze -->|"Lease, attempts, result JSON, category and status"| records
    cli -->|"Upload ID for explicit analysis"| analyze
    analyze -->|"Analysis command outcome"| cli

    browser -->|"Library, image or deletion request and session data"| library
    cli -->|"List, analysis, export, delete or retry request"| library
    sessions -->|"Web authentication and CSRF state"| library
    records -->|"Owned upload metadata and stored analysis"| library
    images -->|"Original or thumbnail bytes"| library
    library -->|"Soft-delete state or reset analysis job"| records
    library -->|"Library metadata, images and operation outcome"| browser
    library -->|"Metadata, analysis JSON, exported bytes and outcome"| cli

```

Editable sources: [activity](04-activity.mmd), [DFD](05-dfd.mmd). Manually reviewed against the implementation; not renderer-validated.
