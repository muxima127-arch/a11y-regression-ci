import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { compareIssues, fingerprint } from "./normalize.js";
import type { Baseline, BaselineEntry, DiffResult, Issue } from "./types.js";

export function parseBaseline(text: string): Baseline {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Baseline is not valid JSON");
  }
  const obj = raw as { version?: unknown; issues?: unknown };
  if (!obj || obj.version !== 1 || !Array.isArray(obj.issues)) {
    throw new Error('Baseline must be an object like {"version":1,"issues":[...]}');
  }
  const issues: BaselineEntry[] = obj.issues.map((e: unknown, i: number) => {
    const r = e as Partial<BaselineEntry>;
    if (
      typeof r?.route !== "string" ||
      typeof r.rule !== "string" ||
      typeof r.selector !== "string"
    ) {
      throw new Error(`Baseline issue #${i} needs string route, rule and selector`);
    }
    const entry: BaselineEntry = { route: r.route, rule: r.rule, selector: r.selector };
    if (typeof r.note === "string") entry.note = r.note;
    return entry;
  });
  return { version: 1, issues };
}

export async function loadBaseline(path: string): Promise<Baseline> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    throw new Error(`Baseline file not found: ${path} (create it with the "baseline" command)`);
  }
  return parseBaseline(text);
}

/** For the "baseline" command: a missing file means no previous notes; anything else (corrupt JSON) is an error. */
export async function loadPreviousBaseline(path: string): Promise<Baseline | undefined> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw e;
  }
  return parseBaseline(text);
}

export function serializeBaseline(b: Baseline): string {
  const issues = [...b.issues].sort(compareIssues);
  return JSON.stringify({ version: 1, issues }, null, 2) + "\n";
}

export async function saveBaseline(path: string, b: Baseline): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, serializeBaseline(b), "utf8");
}

/**
 * Build a new baseline from current issues. Notes of entries that survive are kept.
 * Entries for routes that were not scanned are kept untouched.
 */
export function buildBaseline(
  current: Issue[],
  scannedRoutes: string[],
  previous?: Baseline,
): Baseline {
  const scanned = new Set(scannedRoutes);
  const notes = new Map<string, string | undefined>();
  const untouched: BaselineEntry[] = [];
  for (const e of previous?.issues ?? []) {
    if (scanned.has(e.route)) notes.set(fingerprint(e), e.note);
    else untouched.push(e);
  }
  const entries: BaselineEntry[] = current.map((i) => {
    const entry: BaselineEntry = { route: i.route, rule: i.rule, selector: i.selector };
    const note = notes.get(fingerprint(i));
    if (note) entry.note = note;
    return entry;
  });
  return { version: 1, issues: [...untouched, ...entries] };
}

/** Compare current issues with the baseline. Only scanned routes can produce "fixed". */
export function diffAgainstBaseline(
  current: Issue[],
  baseline: Baseline,
  scannedRoutes: string[],
): DiffResult {
  const scanned = new Set(scannedRoutes);
  const baseKeys = new Set(baseline.issues.map(fingerprint));
  const curKeys = new Set(current.map(fingerprint));
  return {
    newIssues: current.filter((i) => !baseKeys.has(fingerprint(i))),
    known: current.filter((i) => baseKeys.has(fingerprint(i))),
    fixed: baseline.issues
      .filter((e) => scanned.has(e.route) && !curKeys.has(fingerprint(e)))
      .sort(compareIssues),
  };
}
