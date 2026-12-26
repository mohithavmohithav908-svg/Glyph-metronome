/**
 * Modular in-memory checkpoint manager for per-level progress recovery.
 * Snapshots only validated progress milestones and resets temporary physics
 * states on recovery so restored runs are always clean and stable.
 */
export class CheckpointManager {
  constructor() {
    this.levelId = null;
    this.activatedIds = new Set();
    this.latest = null;
  }

  reset(levelId = null) {
    this.levelId = levelId;
    this.activatedIds.clear();
    this.latest = null;
  }

  hasCheckpoint(expectedLevelId = this.levelId) {
    return Boolean(this.latest && this.latest.levelId === expectedLevelId);
  }

  getLatest(expectedLevelId = this.levelId) {
    if (!this.hasCheckpoint(expectedLevelId)) return null;
    return {
      ...this.latest,
      completedIds: Array.isArray(this.latest.completedIds)
        ? [...this.latest.completedIds]
        : [],
    };
  }

  /**
   * Saves a checkpoint once per unique ID. Returns true if newly activated.
   */
  activate({ id, label, levelId, kind, completedIds = [], activeIndex = 0, bpm = 72 } = {}) {
    if (!id || levelId == null || !kind) return false;
    if (this.levelId !== levelId) return false;
    if (this.activatedIds.has(id)) return false;

    this.activatedIds.add(id);
    this.latest = {
      id: String(id),
      label: String(label ?? "CHECKPOINT SEALED"),
      levelId,
      kind: kind === "puzzle" ? "puzzle" : "objectives",
      completedIds: Array.isArray(completedIds) ? [...completedIds] : [],
      activeIndex: Math.max(0, Number(activeIndex) || 0),
      bpm: Number(bpm) || 72,
    };

    return true;
  }
}
