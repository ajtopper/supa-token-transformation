import {
  CAMERA_AUDIENCE,
  CAMERA_POST_BEHAVIOR,
  CHOREOGRAPHY_LAYERS,
  MAX_STAGES,
  MODULE_ID,
  NAME_MODES,
  RESOURCE_MODES,
  SETTINGS,
  THEMES
} from "../constants.mjs";
import { format, localize } from "../localization.mjs";
import { getSetting } from "../settings.mjs";
import { getFormDataExtendedClass } from "./template-helper.mjs";
import {
  cloneStageForAppend,
  createDefaultProfile,
  createDefaultStage,
  exportProfileJson,
  importProfileJson,
  normalizeStage,
  validateAndNormalizeProfile
} from "../core/schema.mjs";
import {
  getActorProfiles,
  getFavoriteActorIds,
  getRuntimeState,
  saveActorProfiles,
  toggleActorFavorite
} from "../core/state-store.mjs";
import { inspectActorAttributeKeys, getSystemPresets } from "../core/schema-inspector.mjs";
import {
  computeSfxTimelineMetrics,
  createChoreographyAdapter,
  formatDurationMs,
  getCachedAudioWaveform,
  getEffectiveAudioVolume,
  getFallbackWaveformBars,
  isAnimatedImageCaveatPath,
  isVideoMediaPath,
  playLocalFoundrySound,
  probeAudioWaveform,
  resolvePreviewMediaPath,
  resolveSfxPlaybackRange,
  scheduleSoundPlaybackEnvelope
} from "../core/choreography.mjs";
import { activateStage, nextStage, previousStage, revertToBase } from "../core/transformer.mjs";
import {
  deleteLinkedMacros,
  findLinkedMacros,
  generateMacrosForProfile,
  resolveTargetTokens,
  syncMacrosForProfile
} from "../core/macros.mjs";

const ApplicationV2 =
  globalThis.foundry?.applications?.api?.ApplicationV2
  ?? class {
    render() { return this; }
    close() { return this; }
  };
const HandlebarsApplicationMixin =
  globalThis.foundry?.applications?.api?.HandlebarsApplicationMixin ?? ((Base) => Base);

