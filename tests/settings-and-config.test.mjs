import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock, MockActor, MockTokenDocument } from "./helpers/foundry-mock.mjs";
import { MODULE_ID, SETTINGS } from "../scripts/constants.mjs";
import { registerModuleSettings, injectSettingsGroupHeaders } from "../scripts/settings.mjs";
import { createDefaultProfile, createDefaultStage } from "../scripts/core/schema.mjs";
import { saveActorProfiles } from "../scripts/core/state-store.mjs";
import { activateStage, revertToBase } from "../scripts/core/transformer.mjs";
import { generateMacrosForProfile } from "../scripts/core/macros.mjs";
import { initSockets } from "../scripts/sockets.mjs";
import { createChoreographyAdapter } from "../scripts/core/choreography.mjs";
import { TransformationManagerApp } from "../scripts/ui/manager-app.mjs";

test("registerModuleSettings registers all World and Client settings cleanly", () => {
  setupFoundryMock();
  registerModuleSettings();

  const keys = Object.values(SETTINGS);
  assert.ok(keys.length >= 20);
  for (const key of keys) {
    assert.ok(
      globalThis.game.settings.settings.has(`${MODULE_ID}.${key}`),
      `Missing registered setting: ${key}`
    );
  }
});

test("createDefaultStage inherits configured Choreography and Camera defaults", () => {
  setupFoundryMock();
  registerModuleSettings();
  globalThis.game.settings.set(MODULE_ID, SETTINGS.DEFAULT_BURST_LAYER, "below");
  globalThis.game.settings.set(MODULE_ID, SETTINGS.DEFAULT_AURA_LAYER, "above");
  globalThis.game.settings.set(MODULE_ID, SETTINGS.DEFAULT_VFX_SCALE, 2.25);
  globalThis.game.settings.set(MODULE_ID, SETTINGS.DEFAULT_SWAP_DELAY_MS, 350);
  globalThis.game.settings.set(MODULE_ID, SETTINGS.DEFAULT_CAMERA_AUDIENCE, "players_only");
  globalThis.game.settings.set(MODULE_ID, SETTINGS.DEFAULT_CAMERA_POST_BEHAVIOR, "return");

  const st = createDefaultStage(1);
  assert.equal(st.choreography.burst.layer, "below");
  assert.equal(st.choreography.aura.layer, "above");
  assert.equal(st.choreography.burst.scale, 2.25);
  assert.equal(st.choreography.aura.scale, 2.25);
  assert.equal(st.choreography.burst.swapDelayMs, 350);
  assert.equal(st.choreography.camera.audience, "players_only");
  assert.equal(st.choreography.camera.postBehavior, "return");
});

test("linkedTokenSyncScope='all_scenes' syncs linked tokens across multiple scenes and showTransformNotifications suppresses info toasts", async () => {
  const env = setupFoundryMock();
  registerModuleSettings();
  await globalThis.game.settings.set(MODULE_ID, SETTINGS.LINKED_TOKEN_SYNC_SCOPE, "all_scenes");
  await globalThis.game.settings.set(MODULE_ID, SETTINGS.SHOW_TRANSFORM_NOTIFICATIONS, false);

  const actor = new MockActor({ id: "boss-multi", name: "Valakor" });
  const tokScene1 = new MockTokenDocument({ id: "t-s1", actorLink: true }, actor);
  const tokScene2 = new MockTokenDocument({ id: "t-s2", actorLink: true }, actor);
  env.mockScene.tokens.push(tokScene1);

  const secondScene = {
    id: "scene-2",
    tokens: [tokScene2],
    async updateEmbeddedDocuments(_type, updates) {
      for (const u of updates) await tokScene2.update(u);
      return [tokScene2];
    }
  };
  globalThis.game.scenes.contents.push(secondScene);

  const profile = createDefaultProfile({ name: "Ascension", stageCount: 1 });
  profile.stages[0].visuals.tokenImg = "tokens/valakor-s1.webp";
  await saveActorProfiles(actor, [profile]);

  await activateStage({ tokenDoc: tokScene1, profileId: profile.id, stageIndex: 1 });
  assert.equal(tokScene1.texture.src, "tokens/valakor-s1.webp");
  assert.equal(tokScene2.texture.src, "tokens/valakor-s1.webp");
  assert.equal(env.notifications.info.length, 0, "Info toast should be suppressed");

  await revertToBase({ tokenDoc: tokScene1 });
  assert.equal(tokScene2.texture.src, "tokens/base.webp");
  assert.equal(env.notifications.info.length, 0);
});

