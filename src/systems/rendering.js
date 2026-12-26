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
    this.visualQuality = "HIGH";

    this.dustMotes = Array.from({ length: 44 }, (_, index) => ({
      x: ((index * 173) % VIRTUAL_WIDTH),
      y: ((index * 97) % (VIRTUAL_HEIGHT - 120)),
      radius: 0.9 + (index % 4) * 0.55,
      speedX: 6 + (index % 5) * 2.5,
      speedY: -2 + (index % 3) * 1.6,
      alpha: 0.14 + (index % 5) * 0.06,
    }));

    // Pre-allocated recycled ember pool rising from both courtyard braziers
    this.embers = Array.from({ length: 24 }, (_, index) => {
      const brazierX = index % 2 === 0 ? 142 : VIRTUAL_WIDTH - 142;
      return {
        originX: brazierX,
        x: brazierX + ((index * 7) % 16) - 8,
        y: COURT_BOUNDS.bottom - 58 - ((index * 13) % 70),
        speedY: 22 + (index % 5) * 8,
        driftPhase: index * 1.3,
        life: (index % 10) / 10,
        radius: 1.2 + (index % 3) * 0.5,
      };
    });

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

  setVisualQuality(quality = "HIGH") {
    this.visualQuality = quality === "LOW" ? "LOW" : "HIGH";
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

    // Recycle brazier embers smoothly with zero allocations
    const windPush = hasWinds ? 36 : 4;
    for (const ember of this.embers) {
      ember.life += dt * 0.42;
      ember.y -= ember.speedY * dt;
      ember.x += (Math.sin(ember.life * 7 + ember.driftPhase) * 14 + windPush) * dt;

      if (ember.life >= 1 || ember.y < COURT_BOUNDS.bottom - 200) {
        ember.life = 0;
        ember.x = ember.originX + (Math.random() * 14 - 7);
        ember.y = COURT_BOUNDS.bottom - 60;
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
    this._drawCourtWalls(ctx);
    this._drawSanctumBackdrop(ctx, time, beatPulse);
    this._drawMonolithObelisks(ctx, time, beatPulse);
    this._drawCourtFloor(ctx);
    this._drawBraziers(ctx, time, beatPulse);
    this._drawCourtBoundaries(ctx, beatPulse);

    if (showEntities && entities) {
      const beatState = entities.metronome ? entities.metronome.getBeatState() : {};
      if (entities.puzzle) {
        entities.puzzle.render(ctx, time);
      }
      if (entities.platforms) {
        entities.platforms.render(ctx, beatState);
      }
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

    this._drawForegroundStones(ctx);
    if (entities?.wind) {
      entities.wind.render(ctx);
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

    // Soft atmospheric shaft descending from the eclipsed sun into the sanctum
    const shaftAlpha = 0.045 + beatPulse * 0.03;
    const shaft = ctx.createLinearGradient(cx, cy + 40, cx, COURT_BOUNDS.bottom);
    shaft.addColorStop(
      0,
      isWindCourt
        ? `rgba(204, 108, 62, ${shaftAlpha * 1.2})`
        : `rgba(217, 156, 82, ${shaftAlpha})`
    );
    shaft.addColorStop(1, "rgba(217, 156, 82, 0)");
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(cx - 72, cy + 44);
    ctx.lineTo(cx + 72, cy + 44);
    ctx.lineTo(cx + 210, COURT_BOUNDS.bottom);
    ctx.lineTo(cx - 210, COURT_BOUNDS.bottom);
    ctx.closePath();
    ctx.fill();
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

  _drawCourtWalls(ctx) {
    const { left, right, bottom } = COURT_BOUNDS;
    const wallTop = 104;

    ctx.save();

    // Outer flanking sandstone temple walls framing the court
    const leftGrad = ctx.createLinearGradient(0, wallTop, left, bottom);
    leftGrad.addColorStop(0, "#1d140e");
    leftGrad.addColorStop(0.65, "#2b1d14");
    leftGrad.addColorStop(1, "#120c08");
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, wallTop, left, bottom - wallTop);

    const rightGrad = ctx.createLinearGradient(right, wallTop, VIRTUAL_WIDTH, bottom);
    rightGrad.addColorStop(0, "#2b1d14");
    rightGrad.addColorStop(0.55, "#1d140e");
    rightGrad.addColorStop(1, "#100a07");
    ctx.fillStyle = rightGrad;
    ctx.fillRect(right, wallTop, VIRTUAL_WIDTH - right, bottom - wallTop);

    // Carved stone course seams
    ctx.strokeStyle = "rgba(8, 5, 3, 0.55)";
    ctx.lineWidth = 1.5;
    for (let y = wallTop + 56; y < bottom; y += 56) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(left, y);
      ctx.moveTo(right, y);
      ctx.lineTo(VIRTUAL_WIDTH, y);
      ctx.stroke();
    }

    // Stepped sandstone capstones on both inner wall edges
    ctx.fillStyle = "#3a281b";
    ctx.strokeStyle = "rgba(201, 157, 102, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(0, wallTop - 14, left + 10, 16);
    ctx.strokeRect(0, wallTop - 14, left + 10, 16);
    ctx.fillRect(right - 10, wallTop - 14, VIRTUAL_WIDTH - right + 10, 16);
    ctx.strokeRect(right - 10, wallTop - 14, VIRTUAL_WIDTH - right + 10, 16);

    ctx.restore();
  }

  _drawSanctumBackdrop(ctx, time, beatPulse = 0) {
    const cx = VIRTUAL_WIDTH * 0.5;
    const cy = 398;
    const glyphAlpha = 0.08 + Math.sin(time * 0.9) * 0.025 + beatPulse * 0.07;

    ctx.save();

    // Subtle concentric carved ritual rings behind crystal & metronome
    ctx.strokeStyle = `rgba(201, 157, 102, ${glyphAlpha})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, 178, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(217, 141, 59, ${glyphAlpha * 0.85})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 146, 0, Math.PI * 2);
    ctx.stroke();

    // Cardinal glyph ticks etched around outer sanctum circle
    ctx.strokeStyle = `rgba(217, 141, 59, ${glyphAlpha * 1.15})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      const r1 = 166;
      const r2 = i % 2 === 0 ? 192 : 184;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
      ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawBraziers(ctx, time, beatPulse = 0) {
    const floorY = COURT_BOUNDS.bottom;
    const positions = [142, VIRTUAL_WIDTH - 142];

    ctx.save();
    for (let i = 0; i < positions.length; i += 1) {
      const bx = positions[i];
      const flicker =
        0.85 + Math.sin(time * 5.2 + i * 2.1) * 0.1 + Math.sin(time * 9.7 + i) * 0.05;
      const glowRadius = (92 + beatPulse * 14) * flicker;

      // Soft ambient firelight cast onto the surrounding sandstone
      const glow = ctx.createRadialGradient(bx, floorY - 58, 6, bx, floorY - 58, glowRadius);
      glow.addColorStop(0, "rgba(244, 162, 68, 0.34)");
      glow.addColorStop(0.45, "rgba(186, 86, 36, 0.12)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(bx, floorY - 58, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Sandstone pedestal
      ctx.fillStyle = "#2b1d14";
      ctx.strokeStyle = "rgba(201, 157, 102, 0.35)";
      ctx.lineWidth = 1.4;
      ctx.fillRect(bx - 12, floorY - 46, 24, 46);
      ctx.strokeRect(bx - 12, floorY - 46, 24, 46);

      // Brazier bowl
      ctx.fillStyle = "#1c130d";
      ctx.beginPath();
      ctx.moveTo(bx - 20, floorY - 54);
      ctx.lineTo(bx + 20, floorY - 54);
      ctx.lineTo(bx + 14, floorY - 44);
      ctx.lineTo(bx - 14, floorY - 44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle flickering flame silhouette
      const flameH = 18 * flicker;
      ctx.fillStyle = "rgba(232, 134, 48, 0.9)";
      ctx.beginPath();
      ctx.moveTo(bx - 8, floorY - 54);
      ctx.quadraticCurveTo(bx - 2, floorY - 54 - flameH, bx, floorY - 54 - flameH - 6);
      ctx.quadraticCurveTo(bx + 3, floorY - 54 - flameH, bx + 8, floorY - 54);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(255, 224, 152, 0.85)";
      ctx.beginPath();
      ctx.arc(bx, floorY - 58, 4.5 * flicker, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm bounce pool along the sandstone floor beneath each brazier
      const floorPool = ctx.createRadialGradient(bx, floorY + 2, 4, bx, floorY + 2, 68 * flicker);
      floorPool.addColorStop(0, "rgba(232, 134, 48, 0.16)");
      floorPool.addColorStop(1, "rgba(232, 134, 48, 0)");
      ctx.fillStyle = floorPool;
      ctx.beginPath();
      ctx.ellipse(bx, floorY + 2, 68 * flicker, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw recycled rising embers (reduced density on LOW quality)
    const emberStep = this.visualQuality === "LOW" ? 2 : 1;
    for (let i = 0; i < this.embers.length; i += emberStep) {
      const ember = this.embers[i];
      const alpha = Math.max(0, (1 - ember.life) * 0.72);
      ctx.fillStyle = `rgba(255, 198, 108, ${alpha})`;
      ctx.beginPath();
      ctx.arc(ember.x, ember.y, ember.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawForegroundStones(ctx) {
    ctx.save();
    ctx.fillStyle = "#0a0705";

    // Subtle dark low silhouettes at far outer bottom corners for depth
    ctx.beginPath();
    ctx.moveTo(0, 622);
    ctx.lineTo(66, 636);
    ctx.lineTo(106, VIRTUAL_HEIGHT);
    ctx.lineTo(0, VIRTUAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(VIRTUAL_WIDTH, 616);
    ctx.lineTo(VIRTUAL_WIDTH - 72, 638);
    ctx.lineTo(VIRTUAL_WIDTH - 110, VIRTUAL_HEIGHT);
    ctx.lineTo(VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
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

    // Raised stepped sandstone plinth beneath the two-node metronome rail
    ctx.fillStyle = "#2b1d14";
    ctx.strokeStyle = "rgba(201, 157, 102, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(256, floorY - 6, 768, 22);
    ctx.strokeRect(256, floorY - 6, 768, 22);

    ctx.fillStyle = "#20150e";
    ctx.fillRect(220, floorY + 16, 840, 16);
    ctx.strokeRect(220, floorY + 16, 840, 16);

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
