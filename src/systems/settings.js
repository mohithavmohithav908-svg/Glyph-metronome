const SETTINGS_STORAGE_KEY = "glyph_metronome_settings_v1";
const LEGACY_AUDIO_STORAGE_KEY = "glyph_metronome_audio_prefs_v1";

export const DEFAULT_SETTINGS = Object.freeze({
  masterVolume: 1.0,
  musicVolume: 0.45,
  sfxVolume: 0.75,
  muted: false,
  controlSensitivity: 1.0,
  visualQuality: "HIGH", // "HIGH" | "LOW"
});

function clampRange(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeSettings(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    masterVolume: clampRange(src.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
    musicVolume: clampRange(src.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clampRange(src.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
    muted: typeof src.muted === "boolean" ? src.muted : DEFAULT_SETTINGS.muted,
    controlSensitivity: clampRange(
      src.controlSensitivity,
      0.6,
      1.6,
      DEFAULT_SETTINGS.controlSensitivity
    ),
    visualQuality: src.visualQuality === "LOW" ? "LOW" : "HIGH",
  };
}

/**
 * Persistent player preferences manager backed by browser localStorage.
 * Safely handles missing or corrupted storage entries.
 */
export class SettingsManager {
  constructor(storageKey = SETTINGS_STORAGE_KEY) {
    this.storageKey = storageKey;
    this.settings = this._load();
  }

  _load() {
    try {
      if (typeof window === "undefined" || !window.localStorage) {
        return { ...DEFAULT_SETTINGS };
      }
      const raw = window.localStorage.getItem(this.storageKey);
      if (raw) {
        return sanitizeSettings(JSON.parse(raw));
      }

      // One-time migration fallback from legacy Milestone 16 audio prefs
      const legacyRaw = window.localStorage.getItem(LEGACY_AUDIO_STORAGE_KEY);
      if (legacyRaw) {
        const migrated = sanitizeSettings(JSON.parse(legacyRaw));
        window.localStorage.setItem(this.storageKey, JSON.stringify(migrated));
        window.localStorage.removeItem(LEGACY_AUDIO_STORAGE_KEY);
        return migrated;
      }

      return { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  _save() {
    try {
      if (typeof window === "undefined" || !window.localStorage) return;
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  getAll() {
    return { ...this.settings };
  }

  update(partial = {}) {
    this.settings = sanitizeSettings({ ...this.settings, ...partial });
    this._save();
    return this.getAll();
  }

  resetToDefaults() {
    this.settings = { ...DEFAULT_SETTINGS };
    this._save();
    return this.getAll();
  }
}
