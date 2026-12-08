import { CHOREOGRAPHY_LAYERS, SETTINGS } from "../constants.mjs";
import { format, log } from "../localization.mjs";
import { getSetting } from "../settings.mjs";
import { broadcastCameraPan, broadcastFallbackSound } from "../sockets.mjs";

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

function getEffectiveVolume(baseVolume) {
  const multiplier = Math.min(1, Math.max(0, Number(getSetting(SETTINGS.SFX_VOLUME_MULTIPLIER, 1.0))));
  return Math.min(1, Math.max(0, (Number(baseVolume) ?? 0.8) * multiplier));
}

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
    await globalThis.Sequencer.EffectManager.endEffects({ name: auraEffectName(tokenDoc.id) });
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

      if (!hasBurst && !hasSfx) return;

      if (!isSequencerActive() || !token) {
        if (hasSfx) {
          await broadcastFallbackSound({
            sceneId: globalThis.canvas?.scene?.id,
            src: ch.audio.sfxFile,
            volume: ch.audio.sfxVolume
          });
        }
        return;
      }

      try {
        const seq = new globalThis.Sequence();
        let hasSections = false;

        if (hasBurst) {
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
          const snd = seq.sound().file(ch.audio.sfxFile).volume(effVol);
          if (ch.audio.sfxDelayMs > 0) snd.delay(ch.audio.sfxDelayMs);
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

      if ((hasAura || hasAmbient) && isSequencerActive() && token) {
        try {
          const seq = new globalThis.Sequence();
          let hasSections = false;

          if (hasAura) {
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
