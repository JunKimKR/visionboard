// Local static server for tests. Serves face-report/ with an optional entry page at "/".
// Usage: node scripts/serve.mjs [--port 8765] [--entry index.html]
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".bin": "application/octet-stream",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

async function handle(req, res, entry) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    return send(res, 400, "bad request");
  }
  if (pathname === "/" || pathname === "/index.html") pathname = "/" + entry;

  const file = path.resolve(ROOT, "." + pathname);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return send(res, 403, "forbidden");

  let info;
  try {
    info = await stat(file);
  } catch {
    return send(res, 404, "not found");
  }
  if (!info.isFile()) return send(res, 404, "not found");

  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  send(res, 200, await readFile(file), type);
}

export function startServer({ port = 8765, entry = "index.html" } = {}) {
  const server = http.createServer((req, res) => {
    handle(req, res, entry).catch(() => send(res, 500, "error"));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const port = Number(opt("--port", "8765"));
  const entry = opt("--entry", "index.html");
  startServer({ port, entry }).then(() => {
    console.log(`serving ${ROOT} at http://127.0.0.1:${port}/ (entry: ${entry})`);
  });
}
