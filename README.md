# G0734 – Glyph Metronome

A 2D horror-themed rhythm puzzle game set inside ancient sandstone monolith courts. Built entirely with vanilla **HTML5**, **CSS3**, **JavaScript (ES Modules)**, **HTML5 Canvas**, and the **Web Audio API** — zero external game engines, frameworks, or audio libraries.

---

## Game Overview & Objectives

Inside silent, eclipsed sandstone courts, you operate an ancient two-node metronome mechanism while keeping a fragile crystal payload balanced atop a tilting beam:

- **Slide pendulum weights** (`L` and `R`) along bounded glyph rails to align with rhythm-responsive stone platforms.
- **Stay synchronized** with shifting metronome tempos (`40–160 BPM`).
- **Balance the crystal** on the tilting beam as gravity, torque, and (in Court II) eroding desert winds push it toward the beam's edges.
- **Complete each court's objectives** to unlock and seal the campaign.

---

## Levels

### Court I — Monolith Court (Introductory)
- **Tempo:** Constant `72 BPM` (player-adjustable).
- **Rhythm Pattern:** `alternating_basic` (`L: [1, 3]`, `R: [2, 4]`, tolerance `±0.24`).
- **Desert Winds:** Disabled (`hasErodingWinds: false`).
- **Objectives:**
  1. Slide a pendulum weight (`L` or `R`) by at least `8%`.
  2. Match `4` platform cadence beats.
  3. Hold the crystal `STABLE` for `4.0` cumulative seconds.
- **Checkpoint:** Unlocks automatically once `2 / 3` objectives are complete.

### Court II — Eroding Wind Finale
- **Unlock Requirement:** Complete Court I.
- **Tempo:** Dynamic ramping across `96 → 108 → 120 BPM`.
- **Rhythm Patterns:** Cycles every 2 measures through `mirror_pulse` (`L: [1, 4]`, `R: [2, 3]`), `syncopated_shift` (`L: [1, 2, 4]`, `R: [2, 3]`), and `convergence` (`L: [1, 3, 4]`, `R: [2, 4]`) with tighter `±0.20` tolerance.
- **Desert Winds:** Active (`hasErodingWinds: true`). Predictable `CALM → WARNING → GUST → COOLDOWN` cycles alternating East/West with directional sand streaks and telegraph chevrons.
- **3-Seal Sequential Glyph Puzzle:**
  1. **Seal I:** Match `3` shifting beats.
  2. **Seal II:** Weather a desert gust for `2.2s` without the crystal touching an edge.
  3. **Seal III:** Match `2` beats while keeping the crystal `STABLE`.
- **Checkpoints:** Activated automatically upon sealing **Seal I** and **Seal II**.

---

## Player Controls

| Action | Input |
| --- | --- |
| Select pendulum weight | Click/touch weight, or `1` / `2` / `Tab` |
| Slide pendulum weight | Drag with mouse/touch, or hold `A` / `D` / `←` / `→` |
| Tilt balancing beam | Hold `Q` / `J` (left) or `E` / `L` (right) |
| Re-center crystal & beam | `R` |
| Adjust tempo (BPM) | HUD `−` / `+` buttons, or `↑` / `W` / `=` / `]` and `↓` / `S` / `-` / `[` |
| Pause / Resume / Close overlay | `Esc` or HUD Pause button |
| Audio mute / volume popover | HUD `♪` and `⚙` buttons |

---

## Features & Implemented Systems

