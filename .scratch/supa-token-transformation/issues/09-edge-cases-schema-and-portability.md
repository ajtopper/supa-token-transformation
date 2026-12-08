# Decide edge cases, failure recovery, flag schema versioning, and profile import/export

Type: grilling
Status: open

## Question

Before locking the technical specification, how should the module handle:
1. **Failure & Edge Cases**:
   - Missing or broken media paths (token image, `.webm`/audio asset) during live combat — skip failed asset with GM toast warning vs abort transformation?
   - Missing/disabled required dependencies (`Sequencer` or `socketlib`) or older incompatible versions.
   - Deleting a Token or World Actor while transformed (orphan Sequencer effects/audio cleanup, linked Actor state cleanup).
2. **Schema Versioning & Portability**:
   - Flag schema version (`schemaVersion: 1`) on `Actor` and `TokenDocument` for safe future migrations.
   - Whether JSON export/import of `Transformation Profile`s (per Actor or bulk) belongs in v1.
