import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock } from "./helpers/foundry-mock.mjs";
import { registerSceneControls } from "../scripts/ui/scene-controls.mjs";
import { TransformationManagerApp } from "../scripts/ui/manager-app.mjs";

test("Scene Controls uses v14 Record shape, matching tool.name, visible=isGM, and onChange without onClick", () => {
  setupFoundryMock({ isGM: true });
  const controls = { tokens: { name: "tokens", tools: {} } };
  registerSceneControls(controls);

  const tool = controls.tokens.tools.supaTokenTransformation;
  assert.ok(tool);
  assert.equal(tool.name, "supaTokenTransformation");
  assert.equal(tool.button, true);
  assert.equal(tool.visible, true);
  assert.equal(typeof tool.onChange, "function");
  assert.equal(tool.onClick, undefined);

  // Non-GM user should not see the tool
  setupFoundryMock({ isGM: false });
  const playerControls = { tokens: { name: "tokens", tools: {} } };
  registerSceneControls(playerControls);
  assert.equal(playerControls.tokens.tools.supaTokenTransformation.visible, false);
});

test("TransformationManagerApp obeys ApplicationV2 v14 form rules (contentTag='form', no tag='form')", () => {
  setupFoundryMock();
  const opts = TransformationManagerApp.DEFAULT_OPTIONS;
  assert.equal(opts.window?.contentTag, "form");
  assert.notEqual(opts.tag, "form", "Never set both tag='form' and window.contentTag='form' in v14");
  assert.ok(opts.classes.includes("supa-token-transformation"));
});

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MockActor } from "./helpers/foundry-mock.mjs";
import { createDefaultProfile } from "../scripts/core/schema.mjs";
import { saveActorProfiles } from "../scripts/core/state-store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("TransformationManagerApp tracks dirty state and resets filters cleanly", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-ui", name: "Boss UI" });
  const profile = createDefaultProfile({ name: "Form 1" });
  await saveActorProfiles(actor, [profile]);
  env.actors.push(actor);

  const app = TransformationManagerApp.openForActor(actor);
  assert.equal(app._isDirty, false);

  app._searchQuery = "missing";
  app._folderFilter = "Bosses";
  TransformationManagerApp.DEFAULT_OPTIONS.actions.resetFilters.call(app);
  assert.equal(app._searchQuery, "");
  assert.equal(app._folderFilter, "");

  TransformationManagerApp.DEFAULT_OPTIONS.actions.addStage.call(app);
  assert.equal(app._isDirty, true);

  TransformationManagerApp.DEFAULT_OPTIONS.actions.discardChanges.call(app);
  assert.equal(app._isDirty, false);
  assert.equal(app._draftProfile.stages.length, 3);
});

test("every icon-only button in templates carries an aria-label", () => {
  const tplDir = path.join(ROOT, "templates");
  for (const name of fs.readdirSync(tplDir)) {
    if (!name.endsWith(".hbs")) continue;
    const html = fs.readFileSync(path.join(tplDir, name), "utf8");
    const buttons = html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g);
    for (const [, attrs, inner] of buttons) {
      const stripped = inner.replace(/<i\b[^>]*><\/i>/g, "").replace(/<!--[\s\S]*?-->/g, "").trim();
      if (stripped === "") {
        assert.ok(
          /\baria-label=/.test(attrs),
          `Icon-only button in ${name} must have aria-label: <button${attrs}>`
        );
      }
    }
  }
});
