import { FLAG_KEYS, MODULE_ID, SETTINGS } from "../constants.mjs";
import { localize, format } from "../localization.mjs";
import { getSetting } from "../settings.mjs";
import { createChoreographyAdapter } from "./choreography.mjs";
import { getActorProfiles, getRuntimeState } from "./state-store.mjs";
import { activateStage, nextStage, previousStage, revertToBase } from "./transformer.mjs";

function getDialogV2() {
  return globalThis.foundry?.applications?.api?.DialogV2 ?? null;
}

/**
 * Resolve target TokenDocument(s) from explicit UUID, controlled canvas tokens, or sole/linked fallback.
 * @param {{ tokenUuid?: string, actorUuid?: string }} [options]
 * @returns {Promise<object[]>}
 */
export async function resolveTargetTokens({ tokenUuid, actorUuid, silent = false } = {}) {
  if (tokenUuid && globalThis.fromUuid) {
    const doc = await globalThis.fromUuid(tokenUuid);
    const resolved = doc?.document ?? doc;
    return resolved ? [resolved] : [];
  }

  const actorDoc = actorUuid && globalThis.fromUuid
    ? await globalThis.fromUuid(actorUuid)
    : (actorUuid ? globalThis.game?.actors?.contents?.find((a) => a.uuid === actorUuid) : null);
  const targetActorId = actorDoc?.id ?? null;

  const controlled = (globalThis.canvas?.tokens?.controlled ?? [])
    .map((t) => t.document ?? t)
    .filter((doc) => !targetActorId || doc.actorId === targetActorId);

  if (controlled.length > 0) return controlled;

  const sceneTokens = (globalThis.canvas?.scene?.tokens ?? [])
    .filter((doc) => !targetActorId || doc.actorId === targetActorId);

  if (sceneTokens.length === 1) return sceneTokens;

  if (targetActorId) {
    const linked = sceneTokens.filter((t) => t.actorLink);
    if (linked.length > 0) return [linked[0]];
    if (sceneTokens.length > 1) {
      if (!silent) {
        globalThis.ui?.notifications?.warn?.(
          format("SUPA_TRANSFORM.Notifications.AmbiguousTokens", { actor: actorDoc?.name ?? actorUuid })
        );
      }
      return [];
    }
  }

  if (!silent) {
    globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.NoTargetToken"));
  }
  return [];
}

/**
 * Open a quick DialogV2 stage picker for a TokenDocument.
 * @param {object} tokenDoc
 */
export async function openStagePickerDialog(tokenDoc) {
  const profiles = getActorProfiles(tokenDoc);
  if (profiles.length === 0) {
    globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.HUD.NoProfiles"));
    return false;
  }

  const DialogV2 = getDialogV2();
  const choreographyAdapter = createChoreographyAdapter();
  if (!DialogV2?.wait) {
    return nextStage({ tokenDoc, choreographyAdapter });
  }

  const runtime = getRuntimeState(tokenDoc);
  const buttons = [
    {
      action: "base",
      label: localize("SUPA_TRANSFORM.HUD.BaseState"),
      icon: "fa-solid fa-rotate-left",
      callback: () => revertToBase({ tokenDoc, choreographyAdapter })
    }
  ];

  for (const prof of profiles) {
    for (const st of prof.stages ?? []) {
      const isCurrent = runtime?.activeStage?.profileId === prof.id && runtime?.activeStage?.stageIndex === st.index;
      buttons.push({
        action: `${prof.id}:${st.index}`,
        label: profiles.length > 1 ? `${prof.name} — ${st.index}. ${st.label}` : `${st.index}. ${st.label}`,
        default: isCurrent,
        callback: () => activateStage({ tokenDoc, profileId: prof.id, stageIndex: st.index, choreographyAdapter })
      });
    }
  }

  await DialogV2.wait({
    window: { title: format("SUPA_TRANSFORM.Macros.StagePickerTitle", { name: tokenDoc.name }) },
    classes: [MODULE_ID],
    content: `<p class="text-sm opacity-80">${localize("SUPA_TRANSFORM.Manager.SelectActorPrompt")}</p>`,
    buttons,
    rejectClose: false
  });
  return true;
}

/**
 * Build the public API exposed on game.modules.get("supa-token-transformation").api.
 */
