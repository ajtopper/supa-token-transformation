import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock, MockActor, MockTokenDocument } from "./helpers/foundry-mock.mjs";
import { createDefaultProfile } from "../scripts/core/schema.mjs";
import { saveActorProfiles, getRuntimeState } from "../scripts/core/state-store.mjs";
import {
  buildPublicApi,
  generateMacrosForProfile,
  syncMacrosForProfile,
  findLinkedMacros,
  deleteLinkedMacros
} from "../scripts/core/macros.mjs";

test("public API resolves controlled token, sole/linked scene token fallback, and warns when ambiguous", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-m", name: "Boss M", uuid: "Actor.boss-m" });
  const profile = createDefaultProfile({ name: "Demon Form", stageCount: 2 });
  await saveActorProfiles(actor, [profile]);

  const tok1 = new MockTokenDocument({ id: "tok-m1", actorLink: false }, actor);
  env.mockScene.tokens.push(tok1);

  const api = buildPublicApi();
  // 1. No controlled token, but sole matching token on scene -> auto-resolves!
  const ok = await api.activateStage({ actorUuid: actor.uuid, profileId: profile.id, stageIndex: 1 });
  assert.equal(ok, true);
  assert.equal(getRuntimeState(tok1)?.activeStage?.stageIndex, 1);

  // 2. Second unlinked token added, none controlled -> ambiguous warning
  const tok2 = new MockTokenDocument({ id: "tok-m2", actorLink: false }, actor);
  env.mockScene.tokens.push(tok2);
  const ambig = await api.activateStage({ actorUuid: actor.uuid, profileId: profile.id, stageIndex: 2 });
  assert.equal(ambig, false);
  assert.ok(env.notifications.warn.length > 0);

  // 3. Controlled token explicitly targeted
  globalThis.canvas.tokens.controlled = [tok2.object];
  const okControlled = await api.nextStage({ actorUuid: actor.uuid, profileId: profile.id });
  assert.equal(okControlled, true);
  assert.equal(getRuntimeState(tok2)?.activeStage?.stageIndex, 1);
});

test("generateMacrosForProfile creates single or per-stage macros, syncs edits, and cleans up deletions", async () => {
  const env = setupFoundryMock();
  const actor = new MockActor({ id: "boss-g", name: "Dragon", uuid: "Actor.boss-g" });
  const profile = createDefaultProfile({ name: "Inferno", stageCount: 2 });
  profile.stages[0].label = "Embers";
  profile.stages[0].visuals.tokenImg = "tokens/embers.webp";
  await saveActorProfiles(actor, [profile]);

  // Generate per-stage macros (2 stages + 1 revert = 3)
  const created = await generateMacrosForProfile({ actor, profile, mode: "per_stage" });
  assert.equal(created.length, 3);
  assert.equal(env.folders.length, 2); // Root folder + Actor subfolder
  assert.ok(created[0].command.includes(profile.id));

  // Sync after Stage 1 rename
  profile.stages[0].label = "Blaze";
  await syncMacrosForProfile({ actor, profile });
  assert.ok(created[0].name.includes("Blaze"));

  // Linked lookup and deletion
  const linked = findLinkedMacros({ actorUuid: actor.uuid, profileId: profile.id });
  assert.equal(linked.length, 3);
  await deleteLinkedMacros({ actorUuid: actor.uuid, profileId: profile.id });
  assert.equal(env.macros.length, 0);
});
