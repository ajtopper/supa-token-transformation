import test from "node:test";
import assert from "node:assert/strict";
import { setupFoundryMock, MockActor, MockTokenDocument } from "./helpers/foundry-mock.mjs";
import { createDefaultProfile, createDefaultStage } from "../scripts/core/schema.mjs";
import { saveActorProfiles } from "../scripts/core/state-store.mjs";
import { activateStage, nextStage, revertToBase } from "../scripts/core/transformer.mjs";
import { initSockets, broadcastCameraPan } from "../scripts/sockets.mjs";
import {
  computeWaveformBarsFromChannelData,
  createChoreographyAdapter,
  cleanupTokenChoreography,
  formatDurationMs,
  isVideoMediaPath,
  probeAudioDurationMs,
  scheduleSoundPlaybackEnvelope
} from "../scripts/core/choreography.mjs";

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

test("Transition SFX enforces max duration cap (without looping past source duration) and applies fadeout on trimmed length", async () => {
  const env = setupFoundryMock();
  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  const actor = new MockActor({ id: "boss-trim" });
  const tokenDoc = new MockTokenDocument({ id: "tok-trim" }, actor);
  env.mockScene.tokens.push(tokenDoc);

  const stage = createDefaultStage(1);
  stage.choreography.audio.sfxFile = "sfx/long_roar.ogg";
  stage.choreography.audio.sfxVolume = 0.8;
  stage.choreography.audio.sfxMaxDurationEnabled = true;
  stage.choreography.audio.sfxStartMs = 0;
  stage.choreography.audio.sfxEndMs = 2500;
  stage.choreography.audio.sfxMaxDurationMs = 2500;
  stage.choreography.audio.sfxSourceDurationMs = 6000;
  stage.choreography.audio.sfxFadeOut = true;
  stage.choreography.audio.sfxFadeOutMs = 800;

  const adapter = createChoreographyAdapter();
  await adapter.playPreSwap({ tokenDoc, stage });

  const trimmedSection = env.sequencerCalls.flat().find((s) => s.kind === "sound" && !s.persist);
  assert.ok(trimmedSection);
  assert.deepEqual(trimmedSection.timeRange, [0, 2500]);
  assert.equal(trimmedSection.fadeOut?.duration, 800);

  // When In/Out markers define a mid-track slice, Sequencer receives exact timeRange [startMs, endMs]
  env.sequencerCalls.length = 0;
  stage.choreography.audio.sfxStartMs = 1500;
  stage.choreography.audio.sfxEndMs = 4000;
  stage.choreography.audio.sfxMaxDurationMs = 2500;
  await adapter.playPreSwap({ tokenDoc, stage });
  const slicedSection = env.sequencerCalls.flat().find((s) => s.kind === "sound" && !s.persist);
  assert.deepEqual(slicedSection.timeRange, [1500, 4000]);
  assert.equal(slicedSection.fadeOut?.duration, 800);

  // When Out marker exceeds source duration, cap to source duration so Sequencer never loops the sound
  env.sequencerCalls.length = 0;
  stage.choreography.audio.sfxStartMs = 1000;
  stage.choreography.audio.sfxEndMs = 9000;
  stage.choreography.audio.sfxMaxDurationMs = 8000;
  await adapter.playPreSwap({ tokenDoc, stage });
  const cappedSection = env.sequencerCalls.flat().find((s) => s.kind === "sound" && !s.persist);
  assert.deepEqual(cappedSection.timeRange, [1000, 6000]);

  // Fallback mode seeks to In offset via game.audio.play, triggers fade inside slice, and stops at Out
  globalThis.game.modules.set("sequencer", { id: "sequencer", active: false });
  const events = [];
  let capturedPlayOpts = null;
  globalThis.game.audio = {
    interface: { id: "interface-ctx" },
    play: async (_src, opts) => {
      capturedPlayOpts = opts;
      return {
        duration: 5.0,
        playing: true,
        fade: (vol, fOpts) => events.push({ kind: "fade", vol, opts: fOpts }),
        stop: () => events.push({ kind: "stop" })
      };
    }
  };

  stage.choreography.audio.sfxSourceDurationMs = 5000;
  stage.choreography.audio.sfxStartMs = 1200;
  stage.choreography.audio.sfxEndMs = 1250;
  stage.choreography.audio.sfxMaxDurationMs = 50;
  stage.choreography.audio.sfxFadeOut = true;
  stage.choreography.audio.sfxFadeOutMs = 25;
  await adapter.playPreSwap({ tokenDoc, stage });
  await new Promise((resolve) => setTimeout(resolve, 90));

  assert.equal(capturedPlayOpts?.offset, 1.2);
  const fadeEvt = events.find((e) => e.kind === "fade");
  const stopEvt = events.find((e) => e.kind === "stop");
  assert.ok(fadeEvt, "Expected fade to fire within trimmed In..Out slice");
  assert.equal(fadeEvt.opts.duration, 25);
  assert.ok(stopEvt, "Expected sound.stop() to enforce Out marker in fallback mode");
});

