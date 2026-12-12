import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock, MockActor, MockTokenDocument } from "./helpers/foundry-mock.mjs";
import {
  createDefaultProfile,
  createDefaultStage,
  validateAndNormalizeProfile,
  exportProfileJson,
  importProfileJson
} from "../scripts/core/schema.mjs";
import {
  getActorProfiles,
  saveActorProfiles,
  getRuntimeState,
  setRuntimeState,
  clearRuntimeState
} from "../scripts/core/state-store.mjs";

test("createDefaultProfile seeds 3 stages by default and caps at 10", () => {
  setupFoundryMock();
  const profile = createDefaultProfile({ name: "Infernal Form", stageCount: 3 });
  assert.equal(profile.name, "Infernal Form");
  assert.equal(profile.stages.length, 3);
  assert.deepEqual(profile.stages.map((s) => s.index), [1, 2, 3]);

  const capped = createDefaultProfile({ name: "Too Many", stageCount: 25 });
  assert.equal(capped.stages.length, 10);
});

test("JSON export/import preserves schemaVersion 1 and regenerates fresh IDs", () => {
  setupFoundryMock();
  const profile = createDefaultProfile({ name: "Dragon Phase" });
  profile.stages[0].visuals.tokenImg = "tokens/dragon-1.webp";
  profile.stages[1].naming.mode = "prefix_suffix";
  profile.stages[1].naming.prefix = "[Awakened] ";

  const raw = exportProfileJson(profile);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.schemaVersion, 1);

  const imported = importProfileJson(raw);
  assert.notEqual(imported.id, profile.id);
  assert.equal(imported.name, "Dragon Phase");
  assert.equal(imported.stages[0].visuals.tokenImg, "tokens/dragon-1.webp");
  assert.equal(imported.stages[1].naming.prefix, "[Awakened] ");

  assert.throws(() => importProfileJson("{bad json"));
  assert.throws(() => importProfileJson(JSON.stringify({ schemaVersion: 99 })));
});

test("state-store routes runtime state to TokenDocument when unlinked and World Actor when linked, and clears cleanly with ForcedDeletion", async () => {
  setupFoundryMock();
  const actor = new MockActor({ id: "boss-1", name: "Boss" });
  const unlinkedToken = new MockTokenDocument({ id: "tok-u", actorLink: false }, actor);
  const linkedToken = new MockTokenDocument({ id: "tok-l", actorLink: true }, actor);

  const profile = createDefaultProfile({ name: "Form A" });
  await saveActorProfiles(actor, [profile]);
  assert.equal(getActorProfiles(actor).length, 1);

  await setRuntimeState(unlinkedToken, { activeStage: { profileId: profile.id, stageIndex: 1 }, baseState: { capturedAt: 1 } });
  assert.equal(getRuntimeState(unlinkedToken)?.activeStage?.stageIndex, 1);
  assert.equal(getRuntimeState(linkedToken), null);

  await setRuntimeState(linkedToken, { activeStage: { profileId: profile.id, stageIndex: 2 }, baseState: { capturedAt: 2 } });
  assert.equal(getRuntimeState(linkedToken)?.activeStage?.stageIndex, 2);
  assert.equal(actor.getFlag("supa-token-transformation", "state")?.activeStage?.stageIndex, 2);

  await clearRuntimeState(unlinkedToken);
  assert.equal(getRuntimeState(unlinkedToken), null);
  assert.equal(unlinkedToken.flags["supa-token-transformation"]?.state, undefined);
});

