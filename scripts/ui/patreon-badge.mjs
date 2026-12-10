import { MODULE_ID, PATREON_URL, SETTINGS, THEMES } from "../constants.mjs";
import { getSetting } from "../settings.mjs";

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
 * Non-aggressive, one-time first-login invitation badge for Tales of Dan Patreon.
 */
export class PatreonWelcomeBadge extends HandlebarsApplicationMixin(ApplicationV2) {
  static APP_ID = "supa-patreon-welcome-badge";

  static DEFAULT_OPTIONS = {
    id: PatreonWelcomeBadge.APP_ID,
    classes: [MODULE_ID, "themed", "supa-patreon-badge-app"],
    window: {
      frame: false,
      positioned: false
    },
    actions: {
      dismiss: PatreonWelcomeBadge.#onDismiss,
      visit: PatreonWelcomeBadge.#onVisit
    }
  };

  static PARTS = {
    badge: {
      template: `modules/${MODULE_ID}/templates/patreon-welcome-badge.hbs`
    }
  };

  async _prepareContext() {
    return {
      moduleId: MODULE_ID,
      themeName: getSetting(SETTINGS.THEME, THEMES.OBSIDIAN),
      patreonUrl: PATREON_URL
    };
  }

  _onRender() {
    const root = this.element;
    if (!root?.addEventListener) return;
    root.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") this.close();
    });
  }

  static async #onDismiss() {
    await this.close();
  }

  static async #onVisit() {
    await this.close();
  }
}

/**
 * Show the non-blocking Patreon invitation badge strictly once on a GM's first module load at login.
 * Immediately persists patreonWelcomeSeen=true so subsequent logins never repeat it.
 * @returns {Promise<PatreonWelcomeBadge|null>}
 */
export async function maybeShowPatreonWelcomeBadge() {
  if (!globalThis.game?.user?.isGM) return null;
  if (getSetting(SETTINGS.PATREON_WELCOME_SEEN, false)) return null;

  await globalThis.game?.settings?.set?.(MODULE_ID, SETTINGS.PATREON_WELCOME_SEEN, true);
  const existing = globalThis.foundry?.applications?.instances?.get?.(PatreonWelcomeBadge.APP_ID);
  const badge = existing ?? new PatreonWelcomeBadge();
  await badge.render({ force: true });
  return badge;
}
