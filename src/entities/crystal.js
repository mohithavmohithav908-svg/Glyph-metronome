function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

const FIXED_DT = 1 / 120;
const MAX_ACCUMULATOR = 0.1;

/**
 * Fragile crystal payload balanced on a tilting sandstone beam.
 * Uses a fixed-timestep accumulator so gravity, torque, friction, and damping
 * behave consistently across different display frame rates.
 */
export class Crystal {
  constructor({ x = 640, y = 398, beamWidth = 220 } = {}) {
    this.x = x;
    this.y = y;
    this.beamWidth = beamWidth;
    this.beamHeight = 14;
    this.crystalRadius = 16;
    this.edgeLimit = this.beamWidth * 0.5 - this.crystalRadius - 6;

    // Physics tuning (beginner-friendly & predictable)
    this.gravity = 380; // px/s^2 projected via sin(tilt)
    this.linearDamping = 2.1; // sliding friction / air drag
    this.weightTorque = 0.0115; // beam torque per px of crystal offset
    this.restoringSpring = 7.2; // gentle self-leveling torque
    this.angularDamping = 5.6; // prevents unrealistic oscillation or jitter
    this.playerTiltTorque = 2.35; // rad/s^2 when player tilts beam with Q/E or J/L
    this.maxTilt = 0.34; // ~19.5 degrees safe mechanical limit
    this.windSensitivity = 1.0; // multiplier for lateral wind force on crystal
    this.beamWindTorque = 0.004; // rotational beam torque per unit wind force

    this.offset = 0; // position along beam relative to center pivot (px)
    this.velocity = 0; // velocity along beam (px/s)
    this.tilt = 0; // beam rotation angle (radians)
    this.tiltVelocity = 0; // angular velocity (rad/s)
    this.externalForce = 0; // raw per-frame wind/external force input
    this.smoothedWindForce = 0; // smoothed force for jitter-free response
    this.playerTiltInput = 0;

    this.stability = 1; // 1 = centered & calm, 0 = at edge / critical
    this.balanceState = "STABLE"; // "STABLE" | "TIPPING" | "CRITICAL" | "EDGE"
    this.edgeHit = null; // "left" | "right" | null
    this.edgeFlash = 0;
    this.accumulator = 0;
  }

  reset(position = {}, config = null) {
    this.x = position.x ?? 640;
    this.y = position.y ?? 398;
    if (config) {
      this.linearDamping = config.linearDamping ?? this.linearDamping;
      this.playerTiltTorque = config.playerTiltTorque ?? this.playerTiltTorque;
      this.windSensitivity = config.windSensitivity ?? this.windSensitivity;
      this.beamWindTorque = config.beamWindTorque ?? this.beamWindTorque;
    }
    this.offset = 0;
    this.velocity = 0;
    this.tilt = 0;
    this.tiltVelocity = 0;
    this.externalForce = 0;
    this.smoothedWindForce = 0;
    this.playerTiltInput = 0;
    this.stability = 1;
    this.balanceState = "STABLE";
    this.edgeHit = null;
    this.edgeFlash = 0;
    this.accumulator = 0;
  }

  /**
   * Reserved extension hook for future milestone forces (not active by default).
   */
  applyExternalForce(force = 0) {
    this.externalForce = force;
  }

  getBalanceState() {
    return {
      offset: this.offset,
      velocity: this.velocity,
      tilt: this.tilt,
      tiltVelocity: this.tiltVelocity,
      stability: this.stability,
      balanceState: this.balanceState,
      edgeHit: this.edgeHit,
      atEdge: this.edgeHit !== null,
      windForce: this.smoothedWindForce,
    };
  }

  _readPlayerTiltInput(input) {
    if (!input) return 0;

    let tiltDir = 0;
    if (input.isKeyDown("KeyQ") || input.isKeyDown("KeyJ")) {
      tiltDir -= 1;
    }
    if (input.isKeyDown("KeyE") || input.isKeyDown("KeyL")) {
      tiltDir += 1;
    }
    return tiltDir;
  }

