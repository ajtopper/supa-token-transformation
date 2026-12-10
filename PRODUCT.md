# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary User — Foundry VTT v14 Game Master (GM):** Prepares boss and NPC encounters ahead of time or improvises mid-combat when an encounter feels too easy or narratively demands an escalation. Needs fast Actor search, clean Stage authoring (`1..10`), and reliable 1-click activation/reversion without disrupting combat flow.
- **Secondary Observer — Connected Players:** Have no authoring or trigger controls in v1; experience the transformation on the shared canvas through updated token appearance, Sequencer VFX, audio playback, and optional synchronized camera pan/zoom.

## Product Purpose

**Supa Token Transformation** gives Foundry VTT v14 GMs a fast, non-destructive way to prepare and trigger multi-stage boss and NPC transformations in one click—changing token/actor visuals, names, system-agnostic sheet bonuses, sound effects, canvas animations, and optional camera focus—while preserving the original `Base State` for instant reversion.

## Positioning

Unlike ad-hoc manual token swapping or system-locked polymorph macros, Supa Token Transformation keeps up to `10` independent snapshot `Stage`s per `Transformation Profile` anchored to World `Actor`s, cleanly separates `actorLink: false` instances from `actorLink: true` linked tokens, works across any Foundry v14 RPG system via `ActiveEffect#system.changes` and dynamic schema inspection, and degrades gracefully if media files or optional choreography layers fail mid-session.

## Operating Context

- Runs inside **Foundry VTT v14** as a pure ESModule (`compatibility.minimum: "14"`, `compatibility.verified: "14"`), requiring `Sequencer >= 4.0.2` and `socketlib >= 1.1.4` (`"socket": true`).
- Live play entry points: GM-only Scene Controls button (`controls.tokens.tools`), optional Token HUD quick-transform popover, optional Actor Sheet header shortcut, a read-only LevelDB Macro Compendium (`packs/transformation-macros`), and generated World Macros.
- Pre-session prep & portability: Actor search/filter sidebar (`All` / `With Profiles`, folder, type), `schemaVersion: 1` flags, JSON Profile export/import, and Copy Profile to another Actor.

## Capabilities and Constraints

- **Canonical Domain Vocabulary:** Defined in [GLOSSARY.md](./GLOSSARY.md) (`Transformation Profile`, `Stage`, `Base State`, `Active Stage`, `Transition Choreography`).
- **v1 Scope Boundaries:** Manual GM activation only (no automatic HP-threshold, turn, or status triggers in v1); GM-only authoring/triggering (no player-initiated transformations in v1); system-agnostic sheet bonuses without per-system custom sheet builders; user-supplied media assets (`.webm` VP8/VP9 with alpha recommended over `.gif`/`.webp` due to Foundry PIXI frame-0 static rendering).
- **Resilience:** Broken media paths or inactive dependencies never block token/sheet transformations during live combat; `deleteToken` cleans up persistent Sequencer effects/audio; partial document failures trigger best-effort rollback.
- **Technical Standards:** Aligned with Tales of Dan Foundry V14 standards (`ApplicationV2` with `window.contentTag: "form"`, `DialogV2`, `ForcedDeletion` for flag map key removal, `ActiveEffect#system.changes`, `onChange` Scene Controls, `node:test` TDD).

## Brand Commitments

- **Free Forever (MIT License):** Distributed free and open-source under [LICENSE.txt](./LICENSE.txt) with zero `"protected": true` DRM, paywalls, or telemetry.
- **Tales of Dan Attribution Badge (Non-Intrusive):** Display a visible, non-aggressive badge/notice encouraging GMs to visit **Tales of Dan on Patreon** to subscribe and discover other modules—shown **only on the first load at login** and never nagging or repeatedly interrupting sessions. *(Open fact: exact Tales of Dan Patreon URL must be supplied before implementing the badge; do not fabricate.)*
- **Bilingual Parity:** Full English (`lang/en.json`) and Brazilian Portuguese (`lang/pt-BR.json`) localization with 100% key parity under `SUPA_TRANSFORM.*`.

## Evidence on Hand

- Product requirements & technical specification: [docs/PRD.md](./docs/PRD.md), [docs/TECH-SPEC.md](./docs/TECH-SPEC.md), [GLOSSARY.md](./GLOSSARY.md).
- Verified Foundry system schemas: [docs/schemas/dnd5e.md](./docs/schemas/dnd5e.md), [docs/schemas/pf2e.md](./docs/schemas/pf2e.md), [docs/schemas/tormenta20.md](./docs/schemas/tormenta20.md).
- Automated verification suite (`node --test tests/*.test.mjs`, `32/32` passing) and Tales of Dan deterministic audit (`0` errors, `0` warnings).
- **Absences not to fabricate:** Exact Tales of Dan Patreon URL; live Foundry VTT v14 multiplayer screenshots/recordings; user testimonials or performance benchmarks.

## Product Principles

1. **Combat Flow Above Ceremony:** Triggering or reverting a transformation in live play happens in one click with zero modal friction.
2. **Non-Destructive by Default:** Every transformation snapshots the `Base State` first so GMs can improvise fearlessly and revert cleanly.
3. **Graceful Degradation Under Fire:** Missing media, disabled modules, or unlinked token copies never crash or stall an active encounter.
4. **System-Agnostic First:** Inspect the Actor's real data schema dynamically rather than locking GMs into one RPG system.
5. **Respect Attention & Permanence:** Stay free forever; present the Tales of Dan Patreon invitation politely once on first load without nagging.

## Accessibility & Inclusion

- Meet **WCAG AA** contrast (`>= 4.5:1` body/placeholder text, `>= 3:1` large text) across supported themes.
- Full keyboard accessibility, visible focus indicators, semantic labels, native Foundry `data-tooltip` guidance, and explicit `aria-label` attributes on all icon-only controls.
- Client-side accessibility/comfort opt-outs in `game.settings`: `disableCameraChoreography` (reduce motion/camera takeover), `disableVisualVfx` (photosensitivity/low-spec GPU opt-out), and `sfxVolumeMultiplier` (`0.0–1.0`).
