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
const audioWaveformCache = new Map();
export const WAVEFORM_BAR_COUNT = 64;

/**
 * Deterministic fallback waveform bar heights (12..100%) when PCM decoding is unavailable.
 * @param {number} [barCount=64]
 * @returns {number[]}
 */
export function getFallbackWaveformBars(barCount = WAVEFORM_BAR_COUNT) {
  return Array.from({ length: barCount }, () => 35);
}

/**
 * Downsample mono PCM samples into normalized integer bar heights (12..100%).
 * @param {Float32Array|number[]} channelData
 * @param {number} [barCount=64]
 * @returns {number[]}
 */
export function computeWaveformBarsFromChannelData(channelData, barCount = WAVEFORM_BAR_COUNT) {
  const len = channelData?.length ?? 0;
  if (!len || barCount <= 0) return getFallbackWaveformBars(Math.max(1, barCount));

  const bucketSize = Math.max(1, Math.floor(len / barCount));
  const rawPeaks = [];
  let maxPeak = 0;

  for (let i = 0; i < barCount; i++) {
    const start = i * bucketSize;
    const end = i === barCount - 1 ? len : Math.min(len, start + bucketSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    for (let j = start; j < end; j += step) {
      const v = Math.abs(channelData[j] ?? 0);
      if (v > peak) peak = v;
    }
    rawPeaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  if (maxPeak <= 0) return getFallbackWaveformBars(barCount);
  return rawPeaks.map((p) => Math.max(12, Math.min(100, Math.round((p / maxPeak) * 100))));
}

/**
 * Return cached waveform peaks for an audio path if previously decoded.
 * @param {string|null|undefined} src
 * @returns {{ durationMs: number|null, peaks: number[] }|null}
 */
export function getCachedAudioWaveform(src) {
  const key = typeof src === "string" ? src.trim() : "";
  return key ? (audioWaveformCache.get(key) ?? null) : null;
}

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

/**
 * Probe audio duration AND normalized waveform peak bars (cached per trimmed path).
 * Falls back to HTML5 metadata duration + flat bars if WebAudio decoding fails.
 * @param {string|null|undefined} src
 * @param {number} [barCount=64]
 * @returns {Promise<{ durationMs: number|null, peaks: number[] }>}
 */
export async function probeAudioWaveform(src, barCount = WAVEFORM_BAR_COUNT) {
  const key = typeof src === "string" ? src.trim() : "";
  if (!key) return { durationMs: null, peaks: getFallbackWaveformBars(barCount) };
  if (audioWaveformCache.has(key)) return audioWaveformCache.get(key);

  if (typeof globalThis.fetch === "function") {
    let tempCtx = null;
    try {
      const response = await globalThis.fetch(key);
      if (response?.ok) {
        const buffer = await response.arrayBuffer();
        const OfflineCtor = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
        const AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        const sharedCtx = globalThis.game?.audio?.interface;
        let decodeCtx = null;
        if (typeof sharedCtx?.decodeAudioData === "function") {
          decodeCtx = sharedCtx;
        } else if (typeof OfflineCtor === "function") {
          decodeCtx = new OfflineCtor(1, 1, 44100);
        } else if (typeof AudioCtx === "function") {
          tempCtx = new AudioCtx();
          decodeCtx = tempCtx;
        }
        if (decodeCtx) {
          const decoded = await decodeCtx.decodeAudioData(buffer);
          const durationMs = Number.isFinite(decoded?.duration) && decoded.duration > 0
            ? Math.round(decoded.duration * 1000)
            : null;
          const peaks = decoded?.numberOfChannels > 0
            ? computeWaveformBarsFromChannelData(decoded.getChannelData(0), barCount)
            : getFallbackWaveformBars(barCount);
          const entry = { durationMs, peaks };
          if (durationMs !== null) audioDurationCache.set(key, durationMs);
          audioWaveformCache.set(key, entry);
          return entry;
        }
      }
    } catch {
      // Fall back gracefully to metadata duration probe
    } finally {
      try { await tempCtx?.close?.(); } catch { /* ignore */ }
    }
  }

  const durationMs = await probeAudioDurationMs(key);
  const fallback = { durationMs, peaks: getFallbackWaveformBars(barCount) };
  if (durationMs !== null) audioWaveformCache.set(key, fallback);
  return fallback;
}

export function getEffectiveAudioVolume(baseVolume) {
  const multiplier = Math.min(1, Math.max(0, Number(getSetting(SETTINGS.SFX_VOLUME_MULTIPLIER, 1.0))));
  return Math.min(1, Math.max(0, (Number(baseVolume ?? 0.8)) * multiplier));
}

export function resolveSfxPlaybackRange(audio = {}, sourceDurationMs = 0) {
  if (!audio?.sfxMaxDurationEnabled) {
    return { enabled: false, startMs: 0, endMs: 0, clipDurationMs: 0 };
  }
  const totalMs = Math.max(0, Number(sourceDurationMs || audio.sfxSourceDurationMs) || 0);
  let startMs = Math.max(0, Number(audio.sfxStartMs) || 0);
  const parsedEnd = Number(audio.sfxEndMs);
  let endMs = Number.isFinite(parsedEnd) && parsedEnd > 0
    ? parsedEnd
    : startMs + Math.max(0, Number(audio.sfxMaxDurationMs) || 0);

  if (totalMs > 0) {
    endMs = Math.min(endMs, totalMs);
    startMs = Math.min(startMs, Math.max(0, endMs - 1));
  }
  if (endMs <= startMs) {
    return { enabled: false, startMs: 0, endMs: 0, clipDurationMs: 0 };
  }
  return {
    enabled: true,
    startMs,
    endMs,
    clipDurationMs: Math.max(1, endMs - startMs)
  };
}

/**
 * Compute timeline geometry & percentages for the SFX In/Out trimmer player UI.
 * @param {object} [audio]
 * @returns {{ timelineTotalMs: number, sourceMs: number, startMs: number, endMs: number, clipDurationMs: number, inPct: number, outPct: number, rangeWidthPct: number, fadeWidthPct: number, fadeStartPct: number }}
 */
export function computeSfxTimelineMetrics(audio = {}) {
  const sourceMs = Math.max(0, Number(audio.sfxSourceDurationMs) || 0);
  const rawStart = Math.max(0, Number(audio.sfxStartMs) || 0);
  const rawEnd = Number(audio.sfxEndMs) > 0
    ? Number(audio.sfxEndMs)
    : rawStart + (Number(audio.sfxMaxDurationMs) || 2000);

  const timelineTotalMs = sourceMs > 0 ? sourceMs : Math.max(10000, rawEnd);
  const endMs = Math.min(timelineTotalMs, Math.max(rawStart + 1, rawEnd));
  const startMs = Math.min(rawStart, Math.max(0, endMs - 1));
  const clipDurationMs = Math.max(1, endMs - startMs);

  const inPct = Number(((startMs / timelineTotalMs) * 100).toFixed(3));
  const outPct = Number(((endMs / timelineTotalMs) * 100).toFixed(3));
  const rangeWidthPct = Number(Math.max(0, outPct - inPct).toFixed(3));

  const fadeMs = audio.sfxFadeOut ? Math.min(clipDurationMs, Math.max(0, Number(audio.sfxFadeOutMs) || 0)) : 0;
  const fadeWidthPct = Number(((fadeMs / timelineTotalMs) * 100).toFixed(3));
  const fadeStartPct = Number(Math.max(inPct, outPct - fadeWidthPct).toFixed(3));

  return {
    timelineTotalMs,
    sourceMs,
    startMs,
    endMs,
    clipDurationMs,
    inPct,
    outPct,
    rangeWidthPct,
    fadeWidthPct,
    fadeStartPct
  };
}

/**
 * Play a local Foundry Sound with optional millisecond start offset.
 * Uses `game.audio.play` when `startMs > 0` (since `AudioHelper.play` drops `offset`).
 * @param {{ src: string, volume?: number, loop?: boolean, startMs?: number }} options
 * @returns {Promise<object|null>}
 */
export async function playLocalFoundrySound({ src, volume = 0.8, loop = false, startMs = 0 } = {}) {
  const offsetSec = Math.max(0, Number(startMs) || 0) / 1000;
  const gameAudio = globalThis.game?.audio;
  if (offsetSec > 0 && typeof gameAudio?.play === "function") {
    return gameAudio.play(src, {
      volume,
      loop,
      offset: offsetSec,
      context: gameAudio.interface
    });
  }
  const AudioHelperClass = globalThis.foundry?.audio?.AudioHelper ?? globalThis.AudioHelper;
  if (typeof AudioHelperClass?.play === "function") {
    return AudioHelperClass.play(
      { src, volume, loop, channel: "interface" },
      false
    );
  }
  return null;
}

/**
 * Schedule optional fadeout and max-duration stop on a playing Foundry Sound instance.
 * Returns a cleanup callback that clears all pending timers.
 * @param {object} sound
 * @param {{ volume?: number, startMs?: number, maxDurationMs?: number, fadeOut?: boolean, fadeOutMs?: number, onEnded?: () => void }} [options]
 * @returns {() => void}
 */
export function scheduleSoundPlaybackEnvelope(sound, {
  volume = 0.8,
  startMs = 0,
  maxDurationMs = 0,
  fadeOut = false,
  fadeOutMs = 0,
  onEnded = null
} = {}) {
  const timers = [];
  const trackMs = Number.isFinite(sound?.duration) && sound.duration > 0 ? sound.duration * 1000 : 0;
  const remainingTrackMs = trackMs > 0 ? Math.max(0, trackMs - Math.max(0, Number(startMs) || 0)) : 0;
  const limitMs = Math.max(0, Number(maxDurationMs) || 0);
  const effectiveTotalMs = (remainingTrackMs > 0 && limitMs > 0)
    ? Math.min(remainingTrackMs, limitMs)
    : (limitMs || remainingTrackMs);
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

function burstEffectName(tokenId) {
  return `supa-transform-burst-${tokenId}`;
}

function sfxSoundName(tokenId) {
  return `supa-transform-sfx-${tokenId}`;
}

function ambientSoundName(tokenId) {
  return `supa-transform-ambient-${tokenId}`;
}

/**
 * End any active or persistent Sequencer VFX/audio and fallback sound tied to a Token.
 * @param {object} tokenDoc
 */
export async function cleanupTokenChoreography(tokenDoc) {
  if (!tokenDoc?.id) return;
  const seqActive = isSequencerActive();
  const effectNames = seqActive ? [auraEffectName(tokenDoc.id), burstEffectName(tokenDoc.id)] : [];
  try {
    await broadcastEndVisualVfx(effectNames, { tokenIds: [tokenDoc.id] });
    if (seqActive && typeof globalThis.Sequencer?.SoundManager?.endSounds === "function") {
      await globalThis.Sequencer.SoundManager.endSounds({ name: sfxSoundName(tokenDoc.id) });
      await globalThis.Sequencer.SoundManager.endSounds({ name: ambientSoundName(tokenDoc.id) });
    }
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

      let sourceDurationMs = Number(ch.audio?.sfxSourceDurationMs) || 0;
      if (hasSfx && ch.audio?.sfxMaxDurationEnabled && sourceDurationMs <= 0) {
        sourceDurationMs = (await probeAudioDurationMs(ch.audio.sfxFile)) ?? 0;
      }
      const sfxRange = hasSfx ? resolveSfxPlaybackRange(ch.audio, sourceDurationMs) : { enabled: false, startMs: 0, endMs: 0, clipDurationMs: 0 };

      if (!isSequencerActive() || !token) {
        if (hasSfx) {
          await broadcastFallbackSound({
            sceneId: globalThis.canvas?.scene?.id,
            tokenId: tokenDoc.id,
            src: ch.audio.sfxFile,
            volume: ch.audio.sfxVolume,
            delayMs: ch.audio.sfxDelayMs,
            startMs: sfxRange.startMs,
            maxDurationMs: sfxRange.clipDurationMs,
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
            persist: false,
            name: burstEffectName(tokenDoc.id)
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
            .aboveLighting(ch.burst.aboveLighting !== false)
            .name(burstEffectName(tokenDoc.id));
          hasSections = true;
        }

        if (hasSfx) {
          const effVol = getEffectiveVolume(ch.audio.sfxVolume);
          const fadeOutMs = ch.audio.sfxFadeOut ? Math.max(0, Number(ch.audio.sfxFadeOutMs) || 0) : 0;
          const snd = seq.sound().file(ch.audio.sfxFile).volume(effVol).name(sfxSoundName(tokenDoc.id));
          if (ch.audio.sfxDelayMs > 0) snd.delay(ch.audio.sfxDelayMs);
          if (sfxRange.enabled) {
            if (typeof snd.timeRange === "function") snd.timeRange(sfxRange.startMs, sfxRange.endMs);
            else if (typeof snd.duration === "function") snd.duration(sfxRange.clipDurationMs);
          }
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
