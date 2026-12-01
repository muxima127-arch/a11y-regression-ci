import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { diffAgainstBaseline, loadBaseline } from "../src/baseline.js";
import { toIssues } from "../src/normalize.js";
import { browserInstalled, scanRoutes } from "../src/scan.js";
import { serveStatic } from "../src/server.js";

const ROUTES = ["/index.html", "/products.html", "/contact.html"];
const hasBrowser = browserInstalled();

async function scanDemo(dir: string) {
  const server = await serveStatic(resolve(dir));
  try {
    return toIssues(
      await scanRoutes({
        baseUrl: server.url,
        routes: ROUTES,
        tags: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        viewport: { width: 1280, height: 800 },
      }),
    );
  } finally {
    await server.close();
  }
}

// These tests drive a real Chromium through Playwright. They are skipped when no browser is installed.
describe.skipIf(!hasBrowser)("browser scan of the demo sites", () => {
  it("baseline site has no new issues", async () => {
    const baseline = await loadBaseline("demo/a11y-baseline.json");
    const d = diffAgainstBaseline(await scanDemo("demo/site-baseline"), baseline, ROUTES);
    expect(d.newIssues).toEqual([]);
    expect(d.known).toHaveLength(2);
  });

  it("regressed site reports exactly the nameless button as new", async () => {
    const baseline = await loadBaseline("demo/a11y-baseline.json");
    const d = diffAgainstBaseline(await scanDemo("demo/site-regressed"), baseline, ROUTES);
    expect(d.newIssues.map((i) => [i.route, i.selector, i.rule])).toEqual([
      ["/index.html", "button", "button-name"],
    ]);
  });

  it("CLI exits 0 on the baseline site and 1 on the regressed site", () => {
    const run = (root: string) =>
      spawnSync(
        process.execPath,
        ["--import", "tsx", "src/cli.ts", "check", "--config", "demo/a11y.config.json", "--root", root, "--out", "demo/out/test"],
        { encoding: "utf8" },
      );
    expect(run("demo/site-baseline").status).toBe(0);
    const bad = run("demo/site-regressed");
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain("button-name");
  });

  it("CLI exits 2 when the baseline file is missing", () => {
    const r = spawnSync(
      process.execPath,
      ["--import", "tsx", "src/cli.ts", "check", "--config", "demo/a11y.config.json", "--baseline", "demo/does-not-exist.json"],
      { encoding: "utf8" },
    );
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("Baseline file not found");
  });
});
