# Foundry VTT v14 API Surface Research

**Ticket:** Wayfinder 01 — Investigate Foundry VTT v14 APIs for Scene Controls, ApplicationV2, Tokens, Active Effects, and Macros  
**Date:** 2026-12-08  
**Target Module Compatibility:** Foundry VTT v14 (`compatibility.minimum: "14"`, `compatibility.verified: "14"`)

---

## Primary Sources Examined

1. **Sibling Foundry v14 Modules (Local Workspace)**
   - `hearthbound` (`compatibility: minimum "14", verified "14"`): `module.json`, `scripts/hearthbound.mjs`, `scripts/scene-controls.mjs`, `scripts/apps/hearthbound-app.mjs`, `scripts/apps/world-map-tools-guide.mjs`, `scripts/map/map-dialogs.mjs`, `scripts/adapters/base-adapter.mjs`, `scripts/adapters/dnd5e.mjs`, `templates/map-node-dialog.hbs`, `tests/scene-controls.test.mjs`, `tests/helpers/foundry-mock.mjs`.
   - `calendaria` (`compatibility: minimum "14", verified "14"`): `module.json`, `calendaria.mjs`.
   - `vision-t20` (`compatibility: minimum "13", verified "13"`): `module.json`, `script.js`.
2. **Official Foundry VTT Documentation & Release Notes**
   - Foundry VTT v14 API Documentation (`https://foundryvtt.com/api/v14/`): `SceneControls`, `SceneControl`, `SceneControlTool`, `ApplicationV2`, `HandlebarsApplicationMixin`, `TokenDocument`, `TokenData`, `TokenRingData`, `TextureData`, `ActorDelta`, `ActiveEffect`, `ActiveEffectData`, `ActiveEffectTypeDataModel`, `Macro`, `MacroData`, `Folder`, `FolderData`, `CompendiumCollection`.
   - Foundry VTT v13/v14 Release Notes & Migration Guides (`https://foundryvtt.com/releases/`, `https://foundryvtt.com/article/migration/`), including Active Effects V2 (issue `#13740`).

---

## 1. GM-Only Scene Control Button (`getSceneControlButtons`)

### v13/v14 Breaking Changes from v12
- **Record/Object Shape (not Arrays):** Since Foundry v13 (and in v14), `getSceneControlButtons` passes `controls` as a `Record<string, SceneControl>` (e.g. `controls.tokens`, `controls.notes`) rather than an `Array`, and each control group's `tools` is a `Record<string, SceneControlTool>` rather than an array. *(Verified in `foundryvtt.com/api/v14/` and both sibling v14 modules: `hearthbound/scripts/scene-controls.mjs` L248–255 and `calendaria/calendaria.mjs` `function or(t)`.)*
  - Note: In v13/v14, the token control group key is **`controls.tokens`** (plural) rather than v12's `"token"` array entry (`hearthbound/tests/scene-controls.test.mjs` L42–51, L75–82).
- **`onChange` replaces `onClick`:** Tools use `onChange: (event, active) => { ... }` instead of `onClick`. As documented in `hearthbound/tests/scene-controls.test.mjs` L71, `"onClick should be omitted to prevent V14 deprecation warning"`.
- **Toolless Control Groups Supported in v14:** Foundry v14 allows control layers without sub-tools (`SceneControls#tool` and `Game#activeTool` can be `null`).

### `SceneControlTool` Shape for a GM-Only Action Button
When adding a one-click launcher button inside the Token controls (`controls.tokens.tools`):

```js
Hooks.on("getSceneControlButtons", (controls) => {
  if (!controls?.tokens?.tools) return;

  controls.tokens.tools.supaTokenTransformation = {
    name: "supaTokenTransformation",
    title: "SUPA_TRANSFORM.Controls.OpenManager", // localized or i18n key
    icon: "fa-solid fa-sparkles",
    order: Object.keys(controls.tokens.tools).length + 1,
    button: true,
    visible: game.user.isGM,
    onChange: (_event, active) => {
      if (active === false) return;
      // Open or toggle ApplicationV2 window
    }
  };
});
```

