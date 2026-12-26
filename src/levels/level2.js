/**
 * Level 2 Foundation: High-pressure Eroding Wind Finale.
 * Prepared for future moving desert winds, shifting tempos, and crystal balancing.
 */
export const level2 = Object.freeze({
  id: 2,
  code: "II",
  name: "II — Eroding Wind Finale",
  subtitle: "Tempest Monolith Court",
  baseBpm: 96,
  hasErodingWinds: true,
  playerSpawn: { x: 640, y: 552 },
  metronomeConfig: { centerX: 640, pivotY: 582, bpm: 96 },
  crystalSpawn: { x: 640, y: 398 },
  platforms: Object.freeze([]),
  rhythmConfig: Object.freeze({
    patterns: Object.freeze(["mirror_pulse", "syncopated_shift", "convergence"]),
    cycleMeasures: 2,
    autoAdvance: true,
    tempoSteps: Object.freeze([96, 108, 120]),
    rampRate: 16,
  }),
  windConfig: Object.freeze({
    maxForce: 128,
    calmDuration: 2.6,
    warningDuration: 1.6,
    gustDuration: 2.8,
    cooldownDuration: 1.8,
  }),
  crystalConfig: Object.freeze({
    windSensitivity: 1.0,
    beamWindTorque: 0.0045,
    linearDamping: 1.85,
    playerTiltTorque: 2.75,
  }),
});
