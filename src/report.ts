import type { DiffResult, Issue } from "./types.js";
import type { GateResult } from "./gate.js";

export interface ReportInput {
  diff: DiffResult;
  gate: GateResult;
  routes: string[];
  failOn: string;
}

export function toJsonReport(r: ReportInput): string {
  return (
    JSON.stringify(
      {
        status: r.gate.failed ? "fail" : "pass",
        failOn: r.failOn,
        routes: r.routes,
        counts: {
          new: r.diff.newIssues.length,
          blocking: r.gate.blocking.length,
          known: r.diff.known.length,
          fixed: r.diff.fixed.length,
        },
        newIssues: r.diff.newIssues,
        fixedSinceBaseline: r.diff.fixed,
      },
      null,
      2,
    ) + "\n"
  );
}

function cell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function code(s: string): string {
  return "`" + s.replace(/`/g, "'") + "`";
}

function issueRow(i: Issue): string {
  const rule = i.helpUrl ? `[${i.rule}](${i.helpUrl})` : i.rule;
  return `| ${cell(code(i.route))} | ${cell(code(i.selector))} | ${cell(rule)} | ${i.impact} | ${cell(i.help)} |`;
}

export function toMarkdownReport(r: ReportInput): string {
  const { diff, gate } = r;
  const lines: string[] = [];
  lines.push(`# Accessibility regression report`, "");
  lines.push(
    gate.failed
      ? `**Result: FAIL** (${gate.blocking.length} new issue(s) at or above \`${r.failOn}\`${gate.staleFails ? ", stale baseline entries" : ""})`
      : `**Result: PASS** (no new issues at or above \`${r.failOn}\`)`,
    "",
  );
  lines.push(
    `Routes scanned: ${r.routes.length}. New: ${diff.newIssues.length}. Known (baseline): ${diff.known.length}. Fixed since baseline: ${diff.fixed.length}.`,
    "",
  );
  if (diff.newIssues.length > 0) {
    lines.push(`## New issues`, "");
    lines.push(`| Route | Selector | Rule | Impact | What axe says |`);
    lines.push(`| --- | --- | --- | --- | --- |`);
    for (const i of diff.newIssues) lines.push(issueRow(i));
    lines.push("");
    if (gate.belowThreshold.length > 0) {
      lines.push(
        `${gate.belowThreshold.length} of these are below \`${r.failOn}\` and do not fail the run.`,
        "",
      );
    }
  }
  if (diff.fixed.length > 0) {
    lines.push(`## Fixed since baseline`, "");
    lines.push(
      `These entries are in the baseline but axe no longer reports them. Run the \`baseline\` command to drop them.`,
      "",
    );
    for (const e of diff.fixed) {
      lines.push(`- ${code(e.route)} ${code(e.selector)} (${e.rule})`);
    }
    lines.push("");
  }
  lines.push(
    `> Automated checks find only a subset of accessibility problems. A passing run does not mean the pages conform to WCAG or any other standard.`,
    "",
  );
  return lines.join("\n");
}

export function toConsole(r: ReportInput): string {
  const { diff, gate } = r;
  const out: string[] = [];
  out.push(
    `a11y: ${r.routes.length} route(s), ${diff.newIssues.length} new, ${diff.known.length} known, ${diff.fixed.length} fixed`,
  );
  for (const i of diff.newIssues) {
    const blocking = gate.blocking.includes(i) ? "NEW" : "new (below threshold)";
    out.push(`  ${blocking} [${i.impact}] ${i.route}  ${i.selector}  rule=${i.rule}`);
  }
  for (const e of diff.fixed) {
    out.push(`  fixed (still in baseline) ${e.route}  ${e.selector}  rule=${e.rule}`);
  }
  out.push(gate.failed ? "RESULT: FAIL" : "RESULT: PASS");
  return out.join("\n");
}

/** GitHub Actions workflow commands, one error annotation per blocking issue. */
export function toGithubAnnotations(r: ReportInput): string[] {
  const esc = (s: string) => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  const escProp = (s: string) => esc(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
  return r.gate.blocking.map(
    (i) =>
      `::error title=${escProp(`a11y: ${i.rule}`)}::${esc(`${i.route} ${i.selector} (${i.impact}): ${i.help}`)}`,
  );
}
