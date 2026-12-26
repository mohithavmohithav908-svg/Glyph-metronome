/**
 * Modular multi-step ancient glyph puzzle sequence system.
 * Enforces strict sequential activation so completed seals cannot reactivate.
 */
export class PuzzleSequenceSystem {
  constructor(config = null) {
    this.enabled = false;
    this.steps = [];
    this.activeIndex = 0;
    this.completed = false;
    this.edgeGraceDuration = 1.6;
    this.edgeTimer = 0;
    this.failed = false;
    this.outcomeLocked = false;
    this.recentSealFlash = 0;

    this.configure(config);
  }

  configure(config = null) {
    this.enabled = Boolean(config && Array.isArray(config.steps) && config.steps.length > 0);
    this.activeIndex = 0;
    this.completed = false;
    this.failed = false;
    this.outcomeLocked = false;
    this.outcomeEmitted = false;
    this.edgeTimer = 0;
    this.edgeGraceDuration = config?.edgeGraceDuration ?? 1.6;
    this.recentSealFlash = 0;

    if (!this.enabled) {
      this.steps = [];
      return;
    }

    this.steps = config.steps.map((step, index) => ({
      id: step.id ?? `seal_${index + 1}`,
      glyph: step.glyph ?? ["I", "II", "III"][index] ?? String(index + 1),
      type: step.type ?? "match_beats", // "match_beats" | "survive_gust" | "steady_match"
      label: step.label ?? `Seal ${index + 1}`,
      target: step.target ?? 1,
      progress: 0,
      completed: false,
      flash: 0,
    }));
  }

  /**
   * Restores previously sealed glyph steps cleanly on checkpoint recovery.
   */
  restoreProgress({ completedIds = [], activeIndex = 0 } = {}) {
    if (!this.enabled) return;

    const idSet = new Set(Array.isArray(completedIds) ? completedIds : []);
    this.completed = false;
    this.failed = false;
    this.outcomeLocked = false;
    this.outcomeEmitted = false;
    this.edgeTimer = 0;

    for (const step of this.steps) {
      if (idSet.has(step.id)) {
        step.completed = true;
        step.progress = step.target;
        step.flash = 0;
      } else {
        step.completed = false;
        step.progress = 0;
        step.flash = 0;
      }
    }

    const firstIncomplete = this.steps.findIndex((step) => !step.completed);
    if (firstIncomplete === -1) {
      this.activeIndex = Math.max(0, this.steps.length - 1);
      this.completed = true;
      this.outcomeLocked = true;
    } else {
      this.activeIndex = Math.min(Math.max(0, activeIndex), firstIncomplete);
    }
  }

  getActiveStep() {
    if (!this.enabled || this.completed) return null;
    return this.steps[this.activeIndex] ?? null;
  }

  _completeActiveStep() {
    const step = this.getActiveStep();
    if (!step || step.completed) return false;

    step.completed = true;
    step.progress = step.target;
    step.flash = 1;
    this.recentSealFlash = 1;

    if (this.activeIndex + 1 < this.steps.length) {
      this.activeIndex += 1;
    } else {
      this.completed = true;
      this.outcomeLocked = true;
    }
    return true;
  }

  /**
   * Called strictly from the Metronome beat callback.
   */
  recordBeatMatch(matched, crystalState = null) {
    if (!this.enabled || this.outcomeLocked || !matched) return false;

    const step = this.getActiveStep();
    if (!step) return false;

    if (step.type === "match_beats") {
      step.progress = Math.min(step.target, step.progress + 1);
      if (step.progress >= step.target) {
        return this._completeActiveStep();
      }
    } else if (step.type === "steady_match") {
      if (crystalState && crystalState.balanceState === "STABLE") {
        step.progress = Math.min(step.target, step.progress + 1);
        if (step.progress >= step.target) {
          return this._completeActiveStep();
        }
      }
    }
    return false;
  }

