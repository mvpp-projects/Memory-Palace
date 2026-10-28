# Backend documentation status

The selected backend is **Spring Boot + MySQL**, implemented in `../backend/spring/api`. See [backend setup](../backend/spring/api/README.md) and [implementation plan](BACKEND-IMPLEMENTATION-PLAN.md). The Node/Prisma/PostgreSQL proposal below is retained as historical design context and is not the selected stack.

# Memory Palace Backend

## Status

Memory Palace is currently a frontend-only React prototype. Photo fixtures live in `src/data/library.js`, uploads use browser object URLs, and the demo login stores only an email in Web Storage. No API, database, authentication provider, or cloud storage is running yet.

This document defines the recommended backend structure and tools for turning the prototype into a persistent, multi-user application.

## Backend features

- Secure account registration, sign-in, sign-out, and session refresh.
- Per-user photo libraries, categories, favorites, and editable metadata.
- Direct, private image uploads with file type and size validation.
- Generated thumbnails and durable original-image storage.
- Search, filters, sorting, and cursor pagination for large libraries.
- Background extraction of EXIF date/location data and optional category suggestions.
- Authorization on every user-owned resource; users can access only their own memories.

## Recommended tools

| Concern | Recommended tool | Why |
| --- | --- | --- |
| Runtime | Node.js 22 LTS | Matches the frontend toolchain and supports modern JavaScript. |
| API | Express or Fastify | Small, well-supported REST API layer. |
| Database | PostgreSQL | Reliable relational storage for users, photos, categories, and metadata. |
| ORM | Prisma | Type-safe schema migrations and database access. |
| Authentication | Auth.js, Clerk, or JWT with refresh tokens | Secure identity and session management. |
| Object storage | AWS S3, Cloudflare R2, or Supabase Storage | Private, scalable photo and thumbnail storage. |
| Image processing | Sharp | Thumbnail generation, resizing, and format conversion. |
| Background jobs | BullMQ with Redis | EXIF extraction and image processing outside request handling. |
| Validation | Zod | Validates request payloads and environment variables. |
| Tests | Vitest and Supertest | Unit and API integration testing. |
| API documentation | OpenAPI / Swagger | Shareable, testable API contract. |
| Deployment | Docker + Render, Railway, Fly.io, or AWS | Repeatable deployment of the API and worker. |

## Proposed structure

```text
memorypalace/
+-- src/                         # Existing React frontend
+-- public/models/brain.glb
`-- server/
    +-- src/
    |   +-- app.ts               # API application and middleware
    |   +-- server.ts            # HTTP server bootstrap
    |   +-- config/              # Environment validation and configuration
    |   +-- db/                  # Prisma client and migrations
    |   +-- middleware/          # Authentication, errors, rate limiting
    |   +-- modules/
    |   |   +-- auth/            # Accounts and sessions
    |   |   +-- users/           # User profile operations
    |   |   +-- categories/      # User categories and fragment mappings
    |   |   +-- photos/          # Photo metadata, favorites, and search
    |   |   `-- uploads/         # Signed upload URLs and completion
    |   +-- services/            # Storage, image, EXIF, and search adapters
    |   +-- jobs/                # Thumbnail and metadata processing workers
    |   `-- lib/                 # Shared helpers
    +-- prisma/schema.prisma
    +-- tests/
    +-- Dockerfile
    `-- package.json
```

Keep HTTP route handlers thin. Each module should contain a route/controller, input schema, service, and repository so validation, authorization, and persistence remain independently testable.

## Core data model

```text
User 1 -- * Photo
User 1 -- * Category
Photo * -- * Category
Photo 1 -- * UploadAsset
```

### Main entities

