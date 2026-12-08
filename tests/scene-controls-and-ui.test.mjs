import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock } from "./helpers/foundry-mock.mjs";
import { registerSceneControls } from "../scripts/ui/scene-controls.mjs";
import { TransformationManagerApp } from "../scripts/ui/manager-app.mjs";

test("Scene Controls uses v14 Record shape, matching tool.name, visible=isGM, and onChange without onClick", () => {
  setupFoundryMock({ isGM: true });
  const controls = { tokens: { name: "tokens", tools: {} } };
  registerSceneControls(controls);

  const tool = controls.tokens.tools.supaTokenTransformation;
  assert.ok(tool);
  assert.equal(tool.name, "supaTokenTransformation");
  assert.equal(tool.button, true);
  assert.equal(tool.visible, true);
  assert.equal(typeof tool.onChange, "function");
  assert.equal(tool.onClick, undefined);

  // Non-GM user should not see the tool
  setupFoundryMock({ isGM: false });
  const playerControls = { tokens: { name: "tokens", tools: {} } };
  registerSceneControls(playerControls);
  assert.equal(playerControls.tokens.tools.supaTokenTransformation.visible, false);
});

test("TransformationManagerApp obeys ApplicationV2 v14 form rules (contentTag='form', no tag='form')", () => {
  setupFoundryMock();
  const opts = TransformationManagerApp.DEFAULT_OPTIONS;
  assert.equal(opts.window?.contentTag, "form");
  assert.notEqual(opts.tag, "form", "Never set both tag='form' and window.contentTag='form' in v14");
  assert.ok(opts.classes.includes("supa-token-transformation"));
});
