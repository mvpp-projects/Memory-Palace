# Memory Palace Backend Implementation Plan

Confirmed stack: Spring Boot + MySQL. The service already exists at `../backend/spring/api`; React calls it directly. Express is not part of the current implementation. See `../backend/spring/api/README.md` for startup and milestone status.

## Current project state

Memory Palace is a React 19 and Vite frontend. The current login is a browser-only demo in `src/App.jsx`, and `src/data/library.js` supplies seeded photo and category data. The interactive brain scene uses 13 predefined fragment categories. There is no persistent API or database in the project yet.

This plan introduces a Spring Boot backend, an optional Express backend-for-frontend (BFF), Redux Toolkit for shared application data, and React Context for app-wide session state.

## Architecture decisions

### Spring Boot: main backend

Spring Boot owns the domain rules and persistent data. It will provide REST endpoints for authentication, users, categories, photos, and uploads; authorize access to user-owned data; and read/write the database. MySQL is a suitable relational database for the user, category, photo, and upload metadata relationships.

### Express: optional backend-for-frontend

Use Express only if the project needs a frontend-facing aggregation or proxy layer. It can expose a compact API to React and call Spring Boot while keeping service credentials off the browser. Keep it stateless and thin: business rules, authorization decisions, and database access stay in Spring Boot.

Running both backend services adds deployment, networking, and error-handling work. If Express has no specific BFF responsibility, have React call Spring Boot directly and omit Express.

### Redux Toolkit and Context API

- **Redux Toolkit** owns shared, frequently updated application data: photo results, categories, filters, pagination, and upload status. Prefer RTK Query for API requests and caching, with slices for client-only state that needs to be shared.
- **React Context** owns app-wide concerns that change infrequently, such as the current authenticated user/session and possibly theme.
- Keep each piece of state in one place. Do not duplicate Redux data in Context or keep server data in both a Redux slice and RTK Query cache.
- Keep local presentation state (such as an open modal or transient animation state) in the component that uses it unless other parts of the UI need to coordinate it.

## Proposed repository layout

```text
memorypalace/
├── src/                         # Existing React/Vite frontend
│   ├── app/                     # Redux store and API setup
│   ├── features/                # Feature state and UI integrations
│   ├── contexts/                # Session/auth context
│   └── services/                # Frontend API client/configuration
├── backend/
│   ├── spring/                  # Spring Boot domain API
│   └── express-bff/             # Optional Express frontend-facing API
├── docs/
│   └── api-contract.md          # Shared request/response contract
└── BACKEND-IMPLEMENTATION-PLAN.md
```

The exact module layout can follow the generated Spring Boot and Express conventions when those projects are created.

## Implementation phases

### 1. Settle the API contract and service boundaries

Map current screens and interactions to API operations: login/session, listing categories, browsing and filtering photos, toggling favorites, editing metadata, and uploads. Define request/response shapes, validation errors, pagination, and authentication behavior in a shared API contract before implementing both services.

Decide whether Express is needed for specific BFF work. If retained, define which browser-facing calls it aggregates or proxies and make Spring Boot the single source of domain and persistence behavior.

### 2. Establish the Spring Boot service

Create a Spring Boot REST application with configuration profiles, environment-based secrets, request validation, centralized error responses, database migrations, and a MySQL connection. Implement domain modules for users/authentication, categories, photos, and uploads.

Start with user, category, and photo metadata operations. Every query for private records must be scoped to the authenticated user. Do not trust a browser-supplied owner ID for authorization.

### 3. Add authentication and authorization

Choose an authentication approach before connecting private photo data. Use a mature identity provider or implement secure server-managed sessions/tokens with appropriate password hashing and refresh/session handling. For cookie-based sessions, configure HTTP-only, Secure, and SameSite attributes, CSRF protection where applicable, and matching CORS settings.

Expose the current-user/session endpoint and ensure private API operations reject unauthenticated requests. Replace the demo email stored in Web Storage; do not store long-lived authentication secrets in localStorage.

### 4. Implement Express BFF if its role is clear

Create Express routes that adapt or combine the calls the frontend needs. Have Express call Spring Boot over an internal service URL, forward session identity safely, and return the agreed API response shapes. Do not add a second database, duplicate authorization logic, or reimplement business rules in Express.

If the BFF is unnecessary, skip this phase and configure the frontend to call Spring Boot directly.

### 5. Add Redux Toolkit and Context to the frontend

Install Redux Toolkit and React Redux, configure a store, and mount the provider in `src/main.jsx`. Add RTK Query endpoints for categories, photo search/details, metadata updates, favorites, and upload lifecycle. Use tags/invalidation or cache updates so the gallery reflects mutations.

Add an auth/session Context provider for current-user loading, sign-in/sign-out actions, and route-level access. Keep transient component state local and use Redux only where state is shared or server-backed.

