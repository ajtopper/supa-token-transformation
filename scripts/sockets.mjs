import { CAMERA_AUDIENCE, CAMERA_POST_BEHAVIOR, CHOREOGRAPHY_LAYERS, MODULE_ID, SETTINGS, SOCKET_EVENTS } from "./constants.mjs";
import { getEffectiveAudioVolume, playLocalFoundrySound, scheduleSoundPlaybackEnvelope } from "./core/choreography.mjs";
import { log } from "./localization.mjs";
import { getSetting } from "./settings.mjs";

let moduleSocket = null;
const activeFallbackPlayback = new Map();

function stopFallbackSound(tokenId) {
  const key = tokenId || "__global__";
  const current = activeFallbackPlayback.get(key);
  if (!current) return;
  current.cancelled = true;
  if (current.delayTimer) {
    clearTimeout(current.delayTimer);
    current.delayTimer = null;
  }
  current.cancelEnvelope?.();
  current.cancelEnvelope = null;
  if (current.sound && current.sound.playing !== false && typeof current.sound.stop === "function") {
    current.sound.stop();
  }
  activeFallbackPlayback.delete(key);
}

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

  const tokenKey = payload.tokenId || "__global__";
  stopFallbackSound(tokenKey);

  const effectiveVolume = getEffectiveAudioVolume(payload.volume ?? 0.8);
  if (effectiveVolume <= 0) return;

  const entry = {
    cancelled: false,
    delayTimer: null,
    sound: null,
    cancelEnvelope: null
  };
  activeFallbackPlayback.set(tokenKey, entry);

  const playNow = async () => {
    if (entry.cancelled || activeFallbackPlayback.get(tokenKey) !== entry) return;
    const startMs = Math.max(0, Number(payload.startMs) || 0);
    const sound = await playLocalFoundrySound({
      src: payload.src,
      volume: effectiveVolume,
      loop: false,
      startMs
    });
    if (!sound) {
      if (activeFallbackPlayback.get(tokenKey) === entry) activeFallbackPlayback.delete(tokenKey);
      return;
    }
    if (entry.cancelled || activeFallbackPlayback.get(tokenKey) !== entry) {
      if (sound.playing !== false && typeof sound.stop === "function") sound.stop();
      return;
    }
    entry.sound = sound;
    entry.cancelEnvelope = scheduleSoundPlaybackEnvelope(sound, {
      volume: effectiveVolume,
      startMs,
      maxDurationMs: payload.maxDurationMs,
      fadeOut: Boolean(payload.fadeOut),
      fadeOutMs: payload.fadeOutMs,
      onEnded: () => {
        if (activeFallbackPlayback.get(tokenKey) === entry) {
          activeFallbackPlayback.delete(tokenKey);
        }
      }
    });
  };

  const delayMs = Math.max(0, Number(payload.delayMs) || 0);
  if (delayMs > 0) {
    entry.delayTimer = setTimeout(() => {
      entry.delayTimer = null;
      if (!entry.cancelled) void playNow();
    }, delayMs);
  } else {
    await playNow();
  }
}

async function handleLocalVisualVfx(payload) {
  if (!payload?.file || !payload?.tokenId) return;
  if (payload.sceneId && globalThis.canvas?.scene?.id !== payload.sceneId) return;
  if (getSetting(SETTINGS.DISABLE_VISUAL_VFX, false)) return;
  if (!globalThis.Sequence || globalThis.game?.modules?.get?.("sequencer")?.active === false) return;

  const tokenDoc = globalThis.canvas?.scene?.tokens?.find?.((t) => t.id === payload.tokenId)
    ?? globalThis.canvas?.tokens?.get?.(payload.tokenId)?.document;
  const token = tokenDoc?.object ?? globalThis.canvas?.tokens?.get?.(payload.tokenId);
  if (!token) return;

  const seq = new globalThis.Sequence();
  const eff = seq.effect()
    .file(payload.file)
    .attachTo(token)
    .scaleToObject(Number(payload.scale) || 1.5, { considerTokenScale: true })
    .belowTokens(payload.layer === CHOREOGRAPHY_LAYERS.BELOW)
    .aboveLighting(payload.aboveLighting !== false)
    .locally(true);

  if (payload.name) eff.name(payload.name);
  if (payload.persist) {
    eff.persist();
    if (tokenDoc) eff.tieToDocuments([tokenDoc]);
  }
  await seq.play();
}

async function handleEndVisualVfx(payload) {
  if (Array.isArray(payload?.tokenIds)) {
    for (const tokenId of payload.tokenIds) {
      stopFallbackSound(tokenId);
    }
  }
  if (!payload?.names?.length || !globalThis.Sequencer?.EffectManager) return;
  for (const name of payload.names) {
    await globalThis.Sequencer.EffectManager.endEffects({ name });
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
    moduleSocket.register(SOCKET_EVENTS.PLAY_VISUAL_VFX, handleLocalVisualVfx);
    moduleSocket.register(SOCKET_EVENTS.END_VISUAL_VFX, handleEndVisualVfx);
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

/**
 * Broadcast per-client Sequencer visual VFX so clients with disableVisualVfx=true can opt out locally.
 * @param {object} payload
 */
export async function broadcastVisualVfx(payload) {
  if (!isSocketReady()) {
    await handleLocalVisualVfx(payload);
    return;
  }
  await moduleSocket.executeForEveryone(SOCKET_EVENTS.PLAY_VISUAL_VFX, payload);
}

/**
 * End named persistent Sequencer effects across connected clients.
 * @param {string[]} names
 */
export async function broadcastEndVisualVfx(names = [], { tokenIds = [] } = {}) {
  const payload = { names, tokenIds };
  if (!isSocketReady()) {
    await handleEndVisualVfx(payload);
    return;
  }
  await moduleSocket.executeForEveryone(SOCKET_EVENTS.END_VISUAL_VFX, payload);
}
