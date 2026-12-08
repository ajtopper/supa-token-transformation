# Research: Sequencer and `socketlib` Capabilities & Foundry v14 Compatibility

**Ticket:** `02-sequencer-and-socketlib-capabilities`  
**Date:** 2026-12-08  
**Sources Inspected:**
- Local `socketlib` (`v1.1.4`): `../socketlib/module.json`, `../socketlib/README.md`, `../socketlib/CHANGELOG.md`, `../socketlib/src/socketlib.js`, `../socketlib/src/errors.js`
- Local `aeris-smooth-camera` (`0.0.13`): `../aeris-smooth-camera/module.json`, `../aeris-smooth-camera/main.bundle.js`
- Local `aeris-cinematic-view` (`v13.0.4`): `../aeris-cinematic-view/module.json`, `../aeris-cinematic-view/main.bundle.js`, `../aeris-cinematic-view/docs/api/*.md`
- Official Sequencer repository & documentation: `fantasycalendar/FoundryVTT-Sequencer` (GitHub releases & `typings/types.d.ts`), `fantasycomputer.works/FoundryVTT-Sequencer/`
- Foundry VTT v13/v14 API documentation (`foundryvtt.com/api/`): `Canvas#animatePan`, `foundry.canvas.animation.CanvasAnimation`, `foundry.audio.AudioHelper`

---

## 1. Sequencer Capabilities & Foundry v14 Compatibility

### 1.1 Version & Compatibility Status
- **Foundry v14 support:** Sequencer versions `4.0.2` through `4.3.x` are verified compatible with **Foundry VTT v13 and v14** (manifest: `https://github.com/FantasyCalendar/FoundryVTT-Sequencer/releases/latest/download/module.json`).
- **v4 Breaking Changes (from `fantasycalendar/FoundryVTT-Sequencer` releases):**
  - Foundry v12 support was dropped in `4.0.0`.
  - **`socketlib` is no longer a dependency** of Sequencer (`4.0.0+`); Sequencer now manages its own sockets natively.
  - Deprecated methods `.from()`, `.noLoop()`, and `followRotation` on `.attachTo()` were removed and throw errors if called.
  - Major `.sound()` overhaul added `.persist()`, `.attachTo()`, `.panSound()`, `.moveTowards()`, and `.globalSound()` on sound sections.

### 1.2 Visual Effect API (`EffectSection`)
Built via `new Sequence().effect()...play()`:

- **Source & Placement:**
  - `.file(pathOrDbKey)`: Accepts a file path or Sequencer database key (e.g., JB2A).
  - `.atLocation(token)` / `.attachTo(token)`: `.atLocation` places the effect at the target's coordinates (static position); `.attachTo` binds the effect to follow the target token.
- **Layering & Depth:**
  - `.belowTokens(inBool?: boolean)`: Renders the effect beneath tokens on the canvas (pass `true` or omit arg for ground bursts/auras; `false` for above tokens).
  - `.aboveLighting(inBool?: boolean)`: Anchors rendering above the scene's lighting and vision/fog masks so the animation stays bright in darkness.
  - `.aboveInterface(inBool?: boolean)`: Renders above Foundry's UI layer (intended for `.screenSpace()` overlays, not normal token bursts).
  - `.sortLayer(inSortLayer: number)` and `.zIndex(inZIndex: number)`: Fine-grained depth sorting among effects sharing the same layer or elevation.
- **Scaling Relative to Token:**
  - `.scaleToObject(inScale?: number, inOptions?: ScaleToObjectOptions)`: Scales the effect relative to the target token's dimensions (e.g., `.scaleToObject(1.5)`). Passing `{ considerTokenScale: true }` accounts for manual token art scale adjustments on the TokenDocument.
- **One-Shot vs. Persistent Looping:**
  - **One-shot burst:** Omit `.persist()`; the effect plays once (or `.repeats(amount, delayBetween, delayStart)`) and cleans itself up.
  - **Persistent loop:** `.persist(inBool?: boolean, inOptions?: PersistOptions)` keeps the effect active indefinitely on the canvas. Pair with `.name("unique-effect-name")` so it can be cleanly removed later via:
    ```js
    Sequencer.EffectManager.endEffects({ name: "unique-effect-name", object: token });
    ```

