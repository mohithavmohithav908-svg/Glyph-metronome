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
  platforms: Object.freeze([
    Object.freeze({
      id: "finale-left",
      label: "L",
      nodeId: "left",
      x: 340,
      y: 378,
      width: 158,
      height: 26,
      liftOffset: 22,
      pattern: Object.freeze([1, 4]),
      targetRatio: 0.3,
      tolerance: 0.2,
    }),
    Object.freeze({
      id: "finale-right",
      label: "R",
      nodeId: "right",
      x: 940,
      y: 378,
      width: 158,
      height: 26,
      liftOffset: 22,
      pattern: Object.freeze([2, 3]),
      targetRatio: 0.7,
      tolerance: 0.2,
    }),
  ]),
  intro: Object.freeze({
    eyebrow: "COURT II • ERODING WIND FINALE",
    message:
      "Seal all three ancient glyphs in sequence: match shifting beats, weather a desert gust with Q / E, then align 2 steady beats.",
  }),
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
  puzzleConfig: Object.freeze({
    edgeGraceDuration: 1.6,
    steps: Object.freeze([
      Object.freeze({
        id: "seal_cadence",
        glyph: "I",
        type: "match_beats",
        label: "Match 3 shifting beats",
        target: 3,
      }),
      Object.freeze({
        id: "seal_gust",
        glyph: "II",
        type: "survive_gust",
        label: "Weather a gust (2.2s)",
        target: 2.2,
      }),
      Object.freeze({
        id: "seal_steady",
        glyph: "III",
        type: "steady_match",
        label: "Match 2 steady beats",
        target: 2,
      }),
    ]),
  }),
});
