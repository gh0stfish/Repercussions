/* REPERCUSSION — localStorage persistence
   Permanent unlocks and the current campaign run are stored under separate keys
   so that starting a new campaign never touches the player's collection. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const KEYS = {
    settings: 'repercussion.settings.v1',
    unlocks: 'repercussion.unlocks.v1',
    campaign: 'repercussion.campaign.v1',
    stats: 'repercussion.stats.v1'
  };

  const DEFAULT_SETTINGS = {
    musicVolume: 0.5,
    sfxVolume: 0.8,
    difficulty: 'normal',
    screenShake: true,
    controlSize: 1,
    controlOpacity: 0.55,
    controlOffsetX: 0,
    controlOffsetY: 0,
    showHitboxes: false, lowQuality: false, vibration: true, forceTouch: false
  };

  let memoryFallback = {};
  let available = true;
  try {
    const t = '__rep_test__';
    localStorage.setItem(t, '1');
    localStorage.removeItem(t);
  } catch (e) { available = false; }

  function read(key, fallback) {
    try {
      const raw = available ? localStorage.getItem(key) : memoryFallback[key];
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }
  // Progress keys are mirrored to the player's Floats ID cloud save (js/floats.js).
  const SYNCED = [KEYS.unlocks, KEYS.campaign, KEYS.stats];
  function changed(key) {
    if (SYNCED.includes(key) && REP.Cloud) { try { REP.Cloud.onChange(key); } catch (e) { console.error(e); } }
  }
  function write(key, value) {
    const raw = JSON.stringify(value);
    try {
      if (available) localStorage.setItem(key, raw); else memoryFallback[key] = raw;
    } catch (e) { memoryFallback[key] = raw; }
    changed(key);
  }
  function remove(key) {
    try { if (available) localStorage.removeItem(key); } catch (e) { /* ignore */ }
    delete memoryFallback[key];
    changed(key);
  }

  const Storage = {
    available,
    getSettings() { return Object.assign({}, DEFAULT_SETTINGS, read(KEYS.settings, {})); },
    saveSettings(s) { write(KEYS.settings, s); },
    resetSettings() { remove(KEYS.settings); return this.getSettings(); },

    /** Permanent unlocks: { characters: [id], weapons: [id] } */
    getUnlocks() {
      const u = read(KEYS.unlocks, null) || {};
      return { characters: Array.isArray(u.characters) ? u.characters : [], weapons: Array.isArray(u.weapons) ? u.weapons : [] };
    },
    saveUnlocks(u) { write(KEYS.unlocks, u); },

    /** Current campaign run (or null). */
    getCampaign() { return read(KEYS.campaign, null); },
    saveCampaign(c) { write(KEYS.campaign, c); },
    clearCampaign() { remove(KEYS.campaign); },

    getStats() { return Object.assign({ wins: 0, losses: 0, campaignsCompleted: 0, perfectWins: 0, brutalWins: 0, flawlessCampaigns: 0 }, read(KEYS.stats, {})); },
    saveStats(s) { write(KEYS.stats, s); },

    wipeAll() { Object.values(KEYS).forEach(remove); },
    KEYS,
    DEFAULT_SETTINGS
  };

  REP.Storage = Storage;
})();