test("probeAudioDurationMs reads HTML5 audio metadata and formatDurationMs formats readouts", async () => {
  const prevAudio = globalThis.Audio;
  try {
    globalThis.Audio = class FakeAudio {
      set src(_val) {
        this.duration = 4.25;
        queueMicrotask(() => this.onloadedmetadata?.());
      }
    };
    const ms = await probeAudioDurationMs("sfx/test_probe.ogg");
    assert.equal(ms, 4250);
    assert.equal(formatDurationMs(ms), "4.25s (4250 ms)");
    assert.equal(formatDurationMs(null), "");
  } finally {
    globalThis.Audio = prevAudio;
  }
});

test("scheduleSoundPlaybackEnvelope handles trim + fade and returns cancel handle; isVideoMediaPath identifies video files", async () => {
  assert.equal(isVideoMediaPath("fx/aura.webm"), true);
  assert.equal(isVideoMediaPath("fx/burst.MP4?cache=1"), true);
  assert.equal(isVideoMediaPath("fx/spark.webp"), false);

  const events = [];
  const fakeSound = {
    duration: 4.0,
    playing: true,
    fade: (vol, opts) => events.push({ kind: "fade", vol, opts }),
    stop: () => events.push({ kind: "stop" })
  };

  const cancel = scheduleSoundPlaybackEnvelope(fakeSound, {
    volume: 0.6,
    maxDurationMs: 40,
    fadeOut: true,
    fadeOutMs: 20
  });
  // Cancelling immediately should prevent scheduled fade/stop timers from firing
  cancel();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(events.length, 0);
});

test("computeWaveformBarsFromChannelData downsamples and normalizes PCM peaks cleanly", () => {
  const samples = new Float32Array([0.1, -0.2, 0.5, -1.0, 0.25, 0.0, 0.8, -0.4]);
  const bars = computeWaveformBarsFromChannelData(samples, 4);
  assert.equal(bars.length, 4);
  assert.equal(bars[1], 100);
  assert.equal(bars[3], 80);
  assert.ok(bars.every((pct) => pct >= 12 && pct <= 100));
});

test("Advancing or reverting transformation interrupts previous stage burst, aura, SFX, and ambient before starting next", async () => {
  const env = setupFoundryMock();
  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  const actor = new MockActor({ id: "boss-adv" });
  const tokenDoc = new MockTokenDocument({ id: "tok-adv" }, actor);
  env.mockScene.tokens.push(tokenDoc);

  const profile = createDefaultProfile({ name: "Ascension", stageCount: 2 });
  profile.stages[0].choreography.burst = { enabled: true, file: "fx/burst1.webm", layer: "above", aboveLighting: true, scale: 1.5, swapDelayMs: 0 };
  profile.stages[0].choreography.aura = { enabled: true, file: "fx/aura1.webm", layer: "below", aboveLighting: true, scale: 1.5 };
  profile.stages[0].choreography.audio = { sfxFile: "sfx/roar1.ogg", sfxVolume: 0.8, sfxDelayMs: 0, ambientFile: "sfx/loop1.ogg", ambientVolume: 0.5 };

  profile.stages[1].choreography.burst = { enabled: true, file: "fx/burst2.webm", layer: "above", aboveLighting: true, scale: 1.8, swapDelayMs: 0 };
  profile.stages[1].choreography.audio = { sfxFile: "sfx/roar2.ogg", sfxVolume: 0.9, sfxDelayMs: 0, ambientFile: "", ambientVolume: 0.5 };

  await saveActorProfiles(actor, [profile]);

  const timeline = [];
  const baseAdapter = createChoreographyAdapter();
  const origEndEffects = globalThis.Sequencer.EffectManager.endEffects;
  const origEndSounds = globalThis.Sequencer.SoundManager.endSounds;
  globalThis.Sequencer.EffectManager.endEffects = async (q) => {
    timeline.push({ op: "endEffect", name: q?.name });
    return origEndEffects(q);
  };
  globalThis.Sequencer.SoundManager.endSounds = async (q) => {
    timeline.push({ op: "endSound", name: q?.name });
    return origEndSounds(q);
  };
  const trackedAdapter = {
    async playPreSwap(args) {
      timeline.push({ op: "playPreSwap", stage: args.stage.index });
      return baseAdapter.playPreSwap(args);
    },
    async endPersistent(args) {
      timeline.push({ op: "endPersistent" });
      return baseAdapter.endPersistent(args);
    },
    async playPostSwap(args) {
      timeline.push({ op: "playPostSwap", stage: args.stage.index });
      return baseAdapter.playPostSwap(args);
    }
  };

  await activateStage({ tokenDoc, profileId: profile.id, stageIndex: 1, choreographyAdapter: trackedAdapter });

  const s1Sections = env.sequencerCalls.flat();
  const s1Burst = s1Sections.find((s) => s.file === "fx/burst1.webm");
  const s1Sfx = s1Sections.find((s) => s.file === "sfx/roar1.ogg");
  const s1Aura = s1Sections.find((s) => s.file === "fx/aura1.webm");
  const s1Amb = s1Sections.find((s) => s.file === "sfx/loop1.ogg");
  assert.ok(s1Burst?.name, "Stage 1 burst effect must be named so advancing can interrupt it");
  assert.ok(s1Sfx?.name, "Stage 1 transition SFX must be named so advancing can interrupt it");
  assert.ok(s1Aura?.name);
  assert.ok(s1Amb?.name);
  assert.notEqual(s1Sfx.name, s1Amb.name, "Transition SFX and Ambient sound names must be distinct");

  // Advance to Stage 2 -> Stage 1 animations/sounds MUST be stopped BEFORE Stage 2 playPreSwap starts
  timeline.length = 0;
  env.endedEffects.length = 0;
  env.endedSounds.length = 0;

  await nextStage({ tokenDoc, profileId: profile.id, choreographyAdapter: trackedAdapter });

  const preSwapIdx = timeline.findIndex((e) => e.op === "playPreSwap" && e.stage === 2);
  assert.ok(preSwapIdx > 0, "Expected cleanup calls before Stage 2 playPreSwap");
  const endedEffectsBeforePreSwap = timeline.slice(0, preSwapIdx).filter((e) => e.op === "endEffect").map((e) => e.name);
  const endedSoundsBeforePreSwap = timeline.slice(0, preSwapIdx).filter((e) => e.op === "endSound").map((e) => e.name);

  assert.ok(endedEffectsBeforePreSwap.includes(s1Burst.name), "Must end previous stage burst before starting next stage");
  assert.ok(endedEffectsBeforePreSwap.includes(s1Aura.name), "Must end previous stage aura before starting next stage");
  assert.ok(endedSoundsBeforePreSwap.includes(s1Sfx.name), "Must end previous stage transition SFX before starting next stage");
  assert.ok(endedSoundsBeforePreSwap.includes(s1Amb.name), "Must end previous stage ambient audio before starting next stage");

  // Ensure Stage 2's newly started burst/SFX were NOT ended immediately after playPreSwap
  const postPreSwapEnds = timeline.slice(preSwapIdx + 1).filter((e) => e.op === "endEffect" || e.op === "endSound");
  assert.equal(postPreSwapEnds.length, 0, "Cleanup must not kill newly started Stage 2 burst/SFX");

  // Revert to base also interrupts any still-playing Stage 2 burst & SFX
  env.endedEffects.length = 0;
  env.endedSounds.length = 0;
  await revertToBase({ tokenDoc, choreographyAdapter: trackedAdapter });
  assert.ok(env.endedEffects.some((q) => q.name === s1Burst.name));
  assert.ok(env.endedSounds.some((q) => q.name === s1Sfx.name));
});

