/* REPERCUSSION — fighter roster.
 *
 * STARTERS  are playable from the first launch.
 * CHAMPIONS are the twenty fighters Vharzun, The Collector, keeps in his
 *           vault. Each one defeated in the campaign is permanently unlocked
 *           along with their weapon.
 * BOSS      is Vharzun himself — always the final fight of a campaign.
 *
 * stats are 1–5 ratings shown in the collection (power, speed, reach,
 * defense, mobility). `look` drives the stick-figure renderer.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const CRIMSON = '#d0142c', GOLD = '#e8c26a', ASH = '#8d8a86', STEEL = '#9aa0a8';
  const METAL = { metal: '#e9edf2', metalDark: '#6f7680', handle: '#2a1416', glint: '#ffffff' };
  const IRON = { metal: '#9aa0a8', metalDark: '#3d4148', handle: '#3b2a1c', glint: '#dfe4ea' };
  const BRASS = { metal: '#e8c26a', metalDark: '#7a5a22', handle: '#2a1a10', glint: '#fff3cf' };

  function look(o, metals) { return Object.assign({ lineW: 5.5, scale: 1, head: 'plain', accessories: [] }, metals || METAL, o); }

  const STARTERS = {
    duelist: {
      id: 'duelist', name: 'The Duelist', title: 'Edge of the Last Breath',
      weapon: 'katana', style: 'Precision', personality: 'balanced',
      bio: 'A wandering swordsman who answers every insult with a single, perfect cut.',
      stats: { power: 3, speed: 5, reach: 3, defense: 3, mobility: 5 },
      special: 'Iaido Rush — a lunging draw-cut that closes distance in a blink.',
      look: look({ body: '#f2efe9', accent: '#e0182e', accessories: ['topknot', 'scarf'] }, { metal: '#eef1f5', metalDark: '#5a0d18', handle: '#2a0a10', glint: '#ffffff' }),
      traits: []
    },
    warden: {
      id: 'warden', name: 'The Warden', title: 'Keeper of the Iron Gate',
      weapon: 'warhammer', style: 'Power', personality: 'defensive',
      bio: 'A gaoler who outlived the prison. Swings slow, and only once is ever needed.',
      stats: { power: 5, speed: 2, reach: 4, defense: 5, mobility: 2 },
      special: 'Gatebreaker — an overhead smash that shatters guards and shakes the ground.',
      look: look({ body: '#c9c4ba', accent: '#4a7fd0', lineW: 7, scale: 1.1, head: 'helm', accessories: ['pauldron', 'belt'] }, { metal: '#8fa6c8', metalDark: '#2a3b5c', handle: '#1d1712', glint: '#e0ecff' }),
      traits: ['heavyweight']
    }
  };

  const CHAMPIONS = {
    seraph: {
      id: 'seraph', name: 'Seraph Vale', title: 'The Red Psalm',
      weapon: 'twin_daggers', style: 'Flurry', personality: 'aggressive',
      bio: 'A choir-girl turned cutthroat who hums hymns between strikes.',
      stats: { power: 2, speed: 5, reach: 1, defense: 2, mobility: 5 },
      special: 'Whirlwind — a spinning frenzy of steel that hits on every side.',
      look: look({ body: '#f2efe9', accent: '#d0102e', lineW: 5, scale: 0.95, accessories: ['hood', 'scarf'] }, { metal: '#eef1f5', metalDark: '#5a0d18', handle: '#1a0a0c', glint: '#ffffff' })
    },
    grimm: {
      id: 'grimm', name: 'Grimm Halloway', title: 'The Last Harvest',
      weapon: 'scythe', style: 'Reaper', personality: 'tactical',
      bio: 'A gravedigger who decided the dead were being delivered too slowly.',
      stats: { power: 4, speed: 2, reach: 5, defense: 3, mobility: 3 },
      special: 'The Harvest — a reaping arc wide enough to take everything in front and behind.',
      look: look({ body: '#bdb8ae', accent: '#8a6cc0', cloak: '#2a2828', accessories: ['hood', 'cloak'] }, { metal: '#cbc6d8', metalDark: '#3a2f4a', handle: '#2a2026', glint: '#f2ecff' })
    },
    bertha: {
      id: 'bertha', name: 'Bertha Krag', title: 'The Iron Matron',
      weapon: 'greatsword', style: 'Juggernaut', personality: 'balanced',
      bio: 'Raised nine sons and buried four warlords. Nothing frightens her any more.',
      stats: { power: 5, speed: 2, reach: 4, defense: 4, mobility: 2 },
      special: 'Executioner — an armored overhead cleave that cannot be interrupted.',
      look: look({ body: '#e6ded0', accent: '#e0a03a', lineW: 6.5, scale: 1.08, accessories: ['braids', 'pauldron', 'belt'] }, { metal: '#dcd6c8', metalDark: '#7a5420', handle: '#2a1a10', glint: '#fff3cf' }),
      traits: ['heavyweight']
    },
    lotus: {
      id: 'lotus', name: 'Lotus', title: 'Still Water',
      weapon: 'bo_staff', style: 'Flow', personality: 'defensive',
      bio: 'A temple guardian who has not spoken since her vow. Her staff speaks plainly enough.',
      stats: { power: 2, speed: 5, reach: 4, defense: 4, mobility: 4 },
      special: 'Rising Current — a lunging strike that launches foes skyward.',
      look: look({ body: '#f2efe9', accent: '#ec4f97', lineW: 5, accessories: ['bun', 'sash'] }, { metal: '#e8c26a', metalDark: '#7a5a22', handle: '#3a2416', glint: '#fff3cf' })
    },
    rook: {
      id: 'rook', name: 'Rook Adebayo', title: 'The Tower',
      weapon: 'spear', style: 'Phalanx', personality: 'defensive',
      bio: 'The last soldier of a legion that held a pass for forty days. Still holding.',
      stats: { power: 3, speed: 3, reach: 5, defense: 4, mobility: 3 },
      special: 'Impaling Lunge — a full-body thrust from beyond most weapons\' reach.',
      look: look({ body: '#d9d4cb', accent: '#3a78e0', lineW: 6, scale: 1.05, head: 'crested', accessories: ['pauldron'] }, { metal: '#e9edf2', metalDark: '#7a5a22', handle: '#3b2a1c', glint: '#ffffff' })
    },
    corvin: {
      id: 'corvin', name: 'Corvin Ash', title: 'The Plague Fencer',
      weapon: 'rapier', style: 'Fencing', personality: 'tactical',
      bio: 'A doctor who found the cure for most ailments was a well-placed point.',
      stats: { power: 2, speed: 5, reach: 4, defense: 2, mobility: 4 },
      special: 'Thousand Needles — a blurring lunge of thrusts.',
      look: look({ body: '#c9c4ba', accent: '#6cc24a', head: 'beak', accessories: ['hat', 'cloak'], cloak: '#1d1b1b' }, { metal: '#e9edf2', metalDark: '#3d5a33', handle: '#1a1a14', glint: '#ffffff' })
    },
    magda: {
      id: 'magda', name: 'Magda Thorn', title: 'The Iron Rose',
      weapon: 'flail', style: 'Momentum', personality: 'aggressive',
      bio: 'A noble\'s daughter who traded the ballroom for the pit and never looked back.',
      stats: { power: 4, speed: 3, reach: 4, defense: 2, mobility: 3 },
      special: 'Orbit — the flail circles her, catching anyone foolish enough to close in.',
      look: look({ body: '#f2efe9', accent: '#e2384b', accessories: ['longhair', 'belt'] }, { metal: '#a4a9b2', metalDark: '#3d4148', handle: '#2a1014', glint: '#dfe4ea' })
    },
    brutus: {
      id: 'brutus', name: 'Brutus Kael', title: 'The Knuckle',
      weapon: 'gauntlets', style: 'Brawler', personality: 'aggressive',
      bio: 'Undefeated in four hundred bare-knuckle bouts. Then someone gave him gauntlets.',
      stats: { power: 5, speed: 4, reach: 1, defense: 3, mobility: 3 },
      special: 'Skybreaker Uppercut — a rising blow that sends opponents into the rafters.',
      look: look({ body: '#d9d4cb', accent: '#f08a24', lineW: 7.5, scale: 1.12, accessories: ['mohawk', 'belt'] }, { metal: '#5f646e', metalDark: '#2a2c31', handle: '#3b2a1c', glint: '#dfe4ea' }),
      traits: ['heavyweight']
    },
    nyx: {
      id: 'nyx', name: 'Nyx', title: 'The Quiet Crescent',
      weapon: 'sickles', style: 'Assassin', personality: 'tactical',
      bio: 'Nobody has seen her face. Nobody who has is still talking.',
      stats: { power: 3, speed: 5, reach: 2, defense: 2, mobility: 5 },
      special: 'Whirlwind — hooked blades spinning in a crescent storm.',
      look: look({ body: '#bdb8ae', accent: '#9346ff', lineW: 5, scale: 0.96, accessories: ['mask', 'scarf'] }, { metal: '#dcdfe8', metalDark: '#3a2a5a', handle: '#120d1a', glint: '#ffffff' })
    },
    jack: {
      id: 'jack', name: 'Hollow Jack', title: 'The Sackcloth Man',
      weapon: 'axe', style: 'Berserker', personality: 'aggressive',
      bio: 'Something wearing a sack and a smile. It laughs when it is hit.',
      stats: { power: 4, speed: 3, reach: 3, defense: 3, mobility: 3 },
      special: 'Berserk Cleave — an armored lunge that splits guards and skulls alike.',
      look: look({ body: '#cfc6b4', accent: '#ff8a2a', head: 'sack', accessories: ['belt'] }, { metal: '#a8a196', metalDark: '#4a3a2a', handle: '#3b2a1c', glint: '#e8e0d0' })
    },
    tessaly: {
      id: 'tessaly', name: 'Tessaly Rune', title: 'The Glaivedancer',
      weapon: 'glaive', style: 'Dance', personality: 'tactical',
      bio: 'A court dancer whose last performance ended with the court.',
      stats: { power: 3, speed: 4, reach: 5, defense: 2, mobility: 4 },
      special: 'Impaling Lunge — a spinning glaive thrust from long range.',
      look: look({ body: '#f2efe9', accent: '#d24fe0', lineW: 5, accessories: ['veil', 'sash'] }, BRASS)
    },
    ox: {
      id: 'ox', name: 'Ox Morrow', title: 'The Mountain',
      weapon: 'mace', style: 'Siege', personality: 'defensive',
      bio: 'Once carried a city gate twelve miles on a bet. The other man paid in teeth.',
      stats: { power: 5, speed: 1, reach: 3, defense: 5, mobility: 1 },
      special: 'Gatebreaker — an armored crush that breaks any guard.',
      look: look({ body: '#c9c4ba', accent: '#5aa83a', lineW: 8, scale: 1.18, head: 'horned', accessories: ['belt', 'pauldron'] }, { metal: '#8c968a', metalDark: '#2f3a28', handle: '#2a1f14', glint: '#dfeadc' }),
      traits: ['heavyweight']
    },
    vesper: {
      id: 'vesper', name: 'Vesper Lune', title: 'The Lash',
      weapon: 'whip', style: 'Control', personality: 'tactical',
      bio: 'A ringmistress who keeps her lions in line and her rivals at a distance.',
      stats: { power: 2, speed: 4, reach: 5, defense: 2, mobility: 4 },
      special: 'Orbit — a cracking circle of leather that keeps every foe at bay.',
      look: look({ body: '#f2efe9', accent: '#ff2a44', accessories: ['hat', 'longhair'] }, { metal: '#e8c26a', metalDark: '#7a5a22', handle: '#2a1416', glint: '#fff3cf' })
    },
    ember: {
      id: 'ember', name: 'Brother Ember', title: 'The Lantern Monk',
      weapon: 'tonfa', style: 'Discipline', personality: 'balanced',
      bio: 'Keeps the flame of a burned monastery alive. Keeps his temper less well.',
      stats: { power: 3, speed: 4, reach: 2, defense: 4, mobility: 4 },
      special: 'Skybreaker — a rising tonfa strike that launches.',
      look: look({ body: '#e6ded0', accent: '#ff8a1e', lineW: 6, accessories: ['beads', 'sash'] }, { metal: '#e8c26a', metalDark: '#7a3a12', handle: '#5a2a10', glint: '#fff3cf' })
    },
    silas: {
      id: 'silas', name: 'Silas Crane', title: 'The Gentleman',
      weapon: 'cane_sword', style: 'Etiquette', personality: 'balanced',
      bio: 'Impeccably dressed, impossibly polite, and never once on the losing side of a duel.',
      stats: { power: 3, speed: 4, reach: 3, defense: 3, mobility: 4 },
      special: 'Thousand Needles — a courteous flurry of perfectly placed thrusts.',
      look: look({ body: '#f2efe9', accent: '#5f86e0', accessories: ['tophat'] }, { metal: '#eef1f5', metalDark: '#7a5a22', handle: '#141018', glint: '#ffffff' })
    },
    juno: {
      id: 'juno', name: 'Juno Pike', title: 'The Breach',
      weapon: 'halberd', style: 'Vanguard', personality: 'aggressive',
      bio: 'First through every wall she has ever been sent at.',
      stats: { power: 4, speed: 2, reach: 5, defense: 4, mobility: 2 },
      special: 'Impaling Lunge — a guard-breaking charge with axe, hook and spike.',
      look: look({ body: '#d9d4cb', accent: '#62aef0', lineW: 6.5, scale: 1.04, head: 'helm', accessories: ['pauldron', 'longhair'] }, { metal: '#b4c0d0', metalDark: '#41546e', handle: '#2a2018', glint: '#eaf4ff' })
    },
    mara: {
      id: 'mara', name: 'Mara Venn', title: 'The Silk Tempest',
      weapon: 'war_fans', style: 'Tempest', personality: 'balanced',
      bio: 'A courtesan-spy who brought two fans to a sword fight. The swords lost.',
      stats: { power: 2, speed: 5, reach: 2, defense: 3, mobility: 5 },
      special: 'Whirlwind — a twirling storm of razor silk.',
      look: look({ body: '#f2efe9', accent: '#9a62f0', lineW: 5, scale: 0.97, accessories: ['hairpin', 'sash'] }, { metal: '#e8c26a', metalDark: '#3a2460', handle: '#1a1024', glint: '#fff3cf' })
    },
    dregg: {
      id: 'dregg', name: 'Dregg', title: 'The Butcher',
      weapon: 'cleaver', style: 'Carnage', personality: 'aggressive',
      bio: 'Ran the worst tavern kitchen in the lower city. Nobody ever complained twice.',
      stats: { power: 5, speed: 3, reach: 2, defense: 3, mobility: 2 },
      special: 'Berserk Cleave — a lunging chop that opens bleeding wounds.',
      look: look({ body: '#cfc6b4', accent: '#c2141e', lineW: 7, scale: 1.1, accessories: ['bald', 'apron'] }, { metal: '#b8bcc4', metalDark: '#3d4148', handle: '#3b2a1c', glint: '#eef2f6' }),
      traits: ['heavyweight']
    },
    aldric: {
      id: 'aldric', name: 'Sir Aldric Grey', title: 'The Ashen Knight',
      weapon: 'longsword', style: 'Chivalry', personality: 'defensive',
      bio: 'The last knight of a burned order, still keeping vows to masters who are ash.',
      stats: { power: 4, speed: 3, reach: 3, defense: 5, mobility: 2 },
      special: 'Executioner — an armored, unstoppable overhead strike.',
      look: look({ body: '#bdb8ae', accent: '#6f8fb8', lineW: 6.5, scale: 1.06, head: 'crested', accessories: ['cloak', 'pauldron'], cloak: '#3a3636' }, { metal: '#e3e6ea', metalDark: '#55606e', handle: '#1d1a18', glint: '#ffffff' })
    },
    wick: {
      id: 'wick', name: 'Wick', title: 'The Chain Sickle',
      weapon: 'kusarigama', style: 'Trapper', personality: 'tactical',
      bio: 'A smuggler\'s child raised in the rigging. Catches people the way sailors catch rope.',
      stats: { power: 3, speed: 4, reach: 5, defense: 2, mobility: 4 },
      special: 'Orbit — the weighted chain whirls in a wide, punishing circle.',
      look: look({ body: '#f2efe9', accent: '#2fd3a0', lineW: 5, accessories: ['bandana', 'scarf'] }, { metal: '#b4b9c0', metalDark: '#2c3a36', handle: '#2a2018', glint: '#eef6f2' })
    }
  };

  const BOSS = {
    vharzun: {
      id: 'vharzun', name: 'Vharzun', title: 'The Collector',
      weapon: 'reliquary', style: 'Dominion', personality: 'tactical',
      bio: 'An immortal who collects the greatest fighters of every age — and keeps them. You are next on his list.',
      stats: { power: 5, speed: 4, reach: 5, defense: 5, mobility: 3 },
      special: 'The Collection — lifesteal, super armor and a guard that barely bends.',
      look: look({ body: '#ece6dc', accent: CRIMSON, lineW: 7, scale: 1.24, head: 'horned', accessories: ['crown', 'cloak', 'pauldron'], cloak: '#6a0414' }, { metal: '#d8dde4', metalDark: '#2a2c31', handle: '#140608', glint: '#ffffff' }),
      traits: ['heavyweight', 'collector'],
      boss: true
    }
  };

  const ALL = Object.assign({}, STARTERS, CHAMPIONS, BOSS);

  const Characters = {
    STARTERS, CHAMPIONS, BOSS, all: ALL,
    starterIds: Object.keys(STARTERS),
    championIds: Object.keys(CHAMPIONS),
    bossId: 'vharzun',
    get(id) { return ALL[id] || STARTERS.duelist; },
    exists(id) { return !!ALL[id]; },
    /** Ids the player may pick: starters + permanently unlocked champions (+ Vharzun once beaten). */
    playableIds() {
      const u = REP.Storage.getUnlocks().characters;
      return [...this.starterIds, ...this.championIds.filter((id) => u.includes(id)), ...(u.includes('vharzun') ? ['vharzun'] : [])];
    },
    isUnlocked(id) {
      return this.starterIds.includes(id) || REP.Storage.getUnlocks().characters.includes(id);
    }
  };

  REP.Characters = Characters;
})();
