export const MODULE_ID = "supa-token-transformation";
export const MODULE_TITLE = "Supa Token Transformation";
export const PATREON_URL = "https://www.patreon.com/c/talesofdan";
export const SCHEMA_VERSION = 1;
export const MAX_STAGES = 10;
export const MIN_STAGES = 1;
export const DEFAULT_STAGE_COUNT = 3;

export const FLAG_KEYS = Object.freeze({
  PROFILES: "profiles",
  STATE: "state",
  MANAGED_EFFECT: "managed",
  MACRO_META: "macro"
});

export const SETTINGS = Object.freeze({
  ENABLE_TOKEN_HUD_BUTTON: "enableTokenHudButton",
  ENABLE_ACTOR_SHEET_BUTTON: "enableActorSheetButton",
  DEFAULT_MANAGER_FILTER: "defaultManagerFilter",
  FAVORITE_ACTORS: "favoriteActors",
  LINKED_TOKEN_SYNC_SCOPE: "linkedTokenSyncScope",
  SHOW_TRANSFORM_NOTIFICATIONS: "showTransformNotifications",
  AUTO_GENERATE_MACROS: "autoGenerateMacros",
  AUTO_GENERATE_MACRO_MODE: "autoGenerateMacroMode",
  MACRO_ROOT_FOLDER_NAME: "macroRootFolderName",
  DEFAULT_STAGE_COUNT: "defaultStageCount",
  DEFAULT_BURST_LAYER: "defaultBurstLayer",
  DEFAULT_AURA_LAYER: "defaultAuraLayer",
  DEFAULT_VFX_SCALE: "defaultVfxScale",
  DEFAULT_SWAP_DELAY_MS: "defaultSwapDelayMs",
  DEFAULT_CAMERA_DURATION: "defaultCameraDuration",
  DEFAULT_CAMERA_SCALE: "defaultCameraScale",
  DEFAULT_CAMERA_AUDIENCE: "defaultCameraAudience",
  DEFAULT_CAMERA_POST_BEHAVIOR: "defaultCameraPostBehavior",
  THEME: "theme",
  DISABLE_CAMERA_CHOREOGRAPHY: "disableCameraChoreography",
  DISABLE_VISUAL_VFX: "disableVisualVfx",
  SFX_VOLUME_MULTIPLIER: "sfxVolumeMultiplier",
  SHOW_WELCOME_SCREEN: "showWelcomeScreen"
});

export const LINKED_SYNC_SCOPES = Object.freeze({
  CURRENT_SCENE: "current_scene",
  ALL_SCENES: "all_scenes"
});

export const THEMES = Object.freeze({
  OBSIDIAN: "obsidian",
  PARCHMENT: "parchment"
});

export const NAME_MODES = Object.freeze({
  KEEP: "keep",
  REPLACE: "replace",
  PREFIX_SUFFIX: "prefix_suffix"
});

export const RESOURCE_MODES = Object.freeze({
  REFILL_MAX: "refill_max",
  ADD_DELTA: "add_delta"
});

export const CHOREOGRAPHY_LAYERS = Object.freeze({
  ABOVE: "above",
  BELOW: "below"
});

export const CAMERA_AUDIENCE = Object.freeze({
  ALL: "all",
  PLAYERS_ONLY: "players_only"
});

export const CAMERA_POST_BEHAVIOR = Object.freeze({
  STAY: "stay",
  RETURN: "return"
});

export const SOCKET_EVENTS = Object.freeze({
  PAN_CAMERA: "panCameraForStage",
  PLAY_FALLBACK_SOUND: "playFallbackSound",
  PLAY_VISUAL_VFX: "playVisualVfx",
  END_VISUAL_VFX: "endVisualVfx"
});
