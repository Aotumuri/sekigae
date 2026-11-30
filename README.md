# Classroom Seat Shuffle

A lightweight Japanese-language seat-draw app for classrooms. Edit an
irregular seat plan, manage participants and fixed seats, draw a fair seating
assignment, and reveal results on a projector. All data stays in browser
storage; the app has no server, accounts, external APIs, or runtime font
requests.

## Requirements

- Node.js 20+
- npm

## Local development

```sh
npm install
npm run dev
```

Run unit tests and a production build:

```sh
npm test
npm run build
```

Run the browser workflow tests (install the Playwright browser once):

```sh
npx playwright install chromium
npm run test:e2e
```

## Deploy to GitHub Pages

1. Push the project to a GitHub repository.
2. In **Settings → Pages**, choose **GitHub Actions** as the build and deploy
   source.
3. Push to `main`. The workflow runs TypeScript checks, unit tests, the
   production build, and deploys `dist/` to Pages.

Vite uses a relative asset base so the site works under a repository subpath.
No API keys, backend, or cloud storage are required.

## Design

[`DESIGN.md`](./DESIGN.md) is the authoritative visual and interaction system.
It follows Google's open DESIGN.md structure and records why Stitch Skills are
not installed as application dependencies: Stitch MCP design generation is
not configured or needed for this focused, static UI.

## Privacy and saved data

Settings, draw results, and reveal progress are stored in this browser's
localStorage. Export a JSON file for backup or transfer; importing replaces the
current local state after validation. Clearing browser storage removes the
saved data.
