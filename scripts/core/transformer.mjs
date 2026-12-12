import { LINKED_SYNC_SCOPES, NAME_MODES, SETTINGS } from "../constants.mjs";
import { localize, format, log } from "../localization.mjs";
import { getSetting } from "../settings.mjs";
import {
  clearManagedEffects,
  restoreLinkedEffectStates,
  applyStageEffects,
  applyResourceTransitionAction
} from "./effects-engine.mjs";
import {
  getActorProfiles,
  getRuntimeState,
  setRuntimeState,
  clearRuntimeState
} from "./state-store.mjs";

const pendingTimers = new Map();

function sleep(ms, tokenId) {
  if (!ms || ms <= 0) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingTimers.delete(tokenId);
      resolve(true);
    }, ms);
    pendingTimers.set(tokenId, { timer, resolve });
  });
}

/**
 * Cancel any pending swapDelayMs wait for a Token (e.g. rapid re-click or token deletion).
 * @param {string} tokenId
 */
export function cancelPendingTransition(tokenId) {
  const entry = pendingTimers.get(tokenId);
  if (!entry) return;
  clearTimeout(entry.timer);
  pendingTimers.delete(tokenId);
  entry.resolve(false);
}

/**
 * Resolve display name from Base State and Stage naming configuration.
 * @param {string} baseName
 * @param {object} naming
 * @returns {string}
 */
export function resolveStageName(baseName, naming = {}) {
  if (naming.mode === NAME_MODES.REPLACE && naming.fullName) {
    return naming.fullName;
  }
  if (naming.mode === NAME_MODES.PREFIX_SUFFIX) {
    return `${naming.prefix ?? ""}${baseName}${naming.suffix ?? ""}`;
  }
  return baseName;
}

function serializeColorValue(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "string") return val.trim() || null;
  if (typeof val?.css === "string") return val.css || null;
  if (typeof val?.toString === "function") {
    const str = String(val.toString());
    return str.startsWith("#") ? str : null;
  }
  return null;
}

