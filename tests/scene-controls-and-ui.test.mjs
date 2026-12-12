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
import { getActorProfiles, saveActorProfiles } from "../scripts/core/state-store.mjs";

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

test("TransformationManagerApp guards dirty edits on Actor switch, duplicates profile on same Actor, and confirms stage deletion", async () => {
  const env = setupFoundryMock();
  const actorA = new MockActor({ id: "boss-a", name: 'Boss "Alpha"', type: "npc" });
  const actorB = new MockActor({ id: "boss-b", name: "Boss Beta", type: "npc" });
  const profile = createDefaultProfile({ name: "Form 1" });
  await saveActorProfiles(actorA, [profile]);
  env.actors.push(actorA, actorB);

  const app = TransformationManagerApp.openForActor(actorA);
  app._draftProfile.stages[0].label = "Edited Hybrid";
  app._isDirty = true;

  // Cancel switching actor while dirty -> keeps actorA and unsaved edits
  globalThis.foundry.applications.api.DialogV2 = {
    wait: async () => "cancel",
    confirm: async () => false
  };
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.selectActor.call(app, null, { dataset: { actorId: "boss-b" } });
  assert.equal(app._selectedActorId, "boss-a");
  assert.equal(app._isDirty, true);
  assert.equal(app._draftProfile.stages[0].label, "Edited Hybrid");

  // Delete stage cancelled via DialogV2.confirm -> keeps all 3 stages
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.deleteStage.call(app);
  assert.equal(app._draftProfile.stages.length, 3);

  // Delete stage confirmed -> removes stage 1
  globalThis.foundry.applications.api.DialogV2.confirm = async () => true;
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.deleteStage.call(app);
  assert.equal(app._draftProfile.stages.length, 2);

  // Discard and switch actor -> clears dirty and switches to actorB
  globalThis.foundry.applications.api.DialogV2.wait = async () => "discard";
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.selectActor.call(app, null, { dataset: { actorId: "boss-b" } });
  assert.equal(app._selectedActorId, "boss-b");
  assert.equal(app._isDirty, false);

  // Duplicate profile on same Actor
  app._selectedActorId = "boss-a";
  app._syncDraftFromActor(actorA, profile.id);
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.duplicateProfile.call(app);
  assert.equal(getActorProfiles(actorA).length, 2);
});

test("Manager context uses clean pluralization, non-redundant stage pill labels, and semantic button hierarchy", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-ctx", name: "Brannoc", type: "npc" });
  const profile = createDefaultProfile({ name: "Curse" });
  profile.stages[1].label = "Hybrid";
  await saveActorProfiles(actor, [profile]);
  env.actors.push(actor);

  const app = TransformationManagerApp.openForActor(actor);
  const ctx = await app._prepareContext();

  assert.equal(ctx.actors[0].profileCountLabel, "1 profile");
  assert.equal(ctx.combatStages[0].pillText, "Stage 1");
  assert.equal(ctx.combatStages[1].pillText, "2 · Hybrid");

  const sidebarHtml = fs.readFileSync(path.join(ROOT, "templates", "manager-sidebar.hbs"), "utf8");
  const editorHtml = fs.readFileSync(path.join(ROOT, "templates", "manager-stage-editor.hbs"), "utf8");
  assert.equal(sidebarHtml.includes("btn-primary"), false, "Sidebar filters must not use btn-primary");
  assert.equal(editorHtml.includes("btn-primary"), false, "Editor tabs and stage rail must reserve btn-primary for dirty Save via CSS");
});

test("TransformationManagerApp integrates with Tokenizer 2 standalone editor and warns gracefully when inactive", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-tok", name: "Werewolf", img: "portraits/wolf.webp", type: "npc" });
  const profile = createDefaultProfile({ name: "Moon" });
  await saveActorProfiles(actor, [profile]);
  env.actors.push(actor);

  const app = TransformationManagerApp.openForActor(actor);

  // Inactive Tokenizer 2 -> warns cleanly without crashing
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.openTokenizer.call(app, null, {
    dataset: { tokenizerKind: "token" }
  });
  assert.equal(env.notifications.warn.length > 0, true);

  // Active Tokenizer 2 -> invokes openEditorStandalone and populates stage paths
  let capturedOpts = null;
  globalThis.game.modules.set("tokenizer-2", {
    active: true,
    api: {
      openEditorStandalone: async (opts) => {
        capturedOpts = opts;
        return {
          tokenPath: "tokenizer/werewolf-token.webp",
          avatarPath: "tokenizer/werewolf-avatar.webp"
        };
      }
    }
  });

  const ctx = await app._prepareContext();
  assert.equal(ctx.hasTokenizer2, true);

  await TransformationManagerApp.DEFAULT_OPTIONS.actions.openTokenizer.call(app, null, {
    dataset: { tokenizerKind: "token" }
  });
  assert.equal(capturedOpts.sourceImage, "portraits/wolf.webp");
  assert.equal(app._draftProfile.stages[0].visuals.tokenImg, "tokenizer/werewolf-token.webp");
  assert.equal(app._draftProfile.stages[0].visuals.actorImg, "tokenizer/werewolf-avatar.webp");
  assert.equal(app._isDirty, true);
});

test("TransformationManagerApp exposes direct deleteProfile button and deletes an actor profile cleanly", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-del", name: "Valtor", type: "npc" });
  const p1 = createDefaultProfile({ name: "Form 1" });
  const p2 = createDefaultProfile({ name: "Form 2" });
  await saveActorProfiles(actor, [p1, p2]);
  env.actors.push(actor);

  const combatHtml = fs.readFileSync(path.join(ROOT, "templates", "manager-combat-strip.hbs"), "utf8");
  assert.equal(
    /class="flex items-center gap-1 flex-wrap"[\s\S]*?data-action="deleteProfile"/.test(combatHtml),
    true,
    "Profile bar should expose a direct deleteProfile control next to profile pills"
  );

  const app = TransformationManagerApp.openForActor(actor);
  assert.equal(app._selectedProfileId, p1.id);

  globalThis.foundry.applications.api.DialogV2 = { confirm: async () => false };
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.deleteProfile.call(app);
  assert.equal(getActorProfiles(actor).length, 2);

  globalThis.foundry.applications.api.DialogV2 = { confirm: async () => true };
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.deleteProfile.call(app);
  assert.deepEqual(getActorProfiles(actor).map((p) => p.id), [p2.id]);
  assert.equal(app._selectedProfileId, p2.id);

  // Deleting last remaining profile leaves actor with zero profiles and no draft
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.deleteProfile.call(app);
  assert.equal(getActorProfiles(actor).length, 0);
  assert.equal(app._draftProfile, null);
});
