# AGENTS.md — Supa Token Transformation

Guidance for AI coding agents working in this Foundry VTT v14 module repository (aligned with Tales of Dan Foundry V14 studio standards).

## Non-Negotiable Rules
1. **Git Governance:** NEVER run `git commit`, `git push`, `git rebase`, `git reset`, `git amend`, or tag creation. Leave staging and commits to the human reviewer.
2. **Foundry V14 Compatibility:**
   - Pin `compatibility.minimum` and `compatibility.verified` in `module.json` to `"14"`.
   - Never use legacy `onClick` on Scene Controls; use Record-based `controls.tokens.tools` with `onChange` (`tool.name === key`).
   - Use `ActiveEffect#system.changes` (Foundry v14 Active Effects V2 `#13740`), never legacy `ActiveEffect#changes`.
   - Use `window: { contentTag: "form" }` on `ApplicationV2` **without** setting `tag: "form"` in `DEFAULT_OPTIONS`.
   - Delete map keys in document flags via `foundry.data.operators.ForcedDeletion` (with `"-=key"` fallback only for mocks).
   - Resolve `FormDataExtended` via `foundry.applications?.ux?.FormDataExtended ?? foundry.applications?.fields?.FormDataExtended ?? globalThis.FormDataExtended`.
3. **CSS Isolation (Tailwind v4 + DaisyUI 5):**
   - Never import Tailwind `preflight.css`.
   - Scope DaisyUI to `.supa-token-transformation` with `themes: false` and `exclude: rootcolor, rootscrolllock, rootscrollgutter, scrollbar, toggle, tab`.
   - Always commit `styles/supa-token-transformation.css` and run `npm run build` after template/script class edits.
   - Always use Foundry native `data-tooltip="..."` (never DaisyUI `.tooltip[data-tip]`).
4. **TDD & Localization Parity:**
   - Follow Red -> Green -> Refactor using `node --test tests/*.test.mjs` and `tests/helpers/foundry-mock.mjs`.
   - Zero hardcoded UI strings; maintain 100% key parity between `lang/en.json` and `lang/pt-BR.json`.
5. **Free/Open Packaging:** This module is MIT-licensed and free; never add `"protected": true` or `--protected`.

## Validation Gate
Before concluding any task, run:
```powershell
npm run build
npm test
node "C:\Users\ajtop\OneDrive\Documents\CODE\tales-of-dan-foundry-skill\scripts\audit-module.mjs" .
```