function toOptionalMediaPath(val) {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

function captureBaseStateSnapshot(tokenDoc, actor, profiles) {
  const allLinkedIds = new Set();
  for (const prof of profiles) {
    for (const st of prof.stages ?? []) {
      for (const id of st.bonuses?.linkedEffectIds ?? []) allLinkedIds.add(id);
    }
  }
  const linkedEffectDisabledStates = {};
  for (const id of allLinkedIds) {
    const eff = actor?.effects?.find((e) => e.id === id);
    if (eff) linkedEffectDisabledStates[id] = Boolean(eff.disabled);
  }

  return {
    capturedAt: Date.now(),
    token: {
      name: tokenDoc.name,
      width: Math.max(0.5, Number(tokenDoc.width) || 1),
      height: Math.max(0.5, Number(tokenDoc.height) || 1),
      textureSrc: toOptionalMediaPath(tokenDoc.texture?.src),
      scaleX: Number(tokenDoc.texture?.scaleX) || 1,
      scaleY: Number(tokenDoc.texture?.scaleY) || 1,
      ring: {
        enabled: Boolean(tokenDoc.ring?.enabled),
        ringColor: serializeColorValue(tokenDoc.ring?.colors?.ring),
        backgroundColor: serializeColorValue(tokenDoc.ring?.colors?.background),
        effects: Math.max(0, Math.round(Number(tokenDoc.ring?.effects) || 0)),
        subjectTexture: toOptionalMediaPath(tokenDoc.ring?.subject?.texture),
        subjectScale: Math.max(0.5, Number(tokenDoc.ring?.subject?.scale) || 1)
      }
    },
    actor: {
      name: actor?.name ?? tokenDoc.name,
      img: toOptionalMediaPath(actor?.img),
      linkedEffectDisabledStates
    }
  };
}

function buildTokenUpdateFromStage(baseToken, stage) {
  const visuals = stage.visuals ?? {};
  const update = {
    name: resolveStageName(baseToken.name, stage.naming),
    width: visuals.width ?? baseToken.width,
    height: visuals.height ?? baseToken.height,
    "texture.src": visuals.tokenImg ?? baseToken.textureSrc,
    "texture.scaleX": visuals.scaleX ?? baseToken.scaleX,
    "texture.scaleY": visuals.scaleY ?? baseToken.scaleY
  };

  if (visuals.ring?.override) {
    update["ring.enabled"] = Boolean(visuals.ring.enabled);
    update["ring.colors.ring"] = visuals.ring.ringColor ?? baseToken.ring.ringColor;
    update["ring.colors.background"] = visuals.ring.backgroundColor ?? baseToken.ring.backgroundColor;
    update["ring.effects"] = visuals.ring.effects ?? baseToken.ring.effects;
    update["ring.subject.texture"] = visuals.ring.subjectTexture ?? visuals.tokenImg ?? baseToken.ring.subjectTexture;
    update["ring.subject.scale"] = visuals.ring.subjectScale ?? baseToken.ring.subjectScale;
  } else {
    update["ring.enabled"] = baseToken.ring.enabled;
    update["ring.colors.ring"] = baseToken.ring.ringColor;
    update["ring.colors.background"] = baseToken.ring.backgroundColor;
    update["ring.effects"] = baseToken.ring.effects;
    update["ring.subject.texture"] = baseToken.ring.subjectTexture;
    update["ring.subject.scale"] = baseToken.ring.subjectScale;
  }

  return update;
}

function buildTokenRevertUpdate(baseToken) {
  const ring = baseToken.ring ?? {};
  const update = {
    name: baseToken.name,
    width: Math.max(0.5, Number(baseToken.width) || 1),
    height: Math.max(0.5, Number(baseToken.height) || 1),
    "texture.scaleX": Number(baseToken.scaleX) || 1,
    "texture.scaleY": Number(baseToken.scaleY) || 1,
    "ring.enabled": Boolean(ring.enabled),
    "ring.colors.ring": serializeColorValue(ring.ringColor),
    "ring.colors.background": serializeColorValue(ring.backgroundColor),
    "ring.effects": Math.max(0, Math.round(Number(ring.effects) || 0)),
    "ring.subject.texture": toOptionalMediaPath(ring.subjectTexture),
    "ring.subject.scale": Math.max(0.5, Number(ring.subjectScale) || 1)
  };
  const textureSrc = toOptionalMediaPath(baseToken.textureSrc);
  if (textureSrc) {
    update["texture.src"] = textureSrc;
  }
  return update;
}

function getLinkedTargetScenes(extraScene = null) {
  const activeScene = globalThis.canvas?.scene;
  const syncScope = getSetting(SETTINGS.LINKED_TOKEN_SYNC_SCOPE, LINKED_SYNC_SCOPES.CURRENT_SCENE);
  if (syncScope === LINKED_SYNC_SCOPES.ALL_SCENES && globalThis.game?.scenes?.contents) {
    return [...globalThis.game.scenes.contents];
  }
  return [...new Set([activeScene, extraScene].filter(Boolean))];
}

function collectLinkedTokens(actorId, extraScene = null) {
  if (!actorId) return [];
  const tokens = [];
  for (const scene of getLinkedTargetScenes(extraScene)) {
    for (const tok of scene?.tokens ?? []) {
      if (tok.actorId === actorId && tok.actorLink) tokens.push(tok);
    }
  }
  return tokens;
}

async function interruptTokenChoreography(tokenDoc, targetActor, choreographyAdapter) {
  if (!tokenDoc) return;
  cancelPendingTransition(tokenDoc.id);
  await choreographyAdapter?.endPersistent?.({ tokenDoc });

  if (tokenDoc.actorLink) {
    const actorId = tokenDoc.actorId ?? targetActor?.id;
    for (const tok of collectLinkedTokens(actorId, tokenDoc.parent)) {
      if (tok.id === tokenDoc.id) continue;
      cancelPendingTransition(tok.id);
      await choreographyAdapter?.endPersistent?.({ tokenDoc: tok });
    }
  }
}

async function updateTargetTokens(tokenDoc, updatePayload) {
  if (tokenDoc.actorLink) {
    let updatedAny = false;
    for (const scene of getLinkedTargetScenes(tokenDoc.parent)) {
      const linked = (scene?.tokens ?? []).filter((t) => t.actorId === tokenDoc.actorId && t.actorLink);
      if (linked.length > 0 && typeof scene.updateEmbeddedDocuments === "function") {
        await scene.updateEmbeddedDocuments(
          "Token",
          linked.map((t) => ({ _id: t.id, ...updatePayload })),
          { panCamera: false }
        );
        updatedAny = true;
      }
    }
    if (updatedAny) return;
  }
  await tokenDoc.update(updatePayload, { panCamera: false });
}

async function updateLinkedTokensForActor(actor, updatePayload, choreographyAdapter = null) {
  if (!actor) return;
  for (const scene of getLinkedTargetScenes()) {
    const linked = (scene?.tokens ?? []).filter((t) => t.actorId === actor.id && t.actorLink);
    for (const tok of linked) {
      cancelPendingTransition(tok.id);
      if (choreographyAdapter?.endPersistent) {
        await choreographyAdapter.endPersistent({ tokenDoc: tok });
      }
    }
    if (linked.length > 0 && typeof scene.updateEmbeddedDocuments === "function") {
      await scene.updateEmbeddedDocuments(
        "Token",
        linked.map((t) => ({ _id: t.id, ...updatePayload })),
        { panCamera: false }
      );
    }
  }
}

/**
 * Activate a specific Transformation Stage on a TokenDocument.
 * @param {object} params
 * @param {object} params.tokenDoc
 * @param {string} params.profileId
 * @param {number} params.stageIndex
 * @param {object} [params.choreographyAdapter] Optional injected choreography callbacks
 */
export async function activateStage({ tokenDoc, profileId, stageIndex, choreographyAdapter = null }) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.GmOnly"));
    return false;
  }
  if (!tokenDoc) return false;

  const profiles = getActorProfiles(tokenDoc);
  const profile = profiles.find((p) => p.id === profileId) ?? profiles[0];
  const stage = profile?.stages?.find((s) => s.index === Number(stageIndex));
  if (!profile || !stage) {
    globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.MissingProfileOrStage"));
    return false;
  }

  const targetActor = tokenDoc.actor;
  await interruptTokenChoreography(tokenDoc, targetActor, choreographyAdapter);

  let runtimeState = getRuntimeState(tokenDoc);
  const baseState = runtimeState?.baseState ?? captureBaseStateSnapshot(tokenDoc, targetActor, profiles);

  // Pre-swap burst & SFX choreography
  if (choreographyAdapter?.playPreSwap) {
    await choreographyAdapter.playPreSwap({ tokenDoc, stage });
  }
  const delayMs = stage.choreography?.burst?.enabled ? stage.choreography?.burst?.swapDelayMs : 0;
  if (delayMs > 0) {
    const proceeded = await sleep(delayMs, tokenDoc.id);
    if (!proceeded) return false;
  }

  try {
    await clearManagedEffects(targetActor);
    await restoreLinkedEffectStates(targetActor, baseState.actor.linkedEffectDisabledStates);

    const tokenUpdate = buildTokenUpdateFromStage(baseState.token, stage);
    await updateTargetTokens(tokenDoc, tokenUpdate);

    if (targetActor) {
      const actorUpdate = {
        img: stage.visuals?.actorImg ?? baseState.actor.img,
        name: stage.naming?.renameActor
          ? resolveStageName(baseState.actor.name, stage.naming)
          : baseState.actor.name
      };
      await targetActor.update(actorUpdate);

      const updatedLinkedStates = await applyStageEffects({
        actor: targetActor,
        profileId: profile.id,
        stageIndex: stage.index,
        stageLabel: stage.label,
        stageImg: stage.visuals?.tokenImg ?? stage.visuals?.actorImg,
        managedEffects: stage.bonuses?.managedEffects ?? [],
        linkedEffectIds: stage.bonuses?.linkedEffectIds ?? [],
        capturedLinkedStates: baseState.actor.linkedEffectDisabledStates
      });
      baseState.actor.linkedEffectDisabledStates = updatedLinkedStates;

      await applyResourceTransitionAction(targetActor, stage.bonuses?.resourceAction);
    }

    await setRuntimeState(tokenDoc, {
      activeStage: { profileId: profile.id, stageIndex: stage.index },
      baseState
    });

    if (choreographyAdapter?.playPostSwap) {
      await choreographyAdapter.playPostSwap({ tokenDoc, stage });
    }

    if (stage.bonuses?.onEnterMacroUuid && globalThis.fromUuid) {
      try {
        const macro = await globalThis.fromUuid(stage.bonuses.onEnterMacroUuid);
        await macro?.execute?.({ token: tokenDoc.object, actor: targetActor, stage });
      } catch (err) {
        globalThis.ui?.notifications?.warn?.(format("SUPA_TRANSFORM.Notifications.MediaWarning", { detail: err.message }));
      }
    }

    if (getSetting(SETTINGS.SHOW_TRANSFORM_NOTIFICATIONS, true)) {
      globalThis.ui?.notifications?.info?.(
        format("SUPA_TRANSFORM.Notifications.StageActivated", {
          token: tokenUpdate.name,
          index: stage.index,
          label: stage.label
        })
      );
    }
    return true;
  } catch (err) {
    // Best-effort rollback to Base State on partial mutation error
    try {
      await clearManagedEffects(targetActor);
      await restoreLinkedEffectStates(targetActor, baseState.actor.linkedEffectDisabledStates);
      await updateTargetTokens(tokenDoc, buildTokenRevertUpdate(baseState.token));
      if (targetActor) {
        await targetActor.update({ img: baseState.actor.img, name: baseState.actor.name });
      }
      await clearRuntimeState(tokenDoc);
    } catch {
      // Ignore secondary rollback failures
    }
    globalThis.ui?.notifications?.error?.(
      format("SUPA_TRANSFORM.Notifications.TransformRollback", { detail: err.message })
    );
    return false;
  }
}

