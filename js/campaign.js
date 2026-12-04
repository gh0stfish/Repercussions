/* REPERCUSSION — campaign: Vharzun's gauntlet.
 *
 * Rules
 *  - A new campaign selects exactly 10 unique champions from the 20, in a
 *    shuffled order. Vharzun is never part of that draw.
 *  - Vharzun is always the 11th and final fight.
 *  - The roster is saved when the campaign starts; continuing preserves it.
 *  - Starting a new campaign always generates a new selection.
 *  - An optional seed makes the draw reproducible (for testing).
 *  - The fighter chosen at the start is locked in for the whole run.
 *  - Losing any fight sends the run back to the first fight (same ten
 *    champions, same order), like an arcade ladder.
 *  - Defeating a champion marks them defeated in this run AND permanently
 *    unlocks their character and weapon. Permanent unlocks live in a separate
 *    save slot, so abandoning or restarting a campaign never removes them.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const U = REP.U;

  const ROSTER_SIZE = 10;
  const FIGHT_ARENAS = ['hall', 'rooftop', 'shrine', 'pass', 'fortress'];
  const BOSS_ARENA = 'vault';
  const VERSION = 1;

  const Campaign = {
    ROSTER_SIZE,

    /**
     * Pure roster generation: 10 unique champion ids, shuffled, from a seed.
     * Exposed separately so it can be tested without touching storage.
     */
    generateRoster(seed) {
      const pool = REP.Characters.championIds.filter((id) => id !== REP.Characters.bossId);
      const rng = U.mulberry32(U.hashSeed(seed));
      return U.shuffle(pool, rng).slice(0, ROSTER_SIZE);
    },

    /** Start a new campaign (replaces any campaign in progress). */
    start(opts = {}) {
      const hasSeed = opts.seed !== undefined && opts.seed !== null && String(opts.seed).trim() !== '';
      const seed = hasSeed ? String(opts.seed).trim() : String((Math.random() * 0xffffffff) >>> 0);
      const roster = this.generateRoster(seed);
      const rng = U.mulberry32(U.hashSeed(seed + ':arenas'));
      const arenas = roster.map(() => FIGHT_ARENAS[Math.floor(rng() * FIGHT_ARENAS.length)]);
      const run = {
        version: VERSION,
        seed,
        seeded: hasSeed,
        roster,
        arenas,
        defeated: [],
        index: 0,                 // 0..9 champions, 10 = Vharzun
        fighter: opts.fighter || 'duelist',
        bossDefeated: false,
        completed: false,
        losses: 0,
        startedAt: Date.now()
      };
      REP.Storage.saveCampaign(run);
      return run;
    },

    /** The saved run, validated (null if none or corrupt). */
    get() {
      const c = REP.Storage.getCampaign();
      if (!c || c.version !== VERSION || !Array.isArray(c.roster) || c.roster.length !== ROSTER_SIZE) return null;
      if (new Set(c.roster).size !== ROSTER_SIZE || !c.roster.every((id) => REP.Characters.CHAMPIONS[id])) return null;
      return c;
    },

    save(c) { REP.Storage.saveCampaign(c); },
    abandon() { REP.Storage.clearCampaign(); },

    /** Id of the next opponent (or null when complete). */
    nextOpponent(c) {
      c = c || this.get();
      if (!c || c.completed) return null;
      return c.index < ROSTER_SIZE ? c.roster[c.index] : REP.Characters.bossId;
    },

    isBossFight(c) { c = c || this.get(); return !!c && c.index >= ROSTER_SIZE && !c.completed; },

    arenaFor(c) {
      if (this.isBossFight(c)) return BOSS_ARENA;
      return c.arenas ? c.arenas[c.index] : 'hall';
    },

    /** Difficulty ramps through the run relative to the player's setting. */
    difficultyFor(c) {
      const order = ['easy', 'normal', 'hard', 'brutal'];
      const base = Math.max(0, order.indexOf(REP.Storage.getSettings().difficulty));
      let shift = 0;
      if (c.index < 3) shift = -1;
      else if (c.index >= 7) shift = 1;
      if (c.index >= ROSTER_SIZE) shift = 1;
      return order[U.clamp(base + shift, 0, order.length - 1)];
    },


    /** Record a victory over the current opponent. Returns a summary of unlocks. */
    recordWin() {
      const c = this.get();
      if (!c || c.completed) return null;
      const opp = this.nextOpponent(c);
      const def = REP.Characters.get(opp);
      const newlyUnlocked = this.unlock(opp);
      const result = { opponent: opp, name: def.name, weapon: REP.Weapons[def.weapon].name, newlyUnlocked, boss: false, completed: false };
      if (c.index < ROSTER_SIZE) {
        if (!c.defeated.includes(opp)) c.defeated.push(opp);
        c.index++;
      } else {
        c.bossDefeated = true;
        c.completed = true;
        result.boss = true;
        result.completed = true;
        const st = REP.Storage.getStats();
        st.campaignsCompleted++;
        if (!c.losses) st.flawlessCampaigns = (st.flawlessCampaigns || 0) + 1;
        REP.Storage.saveStats(st);
      }
      this.save(c);
      return result;
    },

    /** A loss sends the run back to the first fight. Unlocks already earned stay. */
    recordLoss() {
      const c = this.get();
      if (!c) return null;
      const reached = c.index;
      c.losses = (c.losses || 0) + 1;
      c.index = 0;
      c.defeated = [];
      c.best = Math.max(c.best || 0, reached);
      this.save(c);
      return { reached };
    },

    /** Permanently unlock a character and their weapon. Returns true if new. */
    unlock(charId) {
      const u = REP.Storage.getUnlocks();
      const def = REP.Characters.get(charId);
      const isNew = !u.characters.includes(charId);
      if (isNew) u.characters.push(charId);
      if (def.weapon && !u.weapons.includes(def.weapon)) u.weapons.push(def.weapon);
      REP.Storage.saveUnlocks(u);
      return isNew;
    },

    /** Weapons the player owns: starters' weapons + unlocked ones. */
    unlockedWeapons() {
      const u = REP.Storage.getUnlocks();
      const set = new Set(REP.Characters.starterIds.map((id) => REP.Characters.get(id).weapon));
      u.weapons.forEach((w) => set.add(w));
      return [...set];
    },

    /** Build the game options for the next fight. */
    fightOptions(onEnd) {
      const c = this.get();
      const opp = this.nextOpponent(c);
      const boss = this.isBossFight(c);
      const def = REP.Characters.get(opp);
      const fighter = REP.Characters.isUnlocked(c.fighter) ? c.fighter : 'duelist';
      return {
        mode: 'campaign',
        p1: fighter,
        p2: opp,
        arena: this.arenaFor(c),
        difficulty: this.difficultyFor(c),
        personality: def.personality,
        // The final boss is one continuous three-form encounter: a single
        // "round" with no timer, won only when the third form falls.
        rounds: boss ? 1 : 2,
        boss,
        infiniteTime: boss,
        hpMul2: 1,
        title: boss ? 'VHARZUN, THE COLLECTOR' : `CHAMPION ${c.index + 1} OF ${ROSTER_SIZE} · ${def.name}`,
        onEnd
      };
    }
  };

  REP.Campaign = Campaign;
})();
