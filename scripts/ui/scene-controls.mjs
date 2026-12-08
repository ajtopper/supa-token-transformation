import { TransformationManagerApp } from "./manager-app.mjs";

/**
 * Register the GM-only Scene Control button on controls.tokens.tools using V14 Record + onChange API.
 * @param {Record<string, object>} controls
 */
export function registerSceneControls(controls) {
  if (!controls || Array.isArray(controls) || !controls.tokens?.tools) return;

  controls.tokens.tools.supaTokenTransformation = {
    name: "supaTokenTransformation",
    title: "SUPA_TRANSFORM.Controls.OpenManager",
    icon: "fa-solid fa-wand-magic-sparkles",
    order: Object.keys(controls.tokens.tools).length + 1,
    button: true,
    visible: Boolean(globalThis.game?.user?.isGM),
    onChange: (_event, active) => {
      if (active === false) return;
      TransformationManagerApp.openForContext();
    }
  };
}
