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

## Not yet specified

- **Edge cases & failure modes**: Handling missing media assets, disabled/mismatched `Sequencer` or `socketlib` versions, deleting a Token or Actor while transformed, and rollback guarantees on partial failures.
- **Flag schema versioning & portability**: Schema versioning for Actor/Token flags, future migrations, and whether JSON import/export of Transformation Profiles is needed in v1.
- **Packaging, Localization & PRD assembly**: `module.json` manifest specification, EN + PT-BR localization strategy, and synthesizing all resolved tickets into `docs/PRD.md` and `docs/TECH-SPEC.md`.

## Out of scope

- **Automatic transformation triggers (v1)**: No automatic HP threshold, turn-based, or status-effect triggers in v1 (manual GM activation only).
- **Player-facing configuration or triggers (v1)**: Players cannot author or trigger transformations in v1.
- **System-specific sheet UIs (v1)**: No bespoke character-sheet bonus builders per RPG system beyond system-agnostic Active Effects / data field overrides.
- **Custom WebGL shaders / Token Magic FX builder (v1)**: Visual FX rely on user-supplied GIF/WebP/WebM assets via Sequencer rather than procedural shader authoring.
