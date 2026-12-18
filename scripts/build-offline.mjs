import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const dir = process.argv[2];
const paths = [
  "index.html",
  "manifest.webmanifest",
  "favicon.svg",
  "folio-192.png",
  "folio-512.png",
  ...readdirSync(dir + "/assets")
    .filter((p) => /\.(js|css|woff2|ttf)$/.test(p))
    .map((p) => "assets/" + p),
];
const worker = readFileSync("scripts/offline-worker.js", "utf8");
const hash = createHash("sha256").update(worker);
for (const path of paths)
  hash.update(path).update(readFileSync(dir + "/" + path));
const cache = "folio-shell-" + hash.digest("hex").slice(0, 16);
const assets = paths.map((path) => "/" + path);
writeFileSync(
  dir + "/sw.js",
  "const CACHE = " +
    JSON.stringify(cache) +
    ", ASSETS = " +
    JSON.stringify(assets) +
    ";\n" +
    worker,
);
console.log("Prepared offline judge demo with", assets.length, "static files.");
