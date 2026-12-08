# Technical Specification — Supa Token Transformation (Foundry VTT v14)

**Module ID:** `supa-token-transformation`  
**Target Compatibility:** Foundry VTT v14 (`minimum: "14"`, `verified: "14"`)  
**Companion Documents:** [PRD.md](./PRD.md) · [GLOSSARY.md](../GLOSSARY.md)

---

## 1. Module Manifest (`module.json`)

```json
{
  "id": "supa-token-transformation",
  "title": "Supa Token Transformation",
  "description": "Multi-stage, 1-click boss and NPC token transformations with system-agnostic Active Effects, Sequencer VFX, audio, macros, and optional camera choreography.",
  "version": "1.0.0",
  "compatibility": {
    "minimum": "14",
    "verified": "14"
  },
  "license": "LICENSE.txt",
  "readme": "README.md",
  "socket": true,
  "esmodules": [
    "scripts/supa-token-transformation.mjs"
  ],
  "styles": [
    "styles/supa-token-transformation.css"
  ],
  "languages": [
    {
      "lang": "en",
      "name": "English",
      "path": "lang/en.json"
    },
    {
      "lang": "pt-BR",
      "name": "Português (Brasil)",
      "path": "lang/pt-BR.json"
    }
  ],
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
  ],
  "relationships": {
    "requires": [
      {
        "id": "sequencer",
        "type": "module",
        "compatibility": { "minimum": "4.0.2" }
      },
      {
        "id": "socketlib",
        "type": "module",
        "compatibility": { "minimum": "1.1.4" }
      }
    ]
  }
}
```

> **Important v14 Socket Requirement:** `"socket": true` must be declared in `module.json` (and the world restarted after enabling) so `socketlib.registerModule("supa-token-transformation")` succeeds without returning `undefined`.

---

## 2. Proposed File & Directory Layout

```text
supa-token-transformation/
├── AGENTS.md
├── LICENSE.txt                        # MIT (free/open module)
├── README.md
├── CHANGELOG.md
├── package.json                       # Version synced with module.json; build/test/package scripts
├── module.json
├── GLOSSARY.md
├── docs/
│   ├── PRD.md
│   ├── TECH-SPEC.md
│   └── schemas/                       # Verified dnd5e, pf2e, tormenta20 schema paths
├── lang/
│   ├── en.json
│   └── pt-BR.json                     # Exact pt-BR casing, 100% key parity with en.json
├── packs/
│   └── transformation-macros/         # LevelDB Macro compendium (pre-built generic macros)
├── src/
│   └── styles/
│       └── tailwind.css               # Tailwind v4 (no preflight) + scoped DaisyUI 5 dual themes
├── styles/
│   └── supa-token-transformation.css  # Compiled & committed stylesheet
├── templates/
│   ├── manager-shell.hbs              # Variant A outer structure (root <div>, no nested <form>)
│   ├── manager-sidebar.hbs            # Actor search & filter list
│   ├── manager-combat-strip.hbs       # Profile selector + 1-click [Base][1..N][Next]
│   ├── manager-stage-editor.hbs       # Stage pills + 3-tab editor
│   └── token-hud-popover.hbs          # Compact 1-click Token HUD stage selector
├── scripts/
│   ├── supa-token-transformation.mjs  # Single entry point in module.json (init + ready + api)
│   ├── constants.mjs                  # MODULE_ID, FLAG_KEYS, SCHEMA_VERSION, limits
│   ├── localization.mjs               # localize, format, has helpers
│   ├── settings.mjs                   # World & Client game.settings registration
│   ├── sockets.mjs                    # socketlib registration + remote camera/audio handlers
│   ├── core/
│   │   ├── schema.mjs                 # Validation, defaults, JSON export/import, migrations
│   │   ├── state-store.mjs            # Actor & TokenDocument flags (ForcedDeletion cleanup)
│   │   ├── transformer.mjs            # Stage activation, Base State capture/revert, rollback
│   │   ├── effects-engine.mjs         # v14 ActiveEffect#system.changes + linked effect toggling
│   │   ├── schema-inspector.mjs       # Actor.system path flattening + verified system presets
│   │   ├── choreography.mjs           # Sequencer 4.x burst/aura/sound + camera coordination
│   │   └── macros.mjs                 # Folder/Macro creation, ID-based sync, DialogV2 cleanup
│   ├── ui/
│   │   ├── scene-controls.mjs         # getSceneControlButtons (Record shape + onChange)
│   │   ├── manager-app.mjs            # HandlebarsApplicationMixin(ApplicationV2) Variant A
│   │   ├── token-hud.mjs              # renderTokenHUD optional 1-click popover
│   │   └── actor-sheet-button.mjs     # Optional Actor sheet header shortcut
│   └── release/
│       ├── package.mjs                # Standard free zip bundler (no --protected)
│       └── publish.mjs                # Foundry package API release script
└── tests/
    ├── helpers/foundry-mock.mjs       # Single Foundry v14 mock seam
    └── *.test.mjs                     # node --test TDD + integrity/localization/responsive suites
```

