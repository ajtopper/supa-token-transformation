# Supa Token Transformation — Multi-Stage Boss & NPC Token Transformations for Foundry VTT v14

**Supa Token Transformation** is a free, open-source (MIT) **Foundry VTT v14** module built for **Game Masters (GMs)** to prepare and trigger **1-click multi-stage boss, villain, and NPC transformations** during live combat—without modal interruptions, manual token swapping, or system lock-in.

Whether you are running a **multi-phase boss fight**, a **mythic ascension**, a **werewolf/lycanthrope shapeshift**, or an **improvised mid-combat escalation**, each Transformation Profile stores up to **10 independent Stages**, applies visuals, names, system-agnostic `ActiveEffect`s, Sequencer VFX, audio, and optional camera choreography, and always preserves the original **Base State** for instant 1-click reversion.

---

## Demo

https://github.com/user-attachments/assets/517fb4ce-86ad-4d0b-addd-d45fac579160

*Fallback link (for offline/in-app viewers): [demo-supa-token-transformation.webm](demo/demo-supa-token-transformation.webm)*

---

## Why GMs Use Supa Token Transformation

- **Zero-Ceremony 1-Click Triggers in Combat:** Switch between **Base State** and **Stages 1–10** directly from the Manager Combat Strip, the **Token HUD** quick-transform popover, or **hotbar Macros**—with no confirmation popups breaking encounter momentum.
- **Non-Destructive & Always Reversible:** Captures the token's and actor's original **Base State** before the first transformation so you can jump to any Stage, step forward/backward, or revert cleanly at any time.
- **Built for Both Minions and Unique Bosses:**
  - **Unlinked Tokens (`actorLink: false`):** Transformations are isolated per placed token instance—multiple copies of the same monster transform independently.
  - **Linked Actors (`actorLink: true`):** Updates the World Actor and syncs linked tokens on the active scene (or across all scenes, configurable in module settings).
- **Resilient Under Fire:** Missing media paths, inactive optional dependencies, or deleted canvas tokens never stall combat—transformations degrade gracefully and clean up persistent Sequencer effects automatically on `deleteToken`.

---

## Key Features

### 1. GM Stage Console (`ApplicationV2`)
- **Scene Controls Integration:** Launch from the GM-only tool in `Tokens` Scene Controls, or via the optional shortcut button in the **Actor Sheet header**.
- **Context-Aware Opening:** Opens pre-focused on your currently selected token's Actor, or lets you search World Actors by name, filter by **All / With Profiles / Favorites**, and pin favorite Actors.
- **Multiple Profiles & Stages:** Create multiple named **Transformation Profiles** per Actor (3 Stages seeded by default, expandable up to **10 Stages**), with duplicate, reorder, copy-to-Actor, and JSON export/import support.

### 2. Visual, Size, Dynamic Token Ring & Name Overrides
- **Artwork & Grid:** Override token image (`texture.src`), Actor portrait (`img`), grid `width`/`height`, and `scaleX`/`scaleY`. Blank fields inherit from the Base State.
- **Dynamic Token Ring (Foundry v14):** Override ring enabled state, ring/background colors, ring effect flags, subject texture, and subject scale.
- **Flexible Naming Rules:** Choose **Keep Base State**, **Replace Full Name**, or **Prefix / Suffix** per Stage, with an option to rename only the token nameplate or also the underlying Actor.

### 3. System-Agnostic Sheet Bonuses & Transition Actions
- **Managed Active Effects (`ActiveEffect#system.changes`):** Add Foundry v14 Active Effect rules (`key`, `mode`, `value`, `priority`) with dynamic autocomplete inspected directly from your target Actor's live `system` schema.
- **Linked Active Effects:** Toggle existing Active Effects on the Actor per Stage and restore their Base State `disabled` flag upon reversion.
- **One-Shot Resource / HP Action:** Optionally refill a resource path to max (e.g., boss phase 2 HP) or apply a numeric delta on Stage entry.
- **Per-Stage Macro Hook:** Trigger an optional Macro when entering a specific Stage.

### 4. Transition Choreography (`Sequencer 4.x` + `socketlib`)
- **Burst & Persistent Aura VFX:** Play one-shot transition animations (above or below tokens, with configurable `swapDelayMs` so artwork swaps at the peak of the burst) and persistent loop auras until leaving the Stage.
- **Transition SFX & Ambient Loop Audio:** Play one-shot sound effects (with delay, max duration trim, and fade-out) and looping ambient tracks synchronized across connected clients, with native Foundry audio fallback if Sequencer is inactive.
- **Optional Synchronized Camera Pan/Zoom:** Smoothly focus GM and/or player cameras onto the transforming token, with configurable duration, zoom scale, audience (`All` or `Players Only`), and stay/return behavior.

### 5. Macros, Compendium & Portability
- **Built-in Macro Compendium (`packs/transformation-macros`):** Ready-to-use generic macros (`Next Stage`, `Previous Stage`, `Revert to Base State`, `Stage Picker`, `Activate Stage 1–3`) for selected canvas tokens.
- **1-Click World Macro Generator:** Generate a dedicated single-profile selector macro or individual per-Stage macros in a configurable Macro folder, automatically synced when you rename or edit Stages.
- **Portability:** Export and import `Transformation Profile`s as JSON (`schemaVersion: 1`) to share or reuse across worlds.

