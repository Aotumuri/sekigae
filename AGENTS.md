# Project guidance

- Follow the design tokens, interaction rules, and responsive guidance in
  [`DESIGN.md`](./DESIGN.md); it is the design source of truth.
- Keep draw logic, validation, persistence, and presentation state outside UI
  components.
- Do not add runtime network calls or send participant data outside this
  browser.
- Run `npm test` and `npm run build` for application changes. Run Playwright
  tests when changing user workflows or visuals.