function escapeHtml(value) {
  const str = String(value ?? "");
  if (globalThis.foundry?.utils?.escapeHTML) return globalThis.foundry.utils.escapeHTML(str);
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatProfileCount(count) {
  return count === 1
    ? format("SUPA_TRANSFORM.Manager.ProfileCountSingle", { count })
    : format("SUPA_TRANSFORM.Manager.ProfileCountPlural", { count });
}

function formatStagePillText(stage) {
  const index = Number(stage?.index) || 1;
  const label = String(stage?.label ?? "").trim();
  if (!label) return `Stage ${index}`;
  if (label.toLowerCase() === `stage ${index}`) return label;
  return `${index} · ${label}`;
}

/**
 * Main Scene Controls Manager & 1-Click Live Combat Window (Variant A).
 */
export class TransformationManagerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static APP_ID = "supa-transformation-manager";

  static DEFAULT_OPTIONS = {
    id: TransformationManagerApp.APP_ID,
    classes: [MODULE_ID, "standard-form", "themed"],
    window: {
      title: "SUPA_TRANSFORM.Manager.WindowTitle",
      icon: "fa-solid fa-wand-magic-sparkles",
      contentTag: "form",
      resizable: true
    },
    position: {
      width: 920,
      height: 660
    },
    form: {
      handler: TransformationManagerApp.#onSubmit,
      submitOnChange: false,
      closeOnSubmit: false
    },
    actions: {
      setActorFilter: TransformationManagerApp.#onSetActorFilter,
      resetFilters: TransformationManagerApp.#onResetFilters,
      selectActor: TransformationManagerApp.#onSelectActor,
      toggleFavorite: TransformationManagerApp.#onToggleFavorite,
      selectProfile: TransformationManagerApp.#onSelectProfile,
      newProfile: TransformationManagerApp.#onNewProfile,
      renameProfile: TransformationManagerApp.#onRenameProfile,
      duplicateProfile: TransformationManagerApp.#onDuplicateProfile,
      deleteProfile: TransformationManagerApp.#onDeleteProfile,
      copyProfile: TransformationManagerApp.#onCopyProfile,
      exportJson: TransformationManagerApp.#onExportJson,
      importJson: TransformationManagerApp.#onImportJson,
      generateMacros: TransformationManagerApp.#onGenerateMacros,
      openCompendium: TransformationManagerApp.#onOpenCompendium,
      activateStage: TransformationManagerApp.#onActivateStage,
      nextStage: TransformationManagerApp.#onNextStage,
      previousStage: TransformationManagerApp.#onPreviousStage,
      revertBase: TransformationManagerApp.#onRevertBase,
      selectStage: TransformationManagerApp.#onSelectStage,
      addStage: TransformationManagerApp.#onAddStage,
      duplicateStage: TransformationManagerApp.#onDuplicateStage,
      moveStageUp: TransformationManagerApp.#onMoveStageUp,
      moveStageDown: TransformationManagerApp.#onMoveStageDown,
      deleteStage: TransformationManagerApp.#onDeleteStage,
      setEditorTab: TransformationManagerApp.#onSetEditorTab,
      addEffectRule: TransformationManagerApp.#onAddEffectRule,
      removeEffectRule: TransformationManagerApp.#onRemoveEffectRule,
      applyPresetKey: TransformationManagerApp.#onApplyPresetKey,
      browseFile: TransformationManagerApp.#onBrowseFile,
      previewMedia: TransformationManagerApp.#onPreviewMedia,
      markSfxPoint: TransformationManagerApp.#onMarkSfxPoint,
      resetSfxRange: TransformationManagerApp.#onResetSfxRange,
      openTokenizer: TransformationManagerApp.#onOpenTokenizer,
      discardChanges: TransformationManagerApp.#onDiscardChanges
    }
  };

  static PARTS = {
    shell: {
      template: `modules/${MODULE_ID}/templates/manager-shell.hbs`,
      templates: [
        `modules/${MODULE_ID}/templates/manager-sidebar.hbs`,
        `modules/${MODULE_ID}/templates/manager-combat-strip.hbs`,
        `modules/${MODULE_ID}/templates/manager-stage-editor.hbs`
      ],
      scrollable: [".supa-actor-list", ".supa-editor-scroll"]
    }
  };

  constructor(options = {}) {
    super(options);
    this._searchQuery = "";
    this._actorFilter = getSetting(SETTINGS.DEFAULT_MANAGER_FILTER, "all"); // "all" | "withProfiles"
    this._folderFilter = "";
    this._typeFilter = "";
    this._selectedActorId = options.actorId ?? null;
    this._selectedTokenUuid = options.tokenUuid ?? null;
    this._selectedProfileId = null;
    this._editingStageIndex = 1;
    this._activeTab = "visuals"; // "visuals" | "bonuses" | "choreography"
    this._draftProfile = null;
    this._isDirty = false;
    this._suppressFormCapture = false;
    this._mediaPreviews = new Map();
    this._sfxPlayheadState = null;
    this._lastScrubMs = 0;
  }

  render(options) {
    this._stopAllMediaPreviews();
    return super.render(options);
  }

  async close(options = {}) {
    this._stopAllMediaPreviews();
    return super.close(options);
  }

  /**
   * Open or focus the singleton Manager window based on canvas token selection.
   */
  static openForContext() {
    const controlled = globalThis.canvas?.tokens?.controlled?.[0];
    const tokenDoc = controlled?.document ?? null;
    const actor = tokenDoc ? (tokenDoc.baseActor ?? tokenDoc.actor) : null;
    return TransformationManagerApp.openForActor(actor, tokenDoc?.uuid ?? null);
  }

  /**
   * Open or focus the singleton Manager window pre-focused on a specific Actor.
   * @param {object|null} actor
   * @param {string|null} [tokenUuid]
   */
  static openForActor(actor = null, tokenUuid = null) {
    const existing = globalThis.foundry?.applications?.instances?.get?.(TransformationManagerApp.APP_ID);
    const app = existing ?? new TransformationManagerApp({
      actorId: actor?.id ?? null,
      tokenUuid
    });
    if (actor) {
      const preserveDirtySameActor = Boolean(
        existing
        && existing.rendered
        && existing._isDirty
        && existing._selectedActorId === actor.id
      );
      if (preserveDirtySameActor) {
        if (tokenUuid) app._selectedTokenUuid = tokenUuid;
      } else {
        app._selectedActorId = actor.id;
        app._selectedTokenUuid = tokenUuid;
        app._syncDraftFromActor(actor);
      }
    } else if (!app._selectedActorId) {
      const first = (globalThis.game?.actors?.contents ?? [])[0];
      if (first) {
        app._selectedActorId = first.id;
        app._syncDraftFromActor(first);
      }
    }
    app.render({ force: true });
    return app;
  }

  _syncDraftFromActor(actor, preferredProfileId = null) {
    const profiles = getActorProfiles(actor);
    const target = profiles.find((p) => p.id === (preferredProfileId ?? this._selectedProfileId)) ?? profiles[0] ?? null;
    this._selectedProfileId = target?.id ?? null;
    this._draftProfile = target ? validateAndNormalizeProfile(target) : null;
    this._editingStageIndex = this._draftProfile?.stages?.[0]?.index ?? 1;
    this._isDirty = false;
  }

  async _resolveLiveTokenDoc(actor, { preferTransformed = false } = {}) {
    const controlled = (globalThis.canvas?.tokens?.controlled ?? [])
      .map((t) => t.document ?? t)
      .find((d) => !actor || d.actorId === actor.id);
    if (controlled) return controlled;

    if (this._selectedTokenUuid && globalThis.fromUuid) {
      const doc = await globalThis.fromUuid(this._selectedTokenUuid);
      if (doc && (!actor || doc.actorId === actor.id)) return doc;
    }

    if (preferTransformed && actor) {
      const sceneTokens = (globalThis.canvas?.scene?.tokens ?? []).filter((d) => d.actorId === actor.id);
      const transformed = sceneTokens.filter((d) => Boolean(getRuntimeState(d)?.baseState));
      if (transformed.length === 1) return transformed[0];
    }

    const silentFallback = Boolean(preferTransformed && actor && getRuntimeState(actor)?.baseState);
    const matches = await resolveTargetTokens({ actorUuid: actor?.uuid, silent: silentFallback });
    return matches[0] ?? null;
  }

  async _prepareContext() {
    const themeName = getSetting(SETTINGS.THEME, THEMES.OBSIDIAN);
    const allActors = globalThis.game?.actors?.contents ?? [];

    const folders = [...new Set(allActors.map((a) => a.folder?.name).filter(Boolean))].sort();
    const types = [...new Set(allActors.map((a) => a.type).filter(Boolean))].sort();
    const favoriteIds = new Set(getFavoriteActorIds(allActors));
    const favoriteLabelFor = (isFav) => localize(
      isFav ? "SUPA_TRANSFORM.Manager.UnfavoriteActor" : "SUPA_TRANSFORM.Manager.FavoriteActor"
    );

    const filteredActors = allActors
      .filter((a) => {
        const profiles = getActorProfiles(a);
        const isFav = favoriteIds.has(a.id);
        if (this._actorFilter === "favorites" && !isFav) return false;
        if (this._actorFilter === "withProfiles" && profiles.length === 0) return false;
        if (this._folderFilter && a.folder?.name !== this._folderFilter) return false;
        if (this._typeFilter && a.type !== this._typeFilter) return false;
        if (this._searchQuery && !a.name.toLowerCase().includes(this._searchQuery.toLowerCase())) return false;
        return true;
      })
      .map((a) => {
        const profiles = getActorProfiles(a);
        const state = getRuntimeState(a);
        const isFav = favoriteIds.has(a.id);
        const profileCountLabel = formatProfileCount(profiles.length);
        const metaParts = [a.folder?.name, a.type].filter(Boolean);
        const metaLabel = metaParts.join(" · ");
        return {
          id: a.id,
          name: a.name,
          nameLower: (a.name ?? "").toLowerCase(),
          img: a.img,
          type: a.type,
          folderName: a.folder?.name ?? "",
          profileCountLabel,
          profileSubtitle: metaLabel ? `${profileCountLabel} · ${metaLabel}` : profileCountLabel,
          hasProfiles: profiles.length > 0,
          isFavorite: isFav,
          favoriteLabel: favoriteLabelFor(isFav),
          isSelected: a.id === this._selectedActorId,
          activeBadge: state?.activeStage
            ? format("SUPA_TRANSFORM.Manager.ActiveStageBadge", { index: state.activeStage.stageIndex })
            : null
        };
      })
      .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite));

    const selectedActor = allActors.find((a) => a.id === this._selectedActorId) ?? null;
    if (selectedActor && !this._draftProfile) {
      this._syncDraftFromActor(selectedActor);
    }

    const profiles = selectedActor ? getActorProfiles(selectedActor) : [];
    const activeProfile = this._draftProfile;
    const controlledToken = (globalThis.canvas?.tokens?.controlled ?? [])
      .map((t) => t.document ?? t)
      .find((d) => !selectedActor || d.actorId === selectedActor.id) ?? null;

    const sceneActorTokens = selectedActor
      ? (globalThis.canvas?.scene?.tokens ?? []).filter((d) => d.actorId === selectedActor.id)
      : [];
    const activeToken = controlledToken
      ?? (sceneActorTokens.length === 1
        ? sceneActorTokens[0]
        : sceneActorTokens.find((d) => Boolean(getRuntimeState(d)?.activeStage)))
      ?? null;

    const runtimeState = activeToken
      ? getRuntimeState(activeToken)
      : (selectedActor ? getRuntimeState(selectedActor) : null);
    const activeStageRef = runtimeState?.activeStage ?? null;

    const editingStage = activeProfile?.stages?.find((s) => s.index === this._editingStageIndex)
      ?? activeProfile?.stages?.[0]
      ?? null;

    const systemPresets = getSystemPresets();
    const inspectedKeys = selectedActor ? inspectActorAttributeKeys(selectedActor) : [];
    const attributeKeys = [...new Set([...systemPresets.effectKeys, ...inspectedKeys])];

    const actorEffects = (selectedActor?.effects ?? [])
      .filter((e) => !e.getFlag?.(MODULE_ID, "managed"))
      .map((e) => ({
        id: e.id,
        name: e.name,
        checked: Boolean(editingStage?.bonuses?.linkedEffectIds?.includes(e.id))
      }));

    return {
      themeName,
      moduleId: MODULE_ID,
      searchQuery: this._searchQuery,
      actorFilter: this._actorFilter,
      isFilterAll: this._actorFilter === "all",
      isFilterFavorites: this._actorFilter === "favorites",
      isFilterWithProfiles: this._actorFilter === "withProfiles",
      showFavoritesEmptyHint: this._actorFilter === "favorites" && favoriteIds.size === 0,
      folderFilter: this._folderFilter,
      typeFilter: this._typeFilter,
      folders,
      types,
      actors: filteredActors,
      selectedActor: selectedActor
        ? {
            id: selectedActor.id,
            name: selectedActor.name,
            img: selectedActor.img,
            isFavorite: favoriteIds.has(selectedActor.id),
            favoriteLabel: favoriteLabelFor(favoriteIds.has(selectedActor.id))
          }
        : null,
      controlledTokenName: controlledToken?.name ?? null,
      controlledTokenBadge: controlledToken
        ? format("SUPA_TRANSFORM.Manager.ControlledTokenBadge", { name: controlledToken.name })
        : null,
      activeStageBadge: activeStageRef
        ? format("SUPA_TRANSFORM.Manager.ActiveStageBadge", { index: activeStageRef.stageIndex })
        : localize("SUPA_TRANSFORM.Manager.BaseStateBadge"),
      hasActiveFilters: Boolean(
        this._searchQuery || this._actorFilter !== "all" || this._folderFilter || this._typeFilter
      ),
      isDirty: this._isDirty,
      hasDimensionsOverride: Boolean(
        editingStage?.visuals?.width != null
        || editingStage?.visuals?.height != null
        || editingStage?.visuals?.scaleX != null
        || editingStage?.visuals?.scaleY != null
      ),
      hasRingOverride: Boolean(editingStage?.visuals?.ring?.override),
      profiles: profiles.map((p) => ({
        id: p.id,
        name: p.name,
        isSelected: p.id === activeProfile?.id
      })),
      activeProfile,
      isBaseActive: !activeStageRef,
      combatStages: (activeProfile?.stages ?? []).map((s, _i, arr) => {
        const pillText = formatStagePillText(s);
        return {
          index: s.index,
          label: s.label,
          pillText,
          triggerText: arr.length <= 4 ? pillText : String(s.index),
          isActive: activeStageRef?.profileId === activeProfile?.id && activeStageRef?.stageIndex === s.index,
          isEditing: editingStage?.index === s.index
        };
      }),
      canAddStage: Boolean(activeProfile && activeProfile.stages.length < MAX_STAGES),
      canDeleteStage: Boolean(activeProfile && activeProfile.stages.length > 1),
      editingStage,
      activeTab: this._activeTab,
      isTabVisuals: this._activeTab === "visuals",
      isTabBonuses: this._activeTab === "bonuses",
      isTabChoreography: this._activeTab === "choreography",
      nameModes: [
        { value: NAME_MODES.KEEP, label: localize("SUPA_TRANSFORM.Stage.NameModeKeep") },
        { value: NAME_MODES.REPLACE, label: localize("SUPA_TRANSFORM.Stage.NameModeReplace") },
        { value: NAME_MODES.PREFIX_SUFFIX, label: localize("SUPA_TRANSFORM.Stage.NameModePrefixSuffix") }
      ],
      isNamingKeepMode: !editingStage?.naming?.mode || editingStage.naming.mode === NAME_MODES.KEEP,
      showFullNameInput: editingStage?.naming?.mode === NAME_MODES.REPLACE,
      showPrefixSuffixInputs: editingStage?.naming?.mode === NAME_MODES.PREFIX_SUFFIX,
      sfxVolumePct: `${Math.round((Number(editingStage?.choreography?.audio?.sfxVolume ?? 0.8) || 0) * 100)}%`,
      ambientVolumePct: `${Math.round((Number(editingStage?.choreography?.audio?.ambientVolume ?? 0.5) || 0) * 100)}%`,
      ...(() => {
        const audio = editingStage?.choreography?.audio ?? {};
        const metrics = computeSfxTimelineMetrics(audio);
        const cachedWave = getCachedAudioWaveform(audio.sfxFile);
        const bars = (cachedWave?.peaks ?? getFallbackWaveformBars()).map((height, idx, arr) => {
          const posPct = ((idx + 0.5) / arr.length) * 100;
          return {
            height,
            inRange: posPct >= metrics.inPct && posPct <= metrics.outPct
          };
        });
        const formatSec = (ms) => `${(Math.max(0, Number(ms) || 0) / 1000).toFixed(2)}s`;
        return {
          sfxTimelineTotalMs: metrics.timelineTotalMs,
          sfxInPct: metrics.inPct,
          sfxOutPct: metrics.outPct,
          sfxRightDimWidthPct: Number(Math.max(0, 100 - metrics.outPct).toFixed(3)),
          sfxRangeWidthPct: metrics.rangeWidthPct,
          sfxFadeWidthPct: metrics.fadeWidthPct,
          sfxFadeStartPct: metrics.fadeStartPct,
          sfxWaveformBars: bars,
          sfxInLabel: formatSec(metrics.startMs),
          sfxOutLabel: formatSec(metrics.endMs),
          sfxClipDurationLabel: formatDurationMs(metrics.clipDurationMs),
          sfxClipSecondsLabel: formatSec(metrics.clipDurationMs),
          sfxTimelineTotalLabel: formatDurationMs(metrics.timelineTotalMs),
          sfxTimelineTotalSeconds: formatSec(metrics.timelineTotalMs),
          sfxSourceDurationTooltip: metrics.sourceMs > 0
            ? format("SUPA_TRANSFORM.Choreography.SfxLoadedDuration", { duration: formatDurationMs(metrics.sourceMs) })
            : "",
          sfxSourceDurationLabel: metrics.sourceMs > 0
            ? format("SUPA_TRANSFORM.Choreography.SfxLoadedDuration", { duration: formatDurationMs(metrics.sourceMs) })
            : (audio.sfxFile
                ? localize("SUPA_TRANSFORM.Choreography.SfxDurationUnknown")
                : ""),
          sfxSourceShortLabel: metrics.sourceMs > 0
            ? formatSec(metrics.sourceMs)
            : (audio.sfxFile ? "..." : "")
        };
      })(),
      hasTokenizer2: Boolean(
        globalThis.game?.modules?.get?.("tokenizer-2")?.active
        && (globalThis.game?.modules?.get?.("tokenizer-2")?.api?.openEditorStandalone
          || globalThis.Tokenizer2?.openEditorStandalone)
      ),
      changeModes: [
        { value: "add", label: "ADD" },
        { value: "override", label: "OVERRIDE" },
        { value: "multiply", label: "MULTIPLY" },
        { value: "upgrade", label: "UPGRADE" },
        { value: "downgrade", label: "DOWNGRADE" },
        { value: "subtract", label: "SUBTRACT" }
      ].filter((opt) => !globalThis.CONST?.ACTIVE_EFFECT_CHANGE_TYPES || Object.hasOwn(globalThis.CONST.ACTIVE_EFFECT_CHANGE_TYPES, opt.value)),
      attributeKeys,
      presetEffectKeys: systemPresets.effectKeys,
      presetResourceValuePath: systemPresets.resourceValuePath,
      presetResourceMaxPath: systemPresets.resourceMaxPath,
      actorEffects,
      resourceModes: [
        { value: RESOURCE_MODES.REFILL_MAX, label: localize("SUPA_TRANSFORM.Bonuses.ResourceModeRefill") },
        { value: RESOURCE_MODES.ADD_DELTA, label: localize("SUPA_TRANSFORM.Bonuses.ResourceModeDelta") }
      ],
      layerOptions: [
        { value: CHOREOGRAPHY_LAYERS.ABOVE, label: localize("SUPA_TRANSFORM.Choreography.LayerAbove") },
        { value: CHOREOGRAPHY_LAYERS.BELOW, label: localize("SUPA_TRANSFORM.Choreography.LayerBelow") }
      ],
      audienceOptions: [
        { value: CAMERA_AUDIENCE.ALL, label: localize("SUPA_TRANSFORM.Choreography.AudienceAll") },
        { value: CAMERA_AUDIENCE.PLAYERS_ONLY, label: localize("SUPA_TRANSFORM.Choreography.AudiencePlayersOnly") }
      ],
      postBehaviorOptions: [
        { value: CAMERA_POST_BEHAVIOR.STAY, label: localize("SUPA_TRANSFORM.Choreography.PostStay") },
        { value: CAMERA_POST_BEHAVIOR.RETURN, label: localize("SUPA_TRANSFORM.Choreography.PostReturn") }
      ],
      showGifWebpHint:
        isAnimatedImageCaveatPath(editingStage?.choreography?.burst?.file)
        || isAnimatedImageCaveatPath(editingStage?.choreography?.aura?.file)
    };
  }

  _onRender() {
    const root = this.element;
    if (!root?.querySelector) return;

    if (!root.dataset.supaRootBound) {
      root.dataset.supaRootBound = "1";
      root.addEventListener("keydown", (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key?.toLowerCase() === "s") {
          ev.preventDefault();
          TransformationManagerApp.#onSubmit.call(this, ev);
        } else if (ev.key === "Escape") {
          root.querySelectorAll("details.supa-actions-dropdown[open]").forEach((d) => {
            d.open = false;
          });
        }
      });
      root.addEventListener("click", (ev) => {
        root.querySelectorAll("details.supa-actions-dropdown[open]").forEach((dropdown) => {
          if (!dropdown.contains(ev.target) || ev.target.closest?.(".supa-actions-menu button")) {
            dropdown.open = false;
          }
        });
      });
    }

    const searchInput = root.querySelector('[data-filter="search"]');
    searchInput?.addEventListener("input", (ev) => {
      this._searchQuery = ev.target.value;
      const query = this._searchQuery.trim().toLowerCase();
      let visibleCount = 0;
      root.querySelectorAll(".supa-actor-list [data-actor-row]").forEach((row) => {
        const nameLower = row.dataset.actorName ?? row.textContent?.toLowerCase() ?? "";
        const match = !query || nameLower.includes(query);
        row.hidden = !match;
        if (match) visibleCount++;
      });
      const emptyState = root.querySelector("[data-empty-search-state]");
      if (emptyState) {
        emptyState.classList.toggle("hidden", visibleCount > 0);
        emptyState.classList.toggle("flex", visibleCount === 0);
      }
    });

    root.querySelector('[data-filter="folder"]')?.addEventListener("change", (ev) => {
      this._captureFormIntoDraft();
      this._folderFilter = ev.target.value;
      this.render();
    });

    root.querySelector('[data-filter="type"]')?.addEventListener("change", (ev) => {
      this._captureFormIntoDraft();
      this._typeFilter = ev.target.value;
      this.render();
    });

    const markDirtyUi = () => {
      this._isDirty = true;
      const footer = root.querySelector("[data-dirty-indicator]");
      if (footer) footer.dataset.dirty = "true";
    };

    const syncSfxDurationUi = (nextSourceMs, nextStartMs, nextEndMs) => {
      this._syncSfxTimelineDom(nextSourceMs, nextStartMs, nextEndMs);
    };

    const refreshSfxProbe = async (fileSrc, { markDirty = false } = {}) => {
      const trimmed = typeof fileSrc === "string" ? fileSrc.trim() : "";
      if (!trimmed) {
        const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
        if (st?.choreography?.audio) st.choreography.audio.sfxSourceDurationMs = null;
        this._renderSfxWaveformBars(getFallbackWaveformBars());
        syncSfxDurationUi(0);
        return;
      }
      const readoutEl = root.querySelector("[data-sfx-source-duration]");
      if (readoutEl && !Number(root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value)) {
        readoutEl.textContent = "...";
        readoutEl.classList.remove("hidden");
      }
      const { durationMs: probedMs, peaks } = await probeAudioWaveform(trimmed);
      if (!this.element || root.querySelector('[name="stage.choreography.audio.sfxFile"]')?.value?.trim() !== trimmed) {
        return;
      }
      this._renderSfxWaveformBars(peaks);
      const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
      if (st?.choreography?.audio && probedMs) {
        st.choreography.audio.sfxSourceDurationMs = probedMs;
      }
      const startInputEl = root.querySelector('[name="stage.choreography.audio.sfxStartMs"]');
      const endInputEl = root.querySelector('[name="stage.choreography.audio.sfxEndMs"]');
      const limitEnabled = Boolean(root.querySelector('[name="stage.choreography.audio.sfxMaxDurationEnabled"]')?.checked);
      let nextStart = Number(startInputEl?.value) || 0;
      let nextEnd = Number(endInputEl?.value) || 2000;
      if (probedMs && (!limitEnabled || markDirty || nextEnd > probedMs)) {
        if (!limitEnabled || markDirty) {
          nextStart = 0;
          nextEnd = probedMs;
        } else {
          nextEnd = Math.min(nextEnd, probedMs);
          nextStart = Math.min(nextStart, Math.max(0, nextEnd - 50));
        }
        if (startInputEl) startInputEl.value = String(nextStart);
        if (endInputEl) endInputEl.value = String(nextEnd);
        if (st?.choreography?.audio) {
          st.choreography.audio.sfxStartMs = nextStart;
          st.choreography.audio.sfxEndMs = nextEnd;
          st.choreography.audio.sfxMaxDurationMs = Math.max(1, nextEnd - nextStart);
        }
        if (markDirty) markDirtyUi();
      }
      const effectiveSourceMs = probedMs ?? (Number(root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value) || 0);
      syncSfxDurationUi(effectiveSourceMs, nextStart, nextEnd);
    };

    const timelineEl = root.querySelector("[data-sfx-timeline]");
    if (timelineEl) {
      const minGapMs = 50;
      const getTimelineTotal = () => {
        const sourceMs = Number(root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value) || 0;
        const endMs = Number(root.querySelector('[name="stage.choreography.audio.sfxEndMs"]')?.value) || 2000;
        return sourceMs > 0 ? sourceMs : Math.max(10000, endMs);
      };
      const applyHandlePosition = (which, targetMs) => {
        const totalMs = getTimelineTotal();
        const startInputEl = root.querySelector('[name="stage.choreography.audio.sfxStartMs"]');
        const endInputEl = root.querySelector('[name="stage.choreography.audio.sfxEndMs"]');
        let curStart = Number(startInputEl?.value) || 0;
        let curEnd = Number(endInputEl?.value) || totalMs;
        if (which === "in") {
          curStart = Math.min(Math.max(0, targetMs), Math.max(0, curEnd - minGapMs));
        } else {
          curEnd = Math.max(Math.min(totalMs, targetMs), Math.min(totalMs, curStart + minGapMs));
        }
        markDirtyUi();
        const sourceMs = Number(root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value) || 0;
        syncSfxDurationUi(sourceMs, curStart, curEnd);
      };

      const startDrag = (which, pointerEvent) => {
        pointerEvent.preventDefault();
        const rect = timelineEl.getBoundingClientRect();
        if (!rect.width) return;
        const win = globalThis.window ?? root.ownerDocument?.defaultView;
        const updateFromClientX = (clientX, snap = true) => {
          const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
          const totalMs = getTimelineTotal();
          let ms = ratio * totalMs;
          if (snap) ms = Math.round(ms / 25) * 25;
          applyHandlePosition(which, Math.round(ms));
        };
        updateFromClientX(pointerEvent.clientX, !pointerEvent.shiftKey);
        const onMove = (ev) => updateFromClientX(ev.clientX, !ev.shiftKey);
        const onEnd = () => {
          win?.removeEventListener?.("pointermove", onMove);
          win?.removeEventListener?.("pointerup", onEnd);
          win?.removeEventListener?.("pointercancel", onEnd);
          this._stopMediaPreview("sfx");
          this._captureFormIntoDraft();
        };
        win?.addEventListener?.("pointermove", onMove);
        win?.addEventListener?.("pointerup", onEnd);
        win?.addEventListener?.("pointercancel", onEnd);
      };

      timelineEl.addEventListener("pointerdown", (ev) => {
        const handle = ev.target.closest?.("[data-sfx-handle]");
        if (handle) {
          startDrag(handle.dataset.sfxHandle, ev);
          return;
        }
        const rect = timelineEl.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
        const totalMs = getTimelineTotal();
        const clickMs = Math.round(ratio * totalMs);
        this._lastScrubMs = clickMs;
        void this._auditionSfxFrom({ kind: "sfxFull", startMs: clickMs });
      });

      timelineEl.querySelectorAll("[data-sfx-handle]").forEach((handle) => {
        handle.addEventListener("keydown", (ev) => {
          const step = ev.shiftKey ? 250 : 50;
          const which = handle.dataset.sfxHandle;
          const totalMs = getTimelineTotal();
          const curStart = Number(root.querySelector('[name="stage.choreography.audio.sfxStartMs"]')?.value) || 0;
          const curEnd = Number(root.querySelector('[name="stage.choreography.audio.sfxEndMs"]')?.value) || totalMs;
          const curVal = which === "in" ? curStart : curEnd;
          if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
            ev.preventDefault();
            applyHandlePosition(which, curVal - step);
            this._captureFormIntoDraft();
          } else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
            ev.preventDefault();
            applyHandlePosition(which, curVal + step);
            this._captureFormIntoDraft();
          } else if (ev.key === "Home") {
            ev.preventDefault();
            applyHandlePosition(which, which === "in" ? 0 : curStart + minGapMs);
            this._captureFormIntoDraft();
          } else if (ev.key === "End") {
            ev.preventDefault();
            applyHandlePosition(which, which === "in" ? Math.max(0, curEnd - minGapMs) : totalMs);
            this._captureFormIntoDraft();
          }
        });
      });
    }

    const initialSfxFile = root.querySelector('[name="stage.choreography.audio.sfxFile"]')?.value?.trim();
    if (initialSfxFile && !getCachedAudioWaveform(initialSfxFile)) {
      void refreshSfxProbe(initialSfxFile, { markDirty: false });
    }

    // Keep draft synchronized with inline field edits and surface dirty indicator immediately
    root.querySelectorAll("[data-stage-field]").forEach((el) => {
      el.addEventListener("input", () => {
        markDirtyUi();
        if (el.name === "stage.label") {
          const previewLabel = root.querySelector("[data-stage-preview-label]");
          if (previewLabel) previewLabel.textContent = el.value.trim() || `Stage ${this._editingStageIndex}`;
        }
        if (el.matches?.("[data-volume-slider]")) {
          const pct = `${Math.round((Number(el.value) || 0) * 100)}%`;
          el.setAttribute("aria-valuetext", pct);
          const readout = root.querySelector(`[data-volume-readout="${el.name}"]`);
          if (readout) readout.textContent = pct;
        }
        if (el.name === "stage.visuals.tokenImg" || el.name === "stage.visuals.actorImg") {
          this._syncImageFieldPreviewDom(root, el.name, el.value);
          this._captureFormIntoDraft();
        }
        if (
          el.name === "stage.choreography.audio.sfxStartMs"
          || el.name === "stage.choreography.audio.sfxEndMs"
          || el.name === "stage.choreography.audio.sfxFadeOutMs"
        ) {
          const sourceMs = Number(root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value) || 0;
          syncSfxDurationUi(sourceMs);
        }
      });

      el.addEventListener("change", () => {
        markDirtyUi();
        if (el.name === "stage.choreography.audio.sfxFadeOut") {
          const sourceMs = Number(root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value) || 0;
          syncSfxDurationUi(sourceMs);
        }
        if (el.name === "stage.choreography.audio.sfxFile") {
          this._stopMediaPreview("sfx");
          const sourceInput = root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]');
          if (sourceInput) sourceInput.value = "";
          void refreshSfxProbe(el.value, { markDirty: true });
        } else if (el.name === "stage.choreography.audio.ambientFile") {
          this._stopMediaPreview("ambient");
        } else if (el.name === "stage.choreography.burst.file") {
          this._stopMediaPreview("burst");
        } else if (el.name === "stage.choreography.aura.file") {
          this._stopMediaPreview("aura");
        }
        if (el.name === "stage.visuals.ring.enabled" && el.checked) {
          const overrideCb = root.querySelector('[name="stage.visuals.ring.override"]');
          if (overrideCb && !overrideCb.checked) overrideCb.checked = true;
        }
        if (el.matches?.("[data-toggle-section]")) {
          const key = el.dataset.toggleSection;
          root.querySelectorAll(`[data-toggle-body="${key}"]`).forEach((body) => {
            body.classList.toggle("hidden", !el.checked);
          });
          const badge = root.querySelector(`[data-toggle-badge="${key}"]`);
          if (badge) {
            badge.textContent = el.checked
              ? localize("SUPA_TRANSFORM.Choreography.EnabledBadge")
              : localize("SUPA_TRANSFORM.Choreography.DisabledBadge");
            badge.classList.toggle("badge-secondary", el.checked);
            badge.classList.toggle("badge-outline", !el.checked);
          }
        }
        if (el.name === "stage.visuals.tokenImg" || el.name === "stage.visuals.actorImg") {
          this._syncImageFieldPreviewDom(root, el.name, el.value);
        }
        this._captureFormIntoDraft();
      });
    });
  }

  async _confirmLeaveDirty(mode = "switch") {
    if (!this._isDirty) return true;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait) return true;

    const name = escapeHtml(this._draftProfile?.name ?? "");
    const contentKey = mode === "trigger"
      ? "SUPA_TRANSFORM.Dialogs.UnsavedGuardTriggerContent"
      : "SUPA_TRANSFORM.Dialogs.UnsavedGuardSwitchContent";

    const choice = await DialogV2.wait({
      window: { title: localize("SUPA_TRANSFORM.Dialogs.UnsavedGuardTitle") },
      classes: [MODULE_ID],
      content: `<p class="p-2 text-sm">${format(contentKey, { name })}</p>`,
      buttons: [
        {
          action: "save",
          label: localize("SUPA_TRANSFORM.Dialogs.SaveAndContinue"),
          default: true,
          callback: () => "save"
        },
        {
          action: "discard",
          label: localize("SUPA_TRANSFORM.Dialogs.DiscardAndContinue"),
          callback: () => "discard"
        },
        {
          action: "cancel",
          label: localize("SUPA_TRANSFORM.Dialogs.Cancel"),
          callback: () => "cancel"
        }
      ],
      rejectClose: false
    });

    if (choice === "save") {
      await TransformationManagerApp.#onSubmit.call(this);
      return true;
    }
    if (choice === "discard") {
      this._isDirty = false;
      return true;
    }
    return false;
  }

  _syncImageFieldPreviewDom(root, fieldName, rawValue) {
    if (!root?.querySelector) return;
    const nextSrc = String(rawValue ?? "").trim();
    const thumb = root.querySelector(`[data-field-thumb="${fieldName}"]`);
    const placeholder = root.querySelector(`[data-field-placeholder="${fieldName}"]`);
    if (thumb) {
      thumb.src = nextSrc;
      thumb.classList.toggle("hidden", !nextSrc);
    }
    if (placeholder) {
      placeholder.classList.toggle("hidden", Boolean(nextSrc));
    }
    const previewImg = root.querySelector(`[data-stage-preview-img="${fieldName}"]`);
    if (previewImg) {
      previewImg.src = nextSrc || previewImg.dataset.baseSrc || "";
      previewImg.classList.toggle("opacity-60", !nextSrc);
    }
  }

  _applyStageFieldValue({ profileId = null, stageIndex = null, fieldPath, value }) {
    if (!fieldPath?.startsWith?.("stage.")) return false;
    if (!this._draftProfile || (profileId && this._draftProfile.id !== profileId)) return false;

    const targetIndex = Number(stageIndex ?? this._editingStageIndex);
    const idx = this._draftProfile.stages.findIndex((s) => s.index === targetIndex);
    if (idx < 0) return false;

    const updatedStage = globalThis.foundry?.utils?.deepClone?.(this._draftProfile.stages[idx])
      ?? structuredClone(this._draftProfile.stages[idx]);
    const subPath = fieldPath.slice("stage.".length);
    if (globalThis.foundry?.utils?.setProperty) {
      globalThis.foundry.utils.setProperty(updatedStage, subPath, value);
    } else {
      const parts = subPath.split(".");
      let cursor = updatedStage;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cursor[parts[i]] || typeof cursor[parts[i]] !== "object") cursor[parts[i]] = {};
        cursor = cursor[parts[i]];
      }
      cursor[parts[parts.length - 1]] = value;
    }

    this._draftProfile.stages[idx] = normalizeStage(updatedStage, targetIndex);
    this._isDirty = true;

    const root = this.element;
    if (root?.querySelector) {
      const footer = root.querySelector("[data-dirty-indicator]");
      if (footer) footer.dataset.dirty = "true";
      if (this._editingStageIndex === targetIndex) {
        const liveInput = root.querySelector(`[name="${fieldPath}"]`);
        if (liveInput && liveInput.isConnected !== false) {
          liveInput.value = value ?? "";
          if (fieldPath === "stage.visuals.tokenImg" || fieldPath === "stage.visuals.actorImg") {
            this._syncImageFieldPreviewDom(root, fieldPath, value);
          }
        }
      }
    }
    return true;
  }

  _captureFormIntoDraft(explicitFormData = null) {
    if (!this._draftProfile || this._suppressFormCapture) return;
    let data = explicitFormData?.object ?? null;
    if (!data && this.element) {
      const form = (this.element.tagName === "FORM" ? this.element : null)
        ?? this.form
        ?? this.element.querySelector?.("form")
        ?? this.element;
      const FormDataExtendedClass = getFormDataExtendedClass();
      if (!FormDataExtendedClass || !form) return;
      data = new FormDataExtendedClass(form).object ?? {};
    }
    if (!data) return;

    const expanded = globalThis.foundry?.utils?.expandObject?.(data) ?? data;
    const st = this._draftProfile.stages.find((s) => s.index === this._editingStageIndex);
    if (!st || !expanded.stage) return;

    const merged = globalThis.foundry?.utils?.mergeObject?.(st, expanded.stage, { inplace: false }) ?? {
      ...st,
      ...expanded.stage
    };
    if (this._activeTab === "bonuses" && expanded.stage.bonuses && expanded.stage.bonuses.linkedEffectIds === undefined) {
      merged.bonuses.linkedEffectIds = [];
    }
    const idx = this._draftProfile.stages.findIndex((s) => s.index === this._editingStageIndex);
    if (idx >= 0) {
      this._draftProfile.stages[idx] = normalizeStage(merged, this._editingStageIndex);
    }
  }

  static async #onSubmit(event, _form, formData) {
    event?.preventDefault?.();
    this._captureFormIntoDraft(formData);
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    if (!actor || !this._draftProfile) return;

    const existing = getActorProfiles(actor);
    const normalized = validateAndNormalizeProfile(this._draftProfile);
    const idx = existing.findIndex((p) => p.id === normalized.id);
    if (idx >= 0) existing[idx] = normalized;
    else existing.push(normalized);

    await saveActorProfiles(actor, existing);
    this._draftProfile = normalized;
    this._isDirty = false;

    if (getSetting(SETTINGS.AUTO_GENERATE_MACROS, false)) {
      const macroMode = getSetting(SETTINGS.AUTO_GENERATE_MACRO_MODE, "per_stage");
      const linked = findLinkedMacros({ actorUuid: actor.uuid, profileId: normalized.id });
      if (linked.length === 0) await generateMacrosForProfile({ actor, profile: normalized, mode: macroMode });
      else await syncMacrosForProfile({ actor, profile: normalized });
    } else {
      await syncMacrosForProfile({ actor, profile: normalized });
    }

    globalThis.ui?.notifications?.info?.(
      format("SUPA_TRANSFORM.Notifications.ProfileSaved", { name: normalized.name })
    );
    this.render();
  }

  static #onSetActorFilter(_ev, target) {
    this._captureFormIntoDraft();
    this._actorFilter = target.dataset.value || "all";
    this.render();
  }

  static #onResetFilters() {
    this._captureFormIntoDraft();
    this._searchQuery = "";
    this._actorFilter = "all";
    this._folderFilter = "";
    this._typeFilter = "";
    this.render();
  }

  static #onDiscardChanges() {
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    if (!actor) return;
    this._syncDraftFromActor(actor, this._selectedProfileId);
    this.render();
  }

  static async #onToggleFavorite(_ev, target) {
    const actorId = target?.dataset?.actorId;
    if (!actorId) return;
    this._captureFormIntoDraft();
    const allActors = globalThis.game?.actors?.contents ?? [];
    await toggleActorFavorite(actorId, allActors);
    this.render();
  }

  static async #onSelectActor(_ev, target) {
    if (target.dataset.actorId === this._selectedActorId) return;
    if (!(await this._confirmLeaveDirty("switch"))) return;
    const actor = globalThis.game?.actors?.get?.(target.dataset.actorId);
    if (!actor) return;
    this._selectedActorId = actor.id;
    this._selectedTokenUuid = null;
    this._syncDraftFromActor(actor);
    this.render();
  }

  static async #onSelectProfile(_ev, target) {
    if (target.dataset.profileId === this._selectedProfileId) return;
    if (!(await this._confirmLeaveDirty("switch"))) return;
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    if (!actor) return;
    this._syncDraftFromActor(actor, target.dataset.profileId);
    this.render();
  }

  static async #onNewProfile() {
    if (!(await this._confirmLeaveDirty("switch"))) return;
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    if (!actor) return;
    const profiles = getActorProfiles(actor);
    const created = createDefaultProfile({
      name: `${localize("SUPA_TRANSFORM.Manager.NewProfile")} ${profiles.length + 1}`
    });
    profiles.push(created);
    await saveActorProfiles(actor, profiles);
    this._syncDraftFromActor(actor, created.id);
    this.render();
  }

  static async #onDuplicateProfile() {
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    if (!actor || !this._draftProfile) return;
    this._captureFormIntoDraft();
    const cloned = importProfileJson(exportProfileJson(this._draftProfile));
    cloned.name = `${this._draftProfile.name} (Copy)`;
    const profiles = getActorProfiles(actor);
    profiles.push(cloned);
    await saveActorProfiles(actor, profiles);
    this._syncDraftFromActor(actor, cloned.id);
    globalThis.ui?.notifications?.info?.(
      format("SUPA_TRANSFORM.Notifications.ProfileDuplicated", { name: cloned.name })
    );
    this.render();
  }

  static async #onRenameProfile() {
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!actor || !this._draftProfile || !DialogV2?.wait) return;

    let nextName = this._draftProfile.name;
    const result = await DialogV2.wait({
      window: { title: localize("SUPA_TRANSFORM.Manager.RenameProfile") },
      classes: [MODULE_ID],
      content: `<div class="p-2"><input type="text" name="profileName" class="input w-full" value="${escapeHtml(this._draftProfile.name)}" /></div>`,
      buttons: [
        {
          action: "save",
          label: localize("SUPA_TRANSFORM.Dialogs.Confirm"),
          default: true,
          callback: (_e, button) => button.form?.querySelector('[name="profileName"]')?.value
        },
        { action: "cancel", label: localize("SUPA_TRANSFORM.Dialogs.Cancel") }
      ],
      rejectClose: false
    });
    if (typeof result === "string" && result.trim()) {
      this._captureFormIntoDraft();
      nextName = result.trim();
      this._draftProfile.name = nextName;
      const profiles = getActorProfiles(actor).map((p) => (p.id === this._draftProfile.id ? { ...p, name: nextName } : p));
      await saveActorProfiles(actor, profiles);
      await syncMacrosForProfile({ actor, profile: this._draftProfile });
      this.render();
    }
  }

  static async #onDeleteProfile(_ev, target) {
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const profiles = actor ? getActorProfiles(actor) : [];
    const targetId = target?.dataset?.profileId || this._draftProfile?.id;
    const targetProfile = profiles.find((p) => p.id === targetId) ?? this._draftProfile;
    if (!actor || !targetProfile) return;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;

    const confirmed = DialogV2?.confirm
      ? await DialogV2.confirm({
          window: { title: localize("SUPA_TRANSFORM.Dialogs.DeleteProfileTitle") },
          classes: [MODULE_ID],
          content: `<p class="p-2 text-sm">${escapeHtml(format("SUPA_TRANSFORM.Dialogs.DeleteProfileContent", { name: targetProfile.name }))}</p>`,
          yes: { label: localize("SUPA_TRANSFORM.Dialogs.Confirm"), default: true },
          no: { label: localize("SUPA_TRANSFORM.Dialogs.Cancel") },
          rejectClose: false
        })
      : true;
    if (!confirmed) return;

    const deletedId = targetProfile.id;
    const deletedName = targetProfile.name;
    const remaining = profiles.filter((p) => p.id !== deletedId);
    await saveActorProfiles(actor, remaining);

    const linked = findLinkedMacros({ actorUuid: actor.uuid, profileId: deletedId });
    if (linked.length > 0 && DialogV2?.confirm) {
      const delMacros = await DialogV2.confirm({
        window: { title: localize("SUPA_TRANSFORM.Macros.CleanupTitle") },
        classes: [MODULE_ID],
        content: `<p class="p-2 text-sm">${escapeHtml(format("SUPA_TRANSFORM.Macros.CleanupContent", { count: linked.length, target: deletedName }))}</p>`,
        yes: { label: localize("SUPA_TRANSFORM.Macros.CleanupConfirm"), default: true },
        no: { label: localize("SUPA_TRANSFORM.Macros.CleanupKeep") },
        rejectClose: false
      });
      if (delMacros) await deleteLinkedMacros({ actorUuid: actor.uuid, profileId: deletedId });
    }

    globalThis.ui?.notifications?.info?.(
      format("SUPA_TRANSFORM.Notifications.ProfileDeleted", { name: deletedName })
    );
    const preserveId = this._selectedProfileId !== deletedId ? this._selectedProfileId : null;
    this._syncDraftFromActor(actor, preserveId);
    this.render();
  }

  static async #onCopyProfile() {
    if (!this._draftProfile) return;
    this._captureFormIntoDraft();
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const actors = (globalThis.game?.actors?.contents ?? []).filter((a) => a.id !== this._selectedActorId);
    if (!DialogV2?.wait || actors.length === 0) return;

    const optionsHtml = actors
      .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`)
      .join("");
    const targetActorId = await DialogV2.wait({
      window: { title: localize("SUPA_TRANSFORM.Dialogs.CopyProfileTitle") },
      classes: [MODULE_ID],
      content: `<div class="p-2"><label class="text-xs font-semibold">${escapeHtml(localize("SUPA_TRANSFORM.Dialogs.CopyProfileTarget"))}</label><select name="targetActorId" class="select w-full mt-1">${optionsHtml}</select></div>`,
      buttons: [
        {
          action: "copy",
          label: localize("SUPA_TRANSFORM.Dialogs.Confirm"),
          default: true,
          callback: (_e, btn) => btn.form?.querySelector('[name="targetActorId"]')?.value
        },
        { action: "cancel", label: localize("SUPA_TRANSFORM.Dialogs.Cancel") }
      ],
      rejectClose: false
    });

    const targetActor = globalThis.game?.actors?.get?.(targetActorId);
    if (!targetActor) return;
    const imported = importProfileJson(exportProfileJson(this._draftProfile));
    const list = getActorProfiles(targetActor);
    list.push(imported);
    await saveActorProfiles(targetActor, list);
    globalThis.ui?.notifications?.info?.(
      format("SUPA_TRANSFORM.Notifications.ProfileCopied", { name: imported.name, actor: targetActor.name })
    );
  }

  static async #onExportJson() {
    if (!this._draftProfile) return;
    this._captureFormIntoDraft();
    const json = exportProfileJson(this._draftProfile);
    if (globalThis.navigator?.clipboard?.writeText) {
      await globalThis.navigator.clipboard.writeText(json);
      globalThis.ui?.notifications?.info?.(localize("SUPA_TRANSFORM.Notifications.ExportCopied"));
      return;
    }
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    await DialogV2?.wait?.({
      window: { title: localize("SUPA_TRANSFORM.Manager.ExportJson") },
      classes: [MODULE_ID],
      content: `<textarea class="textarea w-full h-56 font-mono text-xs" readonly>${escapeHtml(json)}</textarea>`,
      buttons: [{ action: "ok", label: localize("SUPA_TRANSFORM.Dialogs.Confirm"), default: true }]
    });
  }

  static async #onImportJson() {
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!actor || !DialogV2?.wait) return;

    const raw = await DialogV2.wait({
      window: { title: localize("SUPA_TRANSFORM.Dialogs.ImportJsonTitle") },
      classes: [MODULE_ID],
      content: `<div class="p-2"><textarea name="jsonInput" class="textarea w-full h-48 font-mono text-xs" placeholder="${escapeHtml(localize("SUPA_TRANSFORM.Dialogs.ImportJsonPlaceholder"))}"></textarea></div>`,
      buttons: [
        {
          action: "import",
          label: localize("SUPA_TRANSFORM.Dialogs.Confirm"),
          default: true,
          callback: (_e, btn) => btn.form?.querySelector('[name="jsonInput"]')?.value
        },
        { action: "cancel", label: localize("SUPA_TRANSFORM.Dialogs.Cancel") }
      ],
      rejectClose: false
    });
    if (typeof raw !== "string" || !raw.trim()) return;

    try {
      const imported = importProfileJson(raw);
      const list = getActorProfiles(actor);
      list.push(imported);
      await saveActorProfiles(actor, list);
      this._syncDraftFromActor(actor, imported.id);
      globalThis.ui?.notifications?.info?.(
        format("SUPA_TRANSFORM.Notifications.ProfileImported", { name: imported.name })
      );
      this.render();
    } catch {
      globalThis.ui?.notifications?.error?.(localize("SUPA_TRANSFORM.Notifications.InvalidJson"));
    }
  }

  static async #onGenerateMacros() {
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!actor || !this._draftProfile || !DialogV2?.wait) return;

    const mode = await DialogV2.wait({
      window: { title: localize("SUPA_TRANSFORM.Macros.ModePromptTitle") },
      classes: [MODULE_ID],
      content: `<p class="p-2 text-sm">${escapeHtml(format("SUPA_TRANSFORM.Macros.ModePromptContent", { profile: this._draftProfile.name }))}</p>`,
      buttons: [
        { action: "single", label: localize("SUPA_TRANSFORM.Macros.GenerateSingle"), callback: () => "single" },
        {
          action: "per_stage",
          label: format("SUPA_TRANSFORM.Macros.GeneratePerStage", { count: this._draftProfile.stages.length }),
          default: true,
          callback: () => "per_stage"
        }
      ],
      rejectClose: false
    });
    if (!mode) return;
    await generateMacrosForProfile({ actor, profile: this._draftProfile, mode });
  }

  static #onOpenCompendium() {
    const pack = globalThis.game?.packs?.get?.(`${MODULE_ID}.transformation-macros`);
    if (!pack) {
      globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.CompendiumMissing"));
      return;
    }
    pack.render?.(true);
  }

  static async #onActivateStage(_ev, target) {
    if (!(await this._confirmLeaveDirty("trigger"))) return;
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const tokenDoc = await this._resolveLiveTokenDoc(actor);
    if (!tokenDoc || !this._draftProfile) return;
    await activateStage({
      tokenDoc,
      profileId: this._draftProfile.id,
      stageIndex: Number(target.dataset.stageIndex),
      choreographyAdapter: createChoreographyAdapter()
    });
    this.render();
  }

  static async #onNextStage() {
    if (!(await this._confirmLeaveDirty("trigger"))) return;
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const tokenDoc = await this._resolveLiveTokenDoc(actor);
    if (!tokenDoc) return;
    await nextStage({ tokenDoc, profileId: this._draftProfile?.id, choreographyAdapter: createChoreographyAdapter() });
    this.render();
  }

  static async #onPreviousStage() {
    if (!(await this._confirmLeaveDirty("trigger"))) return;
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const tokenDoc = await this._resolveLiveTokenDoc(actor);
    if (!tokenDoc) return;
    await previousStage({ tokenDoc, profileId: this._draftProfile?.id, choreographyAdapter: createChoreographyAdapter() });
    this.render();
  }

  static async #onRevertBase() {
    if (!(await this._confirmLeaveDirty("trigger"))) return;
    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const tokenDoc = await this._resolveLiveTokenDoc(actor, { preferTransformed: true });
    if (!tokenDoc && !actor) return;
    await revertToBase({ tokenDoc, actor, choreographyAdapter: createChoreographyAdapter() });
    this.render();
  }

  static #onSelectStage(_ev, target) {
    this._captureFormIntoDraft();
    this._editingStageIndex = Number(target.dataset.stageIndex) || 1;
    this.render();
  }

  static #onAddStage() {
    if (!this._draftProfile || this._draftProfile.stages.length >= MAX_STAGES) return;
    this._captureFormIntoDraft();
    const nextIdx = this._draftProfile.stages.length + 1;
    this._draftProfile.stages.push(createDefaultStage(nextIdx));
    this._editingStageIndex = nextIdx;
    this._isDirty = true;
    this.render();
  }

  static #onDuplicateStage() {
    if (!this._draftProfile || this._draftProfile.stages.length >= MAX_STAGES) return;
    this._captureFormIntoDraft();
    const src = this._draftProfile.stages.find((s) => s.index === this._editingStageIndex);
    if (!src) return;
    const nextIdx = this._draftProfile.stages.length + 1;
    this._draftProfile.stages.push(cloneStageForAppend(src, nextIdx));
    this._editingStageIndex = nextIdx;
    this._isDirty = true;
    this.render();
  }

  static #onMoveStageUp() {
    if (!this._draftProfile || this._editingStageIndex <= 1) return;
    this._captureFormIntoDraft();
    const i = this._editingStageIndex - 1;
    const stages = this._draftProfile.stages;
    [stages[i - 1], stages[i]] = [stages[i], stages[i - 1]];
    stages.forEach((s, idx) => { s.index = idx + 1; });
    this._editingStageIndex = i;
    this._isDirty = true;
    this.render();
  }

  static #onMoveStageDown() {
    if (!this._draftProfile || this._editingStageIndex >= this._draftProfile.stages.length) return;
    this._captureFormIntoDraft();
    const i = this._editingStageIndex - 1;
    const stages = this._draftProfile.stages;
    [stages[i], stages[i + 1]] = [stages[i + 1], stages[i]];
    stages.forEach((s, idx) => { s.index = idx + 1; });
    this._editingStageIndex = i + 2;
    this._isDirty = true;
    this.render();
  }

  static async #onDeleteStage() {
    if (!this._draftProfile || this._draftProfile.stages.length <= 1) return;
    this._captureFormIntoDraft();
    const targetStage = this._draftProfile.stages.find((s) => s.index === this._editingStageIndex);
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const confirmed = DialogV2?.confirm
      ? await DialogV2.confirm({
          window: { title: localize("SUPA_TRANSFORM.Dialogs.DeleteStageTitle") },
          classes: [MODULE_ID],
          content: `<p class="p-2 text-sm">${escapeHtml(format("SUPA_TRANSFORM.Dialogs.DeleteStageContent", { index: this._editingStageIndex, name: targetStage?.label ?? "" }))}</p>`,
          yes: { label: localize("SUPA_TRANSFORM.Dialogs.Confirm"), default: true },
          no: { label: localize("SUPA_TRANSFORM.Dialogs.Cancel") },
          rejectClose: false
        })
      : true;
    if (!confirmed) return;

    this._draftProfile.stages = this._draftProfile.stages
      .filter((s) => s.index !== this._editingStageIndex)
      .map((s, idx) => ({ ...s, index: idx + 1 }));
    this._editingStageIndex = Math.min(this._editingStageIndex, this._draftProfile.stages.length);
    this._isDirty = true;
    this.render();
  }

  static #onSetEditorTab(_ev, target) {
    this._captureFormIntoDraft();
    this._activeTab = target.dataset.tab || "visuals";
    this.render();
  }

  static #onAddEffectRule() {
    this._captureFormIntoDraft();
    const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
    if (!st) return;
    st.bonuses.managedEffects.push({
      key: getSystemPresets().effectKeys[0] ?? "",
      type: "add",
      value: "0",
      priority: null
    });
    this._isDirty = true;
    this.render();
  }

  static #onRemoveEffectRule(_ev, target) {
    this._captureFormIntoDraft();
    const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
    const idx = Number(target.dataset.ruleIndex);
    if (!st || !Number.isInteger(idx)) return;
    st.bonuses.managedEffects.splice(idx, 1);
    this._isDirty = true;
    this.render();
  }

  static #onApplyPresetKey(_ev, target) {
    this._captureFormIntoDraft();
    const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
    if (!st || !target.dataset.presetKey) return;
    st.bonuses.managedEffects.push({
      key: target.dataset.presetKey,
      type: "add",
      value: "+2",
      priority: null
    });
    this._isDirty = true;
    this.render();
  }

  static #onBrowseFile(_ev, target) {
    const inputName = target.dataset.targetInput;
    const inputEl = this.element?.querySelector?.(`[name="${inputName}"]`);
    const FilePickerClass = globalThis.foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    if (!FilePickerClass || !inputName) return;

    const targetProfileId = this._draftProfile?.id ?? null;
    const targetStageIndex = this._editingStageIndex;
    const targetStage = this._draftProfile?.stages?.find((s) => s.index === targetStageIndex);
    const subPath = inputName.startsWith("stage.") ? inputName.slice("stage.".length) : null;
    const currentFromDraft = subPath && targetStage
      ? subPath.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), targetStage)
      : "";

    const fp = new FilePickerClass({
      type: target.dataset.fileType || "imagevideo",
      current: inputEl?.value || currentFromDraft || "",
      callback: (path) => {
        const appliedToDraft = this._applyStageFieldValue({
          profileId: targetProfileId,
          stageIndex: targetStageIndex,
          fieldPath: inputName,
          value: path
        });
        if (this._editingStageIndex === targetStageIndex) {
          const liveInput = this.element?.querySelector?.(`[name="${inputName}"]`);
          if (liveInput && liveInput.isConnected !== false) {
            liveInput.value = path;
            if (!appliedToDraft || inputName === "stage.choreography.audio.sfxFile") {
              liveInput.dispatchEvent?.(new Event("change", { bubbles: true }));
            }
          }
        }
      }
    });
    fp.render(true);
  }

  _setPreviewButtonState(kind, isPlaying) {
    const root = this.element;
    if (!root?.querySelectorAll) return;
    const labelKey = isPlaying
      ? "SUPA_TRANSFORM.Choreography.PreviewStop"
      : "SUPA_TRANSFORM.Choreography.PreviewPlay";
    const label = localize(labelKey);

    root.querySelectorAll(`[data-action="previewMedia"][data-preview-kind="${kind}"]`).forEach((btn) => {
      if (btn.closest?.("[data-preview-box]")) return;
      btn.setAttribute("aria-pressed", String(isPlaying));
      btn.setAttribute("aria-label", label);
      btn.setAttribute("data-tooltip", label);
      btn.classList.toggle("btn-secondary", isPlaying);
      btn.classList.toggle("btn-outline", !isPlaying);
      const icon = btn.querySelector("i");
      if (icon) {
        icon.classList.toggle("fa-play", !isPlaying);
        icon.classList.toggle("fa-stop", isPlaying);
      }
    });
  }

  _stopMediaPreview(kind) {
    const active = this._mediaPreviews?.get(kind);
    if (active) {
      this._mediaPreviews.delete(kind);
      try {
        active.stop?.();
      } catch {
        // Ignore cleanup errors
      }
    }
    this._setPreviewButtonState(kind, false);
  }

  _stopAllMediaPreviews() {
    if (!this._mediaPreviews) return;
    for (const kind of Array.from(this._mediaPreviews.keys())) {
      this._stopMediaPreview(kind);
    }
  }

  _renderSfxWaveformBars(peaks = []) {
    const waveEl = this.element?.querySelector?.("[data-sfx-waveform]");
    if (!waveEl) return;
    const bars = Array.isArray(peaks) && peaks.length > 0 ? peaks : getFallbackWaveformBars();
    waveEl.innerHTML = bars
      .map((h) => `<span class="supa-sfx-wave-bar" style="height: ${Math.max(12, Math.min(100, Number(h) || 35))}%"></span>`)
      .join("");
  }

  _syncSfxTimelineDom(nextSourceMs, nextStartMs, nextEndMs) {
    const root = this.element;
    if (!root?.querySelector) return;

    const sourceInput = root.querySelector('[name="stage.choreography.audio.sfxSourceDurationMs"]');
    const readoutEl = root.querySelector("[data-sfx-source-duration]");
    const startInputEl = root.querySelector('[name="stage.choreography.audio.sfxStartMs"]');
    const endInputEl = root.querySelector('[name="stage.choreography.audio.sfxEndMs"]');
    const fadeCbEl = root.querySelector('[name="stage.choreography.audio.sfxFadeOut"]');
    const fadeMsEl = root.querySelector('[name="stage.choreography.audio.sfxFadeOutMs"]');

    if (sourceInput) sourceInput.value = nextSourceMs > 0 ? String(nextSourceMs) : "";
    const formatSec = (ms) => `${(Math.max(0, Number(ms) || 0) / 1000).toFixed(2)}s`;

    if (readoutEl) {
      const fileVal = root.querySelector('[name="stage.choreography.audio.sfxFile"]')?.value?.trim();
      if (nextSourceMs > 0) {
        readoutEl.textContent = formatSec(nextSourceMs);
        readoutEl.setAttribute("data-tooltip", format("SUPA_TRANSFORM.Choreography.SfxLoadedDuration", {
          duration: formatDurationMs(nextSourceMs)
        }));
        readoutEl.classList.remove("hidden");
      } else if (fileVal) {
        readoutEl.textContent = "...";
        readoutEl.setAttribute("data-tooltip", localize("SUPA_TRANSFORM.Choreography.SfxDurationUnknown"));
        readoutEl.classList.remove("hidden");
      } else {
        readoutEl.textContent = "";
        readoutEl.removeAttribute?.("data-tooltip");
        readoutEl.classList.add("hidden");
      }
    }

    const m = computeSfxTimelineMetrics({
      sfxSourceDurationMs: nextSourceMs,
      sfxStartMs: nextStartMs ?? startInputEl?.value,
      sfxEndMs: nextEndMs ?? endInputEl?.value,
      sfxFadeOut: Boolean(fadeCbEl?.checked),
      sfxFadeOutMs: fadeMsEl?.value
    });

    if (startInputEl) {
      startInputEl.max = String(Math.max(0, m.endMs - 50));
      if (nextStartMs !== undefined) startInputEl.value = String(m.startMs);
    }
    if (endInputEl) {
      endInputEl.max = String(m.timelineTotalMs);
      if (nextEndMs !== undefined) endInputEl.value = String(m.endMs);
    }

    const dimLeft = root.querySelector("[data-sfx-dim-left]");
    if (dimLeft) dimLeft.style.width = `${m.inPct}%`;
    const dimRight = root.querySelector("[data-sfx-dim-right]");
    if (dimRight) {
      dimRight.style.left = `${m.outPct}%`;
      dimRight.style.width = `${Math.max(0, 100 - m.outPct).toFixed(3)}%`;
    }

    const rangeFill = root.querySelector("[data-sfx-range-fill]");
    if (rangeFill) {
      rangeFill.style.left = `${m.inPct}%`;
      rangeFill.style.width = `${m.rangeWidthPct}%`;
    }
    const fadeFill = root.querySelector("[data-sfx-fade-fill]");
    if (fadeFill) {
      fadeFill.classList.toggle("hidden", m.fadeWidthPct <= 0);
      fadeFill.style.left = `${m.fadeStartPct}%`;
      fadeFill.style.width = `${m.fadeWidthPct}%`;
    }

    const waveBars = root.querySelectorAll("[data-sfx-waveform] .supa-sfx-wave-bar");
    const totalBars = waveBars.length;
    waveBars.forEach((bar, idx) => {
      const posPct = ((idx + 0.5) / totalBars) * 100;
      bar.classList.toggle("supa-sfx-wave-active", posPct >= m.inPct && posPct <= m.outPct);
    });

    const inHandle = root.querySelector('[data-sfx-handle="in"]');
    if (inHandle) {
      inHandle.style.left = `${m.inPct}%`;
      inHandle.setAttribute("aria-valuemax", String(Math.max(0, m.endMs - 50)));
      inHandle.setAttribute("aria-valuenow", String(m.startMs));
      inHandle.setAttribute("aria-valuetext", formatSec(m.startMs));
    }
    const outHandle = root.querySelector('[data-sfx-handle="out"]');
    if (outHandle) {
      outHandle.style.left = `${m.outPct}%`;
      outHandle.setAttribute("aria-valuemin", String(m.startMs + 50));
      outHandle.setAttribute("aria-valuemax", String(m.timelineTotalMs));
      outHandle.setAttribute("aria-valuenow", String(m.endMs));
      outHandle.setAttribute("aria-valuetext", formatSec(m.endMs));
    }

    const inReadout = root.querySelector("[data-sfx-in-readout]");
    if (inReadout) inReadout.textContent = formatSec(m.startMs);
    const outReadout = root.querySelector("[data-sfx-out-readout]");
    if (outReadout) outReadout.textContent = formatSec(m.endMs);
    const clipReadout = root.querySelector("[data-sfx-clip-readout]");
    if (clipReadout) clipReadout.textContent = `${formatSec(m.clipDurationMs)} / ${formatSec(m.timelineTotalMs)}`;
  }

  async _auditionSfxFrom({ kind = "sfxFull", startMs = null } = {}) {
    const root = this.element;
    const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
    const ch = st?.choreography ?? {};
    const rawSrc = (
      root?.querySelector?.('[name="stage.choreography.audio.sfxFile"]')?.value
      ?? ch.audio?.sfxFile
      ?? ""
    ).trim();
    if (!rawSrc) {
      globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.PreviewNoFile"));
      return;
    }

    // Playing either sfx or sfxFull stops the other so two copies of the SFX never overlap
    this._stopMediaPreview("sfx");
    this._stopMediaPreview("sfxFull");

    const resolvedSrc = resolvePreviewMediaPath(rawSrc);
    const rawVol = root?.querySelector?.('[name="stage.choreography.audio.sfxVolume"]')?.value ?? ch.audio?.sfxVolume ?? 0.8;
    const effectiveVolume = getEffectiveAudioVolume(rawVol);
    if (effectiveVolume <= 0) return;

    const sourceMs = Number(root?.querySelector?.('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value ?? ch.audio?.sfxSourceDurationMs) || 0;
    const startInputVal = root?.querySelector?.('[name="stage.choreography.audio.sfxStartMs"]')?.value ?? ch.audio?.sfxStartMs;
    const endInputVal = root?.querySelector?.('[name="stage.choreography.audio.sfxEndMs"]')?.value ?? ch.audio?.sfxEndMs;

    let effStartMs = 0;
    let maxDurationMs = 0;
    let fadeOut = false;
    let fadeOutMs = 0;

    if (kind === "sfx") {
      const limitCb = root?.querySelector?.('[name="stage.choreography.audio.sfxMaxDurationEnabled"]');
      const limitEnabled = limitCb ? Boolean(limitCb.checked) : Boolean(ch.audio?.sfxMaxDurationEnabled);
      const range = resolveSfxPlaybackRange(
        {
          sfxMaxDurationEnabled: limitEnabled,
          sfxStartMs: startInputVal,
          sfxEndMs: endInputVal,
          sfxMaxDurationMs: ch.audio?.sfxMaxDurationMs,
          sfxSourceDurationMs: sourceMs
        },
        sourceMs
      );
      effStartMs = range.startMs;
      maxDurationMs = range.clipDurationMs;
      const fadeCb = root?.querySelector?.('[name="stage.choreography.audio.sfxFadeOut"]');
      fadeOut = fadeCb ? Boolean(fadeCb.checked) : Boolean(ch.audio?.sfxFadeOut);
      fadeOutMs = fadeOut
        ? Math.max(0, Number(root?.querySelector?.('[name="stage.choreography.audio.sfxFadeOutMs"]')?.value ?? ch.audio?.sfxFadeOutMs) || 0)
        : 0;
    } else {
      effStartMs = Math.max(0, Number(startMs) || 0);
    }

    const timelineMetrics = computeSfxTimelineMetrics({
      sfxSourceDurationMs: sourceMs,
      sfxStartMs: startInputVal,
      sfxEndMs: endInputVal,
      sfxFadeOut: fadeOut,
      sfxFadeOutMs: fadeOutMs
    });

    const sound = await playLocalFoundrySound({
      src: resolvedSrc,
      volume: effectiveVolume,
      loop: false,
      startMs: effStartMs
    });
    if (!sound) return;

    let rafId = null;
    const playheadEl = root?.querySelector?.("[data-sfx-playhead]");
    const liveTimeEl = root?.querySelector?.("[data-sfx-live-time]");
    const formatSec = (ms) => `${(Math.max(0, Number(ms) || 0) / 1000).toFixed(2)}s`;
    const trackMs = Number.isFinite(sound.duration) && sound.duration > 0 ? sound.duration * 1000 : 0;
    const animTotalMs = trackMs || timelineMetrics.timelineTotalMs;
    const spanMs = maxDurationMs > 0 ? maxDurationMs : Math.max(0, animTotalMs - effStartMs);
    const startedAtPerf = globalThis.performance?.now?.() ?? Date.now();
    this._sfxPlayheadState = { startedAtPerf, startMs: effStartMs, totalMs: animTotalMs };

    const stopPlayhead = () => {
      this._sfxPlayheadState = null;
      if (rafId !== null && typeof globalThis.cancelAnimationFrame === "function") {
        globalThis.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (playheadEl) playheadEl.classList.add("hidden");
      if (liveTimeEl) liveTimeEl.textContent = "";
    };

    const cancelEnvelope = scheduleSoundPlaybackEnvelope(sound, {
      volume: effectiveVolume,
      startMs: effStartMs,
      maxDurationMs,
      fadeOut,
      fadeOutMs,
      onEnded: () => this._stopMediaPreview(kind)
    });

    if (playheadEl && animTotalMs > 0 && spanMs > 0 && typeof globalThis.requestAnimationFrame === "function") {
      playheadEl.style.left = `${Math.min(100, (effStartMs / animTotalMs) * 100)}%`;
      playheadEl.classList.remove("hidden");
      const tick = () => {
        if (!this._mediaPreviews?.has(kind)) return;
        const now = globalThis.performance?.now?.() ?? Date.now();
        const elapsed = Math.min(spanMs, Math.max(0, now - startedAtPerf));
        const curMs = effStartMs + elapsed;
        const pct = Math.min(100, (curMs / animTotalMs) * 100);
        playheadEl.style.left = `${pct.toFixed(3)}%`;
        if (liveTimeEl) liveTimeEl.textContent = formatSec(curMs);
        if (elapsed < spanMs) rafId = globalThis.requestAnimationFrame(tick);
      };
      rafId = globalThis.requestAnimationFrame(tick);
    }

    const onSoundEnd = () => this._stopMediaPreview(kind);
    sound.addEventListener?.("end", onSoundEnd);
    sound.addEventListener?.("stop", onSoundEnd);

    this._mediaPreviews.set(kind, {
      stop: () => {
        stopPlayhead();
        cancelEnvelope?.();
        sound.removeEventListener?.("end", onSoundEnd);
        sound.removeEventListener?.("stop", onSoundEnd);
        if (sound.playing !== false) sound.stop?.();
      }
    });
    this._setPreviewButtonState(kind, true);
  }

  static async #onPreviewMedia(_ev, target) {
    const kind = target?.dataset?.previewKind;
    if (!kind) return;

    if (this._mediaPreviews?.has(kind)) {
      this._stopMediaPreview(kind);
      return;
    }

    if (kind === "sfx" || kind === "sfxFull") {
      await this._auditionSfxFrom({ kind });
      return;
    }

    const root = this.element;
    const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
    const ch = st?.choreography ?? {};
    const fieldNameByKind = {
      burst: "stage.choreography.burst.file",
      aura: "stage.choreography.aura.file",
      ambient: "stage.choreography.audio.ambientFile"
    };
    const defaultValueByKind = {
      burst: ch.burst?.file,
      aura: ch.aura?.file,
      ambient: ch.audio?.ambientFile
    };

    const rawSrc = (
      root?.querySelector?.(`[name="${fieldNameByKind[kind]}"]`)?.value
      ?? defaultValueByKind[kind]
      ?? ""
    ).trim();

    if (!rawSrc) {
      globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.PreviewNoFile"));
      return;
    }

    const resolvedSrc = resolvePreviewMediaPath(rawSrc);

    if (kind === "ambient") {
      const rawVol = root?.querySelector?.('[name="stage.choreography.audio.ambientVolume"]')?.value ?? ch.audio?.ambientVolume ?? 0.5;
      const effectiveVolume = getEffectiveAudioVolume(rawVol);
      if (effectiveVolume <= 0) return;

      const sound = await playLocalFoundrySound({
        src: resolvedSrc,
        volume: effectiveVolume,
        loop: true,
        startMs: 0
      });
      if (!sound) return;

      const onSoundEnd = () => this._stopMediaPreview(kind);
      sound.addEventListener?.("end", onSoundEnd);
      sound.addEventListener?.("stop", onSoundEnd);

      this._mediaPreviews.set(kind, {
        stop: () => {
          sound.removeEventListener?.("end", onSoundEnd);
          sound.removeEventListener?.("stop", onSoundEnd);
          if (sound.playing !== false) sound.stop?.();
        }
      });
      this._setPreviewButtonState(kind, true);
      return;
    }

    const previewBox = root?.querySelector?.(`[data-preview-box="${kind}"]`);
    const videoEl = previewBox?.querySelector?.("[data-preview-video]");
    const imgEl = previewBox?.querySelector?.("[data-preview-img]");
    if (previewBox && (videoEl || imgEl)) {
      const useVideo = isVideoMediaPath(resolvedSrc) && Boolean(videoEl);
      if (useVideo) {
        if (imgEl) {
          imgEl.classList.add("hidden");
          imgEl.removeAttribute?.("src");
        }
        videoEl.src = resolvedSrc;
        videoEl.loop = true;
        videoEl.muted = true;
        videoEl.classList.remove("hidden");
        void videoEl.play?.()?.catch?.(() => {});
      } else if (imgEl) {
        if (videoEl) {
          videoEl.pause?.();
          videoEl.classList.add("hidden");
          videoEl.removeAttribute?.("src");
        }
        imgEl.src = resolvedSrc;
        imgEl.classList.remove("hidden");
      }
      previewBox.classList.remove("hidden");
    }

    this._mediaPreviews.set(kind, {
      stop: () => {
        if (videoEl) {
          videoEl.pause?.();
          videoEl.classList.add("hidden");
          videoEl.removeAttribute?.("src");
          videoEl.load?.();
        }
        if (imgEl) {
          imgEl.classList.add("hidden");
          imgEl.removeAttribute?.("src");
        }
        previewBox?.classList?.add("hidden");
      }
    });
    this._setPreviewButtonState(kind, true);
  }

  static #onMarkSfxPoint(_ev, target) {
    const which = target?.dataset?.markKind;
    if (which !== "in" && which !== "out") return;
    const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
    const root = this.element;
    const sourceMs = Number(
      root?.querySelector?.('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value
      ?? st?.choreography?.audio?.sfxSourceDurationMs
    ) || 0;
    const totalMs = sourceMs > 0 ? sourceMs : 10000;

    let currentMs = this._lastScrubMs ?? 0;
    if (this._sfxPlayheadState) {
      const now = globalThis.performance?.now?.() ?? Date.now();
      const elapsed = Math.max(0, now - this._sfxPlayheadState.startedAtPerf);
      currentMs = Math.min(totalMs, Math.round(this._sfxPlayheadState.startMs + elapsed));
    }

    let nextStart = Number(root?.querySelector?.('[name="stage.choreography.audio.sfxStartMs"]')?.value ?? st?.choreography?.audio?.sfxStartMs) || 0;
    let nextEnd = Number(root?.querySelector?.('[name="stage.choreography.audio.sfxEndMs"]')?.value ?? st?.choreography?.audio?.sfxEndMs) || totalMs;
    const minGap = 50;

    if (which === "in") {
      nextStart = Math.max(0, Math.min(currentMs, totalMs - minGap));
      if (nextEnd <= nextStart + minGap) nextEnd = Math.min(totalMs, nextStart + 1000);
    } else {
      nextEnd = Math.min(totalMs, Math.max(currentMs, nextStart + minGap));
    }

    if (st?.choreography?.audio) {
      st.choreography.audio.sfxStartMs = nextStart;
      st.choreography.audio.sfxEndMs = nextEnd;
      st.choreography.audio.sfxMaxDurationMs = Math.max(1, nextEnd - nextStart);
    }
    this._isDirty = true;
    const footer = root?.querySelector?.("[data-dirty-indicator]");
    if (footer) footer.dataset.dirty = "true";
    this._syncSfxTimelineDom(sourceMs, nextStart, nextEnd);
    this._captureFormIntoDraft();
  }

  static #onResetSfxRange() {
    const st = this._draftProfile?.stages?.find((s) => s.index === this._editingStageIndex);
    const root = this.element;
    const sourceMs = Number(
      root?.querySelector?.('[name="stage.choreography.audio.sfxSourceDurationMs"]')?.value
      ?? st?.choreography?.audio?.sfxSourceDurationMs
    ) || 2000;
    if (st?.choreography?.audio) {
      st.choreography.audio.sfxStartMs = 0;
      st.choreography.audio.sfxEndMs = sourceMs;
      st.choreography.audio.sfxMaxDurationMs = sourceMs;
    }
    this._stopMediaPreview("sfx");
    this._stopMediaPreview("sfxFull");
    this._isDirty = true;
    const footer = root?.querySelector?.("[data-dirty-indicator]");
    if (footer) footer.dataset.dirty = "true";
    if (root?.querySelector) {
      this._syncSfxTimelineDom(sourceMs, 0, sourceMs);
      this._captureFormIntoDraft();
    } else {
      this.render();
    }
  }

  static async #onOpenTokenizer(_ev, target) {
    const mod = globalThis.game?.modules?.get?.("tokenizer-2");
    const openStandalone = mod?.active
      ? (mod.api?.openEditorStandalone ?? globalThis.Tokenizer2?.openEditorStandalone)
      : null;

    if (typeof openStandalone !== "function") {
      globalThis.ui?.notifications?.warn?.(localize("SUPA_TRANSFORM.Notifications.TokenizerMissing"));
      return;
    }

    const actor = globalThis.game?.actors?.get?.(this._selectedActorId);
    const targetProfileId = this._draftProfile?.id ?? null;
    const targetStageIndex = this._editingStageIndex;
    const st = this._draftProfile?.stages?.find((s) => s.index === targetStageIndex);
    const kind = target?.dataset?.tokenizerKind || "token";
    const tokenInput = this.element?.querySelector?.('[name="stage.visuals.tokenImg"]');
    const actorInput = this.element?.querySelector?.('[name="stage.visuals.actorImg"]');

    const currentTokenPath = tokenInput?.value?.trim?.() || st?.visuals?.tokenImg || "";
    const currentActorPath = actorInput?.value?.trim?.() || st?.visuals?.actorImg || "";
    const sourceImage = kind === "avatar"
      ? (currentActorPath || currentTokenPath || actor?.img || null)
      : (currentTokenPath || currentActorPath || actor?.prototypeToken?.texture?.src || actor?.img || null);

    const result = await openStandalone({
      name: st?.label || actor?.name || "Token",
      type: actor?.type,
      sourceImage,
      disposition: actor?.prototypeToken?.disposition,
      hasPlayerOwner: actor?.hasPlayerOwner
    });
    if (!result) return;

    const applyField = (visualKey, nextPath) => {
      if (!nextPath) return;
      this._applyStageFieldValue({
        profileId: targetProfileId,
        stageIndex: targetStageIndex,
        fieldPath: `stage.visuals.${visualKey}`,
        value: nextPath
      });
    };

    if (kind === "avatar") {
      applyField("actorImg", result.avatarPath || result.tokenPath);
      if (result.tokenPath && !currentTokenPath) {
        applyField("tokenImg", result.tokenPath);
      }
    } else {
      applyField("tokenImg", result.tokenPath || result.avatarPath);
      if (result.avatarPath && !currentActorPath) {
        applyField("actorImg", result.avatarPath);
      }
    }

    if (!this.element?.querySelector) return;
    this._suppressFormCapture = true;
    try {
      await this.render();
    } finally {
      this._suppressFormCapture = false;
    }
  }
}
