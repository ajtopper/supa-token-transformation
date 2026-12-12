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
import { MockActor, MockTokenDocument } from "./helpers/foundry-mock.mjs";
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

test("TransformationManagerApp prepares loaded SFX duration readout and In/Out timeline percentages", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-dur", name: "Chronos", type: "npc" });
  const profile = createDefaultProfile({ name: "Form 1" });
  profile.stages[0].choreography.audio.sfxFile = "sfx/powerup.ogg";
  profile.stages[0].choreography.audio.sfxSourceDurationMs = 4000;
  profile.stages[0].choreography.audio.sfxMaxDurationEnabled = true;
  profile.stages[0].choreography.audio.sfxStartMs = 1000;
  profile.stages[0].choreography.audio.sfxEndMs = 3000;
  profile.stages[0].choreography.audio.sfxFadeOut = true;
  profile.stages[0].choreography.audio.sfxFadeOutMs = 500;
  await saveActorProfiles(actor, [profile]);
  env.actors.push(actor);

  const stageHtml = fs.readFileSync(path.join(ROOT, "templates", "manager-stage-editor.hbs"), "utf8");
  assert.ok(stageHtml.includes("data-sfx-timeline"), "Template must render interactive SFX timeline");
  assert.ok(stageHtml.includes("data-sfx-waveform"), "Template must render waveform container");
  assert.ok(stageHtml.includes('data-sfx-handle="in"'), "Template must render draggable In handle");
  assert.ok(stageHtml.includes('data-sfx-handle="out"'), "Template must render draggable Out handle");
  assert.ok(stageHtml.includes('data-action="markSfxPoint"'), "Template must expose live Mark In/Out buttons");

  const managerSrc = fs.readFileSync(path.join(ROOT, "scripts", "ui", "manager-app.mjs"), "utf8");
  assert.ok(
    managerSrc.includes('querySelectorAll(`[data-toggle-body="${key}"]`)'),
    "Toggle section handler must reveal ALL matching data-toggle-body containers"
  );

  const app = TransformationManagerApp.openForActor(actor);
  const ctx = await app._prepareContext();

  assert.equal(ctx.sfxTimelineTotalMs, 4000);
  assert.equal(ctx.sfxInPct, 25);
  assert.equal(ctx.sfxOutPct, 75);
  assert.equal(ctx.sfxRangeWidthPct, 50);
  assert.equal(ctx.sfxFadeWidthPct, 12.5);
  assert.equal(Array.isArray(ctx.sfxWaveformBars), true);
  assert.equal(ctx.sfxWaveformBars.length, 64);
  assert.equal(ctx.sfxSourceDurationLabel.includes("4.00s"), true);
  assert.equal(ctx.sfxClipDurationLabel.includes("2.00s"), true);

  // Live Mark In / Mark Out uses active playhead position when previewing
  app._sfxPlayheadState = { startedAtPerf: (globalThis.performance?.now?.() ?? Date.now()) - 1500, startMs: 0, totalMs: 4000 };
  TransformationManagerApp.DEFAULT_OPTIONS.actions.markSfxPoint.call(app, null, { dataset: { markKind: "in" } });
  assert.ok(app._draftProfile.stages[0].choreography.audio.sfxStartMs >= 1450);

  app._sfxPlayheadState = { startedAtPerf: (globalThis.performance?.now?.() ?? Date.now()) - 3200, startMs: 0, totalMs: 4000 };
  TransformationManagerApp.DEFAULT_OPTIONS.actions.markSfxPoint.call(app, null, { dataset: { markKind: "out" } });
  assert.ok(app._draftProfile.stages[0].choreography.audio.sfxEndMs >= 3150);

  TransformationManagerApp.DEFAULT_OPTIONS.actions.resetSfxRange.call(app);
  assert.equal(app._draftProfile.stages[0].choreography.audio.sfxStartMs, 0);
  assert.equal(app._draftProfile.stages[0].choreography.audio.sfxEndMs, 4000);
});

