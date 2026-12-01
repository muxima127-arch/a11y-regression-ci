import { describe, expect, it } from "vitest";
import { assertLocalUrl, parseConfig, resolveRouteUrl } from "../src/config.js";

describe("config", () => {
  const ok = '{"routes":["/a"],"baseline":"b.json"}';

  it("applies defaults and resolves paths against the config dir", () => {
    const c = parseConfig(ok, "/cfg");
    expect(c.failOn).toBe("minor");
    expect(c.baseline).toBe("/cfg/b.json");
    expect(c.tags).toContain("wcag2aa");
  });

  it.each([
    ['{"routes":[],"baseline":"b"}', /non-empty/],
    ['{"routes":["a"],"baseline":"b"}', /must start with/],
    ['{"routes":["/a"]}', /baseline/],
    ['{"routes":["/a"],"baseline":"b","failOn":"huge"}', /failOn/],
    ["nope", /not valid JSON/],
  ])("rejects bad config %s", (text, re) => {
    expect(() => parseConfig(text, "/cfg")).toThrow(re);
  });

  it("only accepts local base URLs unless overridden", () => {
    expect(assertLocalUrl("http://localhost:3000", false).hostname).toBe("localhost");
    expect(() => assertLocalUrl("https://example.org", false)).toThrow(/not local/);
    expect(assertLocalUrl("https://example.org", true).hostname).toBe("example.org");
    expect(() => assertLocalUrl("not a url", false)).toThrow(/Invalid/);
  });

  it.each(["//example.org/x", "/\\example.org/x", "/a\\b"])("rejects route %s that could leave the base host", (route) => {
    const text = JSON.stringify({ routes: [route], baseline: "b.json" });
    expect(() => parseConfig(text, "/cfg")).toThrow(/must be a path/);
  });

  it("resolveRouteUrl keeps the origin of the base URL", () => {
    expect(resolveRouteUrl("/a.html?x=1", "http://127.0.0.1:1234")).toBe("http://127.0.0.1:1234/a.html?x=1");
    expect(() => resolveRouteUrl("//example.org/x", "http://127.0.0.1:1234")).toThrow(/leaves the base origin/);
    expect(() => resolveRouteUrl("/\\example.org/x", "http://127.0.0.1:1234")).toThrow(/leaves the base origin/);
  });
});
