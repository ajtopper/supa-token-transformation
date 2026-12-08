# Specify GIF/WebP animation layering, audio playback, and optional camera zoom choreography

Type: grilling
Status: open
Blocked by: 02, 04

## Question

When a Stage is activated, how should the Transition Choreography (via Sequencer + socketlib) behave?
1. **Visual Animation (GIF/WebP/WebM)**: Layer choice (`belowTokens` vs `aboveTokens`), burst-only vs persistent looping aura while in that Stage, scale multiplier relative to token size, and timing offset relative to the token image swap (e.g., play burst -> swap image midway -> finish burst).
2. **Audio**: Per-stage transition sound effect, volume control, optional looping ambient audio, broadcast to all clients.
3. **Camera Choreography**: Opt-in toggle (per Stage or per Profile) for slow zoom-in/pan to the transforming token, configurable zoom level & pan duration, who receives the camera move (GM + Players vs Players only), and whether camera stays or eases back.
