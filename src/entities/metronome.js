import {
  COURT_BOUNDS,
  isPointInCircle,
  resolvePairSeparation,
  resolveTrackBoundary,
} from "../systems/collision.js";

export const MIN_BPM = 40;
export const MAX_BPM = 160;
export const BPM_STEP = 4;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Two-node ancient metronome mechanism with movable pendulum weights
 * synchronized to a time-based rhythmic cycle.
 */
export class Metronome {
  constructor({ centerX = 640, pivotY = 582, bpm = 72 } = {}) {
    this.centerX = centerX;
    this.pivotY = pivotY;
    this.trackY = pivotY - 22;
    this.bpm = clamp(bpm, MIN_BPM, MAX_BPM);

    this.beatsPerMeasure = 4;
    this.beatProgress = 0; // Normalized 0..1 position inside current beat
    this.beatCount = 0;
    this.beatPulse = 0; // Decaying 1..0 pulse envelope triggered each beat
    this.lastBeatWasAccent = false;
    this.pulseRings = [];
    this.targetZones = [];
    this.onBeat = null;

    this.trackHalfSpan = 360;
    this.centerGap = 56;
    this.weightRadius = 22;
    this.keyboardSpeed = 340;
    this.smoothingRate = 16;

    this.nodes = [];
    this.selectedNodeId = "left";
    this.hoveredNodeId = null;
    this.draggedNodeId = null;
    this.dragOffsetX = 0;

    this._buildNodes();
  }

  _buildNodes() {
    const outerLeft = this.centerX - this.trackHalfSpan;
    const innerLeft = this.centerX - this.centerGap;
    const innerRight = this.centerX + this.centerGap;
    const outerRight = this.centerX + this.trackHalfSpan;

    const leftStart = outerLeft + (innerLeft - outerLeft) * 0.5;
    const rightStart = innerRight + (outerRight - innerRight) * 0.5;

    this.nodes = [
      {
        id: "left",
        label: "L",
        minX: outerLeft + 22,
        maxX: innerLeft - 22,
        x: leftStart,
        targetX: leftStart,
        armLength: 146,
        visualScale: 1,
        pulse: 0,
        boundaryHit: null,
        hitMinFlash: 0,
        hitMaxFlash: 0,
      },
      {
        id: "right",
        label: "R",
        minX: innerRight + 22,
        maxX: outerRight - 22,
        x: rightStart,
        targetX: rightStart,
        armLength: 146,
        visualScale: 1,
        pulse: 0,
        boundaryHit: null,
        hitMinFlash: 0,
        hitMaxFlash: 0,
      },
    ];
  }

  configure(config = {}) {
    this.centerX = config.centerX ?? this.centerX;
    this.pivotY = config.pivotY ?? this.pivotY;
    this.trackY = this.pivotY - 22;
    this.bpm = clamp(config.bpm ?? this.bpm, MIN_BPM, MAX_BPM);
    this.beatProgress = 0;
    this.beatCount = 0;
    this.beatPulse = 0;
    this.lastBeatWasAccent = false;
    this.pulseRings = [];
    this.targetZones = [];
    this.selectedNodeId = "left";
    this.hoveredNodeId = null;
    this.draggedNodeId = null;
    this.dragOffsetX = 0;
    this._buildNodes();
  }

  setBeatListener(listener) {
    this.onBeat = typeof listener === "function" ? listener : null;
  }

  setTargetZones(zones = []) {
    this.targetZones = Array.isArray(zones) ? zones : [];
  }

  /**
   * Adjust tempo without resetting normalized beat phase so timing stays smooth.
   */
  setBpm(nextBpm) {
    const clamped = clamp(Math.round(nextBpm), MIN_BPM, MAX_BPM);
    if (clamped === this.bpm) return this.bpm;
    this.bpm = clamped;
    return this.bpm;
  }

  adjustBpm(delta) {
    return this.setBpm(this.bpm + delta);
  }

  getBpm() {
    return this.bpm;
  }