**Key Properties Observed:**
- `visible: game.user.isGM` — Evaluates boolean visibility for the current user (`calendaria.mjs` uses `visible: n.canView()`, `foundryvtt.com/api/v14/` `SceneControlTool.visible`).
- `button: true` — Treats the tool as an immediate action button rather than a persistent active tool (`hearthbound/scripts/scene-controls.mjs` L117, `calendaria.mjs`).
- `onChange: (_event, active) => ...` — Guard `if (active === false) return;` when opening a window (`hearthbound/scripts/scene-controls.mjs` L118–121) so deactivation events never re-open the dialog.
- `icon` — FontAwesome 6 classes (`"fa-solid fa-..."` / `"fas fa-..."`).

---

## 2. Module Windows with `ApplicationV2` + `HandlebarsApplicationMixin`

### Base Class & Namespace
Both `hearthbound` and `calendaria` import from `foundry.applications.api`:
```js
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class TransformationManagerApp extends HandlebarsApplicationMixin(ApplicationV2) { ... }
```
*(Sources: `hearthbound/scripts/map/map-dialogs.mjs` L23, `world-map-tools-guide.mjs` L5, `calendaria.mjs`.)*

### Configuration (`DEFAULT_OPTIONS` and `PARTS`)
Unlike v1 `Application`/`FormApplication`, `DEFAULT_OPTIONS` is automatically merged up the inheritance chain (arrays like `classes` are concatenated). Standard v14 configuration pattern:

```js
static DEFAULT_OPTIONS = {
  id: "supa-transformation-manager",
  classes: ["supa-token-transformation", "standard-form"],
  tag: "form", // or use window.contentTag: "form" when outer tag is "div"
  window: {
    title: "SUPA_TRANSFORM.App.Title",
    icon: "fa-solid fa-wand-magic-sparkles",
    resizable: true
  },
  position: {
    width: 680,
    height: "auto"
  },
  form: {
    handler: TransformationManagerApp.#onSubmit,
    submitOnChange: false,
    closeOnSubmit: false
  },
  actions: {
    activateStage: TransformationManagerApp.#onActivateStage,
    revertBase: TransformationManagerApp.#onRevertBase
  }
};

static PARTS = {
  header: { template: "modules/supa-token-transformation/templates/header.hbs" },
  body: {
    template: "modules/supa-token-transformation/templates/manager.hbs",
    scrollable: [".stage-list"]
  }
};
```

**Important v14 Conventions & Pitfalls:**
- **Declarative `actions`:** Elements with `data-action="activateStage"` dispatch to `DEFAULT_OPTIONS.actions.activateStage(event, target)` where `this` is the `ApplicationV2` instance (`calendaria.mjs`, `foundryvtt.com/api/v14/` `ApplicationV2`).
- **Vanilla DOM (`this.element`):** `ApplicationV2` does not wrap `this.element` in jQuery. Use `this.element.querySelector(...)` in `_onRender(context, options)` (`hearthbound/scripts/apps/hearthbound-app.mjs` L558–590, `map-dialogs.mjs` L171–188).
- **Form Parsing (`FormDataExtended`):** In v13/v14, `FormDataExtended` lives at `foundry.applications.ux.FormDataExtended` (also observed in `vision-t20/script.js` L445 and `hearthbound/scripts/map/map-dialogs.mjs` L25–29). Inside `form.handler(event, form, formData)`, `formData.object` provides the parsed fields and `foundry.utils.expandObject(formData.object)` expands dotted names.
- **Rendering & Instance Lookup:**
  - Use `app.render({ force: true })` to open or bring up an instance (`hearthbound-app.mjs` L405–410, `foundryvtt.com/api/v14/` `ApplicationRenderOptions`). Calling `render()` without `force: true` only refreshes an already-mounted window.
  - Track singleton windows via `foundry.applications.instances.get(id)` (`calendaria.mjs`, `hearthbound-app.mjs` L391).
- **v13/v14 Theme & Styling Conventions:**
  - Foundry v13/v14 supports native light/dark theming on `ApplicationV2`. Adding `"themed"` (used in `hearthbound-app.mjs` L359) or overriding with `"theme-dark"` / `"theme-light"` classes integrates with core theme preferences (`foundryvtt.com` v13/v14 release notes).
  - Adding `"standard-form"` to `classes` (or `window.contentClasses`) applies Foundry's built-in v13/v14 form spacing and input styling (`calendaria.mjs` `calendaria-editor`).
  - Partial re-renders: `app.render({ parts: ["body"] })` updates only specific `PARTS` without rebuilding the whole window (`foundryvtt.com/api/v14/` `ApplicationRenderOptions`).

