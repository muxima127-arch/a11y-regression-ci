import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { RouteScan } from "../src/types.js";

export function loadFixture(): RouteScan[] {
  const path = fileURLToPath(new URL("./fixtures/axe-results.json", import.meta.url));
  return JSON.parse(readFileSync(path, "utf8")) as RouteScan[];
}
