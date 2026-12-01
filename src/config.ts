import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { Impact } from "./types.js";

export interface Config {
  root?: string;
  baseUrl?: string;
  routes: string[];
  baseline: string;
  outDir: string;
  tags: string[];
  failOn: Impact;
  viewport: { width: number; height: number };
}

export const IMPACTS: Impact[] = ["minor", "moderate", "serious", "critical"];

export const DEFAULT_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export function isImpact(v: unknown): v is Impact {
  return typeof v === "string" && (IMPACTS as string[]).includes(v);
}

export function parseConfig(text: string, baseDir: string): Config {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error("Config is not valid JSON");
  }
  const routes = raw.routes;
  if (!Array.isArray(routes) || routes.length === 0 || !routes.every((r) => typeof r === "string")) {
    throw new Error('Config "routes" must be a non-empty array of strings');
  }
  for (const r of routes as string[]) {
    if (!r.startsWith("/")) throw new Error(`Route "${r}" must start with "/"`);
    if (r.startsWith("//") || r.includes("\\")) {
      throw new Error(`Route "${r}" must be a path on the base host (no "//" prefix, no backslashes)`);
    }
  }
  if (typeof raw.baseline !== "string") throw new Error('Config "baseline" must be a string path');
  if (raw.failOn !== undefined && !isImpact(raw.failOn)) {
    throw new Error(`Config "failOn" must be one of ${IMPACTS.join(", ")}`);
  }
  if (raw.root !== undefined && typeof raw.root !== "string") throw new Error('"root" must be a string');
  if (raw.baseUrl !== undefined && typeof raw.baseUrl !== "string") throw new Error('"baseUrl" must be a string');
  if (raw.tags !== undefined && !(Array.isArray(raw.tags) && raw.tags.every((t) => typeof t === "string"))) {
    throw new Error('"tags" must be an array of strings');
  }
  return {
    root: typeof raw.root === "string" ? resolve(baseDir, raw.root) : undefined,
    baseUrl: typeof raw.baseUrl === "string" ? raw.baseUrl : undefined,
    routes: routes as string[],
    baseline: resolve(baseDir, raw.baseline),
    outDir: resolve(baseDir, typeof raw.outDir === "string" ? raw.outDir : "a11y-report"),
    tags: (raw.tags as string[] | undefined) ?? DEFAULT_TAGS,
    failOn: (raw.failOn as Impact | undefined) ?? "minor",
    viewport: { width: 1280, height: 800 },
  };
}

export async function loadConfig(path: string): Promise<Config> {
  const abs = resolve(path);
  let text: string;
  try {
    text = await readFile(abs, "utf8");
  } catch {
    throw new Error(`Config file not found: ${path}`);
  }
  return parseConfig(text, dirname(abs));
}

/** Resolve a route against the base URL and refuse anything that leaves the base origin. */
export function resolveRouteUrl(route: string, baseUrl: string): string {
  const base = new URL(baseUrl);
  const url = new URL(route, base);
  if (url.origin !== base.origin) {
    throw new Error(`Route "${route}" leaves the base origin ${base.origin}`);
  }
  return url.toString();
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function assertLocalUrl(url: string, allowRemote: boolean): URL {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error(`Invalid base URL: ${url}`);
  }
  if (!allowRemote && !LOCAL_HOSTS.has(u.hostname)) {
    throw new Error(
      `Base URL host "${u.hostname}" is not local. This tool targets local pages; pass --allow-remote to override.`,
    );
  }
  return u;
}
