/**
 * Modular rhythm pattern catalog and controller.
 * Uses the existing Metronome beat events as its sole timing source — no independent timers.
 */
export const RHYTHM_PATTERNS = Object.freeze({
  alternating_basic: Object.freeze({
    id: "alternating_basic",
    name: "ALTERNATING",
    difficulty: 1,
    beatsPerMeasure: 4,
    tracks: Object.freeze({
      left: Object.freeze([1, 3]),
      right: Object.freeze([2, 4]),
    }),
  }),
  mirror_pulse: Object.freeze({
    id: "mirror_pulse",
    name: "MIRROR PULSE",
    difficulty: 2,
    beatsPerMeasure: 4,
    tracks: Object.freeze({
      left: Object.freeze([1, 4]),
      right: Object.freeze([2, 3]),
    }),
  }),
  syncopated_shift: Object.freeze({
    id: "syncopated_shift",
    name: "SYNCOPATED",
    difficulty: 3,
    beatsPerMeasure: 4,
    tracks: Object.freeze({
      left: Object.freeze([1, 2, 4]),
      right: Object.freeze([2, 3]),
    }),
  }),
  convergence: Object.freeze({
    id: "convergence",
    name: "CONVERGENCE",
    difficulty: 3,
    beatsPerMeasure: 4,
    tracks: Object.freeze({
      left: Object.freeze([1, 3, 4]),
      right: Object.freeze([2, 4]),
    }),
  }),
});

export class RhythmPatternController {
  constructor(config = null) {
    this.sequence = [];
    this.patternIndex = 0;
    this.measuresOnPattern = 0;
    this.cycleMeasures = 2;
    this.autoAdvance = false;
    this.tempoSteps = [];
    this.tempoStepIndex = 0;
    this.targetBpm = 72;
    this.currentBpm = 72;
    this.rampRate = 18; // BPM per second for smooth, drift-free transitions
    this.lastPatternChanged = false;
    this.lastBeatResult = null; // "hit" | "miss" | null
    this.lastBeatFeedbackTimer = 0;

    this.configure(config);
  }

  configure(config = null, baseBpm = 72) {
    const patternIds = Array.isArray(config?.patterns) && config.patterns.length > 0
      ? config.patterns
      : ["alternating_basic"];

    this.sequence = patternIds
      .map((id) => RHYTHM_PATTERNS[id])
      .filter(Boolean);

    if (this.sequence.length === 0) {
      this.sequence = [RHYTHM_PATTERNS.alternating_basic];
    }

    this.patternIndex = 0;
    this.measuresOnPattern = 0;
    this.cycleMeasures = Math.max(1, config?.cycleMeasures ?? 2);
    this.autoAdvance = Boolean(config?.autoAdvance) && this.sequence.length > 1;

    this.tempoSteps =
      Array.isArray(config?.tempoSteps) && config.tempoSteps.length > 0
        ? [...config.tempoSteps]
        : [baseBpm];
    this.tempoStepIndex = 0;
    this.currentBpm = this.tempoSteps[0];
    this.targetBpm = this.tempoSteps[0];
    this.rampRate = Math.max(4, config?.rampRate ?? 18);

    this.lastPatternChanged = false;
    this.lastBeatResult = null;
    this.lastBeatFeedbackTimer = 0;
  }

  getCurrentPattern() {
    return this.sequence[this.patternIndex] ?? RHYTHM_PATTERNS.alternating_basic;
  }

  getUpcomingCue(beatState) {
    const pattern = this.getCurrentPattern();
    const beatsPerMeasure = beatState?.beatsPerMeasure ?? pattern.beatsPerMeasure;
    const currentBeat = beatState?.beatInMeasure ?? 0;
    const nextBeat = currentBeat === 0 ? 1 : (currentBeat % beatsPerMeasure) + 1;

    const activeSides = [];
    if (pattern.tracks.left?.includes(nextBeat)) activeSides.push("L");
    if (pattern.tracks.right?.includes(nextBeat)) activeSides.push("R");

    return {
      nextBeat,
      sides: activeSides,
      label: activeSides.length > 0 ? activeSides.join("+") : "REST",
    };
  }

  /**
   * Respect manual player tempo adjustments by updating both target and active BPM target.
   */
  overrideTargetBpm(nextBpm) {
    this.targetBpm = nextBpm;
    this.currentBpm = nextBpm;
  }

  /**
   * Called strictly from the Metronome beat callback.
   * Advances pattern sequence cleanly at measure boundaries when autoAdvance is enabled.
   */
  onBeat(beatState, matchResult = null) {
    this.lastPatternChanged = false;

    if (matchResult) {
      if (matchResult.allActiveMatched) {
        this.lastBeatResult = "hit";
        this.lastBeatFeedbackTimer = 0.28;
      } else if (!matchResult.matchedAny) {
        this.lastBeatResult = "miss";
        this.lastBeatFeedbackTimer = 0.24;
      }
    }

    const beatsPerMeasure = beatState?.beatsPerMeasure ?? 4;
    if (
      this.autoAdvance &&
      beatState?.beatInMeasure === beatsPerMeasure &&
      beatState?.beatCount > 0
    ) {
      this.measuresOnPattern += 1;
      if (this.measuresOnPattern >= this.cycleMeasures) {
        this.measuresOnPattern = 0;
        this.patternIndex = (this.patternIndex + 1) % this.sequence.length;
        this.lastPatternChanged = true;

        if (this.tempoSteps.length > 1) {
          this.tempoStepIndex = (this.tempoStepIndex + 1) % this.tempoSteps.length;
          this.targetBpm = this.tempoSteps[this.tempoStepIndex];
        }
      }
    }

    return {
      pattern: this.getCurrentPattern(),
      patternChanged: this.lastPatternChanged,
      targetBpm: this.targetBpm,
    };
  }

  /**
   * Smoothly ramps currentBpm toward targetBpm each frame without resetting phase.
   */
  update(dt) {
    if (this.lastBeatFeedbackTimer > 0) {
      this.lastBeatFeedbackTimer = Math.max(0, this.lastBeatFeedbackTimer - dt);
      if (this.lastBeatFeedbackTimer === 0) {
        this.lastBeatResult = null;
      }
    }

    const diff = this.targetBpm - this.currentBpm;
    if (Math.abs(diff) <= 0.05) {
      this.currentBpm = this.targetBpm;
      return this.currentBpm;
    }

    const maxStep = this.rampRate * dt;
    this.currentBpm += Math.sign(diff) * Math.min(Math.abs(diff), maxStep);
    return this.currentBpm;
  }

  getSnapshot(beatState) {
    const pattern = this.getCurrentPattern();
    return {
      patternId: pattern.id,
      patternName: pattern.name,
      difficulty: pattern.difficulty,
      upcoming: this.getUpcomingCue(beatState),
      currentBpm: this.currentBpm,
      targetBpm: this.targetBpm,
      isRamping: Math.abs(this.targetBpm - this.currentBpm) > 0.25,
      autoAdvance: this.autoAdvance,
      lastBeatResult: this.lastBeatResult,
    };
  }
}
