# G0734 – Glyph Metronome

A 2D horror puzzle game set inside ancient sandstone monolith courts. This repository currently implements **Milestone 1: Project Setup and Game Architecture**.

## Technology Stack

- HTML5
- CSS3
- Vanilla JavaScript (ES Modules)
- HTML5 Canvas

No external game engines or frameworks are used.

## Project Structure

```text
Glyph-metronome/
├── index.html
├── README.md
├── styles/
│   └── main.css
├── src/
│   ├── main.js
│   ├── game.js
│   ├── systems/
│   │   ├── input.js
│   │   ├── rendering.js
│   │   └── state.js
│   ├── levels/
│   │   ├── level1.js
│   │   └── level2.js
│   └── entities/
│       ├── player.js
│       ├── metronome.js
│       └── crystal.js
└── assets/
    ├── images/
    └── audio/
```

## Milestone 1 Scope

- Responsive HTML5 Canvas initialization with HiDPI scaling.
- Core game loop (`requestAnimationFrame` with clamped delta time).
- Input manager foundation (keyboard & pointer listeners).
- Finite state manager foundation supporting:
  - `MAIN_MENU`
  - `LEVEL_SELECT`
  - `PLAYING`
  - `PAUSED`
  - `LEVEL_COMPLETE`
  - `GAME_OVER`
  - `CAMPAIGN_COMPLETE`
- Basic entity foundations (`Player`, `Metronome`, `Crystal`).
- Level metadata foundations (`level1.js`, `level2.js`).
- Ancient sandstone obelisk atmosphere, main menu, level select screen, and HUD foundation.

Full puzzle mechanics, eroding desert winds, collision, and audio will be implemented in subsequent milestones.

## Running Locally

Because the project uses ES modules, serve it through a local web server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.
