import { InputManager } from "./systems/input.js";
import { Renderer } from "./systems/rendering.js";
import { AudioEngine } from "./systems/audio.js";
import { ObjectiveSystem } from "./systems/objectives.js";
import { LevelManager } from "./systems/levelManager.js";
import { RhythmPatternController } from "./systems/rhythmPatterns.js";
import { DesertWindSystem } from "./systems/desertWind.js";
import { PuzzleSequenceSystem } from "./systems/puzzleSequence.js";
import { CheckpointManager } from "./systems/checkpoints.js";
import { SettingsManager } from "./systems/settings.js";
import { GameState, StateManager } from "./systems/state.js";
import { Player } from "./entities/player.js";
import { BPM_STEP, Metronome } from "./entities/metronome.js";
import { Crystal } from "./entities/crystal.js";
import { PlatformSystem } from "./entities/platform.js";
import { level1 } from "./levels/level1.js";
import { level2 } from "./levels/level2.js";

/**
 * Core Game controller orchestrating the loop, states, level loading,
 * rendering foundation, and UI overlays.
 */
export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.audio = new AudioEngine();
    this.settings = new SettingsManager();
    this.input = new InputManager(canvas, {
      screenToWorld: (clientX, clientY) => this.renderer.screenToWorld(clientX, clientY),
    });
    this.state = new StateManager(GameState.MAIN_MENU);
    this.levelManager = new LevelManager([level1, level2]);

    this.levels = this.levelManager.getLevels();
    this.currentLevel = this.levelManager.getCurrentLevel();
    this.transitionFadeTimer = null;
    this._lastObjectivesHTML = "";
    this._lastDangerWidth = "";

    this.entities = {
      player: new Player(level1.playerSpawn),
      metronome: new Metronome(level1.metronomeConfig),
      crystal: new Crystal(level1.crystalSpawn),
      platforms: new PlatformSystem(level1.platforms ?? []),
      wind: new DesertWindSystem(Boolean(level1.hasErodingWinds), level1.windConfig ?? null),
      puzzle: new PuzzleSequenceSystem(level1.puzzleConfig ?? null),
    };

    this.entities.metronome.setTargetZones(this.entities.platforms.getTargetZones());
    this.entities.metronome.setBeatListener((beat) => this._handleBeat(beat));
    this.objectives = new ObjectiveSystem(level1.objectives ?? null);
    this.checkpoints = new CheckpointManager();
    this.checkpoints.reset(level1.id);
    this.checkpointToastTimer = null;
    this.prevWindPhase = "CALM";
    this.rhythm = new RhythmPatternController(level1.rhythmConfig ?? null);
    this.rhythm.configure(level1.rhythmConfig ?? null, level1.baseBpm);
    this.entities.platforms.applyPattern(this.rhythm.getCurrentPattern());
    this.beatPopTimer = 0;
    this.introDismissed = false;

    this.elapsedTime = 0;
    this.lastFrameTime = 0;
    this.rafId = null;
    this.isRunning = false;

    this.ui = this._queryUI();
    this._applySettings(this.settings.getAll());
    this._bindEvents();
    this._syncUI(this.state.getState());
  }

  _queryUI() {
    return {
      hud: document.getElementById("hud"),
      hudLevelLabel: document.getElementById("hud-level-label"),
      hudLevel: document.getElementById("hud-level"),
      hudTempo: document.getElementById("hud-tempo"),
      hudBeatCount: document.getElementById("hud-beat-count"),
      hudBeatPips: Array.from(document.querySelectorAll("#hud-beat-pips .beat-pip")),
      hudSync: document.getElementById("hud-sync"),
      hudSyncDot: document.getElementById("hud-sync-dot"),
      hudPattern: document.getElementById("hud-pattern"),
      hudWeights: document.getElementById("hud-weights"),
      hudWindCard: document.getElementById("hud-wind-card"),
      hudWind: document.getElementById("hud-wind"),
      hudCrystal: document.getElementById("hud-crystal"),
      hudState: document.getElementById("hud-state"),
      objectivePanel: document.getElementById("objective-panel"),
      objectiveProgress: document.getElementById("objective-progress"),
      objectiveList: document.getElementById("objective-list"),
      crystalDangerWrap: document.getElementById("crystal-danger-wrap"),
      crystalDangerFill: document.getElementById("crystal-danger-fill"),
      introBanner: document.getElementById("intro-banner"),
      introEyebrow: document.getElementById("intro-eyebrow"),
      introMessage: document.getElementById("intro-message"),
      btnDismissIntro: document.getElementById("btn-dismiss-intro"),
      controlsHint: document.getElementById("controls-hint"),
      menuScreen: document.getElementById("menu-screen"),
      levelSelectScreen: document.getElementById("level-select-screen"),
      statusScreen: document.getElementById("status-screen"),
      statusPanel: document.querySelector("#status-screen .monolith-panel"),
      statusEyebrow: document.getElementById("status-eyebrow"),
      statusTitle: document.getElementById("status-title"),
      statusMessage: document.getElementById("status-message"),
      btnPlay: document.getElementById("btn-play"),
      btnLevelSelect: document.getElementById("btn-level-select"),
      btnOpenSettings: document.getElementById("btn-open-settings"),
      btnBackToMenu: document.getElementById("btn-back-to-menu"),
      settingsScreen: document.getElementById("settings-screen"),
      btnSettingsBack: document.getElementById("btn-settings-back"),
      btnResetSettings: document.getElementById("btn-reset-settings"),
      setMasterVol: document.getElementById("set-master-vol"),
      valMasterVol: document.getElementById("val-master-vol"),
      setMusicVol: document.getElementById("set-music-vol"),
      valMusicVol: document.getElementById("val-music-vol"),
      setSfxVol: document.getElementById("set-sfx-vol"),
      valSfxVol: document.getElementById("val-sfx-vol"),
      setMuteToggle: document.getElementById("set-mute-toggle"),
      setSensitivity: document.getElementById("set-sensitivity"),
      valSensitivity: document.getElementById("val-sensitivity"),
      setQualityToggle: document.getElementById("set-quality-toggle"),
      btnTempoDown: document.getElementById("btn-tempo-down"),
      btnTempoUp: document.getElementById("btn-tempo-up"),
      btnAudioSettings: document.getElementById("btn-audio-settings"),
      audioSettings: document.getElementById("audio-settings"),
      sliderMusic: document.getElementById("slider-music"),
      sliderSfx: document.getElementById("slider-sfx"),
      btnMute: document.getElementById("btn-mute"),
      btnPause: document.getElementById("btn-pause"),
      btnStatusPrimary: document.getElementById("btn-status-primary"),
      btnStatusSecondary: document.getElementById("btn-status-secondary"),
      btnStatusMenu: document.getElementById("btn-status-menu"),
      levelList: document.getElementById("level-list"),
      transitionOverlay: document.getElementById("transition-overlay"),
      transitionEyebrow: document.getElementById("transition-eyebrow"),
      transitionTitle: document.getElementById("transition-title"),
      transitionSubtitle: document.getElementById("transition-subtitle"),
      checkpointToast: document.getElementById("checkpoint-toast"),
      checkpointToastText: document.getElementById("checkpoint-toast-text"),
    };
  }

  _bindEvents() {
    this._handleResize = () => {
      this.renderer.resize();
      this.input.updatePointerWorld();
    };
    window.addEventListener("resize", this._handleResize);

    this.state.onChange((nextState) => this._syncUI(nextState));

    this.ui.btnPlay?.addEventListener("click", () => {
      this.audio.unlock();
      if (this.loadLevel(1, { showTransition: true })) {
        this.state.setState(GameState.PLAYING);
      }
    });

    this.ui.btnLevelSelect?.addEventListener("click", () => {
      this.audio.unlock();
      this._syncLevelSelectUI();
      this.state.setState(GameState.LEVEL_SELECT);
    });

    this.ui.btnOpenSettings?.addEventListener("click", () => {
      this.audio.unlock();
      this._syncSettingsUI();
      this.ui.settingsScreen?.classList.remove("hidden");
    });

    this.ui.btnSettingsBack?.addEventListener("click", () => {
      this.ui.settingsScreen?.classList.add("hidden");
    });

    this.ui.btnResetSettings?.addEventListener("click", () => {
      const defaults = this.settings.resetToDefaults();
      this._applySettings(defaults);
      this._syncSettingsUI();
    });

    this.ui.setMasterVol?.addEventListener("input", (event) => {
      this.audio.unlock();
      this._applySettings(this.settings.update({ masterVolume: Number(event.target.value) / 100 }));
      this._syncSettingsUI();
    });

    this.ui.setMusicVol?.addEventListener("input", (event) => {
      this.audio.unlock();
      this._applySettings(this.settings.update({ musicVolume: Number(event.target.value) / 100 }));
      this._syncSettingsUI();
    });

    this.ui.setSfxVol?.addEventListener("input", (event) => {
      this.audio.unlock();
      this._applySettings(this.settings.update({ sfxVolume: Number(event.target.value) / 100 }));
      this._syncSettingsUI();
    });

    this.ui.setMuteToggle?.addEventListener("click", () => {
      this.audio.unlock();
      const current = this.settings.getAll();
      this._applySettings(this.settings.update({ muted: !current.muted }));
      this._syncSettingsUI();
    });

    this.ui.setSensitivity?.addEventListener("input", (event) => {
      this._applySettings(
        this.settings.update({ controlSensitivity: Number(event.target.value) / 100 })
      );
      this._syncSettingsUI();
    });

    this.ui.setQualityToggle?.addEventListener("click", () => {
      const current = this.settings.getAll();
      const next = current.visualQuality === "HIGH" ? "LOW" : "HIGH";
      this._applySettings(this.settings.update({ visualQuality: next }));
      this._syncSettingsUI();
    });

    this.ui.btnBackToMenu?.addEventListener("click", () => {
      this.state.setState(GameState.MAIN_MENU);
    });

    this.ui.btnTempoDown?.addEventListener("click", () => {
      this.audio.unlock();
      this.adjustTempo(-BPM_STEP);
    });

    this.ui.btnTempoUp?.addEventListener("click", () => {
      this.audio.unlock();
      this.adjustTempo(BPM_STEP);
    });

    if (this.ui.sliderMusic) {
      this.ui.sliderMusic.value = String(Math.round(this.audio.getMusicVolume() * 100));
      this.ui.sliderMusic.addEventListener("input", (event) => {
        this.audio.unlock();
        this._applySettings(this.settings.update({ musicVolume: Number(event.target.value) / 100 }));
        this._syncSettingsUI();
      });
    }

    if (this.ui.sliderSfx) {
      this.ui.sliderSfx.value = String(Math.round(this.audio.getSfxVolume() * 100));
      this.ui.sliderSfx.addEventListener("input", (event) => {
        this.audio.unlock();
        this._applySettings(this.settings.update({ sfxVolume: Number(event.target.value) / 100 }));
        this._syncSettingsUI();
      });
    }

    this.ui.btnAudioSettings?.addEventListener("click", () => {
      this.audio.unlock();
      if (!this.ui.audioSettings) return;
      const willOpen = this.ui.audioSettings.classList.contains("hidden");
      this.ui.audioSettings.classList.toggle("hidden", !willOpen);
      this.ui.btnAudioSettings.setAttribute("aria-expanded", String(willOpen));
    });

    this.ui.btnMute?.addEventListener("click", () => {
      this.audio.unlock();
      const current = this.settings.getAll();
      this._applySettings(this.settings.update({ muted: !current.muted }));
      this._syncSettingsUI();
    });

    this.ui.btnDismissIntro?.addEventListener("click", () => {
      this.introDismissed = true;
      this.ui.introBanner?.classList.add("hidden");
    });

    this.ui.btnPause?.addEventListener("click", () => {
      if (this.state.is(GameState.PLAYING)) {
        this.state.setState(GameState.PAUSED);
      } else if (this.state.is(GameState.PAUSED)) {
        this.state.setState(GameState.PLAYING);
      }
    });

    this.ui.btnStatusPrimary?.addEventListener("click", () => {
      if (this.state.is(GameState.PAUSED)) {
        this.state.setState(GameState.PLAYING);
      } else if (this.state.is(GameState.LEVEL_COMPLETE)) {
        const nextLevel = this.levelManager.getNextLevel(this.currentLevel.id);
        const targetId = nextLevel ? nextLevel.id : this.currentLevel.id;
        if (this.loadLevel(targetId, { showTransition: true })) {
          this.state.setState(GameState.PLAYING);
        }
      } else if (
        this.state.is(GameState.GAME_OVER) &&
        this.checkpoints.hasCheckpoint(this.currentLevel.id)
      ) {
        if (this.restoreFromCheckpoint()) {
          this.state.setState(GameState.PLAYING);
        }
      } else {
        if (this.loadLevel(this.currentLevel.id, { showTransition: true })) {
          this.state.setState(GameState.PLAYING);
        }
      }
    });

    this.ui.btnStatusSecondary?.addEventListener("click", () => {
      if (this.loadLevel(this.currentLevel.id, { showTransition: true })) {
        this.state.setState(GameState.PLAYING);
      }
    });

    this.ui.btnStatusMenu?.addEventListener("click", () => {
      this._syncLevelSelectUI();
      this.state.setState(GameState.MAIN_MENU);
    });

    this.ui.levelList?.addEventListener("click", (event) => {
      const card = event.target.closest("[data-level]");
      if (!card) return;
      const levelId = Number(card.getAttribute("data-level"));
      if (!this.levelManager.isUnlocked(levelId)) return;
      this.audio.unlock();
      if (this.loadLevel(levelId, { showTransition: true })) {
        this.state.setState(GameState.PLAYING);
      }
    });
  }

  adjustTempo(delta) {
    const nextBpm = this.entities.metronome.adjustBpm(delta);
    this.rhythm.overrideTargetBpm(nextBpm);
    this._updateTempoHUD();
  }

  _handleBeat(beat) {
    this.audio.playTick(beat.isAccent);
    this.beatPopTimer = 0.14;
    const matchResult = this.entities.platforms.evaluateBeat(
      beat,
      this.entities.metronome.getNormalizedWeights()
    );
    const patternStep = this.rhythm.onBeat(beat, matchResult);
    if (patternStep.patternChanged) {
      this.entities.platforms.applyPattern(patternStep.pattern);
    }
    if (matchResult.allActiveMatched) {
      this.audio.playPlatformMatch();
    } else if (!matchResult.matchedAny && this.entities.platforms.platforms.some((p) => p.state === "active")) {
      this.audio.playPlatformMiss();
    }
    if (matchResult.matchedAny) {
      this.objectives.recordBeatMatch(true);
      const sealed = this.entities.puzzle.recordBeatMatch(
        true,
        this.entities.crystal.getBalanceState()
      );
      if (sealed) {
        this.audio.playGlyphSeal();
      }
    }
    this._updateBeatHUD(beat);
    this._updateSyncHUD();
    this._updatePatternHUD();
    this._updateObjectivesHUD();
  }

  loadLevel(levelId, { showTransition = false } = {}) {
    const result = this.levelManager.selectLevel(levelId);
    if (!result.ok || !result.level) {
      return false;
    }

    const level = result.level;
    this.currentLevel = level;
    this.introDismissed = false;
    this.beatPopTimer = 0;

    this.entities.player.reset(level.playerSpawn);
    this.entities.metronome.configure(level.metronomeConfig);
    this.rhythm.configure(level.rhythmConfig ?? null, level.baseBpm);
    this.entities.platforms.configure(level.platforms ?? []);
    this.entities.platforms.applyPattern(this.rhythm.getCurrentPattern());
    this.entities.metronome.setTargetZones(this.entities.platforms.getTargetZones());
    this.entities.crystal.reset(level.crystalSpawn, level.crystalConfig ?? null);
    this._applySettings(this.settings.getAll());
    this.entities.wind.configure(Boolean(level.hasErodingWinds), level.windConfig ?? null);
    this.prevWindPhase = "CALM";
    this.entities.puzzle.configure(level.puzzleConfig ?? null);
    this.objectives.configure(level.objectives ?? null);
    this.checkpoints.reset(level.id);
    this.ui.checkpointToast?.classList.add("hidden");

    this._updateHUD();
    this._syncIntroBanner(this.state.getState());
    this._syncLevelSelectUI();

    if (showTransition) {
      this._showLevelTransition(level);
    }

    return true;
  }

  restoreFromCheckpoint() {
    const snap = this.checkpoints.getLatest(this.currentLevel.id);
    if (!snap) return false;

    const level = this.currentLevel;
    this.beatPopTimer = 0;

    // Reset temporary physics & timing states cleanly
    this.entities.player.reset(level.playerSpawn);
    this.entities.metronome.configure({ ...level.metronomeConfig, bpm: snap.bpm });
    this.rhythm.configure(level.rhythmConfig ?? null, snap.bpm);
    this.entities.platforms.configure(level.platforms ?? []);
    this.entities.platforms.applyPattern(this.rhythm.getCurrentPattern());
    this.entities.metronome.setTargetZones(this.entities.platforms.getTargetZones());
    this.entities.crystal.reset(level.crystalSpawn, level.crystalConfig ?? null);
    this._applySettings(this.settings.getAll());
    this.entities.wind.configure(Boolean(level.hasErodingWinds), level.windConfig ?? null);
    this.prevWindPhase = "CALM";

    // Restore validated progress from the checkpoint
    if (snap.kind === "puzzle") {
      this.entities.puzzle.restoreProgress({
        completedIds: snap.completedIds,
        activeIndex: snap.activeIndex,
      });
    } else {
      this.objectives.restoreCompletedIds(snap.completedIds);
    }

    this._updateHUD();
    this._showCheckpointToast("PROGRESS RESTORED");
    return true;
  }

  _checkCheckpointActivation() {
    const levelId = this.currentLevel.id;
    const bpm = this.entities.metronome.getBpm();

    if (this.entities.puzzle.enabled) {
      const pSnap = this.entities.puzzle.getSnapshot();
      const completedIds = pSnap.steps.filter((s) => s.completed).map((s) => s.id);
      if (completedIds.length > 0 && !pSnap.completed) {
        const lastSeal = pSnap.steps.filter((s) => s.completed).at(-1);
        const activated = this.checkpoints.activate({
          id: `l${levelId}_${lastSeal.id}`,
          label: `CHECKPOINT: SEAL ${lastSeal.glyph}`,
          levelId,
          kind: "puzzle",
          completedIds,
          activeIndex: pSnap.activeIndex,
          bpm,
        });
        if (activated) {
          this.audio.playCheckpoint();
          this._showCheckpointToast(`CHECKPOINT: SEAL ${lastSeal.glyph}`);
        }
      }
      return;
    }

    const oSnap = this.objectives.getSnapshot();
    if (oSnap.enabled && oSnap.completedCount >= 2 && oSnap.completedCount < oSnap.totalCount) {
      const completedIds = oSnap.objectives.filter((o) => o.completed).map((o) => o.id);
      const activated = this.checkpoints.activate({
        id: `l${levelId}_mid`,
        label: "CHECKPOINT SAVED",
        levelId,
        kind: "objectives",
        completedIds,
        activeIndex: 0,
        bpm,
      });
      if (activated) {
        this.audio.playCheckpoint();
        this._showCheckpointToast("CHECKPOINT SAVED");
      }
    }
  }

  _showCheckpointToast(text) {
    if (!this.ui.checkpointToast) return;
    if (this.checkpointToastTimer !== null) {
      clearTimeout(this.checkpointToastTimer);
      this.checkpointToastTimer = null;
    }
    if (this.ui.checkpointToastText) {
      this.ui.checkpointToastText.textContent = text;
    }
    this.ui.checkpointToast.classList.remove("hidden");
    this.checkpointToastTimer = window.setTimeout(() => {
      this.ui.checkpointToast?.classList.add("hidden");
      this.checkpointToastTimer = null;
    }, 2200);
  }

  _showLevelTransition(level) {
    if (!this.ui.transitionOverlay) return;

    if (this.transitionFadeTimer !== null) {
      clearTimeout(this.transitionFadeTimer);
      this.transitionFadeTimer = null;
    }

    if (this.ui.transitionEyebrow) {
      this.ui.transitionEyebrow.textContent = `ENTERING COURT ${level.id} / ${this.levels.length}`;
    }
    if (this.ui.transitionTitle) {
      this.ui.transitionTitle.textContent = level.name;
    }
    if (this.ui.transitionSubtitle) {
      this.ui.transitionSubtitle.textContent = level.subtitle;
    }

    this.ui.transitionOverlay.classList.remove("hidden");
    requestAnimationFrame(() => {
      this.ui.transitionOverlay?.classList.add("visible");
    });

    this.transitionFadeTimer = window.setTimeout(() => {
      this.ui.transitionOverlay?.classList.remove("visible");
      this.transitionFadeTimer = window.setTimeout(() => {
        this.ui.transitionOverlay?.classList.add("hidden");
        this.transitionFadeTimer = null;
      }, 260);
    }, 900);
  }

  _syncLevelSelectUI() {
    if (!this.ui.levelList) return;
    const summaries = this.levelManager.getLevelSummaries();

    for (const summary of summaries) {
      const card = this.ui.levelList.querySelector(`[data-level="${summary.id}"]`);
      if (!card) continue;

      card.classList.toggle("locked", !summary.unlocked);
      card.classList.toggle("completed", summary.completed);
      card.disabled = !summary.unlocked;
      card.setAttribute("aria-disabled", String(!summary.unlocked));

      const statusBadge = card.querySelector(`[data-status-for="${summary.id}"]`);
      if (statusBadge) {
        statusBadge.textContent = summary.completed
          ? "COMPLETED"
          : summary.unlocked
            ? "AVAILABLE"
            : "LOCKED";
      }
    }
  }

  _syncIntroBanner(currentState) {
    const intro = this.currentLevel?.intro;
    const shouldShow =
      currentState === GameState.PLAYING && Boolean(intro) && !this.introDismissed;

    if (shouldShow) {
      if (this.ui.introEyebrow) this.ui.introEyebrow.textContent = intro.eyebrow;
      if (this.ui.introMessage) this.ui.introMessage.textContent = intro.message;
      this.ui.introBanner?.classList.remove("hidden");
    } else {
      this.ui.introBanner?.classList.add("hidden");
    }
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  stop() {
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _loop(timestamp) {
    if (!this.isRunning) return;

    const rawDt = (timestamp - this.lastFrameTime) / 1000;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.lastFrameTime = timestamp;

    this._update(dt);
    this._render();

    this.input.endFrame();
    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _applySettings(settings) {
    this.audio.setMasterVolume(settings.masterVolume);
    this.audio.setMusicVolume(settings.musicVolume);
    this.audio.setSfxVolume(settings.sfxVolume);
    this.audio.setMuted(settings.muted);
    this.renderer.setVisualQuality(settings.visualQuality);

    const sens = settings.controlSensitivity ?? 1.0;
    this.entities.metronome.keyboardSpeed = 340 * sens;
    const baseTiltTorque = this.currentLevel?.crystalConfig?.playerTiltTorque ?? 2.4;
    this.entities.crystal.playerTiltTorque = baseTiltTorque * sens;

    if (this.ui.btnMute) {
      this.ui.btnMute.classList.toggle("muted", settings.muted);
      this.ui.btnMute.setAttribute("aria-pressed", String(settings.muted));
      this.ui.btnMute.title = settings.muted ? "Unmute Audio" : "Mute Audio";
      this.ui.btnMute.textContent = settings.muted ? "✕" : "♪";
    }
    if (this.ui.sliderMusic) {
      this.ui.sliderMusic.value = String(Math.round(settings.musicVolume * 100));
    }
    if (this.ui.sliderSfx) {
      this.ui.sliderSfx.value = String(Math.round(settings.sfxVolume * 100));
    }
  }

  _syncSettingsUI() {
    const s = this.settings.getAll();
    if (this.ui.setMasterVol) this.ui.setMasterVol.value = String(Math.round(s.masterVolume * 100));
    if (this.ui.valMasterVol) this.ui.valMasterVol.textContent = `${Math.round(s.masterVolume * 100)}%`;
    if (this.ui.setMusicVol) this.ui.setMusicVol.value = String(Math.round(s.musicVolume * 100));
    if (this.ui.valMusicVol) this.ui.valMusicVol.textContent = `${Math.round(s.musicVolume * 100)}%`;
    if (this.ui.setSfxVol) this.ui.setSfxVol.value = String(Math.round(s.sfxVolume * 100));
    if (this.ui.valSfxVol) this.ui.valSfxVol.textContent = `${Math.round(s.sfxVolume * 100)}%`;
    if (this.ui.setMuteToggle) this.ui.setMuteToggle.textContent = s.muted ? "ON" : "OFF";
    if (this.ui.setSensitivity) {
      this.ui.setSensitivity.value = String(Math.round(s.controlSensitivity * 100));
    }
    if (this.ui.valSensitivity) {
      this.ui.valSensitivity.textContent = `${s.controlSensitivity.toFixed(1)}x`;
    }
    if (this.ui.setQualityToggle) this.ui.setQualityToggle.textContent = s.visualQuality;
  }

  _update(dt) {
    // Allow Escape to close settings, toggle pause, or return to menu
    if (this.input.wasKeyPressed("Escape")) {
      if (this.ui.settingsScreen && !this.ui.settingsScreen.classList.contains("hidden")) {
        this.ui.settingsScreen.classList.add("hidden");
        return;
      }
      if (this.state.is(GameState.PLAYING)) {
        this.state.setState(GameState.PAUSED);
      } else if (this.state.is(GameState.PAUSED)) {
        this.state.setState(GameState.PLAYING);
      } else if (this.state.is(GameState.LEVEL_SELECT)) {
        this.state.setState(GameState.MAIN_MENU);
      }
    }

    const activeState = this.state.getState();
    const isPlaying = activeState === GameState.PLAYING;
    this.input.setGameplayActive(isPlaying);

    if (isPlaying) {
      this.input.updatePointerWorld();
    }

    // Freeze simulation time while paused, keep ambient motion on menus & play
    if (activeState !== GameState.PAUSED) {
      this.elapsedTime += dt;
      this.renderer.updateAtmosphere(dt, this.currentLevel.hasErodingWinds);
    }

    if (isPlaying) {
      if (this.input.pointer.justPressed || this.input.justPressed.size > 0) {
        this.audio.unlock();
      }

      if (
        this.input.wasKeyPressed("ArrowUp") ||
        this.input.wasKeyPressed("KeyW") ||
        this.input.wasKeyPressed("Equal") ||
        this.input.wasKeyPressed("BracketRight")
      ) {
        this.adjustTempo(BPM_STEP);
      } else if (
        this.input.wasKeyPressed("ArrowDown") ||
        this.input.wasKeyPressed("KeyS") ||
        this.input.wasKeyPressed("Minus") ||
        this.input.wasKeyPressed("BracketLeft")
      ) {
        this.adjustTempo(-BPM_STEP);
      }

      this.entities.player.update(dt, this.input);
      const rampedBpm = this.rhythm.update(dt);
      if (Math.abs(rampedBpm - this.entities.metronome.getBpm()) >= 0.5) {
        this.entities.metronome.setBpm(rampedBpm);
        this._updateTempoHUD();
      }
      this.entities.metronome.update(dt, this.input);
      this.entities.platforms.update(dt, this.entities.metronome.getBeatState());
      this.entities.metronome.setTargetZones(this.entities.platforms.getTargetZones());
      const windForce = this.entities.wind.update(dt);
      const windSnap = this.entities.wind.getSnapshot();
      if (windSnap.isGusting && this.prevWindPhase !== "GUST") {
        this.audio.playWindGust();
      }
      this.prevWindPhase = windSnap.phase;
      if (windForce !== 0) {
        this.entities.crystal.applyExternalForce(windForce);
      }
      this.entities.crystal.update(dt, this.elapsedTime, this.input);
      const crystalSnap = this.entities.crystal.getBalanceState();
      if (crystalSnap.balanceState === "CRITICAL" || crystalSnap.balanceState === "EDGE") {
        this.audio.playCrystalWarning();
      }
      const outcomeCheck = this.entities.puzzle.enabled
        ? this.entities.puzzle.update(dt, {
            crystalState: crystalSnap,
            windState: windSnap,
          })
        : this.objectives.update(dt, {
            normalizedWeights: this.entities.metronome.getNormalizedWeights(),
            crystalState: crystalSnap,
          });
      this.renderer.setCursor(this.entities.metronome.getDesiredCursor());
      this._updateWeightsHUD();
      this._updateSyncHUD();
      this._updatePatternHUD();
      this._updateWindHUD();
      this._updateCrystalHUD();
      this._updateObjectivesHUD();
      this._checkCheckpointActivation();

      if (outcomeCheck.justResolved) {
        if (outcomeCheck.outcome === "WIN") {
          this.audio.playVictory();
          this.levelManager.completeLevel(this.currentLevel.id);
          this._syncLevelSelectUI();
          const hasNext = Boolean(this.levelManager.getNextLevel(this.currentLevel.id));
          this.state.setState(
            hasNext ? GameState.LEVEL_COMPLETE : GameState.CAMPAIGN_COMPLETE
          );
        } else if (outcomeCheck.outcome === "LOSE") {
          this.audio.playFailure();
          this.state.setState(GameState.GAME_OVER);
        }
        return;
      }

      if (this.beatPopTimer > 0) {
        this.beatPopTimer = Math.max(0, this.beatPopTimer - dt);
        if (this.beatPopTimer === 0) {
          this.ui.hudBeatCount?.classList.remove("beat-pop");
          this.ui.hudSyncDot?.classList.remove("beat-flash");
        }
      }
    } else {
      this.entities.metronome.cancelInteraction();
      this.renderer.setCursor("default");
    }
  }

  _render() {
    const activeState = this.state.getState();
    const showEntities =
      activeState === GameState.PLAYING ||
      activeState === GameState.PAUSED ||
      activeState === GameState.LEVEL_COMPLETE ||
      activeState === GameState.GAME_OVER ||
      activeState === GameState.CAMPAIGN_COMPLETE;

    this.renderer.renderScene({
      time: this.elapsedTime,
      level: this.currentLevel,
      entities: this.entities,
      showEntities,
    });
  }

  _updateTempoHUD() {
    if (this.ui.hudTempo) {
      this.ui.hudTempo.textContent = `${this.entities.metronome.getBpm()} BPM`;
    }
  }

  _updateBeatHUD(beatState = this.entities.metronome.getBeatState()) {
    if (this.ui.hudBeatCount) {
      this.ui.hudBeatCount.textContent = String(beatState.beatCount).padStart(2, "0");
      if (beatState.beatCount > 0) {
        this.ui.hudBeatCount.classList.add("beat-pop");
        this.ui.hudSyncDot?.classList.add("beat-flash");
      } else {
        this.ui.hudBeatCount.classList.remove("beat-pop");
        this.ui.hudSyncDot?.classList.remove("beat-flash");
      }
    }

    for (const pip of this.ui.hudBeatPips) {
      const pipIndex = Number(pip.getAttribute("data-beat"));
      const isActive = beatState.beatInMeasure === pipIndex;
      pip.classList.toggle("active", isActive);
      pip.classList.toggle("accent", isActive && pipIndex === 1);
    }
  }

  _updateSyncHUD() {
    if (!this.ui.hudSync || !this.ui.hudSyncDot) return;

    const currentState = this.state.getState();
    const isPaused = currentState === GameState.PAUSED;
    const atLimit = this.entities.metronome.nodes.some(
      (node) => node.boundaryHit === "min" || node.boundaryHit === "max"
    );
    const matched = this.entities.platforms.lastMatchFlash > 0.2;

    let label = "ACTIVE";
    if (isPaused) {
      label = "HOLD";
    } else if (matched) {
      label = "MATCH";
    } else if (atLimit) {
      label = "LIMIT";
    }

    if (this.ui.hudSync.textContent !== label) {
      this.ui.hudSync.textContent = label;
    }
    this.ui.hudSyncDot.classList.toggle("sync-paused", isPaused);
    this.ui.hudSyncDot.classList.toggle("sync-match", !isPaused && matched);
    this.ui.hudSyncDot.classList.toggle("sync-limit", !isPaused && !matched && atLimit);
  }

  _updateWeightsHUD() {
    if (!this.ui.hudWeights) return;
    const [left, right] = this.entities.metronome.getNormalizedWeights();
    const leftPct = Math.round(left.ratio * 100);
    const rightPct = Math.round(right.ratio * 100);
    const nextText = `${leftPct}% • ${rightPct}%`;
    if (this.ui.hudWeights.textContent !== nextText) {
      this.ui.hudWeights.textContent = nextText;
    }
  }

  _updateCrystalHUD() {
    if (!this.ui.hudCrystal) return;
    const { balanceState } = this.entities.crystal.getBalanceState();
    if (this.ui.hudCrystal.textContent !== balanceState) {
      this.ui.hudCrystal.textContent = balanceState;
    }
    this.ui.hudCrystal.classList.toggle("hud-crystal-stable", balanceState === "STABLE");
    this.ui.hudCrystal.classList.toggle("hud-crystal-tipping", balanceState === "TIPPING");
    this.ui.hudCrystal.classList.toggle(
      "hud-crystal-critical",
      balanceState === "CRITICAL" || balanceState === "EDGE"
    );
  }

  _updateObjectivesHUD() {
    if (!this.ui.objectivePanel || !this.ui.objectiveList) return;

    const currentState = this.state.getState();
    const puzzleSnap = this.entities.puzzle.getSnapshot();
    const objSnap = this.objectives.getSnapshot();
    const usePuzzle = puzzleSnap.enabled;
    const enabled = usePuzzle ? puzzleSnap.enabled : objSnap.enabled;
    const visible =
      enabled &&
      (currentState === GameState.PLAYING || currentState === GameState.PAUSED);

    this.ui.objectivePanel.classList.toggle("hidden", !visible);
    if (!visible) return;

    if (usePuzzle) {
      if (this.ui.objectiveProgress) {
        const progressText = `${puzzleSnap.completedCount} / ${puzzleSnap.totalCount}`;
        if (this.ui.objectiveProgress.textContent !== progressText) {
          this.ui.objectiveProgress.textContent = progressText;
        }
      }

      const nextHTML = puzzleSnap.steps
        .map((step) => {
          const glyph = step.completed ? "◆" : step.isActive ? "◈" : "◇";
          const countText = step.completed
            ? "SEALED"
            : step.isLocked
              ? "LOCKED"
              : step.type === "survive_gust"
                ? `${step.progress.toFixed(1)}s`
                : `${Math.floor(step.progress)}/${step.target}`;
          return `<li class="objective-item${step.completed ? " done" : ""}">
            <span class="objective-item-main">
              <span class="objective-glyph">${glyph}</span>
              <span>${step.glyph}: ${step.label}</span>
            </span>
            <span class="objective-count">${countText}</span>
          </li>`;
        })
        .join("");

      if (this._lastObjectivesHTML !== nextHTML) {
        this._lastObjectivesHTML = nextHTML;
        this.ui.objectiveList.innerHTML = nextHTML;
      }

      const showDanger = puzzleSnap.edgeDanger > 0.02;
      this.ui.crystalDangerWrap?.classList.toggle("hidden", !showDanger);
      const nextWidth = `${Math.round(puzzleSnap.edgeDanger * 100)}%`;
      if (this.ui.crystalDangerFill && this._lastDangerWidth !== nextWidth) {
        this._lastDangerWidth = nextWidth;
        this.ui.crystalDangerFill.style.width = nextWidth;
      }
      return;
    }

    if (this.ui.objectiveProgress) {
      const progressText = `${objSnap.completedCount} / ${objSnap.totalCount}`;
      if (this.ui.objectiveProgress.textContent !== progressText) {
        this.ui.objectiveProgress.textContent = progressText;
      }
    }

    const nextHTML = objSnap.objectives
      .map((obj) => {
        const glyph = obj.completed ? "◆" : "◇";
        const countText = obj.completed
          ? "DONE"
          : obj.id === "steady_crystal"
            ? `${obj.progress.toFixed(1)}s`
            : `${Math.floor(obj.progress)}/${obj.target}`;
        return `<li class="objective-item${obj.completed ? " done" : ""}">
          <span class="objective-item-main">
            <span class="objective-glyph">${glyph}</span>
            <span>${obj.label}</span>
          </span>
          <span class="objective-count">${countText}</span>
        </li>`;
      })
      .join("");

    if (this._lastObjectivesHTML !== nextHTML) {
      this._lastObjectivesHTML = nextHTML;
      this.ui.objectiveList.innerHTML = nextHTML;
    }

    const showDanger = objSnap.edgeDanger > 0.02;
    this.ui.crystalDangerWrap?.classList.toggle("hidden", !showDanger);
    const nextWidth = `${Math.round(objSnap.edgeDanger * 100)}%`;
    if (this.ui.crystalDangerFill && this._lastDangerWidth !== nextWidth) {
      this._lastDangerWidth = nextWidth;
      this.ui.crystalDangerFill.style.width = nextWidth;
    }
  }

  _updatePatternHUD() {
    if (!this.ui.hudPattern) return;
    const snap = this.rhythm.getSnapshot(this.entities.metronome.getBeatState());
    this.ui.hudPattern.textContent = `${snap.patternName} (${snap.upcoming.label})`;
    this.ui.hudPattern.classList.toggle("hud-pattern-hit", snap.lastBeatResult === "hit");
    this.ui.hudPattern.classList.toggle("hud-pattern-miss", snap.lastBeatResult === "miss");
  }

  _updateWindHUD() {
    if (!this.ui.hudWindCard || !this.ui.hudWind) return;
    const snap = this.entities.wind.getSnapshot();
    this.ui.hudWindCard.classList.toggle("hidden", !snap.enabled);
    if (!snap.enabled) return;

    const dir = snap.direction > 0 ? "→" : "←";
    this.ui.hudWind.textContent = `${snap.phase} ${dir} ${snap.percent}%`;
    this.ui.hudWind.classList.toggle("hud-wind-warning", snap.isWarning);
    this.ui.hudWind.classList.toggle("hud-wind-gust", snap.isGusting);
  }

  _updateHUD() {
    if (this.ui.hudLevelLabel) {
      this.ui.hudLevelLabel.textContent = `COURT ${this.currentLevel.id} / ${this.levels.length}`;
    }
    if (this.ui.hudLevel) {
      this.ui.hudLevel.textContent = this.currentLevel.name;
    }
    this._updateTempoHUD();
    this._updateBeatHUD();
    this._updateWeightsHUD();
    this._updateSyncHUD();
    this._updatePatternHUD();
    this._updateWindHUD();
    this._updateCrystalHUD();
    this._updateObjectivesHUD();

    const currentState = this.state.getState();
    if (this.ui.hudState) {
      this.ui.hudState.textContent = currentState;
      this.ui.hudState.classList.toggle("hud-state-playing", currentState === GameState.PLAYING);
      this.ui.hudState.classList.toggle("hud-state-paused", currentState === GameState.PAUSED);
    }

    if (this.ui.btnPause) {
      const isPaused = currentState === GameState.PAUSED;
      this.ui.btnPause.textContent = isPaused ? "▶" : "❚❚";
      this.ui.btnPause.title = isPaused ? "Resume (Esc)" : "Pause (Esc)";
      this.ui.btnPause.setAttribute("aria-label", isPaused ? "Resume game" : "Pause game");
    }
  }

  _syncUI(currentState) {
    this._updateHUD();
    this.input.setGameplayActive(currentState === GameState.PLAYING);
    if (currentState !== GameState.PLAYING) {
      this.entities.metronome.cancelInteraction();
      this.renderer.setCursor("default");
    }

    this.ui.menuScreen?.classList.toggle("hidden", currentState !== GameState.MAIN_MENU);
    this.ui.levelSelectScreen?.classList.toggle(
      "hidden",
      currentState !== GameState.LEVEL_SELECT
    );
    if (currentState === GameState.LEVEL_SELECT) {
      this._syncLevelSelectUI();
    }

    const showHud =
      currentState === GameState.PLAYING || currentState === GameState.PAUSED;
    this.ui.hud?.classList.toggle("hidden", !showHud);
    this.ui.controlsHint?.classList.toggle("hidden", currentState !== GameState.PLAYING);
    if (!showHud) {
      this.ui.audioSettings?.classList.add("hidden");
      this.ui.btnAudioSettings?.setAttribute("aria-expanded", "false");
    }
    this.audio.setAtmosphere(
      currentState === GameState.PLAYING,
      this.currentLevel.hasErodingWinds ? "intense" : "calm"
    );
    this._syncIntroBanner(currentState);

    const nextLevel = this.levelManager.getNextLevel(this.currentLevel.id);
    const statusConfig = {
      [GameState.PAUSED]: {
        eyebrow: "COURT SUSPENDED",
        title: "PAUSED",
        message: "Press Resume or Esc to return to the sandstone court.",
        primary: "RESUME",
        secondary: null,
      },
      [GameState.LEVEL_COMPLETE]: {
        eyebrow: "CADENCE ALIGNED",
        title: "COURT COMPLETE",
        message: nextLevel
          ? `All three glyphs are sealed. ${nextLevel.name} is now unlocked.`
          : "All three monolith glyphs are sealed. The crystal rests steady in the silent court.",
        primary: nextLevel ? `CONTINUE TO COURT ${nextLevel.code}` : "REPLAY",
        secondary: nextLevel ? `REPLAY COURT ${this.currentLevel.code}` : null,
        outcomeClass: "outcome-win",
      },
      [GameState.GAME_OVER]: {
        eyebrow: "CRYSTAL SHATTERED",
        title: "COURT FAILED",
        message: this.checkpoints.hasCheckpoint(this.currentLevel.id)
          ? `Checkpoint available (${this.checkpoints.getLatest(this.currentLevel.id).label}). Recover sealed progress or restart the court.`
          : "The crystal lingered too long at the beam's edge. Steady it with Q / E and try again.",
        primary: this.checkpoints.hasCheckpoint(this.currentLevel.id)
          ? "RESUME CHECKPOINT"
          : "RETRY",
        secondary: this.checkpoints.hasCheckpoint(this.currentLevel.id)
          ? "RESTART COURT"
          : null,
        outcomeClass: "outcome-lose",
      },
      [GameState.CAMPAIGN_COMPLETE]: {
        eyebrow: "ARCHIVE SEALED",
        title: "CAMPAIGN COMPLETE",
        message: "Both monolith courts have been stabilized.",
        primary: "RESTART",
        secondary: null,
      },
    };

    const config = statusConfig[currentState];
    if (this.ui.statusPanel) {
      this.ui.statusPanel.classList.remove("outcome-win", "outcome-lose");
      if (config?.outcomeClass) {
        this.ui.statusPanel.classList.add(config.outcomeClass);
      }
    }
    if (config) {
      this.ui.statusScreen?.classList.remove("hidden");
      if (this.ui.statusEyebrow) this.ui.statusEyebrow.textContent = config.eyebrow;
      if (this.ui.statusTitle) this.ui.statusTitle.textContent = config.title;
      if (this.ui.statusMessage) this.ui.statusMessage.textContent = config.message;
      if (this.ui.btnStatusPrimary) this.ui.btnStatusPrimary.textContent = config.primary;
      if (this.ui.btnStatusSecondary) {
        if (config.secondary) {
          this.ui.btnStatusSecondary.textContent = config.secondary;
          this.ui.btnStatusSecondary.classList.remove("hidden");
        } else {
          this.ui.btnStatusSecondary.classList.add("hidden");
        }
      }
    } else {
      this.ui.statusScreen?.classList.add("hidden");
    }
  }

  dispose() {
    this.stop();
    if (this.transitionFadeTimer !== null) {
      clearTimeout(this.transitionFadeTimer);
      this.transitionFadeTimer = null;
    }
    if (this.checkpointToastTimer !== null) {
      clearTimeout(this.checkpointToastTimer);
      this.checkpointToastTimer = null;
    }
    window.removeEventListener("resize", this._handleResize);
    this.input.dispose();
    this.audio.dispose();
  }
}
