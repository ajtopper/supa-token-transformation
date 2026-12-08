# Specify GIF/WebP animation layering, audio playback, and optional camera zoom choreography

Type: grilling
Status: resolved
Blocked by: 02, 04

## Question

When a Stage is activated, how should the Transition Choreography (via Sequencer + socketlib) behave?
1. **Visual Animation (GIF/WebP/WebM)**: Layer choice (`belowTokens` vs `aboveTokens`), burst-only vs persistent looping aura while in that Stage, scale multiplier relative to token size, and timing offset relative to the token image swap (e.g., play burst -> swap image midway -> finish burst).
2. **Audio**: Per-stage transition sound effect, volume control, optional looping ambient audio, broadcast to all clients.
3. **Camera Choreography**: Opt-in toggle (per Stage or per Profile) for slow zoom-in/pan to the transforming token, configurable zoom level & pan duration, who receives the camera move (GM + Players vs Players only), and whether camera stays or eases back.

## Answer

1. **Visual Animations (via Sequencer `4.x`)**:
   - Each Stage supports both an optional **Transition Burst** (one-shot effect with configurable `swapDelayMs` to swap Token/Actor visuals at peak burst) and an optional **Persistent Aura** (`.persist()` loop active until leaving the Stage or reverting to `Base State`, cleaned up via `Sequencer.EffectManager.endEffects`).
   - Configurable per effect: **Layer** (`aboveTokens` vs `belowTokens`, plus `.aboveLighting()` option), **Scale multiplier** (`.scaleToObject(scale, { considerTokenScale: true })`), and file/DB path.
   - **Media Guidance**: Recommend `.webm` (VP8/VP9 with alpha) in the UI; display a non-blocking hint/warning if `.gif` or `.webp` is selected, noting Foundry's native PIXI limitation (frame-0 static rendering without extra animation-control modules).
2. **Audio Playback**:
   - Per-Stage optional **Transition SFX** (one-shot) with volume (`0.0–1.0`) and optional delay, plus optional **Looping Stage Ambient Audio** (`.persist()`, stopped on Stage exit/reversion), broadcast to Scene clients via Sequencer `.sound()` (with `foundry.audio.AudioHelper.play` fallback when appropriate).
3. **Camera Choreography (via `socketlib` + `canvas.animatePan`)**:
   - Opt-in toggle per Stage (`"Animate Camera"`) with configurable **Duration (ms)**, **Target Zoom (`scale`)**, **Audience** (`All Scene Clients: GM + Players` | `Players Only`), and **Post-Animation Behavior** (`Stay on Token` | `Return to Previous View after pauseMs`), plus a global GM client setting to disable camera motion.
   - Technical safeguards from Research 02: pass `{ panCamera: false }` on `TokenDocument.update`, call `globalThis.aerisSmoothCamera?.killCustomPan/killCustomWheel?.()`, and handle `aeris-cinematic-view` `window.__customTarget` awareness.
