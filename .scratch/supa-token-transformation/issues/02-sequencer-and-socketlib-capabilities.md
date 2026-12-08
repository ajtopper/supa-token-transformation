# Investigate Sequencer and socketlib capabilities and Foundry v14 compatibility

Type: research
Status: resolved

## Question

How do `Sequencer` and `socketlib` work in Foundry VTT v14 (inspecting local `../socketlib`, `../aeris-smooth-camera`, `../aeris-cinematic-view`, and official Sequencer / socketlib docs/repos)? Specifically:
1. What are the exact Sequencer APIs for playing GIF/WebP/WebM animations `belowTokens` vs `aboveTokens`, looping persistent effects vs one-shot bursts, scaling relative to a token, and playing audio (`.sound()` vs Foundry `AudioHelper`)?
2. What is the `socketlib` registration and broadcast pattern (`registerModule`, `executeForEveryone`, `executeAsGM`, `executeForAllGMs`)?
3. How should synchronized camera pan/zoom (`canvas.animatePan`) work across GM and Player clients via `socketlib`, and are there known compatibility considerations with `aeris-smooth-camera` or `aeris-cinematic-view`?
4. Are there any Foundry v14 compatibility caveats or version requirements for Sequencer and socketlib?

## Answer

See [02-sequencer-and-socketlib-capabilities.md](../research/02-sequencer-and-socketlib-capabilities.md) for primary-source citations and code patterns.

**Key facts:**
- Both **Sequencer** (`4.0.2–4.3.x`) and **socketlib** (`v1.1.4`) support Foundry VTT v14. Sequencer `4.0.0+` manages its own sockets natively and removes legacy `.from()`, `.noLoop()`, and `followRotation`.
- Sequencer `.effect()` supports `.belowTokens()`, `.aboveLighting()`, `.aboveInterface()`, `.scaleToObject(scale, { considerTokenScale })`, `.persist()`, and `Sequencer.EffectManager.endEffects()`, plus `.sound()` (with `foundry.audio.AudioHelper.play(data, socketOptions)` natively).
- **Critical media caveat**: `.webm` (VP8 with alpha) is the Foundry/Sequencer animation standard; Foundry's PIXI pipeline renders animated `.gif` and animated `.webp` statically (frame 0) unless external animation modules are installed.
- `socketlib` (`v1.1.4`) requires `"socket": true` in `module.json` and handler registration inside `Hooks.once("socketlib.ready")`, exposing `executeForEveryone` and `executeAsGM`.
- Sibling camera modules (`aeris-smooth-camera` and `aeris-cinematic-view`) interact with `canvas.animatePan` (`killCustomWheel()` / `window.__customTarget` / `{ panCamera: false }`).
