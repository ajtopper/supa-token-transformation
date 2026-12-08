# Supa Token Transformation

Multi-stage, 1-click boss and NPC token transformations for **Foundry VTT v14**.

## Features
- **Scene Controls Manager (`ApplicationV2`):** Search World Actors, create multiple `Transformation Profile`s (3 default `Stage`s, expandable up to `10`), and trigger or revert transformations in 1 click.
- **Visual & Identity Overrides:** Swap token artwork (`texture.src`), Actor portrait (`img`), grid size/scale, Dynamic Token Ring, and token/actor names (`Keep`, `Replace`, or `Prefix / Suffix`).
- **System-Agnostic Sheet Bonuses:** Manage Foundry v14 `ActiveEffect#system.changes` rules with dynamic Actor schema autocomplete, toggle existing Active Effects, trigger one-shot resource/HP actions, or run per-Stage Macros.
- **Linked & Unlinked Safe:** Preserves `Base State` per placed `TokenDocument` (`actorLink: false`) or on the World `Actor` (`actorLink: true`, syncing linked tokens on the Scene).
- **Transition Choreography (`Sequencer 4.x` + `socketlib`):** Play above/below-token burst animations (with configurable `swapDelayMs`), persistent auras, SFX/ambient audio, and optional slow camera zoom/pan for GM & players.
- **Macros, Compendium & Portability:** Includes a generic Macro Compendium (`packs/transformation-macros`), 1-click/auto-generated World Macros, and JSON Profile export/import.

## Documentation
- [PRD](docs/PRD.md)
- [Technical Specification](docs/TECH-SPEC.md)
- [Domain Glossary](GLOSSARY.md)
