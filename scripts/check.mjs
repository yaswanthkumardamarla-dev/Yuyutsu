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
  "gmail-context.js",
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
  "gmail-context.js",
  "gmail-content.js",
  "sidepanel.js",
  "prompt-engine.js",
  "storage.js",
  "context-scope.js",
];

const publicationPngs = [
  ["store-assets/promo-small-440x280.png", 440, 280],
  ["store-assets/screenshot-gmail-reply-1280x800.png", 1280, 800],
];

const publicationDocuments = [
  "PRIVACY.md",
  "STORE_LISTING.md",
  "RELEASE_CHECKLIST.md",
  "TESTING.md",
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

const gmailScripts = manifest.content_scripts?.find((entry) => (
  entry.matches?.includes("https://mail.google.com/*")
))?.js || [];
if (gmailScripts.join(",") !== "gmail-context.js,gmail-content.js") {
  errors.push("Gmail content scripts must load gmail-context.js before gmail-content.js");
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

for (const [file, expectedWidth, expectedHeight] of publicationPngs) {
  try {
    const png = readFileSync(resolve(root, file));
    const isPng = png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const width = isPng ? png.readUInt32BE(16) : 0;
    const height = isPng ? png.readUInt32BE(20) : 0;
    if (width !== expectedWidth || height !== expectedHeight) {
      errors.push(`${file}: expected ${expectedWidth}x${expectedHeight}, found ${width}x${height}`);
    }
  } catch {
    errors.push(`Missing publication asset: ${file}`);
  }
}

for (const file of publicationDocuments) {
  try {
    if (statSync(resolve(root, file)).size === 0) errors.push(`Empty publication document: ${file}`);
  } catch {
    errors.push(`Missing publication document: ${file}`);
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

const gmailSource = readFileSync(resolve(root, "gmail-content.js"), "utf8");
if (!gmailSource.includes("if (!await hasPrivacyConsent()) return;")) {
  errors.push("gmail-content.js must gate automatic context publication on privacy consent");
}

const storageSource = readFileSync(resolve(root, "storage.js"), "utf8");
const storageConsentVersion = storageSource.match(/PRIVACY_CONSENT_VERSION\s*=\s*"([^"]+)"/)?.[1];
const gmailConsentVersion = gmailSource.match(/PRIVACY_CONSENT_VERSION\s*=\s*"([^"]+)"/)?.[1];
if (!storageConsentVersion || storageConsentVersion !== gmailConsentVersion) {
  errors.push("Privacy consent versions must match in storage.js and gmail-content.js");
}

const privacyPolicy = readFileSync(resolve(root, "PRIVACY.md"), "utf8");
if (!/Limited Use requirements/i.test(privacyPolicy)) {
  errors.push("PRIVACY.md must include the Chrome Web Store Limited Use disclosure");
}

if (errors.length) {
  console.error("Yuyutsu validation failed:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("Yuyutsu validation passed.");
console.log(`Checked ${requiredFiles.length} required files and ${javascriptFiles.length} JavaScript files.`);
