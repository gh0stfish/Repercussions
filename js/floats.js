/* REPERCUSSION — Floats ID: sign-in, cloud save and achievements.
 *
 * Progress lives in localStorage (js/storage.js) so the game always works
 * offline and as a guest. When the player signs in with a Floats ID it is
 * merged with their cloud save (public.game_saves, game 'repercussion') and
 * every later change is pushed up a moment after it happens.
 *
 * Achievement ids and targets must match public.achievement_defs
 * (FLOATS-ID/supabase/migrations).
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const CATALOG = [
    { id: "first_blood", title: "First Blood", description: "Win your first fight in any mode.", hint: "Start a campaign or a Versus match.", target: 1 },
    { id: "flawless", title: "Flawless", description: "Win a match without dropping a round.", hint: "Block heavy attacks and punish with combos.", target: 1 },
    { id: "champion_hunter", title: "Champion Hunter", description: "Defeat 5 of Vharzun's champions.", hint: "Every champion you beat in the campaign joins your collection.", target: 5 },
    { id: "half_the_vault", title: "Half the Vault", description: "Collect 10 of the 20 champions.", hint: "Clear a full campaign roster of 10 champions.", target: 10 },
    { id: "full_vault", title: "The Full Vault", description: "Collect all 20 champions.", hint: "Each campaign draws 10 at random, so you'll need more than one run.", target: 20 },
    { id: "collector_falls", title: "The Collector Falls", description: "Defeat Vharzun at the end of a campaign.", hint: "Beat all 10 champions, then face The Collector himself.", target: 1 },
    { id: "untouchable", title: "Untouchable", description: "Clear a whole campaign without losing a fight.", hint: "Pick a fighter you know well before you start.", target: 1 },
    { id: "again", title: "Again!", description: "Clear the campaign 3 times.", hint: "Start a new campaign after you win for a fresh roster.", target: 3 },
    { id: "brutal", title: "Brutal Honesty", description: "Win a fight on Brutal difficulty.", hint: "Pick Brutal in Versus, or set it as your default in Settings.", target: 1 },
    { id: "arsenal", title: "Arsenal", description: "Own 12 weapons.", hint: "Each champion you defeat brings their weapon with them.", target: 12 },
    { id: "veteran", title: "Veteran", description: "Win 25 fights.", hint: "Campaign and Versus wins both count.", target: 25 }
  ];

  /** Current value for every achievement, read from the saved progress. */
  function progress() {
    const S = REP.Storage, C = REP.Characters;
    const st = S.getStats(), u = S.getUnlocks();
    const champs = u.characters.filter((id) => id !== C.bossId && C.CHAMPIONS[id]).length;
    return {
      first_blood: st.wins,
      flawless: st.perfectWins,
      champion_hunter: champs,
      half_the_vault: champs,
      full_vault: champs,
      collector_falls: u.characters.includes(C.bossId) ? 1 : 0,
      untouchable: st.flawlessCampaigns,
      again: st.campaignsCompleted,
      brutal: st.brutalWins,
      arsenal: REP.Campaign.unlockedWeapons().length,
      veteran: st.wins
    };
  }

  /* ---------------- cloud save ---------------- */
  const SYNC_KEY = 'repercussion.sync.v1';
  const readMeta = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const writeMeta = (m) => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(m)); } catch (e) { /* ignore */ } };

  function snapshot() {
    const S = REP.Storage, meta = readMeta();
    return { v: 1, unlocks: S.getUnlocks(), stats: S.getStats(), campaign: S.getCampaign(), campaignAt: meta.campaignAt || 0,
      profile: REP.Profile ? REP.Profile.get() : null, profileAt: meta.profileAt || 0 };
  }

  /** Combine two saves without losing anything either side earned. */
  function merge(a, b) {
    if (!b) return a;
    if (!a) return b;
    const union = (x, y) => [...new Set([...(x || []), ...(y || [])])];
    const stats = Object.assign({}, a.stats);
    Object.keys(b.stats || {}).forEach((k) => { stats[k] = Math.max(Number(stats[k]) || 0, Number(b.stats[k]) || 0); });
    const newer = (a.campaignAt || 0) >= (b.campaignAt || 0) ? a : b;
    // coins, gear, custom fighters and Story progress travel as one record: the newer one wins
    const newerP = (a.profileAt || 0) >= (b.profileAt || 0) ? a : b;
    return {
      profile: newerP.profile || a.profile || b.profile || null,
      profileAt: newerP.profileAt || 0,
      v: 1,
      unlocks: { characters: union(a.unlocks && a.unlocks.characters, b.unlocks && b.unlocks.characters), weapons: union(a.unlocks && a.unlocks.weapons, b.unlocks && b.unlocks.weapons) },
      stats,
      campaign: newer.campaign || null,
      campaignAt: newer.campaignAt || 0
    };
  }

  function applyLocal(data) {
    const S = REP.Storage;
    Cloud.applying = true;
    try {
      S.saveUnlocks(data.unlocks || { characters: [], weapons: [] });
      S.saveStats(Object.assign({}, data.stats || {}));
      if (data.campaign) S.saveCampaign(data.campaign); else S.clearCampaign();
      if (data.profile && REP.Profile) { try { localStorage.setItem(REP.Profile.KEY, JSON.stringify(data.profile)); } catch (e) { /* ignore */ } REP.Profile.reload(); }
      const meta = readMeta(); meta.campaignAt = data.campaignAt || 0; meta.profileAt = data.profileAt || 0; writeMeta(meta);
    } finally { Cloud.applying = false; }
  }

  function summary(d) {
    const C = REP.Characters;
    const chars = (d.unlocks && d.unlocks.characters) || [];
    return {
      champions: chars.filter((id) => id !== C.bossId).length,
      bossDefeated: chars.includes(C.bossId),
      wins: (d.stats && d.stats.wins) || 0,
      campaignsCompleted: (d.stats && d.stats.campaignsCompleted) || 0,
      campaignFight: d.campaign && !d.campaign.completed ? (d.campaign.index || 0) + 1 : null
    };
  }

  function ago(t) {
    const s = (Date.now() - t) / 1000;
    return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : new Date(t).toLocaleDateString();
  }

  const Cloud = {
    applying: false,
    timer: 0,
    lastSync: 0,

    status(text) { if (window.Floats) window.Floats.setStatus(text); },

    /** storage.js calls this whenever unlocks, stats or the campaign change. */
    onChange(key) {
      if (this.applying) return;
      const meta = readMeta();
      meta.localAt = Date.now();
      if (key === REP.Storage.KEYS.campaign) meta.campaignAt = meta.localAt;
      if (REP.Profile && key === REP.Profile.KEY) meta.profileAt = meta.localAt;
      writeMeta(meta);
      Achievements.check();
      if (window.Floats && window.Floats.user) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.push(), 1500);
      }
    },

    /** Merge with the cloud copy (another device may have saved since) and upload. */
    async push(opts) {
      const F = window.Floats;
      if (!F || !F.user) return;
      const meta = readMeta();
      if (meta.owner && meta.owner !== F.user.id) return; // wait for sync() to take over this device
      try {
        let data = snapshot();
        if (!(opts && opts.overwrite)) {
          const row = await F.cloud.load();
          const cloud = row && row.save_data && row.save_data.v ? row.save_data : null;
          const merged = merge(data, cloud);
          if (JSON.stringify(merged) !== JSON.stringify(data)) applyLocal(merged);
          data = merged;
        }
        await F.cloud.save(data, summary(data));
        const m2 = readMeta(); m2.owner = F.user.id; m2.cloudAt = Date.now(); writeMeta(m2);
        this.lastSync = Date.now();
        this.status('Repercussion progress is saved to your Floats ID. Synced ' + ago(this.lastSync) + '.');
      } catch (e) {
        this.status('Could not reach the cloud. Progress is safe on this device and will sync later.');
      }
    },

    /** On sign-in: merge this device with the account's cloud save. */
    async sync() {
      const F = window.Floats;
      if (!F || !F.user) return;
      this.status('Syncing your Repercussion save…');
      try {
        const row = await F.cloud.load();
        const cloud = row && row.save_data && row.save_data.v ? row.save_data : null;
        const meta = readMeta();
        // Progress on this device that belongs to a different Floats ID is never
        // copied into this account: take this account's cloud save instead.
        const local = meta.owner && meta.owner !== F.user.id ? null : snapshot();
        const merged = merge(local, cloud) || { v: 1, unlocks: { characters: [], weapons: [] }, stats: {}, campaign: null, campaignAt: 0 };
        applyLocal(merged);
        const m2 = readMeta(); m2.owner = F.user.id; writeMeta(m2);
        if (JSON.stringify(merged) !== JSON.stringify(cloud)) await F.cloud.save(merged, summary(merged));
        this.lastSync = Date.now();
        this.status('Repercussion progress is saved to your Floats ID. Synced ' + ago(this.lastSync) + '.');
        Achievements.check({ silent: true });
        const cur = REP.UI && REP.UI.current;
        if (cur && cur !== 'game' && cur !== 'menu' && REP.Screens && REP.Screens[cur]) REP.Screens[cur].enter();
      } catch (e) {
        this.status('Could not reach the cloud. Progress is safe on this device and will sync later.');
      }
    },

    /** "Erase all progress" also erases the cloud copy (achievements stay). */
    afterErase() {
      clearTimeout(this.timer);
      const meta = readMeta(); meta.campaignAt = Date.now(); writeMeta(meta);
      return this.push({ overwrite: true });
    }
  };

  const Achievements = {
    CATALOG,
    check(opts) {
      if (!window.Floats || !REP.Characters || !REP.Campaign) return [];
      return window.Floats.achievements.update(progress(), opts);
    }
  };

  function boot() {
    if (!window.Floats) return; // SDK missing: the game still works as a guest
    window.Floats.init({ game: 'repercussion', title: 'Repercussion', catalog: CATALOG, corner: 'bottom-left', prompt: 1600 });
    window.Floats.onAuth((user) => { if (user) Cloud.sync(); });
    // Legal links on the main menu point at the launcher's pages; "Privacy choices" opens the SDK panel.
    document.querySelectorAll('[data-legal]').forEach((a) => { const u = window.Floats.legal && window.Floats.legal[a.dataset.legal]; if (u) a.href = u; });
    document.querySelectorAll('[data-privacy-choices]').forEach((b) => b.addEventListener('click', () => window.Floats.privacy && window.Floats.privacy.open()));
    // First run with the SDK: credit progress earned before achievements existed, quietly.
    Achievements.check({ silent: !localStorage.getItem('floats.achievements.repercussion') });
  }

  REP.Cloud = Cloud;
  REP.Achievements = Achievements;
  REP.FloatsBoot = boot;
})();