### 1.3 Audio API (`.sound()` vs. `foundry.audio.AudioHelper`)
- **Sequencer `SoundSection`:**
  - `new Sequence().sound(filePath?).file(path)` supports `.volume(n)`, `.fadeInAudio(ms)`, `.fadeOutAudio(ms)`, `.atLocation(token)`, `.attachTo(token)`, `.panSound()`, `.globalSound()`, `.persist()`, `.loopOptions({ maxLoops, loopDelay, endOnLastLoop })`, `.alwaysForGMs()`, and `.tieToDocuments(...)`.
  - Sequencer handles cross-client broadcast automatically via its internal sockets when `.play()` is executed.
- **Foundry v13/v14 Native Fallback (`foundry.audio.AudioHelper`):**
  - When Sequencer is optional/unavailable, use `foundry.audio.AudioHelper.play(data, socketOptions)` (or `game.audio.play(src)` for local-only playback):
    ```js
    foundry.audio.AudioHelper.play(
      { src: "modules/.../sfx.ogg", volume: 0.8, loop: false, channel: "interface" },
      true // or { recipients: userIds }
    );
    ```
  - **Caveat:** Browser autoplay policies apply (`AudioHelper.lock` / `AudioHelper.unlock`); clients that have not yet interacted with the page via a user gesture may have audio blocked or queued until a gesture occurs.

### 1.4 Media Formats (`.webm`, `.webp`, `.gif`) in Sequencer & Foundry v14 PIXI
- **`.webm` (VP8/VP9 with alpha): Recommended / Gold Standard.** Rendered natively as HTML5 video textures in PIXI/Foundry v14 and Sequencer with smooth looping and full alpha-channel transparency.
- **`.webp`: Static only in native PIXI.** Static `.webp` files load natively as PIXI textures (and Sequencer can procedurally animate static images via scale, rotation, and fade tweens). **Animated `.webp`** (and APNG) is **not natively animated** on Foundry's PIXI canvas — PIXI decodes only frame 0 unless a separate frame-playback module (e.g., *GM Tools: Animation Control*) is installed.
- **`.gif`: Not recommended / poorly supported.** Animated GIFs are discouraged in Foundry/Sequencer due to heavy payload size, poor alpha transparency, and native PIXI limitations (typically rendering only the first frame without third-party animation-control helpers).
- **Implication for Transition Choreography:** If the module supports `.gif` or animated `.webp` paths in Stage config, **`.webm` (VP8 with alpha) should be the primary recommended format** for animated Transition Choreography, while static `.webp`/`.png` can be enhanced with Sequencer tweens (fade/scale/rotate), or animated GIF/WebP expectations should be documented with the Foundry PIXI caveat.

---

## 2. `socketlib` Capabilities & Foundry v14 Compatibility

### 2.1 Local Installed Version & Manifest Requirements
Inspected from `../socketlib/`:
- **Version:** `v1.1.4` (`"compatibility": { "minimum": "11", "verified": "14" }`, `"library": true`).
- **Maintainer:** `farling42/foundryvtt-socketlib` (originally `manuelVo`).
- **Mandatory `module.json` Flags (verified in `../socketlib/src/socketlib.js` lines 36–44):**
  1. `"socket": true` **must** be set in the consuming module's `module.json` (and the Foundry world must be restarted, not just browser-reloaded). Otherwise `socketlib.registerModule(moduleId)` logs an error and returns `undefined`.
  2. Declare `"socketlib"` in `"relationships": { "requires": [...] }` (or `"recommends"` if optional with a guard) in `module.json`.

### 2.2 Registration Pattern (`../socketlib/src/socketlib.js` & `README.md`)
`socketlib` initializes on `Hooks.once("init")`, sets `window.socketlib = new Socketlib()`, and immediately fires `Hooks.callAll("socketlib.ready")`.