- **Responsive 1280×720 Logical Canvas** with HiDPI scaling, aspect-preserving letterboxing, and accurate screen-to-world pointer conversion.
- **Two-Node Metronome & Pendulum System** with smooth easing, strict track boundary clamping, minimum pair separation, and boundary contact flashes.
- **Platform Cadence & Rhythm Engine** driven solely by metronome beat events (no competing timers) with `ACTIVE`, `READY`, and `REST` states and on-rail target zones.
- **Fixed-Timestep Crystal Balancing Physics** (`1/120s` accumulator) featuring gravity, beam torque, restoring spring, linear/angular damping, wind coupling, and `STABLE` / `TIPPING` / `CRITICAL` / `EDGE` feedback states.
- **Desert Wind Hazard System** (Court II only) with phase telegraphs, sand streaks, haze lighting, and gentle sinusoidal gust curves.
- **Multi-Step Glyph Puzzle Sequence** enforcing strict sequential seal locking and idempotent win/lose emission.
- **In-Memory Checkpoint Recovery** offering `RESUME CHECKPOINT` vs `RESTART COURT` after failure.
- **Procedural Web Audio Engine** with separate `Master`, `Ambience`, and `SFX` buses, calm (D2/A2) vs intense (C2/F#2) LFO-filtered drones, and cooldown-guarded SFX.
- **Persistent Settings Menu** backed by `localStorage` (`glyph_metronome_settings_v1`) with Master/Ambience/SFX volume, Mute, Control Sensitivity (`0.6x–1.6x`), Visual Quality (`HIGH`/`LOW`), and `Reset Defaults`.
- **Recycled Particle Pools** (dust motes, brazier embers, wind streaks) and guarded HUD DOM updates for smooth performance.
- **Touch & Accessibility Support** with `pointerId` locking, UI-focus key guards, `aria-label` coverage, high-contrast `:focus-visible` outlines, and mobile breakpoints (`1080px`, `720px`, `480px`).

---

## Technologies Used

- **HTML5** (semantic markup & Canvas 2D API)
- **CSS3** (custom properties, responsive layouts, keyframe animations)
- **JavaScript (ES Modules)** (zero dependencies, no build step required)
- **Web Audio API** (procedural synthesis)
- **Browser `localStorage`** (settings persistence)

---

## Project Structure

```text
Glyph-metronome/
├── index.html
├── README.md
├── .gitignore
├── assets/
│   └── images/
│       └── favicon.svg
├── styles/
│   └── main.css
└── src/
    ├── main.js                  # Entry point & bootstrap
    ├── game.js                  # Main loop, orchestration, HUD & overlays
    ├── entities/
    │   ├── player.js            # Cloaked glyph-keeper silhouette
    │   ├── metronome.js         # Two-node metronome, beat clock & weight sliding
    │   ├── crystal.js           # Fixed-timestep tilting beam & crystal physics
    │   └── platform.js          # Rhythm-responsive sandstone platforms
    ├── levels/
    │   ├── level1.js            # Court I configuration
    │   └── level2.js            # Court II configuration
    └── systems/
        ├── state.js             # Finite state manager
        ├── input.js             # Keyboard, mouse & pointerId-locked touch input
        ├── rendering.js         # Responsive Canvas renderer & atmosphere
        ├── collision.js         # Court bounds & track collision helpers
        ├── rhythmPatterns.js    # Pattern catalog & smooth BPM ramping
        ├── desertWind.js        # Level 2 wind hazard phases & gusts
        ├── objectives.js        # Level 1 objective tracker
        ├── puzzleSequence.js    # Level 2 sequential 3-seal glyph puzzle
        ├── checkpoints.js       # Per-level checkpoint snapshots & recovery
        ├── audio.js             # Procedural Web Audio API engine
        ├── levelManager.js      # Campaign progression & sequential unlocking
        └── settings.js          # Persistent localStorage preferences
```

---

## Technical Architecture Summary

1. **Game Loop (`src/game.js`):** Single `requestAnimationFrame` loop with delta time clamped to `≤ 0.05s`. Simulation freezes cleanly in `PAUSED` and end states while keeping input and UI responsive.
2. **Rendering (`src/systems/rendering.js`):** Scales a `1280×720` virtual coordinate space cleanly to the viewport using `devicePixelRatio` capped at `2`. Ambient dust motes and brazier embers are pre-allocated and recycled.
3. **Metronome & Rhythm (`src/entities/metronome.js`, `src/systems/rhythmPatterns.js`):** Beat timing advances via `dt * bpm / 60` with `while` rollover so slow frames never miss beats. `RhythmPatternController` swaps patterns cleanly on measure boundaries and ramps BPM gradually without resetting `beatProgress`.
4. **Crystal Physics (`src/entities/crystal.js`):** Accumulator-based `1/120s` physics stepping ensures identical tilt and sliding behavior across 30 Hz, 60 Hz, and 120+ Hz displays.
5. **Wind & Crystal Coupling (`src/systems/desertWind.js`):** Level 2 applies exponentially smoothed horizontal force and rotational beam torque to the crystal during `GUST` phases only.
6. **Audio & Settings (`src/systems/audio.js`, `src/systems/settings.js`):** `SettingsManager` is the sole owner of `localStorage` persistence (automatically migrating any legacy `glyph_metronome_audio_prefs_v1` key on first load) and pushes all audio and gameplay settings to `AudioEngine`, `Renderer`, `Metronome`, and `Crystal`.
7. **Level Progression & Checkpoints (`src/systems/levelManager.js`, `src/systems/checkpoints.js`):** Court II stays locked until Court I is completed. Checkpoints reset cleanly on level load/restart and restore only validated progress alongside reset physics state.

---

## Running Locally

Because the game uses ES modules, serve it from a local HTTP server:

```bash
python -m http.server 8080 --bind 127.0.0.1
```

Then open [http://127.0.0.1:8080](http://127.0.0.1:8080) in any modern browser.

---

## Testing & QA Summary

- **Syntax Verification:** All 19 JavaScript modules under `src/` pass `node --check` with zero errors.
- **DOM Integrity Audit:** All 64 `getElementById()` references in `src/game.js` verified present in `index.html`.
- **Automated Regression Suite (Node ES Modules):** Verified `StateManager`, `LevelManager`, `Collision`, `Metronome`, `PlatformSystem`, `RhythmPatternController`, `Crystal` (including 60 Hz vs 30 Hz frame-rate independence), `DesertWindSystem`, `ObjectiveSystem`, `PuzzleSequenceSystem`, `CheckpointManager`, `AudioEngine`, `SettingsManager`, `level1`, and `level2`.
- **Level Balance Simulation (10s @ 60 Hz):**
  - Court I (no input): `maxOffset: 0px`, `minStability: 1.00`, `edgeTime: 0s`.
  - Court II (no counter-tilt): drifts to edge (`edgeTime: 2.92s`, exceeding `1.8s` grace).
  - Court II (active counter-tilt): recovers cleanly (`maxOffset: 49.7px`, `minStability: 0.34`, `edgeTime: 0s`).
- **Assets:** `assets/images/favicon.svg` present and linked in `index.html` (eliminating `/favicon.ico` 404s).

---

## Deployment

- **Repository:** [https://github.com/mohithavmohithav908-svg/Glyph-metronome](https://github.com/mohithavmohithav908-svg/Glyph-metronome)
- **Static Hosting (GitHub Pages):**
  1. Open the repository on GitHub → **Settings** → **Pages**.
  2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
  3. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
  4. Wait ~1 minute and open the published URL (`https://mohithavmohithav908-svg.github.io/Glyph-metronome/`).

All asset and module references use relative paths (`styles/main.css`, `src/main.js`, `assets/images/favicon.svg`), so the project works cleanly under GitHub Pages subpaths.

---

## Credits & Acknowledgements

- **Game Concept, Design & Implementation:** G0734 – Glyph Metronome
- **Audio & Graphics:** 100% procedural Web Audio API synthesis, HTML5 Canvas 2D rendering, and original SVG favicon — no third-party assets.
