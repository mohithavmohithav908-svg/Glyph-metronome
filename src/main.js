import { Game } from "./game.js";

function bootstrap() {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    console.error("G0734 – Glyph Metronome: #game-canvas element not found.");
    return;
  }

  const game = new Game(canvas);
  game.start();

  // Expose reference strictly for lightweight inspection during milestone checks.
  window.__glyphMetronome = game;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap);
} else {
  bootstrap();
}
