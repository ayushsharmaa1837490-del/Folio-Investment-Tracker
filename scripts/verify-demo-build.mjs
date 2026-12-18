import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const config = JSON.parse(readFileSync("firebase.json", "utf8"));
assert.equal(
  config.hosting.public,
  "dist-demo",
  "Hosting must upload the browser demo.",
);
assert.ok(
  !config.functions && !JSON.stringify(config).includes('"run"'),
  "No paid backend should be deployed.",
);
const html = readFileSync("dist-demo/index.html", "utf8");
assert.ok(
  html.includes('id="root"') && html.includes("/assets/"),
  "Rebuild Folio instead of uploading the Firebase welcome page.",
);
const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
const paths = files("dist-demo");
const pwa = JSON.parse(readFileSync("dist-demo/manifest.webmanifest", "utf8"));
const worker = readFileSync("dist-demo/sw.js", "utf8");
assert.equal(pwa.display, "standalone");
for (const size of [192, 512]) {
  const icon = pwa.icons.find((i) => i.sizes === size + "x" + size);
  const png = readFileSync("dist-demo" + icon.src);
  assert.equal(png.readUInt32BE(16), size);
  assert.equal(png.readUInt32BE(20), size);
}
const offline = JSON.parse(worker.match(/ASSETS = (\[.*?\]);/)[1]);
assert.ok(offline.includes("/index.html") && worker.includes("/?demo=1"));
assert.ok(
  offline.every((p) =>
    /^\/(index\.html|manifest\.webmanifest|favicon\.svg|folio-\d+\.png|assets\/[\w.-]+\.(js|css|woff2|ttf))$/.test(
      p,
    ),
  ),
);
for (const file of readdirSync("dist-demo/assets"))
  assert.ok(offline.includes("/assets/" + file), file);
assert.ok(
  !paths.some((p) =>
    /(?:\.env|\.sqlite|\.secrets|service-account|angel-one)/i.test(p),
  ),
  "Private files must not be hosted.",
);
const js = paths
  .filter((p) => p.endsWith(".js"))
  .map((p) => readFileSync(p, "utf8"))
  .join("\n");
assert.ok(
  js.includes("folio-browser-demo-v1"),
  "The browser data adapter is missing.",
);
assert.ok(
  js.includes("/__/firebase/init.json"),
  "Hosted Firebase sign-in is missing.",
);
assert.ok(
  !/ANGEL_ONE_CONFIG_JSON|firebase-admin|node:sqlite/.test(js),
  "Server integrations must stay out of the public bundle.",
);
for (const [, path] of html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+)"/g)) {
  assert.ok(
    statSync(join("dist-demo", path.slice(1))).isFile(),
    `Missing asset: ${path}`,
  );
}
console.log(
  `Verified Folio browser demo: ${paths.length} public files, no Functions or private data.`,
);
const manifest = JSON.parse(
  readFileSync("dist-demo/.vite/manifest.json", "utf8"),
);
const entry = Object.keys(manifest).find((key) => manifest[key].isEntry);
const chunk = (name) =>
  Object.keys(manifest).find((key) => manifest[key].name === name);
const login = new Set();
function visit(key) {
  if (login.has(key)) return;
  login.add(key);
  for (const dependency of manifest[key].imports || []) visit(dependency);
}
visit(entry);
visit(chunk("HostedApp"));
for (const name of [
  "App",
  "OverviewCharts",
  "Analytics",
  "Reports",
  "Planning",
  "Finances",
  "Timeline",
  "ReportCard",
  "reportPdf",
]) {
  const screen = chunk(name);
  assert.ok(
    screen && !login.has(screen),
    `${name} must load after sign-in or navigation.`,
  );
}
console.log(
  `Verified lazy loading: ${login.size} sign-in chunks; dashboard, charts and reports load separately.`,
);
