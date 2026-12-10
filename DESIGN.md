---
name: Supa Token Transformation
description: Scoped DaisyUI 5 + Tailwind v4 tactical console UI for Foundry VTT v14 multi-stage token transformations.
colors:
  solar-ember-amber: "oklch(76.5% 0.168 72)"
  solar-ember-ink: "oklch(18% 0.02 60)"
  arcane-cobalt: "oklch(64% 0.185 255)"
  arcane-cobalt-ink: "oklch(98% 0.01 255)"
  jade-catalyst: "oklch(72% 0.175 162)"
  jade-catalyst-ink: "oklch(16% 0.03 162)"
  obsidian-slate: "oklch(18.5% 0.014 260)"
  deep-ash: "oklch(22.5% 0.018 260)"
  graphite-hairline: "oklch(29.5% 0.022 260)"
  neutral-slate: "oklch(26% 0.018 260)"
  frost-ink: "oklch(91.5% 0.012 255)"
  signal-info: "oklch(68% 0.155 245)"
  signal-success: "oklch(68% 0.175 155)"
  signal-warning: "oklch(78% 0.165 78)"
  signal-error: "oklch(63% 0.21 25)"
typography:
  title:
    fontFamily: "inherit"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: "1.25rem"
  body:
    fontFamily: "inherit"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1rem"
  label:
    fontFamily: "inherit"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: "1rem"
  mono-numeric:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: "1rem"
rounded:
  checkbox: "0.25rem"
  selector: "0.375rem"
  field: "0.375rem"
  box: "0.5rem"
  pill: "9999px"
spacing:
  xs: "0.25rem"
  sm: "0.5rem"
  md: "0.625rem"
  lg: "0.75rem"
components:
  button-primary:
    backgroundColor: "{colors.solar-ember-amber}"
    textColor: "{colors.solar-ember-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.selector}"
    padding: "0.25rem 0.625rem"
  button-secondary:
    backgroundColor: "{colors.arcane-cobalt}"
    textColor: "{colors.arcane-cobalt-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.selector}"
    padding: "0.25rem 0.625rem"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.frost-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.selector}"
    padding: "0.25rem 0.5rem"
  input-field:
    backgroundColor: "{colors.obsidian-slate}"
    textColor: "{colors.frost-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0.25rem 0.5rem"
    height: "2rem"
  panel-surface:
    backgroundColor: "{colors.deep-ash}"
    textColor: "{colors.frost-ink}"
    rounded: "{rounded.box}"
    padding: "0.625rem"
  badge-pill:
    backgroundColor: "{colors.solar-ember-amber}"
    textColor: "{colors.solar-ember-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0.125rem 0.5rem"
---

# Design System: Supa Token Transformation

## Overview

**Creative North Star: "The GM's Stage Console"**

Built on **Tailwind CSS v4** (without Preflight) and **scoped DaisyUI 5** (`root: ".supa-token-transformation"`, `themes: false`), this design system delivers a tactical, restrained dark-tabletop interface engineered for live Foundry VTT v14 combat. Every surface prioritizes immediate scanability, crisp state legibility, and zero-ceremony 1-click triggers so a GM can orchestrate multi-stage boss transformations without losing encounter momentum.

Two dual DaisyUI themes ship out of the box—`obsidian` (cool obsidian slate default) and `parchment` (warm dark alternative)—while isolating Foundry's native sheets, Game Settings tabs, and Scene Controls from CSS bleed. No gratuitous glow halos, gradient text, or interrupting confirmation modals compete with the canvas.

**Key Characteristics:**
- Tactile, compact DaisyUI 5 controls (`btn-xs`, `btn-sm`, `input-sm`, `select-sm`) tuned for dense GM prep and combat speed.
- Restrained obsidian layering separated by hairline borders rather than heavy drop shadows.
- Progressive disclosure (`details.supa-disclosure`) keeping common token/avatar/naming controls visible while tucking optional size and Dynamic Ring fields neatly aside.
- Full Foundry VTT v14 CSS isolation (`exclude: rootcolor, rootscrolllock, rootscrollgutter, scrollbar, toggle, tab`).

## Colors

A cool obsidian neutral hierarchy keeps the console calm beside the map canvas, reserving warm amber strictly for primary actions and active transformation states, and cobalt for profile/editor selection.

### Primary
- **Solar Ember Amber** (`oklch(76.5% 0.168 72)` with **Solar Ember Ink** `oklch(18% 0.02 60)`): Reserved for the active `Stage` trigger, `"Next"` live combat CTA, dirty `"Save Profile"` button, and selected Actor highlight.

### Secondary
- **Arcane Cobalt** (`oklch(64% 0.185 255)` with **Arcane Cobalt Ink** `oklch(98% 0.01 255)`): Marks the currently selected `Transformation Profile` pill and the Stage currently open in the editor rail.