---

## 3. `TokenDocument`, `Actor`, and `ActiveEffect` Mutations & Reversion

### 3.1 `TokenDocument` Properties & Updates
`TokenDocument` extends `BaseToken` and represents a placed token on a `Scene` (`canvas.scene.tokens` / `token.document`).

**Relevant Schema Fields (`TokenData` / `TokenRingData` / `TextureData`):**
- **Identity & Grid Size:**
  - `name`: `string` (token nameplate on canvas)
  - `width`, `height`: `number` (in grid units, e.g., `1`, `2`, `3`; affects canvas footprint, collision, vision, and movement in v14)
- **Texture (`TokenDocument#texture`):**
  - `texture.src`: `string | null` (image or video/WebM path)
  - `texture.scaleX`, `texture.scaleY`: `number` (negative values mirror; default `1`)
  - Also available: `texture.tint`, `texture.alphaThreshold`, `texture.offsetX`, `texture.offsetY`, `texture.fit`
- **Dynamic Token Ring (`TokenDocument#ring`):**
  - `ring.enabled`: `boolean` (or numeric flag in data model)
  - `ring.colors.ring`: `string | null` (hex color)
  - `ring.colors.background`: `string | null` (hex color)
  - `ring.effects`: `number` (bitmask for dynamic ring effects)
  - `ring.subject.texture`: `string | null` (custom subject texture path when Dynamic Ring is enabled)
  - `ring.subject.scale`: `number` (subject scale multiplier)

**Mutating `TokenDocument`:**
```js
await tokenDoc.update({
  name: stage.tokenName,
  width: stage.width,
  height: stage.height,
  "texture.src": stage.textureSrc,
  "texture.scaleX": stage.scaleX,
  "texture.scaleY": stage.scaleY,
  "ring.enabled": stage.ringEnabled,
  "ring.subject.texture": stage.ringSubjectTexture,
  "ring.subject.scale": stage.ringSubjectScale,
  "ring.colors.ring": stage.ringColor,
  "ring.colors.background": stage.ringBackgroundColor
});
```
*(Or batch multiple tokens via `scene.updateEmbeddedDocuments("Token", updates)`.)*

---

### 3.2 Linked (`actorLink: true`) vs. Unlinked (`actorLink: false`) Actors & Synthetic Actors
- **`tokenDoc.actorLink` / `tokenDoc.isLinked`** (`foundryvtt.com/api/v14/` `TokenDocument`):
  - **Linked (`actorLink: true` / `isLinked === true`):** `tokenDoc.actor` references the primary world `Actor` (`game.actors.get(tokenDoc.actorId)`). Any update to `tokenDoc.actor` (name, `img`, stats, embedded `ActiveEffect`s) mutates the world `Actor` and affects all linked tokens sharing that Actor.
    - *Caveat:* Updating `tokenDoc` on a scene does **not** automatically update `actor.prototypeToken` unless explicitly written; conversely, updating `actor.name` / `actor.img` does not alter already-placed `tokenDoc.name` / `tokenDoc.texture.src`. Both must be captured in the Base State snapshot and updated/reverted explicitly if Stage changes target Actor portrait/name as well as Token appearance.
  - **Unlinked (`actorLink: false` / `isLinked === false`):** `tokenDoc.actor` returns a **synthetic (ephemeral) `Actor`** formed by merging `game.actors.get(tokenDoc.actorId)` (`baseActor`) with the token's embedded `ActorDelta` (`tokenDoc.delta`).
    - In v14, `tokenDoc.delta` may be `null` until an override exists (`foundryvtt.com/api/v14/` `TokenDocument`, `"null deltas"`). Always check `tokenDoc.actorLink` (or `tokenDoc.isLinked`) rather than checking for the existence of `tokenDoc.delta`.
    - Mutating `tokenDoc.actor` directly (e.g., `await tokenDoc.actor.update({ name, img })`, `await tokenDoc.actor.createEmbeddedDocuments("ActiveEffect", [...])`, `await tokenDoc.actor.deleteEmbeddedDocuments("ActiveEffect", [...])`) writes cleanly into `tokenDoc.delta` without mutating the base world `Actor`.
    - Alternatively, bulk/atomic token + synthetic actor updates can pass `delta: { ... }` inside `tokenDoc.update(...)` or `scene.updateEmbeddedDocuments("Token", [...])`.