---

## 3. Data Model & Flag Schemas (`schemaVersion: 1`)

All flags live under scope `"supa-token-transformation"`.

### 3.1 World `Actor` Flag: `profiles`
Stored at `actor.getFlag("supa-token-transformation", "profiles")`.

```ts
interface ActorProfilesFlag {
  schemaVersion: 1;
  profiles: TransformationProfile[];
}

interface TransformationProfile {
  id: string;                          // foundry.utils.randomID()
  name: string;                        // e.g. "Ascensão Abissal"
  stages: StageConfig[];               // length 1..10 (default seeded: 3)
  createdAt: number;
  updatedAt: number;
}

interface StageConfig {
  id: string;
  index: number;                       // 1..10
  label: string;                       // e.g. "Brasas Despertas"

  // Tab 1: Visuals & Naming (empty/null inherits Base State)
  visuals: {
    tokenImg: string | null;           // TokenDocument#texture.src
    actorImg: string | null;           // Actor#img
    width: number | null;              // Grid units
    height: number | null;             // Grid units
    scaleX: number | null;             // TokenDocument#texture.scaleX
    scaleY: number | null;             // TokenDocument#texture.scaleY
    ring: {
      override: boolean;
      enabled: boolean;
      ringColor: string | null;        // TokenDocument#ring.colors.ring
      backgroundColor: string | null;  // TokenDocument#ring.colors.background
      effects: number | null;          // TokenDocument#ring.effects bitmask
      subjectTexture: string | null;   // TokenDocument#ring.subject.texture
      subjectScale: number | null;     // TokenDocument#ring.subject.scale
    };
  };

  naming: {
    mode: "keep" | "replace" | "prefix_suffix";
    fullName: string | null;           // used when mode === "replace"
    prefix: string | null;             // used when mode === "prefix_suffix"
    suffix: string | null;             // used when mode === "prefix_suffix"
    renameActor: boolean;              // default false; updates Actor#name if true
  };

  // Tab 2: System-Agnostic Sheet Bonuses
  bonuses: {
    managedEffects: ManagedEffectRule[];
    linkedEffectIds: string[];         // existing Actor ActiveEffect IDs enabled on this Stage
    resourceAction: {
      enabled: boolean;
      valuePath: string;               // e.g. "system.attributes.hp.value"
      maxPath: string | null;          // e.g. "system.attributes.hp.max"
      mode: "refill_max" | "add_delta";
      delta: number;                   // used when mode === "add_delta"
    };
    onEnterMacroUuid: string | null;   // optional Macro UUID executed on Stage entry
  };

  // Tab 3: Transition Choreography
  choreography: {
    burst: {
      enabled: boolean;
      file: string | null;             // .webm recommended; non-blocking hint if .gif/.webp
      layer: "above" | "below";        // aboveTokens vs belowTokens
      aboveLighting: boolean;
      scale: number;                   // default 1.5 (considerTokenScale: true)
      swapDelayMs: number;             // delay before swapping Token/Actor visuals
    };
    aura: {
      enabled: boolean;
      file: string | null;             // persisted until Stage exit / Base State revert
      layer: "above" | "below";
      aboveLighting: boolean;
      scale: number;                   // default 1.5
    };
    audio: {
      sfxFile: string | null;
      sfxVolume: number;               // 0.0..1.0
      sfxDelayMs: number;
      ambientFile: string | null;      // persisted loop while in Stage
      ambientVolume: number;           // 0.0..1.0
    };
    camera: {
      enabled: boolean;
      durationMs: number;              // default from setting (2500)
      scale: number;                   // default from setting (1.5)
      audience: "all" | "players_only";
      postBehavior: "stay" | "return";
      returnDelayMs: number;           // pause before returning when postBehavior === "return"
    };
  };
}

interface ManagedEffectRule {
  key: string;                         // e.g. "system.attributes.ac.bonus"
  mode: number;                        // CONST.ACTIVE_EFFECT_MODES (ADD, MULTIPLY, OVERRIDE, UPGRADE, DOWNGRADE, SUBTRACT)
  value: string;
  priority: number | null;
}
```

