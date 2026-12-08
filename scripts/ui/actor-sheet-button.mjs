import { SETTINGS } from "../constants.mjs";
import { getSetting } from "../settings.mjs";
import { TransformationManagerApp } from "./manager-app.mjs";

/**
 * Inject optional "Transformations" shortcut into Actor Sheet V2 header controls.
 * @param {object} app
 * @param {Array<object>} controls
 */
export function handleActorSheetHeaderControls(app, controls) {
  if (!globalThis.game?.user?.isGM) return;
  if (!getSetting(SETTINGS.ENABLE_ACTOR_SHEET_BUTTON, true)) return;
  const actor = app?.document ?? app?.actor;
  if (!actor || !Array.isArray(controls)) return;
  if (controls.some((c) => c.action === "supaTokenTransformation")) return;

  controls.push({
    icon: "fa-solid fa-wand-magic-sparkles",
    label: "SUPA_TRANSFORM.ActorSheet.OpenManager",
    action: "supaTokenTransformation",
    onClick: () => TransformationManagerApp.openForActor(actor)
  });
}

/**
 * Fallback header button injector for ActorSheet v1 / legacy sheets.
 * @param {object} app
 * @param {Array<object>} buttons
 */
export function handleLegacyActorSheetHeaderButtons(app, buttons) {
  if (!globalThis.game?.user?.isGM) return;
  if (!getSetting(SETTINGS.ENABLE_ACTOR_SHEET_BUTTON, true)) return;
  const actor = app?.document ?? app?.actor ?? app?.object;
  if (!actor || !Array.isArray(buttons)) return;
  if (buttons.some((b) => b.class === "supa-token-transformation-btn")) return;

  buttons.unshift({
    class: "supa-token-transformation-btn",
    icon: "fa-solid fa-wand-magic-sparkles",
    label: "SUPA_TRANSFORM.ActorSheet.OpenManager",
    onclick: () => TransformationManagerApp.openForActor(actor)
  });
}
