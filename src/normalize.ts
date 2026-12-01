import type { AxeNode, Impact, Issue, RouteScan } from "./types.js";

export const IMPACT_RANK: Record<Impact | "unknown", number> = {
  unknown: 1,
  minor: 1,
  moderate: 2,
  serious: 3,
  critical: 4,
};

/**
 * axe `target` is a list of selectors. Plain strings are joined with " >> "
 * (iframe hops). A nested array is a shadow DOM path, joined with " >>> ".
 */
export function selectorOf(node: AxeNode): string {
  return node.target
    .map((part) => (Array.isArray(part) ? part.join(" >>> ") : part))
    .join(" >> ");
}

export function fingerprint(e: { route: string; rule: string; selector: string }): string {
  return JSON.stringify([e.route, e.rule, e.selector]);
}

/** Flatten per-route axe violations into unique issues (one per route+rule+selector). */
export function toIssues(scans: RouteScan[]): Issue[] {
  const seen = new Set<string>();
  const out: Issue[] = [];
  for (const scan of scans) {
    for (const v of scan.violations) {
      for (const node of v.nodes) {
        const issue: Issue = {
          route: scan.route,
          rule: v.id,
          selector: selectorOf(node),
          impact: v.impact ?? "unknown",
          help: v.help,
          helpUrl: v.helpUrl ?? "",
          html: node.html ?? "",
        };
        const key = fingerprint(issue);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(issue);
      }
    }
  }
  return out.sort(compareIssues);
}

export function compareIssues(
  a: { route: string; rule: string; selector: string },
  b: { route: string; rule: string; selector: string },
): number {
  return (
    a.route.localeCompare(b.route) ||
    a.rule.localeCompare(b.rule) ||
    a.selector.localeCompare(b.selector)
  );
}