### 3.2 Runtime State Flag: `state`
Stored **on `TokenDocument`** when `actorLink === false`, or **on World `Actor`** when `actorLink === true`:
`doc.getFlag("supa-token-transformation", "state")`.

```ts
interface RuntimeTransformStateFlag {
  schemaVersion: 1;
  activeStage: {
    profileId: string;
    stageIndex: number;
  } | null;
  baseState: BaseStateSnapshot | null; // Captured immediately before leaving Base State; cleared on revert
}

interface BaseStateSnapshot {
  capturedAt: number;
  token: {
    name: string;
    width: number;
    height: number;
    textureSrc: string | null;
    scaleX: number;
    scaleY: number;
    ring: {
      enabled: boolean;
      ringColor: string | null;
      backgroundColor: string | null;
      effects: number;
      subjectTexture: string | null;
      subjectScale: number;
    };
  };
  actor: {
    name: string;
    img: string | null;
    linkedEffectDisabledStates: Record<string, boolean>; // effectId -> original disabled boolean
  };
}
```

> **Note on Linked Token Synchronization (`actorLink: true`):**  
> `baseState` and `activeStage` live on the World `Actor`. When a Stage activates or reverts on a linked token, the World `Actor` and **all linked `TokenDocument`s of that `actorId` on the active `Scene`** (`canvas.scene.tokens.filter(t => t.actorId === actor.id && t.actorLink)`) are updated together via `scene.updateEmbeddedDocuments("Token", updates, { panCamera: false })`. `Transition Choreography` plays only on the triggered token.

---

## 4. Foundry VTT v14 Integration Contracts

### 4.1 GM-Only Scene Control Button (`scripts/ui/scene-controls.mjs`)
Foundry v13/v14 passes `Record<string, SceneControl>` and `Record<string, SceneControlTool>` (not arrays) and requires `onChange` (`onClick` logs a v14 deprecation warning):

```js
Hooks.on("getSceneControlButtons", (controls) => {
  if (!controls?.tokens?.tools) return;

  controls.tokens.tools.supaTokenTransformation = {
    name: "supaTokenTransformation",
    title: "SUPA_TRANSFORM.Controls.OpenManager",
    icon: "fa-solid fa-wand-magic-sparkles",
    order: Object.keys(controls.tokens.tools).length + 1,
    button: true,
    visible: game.user.isGM,
    onChange: (_event, active) => {
      if (active === false) return;
      TransformationManagerApp.openForContext();
    }
  };
});
```

