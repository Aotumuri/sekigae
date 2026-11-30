---
version: alpha
name: Classroom Seat Shuffle
description: A calm, legible classroom seat-draw experience designed for projection.
colors:
  primary: "#24292D"
  secondary: "#78818A"
  accent: "#147D63"
  accent-soft: "#E6F4EE"
  page: "#F5F6F7"
  surface: "#FFFFFF"
  border: "#E4E7E9"
  danger: "#A64646"
  dark:
    page: "#171A1C"
    surface: "#202426"
    ink: "#EFF1F2"
    secondary: "#A0A9AF"
    border: "#383F42"
    accent: "#68C4A4"
typography:
  display:
    fontFamily: "system-ui, sans-serif"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.035em
  heading:
    fontFamily: "system-ui, sans-serif"
    fontSize: 15px
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 1.5
rounded:
  sm: 4px
  md: 6px
  lg: 8px
spacing:
  1: 4px
  2: 8px
  3: 12px
  4: 16px
  6: 24px
  8: 32px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#FFFFFF"
    rounded: "{rounded.md}"
    height: 47px
    padding: 16px
  seat:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: 8px
  page:
    backgroundColor: "{colors.page}"
    textColor: "{colors.primary}"
  selected-seat:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.primary}"
  dark-page:
    backgroundColor: "{colors.dark.page}"
    textColor: "{colors.dark.ink}"
  dark-seat:
    backgroundColor: "{colors.dark.surface}"
    textColor: "{colors.dark.ink}"
  dark-secondary-copy:
    textColor: "{colors.dark.secondary}"
  dark-border:
    backgroundColor: "{colors.dark.border}"
  dark-accent:
    backgroundColor: "{colors.dark.accent}"
    textColor: "{colors.dark.page}"
  secondary-copy:
    textColor: "{colors.secondary}"
  muted-border:
    backgroundColor: "{colors.border}"
  validation-error:
    textColor: "{colors.danger}"
---

## Overview

The room is the interface: a clear, coordinate-based seat map takes priority
over settings chrome. Setup favors quick, precise editing; presentation favors
large names, readable seat numbers, and a small moment of reveal. The visual
voice is quiet and classroom-appropriate, not a generic analytics dashboard or
a promotional landing page. Use native system fonts so Japanese glyphs render
well offline and no font request leaves the device.

## Colors

Use restrained neutrals for the room and controls. Green is reserved for the
primary draw action, selected/fixed seats, and the current reveal. Red is only
for destructive actions and validation errors. The dark theme changes surfaces
and text but keeps the same semantic hierarchy. Avoid gradient fills.

## Typography

Prefer the platform's Japanese-capable system sans-serif stack. Keep labels
compact in the setup sidebar, but never let projected seat names fall below
readable sizes. Use weight and spacing, rather than decorative type, to
establish hierarchy. Avoid all-caps Japanese copy.

## Layout

Maintain a 4px spacing rhythm. On desktop, setup uses a dominant room map and
a narrow settings rail; presentation uses the full available width for the
seat map, with reveal status and controls below it. The presentation view uses
the viewport height as a constraint so every seat row remains visible without
scrolling; give the map the remaining space after compact status, and let
controls continue below the fold. Starting auto reveal returns the viewport to
the top of the board; keyboard controls remain available during the reveal.
On narrow screens, place the seat map first, then stack controls. Seat
coordinates remain stable across irregular rows and aisles. In presentation,
fit the full grid to the available width rather than introducing horizontal
scrolling.

## Elevation & Depth

Use thin borders and flat surfaces. No decorative shadows; reserve a subtle
outline for selected seats and focus states.

## Shapes

Use compact 4–8px radii for actionable controls and seats. Avoid pill-shaped
containers except for small count indicators. Empty cells are visually quiet
but remain discoverable as editable spaces.

## Motion & Micro-interaction

Animate only a newly revealed seat and its brief announcement. Keep the
highlight under 1.3 seconds, never block the next action, and honor both the
user animation toggle and `prefers-reduced-motion`. Never animate the board
while idle.

## Voice & Content Strategy

Use concise, natural Japanese. Make capacity errors, confirmation prompts,
remaining counts, and the next person explicit. Avoid marketing copy,
unnecessary jargon, and instructions that assume a particular class size.

## Components

- **Seat map**: numbered active seats in the editor; centered participant
  identity in the reveal view; quiet empty cell, fixed-seat lock, and
  unrevealed/revealed states.
- **Primary action**: one unmistakable draw button; unavailable capacity is
  explained adjacent to it.
- **Setup controls**: grouped room dimensions, participants, fixed assignment,
  participant adjacency pairs, reveal preferences, and output/reset controls.
  Adjacency pairs are edited with participant selectors and a removable list;
  clarify that only the four cardinal directions count, not diagonals.
- **Presentation controls**: reveal mode, ordering, next, auto/pause, reveal
  remaining, fullscreen, print, and PNG.
- **Feedback**: inline status/error message with a dismiss action; destructive
  operations require confirmation.

## Do's and Don'ts

- Do keep the seat map visually dominant and readable from across a room.
- Do show fixed-seat and selected states with text/icon plus color.
- Do use responsive layouts without removing keyboard or touch affordances.
- Don't use card grids, gradients, large shadows, confetti, or constant motion.
- Don't hide empty space, capacity warnings, or the next reveal target.
- Don't use external fonts, analytics, remote images, or runtime services.

## Implementation Roadmap

1. **Foundation** — Vite/React/TypeScript setup, versioned domain model,
   unbiased draw, validation, and unit tests.
2. **Editor** — editable irregular seat grid, participant CRUD/bulk entry,
   and fixed-seat assignment.
3. **Presentation** — atomic draw, reveal modes/orders, pause/resume,
   keyboard/fullscreen controls, and reduced-motion support.
4. **Persistence & Export** — local restoration, validated JSON import/export,
   PNG and print output, reset and redraw confirmation.
5. **Quality & Deployment** — responsive/accessibility polish, browser tests,
   CI checks, and GitHub Pages deployment.

## Design Skill Evaluation

The public [Stitch Skills](https://github.com/google-labs-code/stitch-skills)
catalog describes `taste-design` as a premium-design spec generator,
`generate-design` as a Stitch screen generator, `design-md` as a way to extract
tokens from Stitch projects, and `react-components` as a converter for Stitch
screens. This project needs a bespoke, restrained classroom interface rather
than premium marketing styling or generated Stitch screens. The Stitch MCP is
not configured in this environment, so installing those workflow skills would
add unused dependencies and service expectations. We use the
[DESIGN.md format](https://github.com/google-labs-code/design.md) directly as
the source of design tokens and implement reusable React UI in the existing
codebase; no Stitch runtime or external service is required.
