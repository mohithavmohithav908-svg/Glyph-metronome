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
  platforms: Object.freeze([
    Object.freeze({
      id: "left-cadence",
      label: "L",
      nodeId: "left",
      x: 340,
      y: 378,
      width: 158,
      height: 26,
      liftOffset: 22,
      pattern: Object.freeze([1, 3]),
      targetRatio: 0.35,
      tolerance: 0.24,
    }),
    Object.freeze({
      id: "right-cadence",
      label: "R",
      nodeId: "right",
      x: 940,
      y: 378,
      width: 158,
      height: 26,
      liftOffset: 22,
      pattern: Object.freeze([2, 4]),
      targetRatio: 0.65,
      tolerance: 0.24,
    }),
  ]),
  intro: Object.freeze({
    eyebrow: "COURT I • CADENCE TRAINING",
    message:
      "Slide weights L & R into the rail zones to match 4 beats, and keep the crystal steady with Q / E until all three glyphs seal.",
  }),
  objectives: Object.freeze({
    targetMatches: 4,
    targetSteadySeconds: 4,
    edgeGraceDuration: 1.6,
  }),
  rhythmConfig: Object.freeze({
    patterns: Object.freeze(["alternating_basic"]),
    cycleMeasures: 2,
    autoAdvance: false,
    tempoSteps: Object.freeze([72]),
    rampRate: 18,
  }),
  crystalConfig: Object.freeze({
    windSensitivity: 0,
    beamWindTorque: 0,
    linearDamping: 2.2,
    playerTiltTorque: 2.4,
  }),
});
