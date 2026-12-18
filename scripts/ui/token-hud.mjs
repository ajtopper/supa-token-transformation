import { MODULE_ID, SETTINGS, THEMES } from "../constants.mjs";
import { format, localize } from "../localization.mjs";
import { getSetting } from "../settings.mjs";
import { renderTemplateHtml } from "./template-helper.mjs";
import { getActorProfiles, getRuntimeState } from "../core/state-store.mjs";
import { createChoreographyAdapter } from "../core/choreography.mjs";
import { activateStage, revertToBase } from "../core/transformer.mjs";

/**
 * Inject optional 1-click transformation button + stage popover onto Foundry Token HUD.
 * @param {object} hud
 * @param {HTMLElement|object} html
 */
export async function handleRenderTokenHUD(hud, html) {
  if (!globalThis.game?.user?.isGM) return;
  if (!getSetting(SETTINGS.ENABLE_TOKEN_HUD_BUTTON, true)) return;

  const root = Array.isArray(html) || (html && 0 in html) ? html[0] : html;
  if (!root?.querySelector) return;

  const tokenDoc = hud?.object?.document;
  if (!tokenDoc) return;

  const profiles = getActorProfiles(tokenDoc);
  if (profiles.length === 0) return;

  const rightCol = root.querySelector(".col.right") ?? root.querySelector(".col.left");
  if (!rightCol || rightCol.querySelector(".supa-token-hud-wrapper")) return;

  const runtime = getRuntimeState(tokenDoc);
  const themeName = getSetting(SETTINGS.THEME, THEMES.OBSIDIAN);

  const templateData = {
    moduleId: MODULE_ID,
    themeName,
    hasActiveStage: Boolean(runtime?.activeStage),
    profiles: profiles.map((p) => ({
      id: p.id,
      name: p.name,
      stages: (p.stages ?? []).map((s) => ({
        index: s.index,
        label: s.label,
        isActive: runtime?.activeStage?.profileId === p.id && runtime?.activeStage?.stageIndex === s.index
      }))
    }))
  };

  const renderedHtml = await renderTemplateHtml(
    `modules/${MODULE_ID}/templates/token-hud-popover.hbs`,
    templateData
  );

  const wrapper = document.createElement("div");
  wrapper.className = "control-icon supa-token-hud-wrapper";
  wrapper.setAttribute("data-tooltip", localize("SUPA_TRANSFORM.HUD.ToggleTitle"));
  wrapper.setAttribute("aria-label", localize("SUPA_TRANSFORM.HUD.ToggleTitle"));
  wrapper.innerHTML = renderedHtml;

  const toggleBtn = wrapper.querySelector('[data-action="toggle-hud-popover"]');
  const popover = wrapper.querySelector(".supa-token-hud-popover");
  const setOpen = (isOpen) => {
    popover?.classList.remove("supa-hud-flip-left");
    popover?.classList.toggle("hidden", !isOpen);
    toggleBtn?.setAttribute("aria-expanded", String(isOpen));
    if (isOpen && popover?.getBoundingClientRect && globalThis.window?.innerWidth) {
      const rect = popover.getBoundingClientRect();
      if (rect.right > globalThis.window.innerWidth - 12) {
        popover.classList.add("supa-hud-flip-left");
      }
    }
  };

  toggleBtn?.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const willOpen = popover?.classList.contains("hidden");
    setOpen(Boolean(willOpen));
  });

  wrapper.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") setOpen(false);
  });

  const choreographyAdapter = createChoreographyAdapter();
  wrapper.querySelectorAll('[data-action="hud-activate-stage"]').forEach((btn) => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const profileId = btn.dataset.profileId;
      const stageIndex = Number(btn.dataset.stageIndex);
      await activateStage({ tokenDoc, profileId, stageIndex, choreographyAdapter });
      setOpen(false);
    });
  });

  wrapper.querySelector('[data-action="hud-revert-base"]')?.addEventListener("click", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    await revertToBase({ tokenDoc, choreographyAdapter });
    setOpen(false);
  });

  rightCol.appendChild(wrapper);
}