/**
 * Revert a transformed Token (or linked World Actor) cleanly back to its captured Base State.
 * @param {object} params
 * @param {object|null} [params.tokenDoc]
 * @param {object|null} [params.actor]
 * @param {object} [params.choreographyAdapter]
 */
export async function revertToBase({ tokenDoc = null, actor = null, choreographyAdapter = null } = {}) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.GmOnly"));
    return false;
  }
  if (!tokenDoc && !actor) return false;

  if (tokenDoc) cancelPendingTransition(tokenDoc.id);

  const runtimeState = (tokenDoc ? getRuntimeState(tokenDoc) : null)
    ?? (actor ? getRuntimeState(actor) : null);
  if (!runtimeState?.baseState) return false;

  const targetActor = tokenDoc?.actor
    ?? (tokenDoc?.actorLink ? (tokenDoc.baseActor ?? globalThis.game?.actors?.get?.(tokenDoc.actorId)) : null)
    ?? actor;
  const { baseState } = runtimeState;

  try {
    if (tokenDoc) {
      await interruptTokenChoreography(tokenDoc, targetActor, choreographyAdapter);
    }

    await clearManagedEffects(targetActor);
    await restoreLinkedEffectStates(targetActor, baseState.actor?.linkedEffectDisabledStates);

    const revertTokenPayload = buildTokenRevertUpdate(baseState.token ?? {});
    if (tokenDoc) {
      await updateTargetTokens(tokenDoc, revertTokenPayload);
    } else if (actor) {
      await updateLinkedTokensForActor(actor, revertTokenPayload, choreographyAdapter);
    }

    if (targetActor) {
      const actorUpdate = {};
      if (typeof baseState.actor?.name === "string" && baseState.actor.name.trim()) {
        actorUpdate.name = baseState.actor.name;
      }
      if (baseState.actor && "img" in baseState.actor) {
        actorUpdate.img = toOptionalMediaPath(baseState.actor.img);
      }
      if (Object.keys(actorUpdate).length > 0) {
        await targetActor.update(actorUpdate);
      }
    }

    if (tokenDoc) await clearRuntimeState(tokenDoc);
    if (actor && (!tokenDoc || tokenDoc.actorLink)) await clearRuntimeState(actor);

    if (getSetting(SETTINGS.SHOW_TRANSFORM_NOTIFICATIONS, true)) {
      globalThis.ui?.notifications?.info?.(
        format("SUPA_TRANSFORM.Notifications.RevertedToBase", {
          token: baseState.token?.name ?? targetActor?.name ?? ""
        })
      );
    }
    return true;
  } catch (err) {
    log(`Revert to Base failed: ${err.message}`, "error");
    globalThis.ui?.notifications?.error?.(
      format("SUPA_TRANSFORM.Notifications.TransformRollback", { detail: err.message })
    );
    return false;
  }
}

