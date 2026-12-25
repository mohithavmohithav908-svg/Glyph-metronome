/**
 * Two-node ancient metronome entity foundation.
 * Interactive weight sliding and cadence matching will be added in later milestones.
 */
export class Metronome {
  constructor({ centerX = 640, pivotY = 582, bpm = 72 } = {}) {
    this.centerX = centerX;
    this.pivotY = pivotY;
    this.bpm = bpm;
    this.nodes = [
      { id: "left", offsetX: -210, weight: 0.5 },
      { id: "right", offsetX: 210, weight: 0.5 },
    ];
    this.phase = 0;
  }

  configure(config = {}) {
    this.centerX = config.centerX ?? this.centerX;
    this.pivotY = config.pivotY ?? this.pivotY;
    this.bpm = config.bpm ?? this.bpm;
  }

  update(dt) {
    const beatsPerSecond = this.bpm / 60;
    this.phase += dt * beatsPerSecond * Math.PI;
  }

  render(ctx) {
    const swingAngle = Math.sin(this.phase) * 0.24;

    ctx.save();

    // Connecting glyph rail between both metronome nodes
    ctx.strokeStyle = "rgba(201, 157, 102, 0.32)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.centerX - 240, this.pivotY - 12);
    ctx.lineTo(this.centerX + 240, this.pivotY - 12);
    ctx.stroke();

    for (const node of this.nodes) {
      const nodeX = this.centerX + node.offsetX;
      const baseY = this.pivotY - 12;
      const armLength = 148;
      const tipX = nodeX + Math.sin(swingAngle) * armLength;
      const tipY = baseY - Math.cos(swingAngle) * armLength;

      // Pedestal
      ctx.fillStyle = "#2b1e14";
      ctx.strokeStyle = "rgba(201, 157, 102, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(nodeX - 20, baseY - 6, 40, 18);
      ctx.strokeRect(nodeX - 20, baseY - 6, 40, 18);

      // Pendulum arm
      ctx.strokeStyle = "#c99d66";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(nodeX, baseY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Sliding weight marker (foundation visual)
      const weightX = nodeX + (tipX - nodeX) * node.weight;
      const weightY = baseY + (tipY - baseY) * node.weight;
      ctx.fillStyle = "#d98d3b";
      ctx.strokeStyle = "#18100a";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(weightX, weightY - 10);
      ctx.lineTo(weightX + 10, weightY);
      ctx.lineTo(weightX, weightY + 10);
      ctx.lineTo(weightX - 10, weightY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Arm tip node
      ctx.fillStyle = "#eadbc3";
      ctx.beginPath();
      ctx.arc(tipX, tipY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
