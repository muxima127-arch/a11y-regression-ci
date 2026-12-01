import { describe, expect, it } from "vitest";
import { evaluateGate } from "../src/gate.js";
import type { DiffResult, Issue } from "../src/types.js";

const mk = (impact: Issue["impact"], selector: string): Issue => ({
  route: "/a",
  rule: "r",
  selector,
  impact,
  help: "h",
  helpUrl: "",
  html: "",
});

const diff = (newIssues: Issue[], fixed = 0): DiffResult => ({
  newIssues,
  known: [],
  fixed: Array.from({ length: fixed }, (_, n) => ({ route: "/a", rule: "r", selector: `f${n}` })),
});

describe("gate", () => {
  it("passes with no new issues", () => {
    expect(evaluateGate(diff([]), { failOn: "minor", failOnStale: false }).failed).toBe(false);
  });

  it("fails on any new issue by default threshold", () => {
    const g = evaluateGate(diff([mk("minor", "x")]), { failOn: "minor", failOnStale: false });
    expect(g.failed).toBe(true);
    expect(g.blocking).toHaveLength(1);
  });

  it("does not fail for new issues below the threshold but still lists them", () => {
    const g = evaluateGate(diff([mk("moderate", "x"), mk("critical", "y")]), {
      failOn: "serious",
      failOnStale: false,
    });
    expect(g.blocking.map((i) => i.selector)).toEqual(["y"]);
    expect(g.belowThreshold.map((i) => i.selector)).toEqual(["x"]);
  });

  it("counts unknown impact like minor", () => {
    expect(
      evaluateGate(diff([mk("unknown", "x")]), { failOn: "minor", failOnStale: false }).failed,
    ).toBe(true);
    expect(
      evaluateGate(diff([mk("unknown", "x")]), { failOn: "moderate", failOnStale: false }).failed,
    ).toBe(false);
  });

  it("fails on stale baseline entries only when asked", () => {
    expect(evaluateGate(diff([], 2), { failOn: "minor", failOnStale: false }).failed).toBe(false);
    const g = evaluateGate(diff([], 2), { failOn: "minor", failOnStale: true });
    expect(g.failed).toBe(true);
    expect(g.staleFails).toBe(true);
  });
});
