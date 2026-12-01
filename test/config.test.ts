import { describe, expect, it } from "vitest";
import { assertLocalUrl, parseConfig } from "../src/config.js";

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
});
