import {
  CAMERA_AUDIENCE,
  CAMERA_POST_BEHAVIOR,
  CHOREOGRAPHY_LAYERS,
  DEFAULT_STAGE_COUNT,
  LINKED_SYNC_SCOPES,
  MAX_STAGES,
  MIN_STAGES,
  MODULE_ID,
  SETTINGS,
  THEMES
} from "./constants.mjs";
import { localize } from "./localization.mjs";

const SETTINGS_GROUPS = [
  {
    setting: SETTINGS.ENABLE_TOKEN_HUD_BUTTON,
    titleKey: "SUPA_TRANSFORM.Settings.Groups.UiAndWorkflow",
    icon: "fa-solid fa-sliders"
  },
  {
    setting: SETTINGS.AUTO_GENERATE_MACROS,
    titleKey: "SUPA_TRANSFORM.Settings.Groups.Macros",
    icon: "fa-solid fa-bolt"
  },
  {
    setting: SETTINGS.DEFAULT_STAGE_COUNT,
    titleKey: "SUPA_TRANSFORM.Settings.Groups.StageDefaults",
    icon: "fa-solid fa-wand-magic-sparkles"
  },
  {
    setting: SETTINGS.THEME,
    titleKey: "SUPA_TRANSFORM.Settings.Groups.ClientPreferences",
    icon: "fa-solid fa-user-gear"
  }
];

/**
 * Register all World and Client game settings during Foundry init.
 * Settings are grouped cleanly in logical order to pair with renderSettingsConfig headers.
 * @param {(themeName: string) => void} [onThemeChange]
 */
