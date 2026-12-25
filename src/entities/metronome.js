function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Two-node ancient metronome mechanism with movable pendulum weights
 * sliding along a bounded horizontal glyph track.
 */
export class Metronome {
  constructor({ centerX = 640, pivotY = 582, bpm = 72 } = {}) {
    this.centerX = centerX;
    this.pivotY = pivotY;
    this.trackY = pivotY - 22;
    this.bpm = bpm;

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
    this.phase = 0;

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
      },
    ];
  }

  configure(config = {}) {
    this.centerX = config.centerX ?? this.centerX;
    this.pivotY = config.pivotY ?? this.pivotY;
    this.trackY = this.pivotY - 22;
    this.bpm = config.bpm ?? this.bpm;
    this.selectedNodeId = "left";
    this.hoveredNodeId = null;
    this.draggedNodeId = null;
    this.dragOffsetX = 0;
    this.phase = 0;
    this._buildNodes();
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
      activeNode.targetX = clamp(
        activeNode.targetX + direction * this.keyboardSpeed * dt,
        activeNode.minX,
        activeNode.maxX
      );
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
          // Clicking directly on a track segment jumps target smoothly to cursor
          this.dragOffsetX = 0;
          targetNode.targetX = clamp(pointer.x, targetNode.minX, targetNode.maxX);
        }
      }
    }

    if (this.draggedNodeId) {
      const draggedNode = this.getNodeById(this.draggedNodeId);
      if (draggedNode) {
        const nextX = pointer.x + this.dragOffsetX;
        draggedNode.targetX = clamp(nextX, draggedNode.minX, draggedNode.maxX);
      }
    }

    if (pointer.justReleased || !pointer.isDown) {
      this.draggedNodeId = null;
      this.dragOffsetX = 0;
    }
  }

  update(dt, input) {
    if (input) {
      this._handlePointer(input);
      this._handleKeyboard(dt, input);
    }

    const beatsPerSecond = this.bpm / 60;
    this.phase += dt * beatsPerSecond * Math.PI;

    const blend = 1 - Math.exp(-this.smoothingRate * dt);

    for (const node of this.nodes) {
      node.x += (node.targetX - node.x) * blend;
      if (Math.abs(node.targetX - node.x) < 0.05) {
        node.x = node.targetX;
      }

      const isDragged = this.draggedNodeId === node.id;
      const isHovered = this.hoveredNodeId === node.id;
      const isSelected = this.selectedNodeId === node.id;

      const targetScale = isDragged ? 1.18 : isHovered ? 1.1 : isSelected ? 1.05 : 1.0;
      node.visualScale += (targetScale - node.visualScale) * Math.min(1, dt * 14);
      node.pulse = Math.max(0, node.pulse + dt * 4);
    }
  }

  render(ctx) {
    const railLeft = this.centerX - this.trackHalfSpan;
    const railRight = this.centerX + this.trackHalfSpan;
    const trackY = this.trackY;

    ctx.save();

    // Base sandstone rail housing
    ctx.fillStyle = "#1b130d";
    ctx.strokeStyle = "rgba(201, 157, 102, 0.42)";
    ctx.lineWidth = 2;
    ctx.fillRect(railLeft, trackY - 9, railRight - railLeft, 18);
    ctx.strokeRect(railLeft, trackY - 9, railRight - railLeft, 18);

    // Center divider monolith stop between the two tracks
    ctx.fillStyle = "#2f2116";
    ctx.strokeStyle = "rgba(217, 141, 59, 0.65)";
    ctx.lineWidth = 1.6;
    ctx.fillRect(this.centerX - this.centerGap, trackY - 16, this.centerGap * 2, 32);
    ctx.strokeRect(this.centerX - this.centerGap, trackY - 16, this.centerGap * 2, 32);

    // Outer end-stops
    for (const endX of [railLeft - 8, railRight - 8]) {
      ctx.fillStyle = "#322318";
      ctx.strokeStyle = "rgba(201, 157, 102, 0.62)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(endX, trackY - 18, 16, 36);
      ctx.strokeRect(endX, trackY - 18, 16, 36);
    }

    // Center glyph diamond on divider
    ctx.fillStyle = "rgba(217, 141, 59, 0.85)";
    ctx.beginPath();
    ctx.moveTo(this.centerX, trackY - 8);
    ctx.lineTo(this.centerX + 8, trackY);
    ctx.lineTo(this.centerX, trackY + 8);
    ctx.lineTo(this.centerX - 8, trackY);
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
          ? "rgba(240, 177, 99, 0.68)"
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
          ? "rgba(217, 141, 59, 0.78)"
          : "rgba(201, 157, 102, 0.32)";
      ctx.lineWidth = isDragged ? 4 : isSelected ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(node.minX, trackY);
      ctx.lineTo(node.maxX, trackY);
      ctx.stroke();

      // Subtle ambient pendulum arm swaying from the movable weight's pivot X
      const swingAmplitude = 0.14 + norm * 0.18;
      const swingDirection = node.id === "left" ? 1 : -1;
      const swingAngle = Math.sin(this.phase) * swingAmplitude * swingDirection;
      const tipX = node.x + Math.sin(swingAngle) * node.armLength;
      const tipY = trackY - Math.cos(swingAngle) * node.armLength;

      ctx.strokeStyle = isDragged || isSelected
        ? "rgba(234, 194, 134, 0.9)"
        : "rgba(201, 157, 102, 0.62)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(node.x, trackY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Arm tip node
      ctx.fillStyle = isSelected ? "#fff1d6" : "#eadbc3";
      ctx.beginPath();
      ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
      ctx.fill();

      // Selection / drag halo ring around movable weight
      if (isSelected || isHovered || isDragged) {
        const ringPulse = 1 + Math.sin(node.pulse) * 0.08;
        const ringRadius = 26 * node.visualScale * ringPulse;
        const halo = ctx.createRadialGradient(
          node.x,
          trackY,
          8,
          node.x,
          trackY,
          ringRadius + 10
        );
        halo.addColorStop(0, isDragged ? "rgba(244, 189, 114, 0.45)" : "rgba(217, 141, 59, 0.28)");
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
      const r = 18 * node.visualScale;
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
