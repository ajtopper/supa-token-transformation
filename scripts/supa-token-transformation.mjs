import { MODULE_ID } from "./constants.mjs";
import { localize, log } from "./localization.mjs";
import { registerModuleSettings, injectSettingsGroupHeaders } from "./settings.mjs";
import { initSockets } from "./sockets.mjs";
import { cleanupTokenChoreography } from "./core/choreography.mjs";
import { cancelPendingTransition } from "./core/transformer.mjs";
import { buildPublicApi } from "./core/macros.mjs";
import { registerSceneControls } from "./ui/scene-controls.mjs";
import { TransformationManagerApp } from "./ui/manager-app.mjs";
import { handleRenderTokenHUD } from "./ui/token-hud.mjs";
import { handleActorSheetHeaderControls, handleLegacyActorSheetHeaderButtons } from "./ui/actor-sheet-button.mjs";
import { PatreonWelcomeBadge, maybeShowPatreonWelcomeBadge } from "./ui/patreon-badge.mjs";

function applyThemeToOpenWindows(themeName) {
  for (const appId of [TransformationManagerApp.APP_ID, PatreonWelcomeBadge.APP_ID]) {
    const app = globalThis.foundry?.applications?.instances?.get?.(appId);
    const root = app?.element?.querySelector?.(`.${MODULE_ID}`);
    if (root) root.setAttribute("data-theme", themeName);
  }
}

Hooks.once("init", () => {
  log("Initializing module...");

  registerModuleSettings(applyThemeToOpenWindows);
  initSockets();

  const moduleEntry = globalThis.game?.modules?.get?.(MODULE_ID);
  if (moduleEntry) {
    moduleEntry.api = buildPublicApi({
      openManager: (actor) => TransformationManagerApp.openForActor(actor)
    });
  }

  Hooks.on("getSceneControlButtons", registerSceneControls);
  Hooks.on("renderSettingsConfig", injectSettingsGroupHeaders);
  Hooks.on("renderTokenHUD", handleRenderTokenHUD);
  Hooks.on("getHeaderControlsActorSheetV2", handleActorSheetHeaderControls);
  Hooks.on("getActorSheetHeaderButtons", handleLegacyActorSheetHeaderButtons);
  Hooks.on("deleteToken", (tokenDoc) => {
    cancelPendingTransition(tokenDoc?.id);
    cleanupTokenChoreography(tokenDoc);
  });
});

Hooks.once("ready", async () => {
  if (!globalThis.game?.user?.isGM) return;

  const seqActive = globalThis.game?.modules?.get?.("sequencer")?.active;
  const sockActive = globalThis.game?.modules?.get?.("socketlib")?.active;
  if (!seqActive || !sockActive) {
    log("Sequencer or socketlib is inactive; running in graceful degradation mode.", "warn");
    globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.DependenciesMissing"));
  }

  await maybeShowPatreonWelcomeBadge();
});
