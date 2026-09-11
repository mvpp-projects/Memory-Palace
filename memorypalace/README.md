# Memory Palace

A photo library explored through a 3D brain. Each glowing fragment represents a category of memories. The intended product lets users create an account, upload photos, and rediscover them through automatically assigned categories and searchable metadata.

This is a **frontend demo** with 52 sample photos, fictional metadata, 13 categories, and a working gallery. Authentication, uploads, storage, and automatic categorization are not implemented. Home (`/`), demo login (`/login`), and the brain (`/brain`) share a navbar. Demo login stores only the email in session storage, or local storage when Remember me is selected; it does not authenticate an account or save passwords. The brain is also available without signing in.

Production hosting must rewrite application routes such as `/brain` and `/login` to `index.html` so direct links and refreshes work with BrowserRouter.

## Run locally

From the repository root:

```sh
cd memorypalace
npm ci
npm run dev
```

Use Node 20.19+ in the 20.x line, or Node 22.12+ (the installed Vite package's engine requirement). Open the URL printed by Vite. The scene needs WebGL and `public/models/brain.glb`. Sample images need an internet connection to `picsum.photos`; failures show placeholders while keeping metadata and actions available.

```sh
npm run build
npm run preview
npm run lint
node --test src/data/library.test.mjs
```

## Demo walkthrough

1. Click the brain. The explosion immediately starts a camera transition to **Travel** and displays its photos.
2. Scroll over the brain to visit categories and the all-memories overview. Drag to orbit the view.
3. Choose a category in the gallery's **Fragment** dropdown. After explosion, the camera moves to the matching fragment. Before explosion, only the gallery changes; exploding always begins with Travel.
4. Search titles, people, locations, tags, and category names. Try `Aarav` in Travel or `outdoors` in All memories.
5. Combine year, location, and favorites filters, then change sorting. Reset filters preserves category and sort order.
6. Open a photo for metadata and toggle favorites. Close the dialog with its button or Escape.

Favorites reset on refresh. Placeholder photographs are not guaranteed to depict the fictional captions or categories; this demonstrates browsing, not image classification.

## Code and team integration

- `src/App.jsx`: coordinates category selection, scene, and gallery.
- `src/components/brain.jsx`: explosion, camera views, and wheel navigation.
- `src/components/PhotoLibrary.jsx`: search, filters, grid, favorites, and detail dialog.
- `src/data/library.js`: category definitions, sample records, and pure filtering function.
- `src/index.css`: responsive layout and styling.
- [Low-level design](docs/LLD.md): state, data models, flows, fragment mapping, and proposed API contracts.

**Navbar owner:** mount navigation above App in a shared shell. Adjust `.palace-layout` height for the navbar, for example `calc(100dvh - var(--navbar-height))`. If navbar search is needed, lift `query` into App and pass controlled props.

**Login owner:** add login/register routes and an auth provider in the shell; mount App as the library route. The demo currently operates independently of authentication.

**Backend owner:** replace fixtures with a library data service, preserving stable photo/category IDs. Implement authorized uploads, storage, metadata processing, and server-side search later.

## Current limits

No backend, uploads, accounts, persistence, or metadata inference. There are 13 fixed category slots; adding or reordering categories requires updating matching camera views. The gallery supports keyboard use independently of the pointer-driven scene. Dedicated model-loading error UI, WebGL fallback, and scene keyboard navigation remain future work.
