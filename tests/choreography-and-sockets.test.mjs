import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock, MockActor, MockTokenDocument } from "./helpers/foundry-mock.mjs";
import { createDefaultStage } from "../scripts/core/schema.mjs";
import { initSockets, broadcastCameraPan } from "../scripts/sockets.mjs";
import { createChoreographyAdapter, cleanupTokenChoreography } from "../scripts/core/choreography.mjs";

test("Sequencer burst, persistent aura, audio, and deleteToken cleanup execute with v4 API", async () => {
  const env = setupFoundryMock();
  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  const actor = new MockActor({ id: "boss-fx" });
  const tokenDoc = new MockTokenDocument({ id: "tok-fx" }, actor);
  env.mockScene.tokens.push(tokenDoc);
  const stage = createDefaultStage(1);
  stage.choreography.burst = {
    enabled: true,
    file: "fx/burst.webm",
    layer: "above",
    aboveLighting: true,
    scale: 1.8,
    swapDelayMs: 0
  };
  stage.choreography.aura = {
    enabled: true,
    file: "fx/aura.webm",
    layer: "below",
    aboveLighting: true,
    scale: 2.0
  };
  stage.choreography.audio = {
    sfxFile: "sfx/roar.ogg",
    sfxVolume: 0.75,
    sfxDelayMs: 0,
    ambientFile: "sfx/burn_loop.ogg",
    ambientVolume: 0.4
  };

  const adapter = createChoreographyAdapter();
  await adapter.playPreSwap({ tokenDoc, stage });
  await adapter.playPostSwap({ tokenDoc, stage });

  const allSections = env.sequencerCalls.flat();
  const burstSection = allSections.find((s) => s.kind === "effect" && !s.persist);
  const sfxSection = allSections.find((s) => s.kind === "sound" && !s.persist);
  const auraSection = allSections.find((s) => s.kind === "effect" && s.persist);
  const ambientSection = allSections.find((s) => s.kind === "sound" && s.persist);

  assert.ok(burstSection);
  assert.equal(burstSection.layer, "above");
  assert.equal(burstSection.locally, true);
  assert.deepEqual(burstSection.scaleOpts, { considerTokenScale: true });
  assert.ok(sfxSection);
  assert.ok(auraSection);
  assert.equal(auraSection.layer, "below");
  assert.ok(ambientSection);

  await cleanupTokenChoreography(tokenDoc);
  assert.ok(env.endedEffects.length >= 1);
});

test("choreography degrades gracefully when Sequencer is inactive", async () => {
  const env = setupFoundryMock();
  globalThis.game.modules.set("sequencer", { id: "sequencer", active: false });
  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  const actor = new MockActor({ id: "boss-deg" });
  const tokenDoc = new MockTokenDocument({ id: "tok-deg" }, actor);
  const stage = createDefaultStage(1);
  stage.choreography.burst = { enabled: true, file: "fx/burst.webm", layer: "above", aboveLighting: true, scale: 1.5, swapDelayMs: 0 };
  stage.choreography.audio.sfxFile = "sfx/roar.ogg";

  const adapter = createChoreographyAdapter();
  await adapter.playPreSwap({ tokenDoc, stage });
  assert.ok(env.socketCalls.some((c) => c.name === "playFallbackSound"));
});

test("camera choreography clears aerisSmoothCamera, respects audience & client opt-out, and returns", async () => {
  const env = setupFoundryMock();
  let wheelKilled = false;
  globalThis.aerisSmoothCamera = {
    killCustomPan: () => {},
    killCustomWheel: () => { wheelKilled = true; }
  };

  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  await broadcastCameraPan({
    sceneId: "scene-1",
    x: 600,
    y: 700,
    scale: 1.5,
    durationMs: 200,
    audience: "all",
    postBehavior: "return",
    returnDelayMs: 1
  });

  assert.equal(wheelKilled, true);
  assert.equal(env.panCalls.length, 2, "Should pan to token and then return to prior view");
  assert.equal(env.panCalls[0].x, 600);
  assert.equal(env.panCalls[1].x, 1000);

  // Players-only should skip GM client execution
  env.panCalls.length = 0;
  await broadcastCameraPan({
    sceneId: "scene-1",
    x: 600,
    y: 700,
    scale: 1.5,
    durationMs: 200,
    audience: "players_only",
    postBehavior: "stay",
    returnDelayMs: 0
  });
  assert.equal(env.panCalls.length, 0);
});

test("Transition SFX applies fadeOutAudio in Sequencer and Sound#fade in fallback mode when enabled", async () => {
  const env = setupFoundryMock();
  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  const actor = new MockActor({ id: "boss-fade" });
  const tokenDoc = new MockTokenDocument({ id: "tok-fade" }, actor);
  env.mockScene.tokens.push(tokenDoc);

  const stage = createDefaultStage(1);
  stage.choreography.audio.sfxFile = "sfx/roar.ogg";
  stage.choreography.audio.sfxVolume = 0.8;
  stage.choreography.audio.sfxFadeOut = true;
  stage.choreography.audio.sfxFadeOutMs = 1200;

  const adapter = createChoreographyAdapter();
  await adapter.playPreSwap({ tokenDoc, stage });

  const sfxSection = env.sequencerCalls.flat().find((s) => s.kind === "sound" && !s.persist);
  assert.ok(sfxSection);
  assert.equal(sfxSection.fadeOut?.duration, 1200);

  // When disabled, fadeOutAudio should not be scheduled
  env.sequencerCalls.length = 0;
  stage.choreography.audio.sfxFadeOut = false;
  await adapter.playPreSwap({ tokenDoc, stage });
  const noFadeSection = env.sequencerCalls.flat().find((s) => s.kind === "sound" && !s.persist);
  assert.equal(noFadeSection?.fadeOut, undefined);

  // Fallback mode (Sequencer inactive) fades Foundry Sound at end of track
  globalThis.game.modules.set("sequencer", { id: "sequencer", active: false });
  const fadeCalls = [];
  globalThis.foundry.audio.AudioHelper.play = async () => ({
    duration: 0.05,
    playing: true,
    fade: (vol, opts) => fadeCalls.push({ vol, opts })
  });

  stage.choreography.audio.sfxFadeOut = true;
  stage.choreography.audio.sfxFadeOutMs = 30;
  await adapter.playPreSwap({ tokenDoc, stage });
  await new Promise((resolve) => setTimeout(resolve, 60));

  assert.equal(fadeCalls.length, 1);
  assert.equal(fadeCalls[0].vol, 0);
  assert.equal(fadeCalls[0].opts.duration, 30);
});
