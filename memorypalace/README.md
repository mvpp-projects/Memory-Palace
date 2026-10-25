# Memory Palace

> Integration update: real account sessions and local JPEG/PNG uploads with server-generated thumbnails are now connected. Run Spring Boot and MySQL using the [backend setup](../backend/spring/api/README.md); the frontend-only behavior described below is historical. Uploaded images persist; favorites remain session-only.

Explore your memories through an interactive 3D brain.

## Problem statement

Personal photo collections grow quickly, leaving meaningful moments scattered across folders and chronological feeds. Finding a memory becomes difficult when you remember its context, such as a trip or a person, but cannot recall its filename or date.

Memory Palace explores a spatial approach to photo browsing: associate categories with visible fragments of a brain, then use those fragments to revisit related memories. It aims to make discovery more engaging while retaining familiar search, filtering, and gallery controls.

## Introduction

Memory Palace is a React web application that combines a 3D brain visualization with a categorized photo library. Clicking the brain plays an explosion animation and reveals glowing fragments. Each highlighted fragment provides access to a memory category.

The current project is a **frontend prototype** with 52 sample photo records across 13 categories, a demo sign-in screen, and local photo selection. A backend, real authentication, cloud storage, and AI categorization are planned capabilities.

## Current features

- **Interactive brain:** animated GLB model, glowing outlines, bloom, and camera transitions between fragments.
- **Fragment physics:** passive pieces respond to hover after the explosion; highlighted fragments retain their animated positions.
- **Preserved scene:** switching from Brain to Home and back preserves the exploded model and camera position. Rendering and physics pause while hidden.
- **Photo library:** browse categories or all memories, inspect photo details, and toggle favorites.
- **Search and filters:** search titles, people, locations, tags, and category names; filter by year, location, and favorites; sort by newest, oldest, or title.
- **Local photo uploads:** add multiple images to a selected fragment and remove them through its upload panel. Supports JPG, PNG, WebP, GIF, and AVIF, up to 20 MB per file.
- **Demo sign-in:** a browser-based email session with an optional Remember me setting.
- **Responsive interface:** shared navigation, a landing page, fragment controls, and a photo collection panel.

The 13 categories are Everyday, Travel, Family, Friends, Nature, Celebrations, Food, Pets, City life, Adventure, Art & culture, Work & learning, and Quiet moments.

### Data and persistence

Selected images are held in memory using browser object URLs; they are not sent to a server. Uploaded photos, favorite changes, and scene state survive navigation within the running app but reset on page reload. Uploaded photo dates represent the upload date; location, people, and tags are not automatically extracted.

Demo sign-in stores only the email in session storage, or local storage when Remember me is selected. It does not authenticate an account or save passwords. The brain is accessible without signing in.

Sample photographs come from Picsum Photos. Their captions and metadata are fictional and may not match the image content.

## Current tech stack

Versions reflect dependency ranges declared in `package.json`; `package-lock.json` records resolved dependencies.

| Layer | Technology | Purpose |
| --- | --- | --- |
| UI | React and React DOM `~19.2.8` | Components, state, and rendering |
| Language and styling | JavaScript with JSX, CSS | Application logic and responsive layouts |
| Routing | React Router DOM `^7.18.3` | Home, login, and brain routes |
| 3D engine | Three.js `^0.185.0` | Models, materials, and animation |
| React 3D integration | React Three Fiber `^9.7.0` | React-managed WebGL canvas |
| Scene utilities | Drei `^10.7.8` | Model loading, animation helpers, and orbit controls |
| Physics | React Three Rapier `^2.2.0` | Fragment bodies and hover interactions |
| Effects | React Three Postprocessing `^3.1.1`, Postprocessing `^6.39.4` | Bloom and visual effects |
| Build tools | Vite `^8.2.2`, React plugin `^6.1.0` | Development server and production bundling |
| Code quality | ESLint `^10.9.0` | JavaScript and React lint checks |
| Testing | Node.js built-in test runner | Library, picking, physics, and upload checks |
| Assets and storage | Animated GLB, browser memory, Web Storage | Brain asset, temporary photos, and demo session |

## How to run the project

### Prerequisites

- Node.js 22.12 or newer in the 22.x release line. The project's Vite requirement also permits Node.js 20.19+ in the 20.x line.
- npm, included with Node.js.
- A browser with WebGL support.
- The model at `public/models/brain.glb` inside the application directory.
- Internet access to install dependencies and load remote sample photographs.

No API keys, environment variables, or backend service are required for the current demo.

### Start development

From the repository root:

```sh
cd memorypalace
npm ci
npm run dev
```

If your terminal is already in the directory containing `package.json`, skip `cd memorypalace`. Open the local URL printed by Vite.

### Build and preview

```sh
npm run build
npm run preview
```

