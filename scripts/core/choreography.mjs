import { CHOREOGRAPHY_LAYERS, SETTINGS } from "../constants.mjs";
import { format, log } from "../localization.mjs";
import { getSetting } from "../settings.mjs";
import {
  broadcastCameraPan,
  broadcastEndVisualVfx,
  broadcastFallbackSound,
  broadcastVisualVfx,
  isSocketReady
} from "../sockets.mjs";

function isSequencerActive() {
  return Boolean(
    globalThis.Sequence
    && globalThis.Sequencer?.EffectManager
    && globalThis.game?.modules?.get?.("sequencer")?.active !== false
  );
}

function warnMediaFailure(detail) {
  log(`Choreography degraded: ${detail}`, "warn");
  if (globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.(format("SUPA_TRANSFORM.Notifications.MediaWarning", { detail }));
  }
}

const audioDurationCache = new Map();

/**
 * Format an audio duration in milliseconds for UI readouts (e.g. "4.25s (4250 ms)").
 * @param {number|null|undefined} ms
 * @returns {string}
 */
export function formatDurationMs(ms) {
  const num = Number(ms);
  if (!Number.isFinite(num) || num <= 0) return "";
  const rounded = Math.round(num);
  return `${(rounded / 1000).toFixed(2)}s (${rounded} ms)`;
}

/**
 * Probe an audio file's duration in milliseconds via lightweight HTML5 audio metadata.
 * Results are cached per trimmed path; returns null when unavailable.
 * @param {string|null|undefined} src
 * @returns {Promise<number|null>}
 */
export async function probeAudioDurationMs(src) {
  const key = typeof src === "string" ? src.trim() : "";
  if (!key) return null;
  if (audioDurationCache.has(key)) return audioDurationCache.get(key);

  const AudioCtor = globalThis.Audio;
  const createEl = typeof AudioCtor === "function"
    ? () => new AudioCtor()
    : (globalThis.document?.createElement ? () => globalThis.document.createElement("audio") : null);
  if (!createEl) return null;

  const durationMs = await new Promise((resolve) => {
    let settled = false;
    let audio = null;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (audio) {
        audio.onloadedmetadata = null;
        audio.onerror = null;
        try { audio.src = ""; } catch { /* ignore cleanup error */ }
      }
      resolve(val);
    };
    const timer = setTimeout(() => finish(null), 4000);
    try {
      audio = createEl();
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        const secs = Number(audio.duration);
        finish(Number.isFinite(secs) && secs > 0 ? Math.round(secs * 1000) : null);
      };
      audio.onerror = () => finish(null);
      audio.src = key;
    } catch {
      finish(null);
    }
  });

  if (durationMs !== null) audioDurationCache.set(key, durationMs);
  return durationMs;
}

export function getEffectiveAudioVolume(baseVolume) {
  const multiplier = Math.min(1, Math.max(0, Number(getSetting(SETTINGS.SFX_VOLUME_MULTIPLIER, 1.0))));
  return Math.min(1, Math.max(0, (Number(baseVolume ?? 0.8)) * multiplier));
}

/**
 * Schedule optional fadeout and max-duration stop on a playing Foundry Sound instance.
 * Returns a cleanup callback that clears all pending timers.
 * @param {object} sound
 * @param {{ volume?: number, maxDurationMs?: number, fadeOut?: boolean, fadeOutMs?: number, onEnded?: () => void }} [options]
 * @returns {() => void}
 */
export function scheduleSoundPlaybackEnvelope(sound, {
  volume = 0.8,
  maxDurationMs = 0,
  fadeOut = false,
  fadeOutMs = 0,
  onEnded = null
} = {}) {
  const timers = [];
  const trackMs = Number.isFinite(sound?.duration) && sound.duration > 0 ? sound.duration * 1000 : 0;
  const limitMs = Math.max(0, Number(maxDurationMs) || 0);
  const effectiveTotalMs = (trackMs > 0 && limitMs > 0)
    ? Math.min(trackMs, limitMs)
    : (limitMs || trackMs);
  const targetFadeMs = fadeOut ? Math.max(0, Number(fadeOutMs) || 0) : 0;

  if (targetFadeMs > 0 && effectiveTotalMs > 0 && typeof sound?.fade === "function") {
    const actualFadeMs = Math.min(targetFadeMs, effectiveTotalMs);
    const waitMs = Math.max(0, effectiveTotalMs - actualFadeMs);
    timers.push(setTimeout(() => {
      if (sound.playing !== false) {
        sound.fade(0, { duration: actualFadeMs, from: volume });
      }
    }, waitMs));
  }

  if (limitMs > 0 && effectiveTotalMs > 0 && typeof sound?.stop === "function") {
    timers.push(setTimeout(() => {
      if (sound.playing !== false) {
        sound.stop();
      }
      onEnded?.();
    }, effectiveTotalMs));
  } else if (typeof onEnded === "function" && effectiveTotalMs > 0) {
    timers.push(setTimeout(() => {
      onEnded();
    }, effectiveTotalMs));
  }

  return () => {
    for (const id of timers) clearTimeout(id);
    timers.length = 0;
  };
}

