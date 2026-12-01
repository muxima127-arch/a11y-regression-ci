import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { resolveRouteUrl } from "./config.js";
import type { AxeViolation, RouteScan } from "./types.js";

const require = createRequire(import.meta.url);

export interface ScanOptions {
  baseUrl: string;
  routes: string[];
  tags: string[];
  viewport: { width: number; height: number };
}

interface AxeGlobal {
  run: (
    ctx: unknown,
    opts: { runOnly: { type: "tag"; values: string[] } },
  ) => Promise<{ violations: AxeViolation[] }>;
}

export async function scanRoutes(opts: ScanOptions): Promise<RouteScan[]> {
  const axeSource = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: opts.viewport,
      reducedMotion: "reduce",
    });
    const out: RouteScan[] = [];
    for (const route of opts.routes) {
      const page = await context.newPage();
      try {
        const url = resolveRouteUrl(route, opts.baseUrl);
        const resp = await page.goto(url, { waitUntil: "load" });
        if (!resp || resp.status() >= 400) {
          throw new Error(`Route ${route} returned HTTP ${resp ? resp.status() : "no response"}`);
        }
        await page.evaluate(axeSource);
        const result = await page.evaluate(
          (tags) =>
            (globalThis as unknown as { axe: AxeGlobal }).axe.run(document, {
              runOnly: { type: "tag", values: tags },
            }),
          opts.tags,
        );
        out.push({ route, violations: result.violations });
      } finally {
        await page.close();
      }
    }
    return out;
  } finally {
    await browser.close();
  }
}

/** True when a Chromium build is installed for Playwright (used to skip browser tests). */
export function browserInstalled(): boolean {
  try {
    // executablePath() throws or points to a missing file when the browser is absent.
    const p = chromium.executablePath();
    return existsSync(p);
  } catch {
    return false;
  }
}
