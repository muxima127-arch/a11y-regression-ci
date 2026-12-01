import { describe, expect, it } from "vitest";
import { selectorOf, toIssues } from "../src/normalize.js";
import { loadFixture } from "./helpers.js";

describe("normalize", () => {
  it("joins iframe hops with >> and shadow paths with >>>", () => {
    expect(selectorOf({ target: ["#embed", "button.inner"] })).toBe("#embed >> button.inner");
    expect(selectorOf({ target: [["#host", "button.shadow"]] })).toBe("#host >>> button.shadow");
  });

  it("dedupes identical route+rule+selector and sorts the output", () => {
    const issues = toIssues(loadFixture());
    const idx = issues.filter((i) => i.route === "/index.html" && i.selector === "button.icon-btn");
    expect(idx).toHaveLength(1);
    expect(issues.map((i) => `${i.route} ${i.rule}`)).toEqual(
      [...issues.map((i) => `${i.route} ${i.rule}`)].sort(),
    );
  });

  it("keeps a missing impact as unknown and tolerates missing html/helpUrl", () => {
    const link = toIssues(loadFixture()).find((i) => i.rule === "link-name");
    expect(link).toMatchObject({ impact: "unknown", html: "", helpUrl: "" });
  });

  it("returns an empty list when nothing is violated", () => {
    expect(toIssues([{ route: "/x", violations: [] }])).toEqual([]);
  });
});
