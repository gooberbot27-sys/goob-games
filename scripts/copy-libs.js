// Copies Scramjet v2, its controller, and the transports from node_modules into /public
// so Vercel serves them as plain static files. Runs on every build (npm run build).
import fs from "node:fs";
import path from "node:path";

const nm = (...p) => path.resolve("node_modules", "@mercuryworkshop", ...p);
const pub = (...p) => path.resolve("public", ...p);

// "files" = copy only these files; no "files" = copy the whole folder.
const targets = [
  { name: "scramjet",   required: true,  src: nm("scramjet", "dist"),
    files: ["scramjet.js", "scramjet.wasm"] },
  { name: "controller", required: true,  src: nm("scramjet-controller", "dist"),
    files: ["controller.api.js", "controller.inject.js", "controller.sw.js"] },
  { name: "libcurl",    required: true,  src: nm("libcurl-transport", "dist") },
  { name: "epoxy",      required: false, src: nm("epoxy-transport", "dist") },
];

// Old Scramjet v1 / bare-mux folders from earlier versions of the site.
for (const old of ["scram", "baremux"]) fs.rmSync(pub(old), { recursive: true, force: true });

let failed = false;
for (const { name, required, src, files } of targets) {
  const dest = pub(name);
  const missing = !fs.existsSync(src) ? [src] : (files || []).filter((f) => !fs.existsSync(path.join(src, f)));
  if (missing.length) {
    console.log(`${required ? "✗ MISSING" : "! skipped"} ${name}: ${missing.map((m) => path.relative(".", m)).join(", ")}`);
    if (required) failed = true;
    continue;
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  if (files) for (const f of files) fs.copyFileSync(path.join(src, f), path.join(dest, f));
  else fs.cpSync(src, dest, { recursive: true });
  console.log(`✓ copied ${name}`);
}
if (failed) {
  console.error("\nA required file is missing. Run `npm install` and check the versions in package.json.");
  process.exit(1);
}
