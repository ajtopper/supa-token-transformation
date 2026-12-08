# Define auto-generated Macros and Compendium integration

Type: grilling
Status: resolved
Blocked by: 01, 03

## Question

How should Macro generation and Compendium support work for Transformation Profiles?
1. Should creating a Transformation Profile automatically create Macro documents (and if so, one macro per Profile/Actor, one macro per Stage, or configurable?), or provide a 1-click "Generate Macro" action, plus a module Compendium of ready-to-use utility macros?
2. When the GM clicks a generated Macro on the hotbar, how should it resolve the target token (currently controlled token(s) on canvas vs bound Actor/Token UUID) and what should it do (activate specific Stage, cycle next Stage, or open a tiny stage picker)?
3. How should cleanup/updates work if a Transformation Profile or Stage is renamed or deleted?

## Answer

1. **Module Compendium + World Macro Generation**:
   - **Module LevelDB Compendium (`packs/transformation-macros`)**: Ships ready-to-use generic macros operating on controlled token(s) (`Next Stage`, `Previous Stage`, `Revert to Base`, `Open Stage Picker`, `Activate Stage N`).
   - **World Macro Generation**: 1-click "Generate Macros" action inside each `Transformation Profile` (plus optional module setting for auto-generation), creating world `Macro`s inside a dedicated `Folder` (`type: "Macro"`), keeping GM macros isolated from module updates.
2. **Macro Granularity & Target Token Resolution**:
   - Supports generating either a **Single Profile Macro** (cycle/stage picker) or **Per-Stage Macros** (`Stage 1..N` + `Revert to Base`).
   - At runtime: targets currently controlled token(s) matching `actorUuid` on the active Scene; if none are controlled, auto-resolves if there is a single matching token (or linked token) on the active Scene; if multiple unlinked tokens exist and none are controlled, notifies the GM to select target token(s).
3. **Sync & Cleanup Lifecycle**:
   - Generated macros call the module's public API using stable IDs (`actorUuid`, `profileId`, `stageIndex`), so Stage payload edits reflect automatically without script rewrites.
   - Tagged with `flags["supa-token-transformation"]`, syncing macro `name`/`img` on Stage edits and offering cleanup of linked macros when a Stage or Profile is deleted.
