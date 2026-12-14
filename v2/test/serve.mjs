import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("v2");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(String(req.url || "/").split("?")[0]);
  const file = path.resolve(root, `.${pathname === "/" ? "/test/options-preview.html" : pathname}`);
  if (!file.startsWith(root)) {
    res.writeHead(403);
    res.end("forbidden");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, {
      "content-type": types[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(data);
  });
});

server.listen(4173, "127.0.0.1", () => {
  console.log("http://127.0.0.1:4173/options/preview.html");
});
