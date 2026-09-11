# Memory Palace — Low-level design

## 1. Scope

The intended product stores personal photos and organizes them into searchable categories visualized as active fragments of a 3D brain. This implementation demonstrates discovery and browsing with static fixtures. Login, uploads, storage, and automatic categorization are excluded. Sections marked **proposed** describe future work, not live functionality.

## 2. Component architecture

```mermaid
flowchart TD
  App[App: shared category selection] --> Canvas[React Three Fiber Canvas]
  Canvas --> Brain[Brain: explosion and camera animation]
  Canvas --> Stars[StarField and lighting]
  App --> Panel[FragmentPanel and ScrollSidebar]
  App --> Library[PhotoLibrary: search and filters]
  Data[library.js fixtures and filterPhotos] --> Library
  Library --> Grid[Photo grid and favorites]
  Library --> Details[Native photo detail dialog]
  Brain -->|onViewChange| App
  Library -->|onCategoryChange| App
  App -->|requestedView| Brain
```

App owns shared selection. Brain owns animation details and does not access photo records. PhotoLibrary owns filters and its in-memory collection. No router, global store, or API client is required for this demo.

## 3. Data model

| Field | Type | Meaning |
| --- | --- | --- |
| Category.id | string | Stable semantic ID, e.g. `travel` |
| Category.name | string | User-facing label |
| Category.description | string | Gallery subtitle |
| Category.index | number | Zero-based camera slot |
| Photo.id | string | Stable photo identifier |
| Photo.title | string | Searchable caption |
| Photo.src | string | Seeded remote placeholder URL |
| Photo.categoryIds | string[] | Multiple memberships supported; fixtures use one |
| Photo.takenAt | string | ISO date `YYYY-MM-DD`, lexically sortable |
| Photo.location | string | Searchable display location |
| Photo.people | string[] | Fictional labels, not recognized faces |
| Photo.tags | string[] | Fictional searchable tags |
| Photo.favorite | boolean | Mutable session-only flag |

There are four records per category, 52 total. Metadata is deterministic. Placeholder images have no verified relationship to captions, people, or locations.

## 4. Fragment mapping

Order in `data/library.js` must match `cameraViews` in `brain.jsx`. The offset-based camera resolver normalizes periods when matching GLTF names.

| Index | Category ID | Fragment name |
| --- | --- | --- |
| 0 | travel | Brain_Part_04001_cell009 |
| 1 | family | Brain_Part_04001_cell042 |
| 2 | friends | Brain_Part_04001_cell116 |
| 3 | nature | Brain_Part_04001_cell113 |
| 4 | celebrations | Brain_Part_04001_cell059 |
| 5 | food | Brain_Part_04001_cell033 |
| 6 | pets | Brain_Part_04001_cell089 |
| 7 | city | Brain_Part_04001_cell017 |
| 8 | adventure | Brain_Part_04001_cell148 |
| 9 | art | Brain_Part_04.001_cell115 |
| 10 | work | Brain_Part_04.001_cell010 |
| 11 | everyday | Brain_Part_04_cell056 |
| 12 | quiet | Brain_Part_04_cell037 |
| 13 | all | Overview; not a category fragment |

## 5. State and contracts

| Owner | State | Initial value / behavior |
| --- | --- | --- |
| App | view | index -1, exploded false, introductory caption |
| App | categoryId | `all`; changed by camera or dropdown |
| App | requestedView | null, then `{ index }`; a fresh object marks each request |
| Brain | hasExploded | ref false; set once when explosion starts |
| Brain | cameraMove | Transform, elapsed-time, duration, and zoom refs |
| Brain | lastRequestedView | Deduplicates requests across parent re-renders |
| PhotoLibrary | items | Fixtures, updated immutably for favorites |
| PhotoLibrary | query, year, location | Empty strings |
| PhotoLibrary | favoritesOnly | false |
| PhotoLibrary | sort | `newest`, `oldest`, or `title` |
| PhotoLibrary | selectedId | null or ID resolved against current items |

`Brain({ onViewChange, requestedView })` reports `{ index, name, total, exploded }` when a transition begins. App replaces the internal mesh name with the category label. Requests before explosion are consumed without moving the camera. After explosion a new request begins or retargets a transition from the current camera transform.

`PhotoLibrary({ categoryId, onCategoryChange })` receives controlled category selection and emits a category ID. Search and filters persist across category changes; a new category may have zero matching records.

## 6. Interaction flows

### Explosion and exploration

1. A brain click passes drag-distance and repeated-click guards.
2. The explosion action starts and `hasExploded` becomes true.
3. `moveCameraToView(camera, 0)` immediately starts the existing 1.2-second eased transition.
4. The callback selects Travel in App and the gallery.
5. Orbit controls are disabled while moving, synchronized at the destination, then re-enabled.
6. Canvas wheel input accumulates to a threshold and advances through views with wraparound. Wheel events during a transition are ignored. Gallery scrolling is independent.