  /**
   * Advances time-based puzzle conditions and crystal edge-failure check.
   */
  update(dt, { crystalState = null, windState = null } = {}) {
    if (!this.enabled) {
      return { outcome: null, justResolved: false };
    }

    if (this.outcomeLocked) {
      const outcome = this.completed ? "WIN" : this.failed ? "LOSE" : null;
      if (outcome && !this.outcomeEmitted) {
        this.outcomeEmitted = true;
        return { outcome, justResolved: true };
      }
      return { outcome, justResolved: false };
    }

    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.recentSealFlash = Math.max(0, this.recentSealFlash - safeDt * 2);

    for (const step of this.steps) {
      if (step.flash > 0) {
        step.flash = Math.max(0, step.flash - safeDt * 1.6);
      }
    }

    const activeStep = this.getActiveStep();
    if (activeStep && activeStep.type === "survive_gust") {
      const inGust = Boolean(windState?.isGusting);
      const safeCrystal = crystalState && !crystalState.atEdge;
      if (inGust && safeCrystal) {
        activeStep.progress = Math.min(activeStep.target, activeStep.progress + safeDt);
        if (activeStep.progress >= activeStep.target) {
          this._completeActiveStep();
        }
      }
    }

    // Crystal edge failure guard (same fair grace timer model)
    if (crystalState) {
      if (crystalState.atEdge) {
        this.edgeTimer = Math.min(this.edgeGraceDuration, this.edgeTimer + safeDt);
        if (this.edgeTimer >= this.edgeGraceDuration) {
          this.failed = true;
          this.outcomeLocked = true;
          this.outcomeEmitted = true;
          return { outcome: "LOSE", justResolved: true };
        }
      } else {
        this.edgeTimer = Math.max(0, this.edgeTimer - safeDt * 1.8);
      }
    }

    if (this.completed) {
      return { outcome: "WIN", justResolved: true };
    }

    return { outcome: null, justResolved: false };
  }

  getSnapshot() {
    return {
      enabled: this.enabled,
      completedCount: this.steps.filter((s) => s.completed).length,
      totalCount: this.steps.length,
      activeIndex: this.activeIndex,
      edgeDanger: this.edgeGraceDuration > 0 ? this.edgeTimer / this.edgeGraceDuration : 0,
      completed: this.completed,
      failed: this.failed,
      steps: this.steps.map((step, index) => ({
        ...step,
        isActive: !this.completed && index === this.activeIndex,
        isLocked: !step.completed && index > this.activeIndex,
      })),
    };
  }

  render(ctx, time) {
    if (!this.enabled || this.steps.length === 0) return;

    const spacing = 68;
    const centerX = 640;
    const y = 212;
    const startX = centerX - ((this.steps.length - 1) * spacing) * 0.5;

    ctx.save();

    // Connecting ancient glyph arc behind the three seals
    ctx.strokeStyle = "rgba(201, 157, 102, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    ctx.lineTo(startX + (this.steps.length - 1) * spacing, y);
    ctx.stroke();

    // Illuminated energy bridge connecting completed seals
    for (let i = 0; i < this.steps.length - 1; i += 1) {
      if (this.steps[i].completed) {
        const x1 = startX + i * spacing;
        const x2 = x1 + spacing;
        ctx.strokeStyle = "rgba(138, 232, 215, 0.62)";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
      }
    }

    for (let i = 0; i < this.steps.length; i += 1) {
      const step = this.steps[i];
      const sx = startX + i * spacing;
      const isActive = !this.completed && i === this.activeIndex;
      const pulse = isActive ? 0.78 + Math.sin(time * 4) * 0.22 : 1;

      if (step.completed || step.flash > 0.05) {
        const glow = ctx.createRadialGradient(sx, y, 4, sx, y, 32);
        glow.addColorStop(
          0,
          `rgba(138, 232, 215, ${0.36 + step.flash * 0.35})`
        );
        glow.addColorStop(1, "rgba(138, 232, 215, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, y, 32, 0, Math.PI * 2);
        ctx.fill();
      } else if (isActive) {
        const glow = ctx.createRadialGradient(sx, y, 4, sx, y, 28);
        glow.addColorStop(0, `rgba(217, 141, 59, ${0.3 * pulse})`);
        glow.addColorStop(1, "rgba(217, 141, 59, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, y, 28, 0, Math.PI * 2);
        ctx.fill();
      }

      const r = isActive ? 17 : 15;
      ctx.fillStyle = step.completed
        ? "#2a5650"
        : isActive
          ? "#4b321d"
          : "#1d140e";
      ctx.strokeStyle = step.completed
        ? "#9ef0e1"
        : isActive
          ? `rgba(244, 189, 114, ${pulse})`
          : "rgba(201, 157, 102, 0.26)";
      ctx.lineWidth = step.completed || isActive ? 2.1 : 1.4;

      ctx.beginPath();
      ctx.moveTo(sx, y - r);
      ctx.lineTo(sx + r, y);
      ctx.lineTo(sx, y + r);
      ctx.lineTo(sx - r, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = step.completed
        ? "#e6fff9"
        : isActive
          ? "#ffdfa8"
          : "rgba(181, 162, 136, 0.45)";
      ctx.font = 'bold 11px "Courier New", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(step.glyph, sx, y + 0.5);
    }

    ctx.restore();
  }
}