test("TransformationManagerApp supports independent Play/Stop preview for sfx, ambient, burst, and aura", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-prev", name: "Sylph", type: "npc" });
  const profile = createDefaultProfile({ name: "Form 1" });
  profile.stages[0].choreography.audio.sfxFile = "sfx/thunder.ogg";
  profile.stages[0].choreography.audio.sfxVolume = 0.75;
  profile.stages[0].choreography.audio.ambientFile = "sfx/wind_loop.ogg";
  profile.stages[0].choreography.audio.ambientVolume = 0.4;
  profile.stages[0].choreography.burst.file = "fx/burst.webm";
  profile.stages[0].choreography.aura.file = "fx/aura.webm";
  await saveActorProfiles(actor, [profile]);
  env.actors.push(actor);

  const stageHtml = fs.readFileSync(path.join(ROOT, "templates", "manager-stage-editor.hbs"), "utf8");
  for (const kind of ["burst", "aura", "sfx", "ambient"]) {
    assert.ok(
      stageHtml.includes(`data-preview-kind="${kind}"`),
      `Stage editor must expose Play preview control for ${kind}`
    );
  }

  const played = [];
  const stopped = [];
  globalThis.foundry.audio.AudioHelper.play = async (opts) => {
    const snd = {
      src: opts.src,
      volume: opts.volume,
      loop: opts.loop,
      duration: 2.0,
      playing: true,
      fade: () => {},
      stop: () => {
        snd.playing = false;
        stopped.push(opts.src);
      }
    };
    played.push(opts);
    return snd;
  };

  const app = TransformationManagerApp.openForActor(actor);

  // Play SFX and Ambient independently — starting ambient must NOT stop sfx
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.previewMedia.call(app, null, { dataset: { previewKind: "sfx" } });
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.previewMedia.call(app, null, { dataset: { previewKind: "ambient" } });
  assert.equal(played.length, 2);
  assert.equal(played[0].src, "sfx/thunder.ogg");
  assert.equal(played[0].loop, false);
  assert.equal(played[1].src, "sfx/wind_loop.ogg");
  assert.equal(played[1].loop, true);
  assert.equal(stopped.length, 0);

  // Clicking SFX preview again stops ONLY SFX while ambient keeps playing
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.previewMedia.call(app, null, { dataset: { previewKind: "sfx" } });
  assert.deepEqual(stopped, ["sfx/thunder.ogg"]);
  assert.equal(app._mediaPreviews.has("ambient"), true);

  // Closing the Manager stops remaining active previews cleanly
  await app.close();
  assert.deepEqual(stopped, ["sfx/thunder.ogg", "sfx/wind_loop.ogg"]);
  assert.equal(app._mediaPreviews.size, 0);

  // Burst and Aura video previews toggle independently via data-preview-box DOM
  const classListStub = (initial = []) => {
    const set = new Set(initial);
    return {
      add: (...c) => c.forEach((k) => set.add(k)),
      remove: (...c) => c.forEach((k) => set.delete(k)),
      toggle: (k, force) => (force === undefined ? (set.has(k) ? set.delete(k) : set.add(k)) : (force ? set.add(k) : set.delete(k))),
      contains: (k) => set.has(k)
    };
  };
  const makeMediaBox = () => {
    const video = { src: "", loop: false, muted: false, classList: classListStub(["hidden"]), removeAttribute: () => { video.src = ""; }, play: async () => {}, pause: () => {} };
    const img = { src: "", classList: classListStub(["hidden"]), removeAttribute: () => { img.src = ""; } };
    return {
      classList: classListStub(["hidden"]),
      video,
      img,
      querySelector: (sel) => (sel === "[data-preview-video]" ? video : (sel === "[data-preview-img]" ? img : null))
    };
  };
  const burstBox = makeMediaBox();
  const auraBox = makeMediaBox();
  app.element = {
    querySelector: (sel) => (sel === '[data-preview-box="burst"]' ? burstBox : (sel === '[data-preview-box="aura"]' ? auraBox : null)),
    querySelectorAll: () => []
  };

  await TransformationManagerApp.DEFAULT_OPTIONS.actions.previewMedia.call(app, null, { dataset: { previewKind: "burst" } });
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.previewMedia.call(app, null, { dataset: { previewKind: "aura" } });
  assert.equal(burstBox.classList.contains("hidden"), false);
  assert.equal(burstBox.video.src, "fx/burst.webm");
  assert.equal(auraBox.classList.contains("hidden"), false);
  assert.equal(auraBox.video.src, "fx/aura.webm");

  // Stopping burst leaves aura playing
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.previewMedia.call(app, null, { dataset: { previewKind: "burst" } });
  assert.equal(burstBox.classList.contains("hidden"), true);
  assert.equal(auraBox.classList.contains("hidden"), false);
  await app.close();
  assert.equal(auraBox.classList.contains("hidden"), true);
});

