# Define module packaging (module.json), module settings, and EN/PT-BR localization

Type: grilling
Status: resolved

## Question

What should be specified for packaging, settings, and localization in v1:
1. **`module.json` manifest**: Module ID (`supa-token-transformation`), compatibility (`minimum: "14"`, `verified: "14"`), `"socket": true`, `relationships.requires` (`sequencer`, `socketlib` — or one required and one recommended?), and `packs` (`transformation-macros`).
2. **World & Client Module Settings (`game.settings`)**: Complete list of configurable toggles (Token HUD button, Actor Sheet header button, auto-generate macros, global camera choreography disable, default stage count / defaults).
3. **Localization**: Supported languages in v1 (`en.json` + `pt-br.json`) and i18n key conventions.

## Answer

1. **`module.json` Manifest Specification**:
   - `id`: `"supa-token-transformation"`, `compatibility`: `{ "minimum": "14", "verified": "14" }`, `"socket": true`.
   - `relationships.requires`: both `"sequencer"` and `"socketlib"` (with runtime graceful degradation preserved per Ticket 09).
   - `packs`: LevelDB Macro pack (`name: "transformation-macros"`, `type: "Macro"`, `path: "packs/transformation-macros"`).
   - `languages`: `en` (`lang/en.json`) and `pt-BR` (`lang/pt-br.json`).
2. **Module Settings (`game.settings`)**:
   - **World (GM)**:
     - `enableTokenHudButton` (`Boolean`, default `true`)
     - `enableActorSheetButton` (`Boolean`, default `true`)
     - `autoGenerateMacros` (`Boolean`, default `false`)
     - `defaultStageCount` (`Number`, range `1–10`, default `3`)
     - `defaultCameraDuration` (`Number`, ms, default `2500`)
     - `defaultCameraScale` (`Number`, default `1.5`)
   - **Client (Per User)**:
     - `disableCameraChoreography` (`Boolean`, default `false`)
     - `sfxVolumeMultiplier` (`Number`, `0.0–1.0`, default `1.0`)
3. **Localization**:
   - Full `lang/en.json` and `lang/pt-br.json` in v1 using the `SUPA_TRANSFORM.*` i18n key namespace (`Controls`, `Manager`, `Stage`, `HUD`, `Macros`, `Settings`, `Notifications`).
