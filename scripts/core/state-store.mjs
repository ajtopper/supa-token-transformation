import { FLAG_KEYS, MODULE_ID, SCHEMA_VERSION } from "../constants.mjs";
import { validateAndNormalizeProfile } from "./schema.mjs";

function clone(value) {
  return globalThis.foundry?.utils?.deepClone?.(value) ?? structuredClone(value);
}

/**
 * Persist a flag map/object safely using Foundry V14 ForcedDeletion for removed keys.
 * @param {object} doc
 * @param {string} flagKey
 * @param {object} nextValue
 */
async function writeReplacedFlagObject(doc, flagKey, nextValue) {
  const current = doc.getFlag(MODULE_ID, flagKey);
  if (nextValue === null || nextValue === undefined) {
    const ForcedDeletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
    if (typeof ForcedDeletion === "function") {
      await doc.update({ [`flags.${MODULE_ID}.${flagKey}`]: new ForcedDeletion() });
    } else if (typeof doc.unsetFlag === "function") {
      await doc.unsetFlag(MODULE_ID, flagKey);
    }
    return;
  }

  const payload = clone(nextValue);
  if (current && typeof current === "object" && !Array.isArray(current)) {
    const ForcedDeletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
    for (const existingKey of Object.keys(current)) {
      if (!Object.hasOwn(payload, existingKey)) {
        payload[existingKey] = typeof ForcedDeletion === "function" ? new ForcedDeletion() : null;
        if (typeof ForcedDeletion !== "function") {
          delete payload[existingKey];
          payload[`-=${existingKey}`] = null;
        }
      }
    }
  }

  await doc.update({ [`flags.${MODULE_ID}.${flagKey}`]: payload });
}

/**
 * Resolve the canonical World Actor holding Transformation Profiles for a TokenDocument or Actor.
 * @param {object} docOrToken
 * @returns {object|null}
 */
export function resolveProfileOwnerActor(docOrToken) {
  if (!docOrToken) return null;
  if (typeof docOrToken.actorLink === "boolean") {
    if (docOrToken.actorLink) return docOrToken.actor ?? docOrToken.baseActor ?? null;
    return globalThis.game?.actors?.get?.(docOrToken.actorId) ?? docOrToken.baseActor ?? docOrToken.actor ?? null;
  }
  return docOrToken;
}

/**
 * Read normalized Transformation Profiles stored on an Actor.
 * @param {object} actorOrToken
 * @returns {object[]}
 */
export function getActorProfiles(actorOrToken) {
  const owner = resolveProfileOwnerActor(actorOrToken);
  if (!owner?.getFlag) return [];
  const data = owner.getFlag(MODULE_ID, FLAG_KEYS.PROFILES);
  if (!data || !Array.isArray(data.profiles)) return [];
  return clone(data.profiles);
}

/**
 * Persist Transformation Profiles on an Actor with schemaVersion 1.
 * @param {object} actorOrToken
 * @param {object[]} profiles
 * @returns {Promise<object[]>}
 */
export async function saveActorProfiles(actorOrToken, profiles) {
  const owner = resolveProfileOwnerActor(actorOrToken);
  if (!owner) throw new Error("No Actor found to save Transformation Profiles.");
  const normalized = (profiles ?? []).map((p) => validateAndNormalizeProfile(p));
  await writeReplacedFlagObject(owner, FLAG_KEYS.PROFILES, {
    schemaVersion: SCHEMA_VERSION,
    profiles: normalized
  });
  return normalized;
}

/**
 * Resolve the Document where runtime transformation state (Base State + Active Stage) lives.
 * - Unlinked tokens (`actorLink: false`) store state on the TokenDocument.
 * - Linked tokens (`actorLink: true`) store state on the World Actor.
 * @param {object} tokenDoc
 * @returns {object|null}
 */
export function resolveRuntimeStateHost(tokenDoc) {
  if (!tokenDoc) return null;
  if (tokenDoc.actorLink) {
    return tokenDoc.actor ?? tokenDoc.baseActor ?? globalThis.game?.actors?.get?.(tokenDoc.actorId) ?? null;
  }
  return tokenDoc;
}

/**
 * Read active runtime transformation state for a TokenDocument (or Linked Actor).
 * @param {object} docOrToken
 * @returns {object|null}
 */
export function getRuntimeState(docOrToken) {
  const host = typeof docOrToken?.actorLink === "boolean" ? resolveRuntimeStateHost(docOrToken) : docOrToken;
  if (!host?.getFlag) return null;
  const state = host.getFlag(MODULE_ID, FLAG_KEYS.STATE);
  if (!state || (!state.activeStage && !state.baseState)) return null;
  return clone(state);
}

/**
 * Persist runtime transformation state on TokenDocument (unlinked) or World Actor (linked).
 * @param {object} docOrToken
 * @param {object} nextState
 */
export async function setRuntimeState(docOrToken, nextState) {
  const host = typeof docOrToken?.actorLink === "boolean" ? resolveRuntimeStateHost(docOrToken) : docOrToken;
  if (!host) throw new Error("No target document found for runtime transformation state.");
  await writeReplacedFlagObject(host, FLAG_KEYS.STATE, {
    schemaVersion: SCHEMA_VERSION,
    activeStage: nextState.activeStage ?? null,
    baseState: nextState.baseState ?? null
  });
}

/**
 * Remove runtime transformation state cleanly using ForcedDeletion.
 * @param {object} docOrToken
 */
export async function clearRuntimeState(docOrToken) {
  const host = typeof docOrToken?.actorLink === "boolean" ? resolveRuntimeStateHost(docOrToken) : docOrToken;
  if (!host) return;
  await writeReplacedFlagObject(host, FLAG_KEYS.STATE, null);
}
