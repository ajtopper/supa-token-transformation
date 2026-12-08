# Pathfinder 2e (`pf2e`) Verified Actor Schema Paths

Verified directly against local `Data/systems/pf2e` (`v8.7.2`) and `hearthbound/docs/schemas/pf2e.md`.

## Resource & HP Paths (Transition Resource Action)
- **Primary HP**: `system.attributes.hp.value` / `system.attributes.hp.max` (`primaryTokenAttribute: "attributes.hp"` in `system.json`)
- **Temporary HP**: `system.attributes.hp.temp`

## Common Actor Attribute Paths
- **Armor Class**: `system.attributes.ac.value`
- **Land Speed**: `system.attributes.speed.value`
- **Perception Modifier**: `system.perception.mod`
- **Saves**: `system.saves.fortitude.mod`, `system.saves.reflex.mod`, `system.saves.will.mod`

> Note: PF2e also uses Rule Elements heavily on items/effects; direct numeric `ActiveEffect#system.changes` and dynamic `schema-inspector.mjs` paths remain available as system-agnostic overrides.