### 4.2 Manager Window (`scripts/ui/manager-app.mjs`)
- Extends `foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2)`.
- Uses `DEFAULT_OPTIONS` with `classes: ["supa-token-transformation", "standard-form", "themed"]`, `window: { contentTag: "form", ... }` (**without** setting `tag: "form"`, which breaks V14 sub-dialogs), declarative `actions`, vanilla DOM inside `_onRender(context, options)` (`this.element.querySelector(...)`), `FormDataExtended` resolved via `foundry.applications?.ux?.FormDataExtended ?? foundry.applications?.fields?.FormDataExtended ?? globalThis.FormDataExtended`, and `render({ force: true })`.
- Root element in `.hbs` is a `<div>` with `data-theme="{{themeName}}"` (no nested `<form>`). Uses Foundry native `data-tooltip="..."` (never DaisyUI `.tooltip[data-tip]`).
- Map key removal in flags uses `foundry.data.operators.ForcedDeletion` (never bare `"-=key"` without `ForcedDeletion` primary path).
- Singleton lookup via `foundry.applications.instances.get("supa-transformation-manager")`.
- **Variant A Layout Structure (`PARTS`):**
  - `sidebar`: Actor search input, `All` / `With Profiles` toggle, folder/type filter, Actor list with Profile count and `Active Stage` badge.
  - `combatStrip`: Selected Actor header, Profile switcher pills (`+ New Profile` seeding `defaultStageCount` Stages), and 1-click live triggers (`[Base]`, `[1..N]`, `▶ Next`), plus `Generate Macros`, `Export/Import JSON`, `Copy Profile`, and `Compendium` actions.
  - `stageEditor`: Horizontal Stage pills (`1..N`, `+ Stage` up to 10, `Duplicate`, `Delete`, reorder controls) + 3 tabs (`visuals`, `bonuses`, `choreography`).
- **Context-Aware Launch (`openForContext()`):**
  - Inspects `canvas.tokens?.controlled?.[0]`. If present, pre-selects `token.document.baseActor ?? token.actor` and binds live triggers to the controlled token(s); otherwise opens focused on the Actor Browser sidebar.

### 4.3 Token HUD & Actor Sheet Header Shortcuts
- **Token HUD (`renderTokenHUD`):** When `enableTokenHudButton` is `true` and `game.user.isGM`, if the target `TokenDocument`'s Actor has `>= 1` `Transformation Profile`, inject a HUD control button (`col.left` or `col.right`) that toggles a compact floating stage bar (`[Base] [1] [2]...`, grouped by Profile if multiple).
- **Actor Sheet Header (`getHeaderControlsActorSheetV2` / header controls hook):** When `enableActorSheetButton` is `true` and `game.user.isGM`, add a `"Transformations"` header control calling `TransformationManagerApp.openForActor(actor)`.

---

## 5. Transformation & Active Effects Engine (`scripts/core/`)

### 5.1 Activation Flow (`activateStage({ tokenDoc, profileId, stageIndex })`)
1. **Guard & Validate:** Verify `game.user.isGM`, resolve `TokenDocument` and `Actor` (`tokenDoc.actorLink ? tokenDoc.actor : (game.actors.get(tokenDoc.actorId) ?? tokenDoc.actor)` for Profile lookup; mutate `tokenDoc.actor` for synthetic or World `Actor` for linked).
2. **Capture `Base State` (if currently `null`):**
   - Snapshot `TokenDocument` (`name`, `width`, `height`, `texture.src`, `scaleX`, `scaleY`, `ring.*`) and `Actor` (`name`, `img`, and original `disabled` values of all `ActiveEffect`s referenced by any Stage in the Profile).
   - Store `baseState` before mutating.
3. **Play Burst & Audio Choreography (pre-swap phase):**
   - If `stage.choreography.burst.enabled` and `swapDelayMs > 0`, trigger burst & SFX first, wait `swapDelayMs` (guarded by a cancellation token if the GM triggers another Stage mid-delay).