  _stepPhysics(dt, playerTiltDir) {
    // Smooth external wind force so gusts ramp organically without sudden jumps
    const targetWind = this.externalForce;
    const windBlend = 1 - Math.exp(-9 * dt);
    this.smoothedWindForce += (targetWind - this.smoothedWindForce) * windBlend;
    if (Math.abs(this.smoothedWindForce) < 0.05 && targetWind === 0) {
      this.smoothedWindForce = 0;
    }

    // 1. Beam angular dynamics: crystal weight torque + wind torque + restoring spring + player control
    const crystalTorque = this.offset * this.weightTorque;
    const windTorque = this.smoothedWindForce * this.beamWindTorque;
    const springTorque = -this.tilt * this.restoringSpring;
    const dampingTorque = -this.tiltVelocity * this.angularDamping;
    const controlTorque = playerTiltDir * this.playerTiltTorque;

    const angularAccel = crystalTorque + windTorque + springTorque + dampingTorque + controlTorque;
    this.tiltVelocity += angularAccel * dt;
    this.tilt += this.tiltVelocity * dt;

    if (this.tilt > this.maxTilt) {
      this.tilt = this.maxTilt;
      if (this.tiltVelocity > 0) this.tiltVelocity = 0;
    } else if (this.tilt < -this.maxTilt) {
      this.tilt = -this.maxTilt;
      if (this.tiltVelocity < 0) this.tiltVelocity = 0;
    }

    // 2. Crystal linear dynamics along the tilted beam surface
    const slopeAccel = this.gravity * Math.sin(this.tilt);
    const windAccel = this.smoothedWindForce * this.windSensitivity;
    const dragAccel = -this.velocity * this.linearDamping;
    const linearAccel = slopeAccel + windAccel + dragAccel;

    this.velocity += linearAccel * dt;
    this.offset += this.velocity * dt;

    // 3. Edge collision containment with gentle bounce damping and edge detection
    const epsilon = 0.05;
    if (this.offset <= -this.edgeLimit + epsilon) {
      this.offset = -this.edgeLimit;
      if (this.velocity < 0) this.velocity *= -0.18;
      this.edgeHit = "left";
      this.edgeFlash = 1;
    } else if (this.offset >= this.edgeLimit - epsilon) {
      this.offset = this.edgeLimit;
      if (this.velocity > 0) this.velocity *= -0.18;
      this.edgeHit = "right";
      this.edgeFlash = 1;
    } else {
      this.edgeHit = null;
    }

    // Decay edge flash
    this.edgeFlash = Math.max(0, this.edgeFlash - dt * 2.4);

    // 4. Compute normalized stability and state label (including wind strain)
    const offsetRatio = clamp(Math.abs(this.offset) / this.edgeLimit, 0, 1);
    const tiltRatio = clamp(Math.abs(this.tilt) / this.maxTilt, 0, 1);
    const windStrain = clamp((Math.abs(this.smoothedWindForce) * this.windSensitivity) / 220, 0, 0.35);
    this.stability = clamp(1 - Math.max(offsetRatio, tiltRatio * 0.65) - windStrain * 0.35, 0, 1);

    if (this.edgeHit !== null) {
      this.balanceState = "EDGE";
    } else if (offsetRatio >= 0.72 || tiltRatio >= 0.85) {
      this.balanceState = "CRITICAL";
    } else if (offsetRatio >= 0.34 || tiltRatio >= 0.45 || windStrain >= 0.18) {
      this.balanceState = "TIPPING";
    } else {
      this.balanceState = "STABLE";
    }
  }

  update(dt, _time, input = null) {
    this.playerTiltInput = this._readPlayerTiltInput(input);

    if (input?.wasKeyPressed?.("KeyR")) {
      this.reset({ x: this.x, y: this.y });
      return;
    }

    const safeDt = Math.max(0, Math.min(dt, 0.05));
    this.accumulator = Math.min(this.accumulator + safeDt, MAX_ACCUMULATOR);

    while (this.accumulator >= FIXED_DT) {
      this._stepPhysics(FIXED_DT, this.playerTiltInput);
      this.accumulator -= FIXED_DT;
    }

    // Clear per-frame external force after physics steps consume it
    this.externalForce = 0;
  }

