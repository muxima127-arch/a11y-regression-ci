# Contributing

Thanks for looking at a11y-regression-ci. The project is small on purpose.

## Setup

```bash
npm ci
npx playwright install chromium   # needed for the browser tests and the demo
```

## Before opening a pull request

```bash
npm run lint
npm run typecheck
npm run build
npm test
```

Browser tests are skipped automatically when Chromium is not installed. Please run them
locally if you touch `src/scan.ts`, `src/server.ts` or `src/cli.ts`.

## Guidelines

- Keep the diff logic (`src/baseline.ts`, `src/gate.ts`, `src/normalize.ts`) pure and covered by
  unit tests on fixture axe results. No network, no browser.
- Test data must be synthetic. No real sites, tokens, or personal data in fixtures.
- Scope: accessibility rules only. Pixel or screenshot comparison belongs in a visual-diff tool.
- Do not describe the tool as certifying conformance. Automated checks cover a subset of issues.
- Commit messages: short imperative subject, details in the body when needed.
