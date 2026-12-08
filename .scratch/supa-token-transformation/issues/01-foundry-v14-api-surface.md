# Investigate Foundry VTT v14 APIs for Scene Controls, ApplicationV2, Tokens, Active Effects, and Macros

Type: research
Status: resolved

## Question

What are the exact Foundry VTT v14 APIs, breaking changes from v12/v13, and best-practice patterns (checking sibling v14 modules like `hearthbound` as well as official Foundry v14 docs) for:
1. Registering a GM-only Scene Control button (`getSceneControlButtons` hook and v14 control/tool object shape).
2. Building module windows using `ApplicationV2` + `HandlebarsApplicationMixin` (and styling/theme conventions in v14).
3. Mutating and reverting `TokenDocument` (`texture.src`, `name`, `width`, `height`, `texture.scaleX`/`scaleY`, `ring`) and `Actor` (`img`, `name`, `ActiveEffect` creation/deletion/toggle) for both linked (`actorLink: true`) and unlinked (`actorLink: false`) tokens.
4. Programmatically creating, updating, and organizing `Macro` documents (in folders) and `CompendiumCollection` packs/entries in Foundry v14.

## Answer

See [01-foundry-v14-api-surface.md](../research/01-foundry-v14-api-surface.md) for primary-source citations and code patterns.

**Key facts:**
- `getSceneControlButtons`: v13/v14 uses `Record` objects (`controls.tokens.tools`) and `onChange` (`onClick` logs a v14 deprecation warning) with `button: true` and `visible: game.user.isGM`.
- **UI Windows**: Extend `HandlebarsApplicationMixin(ApplicationV2)` (`foundry.applications.api`), using `DEFAULT_OPTIONS`, `PARTS`, vanilla DOM `_onRender`, `foundry.applications.ux.FormDataExtended`, and `render({ force: true })`.
- **Tokens & Actors**: `TokenDocument` exposes `name`, `width`, `height`, `texture` (`src`, `scaleX`, `scaleY`), and `ring`. `tokenDoc.actor` points to the World `Actor` (`actorLink: true`) or synthetic `Actor` backed by `tokenDoc.delta` (`actorLink: false`; `delta` may be `null` in v14 until modified).
- **Active Effects V2 (v14 breaking change)**: `ActiveEffect#changes` moved to `ActiveEffect#system.changes` (`#13740`), alongside `name`, `img`, `disabled`, and `actor.createEmbeddedDocuments` / `deleteEmbeddedDocuments`.
- **Macros & Compendiums**: `Folder.create({ type: "Macro", folder })`, `Macro.create`, LevelDB `packs` in `module.json`, and `pack.configure({ locked: false })`.