```js
let socket;

Hooks.once("socketlib.ready", () => {
  socket = socketlib.registerModule("supa-token-transformation");
  if (!socket) return;
  socket.register("playTransitionChoreography", handleTransitionChoreography);
  socket.register("panCameraForStage", handlePanCamera);
});
```
- **Critical rule:** Every remote-callable handler **must** be registered via `socket.register(name, fn)` on **all** connected clients before any invocation; otherwise remote execution throws `SocketlibUnregisteredHandlerError`.
- **Serialization:** Arguments pass over `game.socket.emit`; pass only JSON-serializable primitives, plain objects, and document/token IDs/UUIDs (never live `Token` or `Actor` instances).
- **Caller context:** Inside any handler, `this.socketdata.userId` holds the ID of the user who triggered the call.

### 2.3 Broadcast & Execution Methods (`../socketlib/src/socketlib.js` lines 87–161)
| Method | Target Clients | Local Execution? | Return / Await Behavior |
| :--- | :--- | :--- | :--- |
| `executeForEveryone(handler, ...args)` | All connected clients | **Yes** (`_executeLocal`) | Fire-and-forget (`Promise<void>` resolves immediately on emit; no return value). |
| `executeForOthers(handler, ...args)` | All other clients | No | Fire-and-forget (`Promise<void>`). |
| `executeAsGM(handler, ...args)` | Exactly **one** active GM | Yes if caller is GM | **Awaits remote return value** (`Promise<any>`). Throws `SocketlibNoGMConnectedError` if no GM is connected or all GMs disconnect mid-call. |
| `executeForAllGMs(handler, ...args)` | All connected GMs | Yes if caller is GM | Fire-and-forget (`Promise<void>`). |
| `executeForOtherGMs(handler, ...args)` | Other connected GMs | No | Fire-and-forget (`Promise<void>`). |
| `executeAsUser(handler, userId, ...args)` | Specific user | Yes if `userId === game.userId` | **Awaits remote return value**; throws `SocketlibInvalidUserError` if offline/unknown. |
| `executeForUsers(handler, recipients, ...args)` | Array of user IDs | Yes if `game.userId` included | Fire-and-forget (`Promise<void>`). *(Note: mutates `recipients` array via `splice` if local user is present.)* |

---

## 3. Synchronized Camera Pan/Zoom & Sibling Module Interactions

### 3.1 Core `canvas.animatePan` & `socketlib` Pattern
In Foundry v13/v14:
```js
// Signature: canvas.animatePan(view?) => Promise<boolean>
await canvas.animatePan({ x, y, scale, duration, name });
```
- `x`, `y`: Scene pixel coordinates for viewport center.
- `scale`: Target zoom level.
- `duration`: Animation duration in milliseconds.
- Returns `Promise<boolean>` (`true` if completed, `false` if interrupted/terminated).
- Preemption: `foundry.canvas.animation.CanvasAnimation.terminateAnimation("canvas.animatePan")` (or a custom `name`).
- **Broadcast pattern:** Compute `{ x, y, scale, duration }` (e.g., `token.center` coordinates) on the triggering GM client and dispatch `socket.executeForEveryone("panCameraForStage", { sceneId, x, y, scale, duration })`. Each client verifies `canvas.scene?.id === sceneId` before calling `canvas.animatePan(...)`.

### 3.2 Interaction with Local `aeris-smooth-camera` (`0.0.13`)
Inspected from `../aeris-smooth-camera/main.bundle.js`:
- **Compatibility:** Manifest declares `"minimum": "12"`, `"verified": "13"` (not verified for v14).
- **Behavior:**
  - Replaces `canvas.tokens._onDragRightMove` and `canvas._onMouseWheel` with exponential-damping PIXI ticker loops.
  - Wraps `canvas.pan` on `ready`: any call without `{ __aerisInternal: true }` automatically invokes `killCustomPan()` (cancelling right-drag pan).
  - Exposes `globalThis.aerisSmoothCamera = { killCustomPan, killCustomWheel }`.
- **Conflict & mitigation:** `canvas.animatePan` calls `canvas.pan` on each frame, so `killCustomPan()` triggers automatically. However, `killCustomWheel()` is **not** cancelled by `canvas.pan` — an in-progress scroll-wheel zoom ticker can fight `canvas.animatePan` on `scale`. Calling:
  ```js
  globalThis.aerisSmoothCamera?.killCustomPan?.();
  globalThis.aerisSmoothCamera?.killCustomWheel?.();
  ```
  immediately before `canvas.animatePan(...)` cleanly prevents ticker contention.

