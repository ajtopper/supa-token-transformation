/**
 * Verified quick-pick system presets (sourced from local docs/schemas/*.md).
 */
const VERIFIED_SYSTEM_PRESETS = Object.freeze({
  dnd5e: {
    effectKeys: [
      "system.attributes.ac.bonus",
      "system.attributes.init.bonus",
      "system.rolls.attack.mwak.bonus",
      "system.rolls.damage.mwak.bonus",
      "system.attributes.movement.walk",
      "system.attributes.hp.bonuses.overall"
    ],
    resourceValuePath: "system.attributes.hp.value",
    resourceMaxPath: "system.attributes.hp.max"
  },
  pf2e: {
    effectKeys: [
      "system.attributes.ac.value",
      "system.attributes.speed.value",
      "system.perception.mod",
      "system.saves.fortitude.mod",
      "system.saves.reflex.mod",
      "system.saves.will.mod"
    ],
    resourceValuePath: "system.attributes.hp.value",
    resourceMaxPath: "system.attributes.hp.max"
  },
  tormenta20: {
    effectKeys: [
      "system.attributes.defesa.bonus",
      "system.attributes.defesa.outros",
      "system.attributes.defesa.base"
    ],
    resourceValuePath: "system.attributes.pv.value",
    resourceMaxPath: "system.attributes.pv.max"
  }
});

/**
 * Inspect an Actor's live `system` data schema and return sorted candidate attribute paths.
 * @param {object} actor
 * @returns {string[]}
 */
export function inspectActorAttributeKeys(actor) {
  const systemData = actor?.system;
  if (!systemData || typeof systemData !== "object") return [];

  const flatten = globalThis.foundry?.utils?.flattenObject;
  const flat = typeof flatten === "function" ? flatten(systemData) : {};
  const keys = new Set();

  for (const [subPath, val] of Object.entries(flat)) {
    if (typeof val === "number" || typeof val === "boolean") {
      keys.add(`system.${subPath}`);
    } else if (typeof val === "string" && (subPath.endsWith(".bonus") || subPath.endsWith(".formula") || /^-?\d+(\.\d+)?$/.test(val.trim()))) {
      keys.add(`system.${subPath}`);
    }
  }

  return [...keys].sort((a, b) => a.localeCompare(b));
}

/**
 * Return verified presets for the active game system (plus empty fallback for generic systems).
 * @param {string} [systemId]
 * @returns {{ effectKeys: string[], resourceValuePath: string, resourceMaxPath: string }}
 */
export function getSystemPresets(systemId = globalThis.game?.system?.id) {
  return VERIFIED_SYSTEM_PRESETS[systemId] ?? {
    effectKeys: [],
    resourceValuePath: "",
    resourceMaxPath: ""
  };
}