test("normalizeStage handles expandObject numeric-keyed managedEffects, legacy numeric modes, and mixed linkedEffectIds", () => {
  setupFoundryMock();
  const normalized = validateAndNormalizeProfile({
    name: "FormData Shape",
    stages: [
      {
        label: "S1",
        bonuses: {
          managedEffects: {
            0: { key: "system.attributes.ac.bonus", mode: "2", value: "+3", priority: "" },
            1: { key: "system.attributes.hp.max", type: "override", value: "200", priority: "10" }
          },
          linkedEffectIds: [false, "eff-1", "eff-1"]
        }
      }
    ]
  });

  assert.equal(normalized.stages[0].bonuses.managedEffects.length, 2);
  assert.equal(normalized.stages[0].bonuses.managedEffects[0].type, "add");
  assert.equal(normalized.stages[0].bonuses.managedEffects[1].type, "override");
  assert.deepEqual(normalized.stages[0].bonuses.linkedEffectIds, ["eff-1"]);
});

test("schema normalizes SFX fadeOut toggle and duration cleanly", () => {
  setupFoundryMock();
  const stage = createDefaultStage(1);
  assert.equal(stage.choreography.audio.sfxFadeOut, false);
  assert.equal(stage.choreography.audio.sfxFadeOutMs, 1000);

  const normalized = validateAndNormalizeProfile({
    name: "SFX Fade",
    stages: [
      {
        label: "Stage 1",
        choreography: {
          audio: {
            sfxFile: "sfx/transform.ogg",
            sfxVolume: 0.6,
            sfxDelayMs: 100,
            sfxFadeOut: true,
            sfxFadeOutMs: "1500"
          }
        }
      }
    ]
  });
  assert.equal(normalized.stages[0].choreography.audio.sfxFadeOut, true);
  assert.equal(normalized.stages[0].choreography.audio.sfxFadeOutMs, 1500);

  const zeroFade = validateAndNormalizeProfile({
    name: "Zero Fade",
    stages: [
      {
        choreography: {
          audio: { sfxFadeOut: true, sfxFadeOutMs: 0 }
        }
      }
    ]
  });
  assert.equal(zeroFade.stages[0].choreography.audio.sfxFadeOutMs, 0);
});

test("schema normalizes SFX max duration limit and source duration metadata cleanly", () => {
  setupFoundryMock();
  const stage = createDefaultStage(1);
  assert.equal(stage.choreography.audio.sfxMaxDurationEnabled, false);
  assert.equal(stage.choreography.audio.sfxMaxDurationMs, 2000);
  assert.equal(stage.choreography.audio.sfxSourceDurationMs, null);

  const normalized = validateAndNormalizeProfile({
    name: "Trimmed SFX",
    stages: [
      {
        label: "Stage 1",
        choreography: {
          audio: {
            sfxFile: "sfx/epic_roar.ogg",
            sfxMaxDurationEnabled: true,
            sfxMaxDurationMs: "3500",
            sfxSourceDurationMs: "8450.6",
            sfxFadeOut: true,
            sfxFadeOutMs: 1000
          }
        }
      }
    ]
  });

  assert.equal(normalized.stages[0].choreography.audio.sfxMaxDurationEnabled, true);
  assert.equal(normalized.stages[0].choreography.audio.sfxMaxDurationMs, 3500);
  assert.equal(normalized.stages[0].choreography.audio.sfxStartMs, 0);
  assert.equal(normalized.stages[0].choreography.audio.sfxEndMs, 3500);
  assert.equal(normalized.stages[0].choreography.audio.sfxSourceDurationMs, 8451);

  const ranged = validateAndNormalizeProfile({
    name: "In Out Range",
    stages: [
      {
        label: "Stage 1",
        choreography: {
          audio: {
            sfxFile: "sfx/epic_roar.ogg",
            sfxMaxDurationEnabled: true,
            sfxStartMs: "1200",
            sfxEndMs: "4000",
            sfxSourceDurationMs: 6000
          }
        }
      }
    ]
  });
  assert.equal(ranged.stages[0].choreography.audio.sfxStartMs, 1200);
  assert.equal(ranged.stages[0].choreography.audio.sfxEndMs, 4000);
  assert.equal(ranged.stages[0].choreography.audio.sfxMaxDurationMs, 2800);
});
