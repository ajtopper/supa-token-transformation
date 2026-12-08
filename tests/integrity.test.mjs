import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("module.json satisfies Foundry v14 manifest & Tales of Dan rules", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "module.json"), "utf8"));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

  assert.equal(manifest.id, "supa-token-transformation");
  assert.equal(manifest.compatibility?.minimum, "14");
  assert.equal(manifest.compatibility?.verified, "14");
  assert.equal(manifest.version, pkg.version);
  assert.notEqual(manifest.protected, true);
  assert.equal(manifest.socket, true);
  assert.equal(manifest.scripts, undefined);
  assert.deepEqual(manifest.esmodules, ["scripts/supa-token-transformation.mjs"]);

  for (const rel of [
    ...(manifest.esmodules ?? []),
    ...(manifest.styles ?? []),
    ...(manifest.languages ?? []).map((l) => l.path),
    manifest.readme,
    manifest.license
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Declared manifest file must exist: ${rel}`);
  }
});