The build is written to `dist/`. Preview serves that production build locally for inspection.

### Lint and test

```sh
npm run lint
node --test src/data/library.test.mjs src/components/fragmentPicking.test.mjs src/components/fragmentPhysics.test.mjs src/components/fragmentPhotos.test.mjs
```

Tests cover photo filtering, fragment identification, physics helpers, and temporary photo management. Physics checks include simulation using geometry from the actual brain model.

## Using the demo

1. Open Home and select **Enter the palace**, or navigate directly to `/brain`.
2. Click the brain to start the explosion and reveal its memory fragments.
3. Click a glowing fragment or use the fragment sidebar to explore a category. Scroll over the brain to move between views, and drag to orbit.
4. Open the photo collection to search, filter, sort, and inspect memories.
5. Use **+ Add photos** in a selected fragment's upload panel to attach local images. Choose a specific fragment before adding photos.
6. Open a photo to inspect its metadata or change its favorite status. Close the details dialog using its close button or Escape.
7. Visit Home and return to Brain to continue from the preserved scene state.

## Project structure

Paths below are relative to the application directory, `memorypalace/`.

| Path | Responsibility |
| --- | --- |
| `src/main.jsx` | React entry point and router setup |
| `src/App.jsx` | Routes, demo session, and retained palace view |
| `src/Palace.jsx` | Scene, category selection, and gallery integration |
| `src/components/Home.jsx` | Landing page |
| `src/components/Login.jsx` | Demo sign-in form |
| `src/components/Navbar.jsx` | Shared navigation |
| `src/components/brain.jsx` | Explosion, highlighting, and camera movement |
| `src/components/ActiveFragment.jsx` | Selected-fragment presentation |
| `src/components/PhysicsFragments.jsx` | Fragment bodies and hover response |
| `src/components/fragmentPhysics.mjs` | Physics settings and helpers |
| `src/components/fragmentPicking.mjs` | Fragment identification helpers |
| `src/components/PhotoLibrary.jsx` | Gallery, filters, favorites, and details |
| `src/components/FragmentPhotoUploader.jsx` | Local photo selection and removal |
| `src/components/fragmentPhotos.mjs` | In-memory uploaded-photo store |
| `src/data/library.js` | Categories, sample records, and filtering |
| `public/models/brain.glb` | Animated brain asset |
| `docs/LLD.md` | Design notes and proposed API contracts |
| `vite.config.js` | Build configuration |

## How it works

`App.jsx` owns routing and the demo user session. After the first visit to Brain, it retains the palace component across navigation. `Palace.jsx` connects category selection, the 3D scene, and the photo library, and pauses rendering and physics when inactive.

The brain starts with its baked explosion animation. Once the animation finishes and its final transforms are applied, the app captures fragment world poses. Passive fragments then receive zero-gravity Rapier bodies with damping, hover impulses, and restoring forces. Highlighted fragments retain their animated positions and act as navigation targets.

The library combines sample records from `src/data/library.js` with locally selected images from `fragmentPhotos.mjs`. Filtering and sorting run in the browser. See the [low-level design](docs/LLD.md) for additional design notes and proposed backend contracts; proposed APIs are not implemented services.

## Deployment

Build the project and deploy the contents of `dist/` to a static web host. Configure the host to rewrite application routes such as `/brain` and `/login` to `index.html`, so direct links and page refreshes work. Keep the model available at `/models/brain.glb`.

Current asset paths assume hosting at the domain root. Hosting under a subdirectory requires adjusting asset paths and the application base configuration.

## Current limitations

- No backend, authenticated accounts, durable photo storage, or cross-device synchronization.
- Local uploads and favorite changes are temporary and are not isolated into authenticated user libraries.
- Categories use 13 fixed fragment slots; changes must keep category definitions and camera mappings aligned.
- No automatic image classification, facial recognition, EXIF extraction, or semantic search.
- The scene requires WebGL and can be demanding on lower-powered devices.
- Dedicated model-loading error screens, a WebGL fallback, and full keyboard navigation of the scene remain to be implemented.

## Future scope

- **Accounts and storage:** real authentication, per-user libraries, persistent metadata, and cloud image storage.
- **Automatic organization:** suggested categories, editable tags, and metadata extraction, with user control over assignments.
- **Smarter retrieval:** natural-language and semantic search for memories described by context.
- **Custom palaces:** user-defined categories, configurable fragment mappings, and alternative spatial layouts.
- **Richer memories:** notes, audio, video, and timelines alongside photographs.
- **Sharing:** private shared collections and collaborative memory spaces with access controls.
- **Performance and accessibility:** optimized assets, improved mobile controls, keyboard scene navigation, and a lightweight gallery fallback.
- **Production readiness:** end-to-end browser tests, reliable loading and error states, deployment automation, and monitoring.