export function registerModuleSettings(onThemeChange) {
  const settings = globalThis.game?.settings;
  if (!settings) return;

  // --- Group 1: UI & Workflow ---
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

  settings.register(MODULE_ID, SETTINGS.DEFAULT_MANAGER_FILTER, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultManagerFilter.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultManagerFilter.Hint"),
    scope: "world",
    config: true,
    type: String,
    choices: {
      all: localize("SUPA_TRANSFORM.Manager.FilterAll"),
      favorites: localize("SUPA_TRANSFORM.Manager.FilterFavorites"),
      withProfiles: localize("SUPA_TRANSFORM.Manager.FilterWithProfiles")
    },
    default: "all"
  });

  settings.register(MODULE_ID, SETTINGS.FAVORITE_ACTORS, {
    scope: "world",
    config: false,
    type: Array,
    default: []
  });

  settings.register(MODULE_ID, SETTINGS.LINKED_TOKEN_SYNC_SCOPE, {
    name: localize("SUPA_TRANSFORM.Settings.LinkedTokenSyncScope.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.LinkedTokenSyncScope.Hint"),
    scope: "world",
    config: true,
    type: String,
    choices: {
      [LINKED_SYNC_SCOPES.CURRENT_SCENE]: localize("SUPA_TRANSFORM.Settings.LinkedTokenSyncScope.CurrentScene"),
      [LINKED_SYNC_SCOPES.ALL_SCENES]: localize("SUPA_TRANSFORM.Settings.LinkedTokenSyncScope.AllScenes")
    },
    default: LINKED_SYNC_SCOPES.CURRENT_SCENE
  });

  settings.register(MODULE_ID, SETTINGS.SHOW_TRANSFORM_NOTIFICATIONS, {
    name: localize("SUPA_TRANSFORM.Settings.ShowTransformNotifications.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.ShowTransformNotifications.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  // --- Group 2: Macros ---
  settings.register(MODULE_ID, SETTINGS.AUTO_GENERATE_MACROS, {
    name: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacros.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacros.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: false
  });

  settings.register(MODULE_ID, SETTINGS.AUTO_GENERATE_MACRO_MODE, {
    name: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacroMode.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacroMode.Hint"),
    scope: "world",
    config: true,
    type: String,
    choices: {
      per_stage: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacroMode.PerStage"),
      single: localize("SUPA_TRANSFORM.Settings.AutoGenerateMacroMode.Single")
    },
    default: "per_stage"
  });

  settings.register(MODULE_ID, SETTINGS.MACRO_ROOT_FOLDER_NAME, {
    name: localize("SUPA_TRANSFORM.Settings.MacroRootFolderName.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.MacroRootFolderName.Hint"),
    scope: "world",
    config: true,
    type: String,
    default: localize("SUPA_TRANSFORM.Macros.FolderName", undefined, "Supa Token Transformations")
  });

  // --- Group 3: Stage & Choreography Defaults ---
  settings.register(MODULE_ID, SETTINGS.DEFAULT_STAGE_COUNT, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultStageCount.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultStageCount.Hint"),
    scope: "world",
    config: true,
    type: Number,
    range: { min: MIN_STAGES, max: MAX_STAGES, step: 1 },
    default: DEFAULT_STAGE_COUNT
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_BURST_LAYER, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultBurstLayer.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultBurstLayer.Hint"),
    scope: "world",
    config: true,
    type: String,
    choices: {
      [CHOREOGRAPHY_LAYERS.ABOVE]: localize("SUPA_TRANSFORM.Choreography.LayerAbove"),
      [CHOREOGRAPHY_LAYERS.BELOW]: localize("SUPA_TRANSFORM.Choreography.LayerBelow")
    },
    default: CHOREOGRAPHY_LAYERS.ABOVE
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_AURA_LAYER, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultAuraLayer.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultAuraLayer.Hint"),
    scope: "world",
    config: true,
    type: String,
    choices: {
      [CHOREOGRAPHY_LAYERS.BELOW]: localize("SUPA_TRANSFORM.Choreography.LayerBelow"),
      [CHOREOGRAPHY_LAYERS.ABOVE]: localize("SUPA_TRANSFORM.Choreography.LayerAbove")
    },
    default: CHOREOGRAPHY_LAYERS.BELOW
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_VFX_SCALE, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultVfxScale.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultVfxScale.Hint"),
    scope: "world",
    config: true,
    type: Number,
    range: { min: 0.5, max: 4.0, step: 0.1 },
    default: 1.5
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_SWAP_DELAY_MS, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultSwapDelayMs.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultSwapDelayMs.Hint"),
    scope: "world",
    config: true,
    type: Number,
    range: { min: 0, max: 5000, step: 50 },
    default: 0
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

  settings.register(MODULE_ID, SETTINGS.DEFAULT_CAMERA_AUDIENCE, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultCameraAudience.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultCameraAudience.Hint"),
    scope: "world",
    config: true,
    type: String,
    choices: {
      [CAMERA_AUDIENCE.ALL]: localize("SUPA_TRANSFORM.Choreography.AudienceAll"),
      [CAMERA_AUDIENCE.PLAYERS_ONLY]: localize("SUPA_TRANSFORM.Choreography.AudiencePlayersOnly")
    },
    default: CAMERA_AUDIENCE.ALL
  });

  settings.register(MODULE_ID, SETTINGS.DEFAULT_CAMERA_POST_BEHAVIOR, {
    name: localize("SUPA_TRANSFORM.Settings.DefaultCameraPostBehavior.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DefaultCameraPostBehavior.Hint"),
    scope: "world",
    config: true,
    type: String,
    choices: {
      [CAMERA_POST_BEHAVIOR.STAY]: localize("SUPA_TRANSFORM.Choreography.PostStay"),
      [CAMERA_POST_BEHAVIOR.RETURN]: localize("SUPA_TRANSFORM.Choreography.PostReturn")
    },
    default: CAMERA_POST_BEHAVIOR.STAY
  });

  // --- Group 4: Client Preferences ---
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

  settings.register(MODULE_ID, SETTINGS.DISABLE_VISUAL_VFX, {
    name: localize("SUPA_TRANSFORM.Settings.DisableVisualVfx.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.DisableVisualVfx.Hint"),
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

  settings.register(MODULE_ID, SETTINGS.SHOW_WELCOME_SCREEN, {
    name: localize("SUPA_TRANSFORM.Settings.ShowWelcomeScreen.Name"),
    hint: localize("SUPA_TRANSFORM.Settings.ShowWelcomeScreen.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
}

/**
 * Inject visual section headers into Foundry's Configure Settings (renderSettingsConfig).
 * @param {object} _app
 * @param {HTMLElement|object} html
 */
export function injectSettingsGroupHeaders(_app, html) {
  const root = Array.isArray(html) || (html && 0 in html) ? html[0] : html;
  if (!root?.querySelector || typeof document === "undefined") return;

  for (const group of SETTINGS_GROUPS) {
    const el = root.querySelector(`[name="${MODULE_ID}.${group.setting}"]`);
    const formGroup = el?.closest?.(".form-group") ?? el?.parentElement;
    const markerClass = `supa-group-${group.setting}`;
    if (formGroup && !formGroup.previousElementSibling?.classList?.contains?.(markerClass)) {
      const header = document.createElement("div");
      header.className = `supa-settings-group-header ${markerClass}`;
      header.innerHTML = `<h4 class="supa-settings-title"><i class="${group.icon}"></i> ${localize(group.titleKey)}</h4>`;
      formGroup.parentElement?.insertBefore?.(header, formGroup);
    }
  }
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
