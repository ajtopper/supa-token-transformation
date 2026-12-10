import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setupFoundryMock } from "./helpers/foundry-mock.mjs";
import { MODULE_ID, PATREON_URL, SETTINGS } from "../scripts/constants.mjs";
import { registerModuleSettings } from "../scripts/settings.mjs";
import { PatreonWelcomeBadge, maybeShowPatreonWelcomeBadge } from "../scripts/ui/patreon-badge.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("maybeShowPatreonWelcomeBadge shows once for GM on first login and marks patreonWelcomeSeen=true", async () => {
  setupFoundryMock({ isGM: true });
  registerModuleSettings();

  assert.equal(globalThis.game.settings.get(MODULE_ID, SETTINGS.PATREON_WELCOME_SEEN), false);
  const first = await maybeShowPatreonWelcomeBadge();
  assert.ok(first instanceof PatreonWelcomeBadge);
  assert.equal(first.rendered, true);
  assert.equal(globalThis.game.settings.get(MODULE_ID, SETTINGS.PATREON_WELCOME_SEEN), true);

  // Second login / ready must NOT show again
  const second = await maybeShowPatreonWelcomeBadge();
  assert.equal(second, null);
});

test("maybeShowPatreonWelcomeBadge never shows for non-GM players", async () => {
  setupFoundryMock({ isGM: false });
  registerModuleSettings();

  const res = await maybeShowPatreonWelcomeBadge();
  assert.equal(res, null);
  assert.equal(globalThis.game.settings.get(MODULE_ID, SETTINGS.PATREON_WELCOME_SEEN), false);
});

test("patreon-welcome-badge.hbs includes official Tales of Dan Patreon URL and accessible dismiss", () => {
  assert.equal(PATREON_URL, "https://www.patreon.com/c/talesofdan");
  const tpl = fs.readFileSync(path.join(ROOT, "templates", "patreon-welcome-badge.hbs"), "utf8");
  assert.ok(tpl.includes("{{patreonUrl}}"));
  assert.ok(tpl.includes('rel="noopener noreferrer"'));
  assert.ok(tpl.includes('data-action="dismiss"'));
});

test("compiled CSS styles .supa-patreon-badge-app directly for frameless v14 ApplicationV2", () => {
  const css = fs.readFileSync(path.join(ROOT, "styles", "supa-token-transformation.css"), "utf8");
  assert.match(css, /\.supa-patreon-badge-app\s*\{[^}]*position:\s*fixed/i);
  assert.equal(css.includes(".application.supa-patreon-badge-app"), false);
});
