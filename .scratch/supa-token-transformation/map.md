# Supa Token Transformation — Wayfinder Map

## Destination

Produce a complete, implementation-ready PRD (`docs/PRD.md`) and Technical Specification (`docs/TECH-SPEC.md`) for the **Supa Token Transformation** Foundry VTT v14 module, with `GLOSSARY.md` locked and every design decision resolved (no module implementation code yet).

## Notes

- **Domain & Glossary**: Consult [GLOSSARY.md](../../GLOSSARY.md) in every session; keep terminology strict (`Transformation Profile`, `Stage`, `Base State`, `Active Stage`, `Transition Choreography`).
- **Skills to consult**: `grilling`, `domain-modeling`, `prototype` (for prototype tickets), `research` (for research tickets).
- **Standing Decisions (settled during charting)**:
  - **Target Platform**: Foundry VTT v14.
  - **Issue Tracker**: Local Markdown in `.scratch/supa-token-transformation/`.
  - **System Support**: System-agnostic via Foundry native Active Effects and data fields (compatible across D&D 5e, Tormenta20, PF2e, Daggerheart, etc.).
  - **Permissions (v1)**: GM-only creation and activation; connected players observe canvas, audio, and camera effects.
  - **Data Anchor**: Transformation Profiles are anchored to World Actors (inherited by placed Tokens, applied per Token instance, preserving Base State for clean reversion).
  - **Dependencies**: Require `Sequencer` and/or `socketlib` as explicit module dependencies for VFX animations, audio sync, and camera choreography.
  - **Activation Mode (v1)**: Manual GM activation only (1-click UI / Macro).

## Decisions so far

<!-- Populated as tickets close: - [Ticket Title](./issues/NN-slug.md): one-line gist of the answer -->

- [Investigate Foundry VTT v14 APIs for Scene Controls, ApplicationV2, Tokens, Active Effects, and Macros](./issues/01-foundry-v14-api-surface.md): Foundry v14 uses Record-based `controls.tokens.tools` with `onChange`, `HandlebarsApplicationMixin(ApplicationV2)`, `TokenDocument#texture`/`ring` + `actorLink`/`delta`, `ActiveEffect#system.changes` (v14 breaking change), and `Macro.create`/`Folder.create`.
- [Investigate Sequencer and socketlib capabilities and Foundry v14 compatibility](./issues/02-sequencer-and-socketlib-capabilities.md): Sequencer `4.x` (prefer `.webm` over GIF/animated WebP) and `socketlib` `v1.1.4` (`"socket": true` required) are v14-ready; `canvas.animatePan` sync must account for `aeris-smooth-camera` / `aeris-cinematic-view` hooks.
- [Define Transformation Profile multiplicity, Stage progression semantics, and Linked vs Unlinked Token behavior](./issues/03-domain-model-profiles-and-stages.md): Multiple Profiles per Actor (`1..10` independent snapshot Stages over `Base State`); unlinked mutates `TokenDocument` + synthetic Actor, linked mutates World `Actor` + all linked tokens in the current Scene (`Transition Choreography` on triggered token only).
- [Specify Stage payload: token/actor visual overrides, naming rules, and system-agnostic sheet bonuses](./issues/04-stage-payload-visuals-and-sheet-bonuses.md): Optional visuals (`texture.src`, `img`, size/scale, Dynamic Ring), name mode (`Keep`/`Replace`/`Prefix+Suffix` on Token + optional Actor), v14 `ActiveEffect#system.changes` with Actor-schema autocomplete + linked effects, plus optional one-shot resource/HP action and per-Stage Macro hook.
- [Design the Scene Controls Manager window and one-click live combat activation UX](./issues/05-scene-controls-window-and-one-click-ux.md): Context-aware `ApplicationV2` Manager from Scene Controls (search Actors / focused Token, 3 default Stages up to 10), modal-free 1-click `[Base]`/`[1..N]`/`Next` triggers, optional Token HUD popover, and optional Actor Sheet header shortcut.
- [Define auto-generated Macros and Compendium integration](./issues/06-macros-and-compendium-workflow.md): Module LevelDB Compendium with generic token macros + 1-click/optional auto-generated World Macros (Profile or per-Stage) in a dedicated Folder, resolving controlled or sole/linked Scene token, ID-based API calls with name/img sync and deletion cleanup.
- [Specify GIF/WebP animation layering, audio playback, and optional camera zoom choreography](./issues/07-audiovisual-effects-and-camera-choreography.md): Sequencer one-shot burst (with `swapDelayMs`) + optional persistent aura (`aboveTokens`/`belowTokens`, `.webm` recommended with `.gif`/`.webp` PIXI warning), transition SFX + optional ambient loop, and opt-in per-Stage camera zoom/pan via `socketlib` with `aeris-*` safeguards.
- [Prototype the Manager window and Quick-Transform HUD layout](./issues/08-ui-wireframe-prototype.md): Validated **Variant A** (Left Actor Search sidebar + Top sticky 1-click Combat Strip + horizontal Stage pills + 3-tab Stage Editor + compact Token HUD popover).
- [Decide edge cases, failure recovery, flag schema versioning, and profile import/export](./issues/09-edge-cases-schema-and-portability.md): Combat-safe graceful degradation on broken media or missing deps, `deleteToken` Sequencer cleanup + best-effort rollback, `schemaVersion: 1` flags, and v1 JSON Export/Import + Copy Profile to Actor.
- [Define module packaging (module.json), module settings, and EN/PT-BR localization](./issues/10-packaging-settings-and-localization.md): `module.json` v14 (`"socket": true`, `sequencer` + `socketlib` in `requires`, LevelDB macro pack), 6 World + 2 Client settings, and full `en.json` + `pt-br.json` under `SUPA_TRANSFORM.*`.

## Not yet specified

_All initial fog has graduated into live tickets. Once all tickets are resolved, the map is complete and ready to synthesize into `docs/PRD.md` and `docs/TECH-SPEC.md`._

## Out of scope

- **Automatic transformation triggers (v1)**: No automatic HP threshold, turn-based, or status-effect triggers in v1 (manual GM activation only).
- **Player-facing configuration or triggers (v1)**: Players cannot author or trigger transformations in v1.
- **System-specific sheet UIs (v1)**: No bespoke character-sheet bonus builders per RPG system beyond system-agnostic Active Effects / data field overrides.
- **Custom WebGL shaders / Token Magic FX builder (v1)**: Visual FX rely on user-supplied GIF/WebP/WebM assets via Sequencer rather than procedural shader authoring.