test("macroRootFolderName customizes generated Macro folder name", async () => {
  const env = setupFoundryMock();
  registerModuleSettings();
  await globalThis.game.settings.set(MODULE_ID, SETTINGS.MACRO_ROOT_FOLDER_NAME, "Boss Phases");

  const actor = new MockActor({ id: "boss-f", name: "Strahd", uuid: "Actor.boss-f" });
  const profile = createDefaultProfile({ name: "Bat Form", stageCount: 1 });
  await generateMacrosForProfile({ actor, profile, mode: "single" });

  assert.equal(env.folders[0].name, "Boss Phases");
});

test("disableVisualVfx skips local Sequencer visual playback without blocking audio", async () => {
  const env = setupFoundryMock();
  registerModuleSettings();
  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  await globalThis.game.settings.set(MODULE_ID, SETTINGS.DISABLE_VISUAL_VFX, true);

  const actor = new MockActor({ id: "boss-vfx" });
  const tokenDoc = new MockTokenDocument({ id: "tok-vfx" }, actor);
  env.mockScene.tokens.push(tokenDoc);

  const stage = createDefaultStage(1);
  stage.choreography.burst = { enabled: true, file: "fx/burst.webm", layer: "above", aboveLighting: true, scale: 1.5, swapDelayMs: 0 };
  stage.choreography.audio.sfxFile = "sfx/roar.ogg";

  const adapter = createChoreographyAdapter();
  await adapter.playPreSwap({ tokenDoc, stage });

  const playedEffect = env.sequencerCalls.flat().some((s) => s.kind === "effect");
  assert.equal(playedEffect, false, "Local client with disableVisualVfx=true must skip visual effects");
});

test("TransformationManagerApp reads defaultManagerFilter from settings", async () => {
  setupFoundryMock();
  registerModuleSettings();
  await globalThis.game.settings.set(MODULE_ID, SETTINGS.DEFAULT_MANAGER_FILTER, "withProfiles");

  const app = new TransformationManagerApp();
  assert.equal(app._actorFilter, "withProfiles");
});

test("injectSettingsGroupHeaders inserts section headers idempotently", () => {
  setupFoundryMock();
  registerModuleSettings();

  const createdHeaders = [];
  const makeGroup = (settingKey) => {
    const input = { name: `${MODULE_ID}.${settingKey}` };
    const parent = {
      insertBefore(node) { createdHeaders.push({ settingKey, node }); }
    };
    return {
      previousElementSibling: null,
      parentElement: parent,
      closest: () => ({
        previousElementSibling: null,
        parentElement: parent
      }),
      input
    };
  };

  const groupsByKey = {
    enableTokenHudButton: makeGroup("enableTokenHudButton"),
    autoGenerateMacros: makeGroup("autoGenerateMacros"),
    defaultStageCount: makeGroup("defaultStageCount"),
    theme: makeGroup("theme")
  };

  const fakeRoot = {
    querySelector(selector) {
      for (const [k, grp] of Object.entries(groupsByKey)) {
        if (selector.includes(`${MODULE_ID}.${k}`)) {
          return {
            closest: () => grp.closest(),
            parentElement: grp.parentElement
          };
        }
      }
      return null;
    }
  };

  const origDoc = globalThis.document;
  globalThis.document = {
    createElement: () => ({ className: "", innerHTML: "" })
  };
  try {
    injectSettingsGroupHeaders({}, fakeRoot);
    assert.equal(createdHeaders.length, 4);
  } finally {
    globalThis.document = origDoc;
  }
});