4. **Apply Document Mutations (with best-effort rollback):**
   - **Cleanup prior Stage:** Delete any `ActiveEffect`s flagged `flags["supa-token-transformation"].managed === true` on the target `Actor`; restore `linkedEffectDisabledStates` from `baseState` for any toggled existing effects; end prior persistent Sequencer aura/ambient sound for this token.
   - **Apply `TokenDocument` updates:** Compute resolved `name`, `width`, `height`, `texture.*`, `ring.*` (falling back to `baseState.token` for blank fields). Update with `{ panCamera: false }` so `aeris-cinematic-view` does not hijack camera pans.
   - **Apply `Actor` updates:** Update `Actor#img` (and `Actor#name` only if `stage.naming.renameActor === true`), falling back to `baseState.actor` if blank.
   - **Apply `ActiveEffect`s (v14 Active Effects V2):**
     - Create managed `ActiveEffect` via `actor.createEmbeddedDocuments("ActiveEffect", [...])` using `system: { changes: [...] }` (critical v14 schema change `#13740`), `transfer: false`, `flags["supa-token-transformation"]: { managed: true, profileId, stageIndex }`.
     - Enable `stage.bonuses.linkedEffectIds` via `actor.updateEmbeddedDocuments("ActiveEffect", ...)`.
   - **Apply Optional Resource/HP Action:** Read current/max values via `foundry.utils.getProperty(actor, path)` and update numeric value (clamped to `max` on `refill_max`).
   - **Persist `activeStage`:** Save `{ profileId, stageIndex }` in `state` flag (`schemaVersion: 1`).
   - **Rollback on Error:** If any mutation throws after partial writes, restore `baseState` visuals and remove newly created managed effects, then surface `ui.notifications.error` to the GM.
5. **Post-Swap Choreography:**
   - Start persistent Sequencer aura + ambient audio (if configured), execute optional `onEnterMacroUuid` Macro, and trigger opt-in Camera Choreography via `socketlib`.

### 5.2 Reversion Flow (`revertToBase({ tokenDoc })`)
1. End persistent Sequencer effects and ambient audio for the token (`Sequencer.EffectManager.endEffects({ object: tokenDoc.object })`).
2. Delete all managed `ActiveEffect`s (`flags["supa-token-transformation"].managed === true`).
3. Restore `linkedEffectDisabledStates` on existing `ActiveEffect`s.
4. Restore `TokenDocument` and `Actor` fields from `baseState` (passing `{ panCamera: false }`).
5. Clear `activeStage: null` and `baseState: null` from the `state` flag.

### 5.3 Actor Schema Autocomplete (`scripts/core/schema-inspector.mjs`)
- Runs `foundry.utils.flattenObject(actor.system)` on the selected `Actor`, filtering keys whose values are `number` or numeric-string / primitive attribute targets (e.g., `system.attributes.ac.bonus`, `system.abilities.str.mod`), deduplicating and formatting them into a searchable `<datalist>` / dropdown for `ManagedEffectRule.key`.

---

## 6. Transition Choreography & Sockets (`scripts/sockets.mjs`, `scripts/core/choreography.mjs`)

### 6.1 `socketlib` Setup
```js
let socket;

Hooks.once("socketlib.ready", () => {
  socket = socketlib.registerModule("supa-token-transformation");
  if (!socket) return;
  socket.register("panCameraForStage", handleRemoteCameraPan);
  socket.register("playFallbackSound", handleFallbackSound);
});
```
- **Rule:** Register handlers on **all** clients inside `Hooks.once("socketlib.ready")` and pass strictly JSON-serializable arguments (`sceneId`, `x`, `y`, `scale`, `durationMs`, `postBehavior`, `returnDelayMs`, `audience`).

### 6.2 Sequencer `4.x` Pipeline
- **Burst / Aura Effects:**
  ```js
  const seq = new Sequence();
  const eff = seq.effect()
    .file(config.file)
    .attachTo(token)
    .scaleToObject(config.scale, { considerTokenScale: true })
    .belowTokens(config.layer === "below")
    .aboveLighting(Boolean(config.aboveLighting));

  if (isPersistent) {
    eff.persist().name(`supa-transform-aura-${token.id}`).tieToDocuments([token.document]);
  }
  await seq.play();
  ```
