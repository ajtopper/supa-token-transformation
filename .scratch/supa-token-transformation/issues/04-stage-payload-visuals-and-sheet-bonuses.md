# Specify Stage payload: token/actor visual overrides, naming rules, and system-agnostic sheet bonuses

Type: grilling
Status: resolved
Blocked by: 01, 03

## Question

What exact configurable fields belong to each Stage of a Transformation Profile?
1. **Visuals**: Token image (`texture.src`), Actor avatar/portrait (`img`), optional token size/scale (`width`, `height`, `scale`), Dynamic Token Ring overrides?
2. **Naming**: Full name override vs prefix/suffix vs template pattern (and whether it renames the Token only, Actor too, or configurable)?
3. **System-agnostic sheet bonuses**: How should the GM author sheet bonuses in a system-agnostic way (Active Effect `changes` with key/mode/value, helper/common attribute suggestions, optional flat HP/resource heal or max delta, or optional custom macro/script callback)?

## Answer

1. **Visual Overrides (all optional per Stage; blank inherits `Base State`)**:
   - **Primary**: Token image (`TokenDocument#texture.src`) and Actor avatar/portrait (`Actor#img`).
   - **Optional / Advanced**: Token grid dimensions & scale (`width`, `height`, `texture.scaleX`, `texture.scaleY`) and Dynamic Token Ring (`ring.enabled`, `ring.colors.*`, `ring.effects`, `ring.subject.*`).
2. **Naming Rules**:
   - Configurable mode per Stage: `Keep Base State` | `Replace Full Name` | `Prefix / Suffix` (applied over the `Base State` name).
   - Applies to Token nameplate (`TokenDocument#name`) by default, with an optional per-Stage checkbox to also rename the Actor (`Actor#name`, respecting `actorLink`).
3. **System-Agnostic Sheet Bonuses & Transition Actions**:
   - **Managed Active Effects**: Inline rules creating Foundry v14 `ActiveEffect`s (`ActiveEffect#system.changes` with `key`, `mode`, `value`, `priority`), assisted by an attribute key autocomplete/picker inspected dynamically from the target Actor's `system` schema. Automatically removed when leaving the Stage or reverting to `Base State`.
   - **Linked Existing Active Effects**: Ability to toggle pre-existing Actor `ActiveEffect`s on/off for a given Stage (restoring their `Base State` `disabled` flag on reversion).
   - **Instant Resource/HP Transition Action (optional)**: System-agnostic path-based action executed on Stage activation (e.g., refill `value` to `max` or add a numeric delta on a chosen resource path like HP). One-shot during transition; not rolled back on reversion (though max-value Active Effect bonuses revert naturally).
   - **Per-Stage Macro Hook (optional)**: Optional existing `Macro` reference executed upon entering the Stage.
