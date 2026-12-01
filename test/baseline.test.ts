import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildBaseline,
  loadPreviousBaseline,
  diffAgainstBaseline,
  parseBaseline,
  serializeBaseline,
} from "../src/baseline.js";
import { toIssues } from "../src/normalize.js";
import type { Baseline } from "../src/types.js";
import { loadFixture } from "./helpers.js";

const ROUTES = ["/index.html", "/products.html", "/contact.html"];

describe("baseline diff", () => {
  it("reports nothing new when the baseline already lists every issue", () => {
    const current = toIssues(loadFixture());
    const baseline = buildBaseline(current, ROUTES);
    const d = diffAgainstBaseline(current, baseline, ROUTES);
    expect(d.newIssues).toEqual([]);
    expect(d.known).toHaveLength(current.length);
    expect(d.fixed).toEqual([]);
  });

  it("flags a button-name regression as new with route, selector and rule", () => {
    const all = toIssues(loadFixture());
    const withoutButton = all.filter((i) => i.rule !== "button-name");
    const baseline = buildBaseline(withoutButton, ROUTES);
    const d = diffAgainstBaseline(all, baseline, ROUTES);
    expect(d.newIssues.map((i) => [i.route, i.selector, i.rule])).toEqual([
      ["/index.html", "#embed >> button.inner", "button-name"],
      ["/index.html", "#host >>> button.shadow", "button-name"],
      ["/index.html", "button.icon-btn", "button-name"],
    ]);
  });

  it("treats the same rule on a different selector as new", () => {
    const current = toIssues(loadFixture());
    const baseline: Baseline = {
      version: 1,
      issues: current.map((i) => ({ route: i.route, rule: i.rule, selector: i.selector })),
    };
    baseline.issues[0]!.selector = "#renamed";
    const d = diffAgainstBaseline(current, baseline, ROUTES);
    expect(d.newIssues).toHaveLength(1);
    expect(d.fixed).toHaveLength(1);
    expect(d.fixed[0]!.selector).toBe("#renamed");
  });

  it("only marks baseline entries as fixed for routes that were scanned", () => {
    const baseline: Baseline = {
      version: 1,
      issues: [
        { route: "/products.html", rule: "image-alt", selector: "#gone" },
        { route: "/other.html", rule: "image-alt", selector: "#elsewhere" },
      ],
    };
    const d = diffAgainstBaseline([], baseline, ["/products.html"]);
    expect(d.fixed.map((e) => e.selector)).toEqual(["#gone"]);
  });

  it("works with an empty baseline: everything is new", () => {
    const current = toIssues(loadFixture());
    const d = diffAgainstBaseline(current, { version: 1, issues: [] }, ROUTES);
    expect(d.newIssues).toHaveLength(current.length);
  });
});

describe("baseline file", () => {
  it("keeps notes of surviving entries and untouched routes on update", () => {
    const current = toIssues(loadFixture()).filter((i) => i.route === "/products.html");
    const previous: Baseline = {
      version: 1,
      issues: [
        { route: "/products.html", rule: "image-alt", selector: "#hero-photo", note: "ticket 1" },
        { route: "/products.html", rule: "image-alt", selector: "#old", note: "dropped" },
        { route: "/not-scanned.html", rule: "x", selector: "y", note: "keep" },
      ],
    };
    const next = buildBaseline(current, ["/products.html"], previous);
    expect(next.issues).toContainEqual({
      route: "/products.html",
      rule: "image-alt",
      selector: "#hero-photo",
      note: "ticket 1",
    });
    expect(next.issues.find((e) => e.selector === "#old")).toBeUndefined();
    expect(next.issues.find((e) => e.route === "/not-scanned.html")?.note).toBe("keep");
  });

  it("round-trips through serialize and parse with stable ordering", () => {
    const b = buildBaseline(toIssues(loadFixture()), ROUTES);
    const text = serializeBaseline(b);
    expect(serializeBaseline(parseBaseline(text))).toBe(text);
  });

  it("rejects malformed baselines with clear errors", () => {
    expect(() => parseBaseline("not json")).toThrow(/not valid JSON/);
    expect(() => parseBaseline('{"version":2,"issues":[]}')).toThrow(/version/);
    expect(() => parseBaseline('{"version":1,"issues":[{"route":"/a"}]}')).toThrow(/issue #0/);
  });
});

describe("loadPreviousBaseline (used by the baseline command)", () => {
  it("returns undefined only when the file does not exist", async () => {
    const dir = mkdtempSync(join(tmpdir(), "a11y-bl-"));
    try {
      expect(await loadPreviousBaseline(join(dir, "missing.json"))).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("throws on a corrupt baseline instead of letting it be overwritten", async () => {
    const dir = mkdtempSync(join(tmpdir(), "a11y-bl-"));
    try {
      const f = join(dir, "bad.json");
      writeFileSync(f, "{bad", "utf8");
      await expect(loadPreviousBaseline(f)).rejects.toThrow();
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
