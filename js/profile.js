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

  /** Looks bought at the Blacksmith, cheapest first. price 0 = owned from the start.
   *  hp / spd: armour trade-offs (fractions). */
  const GEAR = {
    hair: [
      { id: 'crop', name: 'Cropped', price: 0 },
      { id: 'topknot', name: 'Topknot', price: 0 },
      { id: 'long', name: 'Long', price: 0 },
      { id: 'shaved', name: 'Shaved', price: 0 },
      { id: 'ponytail', name: 'Ponytail', price: 6 },
      { id: 'bun', name: 'Bun', price: 8 },
      { id: 'mohawk', name: 'Mohawk', price: 14 },
      { id: 'braids', name: 'Braids', price: 18 },
      { id: 'spikes', name: 'Spiked', price: 25 },
      { id: 'wild', name: 'Wild Mane', price: 35 }
    ],
    head: [
      { id: 'none', name: 'Nothing', price: 0 },
      { id: 'headband', name: 'Headband', price: 5 },
      { id: 'bandana', name: 'Bandana', price: 10 },
      { id: 'straw', name: 'Straw Hat', price: 15 },
      { id: 'hood', name: 'Hood', price: 20 },
      { id: 'turban', name: 'Turban', price: 30 },
      { id: 'circlet', name: 'Iron Circlet', price: 45 },
      { id: 'horned', name: 'Horned Helm', price: 120, hp: 0.02 },
      { id: 'kabuto', name: 'Kabuto', price: 180, hp: 0.03 },
      { id: 'greathelm', name: 'Barred Great Helm', price: 260, hp: 0.05, spd: -0.01 },
      { id: 'crown', name: 'Fallen King\'s Crown', price: 650 },
      { id: 'demonhorns', name: 'Demon Horns', price: 900 }
    ],
    face: [
      { id: 'none', name: 'Nothing', price: 0 },
      { id: 'scar', name: 'Scar', price: 5 },
      { id: 'warpaint', name: 'War Paint', price: 12 },
      { id: 'eyepatch', name: 'Eyepatch', price: 15 },
      { id: 'veil', name: 'Cloth Veil', price: 20 },
      { id: 'menpo', name: 'Iron Menpo', price: 90 },
      { id: 'oni', name: 'Oni Mask', price: 150 },
      { id: 'kitsune', name: 'Kitsune Mask', price: 220 },
      { id: 'skull', name: 'Skull Mask', price: 320 },
      { id: 'void', name: 'Mask of the Void', price: 800 }
    ],
    torso: [
      { id: 'gi', name: 'Training Gi', price: 0 },
      { id: 'bare', name: 'Bare Chest', price: 0 },
      { id: 'tunic', name: 'Tunic', price: 8 },
      { id: 'vest', name: 'Leather Vest', price: 15, hp: 0.01 },
      { id: 'harness', name: 'Leather Harness', price: 20 },
      { id: 'robe', name: 'Monk Robe', price: 25 },
      { id: 'haori', name: 'Haori Jacket', price: 45 },
      { id: 'fur', name: 'Fur Mantle', price: 60, hp: 0.02 },
      { id: 'chain', name: 'Chainmail', price: 90, hp: 0.04, spd: -0.01 },
      { id: 'scale', name: 'Scale Armour', price: 140, hp: 0.05, spd: -0.02 },
      { id: 'lamellar', name: 'Lamellar Armour', price: 180, hp: 0.06, spd: -0.02 },
      { id: 'brigandine', name: 'Brigandine', price: 220, hp: 0.06, spd: -0.015 },
      { id: 'tabard', name: 'Knight\'s Tabard', price: 280, hp: 0.07, spd: -0.03 },
      { id: 'plate', name: 'Steel Breastplate', price: 380, hp: 0.09, spd: -0.04 },
      { id: 'dragon', name: 'Dragonscale Cuirass', price: 950, hp: 0.1, spd: -0.02 },
      { id: 'shadow', name: 'Shadowplate', price: 1300, hp: 0.08, spd: 0.01 }
    ],
    lower: [
      { id: 'trousers', name: 'Trousers', price: 0 },
      { id: 'hakama', name: 'Hakama', price: 0 },
      { id: 'shorts', name: 'Fight Shorts', price: 6 },
      { id: 'wrapped', name: 'Wrapped Legs', price: 10 },
      { id: 'kilt', name: 'Wrapped Kilt', price: 15 },
      { id: 'loincloth', name: 'Loincloth', price: 20 },
      { id: 'longrobe', name: 'Long Robe', price: 30 },
      { id: 'chain', name: 'Mail Chausses', price: 80, hp: 0.02, spd: -0.01 },
      { id: 'greaves', name: 'Greaves', price: 140, hp: 0.03, spd: -0.01 },
      { id: 'tassets', name: 'Plated Skirt', price: 220, hp: 0.05, spd: -0.02 },
      { id: 'warlord', name: 'Warlord\'s Legplate', price: 450, hp: 0.07, spd: -0.025 }
    ],
    belt: [
      { id: 'sash', name: 'Cloth Sash', price: 0 },
      { id: 'rope', name: 'Rope Belt', price: 0 },
      { id: 'leather', name: 'Leather Belt', price: 10 },
      { id: 'obi', name: 'Wide Obi', price: 20 },
      { id: 'chain', name: 'Chain Belt', price: 45 },
      { id: 'skull', name: 'Skull Buckle', price: 120 },
      { id: 'trophy', name: 'Trophy Belt', price: 250 },
      { id: 'gold', name: 'Champion\'s Belt', price: 600 }
    ],
    feet: [
      { id: 'bare', name: 'Bare Feet', price: 0 },
      { id: 'wraps', name: 'Foot Wraps', price: 0 },
      { id: 'sandals', name: 'Sandals', price: 6 },
      { id: 'tabi', name: 'Tabi', price: 12 },
      { id: 'boots', name: 'Leather Boots', price: 25 },
      { id: 'furboots', name: 'Fur Boots', price: 45 },
      { id: 'sabatons', name: 'Sabatons', price: 120, hp: 0.02, spd: -0.01 },
      { id: 'gilded', name: 'Gilded Sabatons', price: 500, hp: 0.02 }
    ],
    back: [
      { id: 'none', name: 'Nothing', price: 0 },
      { id: 'sash', name: 'Long Sash', price: 8 },
      { id: 'scarf', name: 'Battle Scarf', price: 18 },
      { id: 'cape', name: 'Cape', price: 40 },
      { id: 'cloak', name: 'Tattered Cloak', price: 55 },
      { id: 'scabbard', name: 'Back Scabbard', price: 70 },
      { id: 'shield', name: 'Round Shield', price: 110, hp: 0.02, spd: -0.01 },
      { id: 'banner', name: 'War Banner', price: 160 },
      { id: 'royal', name: 'Royal Mantle', price: 350 },
      { id: 'wings', name: 'Bone Wings', price: 1500 }
    ],
    shoulders: [
      { id: 'none', name: 'Nothing', price: 0 },
      { id: 'cloth', name: 'Cloth Mantle', price: 12 },
      { id: 'pauldron', name: 'Pauldrons', price: 70, hp: 0.03, spd: -0.01 },
      { id: 'fur', name: 'Fur Pauldrons', price: 90, hp: 0.02 },
      { id: 'spiked', name: 'Spiked Pauldrons', price: 140, hp: 0.04, spd: -0.01 },
      { id: 'sode', name: 'Sode Plates', price: 200, hp: 0.05, spd: -0.02 },
      { id: 'skull', name: 'Skull Pauldrons', price: 320, hp: 0.04 },
      { id: 'gilded', name: 'Gilded Pauldrons', price: 700, hp: 0.05 }
    ],
    arms: [
      { id: 'wraps', name: 'Hand Wraps', price: 0 },
      { id: 'none', name: 'Bare Arms', price: 0 },
      { id: 'sleeves', name: 'Sleeves', price: 8 },
      { id: 'tattoo', name: 'Tattoos', price: 20 },
      { id: 'leather', name: 'Leather Bracers', price: 30, hp: 0.01 },
      { id: 'bracers', name: 'Iron Bracers', price: 70, hp: 0.02 },
      { id: 'chain', name: 'Mail Sleeves', price: 100, hp: 0.025, spd: -0.005 },
      { id: 'gauntlets', name: 'Plate Gauntlets', price: 160, hp: 0.03, spd: -0.005 },
      { id: 'spiked', name: 'Spiked Vambraces', price: 260, hp: 0.03 }
    ],
    finish: [
      { id: 'steel', name: 'Steel', price: 0, metal: '#3a3d45', hi: '#9aa0aa', wpn: '#dfe3e8', dark: '#4a4f58' },
      { id: 'iron', name: 'Dark Iron', price: 0, metal: '#2a2b2f', hi: '#6f737a', wpn: '#a9adb3', dark: '#33363c' },
      { id: 'bronze', name: 'Bronze', price: 30, metal: '#4a3420', hi: '#c08a4a', wpn: '#d9a066', dark: '#5a3a1c' },
      { id: 'blackened', name: 'Blackened', price: 60, metal: '#18181b', hi: '#4a4a52', wpn: '#5a5c63', dark: '#1a1a1e' },
      { id: 'silver', name: 'Silver', price: 120, metal: '#50555e', hi: '#e6ebf2', wpn: '#f4f7fb', dark: '#7a818c' },
      { id: 'crimson', name: 'Crimson Lacquer', price: 200, metal: '#3a1016', hi: '#d0142c', wpn: '#ead2d6', dark: '#6a1020' },
      { id: 'jade', name: 'Jade', price: 250, metal: '#16352c', hi: '#58c7a0', wpn: '#c8f0e0', dark: '#1e5a48' },
      { id: 'gold', name: 'Gold', price: 400, metal: '#4a3a14', hi: '#e8c26a', wpn: '#f2d58a', dark: '#7a5a1a' }
    ],
    aura: [
      { id: 'none', name: 'Nothing', price: 0 },
      { id: 'embers', name: 'Embers', price: 250 },
      { id: 'frost', name: 'Frost', price: 300 },
      { id: 'petals', name: 'Falling Petals', price: 350 },
      { id: 'sparks', name: 'Lightning', price: 450 },
      { id: 'shadow', name: 'Shadow', price: 600 },
      { id: 'blood', name: 'Blood Mist', price: 750 },
      { id: 'gold', name: 'Golden Motes', price: 1000 },
      { id: 'void', name: 'The Void', price: 1500 }
    ]
  };
  const SLOTS = ['hair', 'head', 'face', 'torso', 'shoulders', 'arms', 'belt', 'lower', 'feet', 'back', 'finish', 'aura'];
  const SLOT_NAMES = { hair: 'Hair', head: 'Headwear', face: 'Face', torso: 'Torso', lower: 'Legs', belt: 'Belt', feet: 'Feet', back: 'Back', shoulders: 'Shoulders', arms: 'Arms', finish: 'Metal', aura: 'Aura' };
  /** Free colour choices in the creator. */
  const ACCENTS = ['#d0142c', '#ff5a1f', '#e06a2a', '#e8c26a', '#c8e04a', '#2fd3a0', '#58c7c0', '#7ad8ff', '#4a7fd0', '#6b4cff', '#8a6cc0', '#c05cff', '#ec4f97', '#ff8ad0', '#f2efe9', '#9aa0aa'];
  const CLOTHS = ['#1d1d21', '#2a1e18', '#3a2414', '#1b2233', '#142a3a', '#26301f', '#1e3a2a', '#2e1a26', '#3a1418', '#2a1838', '#3a3a40', '#4a4438'];
  const HAIR_COLORS = ['#141216', '#3a2618', '#5a2014', '#a8884a', '#8a8a90', '#e6e2da', '#8a1020', '#1e3a6a', '#1e4a2a', '#4a2a6a'];
  const EYE_COLORS = ['#f2efe9', '#ff3048', '#ffd27a', '#ff8a3a', '#8fe3ff', '#6affb0', '#c08aff', '#ff8ad0', '#6b4cff'];
  const SKINS = ['#141417', '#1c1a1a', '#2a1c14', '#30241a', '#2a2828', '#161a22'];
  const COLOR_KEYS = { accent: ACCENTS, trim: ACCENTS, cloth: CLOTHS, hairColor: HAIR_COLORS, eyes: EYE_COLORS, skin: SKINS };

  /** Weapon prices at the Blacksmith. Fists and a staff are free;
   *  legendary weapons cost a fortune. */
  const WEAPON_PRICE = {
    bare_hands: 0, bo_staff: 0,
    // common steel
    sai: 25, tonfa: 25, jian: 30, war_club: 30, cane_sword: 35, dao: 40, trident: 50, nodachi: 60,
    // champions' weapons (half price once won in the Campaign)
    spear: 60, twin_daggers: 70, axe: 70, cleaver: 70, gauntlets: 75, katana: 80, rapier: 80, sickles: 80, war_fans: 80,
    whip: 85, flail: 90, mace: 90, glaive: 95, warhammer: 100, longsword: 100, halberd: 105, scythe: 110, greatsword: 110, kusarigama: 120,
    // premium
    meteor_hammer: 160, khopesh: 180, tekko_claws: 200, naginata: 230, zweihander: 280, claymore: 300, executioner: 340, guandao: 390, twin_katanas: 450,
    // legendary
    ryujin: 500, stormcaller: 750, soulreaver: 950, thunder_maul: 1200, dawnblade: 1450, oblivion: 1700, godslayer: 2000
  };
  /** How rare a price makes an item (shown on shop cards). */
  const rarity = (price) => (price >= 500 ? 'Legendary' : price > 200 ? 'Epic' : price > 60 ? 'Rare' : price > 20 ? 'Fine' : price > 0 ? 'Common' : 'Starter');
  const STYLE_PRICE = 40;
  const CHI_PRICE = 80;
  /** Attributes trained at the Dojo: 1..10 each. */
  const ATTRS = {
    str: { name: 'Strength', desc: 'Damage of every strike and throw.' },
    end: { name: 'Endurance', desc: 'Maximum health.' },
    agi: { name: 'Agility', desc: 'Walking, dashing and jumping speed.' },
    tec: { name: 'Technique', desc: 'Stamina efficiency and throw power.' }
  };
  const ATTR_MAX = 10;
  const trainCost = (lv) => 3 + lv * 2;

  const CUSTOM_IDS = ['custom1', 'custom2'];

  /** Defaults for every look field (fighters made before the wardrobe grew get these). */
  const LOOK_DEFAULTS = {
    body: 'm', hair: 'crop', head: 'none', face: 'none', torso: 'gi', lower: 'trousers', belt: 'sash', feet: 'bare',
    back: 'none', shoulders: 'none', arms: 'wraps', finish: 'steel', aura: 'none',
    accent: '#d0142c', trim: null, cloth: '#1d1d21', hairColor: '#141216', eyes: '#f2efe9', skin: '#141417'
  };
  const HAIRS = ['crop', 'topknot', 'long'];
  /** Old saves kept hair and hats in one "head" slot, and the Oni mask there too. */
  function upgradeSpec(s) {
    if (!s || s.hair) return s;
    s = Object.assign({}, s);
    if (HAIRS.includes(s.head)) { s.hair = s.head; s.head = 'none'; }
    else { s.hair = 'crop'; if (s.head === 'mask') { s.face = 'oni'; s.head = 'none'; } }
    return s;
  }
  /** A complete look: missing fields filled in, unknown items replaced. */
  function normalize(spec) {
    const s = Object.assign({}, LOOK_DEFAULTS, upgradeSpec(spec) || {});
    for (const slot of SLOTS) if (!GEAR[slot].some((g) => g.id === s[slot])) s[slot] = GEAR[slot][0].id;
    if (!s.trim) s.trim = s.accent;
    return s;
  }

  function blankSpec(id) {
    return Object.assign({}, LOOK_DEFAULTS, {
      id, name: id === 'custom1' ? 'Wanderer' : 'Outcast', weapon: 'bare_hands', art: 'brawler',
      accent: id === 'custom1' ? '#d0142c' : '#e8c26a',
      attrs: { str: 1, end: 1, agi: 1, tec: 1 }, wins: 0, created: false
    });
  }

  const VERSION = 2;
  function blank() {
    return { coins: 20, earned: 0, owned: { weapons: [], gear: [], styles: [] }, customs: {}, version: VERSION };
  }

  /* ------------------------------------------------------------------
   * Profile store
   * ------------------------------------------------------------------ */
  let cache = null;
  const Profile = {
    KEY, BODIES, GEAR, SLOTS, SLOT_NAMES, ACCENTS, CLOTHS, HAIR_COLORS, EYE_COLORS, SKINS, COLOR_KEYS, WEAPON_PRICE, STYLE_PRICE, CHI_PRICE,
    ATTRS, ATTR_MAX, CUSTOM_IDS, trainCost, rarity, normalize, LOOK_DEFAULTS,

    get() {
      if (cache) return cache;
      let p = null;
      try { const raw = localStorage.getItem(KEY); p = raw ? JSON.parse(raw) : null; } catch (e) { p = null; }
      const old = p && (p.version || 1) < VERSION;
      p = Object.assign(blank(), p || {});
      p.owned = Object.assign({ weapons: [], gear: [], styles: [] }, p.owned || {});
      p.customs = p.customs || {};
      if (old) {
        // the economy was rescaled (wins pay a few coins now): savings shrink to match
        p.coins = Math.round((p.coins || 0) / 10);
        p.owned.gear = p.owned.gear.map((g) => (g === 'head:mask' ? 'face:oni' : g));
        for (const id in p.customs) p.customs[id] = upgradeSpec(p.customs[id]);
        p.version = VERSION;
        try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
      }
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
    /** Weapons for sale, the most expensive first. */
    shopWeapons() { return Object.keys(WEAPON_PRICE).filter((id) => REP.Weapons[id]).sort((a, b) => WEAPON_PRICE[b] - WEAPON_PRICE[a]); },
    /** A slot's items, the most expensive first. */
    shopGear(slot) { return GEAR[slot].slice().sort((a, b) => b.price - a.price); },
    finishOf(spec) { return this.gearItem('finish', spec.finish); },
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
      const s = Object.assign(blankSpec(id), upgradeSpec(p.customs[id]) || {});
      for (const slot of SLOTS) if (!GEAR[slot].some((g) => g.id === s[slot])) s[slot] = GEAR[slot][0].id;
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
      spec = normalize(spec);
      const fin = this.finishOf(spec);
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
          { metal: fin.wpn, metalDark: fin.dark, handle: '#2a1a12', glint: '#ffffff' },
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
      if (!res.playerWon) return { total: 0, lines, note: 'Losses pay nothing.' };
      const me = (ms && ms.p[0]) || {};
      // an ordinary win pays 2 to 5 coins, by how well it was fought
      const cap = ctx.difficulty === 'easy' ? 3 : 5;
      let total = 0;
      const add = (label, n) => { n = Math.min(n, cap - total); if (n > 0) { lines.push([label, n]); total += n; } };
      add('Victory', 2);
      if (res.roundWins[1] === 0) add('Flawless match', 1);
      const skill = ((me.maxCombo || 0) >= 5 ? 1 : 0) + (me.counters || 0) + (me.parries || 0) + (me.throws || 0) + (me.routes || 0);
      if (skill >= 3 && !me.spam) add('Skilful fighting', 1);
      if (ms && ms.perfect) add('Perfect round', 1);
      else if (ctx.difficulty === 'hard' || ctx.difficulty === 'brutal') add('Hard fight', 1);
      if (ctx.mul > 1) { const extra = total * (ctx.mul - 1); lines.push([ctx.mulLabel || `Champion ×${ctx.mul}`, extra]); total += extra; }
      if (ctx.bonus) { lines.push([ctx.bonusLabel || 'Boss defeated', ctx.bonus]); total += ctx.bonus; }
      return { total, lines };
    },
    /** Award a reward and return the HTML summary for the result screen. */
    award(rw) {
      if (rw && !rw.total && rw.note) return `<div class="coin-break"><span>${REP.U.escapeHTML(rw.note)}</span><b>0 ◈</b></div>`;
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
