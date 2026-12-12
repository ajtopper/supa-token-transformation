import {
  CAMERA_AUDIENCE,
  CAMERA_POST_BEHAVIOR,
  CHOREOGRAPHY_LAYERS,
  DEFAULT_STAGE_COUNT,
  MAX_STAGES,
  MIN_STAGES,
  NAME_MODES,
  RESOURCE_MODES,
  SCHEMA_VERSION,
  SETTINGS
} from "../constants.mjs";
import { getSetting } from "../settings.mjs";

const LEGACY_MODE_TO_TYPE = {
  0: "custom",
  1: "multiply",
  2: "add",
  3: "downgrade",
  4: "upgrade",
  5: "override",
  6: "subtract"
};

/**
 * Normalize an ActiveEffect change type, converting legacy v13 numeric modes to v14 string types.
 * @param {string|undefined|null} rawType
 * @param {number|string|undefined|null} rawMode
 * @returns {string}
 */
export function normalizeEffectChangeType(rawType, rawMode) {
  if (typeof rawType === "string" && rawType.trim().length > 0) {
    return rawType.trim();
  }
  if (rawMode !== undefined && rawMode !== null && rawMode !== "") {
    if (typeof rawMode === "string" && Number.isNaN(Number(rawMode)) && rawMode.trim().length > 0) {
      return rawMode.trim();
    }
    const num = Number(rawMode);
    if (Number.isInteger(num) && Object.hasOwn(LEGACY_MODE_TO_TYPE, num)) {
      return LEGACY_MODE_TO_TYPE[num];
    }
  }
  return "add";
}

function generateId() {
  return globalThis.foundry?.utils?.randomID?.() ?? Math.random().toString(36).slice(2, 10);
}

function clone(value) {
  return globalThis.foundry?.utils?.deepClone?.(value) ?? structuredClone(value);
}

function toNullableNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toNullableString(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Create a default Stage configuration object.
 * @param {number} index
 * @param {Partial<object>} [overrides]
 * @returns {object}
 */
export function createDefaultStage(index = 1, overrides = {}) {
  const defaultDuration = getSetting(SETTINGS.DEFAULT_CAMERA_DURATION, 2500);
  const defaultScale = getSetting(SETTINGS.DEFAULT_CAMERA_SCALE, 1.5);
  const defaultBurstLayer = getSetting(SETTINGS.DEFAULT_BURST_LAYER, CHOREOGRAPHY_LAYERS.ABOVE);
  const defaultAuraLayer = getSetting(SETTINGS.DEFAULT_AURA_LAYER, CHOREOGRAPHY_LAYERS.BELOW);
  const defaultVfxScale = Number(getSetting(SETTINGS.DEFAULT_VFX_SCALE, 1.5)) || 1.5;
  const defaultSwapDelayMs = Math.max(0, Number(getSetting(SETTINGS.DEFAULT_SWAP_DELAY_MS, 0)) || 0);
  const defaultAudience = getSetting(SETTINGS.DEFAULT_CAMERA_AUDIENCE, CAMERA_AUDIENCE.ALL);
  const defaultPostBehavior = getSetting(SETTINGS.DEFAULT_CAMERA_POST_BEHAVIOR, CAMERA_POST_BEHAVIOR.STAY);

  const base = {
    id: generateId(),
    index,
    label: `Stage ${index}`,
    visuals: {
      tokenImg: null,
      actorImg: null,
      width: null,
      height: null,
      scaleX: null,
      scaleY: null,
      ring: {
        override: false,
        enabled: false,
        ringColor: null,
        backgroundColor: null,
        effects: null,
        subjectTexture: null,
        subjectScale: null
      }
    },
    naming: {
      mode: NAME_MODES.KEEP,
      fullName: null,
      prefix: null,
      suffix: null,
      renameActor: false
    },
    bonuses: {
      managedEffects: [],
      linkedEffectIds: [],
      resourceAction: {
        enabled: false,
        valuePath: "",
        maxPath: null,
        mode: RESOURCE_MODES.REFILL_MAX,
        delta: 0
      },
      onEnterMacroUuid: null
    },
    choreography: {
      burst: {
        enabled: false,
        file: null,
        layer: defaultBurstLayer,
        aboveLighting: true,
        scale: defaultVfxScale,
        swapDelayMs: defaultSwapDelayMs
      },
      aura: {
        enabled: false,
        file: null,
        layer: defaultAuraLayer,
        aboveLighting: true,
        scale: defaultVfxScale
      },
      audio: {
        sfxFile: null,
        sfxVolume: 0.8,
        sfxDelayMs: 0,
        sfxFadeOut: false,
        sfxFadeOutMs: 1000,
        sfxMaxDurationEnabled: false,
        sfxStartMs: 0,
        sfxEndMs: 2000,
        sfxMaxDurationMs: 2000,
        sfxSourceDurationMs: null,
        ambientFile: null,
        ambientVolume: 0.5
      },
      camera: {
        enabled: false,
        durationMs: defaultDuration,
        scale: defaultScale,
        audience: defaultAudience,
        postBehavior: defaultPostBehavior,
        returnDelayMs: 1200
      }
    }
  };

  return globalThis.foundry?.utils?.mergeObject?.(base, overrides, { inplace: false }) ?? { ...base, ...overrides };
}

/**
 * Create a new Transformation Profile seeded with default Stages (1..10).
 * @param {{ name?: string, stageCount?: number }} [options]
 * @returns {object}
 */
export function createDefaultProfile({ name = "Transformation", stageCount } = {}) {
  const configured = stageCount ?? getSetting(SETTINGS.DEFAULT_STAGE_COUNT, DEFAULT_STAGE_COUNT);
  const clampedCount = Math.min(MAX_STAGES, Math.max(MIN_STAGES, Number(configured) || DEFAULT_STAGE_COUNT));
  const now = Date.now();
  const stages = Array.from({ length: clampedCount }, (_, i) => createDefaultStage(i + 1));

  return {
    id: generateId(),
    name: String(name || "Transformation").trim() || "Transformation",
    stages,
    createdAt: now,
    updatedAt: now
  };
}

/**
 * Normalize and validate a StageConfig, clamping indexes and numeric fields.
 * @param {object} rawStage
 * @param {number} index
 * @returns {object}
 */
export function normalizeStage(rawStage, index) {
  const base = createDefaultStage(index);
  const s = rawStage && typeof rawStage === "object" ? rawStage : {};

  return {
    id: toNullableString(s.id) ?? base.id,
    index,
    label: toNullableString(s.label) ?? `Stage ${index}`,
    visuals: {
      tokenImg: toNullableString(s.visuals?.tokenImg),
      actorImg: toNullableString(s.visuals?.actorImg),
      width: toNullableNumber(s.visuals?.width),
      height: toNullableNumber(s.visuals?.height),
      scaleX: toNullableNumber(s.visuals?.scaleX),
      scaleY: toNullableNumber(s.visuals?.scaleY),
      ring: {
        override: Boolean(s.visuals?.ring?.override),
        enabled: Boolean(s.visuals?.ring?.enabled),
        ringColor: toNullableString(s.visuals?.ring?.ringColor),
        backgroundColor: toNullableString(s.visuals?.ring?.backgroundColor),
        effects: toNullableNumber(s.visuals?.ring?.effects),
        subjectTexture: toNullableString(s.visuals?.ring?.subjectTexture),
        subjectScale: toNullableNumber(s.visuals?.ring?.subjectScale)
      }
    },
    naming: {
      mode: Object.values(NAME_MODES).includes(s.naming?.mode) ? s.naming.mode : NAME_MODES.KEEP,
      fullName: toNullableString(s.naming?.fullName),
      prefix: typeof s.naming?.prefix === "string" && s.naming.prefix.length > 0 ? s.naming.prefix : null,
      suffix: typeof s.naming?.suffix === "string" && s.naming.suffix.length > 0 ? s.naming.suffix : null,
      renameActor: Boolean(s.naming?.renameActor)
    },
    bonuses: {
      managedEffects: (() => {
        const raw = s.bonuses?.managedEffects;
        const list = Array.isArray(raw)
          ? raw
          : (raw && typeof raw === "object" ? Object.values(raw) : []);
        return list
          .filter((e) => e && typeof e.key === "string" && e.key.trim().length > 0)
          .map((e) => ({
            key: e.key.trim(),
            type: normalizeEffectChangeType(e.type, e.mode),
            value: String(e.value ?? "0"),
            priority: toNullableNumber(e.priority)
          }));
      })(),
      linkedEffectIds: (() => {
        const raw = s.bonuses?.linkedEffectIds;
        const list = Array.isArray(raw) ? raw : (typeof raw === "string" ? [raw] : []);
        return [...new Set(list.filter((id) => typeof id === "string" && id.trim()))];
      })(),
      resourceAction: {
        enabled: Boolean(s.bonuses?.resourceAction?.enabled),
        valuePath: typeof s.bonuses?.resourceAction?.valuePath === "string" ? s.bonuses.resourceAction.valuePath.trim() : "",
        maxPath: toNullableString(s.bonuses?.resourceAction?.maxPath),
        mode: Object.values(RESOURCE_MODES).includes(s.bonuses?.resourceAction?.mode)
          ? s.bonuses.resourceAction.mode
          : RESOURCE_MODES.REFILL_MAX,
        delta: Number.isFinite(Number(s.bonuses?.resourceAction?.delta)) ? Number(s.bonuses.resourceAction.delta) : 0
      },
      onEnterMacroUuid: toNullableString(s.bonuses?.onEnterMacroUuid)
    },
    choreography: {
      burst: {
        enabled: Boolean(s.choreography?.burst?.enabled),
        file: toNullableString(s.choreography?.burst?.file),
        layer: s.choreography?.burst?.layer === CHOREOGRAPHY_LAYERS.BELOW ? CHOREOGRAPHY_LAYERS.BELOW : CHOREOGRAPHY_LAYERS.ABOVE,
        aboveLighting: s.choreography?.burst?.aboveLighting !== false,
        scale: toNullableNumber(s.choreography?.burst?.scale) ?? 1.5,
        swapDelayMs: Math.max(0, Number(s.choreography?.burst?.swapDelayMs) || 0)
      },
      aura: {
        enabled: Boolean(s.choreography?.aura?.enabled),
        file: toNullableString(s.choreography?.aura?.file),
        layer: s.choreography?.aura?.layer === CHOREOGRAPHY_LAYERS.ABOVE ? CHOREOGRAPHY_LAYERS.ABOVE : CHOREOGRAPHY_LAYERS.BELOW,
        aboveLighting: s.choreography?.aura?.aboveLighting !== false,
        scale: toNullableNumber(s.choreography?.aura?.scale) ?? 1.5
      },
      audio: (() => {
        const rawFadeOutMs = toNullableNumber(s.choreography?.audio?.sfxFadeOutMs);
        const rawStartMs = toNullableNumber(s.choreography?.audio?.sfxStartMs);
        const rawEndMs = toNullableNumber(s.choreography?.audio?.sfxEndMs);
        const rawMaxDurationMs = toNullableNumber(s.choreography?.audio?.sfxMaxDurationMs);
        const rawSourceDurationMs = toNullableNumber(s.choreography?.audio?.sfxSourceDurationMs);
        const sfxSourceDurationMs = rawSourceDurationMs !== null && rawSourceDurationMs > 0
          ? Math.round(rawSourceDurationMs)
          : null;
        const sfxStartMs = rawStartMs === null ? 0 : Math.max(0, Math.round(rawStartMs));
        let sfxEndMs;
        if (rawEndMs !== null) {
          sfxEndMs = Math.max(sfxStartMs + 1, Math.round(rawEndMs));
        } else if (rawMaxDurationMs !== null) {
          sfxEndMs = sfxStartMs + Math.max(1, Math.round(rawMaxDurationMs));
        } else {
          sfxEndMs = sfxSourceDurationMs ? Math.max(sfxStartMs + 1, sfxSourceDurationMs) : sfxStartMs + 2000;
        }
        return {
          sfxFile: toNullableString(s.choreography?.audio?.sfxFile),
          sfxVolume: Math.min(1, Math.max(0, toNullableNumber(s.choreography?.audio?.sfxVolume) ?? 0.8)),
          sfxDelayMs: Math.max(0, Number(s.choreography?.audio?.sfxDelayMs) || 0),
          sfxFadeOut: Boolean(s.choreography?.audio?.sfxFadeOut),
          sfxFadeOutMs: rawFadeOutMs === null ? 1000 : Math.max(0, Math.round(rawFadeOutMs)),
          sfxMaxDurationEnabled: Boolean(s.choreography?.audio?.sfxMaxDurationEnabled),
          sfxStartMs,
          sfxEndMs,
          sfxMaxDurationMs: Math.max(1, sfxEndMs - sfxStartMs),
          sfxSourceDurationMs,
          ambientFile: toNullableString(s.choreography?.audio?.ambientFile),
          ambientVolume: Math.min(1, Math.max(0, toNullableNumber(s.choreography?.audio?.ambientVolume) ?? 0.5))
        };
      })(),
      camera: {
        enabled: Boolean(s.choreography?.camera?.enabled),
        durationMs: Math.max(100, Number(s.choreography?.camera?.durationMs) || base.choreography.camera.durationMs),
        scale: Math.max(0.25, Number(s.choreography?.camera?.scale) || base.choreography.camera.scale),
        audience: s.choreography?.camera?.audience === CAMERA_AUDIENCE.PLAYERS_ONLY ? CAMERA_AUDIENCE.PLAYERS_ONLY : CAMERA_AUDIENCE.ALL,
        postBehavior: s.choreography?.camera?.postBehavior === CAMERA_POST_BEHAVIOR.RETURN ? CAMERA_POST_BEHAVIOR.RETURN : CAMERA_POST_BEHAVIOR.STAY,
        returnDelayMs: Math.max(0, Number(s.choreography?.camera?.returnDelayMs) || 1200)
      }
    }
  };
}

/**
 * Validate and normalize a Transformation Profile (enforcing 1..10 Stages).
 * @param {object} rawProfile
 * @returns {object}
 */
export function validateAndNormalizeProfile(rawProfile) {
  if (!rawProfile || typeof rawProfile !== "object") {
    throw new Error("Invalid Transformation Profile object.");
  }
  const rawStages = Array.isArray(rawProfile.stages) && rawProfile.stages.length > 0
    ? rawProfile.stages.slice(0, MAX_STAGES)
    : [createDefaultStage(1)];

  return {
    id: toNullableString(rawProfile.id) ?? generateId(),
    name: toNullableString(rawProfile.name) ?? "Transformation",
    stages: rawStages.map((st, idx) => normalizeStage(st, idx + 1)),
    createdAt: Number(rawProfile.createdAt) || Date.now(),
    updatedAt: Date.now()
  };
}

/**
 * Duplicate a Stage with a new ID and appended copy label.
 * @param {object} stage
 * @param {number} nextIndex
 * @returns {object}
 */
export function cloneStageForAppend(stage, nextIndex) {
  const copied = clone(stage);
  copied.id = generateId();
  copied.index = nextIndex;
  copied.label = `${stage.label} (Copy)`;
  return normalizeStage(copied, nextIndex);
}

/**
 * Export a Transformation Profile as formatted JSON tagged with schemaVersion 1.
 * @param {object} profile
 * @returns {string}
 */
export function exportProfileJson(profile) {
  const normalized = validateAndNormalizeProfile(profile);
  return JSON.stringify({
    schemaVersion: SCHEMA_VERSION,
    profile: normalized
  }, null, 2);
}

/**
 * Parse and validate an exported Profile JSON string, regenerating fresh IDs.
 * @param {string} rawJson
 * @returns {object}
 */
export function importProfileJson(rawJson) {
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== "object" || parsed.schemaVersion !== SCHEMA_VERSION || !parsed.profile) {
    throw new Error("Unsupported or invalid Transformation Profile JSON schema.");
  }
  const normalized = validateAndNormalizeProfile(parsed.profile);
  normalized.id = generateId();
  normalized.stages = normalized.stages.map((s, idx) => ({
    ...s,
    id: generateId(),
    index: idx + 1
  }));
  return normalized;
}