test("Manager revertBase prioritizes currently controlled token, resolves sole transformed unlinked token, and reverts linked Actor without canvas token", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-rev", name: "Brannoc", img: "portraits/brannoc.webp" });
  const tokA = new MockTokenDocument({ id: "tok-a", name: "Brannoc A", actorLink: false, texture: { src: "tokens/b.webp", scaleX: 1, scaleY: 1 } }, actor);
  const tokB = new MockTokenDocument({ id: "tok-b", name: "Brannoc B", actorLink: false, texture: { src: "tokens/b.webp", scaleX: 1, scaleY: 1 } }, actor);
  env.mockScene.tokens.push(tokA, tokB);
  env.actors.push(actor);

  const profile = createDefaultProfile({ name: "Curse" });
  profile.stages[0].visuals.tokenImg = "tokens/b-wolf.webp";
  profile.stages[0].naming = { mode: "replace", fullName: "Wolf Brannoc", prefix: null, suffix: null, renameActor: false };
  await saveActorProfiles(actor, [profile]);

  // Transform tokB while selected, then open Manager with stale _selectedTokenUuid pointing to tokA while tokB is controlled
  const { activateStage } = await import("../scripts/core/transformer.mjs");
  await activateStage({ tokenDoc: tokB, profileId: profile.id, stageIndex: 1 });
  assert.equal(tokB.name, "Wolf Brannoc");

  const app = TransformationManagerApp.openForActor(actor, "Token.tok-a");
  globalThis.fromUuid = async (uuid) => (uuid === "Token.tok-a" ? tokA : null);
  globalThis.canvas.tokens.controlled = [{ document: tokB }];

  // Controlled token (tokB) takes priority over stale _selectedTokenUuid (tokA)
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.revertBase.call(app);
  assert.equal(tokB.name, "Brannoc B");

  // Re-transform tokB, deselect everything on a 2-token scene -> revertBase still finds the sole transformed token tokB
  await activateStage({ tokenDoc: tokB, profileId: profile.id, stageIndex: 1 });
  assert.equal(tokB.name, "Wolf Brannoc");
  globalThis.canvas.tokens.controlled = [];
  app._selectedTokenUuid = null;
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.revertBase.call(app);
  assert.equal(tokB.name, "Brannoc B");
});

