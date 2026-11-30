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

## Configuring and sharing adjacency preferences

Add a pair directly in the setup sidebar under **近くにする希望** by selecting
both participants and choosing **隣接希望を追加**. Remove a pair from the same
list when needed. For sharing a prepared set of requests, edit
[`examples/adjacency-preferences.example.json`](./examples/adjacency-preferences.example.json)
and replace or add one-based participant numbers in `adjacencyPairs`, for
example:

```json
{
  "format": "classroom-seat-shuffle-adjacency-preferences",
  "version": 1,
  "adjacencyPairs": [[12, 13], [25, 26]]
}
```

The recipient imports this file with the JSON import button. It keeps their
participant list, room, and fixed seats, applies the pairs, and clears any old
draw result. Numbers refer to the current participant-list order (the default
list is attendance-number order). Every pair is required to sit in adjacent
seats in one of the four directions: front, back, left, or right. Diagonal
seats do not count. The draw is uniform among assignments that satisfy all
pairs and fixed seats. If the requests conflict with the room or fixed seats,
the draw reports an error instead of silently ignoring a request.