export function buildPublicApi({ openManager } = {}) {
  const choreographyAdapter = createChoreographyAdapter();

  return {
    async activateStage({ actorUuid, tokenUuid, profileId, stageIndex } = {}) {
      const targets = await resolveTargetTokens({ actorUuid, tokenUuid });
      if (targets.length === 0) return false;
      let anySuccess = false;
      for (const tokenDoc of targets) {
        const ok = await activateStage({ tokenDoc, profileId, stageIndex, choreographyAdapter });
        if (ok) anySuccess = true;
      }
      return anySuccess;
    },

    async nextStage({ actorUuid, tokenUuid, profileId } = {}) {
      const targets = await resolveTargetTokens({ actorUuid, tokenUuid });
      if (targets.length === 0) return false;
      let anySuccess = false;
      for (const tokenDoc of targets) {
        const ok = await nextStage({ tokenDoc, profileId, choreographyAdapter });
        if (ok) anySuccess = true;
      }
      return anySuccess;
    },

    async previousStage({ actorUuid, tokenUuid, profileId } = {}) {
      const targets = await resolveTargetTokens({ actorUuid, tokenUuid });
      if (targets.length === 0) return false;
      let anySuccess = false;
      for (const tokenDoc of targets) {
        const ok = await previousStage({ tokenDoc, profileId, choreographyAdapter });
        if (ok) anySuccess = true;
      }
      return anySuccess;
    },

    async revertToBase({ actorUuid, tokenUuid } = {}) {
      const actorDoc = actorUuid && globalThis.fromUuid
        ? await globalThis.fromUuid(actorUuid)
        : (actorUuid ? globalThis.game?.actors?.contents?.find((a) => a.uuid === actorUuid) : null);
      const hasActorState = Boolean(actorDoc && getRuntimeState(actorDoc)?.baseState);
      const targets = await resolveTargetTokens({ tokenUuid, actorUuid, silent: hasActorState });
      if (targets.length === 0) {
        if (hasActorState) {
          return revertToBase({ actor: actorDoc, choreographyAdapter });
        }
        return false;
      }
      let anySuccess = false;
      for (const tokenDoc of targets) {
        const ok = await revertToBase({ tokenDoc, actor: actorDoc, choreographyAdapter });
        if (ok) anySuccess = true;
      }
      return anySuccess;
    },

    async openStagePicker({ actorUuid, tokenUuid } = {}) {
      const targets = await resolveTargetTokens({ actorUuid, tokenUuid });
      if (targets.length === 0) return false;
      return openStagePickerDialog(targets[0]);
    },

    openManager(actor = null) {
      openManager?.(actor);
    }
  };
}

async function ensureMacroFolder(actorName) {
  const folders = globalThis.game?.folders;
  const configuredName = getSetting(SETTINGS.MACRO_ROOT_FOLDER_NAME, "");
  const rootName = (typeof configuredName === "string" && configuredName.trim())
    ? configuredName.trim()
    : localize("SUPA_TRANSFORM.Macros.FolderName");
  let rootFolder = folders?.find?.((f) => f.type === "Macro" && !f.folder && f.name === rootName);
  if (!rootFolder) {
    rootFolder = await globalThis.Folder.create({
      name: rootName,
      type: "Macro",
      folder: null,
      sorting: "a"
    });
  }

  let actorFolder = folders?.find?.((f) => f.type === "Macro" && f.folder === rootFolder.id && f.name === actorName);
  if (!actorFolder) {
    actorFolder = await globalThis.Folder.create({
      name: actorName,
      type: "Macro",
      folder: rootFolder.id,
      sorting: "a"
    });
  }
  return { rootFolder, actorFolder };
}

/**
 * Find World Macros tagged by Supa Token Transformation matching an Actor / Profile / Stage.
 * @param {{ actorUuid?: string, profileId?: string, stageIndex?: number }} filter
 * @returns {object[]}
 */
export function findLinkedMacros({ actorUuid, profileId, stageIndex } = {}) {
  const all = globalThis.game?.macros?.contents ?? [];
  return all.filter((m) => {
    const meta = m.getFlag?.(MODULE_ID, FLAG_KEYS.MACRO_META);
    if (!meta) return false;
    if (actorUuid && meta.actorUuid !== actorUuid) return false;
    if (profileId && meta.profileId !== profileId) return false;
    if (stageIndex !== undefined && meta.stageIndex !== stageIndex) return false;
    return true;
  });
}

/**
 * Generate World Macros for a Transformation Profile (either "single" or "per_stage").
 * @param {{ actor: object, profile: object, mode?: "single"|"per_stage" }} params
 * @returns {Promise<object[]>}
 */