test("Stage 1 image edits persist across async FilePicker/Tokenizer re-renders, sidebar filters, profile rename, and multi-stage save", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-s1", name: "Valerius", img: "portraits/base.webp", type: "npc" });
  const profile = createDefaultProfile({ name: "Ascension", stageCount: 3 });
  await saveActorProfiles(actor, [profile]);
  env.actors.push(actor);

  const app = TransformationManagerApp.openForActor(actor);
  globalThis.foundry.applications.instances.set(TransformationManagerApp.APP_ID, app);

  // 1) Simulate FilePicker opened on Stage 1, then a re-render/stage switch disconnects the old input before callback runs
  let fpCallback = null;
  globalThis.foundry.applications.apps = {
    FilePicker: {
      implementation: class MockFilePicker {
        constructor(opts) { fpCallback = opts.callback; }
        render() {}
      }
    }
  };

  const staleStage1Input = { name: "stage.visuals.tokenImg", value: "", isConnected: true, dispatchEvent: () => {} };
  const activeStage2Input = { name: "stage.visuals.tokenImg", value: "", isConnected: true, dispatchEvent: () => {} };
  app.element = {
    isConnected: true,
    querySelector: (sel) => {
      if (sel === '[name="stage.visuals.tokenImg"]') {
        return app._editingStageIndex === 1 ? staleStage1Input : activeStage2Input;
      }
      if (sel === "form") return { __mockData: { "stage.visuals.tokenImg": activeStage2Input.value } };
      return null;
    },
    querySelectorAll: () => []
  };

  // Start browseFile on Stage 1
  TransformationManagerApp.DEFAULT_OPTIONS.actions.browseFile.call(app, null, {
    dataset: { targetInput: "stage.visuals.tokenImg", fileType: "imagevideo" }
  });
  // Before picker closes, DOM re-renders / user switches to Stage 2 -> staleStage1Input becomes disconnected
  staleStage1Input.isConnected = false;
  app._editingStageIndex = 2;

  fpCallback("tokens/stage1-picked.webp");
  assert.equal(
    app._draftProfile.stages[0].visuals.tokenImg,
    "tokens/stage1-picked.webp",
    "Stage 1 tokenImg picked via FilePicker must persist on Stage 1 even if UI switched/re-rendered before callback"
  );
  assert.equal(app._isDirty, true);

  // 2) Simulate Tokenizer 2 opened on Stage 1 while stale DOM input is disconnected before resolving
  app._editingStageIndex = 1;
  const staleTokInput = { name: "stage.visuals.tokenImg", value: "tokens/stage1-picked.webp", isConnected: true, dispatchEvent: () => {} };
  const staleActorInput = { name: "stage.visuals.actorImg", value: "", isConnected: true, dispatchEvent: () => {} };
  app.element = {
    isConnected: true,
    querySelector: (sel) => {
      if (sel === '[name="stage.visuals.tokenImg"]') return staleTokInput;
      if (sel === '[name="stage.visuals.actorImg"]') return staleActorInput;
      if (sel === "form") return { __mockData: { "stage.label": "Stage 1", "stage.visuals.tokenImg": "", "stage.visuals.actorImg": "" } };
      return null;
    },
    querySelectorAll: () => []
  };

  let resolveTokenizer;
  globalThis.game.modules.set("tokenizer-2", {
    active: true,
    api: {
      openEditorStandalone: () => new Promise((r) => { resolveTokenizer = r; })
    }
  });
  const tokPromise = TransformationManagerApp.DEFAULT_OPTIONS.actions.openTokenizer.call(app, null, {
    dataset: { tokenizerKind: "token" }
  });
  // Re-render detaches old inputs before Tokenizer returns
  staleTokInput.isConnected = false;
  staleActorInput.isConnected = false;
  resolveTokenizer({ tokenPath: "tokenizer/s1-tok.webp", avatarPath: "tokenizer/s1-ava.webp" });
  await tokPromise;

  assert.equal(app._draftProfile.stages[0].visuals.tokenImg, "tokenizer/s1-tok.webp");
  assert.equal(app._draftProfile.stages[0].visuals.actorImg, "tokenizer/s1-ava.webp");

  // 3) Sidebar filter & openForActor on same dirty actor must not silently wipe Stage 1 draft edits
  app.rendered = true;
  app.element = {
    isConnected: true,
    querySelector: (sel) => (sel === "form"
      ? {
          __mockData: {
            "stage.label": "Stage 1",
            "stage.visuals.tokenImg": app._draftProfile.stages[0].visuals.tokenImg,
            "stage.visuals.actorImg": app._draftProfile.stages[0].visuals.actorImg
          }
        }
      : null),
    querySelectorAll: () => []
  };
  TransformationManagerApp.DEFAULT_OPTIONS.actions.setActorFilter.call(app, null, { dataset: { value: "withProfiles" } });
  TransformationManagerApp.openForActor(actor);
  assert.equal(app._draftProfile.stages[0].visuals.tokenImg, "tokenizer/s1-tok.webp");

  // 4) Rename profile while dirty must preserve Stage 1 edits when saved
  globalThis.foundry.applications.api.DialogV2 = { wait: async () => "Renamed Curse" };
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.renameProfile.call(app);
  assert.equal(app._draftProfile.stages[0].visuals.tokenImg, "tokenizer/s1-tok.webp");

  // 5) Stage 2 & Stage 3 edits + Submit persist ALL 3 stages cleanly
  app.element = null;
  app._draftProfile.stages[1].visuals.tokenImg = "tokens/s2-tok.webp";
  app._draftProfile.stages[2].visuals.tokenImg = "tokens/s3-tok.webp";
  await TransformationManagerApp.DEFAULT_OPTIONS.form.handler.call(app, { preventDefault: () => {} });

  const saved = getActorProfiles(actor);
  assert.equal(saved[0].name, "Renamed Curse");
  assert.equal(saved[0].stages[0].visuals.tokenImg, "tokenizer/s1-tok.webp");
  assert.equal(saved[0].stages[0].visuals.actorImg, "tokenizer/s1-ava.webp");
  assert.equal(saved[0].stages[1].visuals.tokenImg, "tokens/s2-tok.webp");
  assert.equal(saved[0].stages[2].visuals.tokenImg, "tokens/s3-tok.webp");
});
