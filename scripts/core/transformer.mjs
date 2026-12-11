import { LINKED_SYNC_SCOPES, NAME_MODES, SETTINGS } from "../constants.mjs";
import { localize, format } from "../localization.mjs";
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
      width: tokenDoc.width,
      height: tokenDoc.height,
      textureSrc: tokenDoc.texture?.src ?? null,
      scaleX: tokenDoc.texture?.scaleX ?? 1,
      scaleY: tokenDoc.texture?.scaleY ?? 1,
      ring: {
        enabled: Boolean(tokenDoc.ring?.enabled),
        ringColor: tokenDoc.ring?.colors?.ring ?? null,
        backgroundColor: tokenDoc.ring?.colors?.background ?? null,
        effects: tokenDoc.ring?.effects ?? 0,
        subjectTexture: tokenDoc.ring?.subject?.texture ?? null,
        subjectScale: tokenDoc.ring?.subject?.scale ?? 1
      }
    },
    actor: {
      name: actor?.name ?? tokenDoc.name,
      img: actor?.img ?? null,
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
  return {
    name: baseToken.name,
    width: baseToken.width,
    height: baseToken.height,
    "texture.src": baseToken.textureSrc,
    "texture.scaleX": baseToken.scaleX,
    "texture.scaleY": baseToken.scaleY,
    "ring.enabled": baseToken.ring.enabled,
    "ring.colors.ring": baseToken.ring.ringColor,
    "ring.colors.background": baseToken.ring.backgroundColor,
    "ring.effects": baseToken.ring.effects,
    "ring.subject.texture": baseToken.ring.subjectTexture,
    "ring.subject.scale": baseToken.ring.subjectScale
  };
}

async function updateTargetTokens(tokenDoc, updatePayload) {
  const activeScene = globalThis.canvas?.scene;
  if (tokenDoc.actorLink) {
    const syncScope = getSetting(SETTINGS.LINKED_TOKEN_SYNC_SCOPE, LINKED_SYNC_SCOPES.CURRENT_SCENE);
    const targetScenes = syncScope === LINKED_SYNC_SCOPES.ALL_SCENES && globalThis.game?.scenes?.contents
      ? globalThis.game.scenes.contents
      : (activeScene ? [activeScene] : []);

    let updatedAny = false;
    for (const scene of targetScenes) {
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
  cancelPendingTransition(tokenDoc.id);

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
    if (choreographyAdapter?.endPersistent) {
      await choreographyAdapter.endPersistent({ tokenDoc });
    }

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
 * Revert a transformed Token (or linked Actor) cleanly back to its captured Base State.
 * @param {object} params
 * @param {object} params.tokenDoc
 * @param {object} [params.choreographyAdapter]
 */
export async function revertToBase({ tokenDoc, choreographyAdapter = null }) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.GmOnly"));
    return false;
  }
  if (!tokenDoc) return false;

  cancelPendingTransition(tokenDoc.id);
  const runtimeState = getRuntimeState(tokenDoc);
  if (!runtimeState?.baseState) return false;

  const targetActor = tokenDoc.actor;
  const { baseState } = runtimeState;

  if (choreographyAdapter?.endPersistent) {
    await choreographyAdapter.endPersistent({ tokenDoc });
  }

  await clearManagedEffects(targetActor);
  await restoreLinkedEffectStates(targetActor, baseState.actor.linkedEffectDisabledStates);
  await updateTargetTokens(tokenDoc, buildTokenRevertUpdate(baseState.token));

  if (targetActor) {
    await targetActor.update({ img: baseState.actor.img, name: baseState.actor.name });
  }

  await clearRuntimeState(tokenDoc);
  if (getSetting(SETTINGS.SHOW_TRANSFORM_NOTIFICATIONS, true)) {
    globalThis.ui?.notifications?.info?.(
      format("SUPA_TRANSFORM.Notifications.RevertedToBase", { token: baseState.token.name })
    );
  }
  return true;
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
