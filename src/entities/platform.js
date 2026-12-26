import { COURT_BOUNDS, resolveCourtBoundary } from "./../systems/collision.js";

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Modular rhythm-responsive sandstone platform system.
 * Driven strictly by the existing Metronome beat state — zero independent timers.
 */
export class PlatformSystem {
  constructor(configs = []) {
    this.platforms = [];
    this.matchStreak = 0;
    this.lastMatchFlash = 0;
    this.lastMatchedBeat = false;
    this.configure(configs);
  }

  configure(configs = []) {
    this.matchStreak = 0;
    this.lastMatchFlash = 0;
    this.lastMatchedBeat = false;

    this.platforms = configs.map((cfg) => {
      const width = cfg.width ?? 164;
      const height = cfg.height ?? 26;
      const boundsCheck = resolveCourtBoundary(
        cfg.x ?? 640,
        cfg.y ?? 428,
        Math.max(width * 0.5, height * 0.5),
        COURT_BOUNDS
      );

      return {
        id: cfg.id ?? "platform",
        label: cfg.label ?? "",
        nodeId: cfg.nodeId ?? "left",
        x: boundsCheck.x,
        baseY: clamp(cfg.y ?? 428, COURT_BOUNDS.top + 80, COURT_BOUNDS.bottom - 90),
        y: clamp(cfg.y ?? 428, COURT_BOUNDS.top + 80, COURT_BOUNDS.bottom - 90),
        width,
        height,
        liftOffset: cfg.liftOffset ?? 22,
        pattern: Array.isArray(cfg.pattern) && cfg.pattern.length > 0 ? [...cfg.pattern] : [1, 3],
        targetRatio: clamp(cfg.targetRatio ?? 0.5, 0.1, 0.9),
        tolerance: clamp(cfg.tolerance ?? 0.22, 0.08, 0.45),
        state: "inactive", // "inactive" | "ready" | "active"
        elevation: 0, // 0..1 visual lift progress
        matchFlash: 0, // 0..1 positive cadence match pulse
        missFlash: 0, // 0..1 subtle off-target cue
      };
    });
  }

  /**
   * Updates platform beat patterns in place without interrupting transitions
   * or active visual flashes.
   */
  applyPattern(patternDef) {
    if (!patternDef?.tracks) return;

    for (const platform of this.platforms) {
      const nextPattern = patternDef.tracks[platform.nodeId];
      if (Array.isArray(nextPattern) && nextPattern.length > 0) {
        platform.pattern = [...nextPattern];
      }
    }
  }

  /**
   * Returns target marker definitions for the metronome rail so players can
   * clearly see each platform's cadence matching zone.
   */
  getTargetZones() {
    return this.platforms.map((platform) => ({
      nodeId: platform.nodeId,
      targetRatio: platform.targetRatio,
      tolerance: platform.tolerance,
      state: platform.state,
      matchFlash: platform.matchFlash,
    }));
  }

  isWeightMatched(platform, normalizedWeights) {
    const entry = normalizedWeights.find((w) => w.id === platform.nodeId);
    if (!entry) return false;
    return Math.abs(entry.ratio - platform.targetRatio) <= platform.tolerance;
  }

  /**
   * Evaluates cadence matching directly when the Metronome triggers a beat.
   * Returns { matchedAny, allActiveMatched, matchStreak }.
   */
  evaluateBeat(beatState, normalizedWeights = []) {
    const beatInMeasure = beatState?.beatInMeasure ?? 0;
    if (beatInMeasure === 0) {
      return { matchedAny: false, allActiveMatched: false, matchStreak: this.matchStreak };
    }

    let activeCount = 0;
    let matchedCount = 0;

    for (const platform of this.platforms) {
      const isActive = platform.pattern.includes(beatInMeasure);
      if (!isActive) continue;

      activeCount += 1;
      if (this.isWeightMatched(platform, normalizedWeights)) {
        matchedCount += 1;
        platform.matchFlash = 1;
        platform.missFlash = 0;
      } else {
        platform.missFlash = 0.75;
      }
    }

    const allActiveMatched = activeCount > 0 && matchedCount === activeCount;
    const matchedAny = matchedCount > 0;

    if (allActiveMatched) {
      this.matchStreak += 1;
      this.lastMatchFlash = 1;
      this.lastMatchedBeat = true;
    } else if (activeCount > 0) {
      this.matchStreak = 0;
      this.lastMatchedBeat = false;
    }

    return {
      matchedAny,
      allActiveMatched,
      matchStreak: this.matchStreak,
    };
  }

  /**
   * Smoothly updates platform states & visual transitions from the shared
   * metronome beat state.
   */
  update(dt, beatState) {
    const beatInMeasure = beatState?.beatInMeasure ?? 0;
    const beatsPerMeasure = beatState?.beatsPerMeasure ?? 4;
    const beatProgress = beatState?.beatProgress ?? 0;
    const nextBeat =
      beatInMeasure === 0 ? 1 : (beatInMeasure % beatsPerMeasure) + 1;

    this.lastMatchFlash = Math.max(0, this.lastMatchFlash - dt * 2.6);

    for (const platform of this.platforms) {
      const isActive = beatInMeasure > 0 && platform.pattern.includes(beatInMeasure);
      const isReady = !isActive && platform.pattern.includes(nextBeat) && beatProgress >= 0.35;

      if (isActive) {
        platform.state = "active";
      } else if (isReady) {
        platform.state = "ready";
      } else {
        platform.state = "inactive";
      }

      const targetElevation =
        platform.state === "active" ? 1 : platform.state === "ready" ? 0.38 : 0;
      const blend = 1 - Math.exp(-12 * dt);
      platform.elevation += (targetElevation - platform.elevation) * blend;
      platform.y = platform.baseY - platform.elevation * platform.liftOffset;

      platform.matchFlash = Math.max(0, platform.matchFlash - dt * 2.2);
      platform.missFlash = Math.max(0, platform.missFlash - dt * 2.8);
    }
  }

