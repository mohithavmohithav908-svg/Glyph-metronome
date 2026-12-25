/**
 * Level 1 Foundation: Introductory Sandstone Monolith Court.
 * Single-screen court with a two-node metronome and no active eroding desert winds.
 */
export const level1 = Object.freeze({
  id: 1,
  code: "I",
  name: "I — Monolith Court",
  subtitle: "Introductory Sandstone Court",
  baseBpm: 72,
  hasErodingWinds: false,
  playerSpawn: { x: 640, y: 552 },
  metronomeConfig: { centerX: 640, pivotY: 582, bpm: 72 },
  crystalSpawn: { x: 640, y: 398 },
  intro: Object.freeze({
    eyebrow: "COURT I • INTRODUCTION",
    message:
      "Learn the two-node metronome in calm air. Drag L & R weights along the etched rail (or press 1 / 2 / Tab, then A / D) and shift tempo with − / +.",
  }),
});