/**
 * Check if a file path uses a browser-playable video extension (.webm, .mp4, .m4v, .ogv).
 * @param {string|null|undefined} filePath
 * @returns {boolean}
 */
export function isVideoMediaPath(filePath) {
  if (typeof filePath !== "string") return false;
  return /\.(webm|mp4|m4v|ogv)(\?.*)?$/i.test(filePath.trim());
}

/**
 * Resolve a raw path or Sequencer Database entry into a playable file URL when possible.
 * @param {string|null|undefined} src
 * @returns {string}
 */
export function resolvePreviewMediaPath(src) {
  const trimmed = typeof src === "string" ? src.trim() : "";
  if (!trimmed) return "";
  try {
    const db = globalThis.Sequencer?.Database;
    if (db?.entryExists?.(trimmed)) {
      const entry = db.getEntry(trimmed);
      const file = entry?.getFile?.() ?? entry?.file;
      if (typeof file === "string" && file.trim()) return file.trim();
      if (Array.isArray(file) && typeof file[0] === "string") return file[0].trim();
    }
  } catch {
    // Ignore DB lookup errors and fall back to raw path
  }
  return trimmed;
}

const getEffectiveVolume = getEffectiveAudioVolume;

function resolveCanvasToken(tokenDoc) {
  return tokenDoc?.object ?? globalThis.canvas?.tokens?.get?.(tokenDoc?.id) ?? null;
}

function auraEffectName(tokenId) {
  return `supa-transform-aura-${tokenId}`;
}

function ambientSoundName(tokenId) {
  return `supa-transform-sfx-${tokenId}`;
}

/**
 * End any persistent Sequencer aura or ambient sound tied to a Token.
 * @param {object} tokenDoc
 */
export async function cleanupTokenChoreography(tokenDoc) {
  if (!tokenDoc?.id || !isSequencerActive()) return;
  try {
    await broadcastEndVisualVfx([auraEffectName(tokenDoc.id)]);
    await globalThis.Sequencer.EffectManager.endEffects({ name: ambientSoundName(tokenDoc.id) });
  } catch (err) {
    log(`Cleanup error for token ${tokenDoc.id}: ${err.message}`, "warn");
  }
}

/**
 * Build the Transition Choreography adapter injected into the Transformation Engine.
 */
