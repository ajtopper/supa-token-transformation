import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("CHANGELOG.md contains section for current module.json version", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8"));
  const changelog = fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8");
  assert.ok(changelog.includes(`[${manifest.version}]`), `CHANGELOG.md must contain [${manifest.version}]`);
});

test("release packager is free/open (no --protected) and excludes dev files", () => {
  const pkgScript = fs.readFileSync(path.join(ROOT, "scripts", "release", "package.mjs"), "utf8");
  assert.equal(/--protected/.test(pkgScript), false, "Free module must not bundle --protected mode");
  assert.ok(pkgScript.includes("tests"));
  assert.ok(pkgScript.includes("scripts/release"));
});
