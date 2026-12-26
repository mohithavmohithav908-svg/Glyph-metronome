/**
 * Modular objective tracking and win/lose outcome system.
 * Evaluates Level 1 objectives cleanly with idempotent outcome locking
 * so victory or failure can never trigger repeatedly.
 */
export class ObjectiveSystem {
  constructor(config = null) {
    this.config = null;
    this.enabled = false;
    this.objectives = [];
    this.initialWeights = null;
    this.matchedBeats = 0;
    this.steadyTime = 0;
    this.edgeTimer = 0;
    this.edgeGraceDuration = 1.6;
    this.outcome = null; // null | "WIN" | "LOSE"
    this.outcomeLocked = false;
    this.recentCompletionFlash = 0;

    this.configure(config);
  }

  configure(config = null) {
    this.config = config;
    this.enabled = Boolean(config);
    this.initialWeights = null;
    this.matchedBeats = 0;
    this.steadyTime = 0;
    this.edgeTimer = 0;
    this.edgeGraceDuration = config?.edgeGraceDuration ?? 1.6;
    this.outcome = null;
    this.outcomeLocked = false;
    this.recentCompletionFlash = 0;

    if (!this.enabled) {
      this.objectives = [];
      return;
    }

    const targetMatches = config.targetMatches ?? 4;
    const targetSteadySeconds = config.targetSteadySeconds ?? 4;

    this.objectives = [
      {
        id: "move_weights",
        label: "Slide a pendulum weight",
        progress: 0,
        target: 1,
        completed: false,
      },
      {
        id: "match_cadence",
        label: `Match ${targetMatches} platform beats`,
        progress: 0,
        target: targetMatches,
        completed: false,
      },
      {
        id: "steady_crystal",
        label: `Hold crystal steady (${targetSteadySeconds}s)`,
        progress: 0,
        target: targetSteadySeconds,
        completed: false,
      },
    ];
  }

  getObjective(id) {
    return this.objectives.find((obj) => obj.id === id) ?? null;
  }

  _completeObjective(objective) {
    if (!objective || objective.completed) return false;
    objective.completed = true;
    objective.progress = objective.target;
    this.recentCompletionFlash = 1;
    return true;
  }

  /**
   * Records a beat evaluation result from PlatformSystem.
   */
  recordBeatMatch(matched) {
    if (!this.enabled || this.outcomeLocked || !matched) return false;

    const obj = this.getObjective("match_cadence");
    if (!obj || obj.completed) return false;

    this.matchedBeats = Math.min(obj.target, this.matchedBeats + 1);
    obj.progress = this.matchedBeats;
    if (obj.progress >= obj.target) {
      return this._completeObjective(obj);
    }
    return false;
  }

  /**
   * Advances objective tracking and win/lose checks during active gameplay.
   * Returns { outcome, justResolved } where outcome is null | "WIN" | "LOSE".
   */
  update(dt, { normalizedWeights = [], crystalState = null } = {}) {
    if (!this.enabled || this.outcomeLocked) {
      return { outcome: this.outcome, justResolved: false };
    }

    this.recentCompletionFlash = Math.max(0, this.recentCompletionFlash - dt * 1.8);

    // 1. Track meaningful pendulum weight movement
    if (!this.initialWeights && normalizedWeights.length > 0) {
      this.initialWeights = normalizedWeights.map((w) => ({ id: w.id, ratio: w.ratio }));
    }

    const moveObj = this.getObjective("move_weights");
    if (moveObj && !moveObj.completed && this.initialWeights) {
      const moved = normalizedWeights.some((weight) => {
        const start = this.initialWeights.find((item) => item.id === weight.id);
        return start && Math.abs(weight.ratio - start.ratio) >= 0.08;
      });
      if (moved) {
        this._completeObjective(moveObj);
      }
    }

    // 2. Track crystal stability and edge-failure grace timer
    if (crystalState) {
      const steadyObj = this.getObjective("steady_crystal");
      if (steadyObj && !steadyObj.completed && crystalState.balanceState === "STABLE") {
        this.steadyTime = Math.min(steadyObj.target, this.steadyTime + dt);
        steadyObj.progress = this.steadyTime;
        if (this.steadyTime >= steadyObj.target) {
          this._completeObjective(steadyObj);
        }
      }

      if (crystalState.atEdge) {
        this.edgeTimer = Math.min(this.edgeGraceDuration, this.edgeTimer + dt);
        if (this.edgeTimer >= this.edgeGraceDuration) {
          this.outcome = "LOSE";
          this.outcomeLocked = true;
          return { outcome: "LOSE", justResolved: true };
        }
      } else {
        this.edgeTimer = Math.max(0, this.edgeTimer - dt * 1.8);
      }
    }

    // 3. Trigger win only once all required objectives are satisfied
    if (this.objectives.length > 0 && this.objectives.every((obj) => obj.completed)) {
      this.outcome = "WIN";
      this.outcomeLocked = true;
      return { outcome: "WIN", justResolved: true };
    }

    return { outcome: null, justResolved: false };
  }

  getSnapshot() {
    return {
      enabled: this.enabled,
      outcome: this.outcome,
      completedCount: this.objectives.filter((obj) => obj.completed).length,
      totalCount: this.objectives.length,
      edgeDanger: this.edgeGraceDuration > 0 ? this.edgeTimer / this.edgeGraceDuration : 0,
      flash: this.recentCompletionFlash,
      objectives: this.objectives.map((obj) => ({ ...obj })),
    };
  }

  /**
   * Restores completed objective IDs cleanly after checkpoint recovery.
   */
  restoreCompletedIds(completedIds = []) {
    if (!this.enabled || !Array.isArray(completedIds)) return;

    const idSet = new Set(completedIds);
    this.outcome = null;
    this.outcomeLocked = false;
    this.edgeTimer = 0;

    for (const obj of this.objectives) {
      if (idSet.has(obj.id)) {
        obj.completed = true;
        obj.progress = obj.target;
        if (obj.id === "match_cadence") {
          this.matchedBeats = obj.target;
        } else if (obj.id === "steady_crystal") {
          this.steadyTime = obj.target;
        }
      } else {
        obj.completed = false;
        obj.progress = 0;
        if (obj.id === "match_cadence") this.matchedBeats = 0;
        if (obj.id === "steady_crystal") this.steadyTime = 0;
      }
    }
  }
}