### Tertiary
- **Jade Catalyst** (`oklch(72% 0.175 162)` with **Jade Catalyst Ink** `oklch(16% 0.03 162)`): Supporting accent token available in the theme palette for positive state accents.

### Neutral
- **Obsidian Slate** (`oklch(18.5% 0.014 260)`): Base window and input background (`--color-base-100`).
- **Deep Ash** (`oklch(22.5% 0.018 260)`): Sidebar, sticky combat strip, and thumbnail frames (`--color-base-200`).
- **Graphite Hairline** (`oklch(29.5% 0.022 260)`): `1px` borders, dividers, and fieldset strokes (`--color-base-300`).
- **Neutral Slate** (`oklch(26% 0.018 260)`): Neutral control surface (`--color-neutral`).
- **Frost Ink** (`oklch(91.5% 0.012 255)`): Primary readable foreground across all dark surfaces (`--color-base-content`).

### Semantic
- **Signal Info** (`oklch(68% 0.155 245)`): Informational status cues.
- **Signal Success** (`oklch(68% 0.175 155)`): Confirmation and saved status indicators.
- **Signal Warning** (`oklch(78% 0.165 78)`): Non-blocking alerts (`.gif`/`.webp` PIXI static-frame caveat and unsaved-changes badge).
- **Signal Error** (`oklch(63% 0.21 25)`): Destructive profile/stage delete actions and rollback errors.

*Note on Secondary Theme (`parchment`):* Shifts neutral surfaces warmer (`hue 50`, `--noise: 1`) and softens primary amber to `oklch(83% 0.12 75)` while keeping identical semantic roles and >=4.5:1 contrast.

### Named Rules
**The Rare Amber Rule.** Solar Ember Amber marks only the live `Active Stage`, the primary combat `"Next"` action, or pending unsaved changes. Inactive buttons stay neutral or outlined so active combat state pops in a glance.

## Typography

