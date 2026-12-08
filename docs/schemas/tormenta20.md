# Tormenta20 (`tormenta20`) Verified Actor Schema Paths

Verified directly against local `Data/systems/tormenta20` (`v1.6.7`) `system.json` and `templates/actor/parts/*.hbs`.

## Resource Paths (Transition Resource Action)
- **Pontos de Vida (PV)**: `system.attributes.pv.value` / `system.attributes.pv.max` (`primaryTokenAttribute: "attributes.pv"` in `system.json`)
- **PV Temporários**: `system.attributes.pv.temp`
- **Pontos de Mana (PM)**: `system.attributes.pm.value` / `system.attributes.pm.max` (`secondaryTokenAttribute: "attributes.pm"` in `system.json`)
- **PM Temporários**: `system.attributes.pm.temp`

## Common Active Effect / Attribute Paths
- **Defesa Bonus**: `system.attributes.defesa.bonus`
- **Defesa Outros / Base (NPC)**: `system.attributes.defesa.outros`, `system.attributes.defesa.base`