### 3.3 Flags Storage (`getFlag`, `setFlag`, `unsetFlag`)
Both `TokenDocument`, `Actor`, and `ActorDelta` inherit `Document#getFlag(scope, key)`, `setFlag(scope, key, value)`, and `unsetFlag(scope, key)` (`foundryvtt.com/api/v14/`):
- **Transformation Profile** (anchored to the Actor, per `GLOSSARY.md`): store on the `Actor` (or `tokenDoc.actor` / `baseActor` via `actor.setFlag("supa-token-transformation", "profile", ...)`). Note: if unlinked tokens share a world Actor's profile, read the profile from `tokenDoc.baseActor ?? tokenDoc.actor` if configured on the world Actor, or check `tokenDoc.actor` first with fallback to `game.actors.get(tokenDoc.actorId)`.
- **Active Stage & Base State Snapshot**: store per placed `TokenDocument` via `tokenDoc.setFlag("supa-token-transformation", "state", ...)` so each token instance on a scene tracks its own `Active Stage` and `Base State` independently (critical for unlinked tokens, and safe for linked tokens where multiple copies might exist across scenes). Note that `setFlag` deep-merges object values; use `unsetFlag` or `-=key` syntax when removing properties (`hearthbound/tests/helpers/foundry-mock.mjs` L77–81).

---

### 3.4 `ActiveEffect` in Foundry v14 (Active Effects V2)
**Critical v14 Breaking Change (`Active Effects V2`, issue `#13740`):**
- **`ActiveEffect#changes` migrated to `ActiveEffect#system.changes`:** In Foundry VTT v14, Active Effects became primary Documents with typed Data Models (`foundry.data.ActiveEffectTypeDataModel`), and the modification array moved from `effect.changes` to **`effect.system.changes`** (`foundryvtt.com/releases/` v14, `foundryvtt.com/api/v14/`).
  - Additionally, v14 Active Effects V2 adds `"subtract"` as a valid change mode/type, DataField-guided changes, expanded duration/expiration rules, and native support for Active Effects modifying Token properties (vision, lighting, token appearance).
- **Standard Fields on `ActiveEffectData`:**
  - `name`: `string` (replaced legacy `label`)
  - `img`: `string` (replaced legacy `icon`)
  - `disabled`: `boolean` (default `false`)
  - `origin`: `string` (e.g., module/stage identifier or Actor UUID)
  - `statuses`: `string[]` / `Set<string>`
  - `transfer`: `boolean` (`false` for actor-applied transformation effects)
  - `system.changes`: `EffectChangeData[]` (`{ key, mode, value, priority }`)
  - `flags`: e.g. `flags["supa-token-transformation"]` to tag effects created or managed by a Stage for clean toggle/removal on stage change or reversion.

**Creating, Toggling, and Deleting ActiveEffects on an Actor (World or Synthetic):**
```js
// 1. Create Stage-specific ActiveEffects on tokenDoc.actor (works for both linked & synthetic actors)
const created = await actor.createEmbeddedDocuments("ActiveEffect", [
  {
    name: "Phase 2: Draconic Ascension",
    img: "icons/creatures/reptiles/dragon-horned-blue.webp",
    disabled: false,
    transfer: false,
    system: {
      changes: [
        { key: "system.attributes.ac.bonus", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "2" }
      ]
    },
    flags: {
      "supa-token-transformation": { managed: true, stage: 2 }
    }
  }
]);

// 2. Toggle existing ActiveEffect disabled state (e.g., enabling/disabling pre-existing actor effects per stage)
await effect.update({ disabled: false });
// Or batch update on the actor:
await actor.updateEmbeddedDocuments("ActiveEffect", [{ _id: effect.id, disabled: true }]);

// 3. Delete module-created ActiveEffects when reverting or switching stages
const managedIds = actor.effects
  .filter((e) => e.getFlag("supa-token-transformation", "managed"))
  .map((e) => e.id);
if (managedIds.length > 0) {
  await actor.deleteEmbeddedDocuments("ActiveEffect", managedIds);
}
```
*(Verified against `hearthbound/scripts/adapters/base-adapter.mjs` L520–564, `dnd5e.mjs` L437–483, and `foundryvtt.com/api/v14/` `ActiveEffect`.)*