  getBeatState() {
    const beatInMeasure =
      this.beatCount === 0 ? 0 : ((this.beatCount - 1) % this.beatsPerMeasure) + 1;
    return {
      bpm: this.bpm,
      beatCount: this.beatCount,
      beatInMeasure,
      beatsPerMeasure: this.beatsPerMeasure,
      beatProgress: this.beatProgress,
      beatPulse: this.beatPulse,
      isAccent: this.lastBeatWasAccent,
    };
  }

  cancelInteraction() {
    this.draggedNodeId = null;
    this.hoveredNodeId = null;
    this.dragOffsetX = 0;
  }

  getNodeById(id) {
    return this.nodes.find((node) => node.id === id) ?? null;
  }

  getNormalizedWeights() {
    return this.nodes.map((node) => {
      const span = Math.max(1, node.maxX - node.minX);
      const t = clamp((node.x - node.minX) / span, 0, 1);
      return { id: node.id, label: node.label, ratio: t };
    });
  }

  getDesiredCursor() {
    if (this.draggedNodeId) return "grabbing";
    if (this.hoveredNodeId) return "grab";
    return "default";
  }

  _hitTestWeight(worldX, worldY) {
    const hitRadius = 38;
    let closest = null;
    let bestDistSq = hitRadius * hitRadius;

    for (const node of this.nodes) {
      if (!isPointInCircle(worldX, worldY, node.x, this.trackY, hitRadius)) {
        continue;
      }
      const dx = worldX - node.x;
      const dy = worldY - this.trackY;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        closest = node;
      }
    }