### Category selection

The dropdown emits an ID; App updates its category and sends a mapped index to Brain. After explosion, Brain moves and reports the view back. Request deduplication prevents that callback's render from restarting the same transition. `all` maps to overview index 13.

### Search and filtering

`filterPhotos(items, filters)` applies category membership, year prefix, exact location, and favorites using AND semantics. Case-insensitive search requires every whitespace-separated term to occur in combined title/location/people/tags/category-name text. This is substring search, not semantic or fuzzy search. Sorting operates on the filtered copy without mutating the input.

Reset clears query, year, location, and favorites-only; category and sort remain selected. Category counts represent all records in that category, while the result count reflects current filters.

### Details and favorites

Cards open a native modal dialog. The browser contains focus, the Close button receives initial focus, and Escape closes it. Favorites update shared items so grid and dialog agree. Removing a favorite under favorites-only removes the card from results while keeping its detail view open until dismissed.

## 7. Layout, accessibility, and failures

Desktop displays the scene beside an independently scrolling library. At 850px and below, the scene stacks above the gallery. Inputs have visible labels; favorite buttons expose `aria-pressed`; counts use a status region; focus indicators remain visible. Keyboard users can explore all photos through the category dropdown independently of the scene.

Images load lazily and show text placeholders on failure. The scene currently uses a null Suspense fallback; dedicated model-load and WebGL error screens remain future work. Browser rendering, camera framing, and mobile interaction need manual verification before presentation.

## 8. Navbar and login integration — proposed

Use `AuthProvider → Router → AppShell(Navbar, route content)`. Login/register pages and the library should be sibling routes. Authentication and navigation should live outside Canvas and Brain.

Agree on an auth context such as `{ user, status, signIn, signOut }`, where status distinguishes loading, anonymous, and authenticated states. A protected route waits for loading, redirects anonymous users, and renders App for authenticated users. These interfaces are not implemented here.

For navbar-owned search, lift `query` into App and pass `query/onQueryChange` to both components. Subtract navbar height from `.palace-layout`, currently `100dvh` on desktop. Reconcile the broad element styles in `index.css` with shared navbar/login styles at integration time.

## 9. Backend integration — proposed

Introduce a library service to replace imported fixtures, with explicit loading, error, retry, and pagination states. Preserve stable IDs and authorize every user-owned resource server-side.

| Endpoint | Purpose |
| --- | --- |
| GET /api/categories | User category list and counts |
| GET /api/photos?categoryId=&q=&year=&location=&favoritesOnly=&sort=&cursor= | Paginated `{ items, nextCursor }` with matching filters |
| GET /api/photos/:id | Full metadata and image URLs |
| PATCH /api/photos/:id | Change favorite or editable metadata |
| POST /api/uploads | Request upload authorization for name, MIME type, and size |
| POST /api/uploads/:id/complete | Confirm transfer and enqueue processing |

Future records should add `ownerId`, storage keys, thumbnail/original URLs, creation timestamp, processing status (`pending`, `processing`, `ready`, `failed`), and metadata provenance/confidence. Authentication determines ownership; client-supplied owner IDs must not grant access. Private storage should use authorized or expiring image URLs.

Processing can extract dates and locations from EXIF and infer categories asynchronously. Distinguish manual edits from inferred values. Multiple category membership is already representable. Large collections need server filtering, pagination, thumbnails, and virtualization. Dynamic categories beyond 13 require a fragment-allocation or grouping design.

## 10. Validation

Run `node --test src/data/library.test.mjs` for fixture integrity, compound filtering, case-insensitive search, empty results, sorting, and non-mutation. Run `npm run build` separately for compilation.

Implementation verification: production build and all five data tests passed. Targeted ESLint checks passed for App, PhotoLibrary, and library data. Brain still reports React Hooks immutability errors for imperative Three.js controls/material mutations; project-wide lint is not clean. No browser visual verification was performed in this environment. The build reports a large JavaScript chunk from the 3D application.

Manual acceptance checklist:

- Explosion immediately pans to Travel and displays four unfiltered photos.
- Canvas scrolling visits all categories and overview, forward and backward.
- Dropdown selection after explosion synchronizes camera and gallery.
- Searching Aarav with Manali and 2024 returns the first photo in a category.
- Contradictory filters show an empty state; Reset restores category results.
- Favorite changes synchronize grid and dialog, including favorites-only mode.
- Dialog opens from keyboard activation, closes with Escape, and returns focus.
- Narrow layouts have no horizontal overflow.
- Blocked image requests show placeholders without disabling search.
- Reload restores fixture values and clears session-only changes.
