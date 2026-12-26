import { COURT_BOUNDS } from "./collision.js";

const PHASE_DURATIONS = Object.freeze({
  CALM: 2.6,
  WARNING: 1.6,
  GUST: 2.8,
  COOLDOWN: 1.8,
});

/**
 * Modular eroding desert wind hazard system for Level 2.
 * Uses predictable phase cycles (CALM → WARNING → GUST → COOLDOWN) driven
 * strictly by frame delta time so pausing freezes simulation cleanly.
 */
export class DesertWindSystem {
  constructor(enabled = false, config = null) {
    this.enabled = false;
    this.phase = "CALM"; // "CALM" | "WARNING" | "GUST" | "COOLDOWN"
    this.phaseTimer = 0;
    this.direction = 1; // 1 = blowing right, -1 = blowing left
    this.strength = 0; // normalized 0..1
    this.maxForce = 128; // px/s^2 applied to Crystal external force hook
    this.cycleCount = 0;
    this.streaks = [];

    this._initStreaks();
    this.configure(enabled, config);
  }

  _initStreaks() {
    this.streaks = Array.from({ length: 28 }, (_, index) => ({
      x: (index * 117) % 1280,
      y: 120 + ((index * 73) % 440),
      length: 48 + (index % 5) * 26,
      speed: 240 + (index % 6) * 65,
      alpha: 0.08 + (index % 4) * 0.05,
    }));
  }

  configure(enabled = false, config = null) {
    this.enabled = Boolean(enabled);
    this.phase = "CALM";
    this.phaseTimer = 0;
    this.direction = 1;
    this.strength = 0;
    this.cycleCount = 0;
    this.maxForce = config?.maxForce ?? 128;
    this.durations = {
      CALM: config?.calmDuration ?? PHASE_DURATIONS.CALM,
      WARNING: config?.warningDuration ?? PHASE_DURATIONS.WARNING,
      GUST: config?.gustDuration ?? PHASE_DURATIONS.GUST,
      COOLDOWN: config?.cooldownDuration ?? PHASE_DURATIONS.COOLDOWN,
    };
  }

  /**
   * Returns current horizontal wind force to apply to the crystal payload.
   * Always returns 0 when wind is disabled (e.g. Level 1).
   */
  getCrystalForce() {
    if (!this.enabled || this.phase !== "GUST") return 0;
    return this.direction * this.strength * this.maxForce;
  }

  getSnapshot() {
    return {
      enabled: this.enabled,
      phase: this.phase,
      direction: this.direction,
      directionLabel: this.direction > 0 ? "EAST →" : "WEST ←",
      strength: this.strength,
      percent: Math.round(this.strength * 100),
      isWarning: this.enabled && this.phase === "WARNING",
      isGusting: this.enabled && this.phase === "GUST",
      force: this.getCrystalForce(),
    };
  }

  update(dt) {
    if (!this.enabled) {
      this.strength = 0;
      return 0;
    }

    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.phaseTimer += safeDt;

    const currentDuration = this.durations[this.phase] ?? 2;
    if (this.phaseTimer >= currentDuration) {
      this.phaseTimer -= currentDuration;
      this._advancePhase();
    }

    // Compute smooth, predictable wind intensity envelope
    const t = Math.min(1, this.phaseTimer / (this.durations[this.phase] ?? 2));
    if (this.phase === "CALM") {
      this.strength = 0.06;
    } else if (this.phase === "WARNING") {
      this.strength = 0.14 + t * 0.22;
    } else if (this.phase === "GUST") {
      // Smooth bell curve reaching 1.0 mid-gust for fair player recovery
      this.strength = Math.max(0.35, Math.sin(t * Math.PI));
    } else {
      // COOLDOWN
      this.strength = Math.max(0.06, 0.35 * (1 - t));
    }

    // Move atmospheric sand streaks with current direction & strength
    const speedFactor = 0.35 + this.strength * 1.9;
    for (const streak of this.streaks) {
      streak.x += this.direction * streak.speed * speedFactor * safeDt;
      if (streak.x > 1360) {
        streak.x = -streak.length - 20;
      } else if (streak.x < -streak.length - 40) {
        streak.x = 1340;
      }
    }

    return this.getCrystalForce();
  }

  _advancePhase() {
    if (this.phase === "CALM") {
      this.phase = "WARNING";
    } else if (this.phase === "WARNING") {
      this.phase = "GUST";
    } else if (this.phase === "GUST") {
      this.phase = "COOLDOWN";
    } else {
      this.phase = "CALM";
      this.cycleCount += 1;
      // Alternate direction cleanly each cycle for predictable challenge
      this.direction = this.cycleCount % 2 === 0 ? 1 : -1;
    }
  }

  render(ctx) {
    if (!this.enabled) return;

    const isWarning = this.phase === "WARNING";
    const isGust = this.phase === "GUST";
    const hazeAlpha = isGust
      ? 0.06 + this.strength * 0.12
      : isWarning
        ? 0.04 + this.strength * 0.08
        : 0.02;

    ctx.save();

    // Subtle warm eroding-sand haze sweeping across the court
    const haze = ctx.createLinearGradient(0, COURT_BOUNDS.top, 0, COURT_BOUNDS.bottom);
    haze.addColorStop(0, `rgba(196, 114, 62, ${hazeAlpha * 0.45})`);
    haze.addColorStop(0.55, `rgba(212, 134, 72, ${hazeAlpha})`);
    haze.addColorStop(1, `rgba(148, 76, 38, ${hazeAlpha * 0.65})`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, 1280, 720);

    // Moving sand gust streaks
    for (const streak of this.streaks) {
      const alpha = streak.alpha * (0.35 + this.strength * 1.65);
      const len = streak.length * (0.65 + this.strength * 0.9);
      const x1 = streak.x;
      const x2 = x1 + this.direction * len;

      const grad = ctx.createLinearGradient(x1, streak.y, x2, streak.y);
      grad.addColorStop(0, "rgba(232, 168, 108, 0)");
      grad.addColorStop(0.5, `rgba(232, 168, 108, ${Math.min(0.65, alpha)})`);
      grad.addColorStop(1, "rgba(232, 168, 108, 0)");

      ctx.strokeStyle = grad;
      ctx.lineWidth = isGust ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(x1, streak.y);
      ctx.lineTo(x2, streak.y);
      ctx.stroke();
    }

    // Subtle wind direction telegraph chevrons during WARNING & GUST
    if (isWarning || isGust) {
      const arrowY = 304;
      const pulse = 0.72 + Math.sin(this.phaseTimer * 8) * 0.28;
      const arrowColor = isGust
        ? `rgba(240, 146, 86, ${(0.42 + this.strength * 0.35) * pulse})`
        : `rgba(244, 198, 114, ${0.55 * pulse})`;
      const dir = this.direction;

      ctx.strokeStyle = arrowColor;
      ctx.lineWidth = 2;
      for (const baseX of [480, 800]) {
        for (let i = 0; i < 2; i += 1) {
          const ox = baseX + dir * (i * 18 - 9);
          ctx.beginPath();
          ctx.moveTo(ox - dir * 7, arrowY - 10);
          ctx.lineTo(ox + dir * 7, arrowY);
          ctx.lineTo(ox - dir * 7, arrowY + 10);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }
}
