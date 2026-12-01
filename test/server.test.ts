import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { resolveInside, serveStatic } from "../src/server.js";

describe("static server", () => {
  it("refuses path traversal", () => {
    expect(resolveInside("/srv/site", "/../etc/passwd")).toBeNull();
    expect(resolveInside("/srv/site", "/%2e%2e/etc/passwd")).toBeNull();
    expect(resolveInside("/srv/site", "/a/b.html")).toBe("/srv/site/a/b.html");
  });

  it("serves files and 404s on missing ones (loopback only)", async () => {
    const server = await serveStatic(resolve("demo/site-baseline"));
    try {
      const ok = await fetch(`${server.url}/index.html`);
      expect(ok.status).toBe(200);
      expect(await ok.text()).toContain("<h1>");
      expect((await fetch(`${server.url}/missing.html`)).status).toBe(404);
    } finally {
      await server.close();
    }
  });
});
