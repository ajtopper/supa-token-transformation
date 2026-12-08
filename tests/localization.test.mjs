import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function flattenKeys(obj, prefix = "", map = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flattenKeys(v, key, map);
    else map.set(key, v);
  }
  return map;
}

function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, ext, out);
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
}

test("lang/en.json and lang/pt-BR.json have 100% key parity and non-empty strings", () => {
  const en = flattenKeys(JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "en.json"), "utf8")));
  const pt = flattenKeys(JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "pt-BR.json"), "utf8")));

  const missingInPt = [...en.keys()].filter((k) => !pt.has(k));
  const extraInPt = [...pt.keys()].filter((k) => !en.has(k));
  assert.deepEqual(missingInPt, [], `Keys missing in pt-BR.json: ${missingInPt.join(", ")}`);
  assert.deepEqual(extraInPt, [], `Extra keys in pt-BR.json: ${extraInPt.join(", ")}`);

  for (const [k, v] of [...en.entries(), ...pt.entries()]) {
    assert.ok(typeof v === "string" && v.trim().length > 0, `Empty translation for ${k}`);
  }
});

test("all SUPA_TRANSFORM keys referenced in scripts/templates exist in lang/en.json", () => {
  const en = flattenKeys(JSON.parse(fs.readFileSync(path.join(ROOT, "lang", "en.json"), "utf8")));
  const files = [
    ...walk(path.join(ROOT, "scripts"), ".mjs"),
    ...walk(path.join(ROOT, "templates"), ".hbs")
  ];

  const keyRegex = /["'](SUPA_TRANSFORM\.[A-Za-z0-9_.]+)["']/g;
  for (const file of files) {
    if (file.includes(`${path.sep}release${path.sep}`)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const match of text.matchAll(keyRegex)) {
      const key = match[1];
      assert.ok(en.has(key), `Missing i18n key ${key} referenced in ${path.relative(ROOT, file)}`);
    }
  }
});
