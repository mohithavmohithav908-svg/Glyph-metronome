/**
 * Basic player entity foundation.
 * Movement and interaction mechanics will be implemented in later milestones.
 */
export class Player {
  constructor({ x = 640, y = 552 } = {}) {
    this.x = x;
    this.y = y;
    this.width = 28;
    this.height = 46;
  }

  reset(position = {}) {
    this.x = position.x ?? 640;
    this.y = position.y ?? 552;
  }

  update(_dt, _input) {
    // Reserved for future milestone controls.
  }

  render(ctx, time) {
    const hover = Math.sin(time * 2.2) * 2;
    const x = this.x;
    const y = this.y + hover;

    ctx.save();

    // Subtle ground contact shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.ellipse(this.x, 582, 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cloaked glyph-keeper silhouette
    ctx.fillStyle = "#19120e";
    ctx.strokeStyle = "rgba(217, 141, 59, 0.5)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y - 34);
    ctx.lineTo(x + 14, y + 26);
    ctx.lineTo(x - 14, y + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hooded mask glyph accent
    ctx.fillStyle = "#eadbc3";
    ctx.beginPath();
    ctx.arc(x, y - 18, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