| Entity | Essential fields |
| --- | --- |
| `User` | `id`, `email`, `displayName`, `createdAt` |
| `Category` | `id`, `ownerId`, `name`, `description`, `fragmentIndex` |
| `Photo` | `id`, `ownerId`, `title`, `takenAt`, `location`, `favorite`, `status`, `createdAt` |
| `PhotoCategory` | `photoId`, `categoryId` |
| `UploadAsset` | `id`, `photoId`, `storageKey`, `thumbnailKey`, `mimeType`, `sizeBytes` |
| `ProcessingJob` | `id`, `photoId`, `type`, `status`, `error`, `createdAt` |

Store storage keys rather than permanent public image URLs. The API should generate short-lived signed URLs only after checking ownership.

## API outline

All endpoints below require an authenticated user unless noted otherwise.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create an account (if not delegated to an auth provider). |
| `POST` | `/api/auth/login` | Start an authenticated session. |
| `POST` | `/api/auth/logout` | End the current session. |
| `GET` | `/api/me` | Return the authenticated user. |
| `GET` | `/api/categories` | List the user's categories and photo counts. |
| `POST` | `/api/categories` | Create a category. |
| `PATCH` | `/api/categories/:id` | Rename or update a category. |
| `GET` | `/api/photos` | Search/filter photos using `categoryId`, `q`, `year`, `location`, `favoritesOnly`, `sort`, and `cursor`. |
| `GET` | `/api/photos/:id` | Get photo details and authorized image URLs. |
| `PATCH` | `/api/photos/:id` | Update title, metadata, category assignments, or favorite status. |
| `DELETE` | `/api/photos/:id` | Delete metadata and schedule object-storage cleanup. |
| `POST` | `/api/uploads` | Validate a proposed file and return a signed upload URL. |
| `POST` | `/api/uploads/:id/complete` | Confirm the transfer and enqueue processing. |

`GET /api/photos` should return `{ items, nextCursor }`, allowing the gallery to load incrementally rather than downloading an entire collection.

## Upload flow

1. The client sends the filename, MIME type, size, and target category to `POST /api/uploads`.
2. The API validates the request and returns a short-lived, signed object-storage URL.
3. The browser uploads the image directly to storage.
4. The client calls `POST /api/uploads/:id/complete`.
5. A worker verifies the object, generates a thumbnail, extracts safe metadata, and marks the photo `ready` or `failed`.
6. The gallery fetches the ready photo through the normal photo API.

Direct-to-storage uploads keep large file transfers off the API server while retaining server-side authorization.

## Security requirements

- Verify the authenticated user on every route and scope every database query by `ownerId`.
- Never accept an `ownerId` from the browser as an authorization decision.
- Allow only supported image MIME types; validate file signatures after upload, not just browser-provided MIME types.
- Enforce upload size and rate limits; scan uploads if the selected platform supports it.
- Keep buckets private and use short-lived signed URLs.
- Use HTTPS, secure HTTP-only session cookies where applicable, CSRF protection for cookie sessions, and password hashing such as Argon2 if passwords are stored locally.
- Sanitize displayable metadata and return generic errors without storage or database secrets.

## Environment variables

```env
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/memory_palace
AUTH_SECRET=replace-with-a-long-random-secret
STORAGE_BUCKET=memory-palace-private
STORAGE_REGION=your-region
STORAGE_ENDPOINT=https://storage-provider.example
STORAGE_ACCESS_KEY_ID=...
STORAGE_SECRET_ACCESS_KEY=...
REDIS_URL=redis://localhost:6379
CLIENT_ORIGIN=http://localhost:5173
```

Put these in a local `.env` file that is ignored by Git; provide only an `.env.example` with blank placeholders.

## Integration with the existing frontend

Replace the temporary browser stores in `src/data/library.js` and `src/components/fragmentPhotos.mjs` with a small API client. Preserve the current photo shape where possible so `PhotoLibrary.jsx` can continue rendering while it gains loading, retry, empty, and pagination states.

The current browser-only login in `src/App.jsx` should be replaced by an auth provider that exposes the current user and redirects unauthenticated users before opening private libraries. The existing 13 brain fragment categories can initialize default categories, while user-created categories need an explicit fragment allocation or gallery-only fallback.