/**
 * Advance to the next Stage in the active (or specified) Profile, wrapping to Base State after the last Stage.
 */
export async function nextStage({ tokenDoc, profileId, choreographyAdapter = null }) {
  const profiles = getActorProfiles(tokenDoc);
  const runtime = getRuntimeState(tokenDoc);
  const targetProfileId = profileId ?? runtime?.activeStage?.profileId ?? profiles[0]?.id;
  const profile = profiles.find((p) => p.id === targetProfileId);
  if (!profile) return false;

  const currentIndex = runtime?.activeStage?.profileId === profile.id ? runtime.activeStage.stageIndex : 0;
  const nextIndex = currentIndex + 1;
  if (nextIndex > profile.stages.length) {
    return revertToBase({ tokenDoc, choreographyAdapter });
  }
  return activateStage({ tokenDoc, profileId: profile.id, stageIndex: nextIndex, choreographyAdapter });
}

/**
 * Step backward to the previous Stage, or revert to Base State from Stage 1.
 */
export async function previousStage({ tokenDoc, profileId, choreographyAdapter = null }) {
  const runtime = getRuntimeState(tokenDoc);
  if (!runtime?.activeStage) return false;
  const targetProfileId = profileId ?? runtime.activeStage.profileId;
  const prevIndex = runtime.activeStage.stageIndex - 1;
  if (prevIndex <= 0) {
    return revertToBase({ tokenDoc, choreographyAdapter });
  }
  return activateStage({ tokenDoc, profileId: targetProfileId, stageIndex: prevIndex, choreographyAdapter });
}
