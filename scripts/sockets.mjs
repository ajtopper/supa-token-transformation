import { CAMERA_AUDIENCE, CAMERA_POST_BEHAVIOR, MODULE_ID, SETTINGS, SOCKET_EVENTS } from "./constants.mjs";
import { log } from "./localization.mjs";
import { getSetting } from "./settings.mjs";

let moduleSocket = null;

async function handleRemoteCameraPan(payload) {
  if (!payload || globalThis.canvas?.scene?.id !== payload.sceneId) return;
  if (getSetting(SETTINGS.DISABLE_CAMERA_CHOREOGRAPHY, false)) return;
  if (typeof globalThis.canvas?.animatePan !== "function") return;

  const priorView = {
    x: globalThis.canvas?.stage?.pivot?.x ?? globalThis.canvas?.scene?._viewPosition?.x ?? payload.x,
    y: globalThis.canvas?.stage?.pivot?.y ?? globalThis.canvas?.scene?._viewPosition?.y ?? payload.y,
    scale: globalThis.canvas?.stage?.scale?.x ?? globalThis.canvas?.scene?._viewPosition?.scale ?? 1
  };

  globalThis.aerisSmoothCamera?.killCustomPan?.();
  globalThis.aerisSmoothCamera?.killCustomWheel?.();

  await globalThis.canvas.animatePan({
    x: payload.x,
    y: payload.y,
    scale: payload.scale,
    duration: payload.durationMs
  });

  if (payload.postBehavior === CAMERA_POST_BEHAVIOR.RETURN) {
    if (payload.returnDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, payload.returnDelayMs));
    }
    globalThis.aerisSmoothCamera?.killCustomPan?.();
    globalThis.aerisSmoothCamera?.killCustomWheel?.();
    await globalThis.canvas.animatePan({
      x: priorView.x,
      y: priorView.y,
      scale: priorView.scale,
      duration: Math.max(400, Math.round(payload.durationMs * 0.8))
    });
  }
}

async function handleFallbackSound(payload) {
  if (!payload?.src) return;
  if (payload.sceneId && globalThis.canvas?.scene?.id !== payload.sceneId) return;

  const multiplier = Math.min(1, Math.max(0, Number(getSetting(SETTINGS.SFX_VOLUME_MULTIPLIER, 1.0))));
  const effectiveVolume = Math.min(1, Math.max(0, (Number(payload.volume) || 0.8) * multiplier));
  if (effectiveVolume <= 0) return;

  const AudioHelperClass = globalThis.foundry?.audio?.AudioHelper ?? globalThis.AudioHelper;
  if (typeof AudioHelperClass?.play === "function") {
    await AudioHelperClass.play(
      { src: payload.src, volume: effectiveVolume, loop: false, channel: "interface" },
      false
    );
  }
}

/**
 * Register socketlib integration during Hooks.once("socketlib.ready").
 */
export function initSockets() {
  globalThis.Hooks?.once?.("socketlib.ready", () => {
    const lib = globalThis.socketlib;
    if (!lib?.registerModule) return;
    moduleSocket = lib.registerModule(MODULE_ID);
    if (!moduleSocket) {
      log("socketlib.registerModule returned undefined (verify 'socket': true in module.json).", "warn");
      return;
    }
    moduleSocket.register(SOCKET_EVENTS.PAN_CAMERA, handleRemoteCameraPan);
    moduleSocket.register(SOCKET_EVENTS.PLAY_FALLBACK_SOUND, handleFallbackSound);
  });
}

/**
 * Check whether socketlib transport is ready and active.
 * @returns {boolean}
 */
export function isSocketReady() {
  return Boolean(moduleSocket && globalThis.game?.modules?.get?.("socketlib")?.active !== false);
}

/**
 * Broadcast a synchronized camera pan/zoom via socketlib.
 * @param {object} payload
 */
export async function broadcastCameraPan(payload) {
  if (!isSocketReady()) {
    await handleRemoteCameraPan(payload);
    return;
  }

  if (payload.audience === CAMERA_AUDIENCE.PLAYERS_ONLY) {
    const playerIds = (globalThis.game?.users ?? [])
      .filter((u) => u.active && !u.isGM)
      .map((u) => u.id);
    if (playerIds.length > 0) {
      await moduleSocket.executeForUsers(SOCKET_EVENTS.PAN_CAMERA, playerIds, payload);
    }
    return;
  }

  await moduleSocket.executeForEveryone(SOCKET_EVENTS.PAN_CAMERA, payload);
}

/**
 * Broadcast fallback audio playback when Sequencer is inactive.
 * @param {{ sceneId?: string, src: string, volume?: number }} payload
 */
export async function broadcastFallbackSound(payload) {
  if (!isSocketReady()) {
    await handleFallbackSound(payload);
    return;
  }
  await moduleSocket.executeForEveryone(SOCKET_EVENTS.PLAY_FALLBACK_SOUND, payload);
}
