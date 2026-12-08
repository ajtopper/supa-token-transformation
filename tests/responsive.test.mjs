import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("compiled CSS is clean of DaisyUI .tabs{ and .toggle{ core leaks and Tailwind preflight", () => {
  const cssPath = path.join(ROOT, "styles", "supa-token-transformation.css");
  assert.ok(fs.existsSync(cssPath), "Compiled styles/supa-token-transformation.css must exist");
  const css = fs.readFileSync(cssPath, "utf8");
  assert.equal(/(^|[{}])\s*\.tabs\{/.test(css), false, "Built CSS must not emit global .tabs{ rule");
  assert.equal(/(^|[{}])\s*\.toggle\{/.test(css), false, "Built CSS must not emit global .toggle{ rule");
});

test("templates use native Foundry data-tooltip and never DaisyUI .tooltip[data-tip]", () => {
  const tplDir = path.join(ROOT, "templates");
  if (!fs.existsSync(tplDir)) return;
  for (const name of fs.readdirSync(tplDir)) {
    if (!name.endsWith(".hbs")) continue;
    const content = fs.readFileSync(path.join(tplDir, name), "utf8");
    assert.equal(
      /class="[^"]*\btooltip\b[^"]*"[^>]*data-tip=/.test(content),
      false,
      `${name} must use Foundry data-tooltip="..."`
    );
  }
});