---

## 4. `Macro`, `Folder`, and `CompendiumCollection` in Foundry v14

### 4.1 `Folder.create` and `Macro.create`
- **`Folder.create(data)`:**
  - `type` must match the Document type (`"Macro"`).
  - Parent folder is specified via **`folder`** (ID string or `null`), **not** `parent`.
  - Observed in `calendaria/calendaria.mjs`:
    ```js
    const folder = await Folder.create({
      name: "Supa Transformations",
      type: "Macro",
      folder: parentFolderId ?? null,
      sorting: "a",
      color: "#4a9eff"
    });
    ```
- **`Macro.create(data, context)`:**
  - Key `MacroData` fields (`foundryvtt.com/api/v14/`):
    - `name`: `string`
    - `type`: `"script"` or `"chat"` (`CONST.MACRO_TYPES`)
    - `scope`: `"global"` or `"actors"` (`CONST.MACRO_SCOPES`)
    - `command`: `string` (JS source for `"script"` macros)
    - `img`: `string` (thumbnail icon path)
    - `folder`: `string | null` (target `Folder` ID)
    - `flags`: `{ "supa-token-transformation": { actorId, stage, ... } }`
  - Example:
    ```js
    const macro = await Macro.create({
      name: `${actor.name} — Stage ${stageNumber}`,
      type: "script",
      scope: "global",
      img: stage.textureSrc || actor.img,
      folder: folder?.id ?? null,
      command: `game.modules.get("supa-token-transformation")?.api?.activateStage({ actorUuid: "${actor.uuid}", stage: ${stageNumber} });`,
      flags: {
        "supa-token-transformation": { actorUuid: actor.uuid, stage: stageNumber }
      }
    });
    ```

### 4.2 `CompendiumCollection` and `module.json` `packs`
- **`module.json` `packs` Configuration (LevelDB):**
  - Since Foundry v11 through v14, packs use LevelDB directories (`path` without `.db` extension):
    ```json
    "packs": [
      {
        "name": "transformation-macros",
        "label": "Supa Token Transformation Macros",
        "type": "Macro",
        "path": "packs/transformation-macros",
        "ownership": {
          "PLAYER": "LIMITED",
          "ASSISTANT": "OWNER"
        }
      }
    ]
    ```
  - Omit `"system"` for system-agnostic modules.
- **Programmatic `CompendiumCollection` Operations (`game.packs`):**
  - Retrieve pack: `const pack = game.packs.get("supa-token-transformation.transformation-macros");`
  - **Unlock / Lock (`configure`):** Compendium packs cannot use `.update()`; use `await pack.configure({ locked: false })` before creating/updating/deleting documents inside a module or world pack, and relock if desired (`foundryvtt.com/api/v14/` `CompendiumCollection`).
    - *Note:* Writing to a **module** pack (`modules/<id>/packs/...`) at runtime modifies files inside the module directory (which may be overwritten on module update); for GM-generated world macros, creating a world `Folder` + `Macro`s in `game.macros` or a world-created compendium (`CompendiumCollection.createCompendium(...)`) avoids module-upgrade overwrites.
  - **Creating / Importing into a Pack:**
    - `await Macro.create(macroData, { pack: pack.collection })` creates directly inside the unlocked pack, or `await pack.importDocument(tempDoc)` imports an existing/temporary `Macro` instance.
    - `await Folder.create({ name, type: "Macro" }, { pack: pack.collection })` creates folders inside a compendium pack.
  - **Reading / Importing from a Pack:**
    - `await pack.getIndex()` for lightweight metadata queries or `await pack.getDocuments()` to instantiate full documents.
    - `await game.macros.importFromCompendium(pack, doc.id)` or `await pack.importDocument(doc)` copies into the world `game.macros` collection.
