import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock, MockActor, MockActiveEffect } from "./helpers/foundry-mock.mjs";
import { inspectActorAttributeKeys, getSystemPresets } from "../scripts/core/schema-inspector.mjs";
import {
  applyStageEffects,
  clearManagedEffects,
  restoreLinkedEffectStates,
  applyResourceTransitionAction
} from "../scripts/core/effects-engine.mjs";

test("schema-inspector flattens Actor.system numeric keys and returns verified system presets", () => {
  setupFoundryMock({ systemId: "tormenta20" });
  const actor = new MockActor({
    system: {
      attributes: {
        pv: { value: 120, max: 120 },
        defesa: { bonus: 0, value: 22 }
      },
      details: { biography: "Boss text" }
    }
  });

  const keys = inspectActorAttributeKeys(actor);
  assert.ok(keys.includes("system.attributes.pv.value"));
  assert.ok(keys.includes("system.attributes.defesa.bonus"));
  assert.equal(keys.includes("system.details.biography"), false);

  const presets = getSystemPresets("tormenta20");
  assert.ok(presets.effectKeys.includes("system.attributes.defesa.bonus"));
  assert.equal(presets.resourceValuePath, "system.attributes.pv.value");
});

test("effects-engine creates v14 ActiveEffect#system.changes, toggles linked effects, and restores base state", async () => {
  setupFoundryMock();
  const preexisting = new MockActiveEffect({ id: "eff-pre", name: "Shielded", disabled: true });
  const actor = new MockActor({ effects: [preexisting] });

  const originalStates = await applyStageEffects({
    actor,
    profileId: "prof-1",
    stageIndex: 2,
    stageLabel: "Awakened",
    stageImg: "tokens/s2.webp",
    managedEffects: [
      { key: "system.attributes.ac.bonus", type: "add", value: "4", priority: 20 }
    ],
    linkedEffectIds: ["eff-pre"],
    capturedLinkedStates: {}
  });

  assert.equal(originalStates["eff-pre"], true);
  assert.equal(preexisting.disabled, false);

  const managed = actor.effects.find((e) => e.getFlag("supa-token-transformation", "managed") === true);
  assert.ok(managed, "Managed ActiveEffect should be created");
  assert.equal(managed.system.changes[0].key, "system.attributes.ac.bonus");
  assert.equal(managed.system.changes[0].type, "add");
  assert.equal(managed.system.changes[0].value, "4");
  assert.equal(managed.changes, undefined, "Must use v14 system.changes, not legacy changes");

  await clearManagedEffects(actor);
  assert.equal(actor.effects.filter((e) => e.getFlag("supa-token-transformation", "managed")).length, 0);

  await restoreLinkedEffectStates(actor, originalStates);
  assert.equal(preexisting.disabled, true);
});

test("applyResourceTransitionAction refills to max or adds delta", async () => {
  setupFoundryMock();
  const actor = new MockActor({
    system: { attributes: { hp: { value: 15, max: 150 } } }
  });

  await applyResourceTransitionAction(actor, {
    enabled: true,
    valuePath: "system.attributes.hp.value",
    maxPath: "system.attributes.hp.max",
    mode: "refill_max",
    delta: 0
  });
  assert.equal(actor.system.attributes.hp.value, 150);

  await applyResourceTransitionAction(actor, {
    enabled: true,
    valuePath: "system.attributes.hp.value",
    maxPath: null,
    mode: "add_delta",
    delta: 50
  });
  assert.equal(actor.system.attributes.hp.value, 200);
});