**Display Font:** Inherited Foundry system sans (`inherit`)  
**Body Font:** Inherited Foundry system sans (`inherit`)  
**Label/Mono Font:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` (via `font-variant-numeric: tabular-nums` on `.supa-num` and numeric inputs)

**Character:** Familiar, utilitarian product typography inherited from Foundry VTT so GM controls feel native to the tabletop environment rather than a foreign web app.

### Hierarchy
- **Title** (`700`, `0.875rem` / `14px`, `1.25rem` line-height): Selected Actor name in the sticky Combat Strip and dialog headings.
- **Body** (`400` / `500`, `0.75rem` / `12px`, `1rem` line-height): Field labels, button text, empty-state copy (`44ch` max measure), and settings descriptions.
- **Label** (`600`, `0.6875rem` / `11px`, `1rem` line-height): Profile counts, target token indicator, and compact stage pills.
- **Mono-Numeric** (`600`, `0.75rem`, `tabular-nums`): Stage numbers (`1..10`), grid dimensions, delays (`ms`), and scale multipliers.

### Named Rules
**The Tabular Stage Rule.** All stage index pills, counts, and numeric inputs enforce `tabular-nums` so switching between single-digit (`1..9`) and `10` stages never shifts horizontal button rhythm.

## Layout

The `ApplicationV2` Manager (`920px × 660px` default, `max-height: calc(100vh - 6rem)`) uses a **Variant A** split master-detail architecture governed by `@container` queries (`grid-cols-1 @md:grid-cols-[256px_1fr]`) rather than viewport breakpoints:

- **Left Sidebar (`256px` on `@md`, collapsible top strip `max-h-[220px]` when narrow):** Search input, `All` / `With Profiles` segmented filter, folder/type selects, and scrollable Actor list (`scrollbar-width: thin`).
- **Right Workspace:**
  1. **Sticky Combat Strip (`shrink-0`):** Actor portrait, active state badge, target token badge, profile pills, and 1-click `[Base] [1..N] [Prev] [Next]` triggers.
  2. **Stage Rail & 3-Tab Switcher (`shrink-0`):** Horizontal Stage selector (`1..10`) paired with icon-anchored tabs (`Visuals & Name`, `Sheet Bonuses`, `Animation, Audio & Camera`).
  3. **Scrollable Tab Body (`flex-1 min-h-0 overflow-y-auto`):** Tight `0.5rem`–`0.75rem` grid gaps (`grid-cols-1 @sm:grid-cols-3`, `@sm:grid-cols-4`).
  4. **Sticky Footer (`shrink-0`):** Unsaved-changes badge + `"Discard"` action on the left, `"Save Profile"` on the right.

## Elevation & Depth

Surfaces follow a **layered-flat by default** model: depth comes from stepping between Obsidian Slate (`18.5%`), Deep Ash (`22.5%`), and `1px` Graphite Hairline (`29.5%`) borders rather than drop shadows. Only floating canvas overlays—specifically the **Token HUD Quick-Transform Popover**—lift off the canvas with ambient shadow (`shadow-xl`) and a `1px` amber-tinted border (`border-primary/50`).

### Named Rules
**The Flat-By-Default Rule.** Manager panels, fieldsets, and actor rows stay flat at rest with `1px` Graphite Hairline borders; shadows belong solely to floating overlays over the Foundry canvas.

## Shapes

Compact, consistent corner geometry scaled cleanly via DaisyUI tokens (`--border: 1px`):
- **Checkboxes (`0.25rem`):** Square with crisp `1.5px` border and centered `0.375rem` primary indicator dot (explicitly resetting `foundry2.css` `::before`/`::after` collisions).
- **Buttons, Selects & Inputs (`0.375rem`):** `32px` (`h-8`) small inputs and compact `btn-xs` / `btn-sm` controls.
- **Panels & Fieldsets (`0.5rem`):** `1px` bordered containers for Combat Strip, Stage sections, and Popover.
- **Status Badges & Actor Portraits (`9999px`):** Full pill badges (`Active Stage`, `Unsaved changes`) and circular `36px` Actor portrait in the Combat Strip (`32px` rounded-square thumbnails for Token Art).

## Components

Every component is built from **scoped DaisyUI 5** classes (`btn`, `input`, `select`, `checkbox`, `range`, `badge`, `alert`) inside `.supa-token-transformation`.

### Buttons
- **Shape:** `0.375rem` radius (`--radius-selector`), `150ms` ease transitions on background, border, color, and opacity.
- **Primary (`btn-primary`):** Solar Ember Amber (`oklch(76.5% 0.168 72)`) with Solar Ember Ink (`oklch(18% 0.02 60)`), used for active `Stage` pills, `"Next"`, and dirty `"Save Profile"`.
- **Secondary (`btn-secondary`):** Arcane Cobalt (`oklch(64% 0.185 255)`) with Arcane Cobalt Ink (`oklch(98% 0.01 255)`), marking the edited Profile/Stage pill.
- **Outline / Ghost (`btn-outline` / `btn-ghost`):** Transparent or `1px` bordered neutral buttons for secondary tools and icon-only triggers (all icon-only buttons carry explicit `aria-label` + Foundry native `data-tooltip`).
- **Focus:** `2px solid var(--color-primary)` with `2px` offset (`:focus-visible`).

### Inputs / Fields
- **Style:** Obsidian Slate (`oklch(18.5% 0.014 260)`) background, `1px` border, `0.375rem` radius (`--radius-field`), `2rem` height (`input-sm` / `select-sm`).
- **Scoped Resets:** Explicit `appearance: none` resets under `.supa-token-transformation` for `input[type="range"].range` and `input[type="checkbox"].checkbox` to prevent `foundry2.css` pseudo-element breakage.

### Badges & Status Pills
- **Style:** Full pill (`9999px`), `0.6875rem` bold text, `tabular-nums`. Variants indicate `Active Stage` (`badge-primary`), `Base` (`badge-ghost`), `Enabled` / `Off`, and `Unsaved changes` (`badge-warning`).

### Progressive Disclosures (`details.supa-disclosure`)
- **Behavior:** Collapsible `1px` bordered `0.5rem` boxes with rotating chevron (`150ms` `rotate(90deg)`), auto-opened when optional Grid Size or Dynamic Ring overrides are configured.

### Token HUD Popover (Signature Component)
- **Style:** Positioned beside the Token HUD right column (`left: calc(100% + 8px)`), `220px–280px` width, `0.5rem` radius, `shadow-xl`, `border-primary/50`, `Escape`-dismissible, housing `[Base State]` and `1-click Stage` pills per Profile.

## Do's and Don'ts

### Do:
- **Do** scope every Tailwind/DaisyUI rule inside `.supa-token-transformation` and set `data-theme="{{themeName}}"` on template roots.
- **Do** use Foundry's native `data-tooltip="..."` and pair every icon-only `<button>` with `aria-label="..."` and `<i aria-hidden="true">`.
- **Do** use `@container` container queries (`@sm:`, `@md:`) inside `.hbs` templates and keep `window: { contentTag: "form" }` without `tag: "form"` in `ApplicationV2`.
- **Do** recompile and commit `styles/supa-token-transformation.css` via `npm run build` after any template or CSS edit.

### Don't:
- **Don't** import Tailwind `preflight.css` or omit `rootcolor, rootscrolllock, rootscrollgutter, scrollbar, toggle, tab` from DaisyUI's `exclude` list.
- **Don't** use DaisyUI `.tooltip[data-tip]`, viewport breakpoints (`sm:`/`md:`/`lg:`/`xl:`), or arbitrary section numbers (`1. / 2. / 3.`) on non-sequential editor tabs.
- **Don't** render confirmation modals over live combat `Stage` activation or `Base State` reversion.
