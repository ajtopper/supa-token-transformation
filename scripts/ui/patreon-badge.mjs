import { MODULE_ID, PATREON_URL, SETTINGS, THEMES } from "../constants.mjs";
import { getSetting } from "../settings.mjs";
import { TransformationManagerApp } from "./manager-app.mjs";

const ApplicationV2 =
  globalThis.foundry?.applications?.api?.ApplicationV2
  ?? class {
    constructor() { this.rendered = false; }
    render() { this.rendered = true; return this; }
    close() { this.rendered = false; return this; }
  };
const HandlebarsApplicationMixin =
  globalThis.foundry?.applications?.api?.HandlebarsApplicationMixin ?? ((Base) => Base);

/**
 * Standard framed welcome screen shown to the GM at login until "Do not show again" is checked.
 */
export class PatreonWelcomeBadge extends HandlebarsApplicationMixin(ApplicationV2) {
  static APP_ID = "supa-patreon-welcome-badge";

  static DEFAULT_OPTIONS = {
    id: PatreonWelcomeBadge.APP_ID,
    classes: [MODULE_ID, "standard-form", "themed"],
    window: {
      title: "SUPA_TRANSFORM.Patreon.WindowTitle",
      icon: "fa-solid fa-wand-magic-sparkles",
      resizable: false
    },
    position: {
      width: 480
    },
    actions: {
      dismiss: PatreonWelcomeBadge.#onDismiss,
      visit: PatreonWelcomeBadge.#onVisit,
      openManager: PatreonWelcomeBadge.#onOpenManager
    }
  };

  static PARTS = {
    welcome: {
      template: `modules/${MODULE_ID}/templates/patreon-welcome-badge.hbs`
    }
  };

  async _prepareContext() {
    const showWelcome = getSetting(SETTINGS.SHOW_WELCOME_SCREEN, true);
    return {
      moduleId: MODULE_ID,
      themeName: getSetting(SETTINGS.THEME, THEMES.OBSIDIAN),
      patreonUrl: PATREON_URL,
      dontShowChecked: !showWelcome
    };
  }

  _onRender() {
    const checkbox = this.element?.querySelector?.("[data-welcome-dont-show]");
    if (!checkbox?.addEventListener) return;
    checkbox.addEventListener("change", (ev) => {
      const dontShow = Boolean(ev.target?.checked);
      globalThis.game?.settings?.set?.(MODULE_ID, SETTINGS.SHOW_WELCOME_SCREEN, !dontShow);
    });
  }

  async close(options = {}) {
    const dontShow = Boolean(this.element?.querySelector?.("[data-welcome-dont-show]")?.checked);
    if (dontShow) {
      await globalThis.game?.settings?.set?.(MODULE_ID, SETTINGS.SHOW_WELCOME_SCREEN, false);
    }
    return super.close(options);
  }

  static async #onDismiss() {
    await this.close();
  }

  static async #onVisit() {
    await this.close();
  }

  static async #onOpenManager() {
    await this.close();
    await TransformationManagerApp.openForActor?.();
  }
}

/**
 * Show the welcome screen for the GM when loading a world, unless "Do not show again" was enabled.
 * @returns {Promise<PatreonWelcomeBadge|null>}
 */
export async function maybeShowPatreonWelcomeBadge() {
  if (!globalThis.game?.user?.isGM) return null;
  if (!getSetting(SETTINGS.SHOW_WELCOME_SCREEN, true)) return null;

  const existing = globalThis.foundry?.applications?.instances?.get?.(PatreonWelcomeBadge.APP_ID);
  const welcome = existing ?? new PatreonWelcomeBadge();
  await welcome.render({ force: true });
  return welcome;
}
