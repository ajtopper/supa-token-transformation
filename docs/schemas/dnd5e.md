# D&D 5e (`dnd5e`) Verified Actor Schema Paths

Verified directly against local `Data/systems/dnd5e` (`v6.1.2`, Foundry v14 compatible).

## Resource & HP Paths (Transition Resource Action)
- **Primary HP**: `system.attributes.hp.value` / `system.attributes.hp.max` (also `primaryTokenAttribute: "attributes.hp"` in `system.json`)
- **Temporary HP**: `system.attributes.hp.temp`, `system.attributes.hp.tempmax`

## Common Active Effect Keys (`ActiveEffect#system.changes`)
- **Armor Class Bonus**: `system.attributes.ac.bonus`
- **Initiative Bonus**: `system.attributes.init.bonus`
- **Melee Weapon Attack Bonus**: `system.rolls.attack.mwak.bonus` *(legacy `system.bonuses.mwak.attack` auto-migrated in `dnd5e.mjs`)*
- **Melee Weapon Damage Bonus**: `system.rolls.damage.mwak.bonus` *(legacy `system.bonuses.mwak.damage`)*
- **Movement Walk Speed**: `system.attributes.movement.walk`
- **Overall HP Max Bonus**: `system.attributes.hp.bonuses.overall`
