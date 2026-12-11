import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock, MockActor, MockTokenDocument } from "./helpers/foundry-mock.mjs";
import { createDefaultProfile } from "../scripts/core/schema.mjs";
import { saveActorProfiles, getRuntimeState } from "../scripts/core/state-store.mjs";
import { activateStage, nextStage, previousStage, revertToBase } from "../scripts/core/transformer.mjs";

test("unlinked token transformation isolates copies, replaces stages non-cumulatively, and reverts cleanly", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({
    id: "boss-u",
    name: "Necromancer",
    img: "portraits/necro-base.webp",
    system: { attributes: { hp: { value: 20, max: 100 }, ac: { bonus: 0 } } }
  });
  const tokA = new MockTokenDocument({ id: "tok-a", name: "Necro A", actorLink: false, texture: { src: "tokens/base.webp", scaleX: 1, scaleY: 1 } }, actor);
  const tokB = new MockTokenDocument({ id: "tok-b", name: "Necro B", actorLink: false, texture: { src: "tokens/base.webp", scaleX: 1, scaleY: 1 } }, actor);
  env.mockScene.tokens.push(tokA, tokB);

  const profile = createDefaultProfile({ name: "Lich Ascension", stageCount: 3 });
  profile.stages[0].visuals.tokenImg = "tokens/s1.webp";
  profile.stages[0].naming = { mode: "prefix_suffix", prefix: "[Dark] ", suffix: "", fullName: null, renameActor: false };
  profile.stages[0].bonuses.managedEffects = [{ key: "system.attributes.ac.bonus", type: "add", value: "2", priority: null }];

  profile.stages[1].visuals.tokenImg = "tokens/s2.webp";
  profile.stages[1].visuals.width = 2;
  profile.stages[1].visuals.height = 2;
  profile.stages[1].naming = { mode: "replace", fullName: "Archlich", prefix: null, suffix: null, renameActor: true };
  profile.stages[1].bonuses.managedEffects = [{ key: "system.attributes.ac.bonus", type: "add", value: "5", priority: null }];

  await saveActorProfiles(actor, [profile]);

  // Activate Stage 1 on tokA
  await activateStage({ tokenDoc: tokA, profileId: profile.id, stageIndex: 1 });
  assert.equal(tokA.texture.src, "tokens/s1.webp");
  assert.equal(tokA.name, "[Dark] Necro A");
  assert.equal(tokA.actor.effects.length, 1);
  assert.equal(tokA.actor.effects[0].system.changes[0].value, "2");
  // tokB & World Actor untouched
  assert.equal(tokB.texture.src, "tokens/base.webp");
  assert.equal(actor.name, "Necromancer");

  // Advance to Stage 2 (must replace Stage 1, NOT stack!)
  await nextStage({ tokenDoc: tokA, profileId: profile.id });
  assert.equal(tokA.texture.src, "tokens/s2.webp");
  assert.equal(tokA.width, 2);
  assert.equal(tokA.name, "Archlich");
  assert.equal(tokA.actor.name, "Archlich");
  assert.equal(tokA.actor.effects.length, 1);
  assert.equal(tokA.actor.effects[0].system.changes[0].value, "5");

  // Step back to Stage 1
  await previousStage({ tokenDoc: tokA });
  assert.equal(getRuntimeState(tokA)?.activeStage?.stageIndex, 1);
  assert.equal(tokA.name, "[Dark] Necro A");
  assert.equal(tokA.width, 1);

  // Revert to Base State
  await revertToBase({ tokenDoc: tokA });
  assert.equal(getRuntimeState(tokA), null);
  assert.equal(tokA.texture.src, "tokens/base.webp");
  assert.equal(tokA.name, "Necro A");
  assert.equal(tokA.actor.name, "Necromancer");
  assert.equal(tokA.actor.effects.length, 0);
});

test("linked token transformation syncs World Actor and all linked tokens in active scene", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-l", name: "Ignathar", img: "portraits/boss.webp" });
  const tok1 = new MockTokenDocument({ id: "tok-1", name: "Ignathar", actorLink: true, texture: { src: "tokens/boss.webp", scaleX: 1, scaleY: 1 } }, actor);
  const tok2 = new MockTokenDocument({ id: "tok-2", name: "Ignathar", actorLink: true, texture: { src: "tokens/boss.webp", scaleX: 1, scaleY: 1 } }, actor);
  env.mockScene.tokens.push(tok1, tok2);

  const profile = createDefaultProfile({ name: "Infernal", stageCount: 2 });
  profile.stages[0].visuals.tokenImg = "tokens/boss-s1.webp";
  profile.stages[0].visuals.actorImg = "portraits/boss-s1.webp";
  profile.stages[0].naming = { mode: "prefix_suffix", prefix: "🔥 ", suffix: "", fullName: null, renameActor: true };
  await saveActorProfiles(actor, [profile]);

  await activateStage({ tokenDoc: tok1, profileId: profile.id, stageIndex: 1 });
  assert.equal(actor.img, "portraits/boss-s1.webp");
  assert.equal(actor.name, "🔥 Ignathar");
  assert.equal(tok1.texture.src, "tokens/boss-s1.webp");
  assert.equal(tok2.texture.src, "tokens/boss-s1.webp");
  assert.equal(tok2.name, "🔥 Ignathar");

  await revertToBase({ tokenDoc: tok2 });
  assert.equal(actor.img, "portraits/boss.webp");
  assert.equal(actor.name, "Ignathar");
  assert.equal(tok1.texture.src, "tokens/boss.webp");
  assert.equal(tok2.texture.src, "tokens/boss.webp");
});

test("Dynamic Ring override applies Stage tokenImg as ring.subject.texture fallback and reverts cleanly", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-ring", name: "Lycan", img: "portraits/lycan.webp" });
  const tok = new MockTokenDocument({
    id: "tok-ring",
    name: "Lycan",
    actorLink: false,
    texture: { src: "tokens/human-square.jpg", scaleX: 1, scaleY: 1 },
    ring: {
      enabled: true,
      colors: { ring: "#ffffff", background: "#000000" },
      effects: 1,
      subject: { texture: "tokens/human-square.jpg", scale: 1 }
    }
  }, actor);
  env.mockScene.tokens.push(tok);

  const profile = createDefaultProfile({ name: "Wolf Ring", stageCount: 2 });
  profile.stages[0].visuals.tokenImg = "tokens/wolf-round.webp";
  profile.stages[0].visuals.ring = {
    override: true,
    enabled: true,
    ringColor: "#ff6600",
    backgroundColor: "#1a0a00",
    effects: null,
    subjectTexture: null,
    subjectScale: 1.1
  };
  await saveActorProfiles(actor, [profile]);

  await activateStage({ tokenDoc: tok, profileId: profile.id, stageIndex: 1 });
  assert.equal(tok.ring.enabled, true);
  assert.equal(tok.ring.subject.texture, "tokens/wolf-round.webp", "Stage tokenImg must override stale base subjectTexture when blank");
  assert.equal(tok.ring.subject.scale, 1.1);

  await revertToBase({ tokenDoc: tok });
  assert.equal(tok.ring.subject.texture, "tokens/human-square.jpg");
});