  render(ctx, beatState = {}) {
    const beatInMeasure = beatState?.beatInMeasure ?? 0;
    const beatsPerMeasure = beatState?.beatsPerMeasure ?? 4;

    ctx.save();

    for (const platform of this.platforms) {
      const halfW = platform.width * 0.5;
      const left = platform.x - halfW;
      const top = platform.y - platform.height * 0.5;
      const isActive = platform.state === "active";
      const isReady = platform.state === "ready";

      // Subtle vertical stone guide rails tying platform to the court
      ctx.strokeStyle = isActive
        ? "rgba(217, 141, 59, 0.38)"
        : "rgba(201, 157, 102, 0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(platform.x - halfW + 18, platform.baseY - platform.liftOffset - 16);
      ctx.lineTo(platform.x - halfW + 18, platform.baseY + 26);
      ctx.moveTo(platform.x + halfW - 18, platform.baseY - platform.liftOffset - 16);
      ctx.lineTo(platform.x + halfW - 18, platform.baseY + 26);
      ctx.stroke();

      // Match pulse aura when player successfully hits the beat
      if (platform.matchFlash > 0.04) {
        const glow = ctx.createRadialGradient(
          platform.x,
          platform.y,
          12,
          platform.x,
          platform.y,
          halfW + 34
        );
        glow.addColorStop(0, `rgba(126, 214, 198, ${0.42 * platform.matchFlash})`);
        glow.addColorStop(1, "rgba(126, 214, 198, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(platform.x, platform.y, halfW + 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Platform sandstone slab body
      const bodyGrad = ctx.createLinearGradient(left, top, left, top + platform.height);
      if (platform.matchFlash > 0.25) {
        bodyGrad.addColorStop(0, "#4f7069");
        bodyGrad.addColorStop(1, "#21322e");
      } else if (isActive) {
        bodyGrad.addColorStop(0, "#5e4128");
        bodyGrad.addColorStop(1, "#2c1d12");
      } else if (isReady) {
        bodyGrad.addColorStop(0, "#453120");
        bodyGrad.addColorStop(1, "#231710");
      } else {
        bodyGrad.addColorStop(0, "#291d15");
        bodyGrad.addColorStop(1, "#160f0a");
      }

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle =
        platform.matchFlash > 0.15
          ? `rgba(154, 240, 224, ${0.65 + platform.matchFlash * 0.35})`
          : platform.missFlash > 0.15
            ? `rgba(208, 92, 62, ${0.55 + platform.missFlash * 0.35})`
            : isActive
              ? "#f0b163"
              : isReady
                ? "rgba(217, 141, 59, 0.65)"
                : "rgba(201, 157, 102, 0.24)";
      ctx.lineWidth = isActive || platform.matchFlash > 0.15 ? 2.2 : 1.5;

      ctx.fillRect(left, top, platform.width, platform.height);
      ctx.strokeRect(left, top, platform.width, platform.height);

      // Etched top highlight line
      ctx.strokeStyle =
        platform.matchFlash > 0.2
          ? "rgba(216, 255, 246, 0.8)"
          : isActive
            ? "rgba(255, 224, 152, 0.72)"
            : isReady
              ? "rgba(217, 141, 59, 0.42)"
              : "rgba(201, 157, 102, 0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left + 6, top + 2);
      ctx.lineTo(left + platform.width - 6, top + 2);
      ctx.stroke();

      // 4-beat cadence pattern pips carved across the platform face
      const pipSpacing = 22;
      const startX = platform.x - ((beatsPerMeasure - 1) * pipSpacing) * 0.5;
      for (let beat = 1; beat <= beatsPerMeasure; beat += 1) {
        const px = startX + (beat - 1) * pipSpacing;
        const py = platform.y + 1;
        const inPattern = platform.pattern.includes(beat);
        const isCurrent = beatInMeasure === beat;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        const size = inPattern ? (isCurrent ? 6.5 : 5) : 3.2;

        if (inPattern && isCurrent) {
          ctx.fillStyle = platform.matchFlash > 0.2 ? "#b8fff0" : "#ffdfa8";
          ctx.strokeStyle = "#fff8eb";
          ctx.lineWidth = 1.2;
        } else if (inPattern) {
          ctx.fillStyle = isReady ? "#d98d3b" : "rgba(217, 141, 59, 0.6)";
          ctx.strokeStyle = "rgba(255, 224, 152, 0.45)";
          ctx.lineWidth = 1;
        } else {
          ctx.fillStyle = "rgba(18, 12, 8, 0.75)";
          ctx.strokeStyle = "rgba(201, 157, 102, 0.2)";
          ctx.lineWidth = 1;
        }

        ctx.fillRect(-size * 0.5, -size * 0.5, size, size);
        ctx.strokeRect(-size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      // Crisp state label floating just beneath the platform slab
      const stateText =
        platform.matchFlash > 0.25
          ? `${platform.label} • MATCHED`
          : isActive
            ? `${platform.label} • ACTIVE`
            : isReady
              ? `${platform.label} • READY`
              : `${platform.label} • REST`;
      ctx.font = '600 10px "Courier New", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle =
        platform.matchFlash > 0.25
          ? "rgba(164, 244, 228, 0.96)"
          : isActive
            ? "rgba(255, 224, 152, 0.92)"
            : isReady
              ? "rgba(217, 141, 59, 0.8)"
              : "rgba(181, 162, 136, 0.48)";
      ctx.fillText(stateText, platform.x, top + platform.height + 6);
    }

    ctx.restore();
  }
}