export function createChoreographyAdapter() {
  return {
    async playPreSwap({ tokenDoc, stage }) {
      const ch = stage.choreography ?? {};
      const token = resolveCanvasToken(tokenDoc);
      const hasBurst = Boolean(ch.burst?.enabled && ch.burst?.file);
      const hasSfx = Boolean(ch.audio?.sfxFile);
      const localVfxDisabled = getSetting(SETTINGS.DISABLE_VISUAL_VFX, false);

      if (!hasBurst && !hasSfx) return;

      const maxDurationMs = ch.audio?.sfxMaxDurationEnabled
        ? Math.max(0, Number(ch.audio?.sfxMaxDurationMs) || 0)
        : 0;
      let sourceDurationMs = Number(ch.audio?.sfxSourceDurationMs) || 0;
      if (hasSfx && maxDurationMs > 0 && sourceDurationMs <= 0) {
        sourceDurationMs = (await probeAudioDurationMs(ch.audio.sfxFile)) ?? 0;
      }
      const effectiveDurationMs = maxDurationMs > 0
        ? (sourceDurationMs > 0 ? Math.min(maxDurationMs, sourceDurationMs) : maxDurationMs)
        : 0;

      if (!isSequencerActive() || !token) {
        if (hasSfx) {
          await broadcastFallbackSound({
            sceneId: globalThis.canvas?.scene?.id,
            src: ch.audio.sfxFile,
            volume: ch.audio.sfxVolume,
            delayMs: ch.audio.sfxDelayMs,
            maxDurationMs: effectiveDurationMs,
            fadeOut: Boolean(ch.audio.sfxFadeOut),
            fadeOutMs: Number(ch.audio.sfxFadeOutMs) || 0
          });
        }
        return;
      }

      try {
        if (hasBurst && isSocketReady()) {
          await broadcastVisualVfx({
            sceneId: globalThis.canvas?.scene?.id,
            tokenId: tokenDoc.id,
            file: ch.burst.file,
            layer: ch.burst.layer,
            aboveLighting: ch.burst.aboveLighting !== false,
            scale: Number(ch.burst.scale) || 1.5,
            persist: false
          });
        }

        const seq = new globalThis.Sequence();
        let hasSections = false;

        if (hasBurst && !isSocketReady() && !localVfxDisabled) {
          seq.effect()
            .file(ch.burst.file)
            .attachTo(token)
            .scaleToObject(Number(ch.burst.scale) || 1.5, { considerTokenScale: true })
            .belowTokens(ch.burst.layer === CHOREOGRAPHY_LAYERS.BELOW)
            .aboveLighting(ch.burst.aboveLighting !== false);
          hasSections = true;
        }

        if (hasSfx) {
          const effVol = getEffectiveVolume(ch.audio.sfxVolume);
          const fadeOutMs = ch.audio.sfxFadeOut ? Math.max(0, Number(ch.audio.sfxFadeOutMs) || 0) : 0;
          const snd = seq.sound().file(ch.audio.sfxFile).volume(effVol);
          if (ch.audio.sfxDelayMs > 0) snd.delay(ch.audio.sfxDelayMs);
          if (effectiveDurationMs > 0 && typeof snd.duration === "function") snd.duration(effectiveDurationMs);
          if (fadeOutMs > 0 && typeof snd.fadeOutAudio === "function") snd.fadeOutAudio(fadeOutMs);
          hasSections = true;
        }

        if (hasSections) await seq.play();
      } catch (err) {
        warnMediaFailure(err.message);
      }
    },

    async endPersistent({ tokenDoc }) {
      await cleanupTokenChoreography(tokenDoc);
    },

    async playPostSwap({ tokenDoc, stage }) {
      const ch = stage.choreography ?? {};
      const token = resolveCanvasToken(tokenDoc);
      const hasAura = Boolean(ch.aura?.enabled && ch.aura?.file);
      const hasAmbient = Boolean(ch.audio?.ambientFile);
      const localVfxDisabled = getSetting(SETTINGS.DISABLE_VISUAL_VFX, false);

      if ((hasAura || hasAmbient) && isSequencerActive() && token) {
        try {
          if (hasAura && isSocketReady()) {
            await broadcastVisualVfx({
              sceneId: globalThis.canvas?.scene?.id,
              tokenId: tokenDoc.id,
              file: ch.aura.file,
              layer: ch.aura.layer,
              aboveLighting: ch.aura.aboveLighting !== false,
              scale: Number(ch.aura.scale) || 1.5,
              persist: true,
              name: auraEffectName(tokenDoc.id)
            });
          }

          const seq = new globalThis.Sequence();
          let hasSections = false;

          if (hasAura && !isSocketReady() && !localVfxDisabled) {
            seq.effect()
              .file(ch.aura.file)
              .attachTo(token)
              .scaleToObject(Number(ch.aura.scale) || 1.5, { considerTokenScale: true })
              .belowTokens(ch.aura.layer === CHOREOGRAPHY_LAYERS.BELOW)
              .aboveLighting(ch.aura.aboveLighting !== false)
              .persist()
              .name(auraEffectName(tokenDoc.id))
              .tieToDocuments([tokenDoc]);
            hasSections = true;
          }

          if (hasAmbient) {
            seq.sound()
              .file(ch.audio.ambientFile)
              .volume(getEffectiveVolume(ch.audio.ambientVolume))
              .persist()
              .name(ambientSoundName(tokenDoc.id))
              .tieToDocuments([tokenDoc]);
            hasSections = true;
          }

          if (hasSections) await seq.play();
        } catch (err) {
          warnMediaFailure(err.message);
        }
      }

      if (ch.camera?.enabled) {
        try {
          const center = token?.center ?? {
            x: (tokenDoc.x ?? 0) + ((tokenDoc.width ?? 1) * 50),
            y: (tokenDoc.y ?? 0) + ((tokenDoc.height ?? 1) * 50)
          };
          await broadcastCameraPan({
            sceneId: globalThis.canvas?.scene?.id,
            x: center.x,
            y: center.y,
            scale: Number(ch.camera.scale) || 1.5,
            durationMs: Number(ch.camera.durationMs) || 2500,
            audience: ch.camera.audience,
            postBehavior: ch.camera.postBehavior,
            returnDelayMs: Number(ch.camera.returnDelayMs) || 1200
          });
        } catch (err) {
          warnMediaFailure(err.message);
        }
      }
    }
  };
}

/**
 * Check if a file path uses .gif or .webp so the UI can display a non-blocking PIXI hint.
 * @param {string|null|undefined} filePath
 * @returns {boolean}
 */
export function isAnimatedImageCaveatPath(filePath) {
  if (typeof filePath !== "string") return false;
  return /\.(gif|webp)(\?.*)?$/i.test(filePath.trim());
}