### 6. Connect the existing screens incrementally

Replace the seeded fixture source in `src/data/library.js` with API-backed category/photo queries. Replace the demo login handler in `src/App.jsx` with the session flow and protect the private brain/library route. Preserve the photo shape where practical so `PhotoLibrary.jsx` can be migrated in small steps.

Add loading, retry/error, empty, and paginated states to the gallery. Keep UI rendering functional while each endpoint is introduced, rather than changing the whole app at once.

### 7. Add private image upload and processing

Store image files in private object storage and keep storage keys in the database instead of permanent public URLs. A recommended flow is:

1. The client requests an upload after providing filename, MIME type, size, and category.
2. Spring Boot validates user access and file constraints, creates a pending photo/upload record, and returns a short-lived signed upload URL.
3. The browser uploads directly to private storage.
4. The client notifies the API that the upload completed.
5. A background worker verifies the stored object, generates a thumbnail, extracts allowed metadata, and marks the photo ready or failed.
6. The photo API returns short-lived authorized image URLs for display.

Add MIME and size limits, file-signature checks, ownership checks, and cleanup for abandoned or deleted uploads.

### 8. Deploy and document

Document local startup for the frontend, Spring Boot, database, and optional Express service. Provide `.env.example` files without secrets. Configure production service URLs, HTTPS, CORS/session policy, private storage, database migrations, logging, and API documentation (for example, OpenAPI).

## Initial API outline

All endpoints below are authenticated unless specified otherwise. Exact paths and payloads should be finalized in the API contract.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create an account, if authentication is managed locally. |
| `POST` | `/api/auth/login` | Start a session. |
| `POST` | `/api/auth/logout` | End the current session. |
| `GET` | `/api/me` | Return the authenticated user. |
| `GET` | `/api/categories` | List the user's categories and photo counts. |
| `POST` | `/api/categories` | Create a category. |
| `PATCH` | `/api/categories/{id}` | Update category details. |
| `GET` | `/api/photos` | Search and paginate photos by category, query, year, location, favorites, and sort order. |
| `GET` | `/api/photos/{id}` | Return photo details and authorized image URLs. |
| `PATCH` | `/api/photos/{id}` | Update title, metadata, category assignments, or favorite state. |
| `DELETE` | `/api/photos/{id}` | Delete photo metadata and schedule stored-file cleanup. |
| `POST` | `/api/uploads` | Validate an upload request and create a signed upload URL. |
| `POST` | `/api/uploads/{id}/complete` | Confirm transfer and schedule image processing. |

Photo listings should use a response such as `{ "items": [], "nextCursor": null }` so large libraries can load incrementally.

## Data model starting point

```text
User 1 ── * Photo
User 1 ── * Category
Photo * ── * Category
Photo 1 ── * UploadAsset
```

Suggested entities:

| Entity | Example fields |
| --- | --- |
| `User` | `id`, `email`, `displayName`, `createdAt` |
| `Category` | `id`, `ownerId`, `name`, `description`, `fragmentIndex` |
| `Photo` | `id`, `ownerId`, `title`, `takenAt`, `location`, `favorite`, `status`, `createdAt` |
| `PhotoCategory` | `photoId`, `categoryId` |
| `UploadAsset` | `id`, `photoId`, `storageKey`, `thumbnailKey`, `mimeType`, `sizeBytes` |
| `ProcessingJob` | `id`, `photoId`, `type`, `status`, `error`, `createdAt` |

## Brain fragment category decision

The frontend has 13 fixed fragment categories and camera views. Keep those as system defaults with stable IDs and scene indexes. Decide whether user-created categories are gallery-only or can be assigned to a fragment. A safe initial approach is to keep custom categories in the gallery and map only the 13 defaults to brain fragments; this avoids changing the scene/navigation behavior while the backend is introduced.

## Security and operational requirements

- Enforce authentication and ownership on every private resource operation.
- Validate all request data on the server and return consistent, non-sensitive errors.
- Keep database credentials, signing keys, and storage secrets on the server.
- Keep object storage private and issue short-lived URLs only after ownership checks.
- Apply upload limits and request rate limits; inspect actual file signatures after upload.
- Use HTTPS in deployed environments and restrict CORS to known frontend origins.
- Keep secrets in environment/secret management and commit only placeholder examples.

## Definition of done for the first backend milestone

- A user can sign in and retrieve their own session/profile.
- Categories and photo metadata are persisted in MySQL and scoped to that user.
- The frontend loads categories and paginated photos through the agreed API.
- Redux Toolkit/RTK Query owns shared server data; Context owns session state.
- Unauthenticated access and cross-user reads/updates are rejected.
- The gallery presents loading, error, empty, and populated states.
- The service boundary is documented, including whether Express BFF is included and why.
