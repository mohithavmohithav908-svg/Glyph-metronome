/**
 * Fragile crystal payload entity foundation.
 * Tilting-beam physics and shatter conditions will be implemented in later milestones.
 */
export class Crystal {
  constructor({ x = 640, y = 398 } = {}) {
    this.x = x;
    this.y = y;
    this.beamWidth = 180;
    this.tilt = 0;
    this.stability = 1;
  }

  reset(position = {}) {
    this.x = position.x ?? 640;
    this.y = position.y ?? 398;
    this.tilt = 0;
    this.stability = 1;
  }

  update(dt, time) {
    // Gentle idle harmonic tilt preview only
    this.tilt = Math.sin(time * 0.9) * 0.03;
    this.stability = 1;
    void dt;
  }

  render(ctx, time) {
    const pulse = 0.78 + Math.sin(time * 2.6) * 0.16;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.tilt);

    // Tilting beam foundation
    ctx.fillStyle = "#3a291b";
    ctx.strokeStyle = "rgba(201, 157, 102, 0.52)";
    ctx.lineWidth = 1.6;
    ctx.fillRect(-this.beamWidth * 0.5, 18, this.beamWidth, 12);
    ctx.strokeRect(-this.beamWidth * 0.5, 18, this.beamWidth, 12);

    // Center fulcrum glyph
    ctx.fillStyle = "#d98d3b";
    ctx.beginPath();
    ctx.moveTo(0, 30);
    ctx.lineTo(11, 44);
    ctx.lineTo(-11, 44);
    ctx.closePath();
    ctx.fill();

    // Spectral crystal glow
    const glow = ctx.createRadialGradient(0, -10, 4, 0, -10, 46);
    glow.addColorStop(0, `rgba(126, 196, 207, ${0.42 * pulse})`);
    glow.addColorStop(1, "rgba(126, 196, 207, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -10, 46, 0, Math.PI * 2);
    ctx.fill();

    // Crystal polygon
    ctx.fillStyle = `rgba(126, 196, 207, ${pulse})`;
    ctx.strokeStyle = "#d7f4f8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.lineTo(16, -8);
    ctx.lineTo(0, 18);
    ctx.lineTo(-16, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner facet highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(5, -8);
    ctx.lineTo(0, 12);
    ctx.stroke();

    ctx.restore();
  }
}