- **Media Validation & Guidance:**
  - In the Stage editor UI, validate file extension against `.webm` (recommended); if `.gif` or `.webp` is entered in animation slots, render a non-blocking info/warning hint explaining Foundry PIXI's static frame-0 behavior without extra animation modules.
  - Wrap Sequencer calls in `try/catch`; if a file fails to load or `game.modules.get("sequencer")?.active` is `false`, log warning + GM toast (`ui.notifications.warn`) and continue.
- **Audio:**
  - Use Sequencer `.sound().file(...).volume(effectiveVolume).delay(sfxDelayMs)` (multiplying Stage volume by client `sfxVolumeMultiplier`), or `.persist().name("supa-transform-sfx-" + token.id)` for looping ambient audio.
  - Fallback when Sequencer is inactive: `socket.executeForEveryone("playFallbackSound", { sceneId, src, volume })` calling `foundry.audio.AudioHelper.play({ src, volume, loop: false, channel: "interface" }, false)`.

### 6.3 Synchronized Camera Choreography
- **Dispatch:** On the GM client, capture `const prevView = { x: canvas.scene._viewPosition.x, y: canvas.scene._viewPosition.y, scale: canvas.scene._viewPosition.scale }` (or client captures its own `canvas.stage.pivot` + `scale` right before panning so each player returns to their *own* prior view!).
- **Audience Filtering:**
  - If `audience === "all"`, call `socket.executeForEveryone("panCameraForStage", payload)`.
  - If `audience === "players_only"`, collect non-GM active user IDs (`game.users.filter(u => u.active && !u.isGM).map(u => u.id)`) and call `socket.executeForUsers("panCameraForStage", userIds, payload)`.
- **Client Handler Safeguards:**
  1. Abort if `canvas.scene?.id !== payload.sceneId` or `game.settings.get("supa-token-transformation", "disableCameraChoreography") === true`.
  2. Snapshot the client's local pre-pan view `{ x: canvas.stage.pivot.x, y: canvas.stage.pivot.y, scale: canvas.stage.scale.x }` before panning.
  3. Clear `aeris-smooth-camera` tickers if present:
     ```js
     globalThis.aerisSmoothCamera?.killCustomPan?.();
     globalThis.aerisSmoothCamera?.killCustomWheel?.();
     ```
  4. Execute `await canvas.animatePan({ x: payload.x, y: payload.y, scale: payload.scale, duration: payload.durationMs })`. (Document in compatibility notes that `aeris-cinematic-view` suppresses `canvas.animatePan` whenever `window.__customTarget` is active.)
  5. If `payload.postBehavior === "return"`, wait `payload.returnDelayMs` and pan back to the client's local snapshot via `canvas.animatePan(...)`.

---

## 7. Macros & Compendium Architecture (`scripts/core/macros.mjs`)

### 7.1 Public Module API (`game.modules.get("supa-token-transformation").api`)
Exposed on `init`/`ready`:
- `activateStage({ actorUuid, tokenUuid, profileId, stageIndex })`
- `nextStage({ actorUuid, tokenUuid, profileId })`
- `previousStage({ actorUuid, tokenUuid, profileId })`
- `revertToBase({ actorUuid, tokenUuid })`
- `openStagePicker({ actorUuid, tokenUuid })`

**Target Token Resolution Priority:**
1. Explicit `tokenUuid` (if supplied).
2. Controlled tokens on `canvas.tokens.controlled` (filtered by `actorUuid` when provided).
3. If `actorUuid` is provided and no matching token is controlled: auto-resolve if there is **exactly 1** matching token (or a linked token) on `canvas.scene`; otherwise display a GM warning prompting token selection.