### 3.3 Interaction with Local `aeris-cinematic-view` (`v13.0.4`)
Inspected from `../aeris-cinematic-view/main.bundle.js` and `docs/api/*.md`:
- **Compatibility:** Manifest declares `"minimum": "13"`, `"verified": "13"` (not verified for v14); requires `aeris-core` and `socketlib`.
- **Critical Conflict (`CanvasAnimation.animate` monkey-patch):**
  - On `init`, `aeris-cinematic-view` wraps `foundry.canvas.animation.CanvasAnimation.animate`:
    ```js
    if (options.name === "canvas.animatePan" && window.__customTarget) {
      return Promise.resolve();
    }
    ```
  - Whenever `aeris-cinematic-view` is actively running a ticker pan (`panToTargetLerpViaTicker`, `panToFitPositions`, `panToTargetScaleViaTicker`, or its `Hooks.on("updateToken")` auto-pan), `window.__customTarget` is set until the lerp completes or the user triggers `pointerdown` / `wheel` on `canvas.stage`.
  - **Consequence:** Any `canvas.animatePan(...)` call (which passes `name: "canvas.animatePan"` internally) is **silently swallowed** while `window.__customTarget` is truthy. Furthermore, if a Stage activation updates token `x`/`y` (e.g., resizing/re-centering a token) without `{ panCamera: false }` in `TokenDocument.update` options, `aeris-cinematic-view`'s `updateToken` hook may immediately start a competing `panToFitPositions` lerp.
- **Public API (`globalThis.aerisCinema`):** Exposes `panToFitPositions`, `panToFitPositionsForEveryone` (via `socketlib.executeForEveryone`), `panToTargetLerpViaTicker`, `panToTargetScaleViaTicker`, `panCameraAroundToken`, and `panKeepEventViewportPosition`. Note that `aerisCinema` does **not** expose a public cancel/kill method for its active ticker (`p()` is internal, bound only to `canvas.stage` `pointerdown`/`wheel`).
- **Mitigation:**
  1. When updating token documents during a transformation, pass `{ panCamera: false }` if you want to suppress `aeris-cinematic-view`'s automatic `updateToken` pan so it does not hijack the stage's Transition Choreography camera pan.
  2. When `globalThis.aerisCinema` is active and `window.__customTarget` is set (or if using `aerisCinema` directly), note that `canvas.animatePan` will be suppressed unless `aerisCinema.panToTargetLerpViaTicker({ x, y, scale })` is used as a fallback or `canvas.animatePan` is invoked when no Aeris lerp is active.

---

## 4. Summary Checklist for Implementation
1. **Manifest (`module.json`):** Set `"socket": true`; declare `"socketlib"` in `relationships.requires` (if using `socketlib` directly for camera sync / fallback audio) and `"sequencer"` as optional (`recommends`) or `requires` depending on module design.
2. **Sequencer (`4.0.2–4.3.x` for v14):** Use `.effect().file(...)`, `.atLocation(token)` / `.attachTo(token)`, `.scaleToObject(multiplier, { considerTokenScale: true })`, `.belowTokens(true|false)`, `.aboveLighting(true)`, and `.persist()` + `.name(...)` (ending via `Sequencer.EffectManager.endEffects(...)`). Prefer `.webm` (VP8 with alpha) over `.gif`/animated `.webp`. Use `.sound()` for sequence-synced audio or `foundry.audio.AudioHelper.play(..., true)` as native fallback.
3. **`socketlib` (`v1.1.4` for v14):** Register module and all handlers inside `Hooks.once("socketlib.ready")`; pass only plain JSON-serializable payloads (`sceneId`, `x`, `y`, `scale`, `duration`).
4. **Camera Sync:** Use `socket.executeForEveryone` -> `canvas.animatePan({ x, y, scale, duration })`, clearing `globalThis.aerisSmoothCamera` tickers first and accounting for `aeris-cinematic-view`'s `window.__customTarget` suppression and `updateToken` `panCamera: false` option.
