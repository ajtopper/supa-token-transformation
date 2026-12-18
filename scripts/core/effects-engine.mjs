import { FLAG_KEYS, MODULE_ID, RESOURCE_MODES } from "../constants.mjs";
import { normalizeEffectChangeType } from "./schema.mjs";

/**
 * Remove all ActiveEffects created by Supa Token Transformation on the target Actor.
 * @param {object} actor
 * @returns {Promise<string[]>}
 */
export async function clearManagedEffects(actor) {
  if (!actor?.effects) return [];
  const managedIds = actor.effects
    .filter((e) => e.getFlag?.(MODULE_ID, FLAG_KEYS.MANAGED_EFFECT) === true)
    .map((e) => e.id);
  if (managedIds.length > 0) {
    await actor.deleteEmbeddedDocuments("ActiveEffect", managedIds);
  }
  return managedIds;
}

/**
 * Restore pre-existing Actor ActiveEffects back to their Base State disabled flags.
 * @param {object} actor
 * @param {Record<string, boolean>} [savedStates]
 */
export async function restoreLinkedEffectStates(actor, savedStates = {}) {
  if (!actor?.effects || !savedStates) return;
  const updates = [];
  for (const [effectId, originalDisabled] of Object.entries(savedStates)) {
    const eff = actor.effects.find((e) => e.id === effectId);
    if (eff && Boolean(eff.disabled) !== Boolean(originalDisabled)) {
      updates.push({ _id: effectId, disabled: Boolean(originalDisabled) });
    }
  }
  if (updates.length > 0) {
    await actor.updateEmbeddedDocuments("ActiveEffect", updates);
  }
}

/**
 * Apply a Stage's managed ActiveEffects (Foundry v14 Active Effects V2: `system.changes`)
 * and enable linked pre-existing Actor ActiveEffects, returning captured Base States for linked effects.
 * @param {object} params
 * @returns {Promise<Record<string, boolean>>}
 */
export async function applyStageEffects({
  actor,
  profileId,
  stageIndex,
  stageLabel,
  stageImg,
  managedEffects = [],
  linkedEffectIds = [],
  capturedLinkedStates = {}
}) {
  if (!actor) return { ...capturedLinkedStates };

  const updatedCaptured = { ...capturedLinkedStates };
  const toggleUpdates = [];

  for (const effectId of linkedEffectIds) {
    const eff = actor.effects?.find((e) => e.id === effectId);
    if (!eff) continue;
    if (!Object.hasOwn(updatedCaptured, effectId)) {
      updatedCaptured[effectId] = Boolean(eff.disabled);
    }
    if (eff.disabled) {
      toggleUpdates.push({ _id: effectId, disabled: false });
    }
  }

  if (toggleUpdates.length > 0) {
    await actor.updateEmbeddedDocuments("ActiveEffect", toggleUpdates);
  }

  if (managedEffects.length > 0) {
    await actor.createEmbeddedDocuments("ActiveEffect", [
      {
        name: stageLabel || `Stage ${stageIndex}`,
        img: stageImg || actor.img || "icons/svg/aura.svg",
        disabled: false,
        transfer: false,
        origin: actor.uuid ?? "",
        system: {
          changes: managedEffects.map((rule) => ({
            key: rule.key,
            type: normalizeEffectChangeType(rule.type, rule.mode),
            value: String(rule.value ?? "0"),
            priority: rule.priority ?? null
          }))
        },
        flags: {
          [MODULE_ID]: {
            [FLAG_KEYS.MANAGED_EFFECT]: true,
            profileId,
            stageIndex
          }
        }
      }
    ]);
  }

  return updatedCaptured;
}

/**
 * Execute optional one-shot Resource/HP transition adjustment on Stage entry.
 * @param {object} actor
 * @param {object} resourceAction
 */
export async function applyResourceTransitionAction(actor, resourceAction) {
  if (!actor || !resourceAction?.enabled || !resourceAction.valuePath) return;

  const getProperty = globalThis.foundry?.utils?.getProperty;
  if (typeof getProperty !== "function") return;

  const currentVal = Number(getProperty(actor, resourceAction.valuePath));
  if (!Number.isFinite(currentVal)) return;

  let nextVal = currentVal;
  if (resourceAction.mode === RESOURCE_MODES.REFILL_MAX) {
    const maxVal = resourceAction.maxPath ? Number(getProperty(actor, resourceAction.maxPath)) : NaN;
    if (!Number.isFinite(maxVal)) return;
    nextVal = maxVal;
  } else {
    nextVal = currentVal + (Number(resourceAction.delta) || 0);
  }

  await actor.update({ [resourceAction.valuePath]: nextVal });
}
