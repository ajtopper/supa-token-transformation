import { DEFAULT_STAGE_COUNT, MAX_STAGES, MIN_STAGES, MODULE_ID, SETTINGS, THEMES } from "./constants.mjs";
import { localize } from "./localization.mjs";

/**
 * Register all World and Client game settings during Foundry init.
 * @param {(themeName: string) => void} [onThemeChange]
 */
export function registerModuleSettings(onThemeChange) {
  const settings = globalThis.game?.settings;
  if (!settings) return;

  settings.register(MODULE_ID, SETTINGS.ENABLE_TOKEN_HUD_BUTTON, {
    name: localize("SUPA_TRANSFORM.Settings.EnableTokenHud.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.EnableTokenHud.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  settings.register(MODULE_ID, SETTINGS.ENABLE_ACTOR_SHEET_BUTTON, {
    name: localize("SUPA_TRANSFORM.Settings.EnableActorSheetButton.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.EnableActorSheetButton.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  settings.register(MODULE_ID, SETTINGS.AUTO_GENERATE_MACROS, {
    name: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacros.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacros.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_STAGE_COUNT, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultStageCount.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultStageCount.Hint"),
    scope: "world",
    config: true,
    type: Number,
    range: { min: MIN_STAGES, max: MAX_STAGES, step: 1 },
    default: DEFAULT_STAGE_COUNT
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_CAMERA_DURATION, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultCameraDuration.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultCameraDuration.Hint"),
    scope: "world",
    config: true,
    type: Number,
    range: { min: 200, max: 10000, step: 100 },
    default: 2500
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_CAMERA_SCALE, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultCameraScale.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultCameraScale.Hint"),
    scope: "world",
    config: true,
    type: Number,
    range: { min: 0.25, max: 3.0, step: 0.05 },
    default: 1.5
  });

  settings.register(MODULE_ID, SETTINGS.THEME, {
    name: localize("SUPA_TRANSFORM.Settings.Theme.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.Theme.Hint"),
    scope: "client",
    config: true,
    type: String,
    choices: {
      [THEMES.OBSIDIAN]: localize("SUPA_TRANSFORM.Settings.Theme.Obsidian"),
      [THEMES.PARCHMENT]: localize("SUPA_TRANSFORM.Settings.Theme.Parchment")
    },
    default: THEMES.OBSIDIAN,
    onChange: (value) => onThemeChange?.(value)
  });

  settings.register(MODULE_ID, SETTINGS.DISABLE_CAMERA_CHOREOGRAPHY, {
    name: localize("SUPA_TRANSFORM.Settings.DisableCameraChoreography.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DisableCameraChoreography.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });

  settings.register(MODULE_ID, SETTINGS.SFX_VOLUME_MULTIPLIER, {
    name: localize("SUPA_TRANSFORM.Settings.SfxVolumeMultiplier.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.SfxVolumeMultiplier.Hint"),
    scope: "client",
    config: true,
    type: Number,
    range: { min: 0.0, max: 1.0, step: 0.05 },
    default: 1.0
  });
}

/**
 * Safe setting reader with fallback.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @returns {T}
 */
export function getSetting(key, fallback) {
  try {
    const val = globalThis.game?.settings?.get(MODULE_ID, key);
    return val === undefined ? fallback : val;
  } catch {
    return fallback;
  }
}
