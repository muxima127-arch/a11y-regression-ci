import { describe, expect, it } from "vitest";
import { diffAgainstBaseline } from "../src/baseline.js";
import { evaluateGate } from "../src/gate.js";
import { toIssues } from "../src/normalize.js";
import {
  toConsole,
  toGithubAnnotations,
  toJsonReport,
  toMarkdownReport,
  type ReportInput,
} from "../src/report.js";
import { loadFixture } from "./helpers.js";

function input(baselineIssues: { route: string; rule: string; selector: string }[]): ReportInput {
  const current = toIssues(loadFixture());
  const routes = ["/index.html", "/products.html", "/contact.html"];
  const diff = diffAgainstBaseline(current, { version: 1, issues: baselineIssues }, routes);
  const gate = evaluateGate(diff, { failOn: "minor", failOnStale: false });
  return { diff, gate, routes, failOn: "minor" };
}

describe("report", () => {
  it("renders a FAIL markdown report with route, selector and rule", () => {
    const md = toMarkdownReport(input([]));
    expect(md).toContain("**Result: FAIL**");
    expect(md).toContain("`/index.html`");
    expect(md).toContain("`button.icon-btn`");
    expect(md).toContain("[button-name](https://example.test/rules/button-name)");
    expect(md).toContain("does not mean the pages conform");
  });

  it("renders PASS and omits the new-issues table when nothing is new", () => {
    const all = toIssues(loadFixture()).map(({ route, rule, selector }) => ({ route, rule, selector }));
    const md = toMarkdownReport(input(all));
    expect(md).toContain("**Result: PASS**");
    expect(md).not.toContain("## New issues");
  });

  it("escapes pipes in selectors so the table stays valid", () => {
    const i = input([]);
    i.diff.newIssues[0]!.selector = "a[title='x|y']";
    expect(toMarkdownReport(i)).toContain("a[title='x\\|y']");
  });

  it("lists fixed entries", () => {
    const i = input([{ route: "/contact.html", rule: "color-contrast", selector: "#helper" }]);
    expect(toMarkdownReport(i)).toContain("## Fixed since baseline");
    expect(toConsole(i)).toContain("fixed (still in baseline) /contact.html");
  });

  it("emits valid JSON with counts", () => {
    const parsed = JSON.parse(toJsonReport(input([]))) as { status: string; counts: { new: number } };
    expect(parsed.status).toBe("fail");
    expect(parsed.counts.new).toBeGreaterThan(0);
  });

  it("builds GitHub annotations and escapes newlines and percent signs", () => {
    const i = input([]);
    i.gate.blocking[0]!.help = "line1\nline2 100%";
    const lines = toGithubAnnotations(i);
    expect(lines.length).toBe(i.gate.blocking.length);
    expect(lines[0]).toContain("line1%0Aline2 100%25");
    expect(lines[0]).not.toContain("\n");
  });

  it("escapes ':' and ',' in the annotation title property", () => {
    const i = input([]);
    i.gate.blocking[0]!.rule = "odd:rule,id";
    const line = toGithubAnnotations(i)[0]!;
    const title = line.slice("::error title=".length, line.indexOf("::", "::error title=".length));
    expect(title).toBe("a11y%3A odd%3Arule%2Cid");
  });
});
