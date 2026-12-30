import { build } from "vite";
import { copyFile, cp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const test = process.argv.includes("--test");
const local = test || process.argv.includes("--local");
const site = test
  ? "http://127.0.0.1:17391"
  : local
    ? "http://127.0.0.1:3000"
    : "https://webcadence.app";
const outDir = resolve(
  test
    ? "release/chrome-test"
    : local
      ? "release/chrome-local"
      : "release/chrome",
);
await build({
  configFile: false,
  root: resolve("extension"),
  publicDir: false,
  define: { "import.meta.env.CADENCE_SITE": JSON.stringify(site) },
  build: {
    outDir,
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        popup: resolve("extension/popup.html"),
        worker: resolve("extension/worker.ts"),
      },
      output: { entryFileNames: "[name].js" },
    },
  },
});
const manifest = JSON.parse(await readFile("extension/manifest.json", "utf8"));
const matches = [new URL(site).protocol + "//" + new URL(site).hostname + "/*"];
if (local) manifest.name += " (local)";
manifest.host_permissions = matches;
manifest.content_scripts = [{ matches, js: ["sync.js"] }];
await writeFile(outDir + "/manifest.json", JSON.stringify(manifest, null, 2));
await writeFile(
  outDir + "/sync.js",
  `if(location.origin === "${site}") {
  chrome.runtime.onMessage.addListener(message=>{
    if(message==="saved") window.dispatchEvent(new Event("cadence-entry-added"));
  });
}`,
);
await cp("public/emoji", outDir + "/emoji", { recursive: true });
await copyFile("branding/cadence-tiktok.png", outDir + "/icon.png");
