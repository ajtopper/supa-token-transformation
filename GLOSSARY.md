# Supa Token Transformation

Canonical domain vocabulary for the **Supa Token Transformation** Foundry VTT module, which lets a GM prepare and trigger multi-stage boss and NPC transformations during live play.

## Language

**Transformation Profile**:
A GM-authored transformation configuration anchored to an Actor (which may hold multiple Profiles), containing an ordered sequence of independent Stages (`1..10`) that a Token of that Actor can enter during play.
_Avoid_: Transformation entity, preset, form, template

**Stage**:
A numbered transformation snapshot (`1` through `10`) within a Transformation Profile that replaces any prior Stage and defines the visual, naming, mechanical, and audiovisual changes applied over the Base State.
_Avoid_: Level, tier, phase, state

**Base State**:
The original appearance, name, and active effects of an Actor or Token captured prior to its first transformation, enabling clean reversion from any Stage.
_Avoid_: Stage 0, original form, default snapshot

**Active Stage**:
The currently applied Profile and Stage (`profileId`, `stageIndex`) on an unlinked Token instance or linked Actor, or none when in its Base State.
_Avoid_: Current form, active level

**Transition Choreography**:
The combined burst animation (GIF/WebP above or below the token), sound effect, and optional camera pan/zoom played for connected clients when a Stage is activated.
_Avoid_: Cutscene, VFX sequence, intro
