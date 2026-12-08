# Decide edge cases, failure recovery, flag schema versioning, and profile import/export

Type: grilling
Status: resolved

## Question

Before locking the technical specification, how should the module handle:
1. **Failure & Edge Cases**:
   - Missing or broken media paths (token image, `.webm`/audio asset) during live combat — skip failed asset with GM toast warning vs abort transformation?
   - Missing/disabled required dependencies (`Sequencer` or `socketlib`) or older incompatible versions.
   - Deleting a Token or World Actor while transformed (orphan Sequencer effects/audio cleanup, linked Actor state cleanup).
2. **Schema Versioning & Portability**:
   - Flag schema version (`schemaVersion: 1`) on `Actor` and `TokenDocument` for safe future migrations.
   - Whether JSON export/import of `Transformation Profile`s (per Actor or bulk) belongs in v1.

## Answer

1. **Graceful Degradation (Combat-Safe)**:
   - Broken/missing media assets (`.webm`, audio, image) never abort a transformation: the remaining token, naming, and Active Effect mutations proceed while displaying a GM-only `ui.notifications.warn` toast.
   - If `Sequencer` or `socketlib` is disabled/unavailable, show a one-time GM warning on `ready` and degrade gracefully (skip Sequencer VFX / remote camera pan; use `foundry.audio.AudioHelper.play` fallback for transition SFX).
2. **Lifecycle Cleanup & Partial Rollback**:
   - `deleteToken` hook ends persistent Sequencer effects/ambient audio associated with that token (`Sequencer.EffectManager.endEffects({ object: token })` / `.tieToDocuments([tokenDoc])`).
   - For `actorLink: true`, `Base State` and `Active Stage` remain safely persisted on the World `Actor` even if scene tokens are deleted.
   - Stage transition performs best-effort rollback if a core Document mutation (`TokenDocument` / `ActiveEffect`) throws mid-transition.
3. **Schema Versioning & Portability**:
   - All Actor (`profiles`) and Token/Actor (`state`) flag payloads carry `schemaVersion: 1` to support future migrations.
   - v1 includes per-Profile **JSON Export / Import** and a **"Copy Profile to Another Actor"** action in the Manager UI.
