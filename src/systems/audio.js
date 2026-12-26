const STORAGE_KEY = "glyph_metronome_audio_prefs_v1";

function clamp01(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return 0.7;
  return Math.min(1, Math.max(0, num));
}

/**
 * Centralized procedural Web Audio API engine for G0734 – Glyph Metronome.
 * Provides separate music/atmosphere and SFX buses, local preference persistence,
 * cooldown-guarded gameplay SFX, and calm vs tense ambient drones per level.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.unlocked = false;

    const prefs = this._loadPrefs();
    this.muted = Boolean(prefs.muted);
    this.masterVolume = clamp01(prefs.masterVolume ?? 1.0);
    this.musicVolume = clamp01(prefs.musicVolume ?? 0.45);
    this.sfxVolume = clamp01(prefs.sfxVolume ?? 0.75);

    this.atmosphereNodes = null;
    this.atmosphereMode = "calm"; // "calm" | "intense"
    this.atmosphereActive = false;
    this.lastSfxTime = new Map();
  }

  _loadPrefs() {
    try {
      if (typeof window === "undefined" || !window.localStorage) return {};
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _savePrefs() {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          muted: this.muted,
          musicVolume: this.musicVolume,
          sfxVolume: this.sfxVolume,
        })
      );
    } catch {
      // Ignore storage errors (private mode, quotas)
    }
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return;
    }

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this._applyVolumes();

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;

      if (this.atmosphereActive) {
        this._startAtmosphereNodes();
      }
    } catch {
      this.ctx = null;
    }
  }

  _applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
  }

  isMuted() {
    return this.muted;
  }

  getMasterVolume() {
    return this.masterVolume;
  }

  setMasterVolume(value) {
    this.masterVolume = clamp01(value);
    this._applyVolumes();
    this._savePrefs();
    return this.masterVolume;
  }

  getMusicVolume() {
    return this.musicVolume;
  }

  getSfxVolume() {
    return this.sfxVolume;
  }

  setMusicVolume(value) {
    this.musicVolume = clamp01(value);
    this._applyVolumes();
    this._savePrefs();
    return this.musicVolume;
  }

  setSfxVolume(value) {
    this.sfxVolume = clamp01(value);
    this._applyVolumes();
    this._savePrefs();
    return this.sfxVolume;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyVolumes();
    this._savePrefs();
  }

  toggleMute() {
    this.muted = !this.muted;
    this._applyVolumes();
    this._savePrefs();
    return this.muted;
  }

  _canPlaySfx(key, cooldownMs = 90) {
    if (this.muted || !this.ctx || this.ctx.state !== "running" || !this.sfxGain) {
      return false;
    }
    const nowMs = this.ctx.currentTime * 1000;
    const prev = this.lastSfxTime.get(key) ?? -Infinity;
    if (nowMs - prev < cooldownMs) return false;
    this.lastSfxTime.set(key, nowMs);
    return true;
  }

  setAtmosphere(active, mode = "calm") {
    this.atmosphereActive = Boolean(active);
    this.atmosphereMode = mode === "intense" ? "intense" : "calm";

    if (!this.ctx || !this.musicGain) return;

    if (!this.atmosphereActive) {
      this._stopAtmosphereNodes();
      return;
    }

    if (!this.atmosphereNodes) {
      this._startAtmosphereNodes();
    } else {
      const now = this.ctx.currentTime;
      const isIntense = this.atmosphereMode === "intense";
      this.atmosphereNodes.oscA.frequency.setTargetAtTime(isIntense ? 65.41 : 73.42, now, 0.35);
      this.atmosphereNodes.oscB.frequency.setTargetAtTime(isIntense ? 92.5 : 110.0, now, 0.35);
      this.atmosphereNodes.filter.frequency.setTargetAtTime(isIntense ? 340 : 230, now, 0.35);
      this.atmosphereNodes.gain.gain.setTargetAtTime(isIntense ? 0.095 : 0.07, now, 0.25);
    }
  }

  _startAtmosphereNodes() {
    if (!this.ctx || !this.musicGain || this.atmosphereNodes) return;

    const isIntense = this.atmosphereMode === "intense";
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();

    oscA.type = "triangle";
    oscB.type = "sine";
    oscA.frequency.value = isIntense ? 65.41 : 73.42; // C2 or D2
    oscB.frequency.value = isIntense ? 92.5 : 110.0; // F#2 tension or A2 calm fifth

    filter.type = "lowpass";
    filter.frequency.value = isIntense ? 340 : 230;
    filter.Q.value = 1.6;

    lfo.type = "sine";
    lfo.frequency.value = isIntense ? 0.22 : 0.12;
    lfoGain.gain.value = isIntense ? 65 : 35;

    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(isIntense ? 0.095 : 0.07, this.ctx.currentTime + 0.5);

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    oscA.start();
    oscB.start();
    lfo.start();

    this.atmosphereNodes = { oscA, oscB, filter, gain, lfo, lfoGain };
  }

  _stopAtmosphereNodes() {
    if (!this.atmosphereNodes || !this.ctx) return;
    const { oscA, oscB, lfo, gain } = this.atmosphereNodes;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.08);
      oscA.stop(now + 0.25);
      oscB.stop(now + 0.25);
      lfo.stop(now + 0.25);
    } catch {
      // Safe teardown
    }
    this.atmosphereNodes = null;
  }

  _playTone({ freqStart, freqEnd, duration = 0.08, type = "sine", volume = 0.1, delay = 0 }) {
    if (!this.ctx || !this.sfxGain) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playTick(isAccent = false) {
    if (!this._canPlaySfx("tick", 40)) return;
    this._playTone({
      freqStart: isAccent ? 660 : 440,
      freqEnd: isAccent ? 220 : 180,
      duration: 0.075,
      type: isAccent ? "triangle" : "sine",
      volume: isAccent ? 0.16 : 0.1,
    });
  }

  playPlatformMatch() {
    if (!this._canPlaySfx("match", 120)) return;
    this._playTone({ freqStart: 523.25, freqEnd: 523.25, duration: 0.18, type: "triangle", volume: 0.09 });
    this._playTone({ freqStart: 659.25, freqEnd: 659.25, duration: 0.22, type: "sine", volume: 0.07, delay: 0.04 });
  }

  playPlatformMiss() {
    if (!this._canPlaySfx("miss", 180)) return;
    this._playTone({ freqStart: 165, freqEnd: 112, duration: 0.11, type: "sawtooth", volume: 0.05 });
  }

  playCrystalWarning() {
    if (!this._canPlaySfx("crystal_warn", 750)) return;
    this._playTone({ freqStart: 784, freqEnd: 622, duration: 0.18, type: "sine", volume: 0.075 });
  }

  playGlyphSeal() {
    if (!this._canPlaySfx("glyph_seal", 250)) return;
    this._playTone({ freqStart: 392, freqEnd: 392, duration: 0.34, type: "triangle", volume: 0.1 });
    this._playTone({ freqStart: 587.33, freqEnd: 587.33, duration: 0.42, type: "sine", volume: 0.09, delay: 0.08 });
  }

  playCheckpoint() {
    if (!this._canPlaySfx("checkpoint", 400)) return;
    this._playTone({ freqStart: 440, freqEnd: 440, duration: 0.24, type: "sine", volume: 0.085 });
    this._playTone({ freqStart: 659.25, freqEnd: 659.25, duration: 0.32, type: "triangle", volume: 0.08, delay: 0.1 });
  }

  playWindGust() {
    if (!this._canPlaySfx("wind_gust", 2200)) return;
    const duration = 1.4;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(280, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(620, this.ctx.currentTime + 0.65);
    filter.frequency.exponentialRampToValueAtTime(260, this.ctx.currentTime + duration);
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    noise.start(now);
    noise.stop(now + duration + 0.05);
  }

  playVictory() {
    if (!this._canPlaySfx("victory", 500)) return;
    this._playTone({ freqStart: 392, freqEnd: 392, duration: 0.45, type: "triangle", volume: 0.1 });
    this._playTone({ freqStart: 493.88, freqEnd: 493.88, duration: 0.5, type: "triangle", volume: 0.09, delay: 0.12 });
    this._playTone({ freqStart: 587.33, freqEnd: 587.33, duration: 0.62, type: "sine", volume: 0.1, delay: 0.24 });
  }

  playFailure() {
    if (!this._canPlaySfx("failure", 500)) return;
    this._playTone({ freqStart: 246.94, freqEnd: 164.81, duration: 0.36, type: "sawtooth", volume: 0.08 });
    this._playTone({ freqStart: 146.83, freqEnd: 98.0, duration: 0.46, type: "triangle", volume: 0.09, delay: 0.14 });
  }

  dispose() {
    this._stopAtmosphereNodes();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.unlocked = false;
    }
  }
}