  render(ctx, time) {
    const pulse = 0.82 + Math.sin(time * 2.8) * 0.14;
    const halfW = this.beamWidth * 0.5;
    const beamTopY = 18;
    const beamPivotY = beamTopY + this.beamHeight * 0.5;

    // Choose crystal accent hue from balance state
    const isEdge = this.balanceState === "EDGE";
    const isCritical = this.balanceState === "CRITICAL";
    const isTipping = this.balanceState === "TIPPING";

    const glowRGB = isEdge || isCritical
      ? "224, 96, 62"
      : isTipping
        ? "236, 168, 76"
        : "126, 196, 207";
    const strokeHex = isEdge || isCritical
      ? "#ffd0c2"
      : isTipping
        ? "#ffebc4"
        : "#d7f4f8";

    ctx.save();
    ctx.translate(this.x, this.y);

    // Subtle angular tilt arc beneath fulcrum showing safe angular limits
    ctx.strokeStyle = "rgba(201, 157, 102, 0.18)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, beamPivotY, 44, Math.PI * 0.5 - this.maxTilt, Math.PI * 0.5 + this.maxTilt);
    ctx.stroke();

    // Level reference tick at bottom center of arc
    ctx.strokeStyle = "rgba(217, 141, 59, 0.5)";
    ctx.beginPath();
    ctx.moveTo(0, beamPivotY + 38);
    ctx.lineTo(0, beamPivotY + 49);
    ctx.stroke();

    // Fixed sandstone fulcrum pedestal anchored beneath beam pivot
    ctx.fillStyle = "#2f2116";
    ctx.strokeStyle = "rgba(201, 157, 102, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, beamPivotY + 2);
    ctx.lineTo(15, beamPivotY + 28);
    ctx.lineTo(-15, beamPivotY + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rotate beam and crystal together around the pivot point
    ctx.translate(0, beamPivotY);
    ctx.rotate(this.tilt);
    ctx.translate(0, -beamPivotY);

    // Tilting beam body
    const beamGrad = ctx.createLinearGradient(0, beamTopY, 0, beamTopY + this.beamHeight);
    beamGrad.addColorStop(0, "#503926");
    beamGrad.addColorStop(1, "#261a11");
    ctx.fillStyle = beamGrad;
    ctx.strokeStyle = isEdge
      ? `rgba(232, 110, 74, ${0.65 + this.edgeFlash * 0.35})`
      : isCritical
        ? "rgba(232, 128, 72, 0.78)"
        : "rgba(201, 157, 102, 0.58)";
    ctx.lineWidth = isEdge || isCritical ? 2.1 : 1.6;
    ctx.fillRect(-halfW, beamTopY, this.beamWidth, this.beamHeight);
    ctx.strokeRect(-halfW, beamTopY, this.beamWidth, this.beamHeight);

    // Raised beam end-stops matching crystal edgeLimit
    for (const dir of [-1, 1]) {
      const stopX = dir * (halfW - 4);
      const hitThisSide =
        (dir === -1 && this.edgeHit === "left") ||
        (dir === 1 && this.edgeHit === "right");
      ctx.fillStyle = hitThisSide ? "#d85c3a" : "#3c2a1c";
      ctx.strokeStyle = hitThisSide ? "#ffd4c2" : "rgba(217, 141, 59, 0.65)";
      ctx.lineWidth = 1.4;
      ctx.fillRect(stopX - 4, beamTopY - 6, 8, this.beamHeight + 8);
      ctx.strokeRect(stopX - 4, beamTopY - 6, 8, this.beamHeight + 8);
    }

    // Center sweet-spot notch etched on top of beam
    ctx.fillStyle = "rgba(217, 141, 59, 0.75)";
    ctx.fillRect(-14, beamTopY + 1, 28, 3);

    // Live tilt indicator needle pointing down into the arc
    ctx.strokeStyle =
      this.playerTiltInput !== 0
        ? "#ffdfa8"
        : "rgba(217, 141, 59, 0.62)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, beamTopY + this.beamHeight);
    ctx.lineTo(0, beamPivotY + 38);
    ctx.stroke();

    // Subtle pivot pin glyph
    ctx.fillStyle = "#d98d3b";
    ctx.strokeStyle = "#160f0a";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, beamPivotY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Move to crystal's sliding offset along the beam (+ subtle tremor when CRITICAL/EDGE)
    const tremor =
      isEdge || isCritical ? Math.sin(time * 42) * (isEdge ? 2.4 : 1.3) : 0;
    ctx.translate(this.offset + tremor, 0);

    // Subtle lateral wind-push chevron when active desert wind pushes the crystal
    const effectiveWind = this.smoothedWindForce * this.windSensitivity;
    if (Math.abs(effectiveWind) > 12) {
      const dir = Math.sign(effectiveWind);
      ctx.strokeStyle = "rgba(244, 178, 108, 0.72)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dir * 22, -10 - 6);
      ctx.lineTo(dir * 30, -10);
      ctx.lineTo(dir * 22, -10 + 6);
      ctx.stroke();
    }

    // Contact shadow resting on the beam surface
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, beamTopY, 15, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Magical crystal halo glow
    const glowRadius = isEdge || isCritical ? 54 : 46;
    const glow = ctx.createRadialGradient(0, -10, 4, 0, -10, glowRadius);
    glow.addColorStop(0, `rgba(${glowRGB}, ${0.46 * pulse})`);
    glow.addColorStop(1, `rgba(${glowRGB}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -10, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle pulsing stability ring communicating calm / tipping / critical states
    const ringAlpha = isEdge || isCritical
      ? 0.42 + Math.sin(time * 12) * 0.22
      : isTipping
        ? 0.28 + Math.sin(time * 5) * 0.1
        : 0.16;
    ctx.strokeStyle = `rgba(${glowRGB}, ${ringAlpha})`;
    ctx.lineWidth = isEdge || isCritical ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.arc(0, -10, isEdge || isCritical ? 30 + Math.sin(time * 10) * 3 : 26, 0, Math.PI * 2);
    ctx.stroke();

    // Crystal polygon
    ctx.fillStyle = `rgba(${glowRGB}, ${pulse})`;
    ctx.strokeStyle = strokeHex;
    ctx.lineWidth = isEdge || isCritical ? 2.1 : 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.lineTo(16, -8);
    ctx.lineTo(0, 18);
    ctx.lineTo(-16, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner facet highlight + soft sweeping glint
    const glint = 0.38 + Math.sin(time * 3.1) * 0.22;
    ctx.strokeStyle = `rgba(255, 255, 255, ${glint})`;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(5, -8);
    ctx.lineTo(0, 12);
    ctx.stroke();

    ctx.restore();
  }
}
