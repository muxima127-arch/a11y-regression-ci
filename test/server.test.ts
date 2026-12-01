import { describe, expect, it } from "vitest";
import { resolve, join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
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

  it("does not follow symlinks that point outside the root and hides dotfiles", async () => {
    const dir = mkdtempSync(join(tmpdir(), "a11y-srv-"));
    try {
      const root = join(dir, "root");
      const outside = join(dir, "outside");
      mkdirSync(root);
      mkdirSync(outside);
      writeFileSync(join(outside, "secret.txt"), "top secret");
      writeFileSync(join(root, "ok.html"), "<h1>ok</h1>");
      writeFileSync(join(root, ".hidden"), "dot");
      symlinkSync(join(outside, "secret.txt"), join(root, "link.txt"));
      const server = await serveStatic(root);
      try {
        expect((await fetch(`${server.url}/ok.html`)).status).toBe(200);
        const link = await fetch(`${server.url}/link.txt`);
        expect(link.status).toBe(403);
        expect(await link.text()).not.toContain("top secret");
        expect((await fetch(`${server.url}/.hidden`)).status).toBe(403);
      } finally {
        await server.close();
      }
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
