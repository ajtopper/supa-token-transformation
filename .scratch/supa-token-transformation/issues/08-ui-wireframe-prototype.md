# Prototype the Manager window and Quick-Transform HUD layout

Type: prototype
Status: resolved
Blocked by: 04, 05, 07

## Question

Create a lightweight interactive HTML/CSS (or Markdown + layout) wireframe prototype of:
1. The Actor Search & Transformation Profile Editor (showing Stages 1..3 default, adding up to 10, image/avatar pickers, name prefix/suffix, Active Effects bonus list, GIF/WebP layer + sound + camera toggle).
2. The one-click live combat activation surface (Token HUD / Quick Transform panel).

Use this prototype to validate layout ergonomics, visual hierarchy, and information density with the user before locking the UI section of the PRD.

## Answer

**Winner:** **Variant A — Split Search + Top Combat Strip + Tabbed Stage Editor** (see [ui-layout-prototype.html](../prototypes/ui-layout-prototype.html), `?variant=A`).

**Validated UI Structure for `ApplicationV2` Manager + Token HUD:**
1. **Left Sidebar (Actor Browser)**: Instant search input, `All` / `With Profiles` filter pills, and Actor cards showing folder, profile count, and an `Active Stage` badge when transformed. (Can collapse or pre-select the controlled Token's Actor on context-aware launch.)
2. **Top Sticky Combat Strip**: Displays the focused Actor, Profile selector pills (`+ New Profile` seeding 3 Stages), and 1-click live combat triggers (`[Base]`, `[1]`, `[2]`, `[3]...`, `▶ Next`), plus quick `Generate Macros` and `Compendium` actions in the header.
3. **Stage Selector + 3-Tab Editor**: Horizontal Stage pill bar (`Stage 1..N`, `+ Stage` up to 10) paired with 3 clean tabs so density stays manageable:
   - Tab 1: **Visuals & Name** (`texture.src`, `img`, size/scale, Dynamic Ring, name mode)
   - Tab 2: **Sheet Bonuses** (`ActiveEffect#system.changes` with Actor schema autocomplete, linked effects, optional Resource/HP transition action, Macro hook)
   - Tab 3: **Animation, Sound & Camera** (Sequencer burst/aura, audio SFX/ambient, camera choreography toggle & parameters)
4. **Token HUD Popover**: Compact 1-click `[Base] [1] [2] [3]...` bar anchored to the Token HUD button during live play.
