import { COURT_BOUNDS } from "./collision.js";

/**
 * Rendering foundation for G0734 – Glyph Metronome.
 * Uses a logical 1280x720 coordinate space scaled responsively to the viewport.
 */
export const VIRTUAL_WIDTH = 1280;
export const VIRTUAL_HEIGHT = 720;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.viewport = {
      width: VIRTUAL_WIDTH,
      height: VIRTUAL_HEIGHT,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    };

    this.dustMotes = Array.from({ length: 44 }, (_, index) => ({
      x: ((index * 173) % VIRTUAL_WIDTH),
      y: ((index * 97) % (VIRTUAL_HEIGHT - 120)),
      radius: 0.9 + (index % 4) * 0.55,
      speedX: 6 + (index % 5) * 2.5,
      speedY: -2 + (index % 3) * 1.6,
      alpha: 0.14 + (index % 5) * 0.06,
    }));

    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;

    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    const scale = Math.min(width / VIRTUAL_WIDTH, height / VIRTUAL_HEIGHT);
    const offsetX = (width - VIRTUAL_WIDTH * scale) * 0.5;
    const offsetY = (height - VIRTUAL_HEIGHT * scale) * 0.5;

    this.viewport = { width, height, scale, offsetX, offsetY, dpr };
  }

  /**
   * Convert browser client coordinates to logical 1280x720 court coordinates.
   */
  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const { scale, offsetX, offsetY } = this.viewport;

    return {
      x: (localX - offsetX) / scale,
      y: (localY - offsetY) / scale,
    };
  }

  setCursor(cursor = "default") {
    if (this.canvas.style.cursor !== cursor) {
      this.canvas.style.cursor = cursor;
    }
  }

  updateAtmosphere(dt, hasWinds = false) {
    const windMultiplier = hasWinds ? 3.2 : 1.0;

    for (const mote of this.dustMotes) {
      mote.x += mote.speedX * windMultiplier * dt;
      mote.y += mote.speedY * dt;

      if (mote.x > VIRTUAL_WIDTH + 12) {
        mote.x = -12;
      }
      if (mote.y < -12) {
        mote.y = VIRTUAL_HEIGHT - 110;
      } else if (mote.y > VIRTUAL_HEIGHT - 100) {
        mote.y = 12;
      }
    }
  }

  renderScene({ time, level, entities, showEntities }) {
    const { ctx } = this;
    const { dpr, width, height, scale, offsetX, offsetY } = this.viewport;
    const beatPulse = showEntities && entities?.metronome ? entities.metronome.beatPulse : 0;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fill outer letterbox with deep void
    ctx.fillStyle = "#080605";
    ctx.fillRect(0, 0, width, height);

    // Transform into logical 1280x720 court space
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    this._drawSkyAndEclipse(ctx, time, level, beatPulse);
    this._drawDistantMesas(ctx);
    this._drawMonolithObelisks(ctx, time, beatPulse);
    this._drawCourtFloor(ctx);
    this._drawCourtBoundaries(ctx, beatPulse);

    if (showEntities && entities) {
      if (entities.player) {
        entities.player.render(ctx, time);
      }
      if (entities.metronome) {
        entities.metronome.render(ctx, time);
      }
      if (entities.crystal) {
        entities.crystal.render(ctx, time);
      }
    }

    this._drawDust(ctx, level?.hasErodingWinds);

    ctx.restore();
  }

  _drawSkyAndEclipse(ctx, time, level, beatPulse = 0) {
    const isWindCourt = Boolean(level?.hasErodingWinds);
    const sky = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
    if (isWindCourt) {
      sky.addColorStop(0, "#120a09");
      sky.addColorStop(0.55, "#2b1712");
      sky.addColorStop(1, "#0d0806");
    } else {
      sky.addColorStop(0, "#0b0908");
      sky.addColorStop(0.55, "#231912");
      sky.addColorStop(1, "#0e0a07");
    }

    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    // Faint eclipsed desert sun behind central obelisk axis
    const cx = VIRTUAL_WIDTH * 0.5;
    const cy = 225;
    const pulse = 1 + Math.sin(time * 0.7) * 0.025 + beatPulse * 0.06;

    const halo = ctx.createRadialGradient(cx, cy, 46, cx, cy, 240 * pulse);
    halo.addColorStop(
      0,
      isWindCourt
        ? `rgba(186, 86, 48, ${0.34 + beatPulse * 0.14})`
        : `rgba(217, 141, 59, ${0.28 + beatPulse * 0.14})`
    );
    halo.addColorStop(0.5, "rgba(120, 74, 38, 0.1)");
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 240 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Dark eclipse disc
    ctx.fillStyle = "#0e0907";
    ctx.strokeStyle = isWindCourt ? "rgba(204, 96, 56, 0.45)" : "rgba(217, 141, 59, 0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle engraved celestial arc
    ctx.strokeStyle = "rgba(201, 157, 102, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 128, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  _drawDistantMesas(ctx) {
    ctx.fillStyle = "#17100c";
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.lineTo(130, 485);
    ctx.lineTo(260, 492);
    ctx.lineTo(350, 540);
    ctx.lineTo(520, 515);
    ctx.lineTo(740, 515);
    ctx.lineTo(930, 542);
    ctx.lineTo(1040, 476);
    ctx.lineTo(1180, 482);
    ctx.lineTo(1280, 545);
    ctx.lineTo(1280, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();
  }

  _drawMonolithObelisks(ctx, time, beatPulse = 0) {
    const glow = Math.min(1, 0.42 + Math.sin(time * 1.4) * 0.12 + beatPulse * 0.48);

    const obelisks = [
      { x: 170, topY: 165, width: 76, height: 425 },
      { x: 1034, topY: 150, width: 82, height: 440 },
      { x: 350, topY: 265, width: 52, height: 325 },
      { x: 878, topY: 265, width: 52, height: 325 },
    ];

    for (const pillar of obelisks) {
      const { x, topY, width, height } = pillar;
      const centerX = x + width * 0.5;
      const baseY = topY + height;

      // Sandstone obelisk body
      const grad = ctx.createLinearGradient(x, topY, x + width, baseY);
      grad.addColorStop(0, "#3b2a1c");
      grad.addColorStop(0.55, "#261a12");
      grad.addColorStop(1, "#140d09");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(centerX, topY - 34);
      ctx.lineTo(x + width * 0.88, topY + 6);
      ctx.lineTo(x + width, baseY);
      ctx.lineTo(x, baseY);
      ctx.lineTo(x + width * 0.12, topY + 6);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(201, 157, 102, 0.24)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Etched vertical glyph channel
      ctx.strokeStyle = `rgba(217, 141, 59, ${glow * 0.55})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(centerX, topY + 26);
      ctx.lineTo(centerX, baseY - 36);
      ctx.stroke();

      // Small glyph diamonds along pillar
      ctx.fillStyle = `rgba(217, 141, 59, ${glow * 0.7})`;
      for (let i = 0; i < 3; i += 1) {
        const gy = topY + 75 + i * 74;
        ctx.beginPath();
        ctx.moveTo(centerX, gy - 7);
        ctx.lineTo(centerX + 5, gy);
        ctx.lineTo(centerX, gy + 7);
        ctx.lineTo(centerX - 5, gy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  _drawCourtFloor(ctx) {
    const floorY = 582;

    const floorGrad = ctx.createLinearGradient(0, floorY, 0, VIRTUAL_HEIGHT);
    floorGrad.addColorStop(0, "#3a291b");
    floorGrad.addColorStop(0.24, "#241810");
    floorGrad.addColorStop(1, "#0b0806");

    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, VIRTUAL_WIDTH, VIRTUAL_HEIGHT - floorY);

    // Carved stone edge line
    ctx.strokeStyle = "rgba(201, 157, 102, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(VIRTUAL_WIDTH, floorY);
    ctx.stroke();

    // Subtle monolith court slab seams
    ctx.strokeStyle = "rgba(12, 8, 5, 0.55)";
    ctx.lineWidth = 1.5;
    for (let x = 160; x < VIRTUAL_WIDTH; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, floorY);
      ctx.lineTo(x + (x - VIRTUAL_WIDTH * 0.5) * 0.14, VIRTUAL_HEIGHT);
      ctx.stroke();
    }
  }

  _drawCourtBoundaries(ctx, beatPulse = 0) {
    const { left, right, top, bottom } = COURT_BOUNDS;
    const edgeAlpha = 0.22 + beatPulse * 0.1;

    ctx.save();
    ctx.strokeStyle = `rgba(201, 157, 102, ${edgeAlpha})`;
    ctx.lineWidth = 1.5;

    // Subtle left and right monolith boundary lines framing the playable court
    ctx.beginPath();
    ctx.moveTo(left, top + 60);
    ctx.lineTo(left, bottom);
    ctx.moveTo(right, top + 60);
    ctx.lineTo(right, bottom);
    ctx.stroke();

    // Small carved boundary corner brackets at the court floor
    ctx.strokeStyle = "rgba(217, 141, 59, 0.38)";
    ctx.lineWidth = 2;
    const bracket = 18;
    ctx.beginPath();
    ctx.moveTo(left, bottom - bracket);
    ctx.lineTo(left, bottom);
    ctx.lineTo(left + bracket, bottom);
    ctx.moveTo(right, bottom - bracket);
    ctx.lineTo(right, bottom);
    ctx.lineTo(right - bracket, bottom);
    ctx.stroke();

    ctx.restore();
  }

  _drawDust(ctx, hasWinds) {
    ctx.save();
    for (const mote of this.dustMotes) {
      ctx.fillStyle = hasWinds
        ? `rgba(204, 134, 84, ${Math.min(0.55, mote.alpha * 1.4)})`
        : `rgba(222, 188, 138, ${mote.alpha})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