### 6. Bilingual & Accessible
- **100% Localized:** Full English (`en`) and Brazilian Portuguese (`pt-BR`) support.
- **Client Accessibility & Comfort Opt-Outs:** Individual players and GMs can disable camera choreography (`disableCameraChoreography`), disable visual VFX (`disableVisualVfx`), or adjust SFX volume (`sfxVolumeMultiplier`) in client settings.

---

## Supported RPG Systems (System-Agnostic)

Supa Token Transformation works with **any Foundry VTT v14 game system** by dynamically inspecting `Actor#system` paths and applying standard Foundry v14 `ActiveEffect#system.changes`. Verified quick-pick schema references are included for:

| System | Resource / HP Paths | Verified Schema Guide |
| --- | --- | --- |
| **D&D 5e (`dnd5e`)** | `system.attributes.hp.value` / `max` | [docs/schemas/dnd5e.md](docs/schemas/dnd5e.md) |
| **Pathfinder 2e (`pf2e`)** | `system.attributes.hp.value` / `max` | [docs/schemas/pf2e.md](docs/schemas/pf2e.md) |
| **Tormenta20 (`tormenta20`)** | `system.attributes.pv.value` / `max` | [docs/schemas/tormenta20.md](docs/schemas/tormenta20.md) |
| **Any Foundry v14 System** | Dynamic `Actor.system` autocomplete | Automatic runtime inspection |

---

## Installation (Foundry VTT v14)

### Prerequisites
Install and enable these required modules in your Foundry VTT v14 world:
1. **Sequencer** (`>= 4.0.2`)
2. **socketlib** (`>= 1.1.4`)

### Install via Manifest URL
1. In Foundry VTT, go to **Add-on Modules** → **Install Module**.
2. Paste the Manifest URL at the bottom:
   ```text
   https://github.com/ajtopper/supa-token-transformation/releases/latest/download/module.json
   ```
3. Click **Install**, enable **Supa Token Transformation** in **Manage Modules**, and restart/reload the world so socket registration takes effect.

---

## Quick Start for GMs

1. Select a boss or NPC token on the canvas (or open **Tokens** Scene Controls → **Supa Token Transformation**).
2. Click **+ New Profile** to create a Transformation Profile (3 Stages are ready by default).
3. Configure Stage artwork, optional Dynamic Token Ring, naming, sheet bonuses (`ActiveEffect`s / HP action), and optional `Sequencer` VFX, audio, or camera zoom.
4. Click **Save Profile** — then trigger any Stage (`1..N`) or **Base** in 1 click from the Manager Combat Strip, the **Token HUD** button, or a **Macro**.

---

## Public Macro & Script API

GMs and macro authors can call the module API directly via `game.modules.get("supa-token-transformation").api`:

```js
const api = game.modules.get("supa-token-transformation")?.api;

// Activate Stage 2 on the controlled token (or resolved Actor/Token UUID)
await api?.activateStage({ actorUuid: actor.uuid, profileId: "...", stageIndex: 2 });

// Step forward or backward through the active profile's stages
await api?.nextStage({ tokenUuid: token.document.uuid });
await api?.previousStage({ tokenUuid: token.document.uuid });

// Revert token(s) cleanly back to Base State
await api?.revertToBase({ actorUuid: actor.uuid });

// Open the DialogV2 Stage Picker or the full Manager window
await api?.openStagePicker({ tokenUuid: token.document.uuid });
api?.openManager(actor);
```

---

## Frequently Asked Questions (FAQ)

### Does Supa Token Transformation work with D&D 5e, Pathfinder 2e, and Tormenta20?
Yes. It is **100% system-agnostic** for Foundry VTT v14. It inspects the target Actor's live `system` data schema to suggest attribute paths and applies standard `ActiveEffect#system.changes` rules, with built-in quick-pick presets for `dnd5e`, `pf2e`, and `tormenta20`.

### What happens if I transform an unlinked token vs. a linked Actor?
- **Unlinked tokens (`actorLink: false`):** Base State and Active Stage are stored on the `TokenDocument`, so each copy on the map transforms independently.
- **Linked Actors (`actorLink: true`):** Base State and Active Stage are stored on the World `Actor`, syncing linked tokens on the active scene (or across all scenes depending on the `linkedTokenSyncScope` setting).

### Can I revert a transformed token back to its exact original appearance and stats?
Yes. Before applying the first Stage, the module snapshots the **Base State** (token artwork, portrait, dimensions, Dynamic Token Ring, name, and linked Active Effect states). Clicking **Base** reverts the token and removes any managed transformation Active Effects.

### What happens if Sequencer, socketlib, or a media file fails mid-combat?
The transformation still completes cleanly. Token visuals, names, and sheet bonuses apply normally, fallback native Foundry audio plays when possible, and a non-blocking warning is shown only to the GM.

### Can players trigger transformations or disable camera zoom?
Authoring and triggering transformations are **GM-only**. Connected players only experience the canvas transformation, VFX, audio, and optional camera zoom—and any player can opt out of camera takeover or visual VFX individually in **Module Settings** (`disableCameraChoreography`, `disableVisualVfx`, `sfxVolumeMultiplier`).

### Is Supa Token Transformation free and open source?
Yes. It is licensed under the **MIT License** with no paywalls, DRM, or `"protected"` packaging.

---

## Development

```bash
npm install
npm run build
npm test
npm run package
```

## Changelog & License

- [Changelog](CHANGELOG.md)
- [MIT License](LICENSE.txt)