export async function generateMacrosForProfile({ actor, profile, mode = "per_stage" }) {
  if (!actor || !profile) return [];
  const { actorFolder } = await ensureMacroFolder(actor.name);
  const created = [];

  if (mode === "single") {
    const macro = await globalThis.Macro.create({
      name: `${actor.name} — ${profile.name} (${localize("SUPA_TRANSFORM.Macros.SingleMacroSuffix")})`,
      type: "script",
      scope: "global",
      img: profile.stages?.[0]?.visuals?.tokenImg || actor.img || "icons/svg/aura.svg",
      folder: actorFolder.id,
      command: `await game.modules.get("${MODULE_ID}")?.api?.nextStage({ actorUuid: "${actor.uuid}", profileId: "${profile.id}" });`,
      flags: {
        [MODULE_ID]: {
          [FLAG_KEYS.MACRO_META]: {
            actorUuid: actor.uuid,
            profileId: profile.id,
            mode: "single"
          }
        }
      }
    });
    created.push(macro);
  } else {
    for (const stage of profile.stages ?? []) {
      const macro = await globalThis.Macro.create({
        name: `${actor.name} — ${profile.name}: ${stage.index}. ${stage.label}`,
        type: "script",
        scope: "global",
        img: stage.visuals?.tokenImg || actor.img || "icons/svg/aura.svg",
        folder: actorFolder.id,
        command: `await game.modules.get("${MODULE_ID}")?.api?.activateStage({ actorUuid: "${actor.uuid}", profileId: "${profile.id}", stageIndex: ${stage.index} });`,
        flags: {
          [MODULE_ID]: {
            [FLAG_KEYS.MACRO_META]: {
              actorUuid: actor.uuid,
              profileId: profile.id,
              stageIndex: stage.index,
              mode: "stage"
            }
          }
        }
      });
      created.push(macro);
    }

    const revertMacro = await globalThis.Macro.create({
      name: `${actor.name} — ${profile.name}: ${localize("SUPA_TRANSFORM.Macros.RevertSuffix")}`,
      type: "script",
      scope: "global",
      img: actor.img || "icons/svg/downgrade.svg",
      folder: actorFolder.id,
      command: `await game.modules.get("${MODULE_ID}")?.api?.revertToBase({ actorUuid: "${actor.uuid}" });`,
      flags: {
        [MODULE_ID]: {
          [FLAG_KEYS.MACRO_META]: {
            actorUuid: actor.uuid,
            profileId: profile.id,
            mode: "revert"
          }
        }
      }
    });
    created.push(revertMacro);
  }

  globalThis.ui?.notifications?.info?.(
    format("SUPA_TRANSFORM.Notifications.MacrosGenerated", {
      count: created.length,
      folder: actorFolder.name
    })
  );
  return created;
}

/**
 * Sync name & thumbnail image of existing World Macros when a Profile or Stage is edited.
 * @param {{ actor: object, profile: object }} params
 */
export async function syncMacrosForProfile({ actor, profile }) {
  const linked = findLinkedMacros({ actorUuid: actor.uuid, profileId: profile.id });
  for (const macro of linked) {
    const meta = macro.getFlag(MODULE_ID, FLAG_KEYS.MACRO_META);
    if (meta.mode === "single") {
      await macro.update({
        name: `${actor.name} — ${profile.name} (${localize("SUPA_TRANSFORM.Macros.SingleMacroSuffix")})`,
        img: profile.stages?.[0]?.visuals?.tokenImg || actor.img || macro.img
      });
    } else if (meta.mode === "stage") {
      const stage = profile.stages?.find((s) => s.index === meta.stageIndex);
      if (stage) {
        await macro.update({
          name: `${actor.name} — ${profile.name}: ${stage.index}. ${stage.label}`,
          img: stage.visuals?.tokenImg || actor.img || macro.img
        });
      }
    } else if (meta.mode === "revert") {
      await macro.update({
        name: `${actor.name} — ${profile.name}: ${localize("SUPA_TRANSFORM.Macros.RevertSuffix")}`,
        img: actor.img || macro.img
      });
    }
  }
}

/**
 * Delete World Macros linked to a deleted Profile or Stage.
 * @param {{ actorUuid?: string, profileId?: string, stageIndex?: number }} filter
 */
export async function deleteLinkedMacros(filter) {
  const linked = findLinkedMacros(filter);
  for (const macro of linked) {
    await macro.delete?.();
  }
  return linked.length;
}
