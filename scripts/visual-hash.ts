/**
 * Demo helper: renders /index.html of two site folders and prints a SHA-256 of each
 * screenshot, to show that the accessibility regression is invisible on screen.
 * This is a one-off proof for the demo, not an image-diff feature.
 */
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serveStatic } from "../src/server.js";

async function hashOf(dir: string): Promise<string> {
  const server = await serveStatic(resolve(dir));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(`${server.url}/index.html`, { waitUntil: "load" });
    const png = await page.screenshot({ animations: "disabled" });
    return createHash("sha256").update(png).digest("hex");
  } finally {
    await browser.close();
    await server.close();
  }
}

const [a, b] = process.argv.slice(2);
if (!a || !b) {
  console.error("usage: visual-hash <dirA> <dirB>");
  process.exit(2);
}
const [ha, hb] = [await hashOf(a), await hashOf(b)];
console.log(`${a}: ${ha}`);
console.log(`${b}: ${hb}`);
console.log(ha === hb ? "screenshots are byte-identical" : "screenshots differ");
