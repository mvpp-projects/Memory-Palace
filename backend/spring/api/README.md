# Memory Palace API

Selected stack: Spring Boot, Spring Security, JPA, and MySQL. The existing service contains account, folder, file metadata/version, and tag endpoints. React talks directly to Spring Boot; no Express service is needed.

## Local startup

1. Install JDK 21 and select it with `JAVA_HOME`.
2. Start MySQL and apply the SQL in [the database schema](../../../memorypalace/DATABASE-STRUCTURE-README.md) to a new database. Existing databases must already match that schema. Hibernate validates tables; it does not create or alter them.
3. Apply `schema/002_image_uploads.sql` to the same database once, after the base schema.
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
