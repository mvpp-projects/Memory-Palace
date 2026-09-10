## Changes Made

- Replaced the default Vite starter interface with the Memory Palace experience.
- Added a home page with actions to enter the palace or sign in.
- Added a shared navbar connecting the Home, Login, and Brain views.
- Added authenticated and unauthenticated navigation states.
- Redirected unauthenticated Brain access to the Login view.
- Added responsive styling for desktop and mobile layouts.
- Added a cyan and violet neon visual system shared across the app.
- Fixed the brain wireframe overlay so it uses a proper Three.js mesh instead of adding a material directly to the scene.
- Rebuilt the Home page with a split-screen neural hero layout.
- Added an animated neural visual field with orbit rings and a glowing core.
- Added a responsive bento-style feature layout for the three memory workflows.
- Added a framed system-status panel with a pulsing readiness indicator.
- Added glowing hover states for buttons and feature blocks.
- Added technical metadata labels and subtle entrance animations.
- Preserved the existing Home page copy, navigation, routing, and button actions.
- Verified the Home page at desktop and mobile viewport sizes without horizontal overflow.

## Validation

- `npm run lint`
- `npm run build`

## Demo Account

The current login is placeholder authentication. It only checks that both fields are non-empty and does not connect to a backend or store real accounts.

Use these demo values:

Email: demo@memorypalace.local
Password: memory-palace-demo

Any non-empty email and password will also enter the brain view while placeholder authentication is enabled.

## Main Technologies

- React 19 and React DOM
- Vite
- JavaScript and JSX
- CSS3 with responsive layouts and animations
- React Three Fiber
- Drei
- Three.js
- React Three Postprocessing
- ESLint
