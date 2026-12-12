import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setupFoundryMock, MockActor } from "./helpers/foundry-mock.mjs";
import { SETTINGS } from "../scripts/constants.mjs";
import { registerModuleSettings } from "../scripts/settings.mjs";
import { createDefaultProfile } from "../scripts/core/schema.mjs";
import {
  getFavoriteActorIds,
  saveActorProfiles,
  toggleActorFavorite
} from "../scripts/core/state-store.mjs";
import { TransformationManagerApp } from "../scripts/ui/manager-app.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Ticket 01: toggleActorFavorite persists favorites, prunes deleted actors, pins favorites to top, and preserves dirty draft", async () => {
  const env = setupFoundryMock();
  registerModuleSettings();

  const a1 = new MockActor({ id: "act-1", name: "Arwyn", type: "character" });
  const a2 = new MockActor({ id: "act-2", name: "Brannoc", type: "npc" });
  const a3 = new MockActor({ id: "act-3", name: "Caelum", type: "npc" });
  const p2 = createDefaultProfile({ name: "Beast" });
  await saveActorProfiles(a2, [p2]);
  env.actors.push(a1, a2, a3);

  // Open manager on a1 with unsaved Stage 1 edits
  const app = TransformationManagerApp.openForActor(a1);
  const p1 = createDefaultProfile({ name: "Curse" });
  await saveActorProfiles(a1, [p1]);
  app._syncDraftFromActor(a1, p1.id);
  app._draftProfile.stages[0].visuals.tokenImg = "tokens/arwyn-edited.webp";
  app._isDirty = true;

  // Guard: if DialogV2.wait were triggered, fail test (starring must never prompt dirty guard)
  globalThis.foundry.applications.api.DialogV2 = {
    wait: async () => {
      throw new Error("toggleFavorite must not trigger dirty confirmation dialog");
    }
  };

  // Star a3 (Caelum) via Manager action while editing a1
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.toggleFavorite.call(app, null, {
    dataset: { actorId: a3.id }
  });

  assert.equal(app._selectedActorId, a1.id, "Favoriting another actor must not switch selection");
  assert.equal(app._isDirty, true, "Dirty state on active draft must be preserved");
  assert.equal(app._draftProfile.stages[0].visuals.tokenImg, "tokens/arwyn-edited.webp");
  assert.deepEqual(getFavoriteActorIds(env.actors), ["act-3"]);

  // Star a2 (with profile) as well, then check ordering in All and With Profiles (stable order within favorites)
  await toggleActorFavorite(a2.id, env.actors);
  let ctx = await app._prepareContext();
  assert.deepEqual(ctx.actors.map((a) => a.id), ["act-2", "act-3", "act-1"]);
  assert.equal(ctx.actors[0].isFavorite, true);
  assert.equal(ctx.actors[1].isFavorite, true);
  assert.equal(ctx.actors[2].isFavorite, false);

  app._actorFilter = "withProfiles";
  ctx = await app._prepareContext();
  assert.deepEqual(ctx.actors.map((a) => a.id), ["act-2", "act-1"]);

  // Deleted actor IDs are automatically ignored/pruned on read
  env.actors.splice(env.actors.indexOf(a3), 1);
  assert.deepEqual(getFavoriteActorIds(env.actors), ["act-2"]);

  // HTML structure: no nested <button> inside sidebar actor rows
  const sidebarHtml = fs.readFileSync(path.join(ROOT, "templates", "manager-sidebar.hbs"), "utf8");
  assert.equal(/<button\b(?![\s\S]*?<\/button>)[\s\S]*?<button\b/.test(sidebarHtml), false, "Sidebar must not nest buttons");
  assert.ok(sidebarHtml.includes('data-action="toggleFavorite"'));
});

