# Design the Scene Controls Manager window and one-click live combat activation UX

Type: grilling
Status: resolved
Blocked by: 01, 03

## Question

What are the exact UI surfaces and GM workflows for creating and triggering transformations?
1. **Scene Controls Manager Window**: Clicking the Scene Controls button opens a window to search World Actors, see which Actors have Transformation Profiles, and create/edit Stages (3 by default, up to 10).
2. **One-click live combat activation**: How does the GM trigger a transformation in 1 click during a tense combat? (e.g., directly from the Scene Controls quick-selector / floating dock, from a Token HUD button on the selected token, from a compact "Transform Bar", or all of the above?)
3. How should the GM revert a token back to Base State or step backward/forward between Stages?

## Answer

1. **Scene Controls Manager Window (`ApplicationV2`)**:
   - Single smart window opened from `controls.tokens.tools.supaTokenTransformation` (GM-only).
   - **Context-aware launch**: If a Token is controlled on the canvas, opens pre-focused on that Token/Actor with 1-click Stage triggers + editor access. If no Token is controlled (or when switching to the Actor browser), displays a searchable/filterable list of World Actors (`All` | `With Profiles`, type/folder filter) for session prep or live improvisation.
   - **Stage authoring**: Creating a new `Transformation Profile` seeds 3 default Stages (`1..3`), expandable up to `10` (`+ Add Stage`, `Duplicate Stage`, `Remove Stage`), using Foundry's native `FilePicker` for media paths.
2. **One-Click Live Combat Activation Surfaces**:
   - **Token HUD Popover (optional module setting, default ON)**: Right-clicking any Token belonging to an Actor with Transformation Profiles shows a Token HUD button opening a compact 1-click Stage selector (`Base` / `Stage 1..N`, grouped by Profile if multiple exist).
   - **Manager Window**: Direct `[Base]` `[1]` `[2]` `[3]...` stage buttons + `Next Stage` action.
   - **Hotbar Macros** (covered in `06-macros-and-compendium-workflow.md`).
3. **Stage Navigation & Reversion**:
   - Instant, modal-free switching and reversion to `Base State` (no confirmation dialogs interrupting live combat), with clear badges indicating the `Active Stage`.
4. **Actor Sheet Header Button (optional module setting, default ON)**:
   - Discreet `"Transformations"` header button on GM-viewed Actor sheets opening the same Manager Window pre-focused on that Actor.
