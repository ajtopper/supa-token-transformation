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

test("maybeShowPatreonWelcomeBadge shows for GM while showWelcomeScreen=true and hides once disabled", async () => {
  setupFoundryMock({ isGM: true });
  registerModuleSettings();

  assert.equal(globalThis.game.settings.get(MODULE_ID, SETTINGS.SHOW_WELCOME_SCREEN), true);
  const first = await maybeShowPatreonWelcomeBadge();
  assert.ok(first instanceof PatreonWelcomeBadge);
  assert.equal(first.rendered, true);

  // Simulate checking "Do not show again" on close
  first.element = {
    querySelector: (sel) => (sel === "[data-welcome-dont-show]" ? { checked: true } : null)
  };
  await first.close();
  assert.equal(globalThis.game.settings.get(MODULE_ID, SETTINGS.SHOW_WELCOME_SCREEN), false);

  // Subsequent login / ready must NOT show again
  const second = await maybeShowPatreonWelcomeBadge();
  assert.equal(second, null);
});

test("maybeShowPatreonWelcomeBadge never shows for non-GM players", async () => {
  setupFoundryMock({ isGM: false });
  registerModuleSettings();

  const res = await maybeShowPatreonWelcomeBadge();
  assert.equal(res, null);
  assert.equal(globalThis.game.settings.get(MODULE_ID, SETTINGS.SHOW_WELCOME_SCREEN), true);
});

test("PatreonWelcomeBadge uses standard framed ApplicationV2 and template includes Patreon URL and dont-show checkbox", () => {
  assert.equal(PATREON_URL, "https://www.patreon.com/c/talesofdan");
  assert.notEqual(PatreonWelcomeBadge.DEFAULT_OPTIONS.window?.frame, false);
  const tpl = fs.readFileSync(path.join(ROOT, "templates", "patreon-welcome-badge.hbs"), "utf8");
  assert.ok(tpl.includes("{{patreonUrl}}"));
  assert.ok(tpl.includes('rel="noopener noreferrer"'));
  assert.ok(tpl.includes('data-action="dismiss"'));
  assert.ok(tpl.includes("data-welcome-dont-show"));
});
