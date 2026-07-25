import { readFileSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const manifestPath = resolve(root, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

const requiredFiles = [
  "manifest.json",
  "background.js",
  "gmail-content.js",
  "sidepanel.html",
  "sidepanel.css",
  "sidepanel.js",
  "prompt-engine.js",
  "storage.js",
  "context-scope.js",
  "icons/icon-16.png",
  "icons/icon-32.png",
  "icons/icon-48.png",
  "icons/icon-128.png",
];

const javascriptFiles = [
  "background.js",
  "gmail-content.js",
  "sidepanel.js",
  "prompt-engine.js",
  "storage.js",
  "context-scope.js",
];

const errors = [];

if (manifest.manifest_version !== 3) errors.push("manifest_version must be 3");
if (Number(manifest.minimum_chrome_version) < 141) errors.push("minimum_chrome_version must support sidePanel.close");
if (manifest.version !== pkg.version) {
  errors.push(`Version mismatch: manifest.json is ${manifest.version} but package.json is ${pkg.version}`);
}

const contentSecurityPolicy = manifest.content_security_policy?.extension_pages || "";
if (!/script-src 'self'/.test(contentSecurityPolicy)) {
  errors.push("content_security_policy.extension_pages must pin script-src to 'self'");
}

const allowedPermissions = new Set(["sidePanel", "storage"]);
for (const permission of manifest.permissions || []) {
  if (!allowedPermissions.has(permission)) errors.push(`Unexpected permission: ${permission}`);
}

for (const file of requiredFiles) {
  try {
    const stats = statSync(resolve(root, file));
    if (!stats.isFile() || stats.size === 0) errors.push(`Missing or empty file: ${file}`);
  } catch {
    errors.push(`Missing file: ${file}`);
  }
}

for (const file of javascriptFiles) {
  const result = spawnSync(process.execPath, ["--check", resolve(root, file)], { encoding: "utf8" });
  if (result.status !== 0) errors.push(`${file}: ${result.stderr.trim()}`);

  const source = readFileSync(resolve(root, file), "utf8");
  const forbidden = ["fetch(", "XMLHttpRequest", "WebSocket("];
  for (const token of forbidden) {
    if (source.includes(token)) errors.push(`${file}: external network primitive found: ${token}`);
  }
}

if (errors.length) {
  console.error("Yuyutsu validation failed:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("Yuyutsu validation passed.");
console.log(`Checked ${requiredFiles.length} required files and ${javascriptFiles.length} JavaScript files.`);