    return closest;
  }

  _hitTestTrackSegment(worldX, worldY) {
    const verticalPadding = 34;
    if (Math.abs(worldY - this.trackY) > verticalPadding) {
      return null;
    }

    for (const node of this.nodes) {
      if (worldX >= node.minX - 24 && worldX <= node.maxX + 24) {
        return node;
      }
    }

    return null;
  }

  _applyTrackBounds(node, desiredX) {
    const result = resolveTrackBoundary(
      desiredX,
      node.minX,
      node.maxX,
      this.weightRadius,
      COURT_BOUNDS
    );
    node.targetX = result.x;
    node.boundaryHit = result.side;

    if (result.hitMin) {
      node.hitMinFlash = Math.max(node.hitMinFlash, 0.9);
    }
    if (result.hitMax) {
      node.hitMaxFlash = Math.max(node.hitMaxFlash, 0.9);
    }
    return result;
  }

  _handleKeyboard(dt, input) {
    if (input.wasKeyPressed("Digit1")) {
      this.selectedNodeId = "left";
    } else if (input.wasKeyPressed("Digit2")) {
      this.selectedNodeId = "right";
    } else if (input.wasKeyPressed("Tab")) {
      this.selectedNodeId = this.selectedNodeId === "left" ? "right" : "left";
    }

    const activeNode = this.getNodeById(this.selectedNodeId);
    if (!activeNode || this.draggedNodeId) return;

    let direction = 0;
    if (input.isKeyDown("ArrowLeft") || input.isKeyDown("KeyA")) {
      direction -= 1;
    }
    if (input.isKeyDown("ArrowRight") || input.isKeyDown("KeyD")) {
      direction += 1;
    }

    if (direction !== 0) {
      this._applyTrackBounds(activeNode, activeNode.targetX + direction * this.keyboardSpeed * dt);
    }
  }

  _handlePointer(input) {
    const { pointer } = input;
    const hitWeight = pointer.active ? this._hitTestWeight(pointer.x, pointer.y) : null;
    const hitTrack = pointer.active ? this._hitTestTrackSegment(pointer.x, pointer.y) : null;

    this.hoveredNodeId = this.draggedNodeId ?? hitWeight?.id ?? null;

    if (pointer.justPressed) {
      const targetNode = hitWeight ?? hitTrack;
      if (targetNode) {
        this.selectedNodeId = targetNode.id;
        this.draggedNodeId = targetNode.id;

        if (hitWeight && hitWeight.id === targetNode.id) {
          this.dragOffsetX = targetNode.x - pointer.x;
        } else {
          this.dragOffsetX = 0;
          this._applyTrackBounds(targetNode, pointer.x);
        }
      }
    }

    if (this.draggedNodeId) {
      const draggedNode = this.getNodeById(this.draggedNodeId);
      if (draggedNode) {
        this._applyTrackBounds(draggedNode, pointer.x + this.dragOffsetX);
      }
    }

    if (pointer.justReleased || !pointer.isDown) {
      this.draggedNodeId = null;
      this.dragOffsetX = 0;
    }
  }

  _advanceRhythm(dt) {
    const beatsPerSecond = this.bpm / 60;
    this.beatProgress += dt * beatsPerSecond;

    // Trigger exact time-based beats even if a frame was long
    while (this.beatProgress >= 1) {
      this.beatProgress -= 1;
      this.beatCount += 1;
      const beatInMeasure = ((this.beatCount - 1) % this.beatsPerMeasure) + 1;
      const isAccent = beatInMeasure === 1;

      this.beatPulse = 1;
      this.lastBeatWasAccent = isAccent;
      if (this.pulseRings.length >= 8) {
        this.pulseRings.shift();
      }
      this.pulseRings.push({
        radius: 16,
        maxRadius: isAccent ? 128 : 88,
        alpha: isAccent ? 0.78 : 0.48,
        isAccent,
      });

      this.onBeat?.({
        beatCount: this.beatCount,
        beatInMeasure,
        beatsPerMeasure: this.beatsPerMeasure,
        isAccent,
        bpm: this.bpm,
      });
    }

    // Smooth decay envelope for beat illumination
    const decayRate = Math.max(3.6, beatsPerSecond * 2.8);
    this.beatPulse = Math.max(0, this.beatPulse - decayRate * dt);

    // Update expanding beat rings
    for (let i = this.pulseRings.length - 1; i >= 0; i -= 1) {
      const ring = this.pulseRings[i];
      ring.radius += (ring.isAccent ? 190 : 145) * dt;
      ring.alpha = Math.max(0, ring.alpha - 1.45 * dt);
      if (ring.alpha <= 0 || ring.radius >= ring.maxRadius) {
        this.pulseRings.splice(i, 1);
      }
    }
  }

  update(dt, input) {
    if (input) {
      this._handlePointer(input);
      this._handleKeyboard(dt, input);
    }

    this._advanceRhythm(dt);

    const blend = 1 - Math.exp(-this.smoothingRate * dt);

    for (const node of this.nodes) {
      const targetCheck = resolveTrackBoundary(
        node.targetX,
        node.minX,
        node.maxX,
        this.weightRadius,
        COURT_BOUNDS
      );
      node.targetX = targetCheck.x;

      node.x += (node.targetX - node.x) * blend;
      if (Math.abs(node.targetX - node.x) < 0.05) {
        node.x = node.targetX;
      }

      const posCheck = resolveTrackBoundary(
        node.x,
        node.minX,
        node.maxX,
        this.weightRadius,
        COURT_BOUNDS
      );
      node.x = posCheck.x;
      if (posCheck.hitMin) {
        node.boundaryHit = "min";
      } else if (posCheck.hitMax) {
        node.boundaryHit = "max";
      } else {
        node.boundaryHit = null;
      }

      node.hitMinFlash = Math.max(0, node.hitMinFlash - dt * 3.2);
      node.hitMaxFlash = Math.max(0, node.hitMaxFlash - dt * 3.2);

      const isDragged = this.draggedNodeId === node.id;
      const isHovered = this.hoveredNodeId === node.id;
      const isSelected = this.selectedNodeId === node.id;

      const targetScale = isDragged ? 1.18 : isHovered ? 1.1 : isSelected ? 1.05 : 1.0;
      node.visualScale += (targetScale - node.visualScale) * Math.min(1, dt * 14);
      node.pulse = Math.max(0, node.pulse + dt * 4);
    }

    resolvePairSeparation(this.nodes[0], this.nodes[1], this.weightRadius * 2);
  }

  render(ctx) {
    const railLeft = this.centerX - this.trackHalfSpan;
    const railRight = this.centerX + this.trackHalfSpan;
    const trackY = this.trackY;
    const beatGlow = this.beatPulse;
    const continuousBeat = this.beatCount + this.beatProgress;
    // Cosine wave reaches its peak at each integer beat strike
    const swingWave = Math.cos(continuousBeat * Math.PI);

    ctx.save();

    // Expanding beat pulse rings from the center glyph
    for (const ring of this.pulseRings) {
      ctx.strokeStyle = ring.isAccent
        ? `rgba(244, 189, 114, ${ring.alpha})`
        : `rgba(217, 141, 59, ${ring.alpha * 0.85})`;
      ctx.lineWidth = ring.isAccent ? 2.5 : 1.6;
      ctx.beginPath();
      ctx.arc(this.centerX, trackY, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Base sandstone rail housing
    ctx.fillStyle = "#1b130d";
    ctx.strokeStyle = `rgba(201, 157, 102, ${0.42 + beatGlow * 0.28})`;
    ctx.lineWidth = 2;
    ctx.fillRect(railLeft, trackY - 9, railRight - railLeft, 18);
    ctx.strokeRect(railLeft, trackY - 9, railRight - railLeft, 18);

    // Subtle beat progress fill bar along the central divider
    ctx.fillStyle = "#2f2116";
    ctx.strokeStyle = `rgba(217, 141, 59, ${0.65 + beatGlow * 0.35})`;
    ctx.lineWidth = 1.6;
    ctx.fillRect(this.centerX - this.centerGap, trackY - 16, this.centerGap * 2, 32);
    ctx.strokeRect(this.centerX - this.centerGap, trackY - 16, this.centerGap * 2, 32);

    // Thin beat-phase progress gauge beneath center glyph
    const gaugeWidth = this.centerGap * 1.6;
    ctx.fillStyle = "rgba(12, 8, 5, 0.72)";
    ctx.fillRect(this.centerX - gaugeWidth * 0.5, trackY + 21, gaugeWidth, 4);
    ctx.fillStyle = this.lastBeatWasAccent ? "#ffdfa8" : "#d98d3b";
    ctx.fillRect(
      this.centerX - gaugeWidth * 0.5,
      trackY + 21,
      gaugeWidth * this.beatProgress,
      4
    );

    // Outer end-stops with collision limit flash feedback
    const leftNode = this.nodes[0];
    const rightNode = this.nodes[1];
    const stopFlashes = [
      { x: railLeft - 8, flash: leftNode?.hitMinFlash ?? 0 },
      { x: railRight - 8, flash: rightNode?.hitMaxFlash ?? 0 },
    ];
    for (const stop of stopFlashes) {
      ctx.fillStyle = stop.flash > 0.05
        ? `rgba(186, 82, 48, ${0.45 + stop.flash * 0.45})`
        : "#322318";
      ctx.strokeStyle = stop.flash > 0.05
        ? `rgba(255, 198, 128, ${0.7 + stop.flash * 0.3})`
        : "rgba(201, 157, 102, 0.62)";
      ctx.lineWidth = stop.flash > 0.05 ? 2.2 : 1.5;
      ctx.fillRect(stop.x, trackY - 18, 16, 36);
      ctx.strokeRect(stop.x, trackY - 18, 16, 36);
    }

    // Inner central divider wall contact flash bars
    if ((leftNode?.hitMaxFlash ?? 0) > 0.04) {
      ctx.fillStyle = `rgba(232, 118, 64, ${leftNode.hitMaxFlash * 0.85})`;
      ctx.fillRect(this.centerX - this.centerGap - 4, trackY - 17, 6, 34);
    }
    if ((rightNode?.hitMinFlash ?? 0) > 0.04) {
      ctx.fillStyle = `rgba(232, 118, 64, ${rightNode.hitMinFlash * 0.85})`;
      ctx.fillRect(this.centerX + this.centerGap - 2, trackY - 17, 6, 34);
    }

    // Center glyph diamond synchronized with beat pulse
    const glyphSize = 8 + beatGlow * (this.lastBeatWasAccent ? 6 : 3.5);
    ctx.fillStyle = beatGlow > 0.2 ? "#ffdfa8" : "rgba(217, 141, 59, 0.85)";
    ctx.beginPath();
    ctx.moveTo(this.centerX, trackY - glyphSize);
    ctx.lineTo(this.centerX + glyphSize, trackY);
    ctx.lineTo(this.centerX, trackY + glyphSize);
    ctx.lineTo(this.centerX - glyphSize, trackY);
    ctx.closePath();
    ctx.fill();

    // Render each track segment and pendulum node
    for (const node of this.nodes) {
      const isSelected = this.selectedNodeId === node.id;
      const isHovered = this.hoveredNodeId === node.id;
      const isDragged = this.draggedNodeId === node.id;
      const span = node.maxX - node.minX;
      const norm = clamp((node.x - node.minX) / span, 0, 1);

      // Etched graduation ticks along the permitted track bounds
      const tickCount = 6;
      for (let i = 0; i <= tickCount; i += 1) {
        const tx = node.minX + (span * i) / tickCount;
        const isMajor = i === 0 || i === tickCount || i === 3;
        ctx.strokeStyle = isSelected
          ? `rgba(240, 177, 99, ${0.68 + beatGlow * 0.24})`
          : "rgba(201, 157, 102, 0.34)";
        ctx.lineWidth = isMajor ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(tx, trackY - (isMajor ? 14 : 7));
        ctx.lineTo(tx, trackY + (isMajor ? 14 : 7));
        ctx.stroke();
      }

      // Highlighted active groove inside permitted bounds
      ctx.strokeStyle = isDragged
        ? "#f4bd72"
        : isSelected || isHovered
          ? `rgba(217, 141, 59, ${0.72 + beatGlow * 0.24})`
          : "rgba(201, 157, 102, 0.32)";
      ctx.lineWidth = isDragged ? 4 : isSelected ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(node.minX, trackY);
      ctx.lineTo(node.maxX, trackY);
      ctx.stroke();

      // Subtle cadence target zone bracket along the rail (if defined by level platforms)
      const zone = this.targetZones.find((z) => z.nodeId === node.id);
      if (zone) {
        const zoneCenterX = node.minX + span * zone.targetRatio;
        const zoneHalfW = span * zone.tolerance;
        const zLeft = clamp(zoneCenterX - zoneHalfW, node.minX, node.maxX);
        const zRight = clamp(zoneCenterX + zoneHalfW, node.minX, node.maxX);
        const zoneActive = zone.state === "active";
        const zoneMatched = (zone.matchFlash ?? 0) > 0.2;

        ctx.fillStyle = zoneMatched
          ? `rgba(126, 214, 198, ${0.26 + zone.matchFlash * 0.25})`
          : zoneActive
            ? "rgba(240, 177, 99, 0.22)"
            : "rgba(201, 157, 102, 0.1)";
        ctx.fillRect(zLeft, trackY - 12, zRight - zLeft, 24);

        ctx.strokeStyle = zoneMatched
          ? "rgba(154, 240, 224, 0.85)"
          : zoneActive
            ? "rgba(240, 177, 99, 0.72)"
            : "rgba(201, 157, 102, 0.36)";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(zLeft, trackY - 12, zRight - zLeft, 24);
      }

      // Pendulum arm strictly synchronized to beatProgress + beatCount
      // Weight position modulates sweep amplitude for clear visual coupling
      const swingAmplitude = 0.16 + norm * 0.24;
      const swingDirection = node.id === "left" ? 1 : -1;
      const swingAngle = swingWave * swingAmplitude * swingDirection;
      const tipX = node.x + Math.sin(swingAngle) * node.armLength;
      const tipY = trackY - Math.cos(swingAngle) * node.armLength;

      // Subtle motion sweep arc showing this arm's current range
      ctx.strokeStyle = `rgba(201, 157, 102, ${0.12 + beatGlow * 0.12})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(
        node.x,
        trackY,
        node.armLength,
        -Math.PI * 0.5 - swingAmplitude,
        -Math.PI * 0.5 + swingAmplitude
      );
      ctx.stroke();

      // Pendulum arm
      ctx.strokeStyle = isDragged || isSelected
        ? `rgba(234, 194, 134, ${0.86 + beatGlow * 0.14})`
        : "rgba(201, 157, 102, 0.62)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(node.x, trackY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Arm tip node glows brightly on beat strike
      const tipRadius = 5 + beatGlow * (this.lastBeatWasAccent ? 3.5 : 2.2);
      if (beatGlow > 0.05) {
        const tipGlow = ctx.createRadialGradient(tipX, tipY, 2, tipX, tipY, tipRadius * 3.2);
        tipGlow.addColorStop(0, `rgba(244, 189, 114, ${0.65 * beatGlow})`);
        tipGlow.addColorStop(1, "rgba(244, 189, 114, 0)");
        ctx.fillStyle = tipGlow;
        ctx.beginPath();
        ctx.arc(tipX, tipY, tipRadius * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = beatGlow > 0.35 ? "#fff6e3" : isSelected ? "#fff1d6" : "#eadbc3";
      ctx.beginPath();
      ctx.arc(tipX, tipY, tipRadius, 0, Math.PI * 2);
      ctx.fill();

      // Selection / drag halo ring around movable weight
      if (isSelected || isHovered || isDragged) {
        const ringPulse = 1 + Math.sin(node.pulse) * 0.06 + beatGlow * 0.08;
        const ringRadius = 26 * node.visualScale * ringPulse;
        const halo = ctx.createRadialGradient(
          node.x,
          trackY,
          8,
          node.x,
          trackY,
          ringRadius + 10
        );
        halo.addColorStop(
          0,
          isDragged
            ? "rgba(244, 189, 114, 0.45)"
            : `rgba(217, 141, 59, ${0.26 + beatGlow * 0.16})`
        );
        halo.addColorStop(1, "rgba(217, 141, 59, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(node.x, trackY, ringRadius + 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isDragged ? "#ffdda2" : "rgba(217, 141, 59, 0.8)";
        ctx.lineWidth = isDragged ? 2 : 1.4;
        ctx.beginPath();
        ctx.arc(node.x, trackY, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Movable diamond pendulum weight
      const r = 18 * node.visualScale * (1 + beatGlow * 0.04);
      ctx.fillStyle = isDragged ? "#f4bd72" : isHovered ? "#e6a44e" : "#d98d3b";
      ctx.strokeStyle = isSelected ? "#fff0d1" : "#18100a";
      ctx.lineWidth = isSelected ? 2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(node.x, trackY - r);
      ctx.lineTo(node.x + r, trackY);
      ctx.lineTo(node.x, trackY + r);
      ctx.lineTo(node.x - r, trackY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Boundary contact rim highlight on the facing edge when at a track limit
      if (node.hitMinFlash > 0.05) {
        ctx.strokeStyle = `rgba(255, 168, 102, ${node.hitMinFlash})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(node.x, trackY - r);
        ctx.lineTo(node.x - r, trackY);
        ctx.lineTo(node.x, trackY + r);
        ctx.stroke();
      }
      if (node.hitMaxFlash > 0.05) {
        ctx.strokeStyle = `rgba(255, 168, 102, ${node.hitMaxFlash})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(node.x, trackY - r);
        ctx.lineTo(node.x + r, trackY);
        ctx.lineTo(node.x, trackY + r);
        ctx.stroke();
      }

      // Inner carved node label (L / R)
      ctx.fillStyle = "#160f09";
      ctx.font = 'bold 12px "Courier New", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.label, node.x, trackY + 0.5);

      // Subtle track indicator underneath selected node
      if (isSelected) {
        ctx.fillStyle = "#f0b163";
        ctx.beginPath();
        ctx.moveTo(node.x, trackY + r + 8);
        ctx.lineTo(node.x + 6, trackY + r + 16);
        ctx.lineTo(node.x - 6, trackY + r + 16);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