test("Fallback audio playback interrupts previous Sound and cancels pending delay timer when stage advances", async () => {
  const env = setupFoundryMock();
  globalThis.game.modules.set("sequencer", { id: "sequencer", active: false });
  initSockets();
  globalThis.Hooks.callAll("socketlib.ready");

  const actor = new MockActor({ id: "boss-fb-int" });
  const tokenDoc = new MockTokenDocument({ id: "tok-fb-int" }, actor);
  env.mockScene.tokens.push(tokenDoc);

  const profile = createDefaultProfile({ name: "Fallback Interrupt", stageCount: 2 });
  profile.stages[0].choreography.audio = { sfxFile: "sfx/long1.ogg", sfxVolume: 0.8, sfxDelayMs: 0, sfxFadeOut: true, sfxFadeOutMs: 15 };
  profile.stages[1].choreography.audio = { sfxFile: "sfx/short2.ogg", sfxVolume: 0.8, sfxDelayMs: 40 };
  await saveActorProfiles(actor, [profile]);

  const stopLog = [];
  const playLog = [];
  globalThis.foundry.audio.AudioHelper.play = async ({ src }) => {
    playLog.push(src);
    const soundObj = {
      src,
      duration: 5.0,
      playing: true,
      fade: () => {},
      stop: () => {
        soundObj.playing = false;
        stopLog.push(src);
      }
    };
    return soundObj;
  };

  const adapter = createChoreographyAdapter();
  await activateStage({ tokenDoc, profileId: profile.id, stageIndex: 1, choreographyAdapter: adapter });
  assert.deepEqual(playLog, ["sfx/long1.ogg"]);

  // Advance to Stage 2 (has 40ms delay): must immediately stop long1.ogg before short2.ogg starts
  await nextStage({ tokenDoc, profileId: profile.id, choreographyAdapter: adapter });
  assert.ok(stopLog.includes("sfx/long1.ogg"), "Must stop previous fallback sound immediately on stage advance");

  // Reverting to Base BEFORE Stage 2's 40ms delay fires must cancel its pending timer so short2.ogg never plays
  await revertToBase({ tokenDoc, choreographyAdapter: adapter });
  await new Promise((resolve) => setTimeout(resolve, 70));
  assert.equal(playLog.includes("sfx/short2.ogg"), false, "Pending delayed fallback SFX must be cancelled on revert");
});
