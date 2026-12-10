import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INPUT_CSS = path.join(ROOT_DIR, "src", "styles", "tailwind.css");
const OUTPUT_CSS = path.join(ROOT_DIR, "styles", "supa-token-transformation.css");
const TAILWIND_CLI = path.join(ROOT_DIR, "node_modules", "@tailwindcss", "cli", "dist", "index.mjs");
const SCOPE_CLASS = "supa-token-transformation";

function splitSelectorList(header) {
  const parts = [];
  let depthParen = 0;
  let depthBracket = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < header.length; i++) {
    const ch = header[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depthParen++;
    else if (ch === ")" && depthParen > 0) depthParen--;
    else if (ch === "[") depthBracket++;
    else if (ch === "]" && depthBracket > 0) depthBracket--;
    else if (ch === "," && depthParen === 0 && depthBracket === 0) {
      parts.push(header.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(header.slice(start));
  return parts;
}

function expandScopedSelectorList(header, scopeClass = SCOPE_CLASS) {
  const prefix = `.${scopeClass} `;
  if (!header.includes(prefix)) return header;
  const out = [];
  for (const part of splitSelectorList(header)) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const rest = trimmed.slice(prefix.length);
      if (rest.startsWith(".") || rest.startsWith("[")) {
        out.push(`.${scopeClass}${rest}`);
      }
    }
    out.push(part);
  }
  return out.join(",");
}

function findBlockEnd(css, openIdx) {
  let depth = 1;
  let quote = null;
  for (let i = openIdx + 1; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return css.length - 1;
}

function scopeUtilitiesLayer(css, scopeClass = SCOPE_CLASS) {
  const marker = "@layer utilities{";
  const start = css.indexOf(marker);
  if (start === -1) return css;
  const openIdx = start + marker.length - 1;
  const closeIdx = findBlockEnd(css, openIdx);
  const inner = css.slice(openIdx + 1, closeIdx);
  let rewritten = "";
  let headerStart = 0;
  let quote = null;
  let depthParen = 0;
  let depthBracket = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "(") {
      depthParen++;
      continue;
    }
    if (ch === ")" && depthParen > 0) {
      depthParen--;
      continue;
    }
    if (ch === "[") {
      depthBracket++;
      continue;
    }
    if (ch === "]" && depthBracket > 0) {
      depthBracket--;
      continue;
    }
    if (depthParen > 0 || depthBracket > 0) continue;
    if (ch === ";" || ch === "}") {
      rewritten += inner.slice(headerStart, i + 1);
      headerStart = i + 1;
    } else if (ch === "{") {
      const header = inner.slice(headerStart, i);
      rewritten += header.trim().startsWith("@")
        ? header
        : expandScopedSelectorList(header, scopeClass);
      rewritten += "{";
      headerStart = i + 1;
    }
  }
  rewritten += inner.slice(headerStart);
  return css.slice(0, openIdx + 1) + rewritten + css.slice(closeIdx);
}

function buildCss() {
  const rawCss = execFileSync(
    process.execPath,
    [TAILWIND_CLI, "-i", INPUT_CSS, "-o", "-", "--minify"],
    { cwd: ROOT_DIR, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }
  );
  fs.writeFileSync(OUTPUT_CSS, scopeUtilitiesLayer(rawCss, SCOPE_CLASS), "utf8");
}

buildCss();

if (process.argv.includes("--watch")) {
  let timer = null;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => buildCss(), 100);
  };
  for (const dir of ["src/styles", "templates", "scripts"]) {
    fs.watch(path.join(ROOT_DIR, dir), { recursive: true }, rebuild);
  }
}
