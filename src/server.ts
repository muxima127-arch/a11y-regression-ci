import { createServer, type Server } from "node:http";
import { readFile, realpath, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import type { AddressInfo } from "node:net";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

/** Resolve a request path inside root. Returns null on traversal attempts. */
export function resolveInside(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath.split("?")[0]!.split("#")[0]!);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const base = resolve(root);
  const full = normalize(join(base, decoded));
  if (full !== base && !full.startsWith(base + sep)) return null;
  return full;
}

export interface StaticServer {
  url: string;
  close: () => Promise<void>;
}

/** Serve a directory on 127.0.0.1 with an ephemeral port. */
export async function serveStatic(root: string): Promise<StaticServer> {
  const server: Server = createServer((req, res) => {
    void (async () => {
      const target = resolveInside(root, req.url ?? "/");
      if (!target) {
        res.writeHead(403).end("Forbidden");
        return;
      }
      const rel = target.slice(resolve(root).length);
      if (rel.split(sep).some((seg) => seg.startsWith(".") && seg.length > 1)) {
        res.writeHead(403).end("Forbidden");
        return;
      }
      try {
        const realRoot = await realpath(resolve(root));
        const realTarget = await realpath(target);
        if (realTarget !== realRoot && !realTarget.startsWith(realRoot + sep)) {
          res.writeHead(403).end("Forbidden");
          return;
        }
        let file = target;
        const s = await stat(file);
        if (s.isDirectory()) file = join(file, "index.html");
        const body = await readFile(file);
        res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
        res.end(body);
      } catch {
        res.writeHead(404).end("Not found");
      }
    })();
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}
