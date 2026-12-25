import { InputManager } from "./systems/input.js";
import { Renderer } from "./systems/rendering.js";
import { GameState, StateManager } from "./systems/state.js";
import { Player } from "./entities/player.js";
import { Metronome } from "./entities/metronome.js";
import { Crystal } from "./entities/crystal.js";
import { level1 } from "./levels/level1.js";
import { level2 } from "./levels/level2.js";

const LEVELS = [level1, level2];

/**
 * Core Game controller orchestrating the loop, states, level loading,
 * rendering foundation, and UI overlays.
 */
export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.input = new InputManager(canvas, {
      screenToWorld: (clientX, clientY) => this.renderer.screenToWorld(clientX, clientY),
    });
    this.state = new StateManager(GameState.MAIN_MENU);

    this.levels = LEVELS;
    this.currentLevel = level1;

    this.entities = {
      player: new Player(level1.playerSpawn),
      metronome: new Metronome(level1.metronomeConfig),
      crystal: new Crystal(level1.crystalSpawn),
    };

    this.elapsedTime = 0;
    this.lastFrameTime = 0;
    this.rafId = null;
    this.isRunning = false;

    this.ui = this._queryUI();
    this._bindEvents();
    this._syncUI(this.state.getState());
  }

  _queryUI() {
    return {
      hud: document.getElementById("hud"),
      hudLevel: document.getElementById("hud-level"),
      hudTempo: document.getElementById("hud-tempo"),
      hudWeights: document.getElementById("hud-weights"),
      hudCrystal: document.getElementById("hud-crystal"),
      hudState: document.getElementById("hud-state"),
      controlsHint: document.getElementById("controls-hint"),
      menuScreen: document.getElementById("menu-screen"),
      levelSelectScreen: document.getElementById("level-select-screen"),
      statusScreen: document.getElementById("status-screen"),
      statusEyebrow: document.getElementById("status-eyebrow"),
      statusTitle: document.getElementById("status-title"),
      statusMessage: document.getElementById("status-message"),
      btnPlay: document.getElementById("btn-play"),
      btnLevelSelect: document.getElementById("btn-level-select"),
      btnBackToMenu: document.getElementById("btn-back-to-menu"),
      btnPause: document.getElementById("btn-pause"),
      btnStatusPrimary: document.getElementById("btn-status-primary"),
      btnStatusMenu: document.getElementById("btn-status-menu"),
      levelList: document.getElementById("level-list"),
    };
  }

  _bindEvents() {
    this._handleResize = () => this.renderer.resize();
    window.addEventListener("resize", this._handleResize);

    this.state.onChange((nextState) => this._syncUI(nextState));

    this.ui.btnPlay?.addEventListener("click", () => {
      this.loadLevel(1);
      this.state.setState(GameState.PLAYING);
    });

    this.ui.btnLevelSelect?.addEventListener("click", () => {
      this.state.setState(GameState.LEVEL_SELECT);
    });

    this.ui.btnBackToMenu?.addEventListener("click", () => {
      this.state.setState(GameState.MAIN_MENU);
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
      } else {
        this.loadLevel(this.currentLevel.id);
        this.state.setState(GameState.PLAYING);
      }
    });

    this.ui.btnStatusMenu?.addEventListener("click", () => {
      this.state.setState(GameState.MAIN_MENU);
    });

    this.ui.levelList?.addEventListener("click", (event) => {
      const card = event.target.closest("[data-level]");
      if (!card) return;
      const levelId = Number(card.getAttribute("data-level"));
      this.loadLevel(levelId);
      this.state.setState(GameState.PLAYING);
    });
  }

  loadLevel(levelId) {
    const level = this.levels.find((entry) => entry.id === levelId) ?? level1;
    this.currentLevel = level;
    this.entities.player.reset(level.playerSpawn);
    this.entities.metronome.configure(level.metronomeConfig);
    this.entities.crystal.reset(level.crystalSpawn);
    this._updateHUD();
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

  _update(dt) {
    // Allow Escape to toggle pause while playing or paused
    if (this.input.wasKeyPressed("Escape")) {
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
      this.entities.player.update(dt, this.input);
      this.entities.metronome.update(dt, this.input);
      this.entities.crystal.update(dt, this.elapsedTime);
      this.renderer.setCursor(this.entities.metronome.getDesiredCursor());
      this._updateWeightsHUD();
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

  _updateWeightsHUD() {
    if (!this.ui.hudWeights) return;
    const [left, right] = this.entities.metronome.getNormalizedWeights();
    const leftPct = Math.round(left.ratio * 100);
    const rightPct = Math.round(right.ratio * 100);
    this.ui.hudWeights.textContent = `${leftPct}% • ${rightPct}%`;
  }

  _updateHUD() {
    if (this.ui.hudLevel) {
      this.ui.hudLevel.textContent = this.currentLevel.name;
    }
    if (this.ui.hudTempo) {
      this.ui.hudTempo.textContent = `${this.currentLevel.baseBpm} BPM`;
    }
    this._updateWeightsHUD();
    if (this.ui.hudCrystal) {
      this.ui.hudCrystal.textContent = "STABLE";
    }
    if (this.ui.hudState) {
      this.ui.hudState.textContent = this.state.getState();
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

    const showHud =
      currentState === GameState.PLAYING || currentState === GameState.PAUSED;
    this.ui.hud?.classList.toggle("hidden", !showHud);
    this.ui.controlsHint?.classList.toggle("hidden", currentState !== GameState.PLAYING);

    const statusConfig = {
      [GameState.PAUSED]: {
        eyebrow: "COURT SUSPENDED",
        title: "PAUSED",
        message: "Press Resume or Esc to return to the sandstone court preview.",
        primary: "RESUME",
      },
      [GameState.LEVEL_COMPLETE]: {
        eyebrow: "CADENCE ALIGNED",
        title: "COURT COMPLETE",
        message: "Level progression will be connected in a future milestone.",
        primary: "REPLAY",
      },
      [GameState.GAME_OVER]: {
        eyebrow: "CRYSTAL SHATTERED",
        title: "GAME OVER",
        message: "Failure conditions will be introduced in a future milestone.",
        primary: "RETRY",
      },
      [GameState.CAMPAIGN_COMPLETE]: {
        eyebrow: "ARCHIVE SEALED",
        title: "CAMPAIGN COMPLETE",
        message: "Both monolith courts have been stabilized.",
        primary: "RESTART",
      },
    };

    const config = statusConfig[currentState];
    if (config) {
      this.ui.statusScreen?.classList.remove("hidden");
      if (this.ui.statusEyebrow) this.ui.statusEyebrow.textContent = config.eyebrow;
      if (this.ui.statusTitle) this.ui.statusTitle.textContent = config.title;
      if (this.ui.statusMessage) this.ui.statusMessage.textContent = config.message;
      if (this.ui.btnStatusPrimary) this.ui.btnStatusPrimary.textContent = config.primary;
    } else {
      this.ui.statusScreen?.classList.add("hidden");
    }
  }

  dispose() {
    this.stop();
    window.removeEventListener("resize", this._handleResize);
    this.input.dispose();
  }
}
