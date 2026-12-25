import { level1 } from "../levels/level1.js";
import { level2 } from "../levels/level2.js";

/**
 * Centralized level manager handling ordered campaign configs,
 * active level tracking, completion state, and sequential unlocking.
 */
export class LevelManager {
  constructor(levels = [level1, level2]) {
    this.levels = Array.isArray(levels) && levels.length > 0 ? levels : [level1];
    this.unlockedIds = new Set([this.levels[0].id]);
    this.completedIds = new Set();
    this.currentLevelId = this.levels[0].id;
  }

  getLevels() {
    return this.levels;
  }

  getCount() {
    return this.levels.length;
  }

  getLevelById(id) {
    return this.levels.find((level) => level.id === Number(id)) ?? null;
  }

  getCurrentLevel() {
    return this.getLevelById(this.currentLevelId) ?? this.levels[0];
  }

  getNextLevel(fromId = this.currentLevelId) {
    const idx = this.levels.findIndex((level) => level.id === Number(fromId));
    if (idx === -1 || idx + 1 >= this.levels.length) return null;
    return this.levels[idx + 1];
  }

  isUnlocked(id) {
    return this.unlockedIds.has(Number(id));
  }

  isCompleted(id) {
    return this.completedIds.has(Number(id));
  }

  /**
   * Select a level only if it exists and is unlocked.
   */
  selectLevel(id) {
    const level = this.getLevelById(id);
    if (!level) {
      return { ok: false, reason: "NOT_FOUND", level: null };
    }
    if (!this.isUnlocked(level.id)) {
      return { ok: false, reason: "LOCKED", level };
    }

    this.currentLevelId = level.id;
    return { ok: true, reason: null, level };
  }

  /**
   * Marks the specified level completed and unlocks the next sequential level.
   * Safe to call repeatedly (idempotent).
   */
  completeLevel(id = this.currentLevelId) {
    const level = this.getLevelById(id);
    if (!level) return { newlyUnlocked: null };

    this.completedIds.add(level.id);
    const next = this.getNextLevel(level.id);
    let newlyUnlocked = null;

    if (next && !this.unlockedIds.has(next.id)) {
      this.unlockedIds.add(next.id);
      newlyUnlocked = next;
    }

    return { newlyUnlocked };
  }

  getLevelSummaries() {
    return this.levels.map((level) => ({
      id: level.id,
      code: level.code,
      name: level.name,
      subtitle: level.subtitle,
      unlocked: this.isUnlocked(level.id),
      completed: this.isCompleted(level.id),
    }));
  }

  resetProgress() {
    this.unlockedIds = new Set([this.levels[0].id]);
    this.completedIds.clear();
    this.currentLevelId = this.levels[0].id;
  }
}
