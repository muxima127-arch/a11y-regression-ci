# a11y-regression-ci

Fail your CI when a change introduces a **new** accessibility violation on a local page, and ignore the ones you already know about.

TypeScript, Playwright and [axe-core](https://github.com/dequelabs/axe-core). It scans a list of routes, compares the violations with a baseline file of known issues, and reports every new one with its **route**, **selector** and **rule**. It writes a JSON and a Markdown report and exits with code 1 when something new appears.

This is a prototype. It checks accessibility rules only. It does not compare screenshots; use an image-diff tool for that.

## The problem

Most existing sites already have accessibility debt. Running axe in CI on such a site fails on day one, so teams switch the check off or add a blanket ignore. After that, nothing stops the next regression.

The worst regressions are the invisible ones. Someone swaps the text of an icon button for an SVG, drops an `aria-label` while refactoring, or reuses a component without a label. The page looks the same in review and in a visual diff. A screen reader user now hears "button" with no name.

This tool keeps the old debt in a baseline file, so CI stays green on what is already known, and goes red on anything new. When someone fixes a known issue, the report says so and the baseline can shrink.

## Install

Requires Node 20 or newer.

```bash
npm ci
npx playwright install chromium
```

`npx playwright install chromium` downloads a browser (about 100 MB) into Playwright's cache. To keep it inside the project, set `PLAYWRIGHT_BROWSERS_PATH=$PWD/.browsers` for the install and for every run (`.browsers/` is git-ignored).

## Use

Create a config (paths are relative to the config file):

```json
{
  "root": "site",
  "routes": ["/index.html", "/products.html"],
  "baseline": "a11y-baseline.json",
  "outDir": "a11y-report",
  "failOn": "minor"
}
```

```bash
# record today's issues as the accepted baseline
npx tsx src/cli.ts baseline --config a11y.config.json

# in CI: fail on anything new
npx tsx src/cli.ts check --config a11y.config.json
```

After `npm run build`, the same commands run as `node dist/cli.js ...` (the package also declares an `a11y-ci` bin).

Options for both commands: `--root <dir>` serves a static folder on 127.0.0.1; `--base-url <url>` scans a dev server you started yourself (local hosts only, `--allow-remote` overrides); `--baseline`, `--out`, `--fail-on <minor|moderate|serious|critical>`, `--fail-on-stale` (also fail when baseline entries are no longer reported).

Exit codes: `0` pass, `1` new issues at or above `--fail-on` (or stale entries with `--fail-on-stale`), `2` usage or runtime error (missing baseline, route returns HTTP 4xx/5xx, bad config).

Reports go to `outDir`: `report.json` and `report.md`. Under GitHub Actions the Markdown is also appended to the job summary, and each blocking issue becomes an error annotation.

Default axe rule tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`. Override with `"tags"` in the config.

## Reproducible demo (synthetic data)

`demo/site-baseline` and `demo/site-regressed` are two tiny synthetic sites with 3 pages each. Both carry two accepted issues (an image without `alt` on `/products.html`, low-contrast helper text on `/contact.html`), recorded in `demo/a11y-baseline.json`.

The only difference between them:

```
$ diff -r demo/site-baseline demo/site-regressed
diff -r demo/site-baseline/index.html demo/site-regressed/index.html
16c16
<     <button type="button" class="icon-btn" aria-label="Search">
---
>     <button type="button" class="icon-btn">
```

An `aria-label` does not change what is drawn. To check that claim instead of trusting it:

```
$ npm run demo:visual
demo/site-baseline: 7f4c5704c6360f72eabdf6dffda8f414d064fc92f5e4e1ab208f3d7638d9c0dd
demo/site-regressed: 7f4c5704c6360f72eabdf6dffda8f414d064fc92f5e4e1ab208f3d7638d9c0dd
screenshots are byte-identical
```

(SHA-256 of a 1280x800 headless Chromium screenshot of `/index.html`. This is a one-off proof for the demo, not a feature.)

Regenerate the baseline from the clean site (it already ships in the repo):

```
$ npm run demo:baseline
Baseline written: 2 issue(s) from 3 route(s)
```

Check the clean site against it:

```
$ npm run demo:ok
a11y: 3 route(s), 0 new, 2 known, 0 fixed
RESULT: PASS
```
exit code 0.

## Provoked failure

Same command, on the site where the `aria-label` was removed:

```
$ npm run demo:regressed
a11y: 3 route(s), 1 new, 2 known, 0 fixed
  NEW [critical] /index.html  button  rule=button-name
RESULT: FAIL
```

Exit code 1. The page looks identical (see the hashes above), the two known issues stay quiet, and the one new issue is named with its route, selector and rule. `demo/out/report.md` contains:

```
**Result: FAIL** (1 new issue(s) at or above `minor`)

Routes scanned: 3. New: 1. Known (baseline): 2. Fixed since baseline: 0.

| Route | Selector | Rule | Impact | What axe says |
| `/index.html` | `button` | [button-name](https://dequeuniversity.com/rules/axe/4.14/button-name?application=axeAPI) | critical | Buttons must have discernible text |
```

(The separator row of the table is left out above to keep the excerpt short.) `demo/out/report.json` has the same data with `status: "fail"` and `counts`.

Other failures that were run: a missing baseline file exits with code 2 and `Baseline file not found`; `--base-url https://example.org` exits with code 2 and `is not local`.

## Technical decision: what identifies an issue

An issue is identified by **route + rule + selector** (the CSS selector axe reports for the node, with iframe hops joined by ` >> ` and shadow DOM paths by ` >>> `).

Alternative considered: hash the element's HTML snippet, or only count violations per rule per route. A snippet hash survives DOM moves but changes on any text or class edit, and the baseline file would be unreadable. Counting per rule is the simplest, but it hides a new violation when someone fixes an old one in the same rule on the same route (count stays equal).

Trade-off accepted: selectors are fragile. If a refactor changes a selector (for example `div:nth-child(3) > img` becomes `nth-child(4)`), an old issue shows up as **new** and its old entry as **fixed**. That is a false alarm that a human clears by re-running `baseline`. I chose readable, reviewable baseline entries (`/products.html #hero-photo image-alt`) over robustness. Adding stable `id` or `data-testid` attributes to problem elements reduces the noise. Duplicate hits of the same route, rule and selector count as one issue.

## Tests

```bash
npm run lint
npm run typecheck
npm run build
npm test
```

44 tests in 7 files. 40 need no browser: baseline diff (no new, new, renamed selector, empty baseline, only scanned routes can be "fixed"), baseline parsing errors, a corrupt baseline is not overwritten by the `baseline` command, impact gate, report rendering and escaping (including `:` and `,` in annotation titles), config validation (routes such as `//host/x` are rejected and routes are checked against the base origin), static server, path traversal, symlinks pointing outside the root and dotfiles. They run on synthetic axe results in `test/fixtures/`. 4 tests drive a real Chromium over the demo sites and the CLI exit codes (0, 1, 2); they skip themselves when no Chromium is installed (checked by running with `PLAYWRIGHT_BROWSERS_PATH=/nonexistent`: 40 passed, 4 skipped). No test uses the internet; the server tests use loopback only.

## What was run, and what was not

Run locally (macOS, Apple M2 arm64, Node v24.14.1, npm 11.11.0, Playwright 1.65.1 with Chromium headless shell 159.0.8154.6, axe-core 4.14.1, vitest 4.1.12):

- From a clean state (`node_modules` and `dist` deleted, then `npm ci`): `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` all pass (44/44).
- `npm run demo:baseline`, `demo:ok`, `demo:regressed`, `demo:visual` with the outputs above.
- `--base-url` against a local `python3 -m http.server`: exit 1 with the same new issue.
- `dist/cli.js` after the build: exit 1 on the regressed site.
- The `GITHUB_ACTIONS=true` annotation line, printed locally. (The CI step for the expected failure now sets `GITHUB_ACTIONS=false`; that change has not run on GitHub.)

**PENDING (not run yet):**

- The GitHub Actions workflow (`.github/workflows/ci.yml`). Its YAML parses, but it has not run on GitHub. In particular `npx playwright install --with-deps chromium` on `ubuntu-latest`, the job summary output, and the artifact upload are untested.
- Linux and Windows. Only macOS arm64 was used.
- Node 20 and 22. Only Node 24 was used locally (CI is set to 22).
- Other browsers (Firefox, WebKit). Only Chromium is used.

Integrations tested with mocks: none are mocked. axe-core and Chromium are real in the browser tests. The GitHub-specific output (annotations, step summary) is covered by string-level unit tests and the one local print, not by a real Actions run.

## Limitations

- Automated checks do not replace manual review and do not certify conformance. axe-core finds only a subset of WCAG problems; keyboard flow, reading order, meaningful alt text, focus management and screen reader behavior still need a person. A green run means "nothing new that axe can detect on these routes at this viewport", nothing more.
- Only `violations` are used. axe's `incomplete` results (needs review) are ignored.
- One viewport (1280x800), one browser, initial page load only. States behind clicks, logins or scrolling are not visited unless they have their own route.
- Fragile selectors, see the technical decision.
- The baseline is a file in the repo. Anyone can add an entry to silence a problem; review baseline changes in pull requests.
- The static server refuses `..` paths, symlinks that resolve outside the root and dotfiles. It is a minimal helper for demos and simple static sites, not a replacement for your dev server.
- Not published to npm; run it from a clone.

## Next steps

- Group a new issue by component, so a shared button does not produce one entry per page.
- Optional stable-id matching to reduce selector churn.
- Report `incomplete` results as a separate, non-blocking section.
- Multiple viewports and a dark-mode pass.

## License

MIT, see [LICENSE](LICENSE). Contributions: see [CONTRIBUTING.md](CONTRIBUTING.md).