test("Ticket 02: Favorites filter combines with search/folder/type, shows empty hint, and integrates with Default Manager Filter", async () => {
  const env = setupFoundryMock();
  registerModuleSettings();

  const a1 = new MockActor({ id: "fav-1", name: "Ignathar", type: "npc", folder: { name: "Bosses" } });
  const a2 = new MockActor({ id: "fav-2", name: "Lyra", type: "character", folder: { name: "Party" } });
  const a3 = new MockActor({ id: "fav-3", name: "Grimfang", type: "npc", folder: { name: "Bosses" } });
  env.actors.push(a1, a2, a3);

  // Default Manager Filter setting must support "favorites"
  const defFilterSetting = globalThis.game.settings.settings.get(`${globalThis.game.modules.get("supa-token-transformation").id}.${SETTINGS.DEFAULT_MANAGER_FILTER}`);
  assert.ok(Object.hasOwn(defFilterSetting.choices, "favorites"), "Default Manager Filter must include favorites choice");

  await globalThis.game.settings.set("supa-token-transformation", SETTINGS.DEFAULT_MANAGER_FILTER, "favorites");
  const app = TransformationManagerApp.openForActor(a1);
  assert.equal(app._actorFilter, "favorites");

  // Empty favorites initially
  let ctx = await app._prepareContext();
  assert.equal(ctx.isFilterFavorites, true);
  assert.equal(ctx.actors.length, 0);
  assert.equal(ctx.showFavoritesEmptyHint, true);

  // Favorite a1 and a2
  await toggleActorFavorite(a1.id, env.actors);
  await toggleActorFavorite(a2.id, env.actors);
  ctx = await app._prepareContext();
  assert.deepEqual(ctx.actors.map((a) => a.id), ["fav-1", "fav-2"]);
  assert.equal(ctx.showFavoritesEmptyHint, false);

  // Combine Favorites filter with folder, type, and search
  app._folderFilter = "Bosses";
  app._typeFilter = "npc";
  app._searchQuery = "igna";
  ctx = await app._prepareContext();
  assert.deepEqual(ctx.actors.map((a) => a.id), ["fav-1"]);

  // Switching to Favorites filter preserves dirty stage edits
  const p = createDefaultProfile({ name: "Dragon" });
  await saveActorProfiles(a1, [p]);
  app._syncDraftFromActor(a1, p.id);
  app._actorFilter = "all";
  app._draftProfile.stages[0].label = "Wyrm Form";
  app._isDirty = true;

  TransformationManagerApp.DEFAULT_OPTIONS.actions.setActorFilter.call(app, null, {
    dataset: { value: "favorites" }
  });
  assert.equal(app._actorFilter, "favorites");
  assert.equal(app._draftProfile.stages[0].label, "Wyrm Form");
});

test("Ticket 03: Selected actor header exposes synchronized favorite toggle", async () => {
  const env = setupFoundryMock();
  registerModuleSettings();

  const boss = new MockActor({ id: "boss-hdr", name: "Vaelor", type: "npc" });
  const profile = createDefaultProfile({ name: "Demon" });
  await saveActorProfiles(boss, [profile]);
  env.actors.push(boss);

  const app = TransformationManagerApp.openForActor(boss);
  let ctx = await app._prepareContext();
  assert.equal(ctx.selectedActor.isFavorite, false);

  // Favorite via selectedActor id (simulating header star button) while draft is dirty
  app._draftProfile.stages[0].visuals.actorImg = "portraits/vaelor-demon.webp";
  app._isDirty = true;
  await TransformationManagerApp.DEFAULT_OPTIONS.actions.toggleFavorite.call(app, null, {
    dataset: { actorId: boss.id }
  });

  ctx = await app._prepareContext();
  assert.equal(ctx.selectedActor.isFavorite, true);
  assert.equal(ctx.actors.find((a) => a.id === boss.id)?.isFavorite, true);
  assert.equal(app._draftProfile.stages[0].visuals.actorImg, "portraits/vaelor-demon.webp");

  const combatHtml = fs.readFileSync(path.join(ROOT, "templates", "manager-combat-strip.hbs"), "utf8");
  assert.ok(combatHtml.includes('data-action="toggleFavorite"'));
});
