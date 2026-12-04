/* REPERCUSSION — the player's profile: coins, gear, custom fighters.
 *
 * Coins are earned by winning fights in the Campaign and in Story mode;
 * how you win matters (flawless rounds, combos, counters, throws, clean
 * fighting). They buy weapons and looks at the Blacksmith and training and
 * styles at the Dojo.
 *
 * Two custom fighter slots (custom1, custom2) are built in the creator:
 * body type (small / medium / large), weapon, fighting style, armour and
 * clothing. They start weak and are trained up in the Dojo.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const KEY = 'repercussion.profile.v1';

  /* ------------------------------------------------------------------
   * Catalogue
   * ------------------------------------------------------------------ */
  const BODIES = {
    s: { name: 'Small', desc: 'Quick and light. Faster feet, a little less health and power.', scale: 0.92, hp: 0.92, dmg: 0.94, speed: 1.08, sta: 0.92, mobility: 1 },
    m: { name: 'Medium', desc: 'Balanced in every way. Suits the widest range of styles.', scale: 1.0, hp: 1, dmg: 1, speed: 1, sta: 1, mobility: 0 },
    l: { name: 'Large', desc: 'Heavy and hard to move. More health and power, slower feet.', scale: 1.1, hp: 1.12, dmg: 1.08, speed: 0.9, sta: 1.08, mobility: -1, traits: ['heavyweight'] }
  };

  /** Looks bought at the Blacksmith. price 0 = owned from the start.
   *  hp / spd: armour trade-offs (fractions). */
  const GEAR = {
    head: [
      { id: 'crop', name: 'Cropped Hair', price: 0 },
      { id: 'topknot', name: 'Topknot', price: 0 },
      { id: 'long', name: 'Long Hair', price: 0 },
      { id: 'bandana', name: 'Bandana', price: 40 },
      { id: 'hood', name: 'Hood', price: 70 },
      { id: 'straw', name: 'Straw Hat', price: 90 },
      { id: 'circlet', name: 'Iron Circlet', price: 140 },
      { id: 'mask', name: 'Oni Mask', price: 180 },
      { id: 'kabuto', name: 'Horned Kabuto', price: 240, hp: 0.03 },
      { id: 'greathelm', name: 'Barred Great Helm', price: 300, hp: 0.05, spd: -0.01 }
    ],
    torso: [
      { id: 'gi', name: 'Training Gi', price: 0 },
      { id: 'bare', name: 'Bare Chest', price: 0 },
      { id: 'vest', name: 'Leather Vest', price: 60, hp: 0.02 },
      { id: 'robe', name: 'Monk Robe', price: 80 },
      { id: 'fur', name: 'Fur Mantle', price: 160, hp: 0.03 },
      { id: 'lamellar', name: 'Lamellar Armour', price: 240, hp: 0.06, spd: -0.02 },
      { id: 'plate', name: 'Steel Breastplate', price: 360, hp: 0.09, spd: -0.04 }
    ],
    lower: [
      { id: 'trousers', name: 'Trousers', price: 0 },
      { id: 'hakama', name: 'Hakama', price: 0 },
      { id: 'kilt', name: 'Wrapped Kilt', price: 60 },
      { id: 'longrobe', name: 'Long Robe', price: 90 },
      { id: 'greaves', name: 'Greaves', price: 180, hp: 0.03, spd: -0.01 },
      { id: 'tassets', name: 'Plated Skirt', price: 260, hp: 0.05, spd: -0.02 }
    ],
    back: [
      { id: 'none', name: 'Nothing', price: 0 },
      { id: 'sash', name: 'Long Sash', price: 30 },
      { id: 'scarf', name: 'Battle Scarf', price: 60 },
      { id: 'cape', name: 'Cape', price: 120 },
      { id: 'cloak', name: 'Tattered Cloak', price: 150 }
    ],
    shoulders: [
      { id: 'none', name: 'Nothing', price: 0 },
      { id: 'pauldron', name: 'Pauldrons', price: 160, hp: 0.03, spd: -0.01 },
      { id: 'spiked', name: 'Spiked Pauldrons', price: 260, hp: 0.04, spd: -0.01 }
    ],
    arms: [
      { id: 'wraps', name: 'Hand Wraps', price: 0 },
      { id: 'none', name: 'Bare Arms', price: 0 },
      { id: 'bracers', name: 'Iron Bracers', price: 110, hp: 0.02 }
    ]
  };
  const SLOTS = ['head', 'torso', 'lower', 'back', 'shoulders', 'arms'];
  const SLOT_NAMES = { head: 'Head', torso: 'Torso', lower: 'Legs', back: 'Back', shoulders: 'Shoulders', arms: 'Arms' };
  const ACCENTS = ['#d0142c', '#e8c26a', '#4a7fd0', '#2fd3a0', '#ec4f97', '#8a6cc0', '#e06a2a', '#f2efe9'];
  const CLOTHS = ['#1d1d21', '#2a1e18', '#1b2233', '#26301f', '#2e1a26', '#3a3a40'];

  /** Weapon prices at the Blacksmith. Fists and a staff are free. */
  const WEAPON_PRICE = {
    bare_hands: 0, bo_staff: 0, jian: 120, sai: 140, dao: 160, war_club: 160, trident: 220, nodachi: 260,
    katana: 200, warhammer: 240, twin_daggers: 180, scythe: 260, greatsword: 280, spear: 180, rapier: 200,
    flail: 220, gauntlets: 200, sickles: 200, axe: 200, glaive: 240, mace: 240, whip: 220, tonfa: 160,
    cane_sword: 180, halberd: 260, war_fans: 200, cleaver: 180, longsword: 240, kusarigama: 260
  };
  const STYLE_PRICE = 150;
  /** Attributes trained at the Dojo: 1..10 each. */
  const ATTRS = {
    str: { name: 'Strength', desc: 'Damage of every strike and throw.' },
    end: { name: 'Endurance', desc: 'Maximum health.' },
    agi: { name: 'Agility', desc: 'Walking, dashing and jumping speed.' },
    tec: { name: 'Technique', desc: 'Stamina efficiency and throw power.' }
  };
  const ATTR_MAX = 10;
  const trainCost = (lv) => 40 + lv * 35;

  const CUSTOM_IDS = ['custom1', 'custom2'];

  function blankSpec(id) {
    return {
      id, name: id === 'custom1' ? 'Wanderer' : 'Outcast', body: 'm', weapon: 'bare_hands', art: 'brawler',
      head: 'crop', torso: 'gi', lower: 'trousers', back: 'none', shoulders: 'none', arms: 'wraps',
      accent: id === 'custom1' ? '#d0142c' : '#e8c26a', cloth: '#1d1d21',
      attrs: { str: 1, end: 1, agi: 1, tec: 1 }, wins: 0, created: false
    };
  }

  function blank() {
    return { coins: 120, earned: 0, owned: { weapons: [], gear: [], styles: [] }, customs: {}, version: 1 };
  }

  /* ------------------------------------------------------------------
   * Profile store
   * ------------------------------------------------------------------ */
  let cache = null;
  const Profile = {
    KEY, BODIES, GEAR, SLOTS, SLOT_NAMES, ACCENTS, CLOTHS, WEAPON_PRICE, STYLE_PRICE, ATTRS, ATTR_MAX, CUSTOM_IDS, trainCost,

    get() {
      if (cache) return cache;
      let p = null;
      try { const raw = localStorage.getItem(KEY); p = raw ? JSON.parse(raw) : null; } catch (e) { p = null; }
      p = Object.assign(blank(), p || {});
      p.owned = Object.assign({ weapons: [], gear: [], styles: [] }, p.owned || {});
      p.customs = p.customs || {};
      cache = p;
      return p;
    },
    save(p) {
      cache = p || cache;
      try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* storage full or blocked */ }
      if (REP.Cloud) { try { REP.Cloud.onChange(KEY); } catch (e) { /* offline */ } }
      document.dispatchEvent(new CustomEvent('rep:profile'));
    },
    reload() { cache = null; return this.get(); },
    wipe() { cache = null; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },

    coins() { return this.get().coins | 0; },
    addCoins(n) { const p = this.get(); n = Math.max(0, Math.round(n)); p.coins += n; p.earned = (p.earned || 0) + n; this.save(p); return p.coins; },
    spend(n) { const p = this.get(); if (p.coins < n) return false; p.coins -= n; this.save(p); return true; },

    /* --------------------------- ownership --------------------------- */
    ownsWeapon(id) {
      if ((WEAPON_PRICE[id] || 0) === 0) return true;
      return this.get().owned.weapons.includes(id);
    },
    weaponPrice(id) {
      const base = WEAPON_PRICE[id] === undefined ? 250 : WEAPON_PRICE[id];
      // a champion's weapon you have already won in the Campaign comes at half price
      const won = REP.Storage.getUnlocks().weapons.includes(id);
      return won ? Math.round(base / 2) : base;
    },
    shopWeapons() { return Object.keys(WEAPON_PRICE).filter((id) => REP.Weapons[id]); },
    gearItem(slot, id) { return GEAR[slot].find((g) => g.id === id) || GEAR[slot][0]; },
    ownsGear(slot, id) { const g = this.gearItem(slot, id); return !g.price || this.get().owned.gear.includes(slot + ':' + id); },
    ownsStyle(id) { return REP.Arts.BASIC_STYLES.includes(id) || this.get().owned.styles.includes(id); },
    buy(kind, id, price) {
      const p = this.get();
      if (p.coins < price) return false;
      const list = kind === 'weapon' ? p.owned.weapons : kind === 'style' ? p.owned.styles : p.owned.gear;
      if (list.includes(id)) return true;
      p.coins -= price;
      list.push(id);
      this.save(p);
      return true;
    },

    /* ------------------------- custom fighters ------------------------ */
    isCustom(id) { return CUSTOM_IDS.includes(id) || id === 'preview'; },
    previewSpec: null,
    spec(id) {
      const p = this.get();
      const s = Object.assign(blankSpec(id), p.customs[id] || {});
      s.attrs = Object.assign({ str: 1, end: 1, agi: 1, tec: 1 }, s.attrs || {});
      s.id = id;
      return s;
    },
    created(id) { if (id === 'preview') return !!this.previewSpec; const s = this.get().customs[id]; return !!(s && s.created); },
    createdIds() { return CUSTOM_IDS.filter((id) => this.created(id)); },
    saveSpec(spec) {
      const p = this.get();
      p.customs[spec.id] = Object.assign({}, spec, { created: true });
      this.save(p);
      defCache.delete(spec.id);
    },
    deleteSpec(id) { const p = this.get(); delete p.customs[id]; this.save(p); defCache.delete(id); },
    train(id, attr) {
      const s = this.spec(id);
      const lv = s.attrs[attr] || 1;
      if (lv >= ATTR_MAX) return false;
      const cost = trainCost(lv);
      if (!this.spend(cost)) return false;
      s.attrs[attr] = lv + 1;
      this.saveSpec(s);
      return true;
    },
    level(spec) { const a = spec.attrs; return a.str + a.end + a.agi + a.tec - 3; },

    /** Combat modifiers for a spec (body type, training and armour). */
    mods(spec) {
      const B = BODIES[spec.body] || BODIES.m, a = spec.attrs;
      let hpG = 0, spG = 0;
      for (const slot of SLOTS) { const g = this.gearItem(slot, spec[slot]); hpG += g.hp || 0; spG += g.spd || 0; }
      return {
        dmg: B.dmg * (0.82 + (a.str - 1) * 0.03),
        hp: B.hp * (0.85 + (a.end - 1) * 0.035) * (1 + hpG),
        speed: B.speed * (0.93 + (a.agi - 1) * 0.015) * (1 + spG),
        sta: B.sta * (1.12 - (a.tec - 1) * 0.03),
        thr: 0.9 + (a.tec - 1) * 0.03,
        armour: hpG, slow: spG
      };
    },

    /** A full character definition for a custom fighter. */
    def(id) {
      const spec = id === 'preview' && this.previewSpec ? this.previewSpec : this.spec(id);
      const key = JSON.stringify(spec);
      const c = defCache.get(id);
      if (c && c.key === key) return c.def;
      const def = this.build(spec, id);
      defCache.set(id, { key, def });
      return def;
    },
    /** Build a character definition from a spec (custom fighters and Story mode's travellers). */
    build(spec, id) {
      const B = BODIES[spec.body] || BODIES.m, m = this.mods(spec);
      const wp = REP.Weapons[spec.weapon] || REP.Weapons.bare_hands;
      const art = REP.Arts.ARTS[spec.art] || REP.Arts.ARTS.brawler;
      const pip = (v) => Math.max(1, Math.min(5, Math.round(v)));
      const lv = this.level(spec);
      const def = {
        id, name: spec.name || 'Wanderer', title: lv >= 30 ? 'Master of the Road' : lv >= 18 ? 'Seasoned Fighter' : lv >= 8 ? 'Rising Student' : 'Untested Novice',
        weapon: wp.id, style: art.name, personality: 'balanced', custom: true, art: spec.art,
        bio: `A fighter of your own making. ${B.name} build, ${wp.name}, ${art.name}.`,
        stats: {
          power: pip(1 + (m.dmg - 0.8) * 9 + (wp.stats.damage - 1) * 6),
          speed: pip(1.5 + (m.speed - 0.9) * 14 + (wp.stats.speed - 1) * 8),
          reach: pip(1 + (wp.length || 30) / 22),
          defense: pip(1 + (m.hp - 0.8) * 8),
          mobility: pip(2 + B.mobility + (spec.attrs.agi - 1) * 0.3)
        },
        special: (wp.specials || []).map((k) => REP.SPECIALS[k] ? REP.SPECIALS[k].name : k).join(' · ') || 'None',
        look: Object.assign({ lineW: 5.5, head: 'plain', accessories: [] },
          { metal: '#dfe3e8', metalDark: '#4a4f58', handle: '#2a1a12', glint: '#ffffff' },
          { body: '#f2efe9', accent: spec.accent, scale: B.scale }),
        traits: (B.traits || []).slice(),
        hpMul: m.hp, dmgMul: m.dmg, speedMul: m.speed, staMul: m.sta, throwMul: m.thr,
        spec
      };
      return def;
    },

    /* ------------------------------ rewards --------------------------- */
    /**
     * Coins for a won (or lost) fight. ms: match stats from REP.Game.
     * ctx: { mode, boss, difficulty, base }.
     */
    reward(res, ms, ctx) {
      ctx = ctx || {};
      const lines = [];
      const add = (label, n) => { n = Math.round(n); if (n > 0) lines.push([label, n]); };
      const me = (ms && ms.p[0]) || {};
      if (!res.playerWon) {
        add('For the effort', 10 + Math.min(20, (me.hits || 0)));
      } else {
        add(ctx.boss ? 'Boss defeated' : 'Victory', ctx.base || (ctx.boss ? 300 : 50));
        if (res.roundWins[1] === 0) add('Flawless match', 30);
        if (ms && ms.perfect) add('Perfect round' + (ms.perfect > 1 ? ' ×' + ms.perfect : ''), 40 * ms.perfect);
        if (ms && ms.hpLeft) add('Health left', 30 * ms.hpLeft);
        if ((me.maxCombo || 0) >= 8) add(`${me.maxCombo}-hit combo`, 40); else if ((me.maxCombo || 0) >= 5) add(`${me.maxCombo}-hit combo`, 20);
        if (me.counters) add('Counter hits', Math.min(40, me.counters * 6));
        if (me.parries) add('Parries', Math.min(40, me.parries * 6));
        if (me.throws) add('Throws', Math.min(40, me.throws * 8));
        if (me.routes) add('Combo routes', Math.min(30, me.routes * 5));
        if (!me.spam) add('Clean fighting', 15);
        if (ms && ms.seconds && ms.seconds < 35 * (res.roundWins[0] || 1)) add('Swift victory', 20);
      }
      const mul = { easy: 0.75, normal: 1, hard: 1.3, brutal: 1.6 }[ctx.difficulty] || 1;
      let total = lines.reduce((t, l) => t + l[1], 0);
      if (mul !== 1 && total > 0) { const extra = Math.round(total * (mul - 1)); lines.push([`Difficulty ×${mul}`, extra]); total += extra; }
      return { total: Math.max(0, total), lines };
    },
    /** Award a reward and return the HTML summary for the result screen. */
    award(rw) {
      if (!rw || !rw.total) return '';
      this.addCoins(rw.total);
      const rows = rw.lines.map((l) => `<span>${REP.U.escapeHTML(l[0])}</span><b>${l[1] < 0 ? "−" + (-l[1]) : "+" + l[1]}</b>`).join('');
      return `<div class="coin-break">${rows}<span class="ct">Coins</span><b class="ct">+${rw.total} ◈</b></div>`;
    }
  };
  const defCache = new Map();

  /* Custom fighters join the roster lookups. */
  const C = REP.Characters;
  const baseGet = C.get.bind(C), baseExists = C.exists.bind(C), basePlayable = C.playableIds.bind(C), baseUnlocked = C.isUnlocked.bind(C);
  C.get = (id) => (Profile.isCustom(id) ? Profile.def(id) : baseGet(id));
  C.exists = (id) => (Profile.isCustom(id) ? Profile.created(id) : baseExists(id));
  C.playableIds = () => [...basePlayable(), ...Profile.createdIds()];
  C.isUnlocked = (id) => (Profile.isCustom(id) ? Profile.created(id) : baseUnlocked(id));

  REP.Profile = Profile;
})();
