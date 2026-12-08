# Define module packaging (module.json), module settings, and EN/PT-BR localization

Type: grilling
Status: open

## Question

What should be specified for packaging, settings, and localization in v1:
1. **`module.json` manifest**: Module ID (`supa-token-transformation`), compatibility (`minimum: "14"`, `verified: "14"`), `"socket": true`, `relationships.requires` (`sequencer`, `socketlib` — or one required and one recommended?), and `packs` (`transformation-macros`).
2. **World & Client Module Settings (`game.settings`)**: Complete list of configurable toggles (Token HUD button, Actor Sheet header button, auto-generate macros, global camera choreography disable, default stage count / defaults).
3. **Localization**: Supported languages in v1 (`en.json` + `pt-br.json`) and i18n key conventions.