### 7.2 World Macro Generation & Compendium
- **Module Compendium (`packs/transformation-macros`):** Ships read-only generic utility macros (`Next Stage`, `Previous Stage`, `Revert to Base`, `Stage Picker`, `Activate Stage 1..3`) targeting controlled tokens.
- **Generated World Macros:**
  - Creates/reuses root `Folder` (`type: "Macro"`, `name: "Supa Token Transformations"`) and optional Actor subfolder (`folder: rootFolder.id`).
  - Creates `Macro` documents (`type: "script"`, `scope: "global"`) calling the public API by stable IDs (`actorUuid`, `profileId`, `stageIndex`), tagged with `flags["supa-token-transformation"]: { actorUuid, profileId, stageIndex, mode }`.
  - On Profile/Stage edit: finds matching flagged World Macros and updates `name` and `img`.
  - On Stage/Profile deletion: prompts (or removes) orphaned World Macros linked to the deleted ID.

---

## 8. Module Settings & Localization Keys (`scripts/settings.mjs`)

| Key | Scope | Type | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `enableTokenHudButton` | `world` | `Boolean` | `true` | Show 1-click stage popover button on Token HUD |
| `enableActorSheetButton` | `world` | `Boolean` | `true` | Show `"Transformations"` button on Actor Sheet header |
| `autoGenerateMacros` | `world` | `Boolean` | `false` | Auto-generate World Macros on Profile creation/save |
| `defaultStageCount` | `world` | `Number` | `3` | Default Stages seeded on new Profile (`1–10`) |
| `defaultCameraDuration` | `world` | `Number` | `2500` | Default camera zoom duration in ms |
| `defaultCameraScale` | `world` | `Number` | `1.5` | Default camera target zoom scale |
| `theme` | `client` | `String` | `"obsidian"` | Dual DaisyUI theme (`obsidian` dark or `parchment` warm) |
| `disableCameraChoreography` | `client` | `Boolean` | `false` | Opt out of transformation camera movement on this client |
| `sfxVolumeMultiplier` | `client` | `Number` | `1.0` | Client multiplier (`0.0–1.0`) for transformation audio |

**i18n Namespace:** `SUPA_TRANSFORM.*` in `lang/en.json` and `lang/pt-BR.json` (`Controls`, `Manager`, `Stage`, `Bonuses`, `Choreography`, `HUD`, `Macros`, `Settings`, `Notifications`), maintaining 100% key parity.

---

## 9. Lifecycle Cleanup, Resilience & Verification Plan

### 9.1 Lifecycle Cleanup (`deleteToken`)
- `Hooks.on("deleteToken", (tokenDoc) => ...)`: terminates any active Sequencer effects/sounds tied to `tokenDoc.id` (`Sequencer.EffectManager.endEffects({ name: \`supa-transform-*-${tokenDoc.id}\` })`) and cancels any pending `swapDelayMs` timer for that token.
- For `actorLink: true`, `World Actor` retains `state` (`baseState` + `activeStage`) safely even if all scene tokens are deleted.

### 9.2 Verification Strategy (for Implementation Phase)
1. **Unit Tests (Node `node --test` + Foundry v14 mocks):**
   - Flag schema validation & `schemaVersion: 1` JSON import/export round-trips.
   - `Base State` capture, independent Stage replacement, and exact reversion for both `actorLink: false` and `actorLink: true`.
   - `ActiveEffect#system.changes` creation/deletion & `linkedEffectIds` state restoration.
   - Naming resolver (`keep`, `replace`, `prefix_suffix`, `renameActor`).
   - Macro target token resolution rules & graceful degradation / rollback on simulated errors.
2. **Foundry VTT v14 Live Integration Matrix:**
   - Verify zero console deprecation warnings on `getSceneControlButtons`, `ApplicationV2`, and `ActiveEffect` V2.
   - Verify multi-client sync (GM + Player client) for Sequencer `.webm` bursts/auras, audio, and `socketlib` camera pan/return across at least 2 game systems (e.g., `dnd5e` and `tormenta20`).
