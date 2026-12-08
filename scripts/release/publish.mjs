import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();
const MODULE_ID = "supa-token-transformation";
const API_ENDPOINT = "https://foundryvtt.com/_api/packages/release_version/";

function loadEnvFallback() {
  if (process.env.FVTT_TOKEN) return;
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^([A-Za-z0-9_]+)=(?:"([^"]*)"|'([^']*)'|(.*))$/);
    if (match) {
      const key = match[1];
      const value = match[2] ?? match[3] ?? match[4] ?? "";
      if (!process.env[key]) process.env[key] = value;
    }
  }
}

loadEnvFallback();

export async function publishToFoundry({ dryRun = false } = {}) {
  const token = process.env.FVTT_TOKEN;
  if (!token) {
    console.error(`${MODULE_ID} | FVTT_TOKEN is not set in environment or .env.`);
    process.exit(1);
  }

  const manifestPath = path.join(ROOT_DIR, "module.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

  const payload = {
    id: manifest.id,
    "dry-run": dryRun,
    release: {
      version: manifest.version,
      manifest: manifest.manifest,
      notes: manifest.changelog,
      compatibility: {
        minimum: manifest.compatibility?.minimum,
        verified: manifest.compatibility?.verified
      }
    }
  };

  console.log(`${MODULE_ID} | Submitting release to Foundry Package API (dry-run: ${dryRun})...`);
  const response = await fetch(API_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token
    },
    body: JSON.stringify(payload)
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(`Foundry Publish API returned HTTP ${response.status}: ${body}`);
  }
  console.log(`${MODULE_ID} | Foundry Publish ${dryRun ? "dry-run " : ""}succeeded.`);
  return body;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([a-zA-Z]:)/, "$1"))) {
  const isDryRun = process.argv.includes("--dryRun") || process.argv.includes("--dry-run");
  publishToFoundry({ dryRun: isDryRun }).catch((err) => {
    console.error(`${MODULE_ID} | Publish failed:`, err);
    process.exit(1);
  });
}
