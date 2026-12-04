/* REPERCUSSION — Story mode: the journey across the world to Vharzun.
 *
 * Four chapters (the Middle Kingdom, the Iron West, the Sun Kingdoms and
 * the Collector's Hell), five stages each, eight fights per stage. The
 * first seven fights of a stage are travelling fighters (generated from a
 * fixed seed, so they never change); the eighth is one of the twenty
 * champions. Each stage is a checkpoint: lose any fight and the stage
 * starts again from its first fight. Stage 21 is Vharzun, far stronger
 * than in the Campaign.
 *
 * Chapter three is mystical: the player learns chi, and its five
 * champions wield chi powers of their own (js/chi.js).
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const FIGHTS_PER_STAGE = 8;

  const CHAPTERS = [
    { id: 'asia', name: 'The Middle Kingdom', num: 'I', map: 'asia', arenas: ['shrine', 'rooftop', 'pass'],
      weapons: ['katana', 'nodachi', 'bo_staff', 'spear', 'twin_daggers', 'sai', 'jian', 'dao', 'tonfa', 'war_fans', 'kusarigama', 'bare_hands', 'glaive'],
      names: ['Bao', 'Jin', 'Haru', 'Ren', 'Kaito', 'Mei', 'Shen', 'Lian', 'Tao', 'Yuki', 'Kenji', 'Sora', 'Hana', 'Wei', 'Daichi', 'Ming', 'Ryo', 'Akira', 'Fei', 'Lin'],
      roles: ['Bandit', 'Ronin', 'Temple Guard', 'Monk', 'Wanderer', 'Mercenary', 'Disciple'],
      stages: [
        { name: 'Western Regions', at: [0.13, 0.36], champion: 'wick', arenas: ['dunes', 'silkroad'] },
        { name: 'Qin', at: [0.4, 0.52], champion: 'mara', arenas: ['greatwall', 'terracotta'] },
        { name: 'Shu', at: [0.3, 0.66], champion: 'brutus', arenas: ['bamboo', 'terraces'] },
        { name: 'Zhou', at: [0.56, 0.5], champion: 'ember', arenas: ['palace', 'rooftop'] },
        { name: 'Islands of the East', at: [0.91, 0.52], champion: 'ox', arenas: ['harbour', 'shrine'] }
      ] },
    { id: 'europe', name: 'The Iron West', num: 'II', map: 'europe', arenas: ['hall', 'fortress', 'pass'],
      weapons: ['longsword', 'greatsword', 'rapier', 'cane_sword', 'halberd', 'axe', 'mace', 'flail', 'war_club', 'spear', 'cleaver', 'bare_hands'],
      names: ['Gunther', 'Brann', 'Elric', 'Mathilde', 'Rolf', 'Isolde', 'Pierre', 'Luca', 'Sven', 'Aldo', 'Greta', 'Conrad', 'Ilse', 'Marco', 'Bjorn', 'Agnes', 'Henrik', 'Dario', 'Ottilie', 'Ewan'],
      roles: ['Knight', 'Sellsword', 'Duellist', 'Huscarl', 'Landsknecht', 'Highwayman', 'Squire'],
      stages: [
        { name: 'The Paris Ateliers', at: [0.3, 0.55], champion: 'silas', arenas: ['ateliers', 'cathedral'] },
        { name: 'Court of Blades', at: [0.44, 0.7], champion: 'corvin', arenas: ['colosseum', 'hall'] },
        { name: 'The Northern Fjords', at: [0.52, 0.2], champion: 'jack', arenas: ['fjord', 'snowfield'] },
        { name: 'The Black Forest', at: [0.55, 0.47], champion: 'bertha', arenas: ['blackforest', 'stones'] },
        { name: 'The Ashen Citadel', at: [0.75, 0.42], champion: 'aldric', arenas: ['village', 'fortress'] }
      ] },
    { id: 'africa', name: 'The Sun Kingdoms', num: 'III', map: 'africa', mystical: true, arenas: ['pass', 'shrine', 'fortress'],
      weapons: ['spear', 'trident', 'bo_staff', 'axe', 'cleaver', 'war_club', 'twin_daggers', 'whip', 'bare_hands', 'glaive', 'sickles'],
      names: ['Kofi', 'Amara', 'Jabari', 'Zuri', 'Tunde', 'Nia', 'Bakari', 'Ayo', 'Kwame', 'Imani', 'Sekou', 'Femi', 'Zola', 'Chike', 'Asha', 'Kato', 'Adisa', 'Nkosi', 'Ife', 'Musa'],
      roles: ['Mystic', 'Warrior', 'Hunter', 'Guardian', 'Sun Priest', 'Shaman', 'Raider'],
      stages: [
        { name: 'The Gold Coast', at: [0.22, 0.42], champion: 'rook', arenas: ['goldcoast', 'kraal'] },
        { name: 'The River of Kings', at: [0.58, 0.2], champion: 'vesper', arenas: ['nile', 'karnak'] },
        { name: 'The Great Savanna', at: [0.6, 0.55], champion: 'magda', arenas: ['savanna', 'baobabs'] },
        { name: 'The Sky Plateau', at: [0.78, 0.4], champion: 'tessaly', arenas: ['plateau', 'falls'] },
        { name: 'The Temple of the Sun', at: [0.55, 0.8], champion: 'lotus', arenas: ['pass', 'suntemple'] }
      ] },
    { id: 'hell', name: 'The Collector\'s Hell', num: 'IV', map: 'hell', arenas: ['vault', 'hall', 'fortress'],
      weapons: ['scythe', 'flail', 'whip', 'sickles', 'cleaver', 'mace', 'greatsword', 'halberd', 'kusarigama', 'gauntlets', 'axe'],
      names: ['Husk', 'Cinder', 'Gallow', 'Wretch', 'Ghoul', 'Brimstone', 'Hollow', 'Revenant', 'Scorch', 'Grave', 'Sorrow', 'Shade', 'Mourn', 'Thorn', 'Blight', 'Vex', 'Rot', 'Pyre', 'Ash', 'Murk'],
      roles: ['Damned', 'Wraith', 'Fiend', 'Ghoul', 'Hellknight', 'Hound of the Vault', 'Lost Soul'],
      stages: [
        { name: 'The Gate of Chains', at: [0.15, 0.7], champion: 'dregg', arenas: ['hellgate', 'chainbridge'] },
        { name: 'The Choir of Ash', at: [0.32, 0.45], champion: 'seraph', arenas: ['ashchoir', 'bonefield'] },
        { name: 'The Shadow Pits', at: [0.5, 0.7], champion: 'nyx', arenas: ['shadowpit', 'cages'] },
        { name: 'The Pike Wall', at: [0.66, 0.42], champion: 'juno', arenas: ['pikewall', 'lavariver'] },
        { name: 'The Last Harvest', at: [0.8, 0.66], champion: 'grimm', arenas: ['harvest', 'ossuary'] }
      ],
      final: { name: 'The Throne of Vharzun', at: [0.84, 0.2], arenas: ['vault', 'vault'] } }
  ];
  const STAGES = [];
  CHAPTERS.forEach((ch, ci) => ch.stages.forEach((st, si) => STAGES.push(Object.assign({ chapter: ci, index: STAGES.length, local: si }, st))));
  STAGES.push(Object.assign({ chapter: 3, index: 20, local: 5, boss: true, champion: 'vharzun' }, CHAPTERS[3].final));
  const LAST = STAGES.length - 1;

  /** Chi powers of the chapter-three champions. */
  const CHAMPION_CHI = { rook: 'boulders', vesper: 'gale', magda: 'meteors', tessaly: 'twin', lotus: 'lotus' };

  /* ------------------------------------------------------------------
   * Seeded generation of the travelling fighters (fixed forever).
   * ------------------------------------------------------------------ */
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

  const npcCache = new Map();
  function npcDef(id) {
    if (npcCache.has(id)) return npcCache.get(id);
    const [, gs, fs] = id.split(':');
    const g = Math.max(0, Math.min(19, +gs || 0)), fi = Math.max(0, Math.min(6, +fs || 0));
    const st = STAGES[g], ch = CHAPTERS[st.chapter];
    const r = rng(9157 + g * 131 + fi * 17);
    const P = REP.Profile, G = P.GEAR;
    const body = pick(r, ['s', 'm', 'm', 'l']);
    const weapon = pick(r, ch.weapons);
    const styles = REP.Arts.stylesFor(weapon, body);
    const art = styles.length ? pick(r, styles) : 'brawler';
    // they grow stronger stage by stage, and a little through each stage
    const lv = 1 + g * 0.42 + fi * 0.07;
    const attr = () => Math.max(1, Math.min(10, Math.round(lv + (r() - 0.5) * 2)));
    const gear = (slot) => {
      const items = G[slot].filter((it) => it.price < 500); // legendary pieces are for players
      const top = Math.min(items.length, 2 + Math.floor(g / 3)); // richer armour later on
      return items[Math.floor(r() * top)].id;
    };
    const hellish = ch.id === 'hell';
    const spec = {
      id, name: pick(r, ch.names), body, weapon, art,
      hair: pick(r, G.hair).id, hairColor: pick(r, P.HAIR_COLORS), eyes: hellish ? '#ff3048' : pick(r, P.EYE_COLORS), skin: pick(r, P.SKINS),
      head: gear('head'), face: gear('face'), torso: gear('torso'), lower: gear('lower'), belt: gear('belt'), feet: gear('feet'),
      back: gear('back'), shoulders: gear('shoulders'), arms: gear('arms'), finish: gear('finish'), aura: 'none',
      accent: hellish ? pick(r, ['#d0142c', '#8a6cc0', '#e06a2a']) : pick(r, P.ACCENTS),
      cloth: hellish ? pick(r, ['#1a0f12', '#140f18', '#1d1d21']) : pick(r, P.CLOTHS),
      attrs: { str: attr(), end: attr(), agi: attr(), tec: attr() }, created: true
    };
    const def = P.build(spec, id);
    def.title = pick(r, ch.roles);
    def.name = spec.name + ' the ' + def.title;
    def.personality = pick(r, ['aggressive', 'defensive', 'tactical', 'balanced']);
    def.bio = `A ${def.title.toLowerCase()} met on the road through ${st.name}.`;
    def.npc = true;
    npcCache.set(id, def);
    return def;
  }

  /* ------------------------------------------------------------------
   * The script. Speakers: 'you' (your fighter), 'duelist', 'warden', a
   * champion id, or 'vharzun'. {you} is replaced by your fighter's name.
   * ------------------------------------------------------------------ */
  const S = (who, text) => ({ who, text });
  const SCENES = {
    intro: [
      S('warden', 'Up, {you}. The world is ending, and you are sleeping in my dojo.'),
      S('duelist', 'Vharzun, the Collector, has opened his vault. The twenty champions he stole now guard the roads for him.'),
      S('warden', 'Each one is bound by his Reliquary. Beat one and the chain breaks. Lose, and you start that road again.'),
      S('you', 'Then I will walk every road.'),
      S('duelist', 'You are weak. That can be fixed. Train in the Dojo, buy steel from the Blacksmith, and fight.'),
      S('warden', 'And when you think you are ready, come and fight us for real. You will not be ready.')
    ],
    chapter1: [S('duelist', 'The Middle Kingdom first. Bandits, ronin and monks bar the way to Zhou. Fight them all.')],
    chapter2: [
      S('warden', 'The East is free. Now the Iron West: knights, duellists and their castles.'),
      S('you', 'Five more chains to break.'),
      S('warden', 'Mind the fencers. They lunge before you see them.')
    ],
    chapter3: [
      S('duelist', 'The Sun Kingdoms. The champions here have touched something older than steel.'),
      S('you', 'What do you mean?'),
      S('duelist', 'Chi. Breath made into force. They will throw it at you, so you had better learn to throw it back.')
    ],
    chi: [
      S('warden', 'Breathe in through the soles of your feet. Hold it in your belly. Now push it out through your palms.'),
      S('you', '...It burns.'),
      S('warden', 'Good. That is chi. When the meter under your stamina is full, hold DOWN and press GRAB to unleash it.'),
      S('duelist', 'The Dojo can teach you other forms of it now. For a price, of course.')
    ],
    chapter4: [
      S('warden', 'This is as far as we can take you. Below is the Collector\'s Hell.'),
      S('duelist', 'Five champions guard the way to his throne. They have been his the longest.'),
      S('you', 'Then they have waited the longest to be free.')
    ],
    'pre:wick': [S('wick', 'Another traveller. My chain catches them all eventually.'), S('you', 'Not this one.')],
    'post:wick': [S('wick', 'The chain... it\'s gone. I can feel my own hands again. Go east, the Qin road is open.')],
    'pre:mara': [S('mara', 'Your stance is lazy. I will correct it with my heel.'), S('you', 'Try.')],
    'post:mara': [S('mara', 'You kicked my fans away. Hm. Your stance is still lazy, but it works.')],
    'pre:brutus': [S('brutus', 'Eight limbs, friend. You only brought four.'), S('you', 'I\'ll make them count.')],
    'post:brutus': [S('brutus', 'Ha! That\'s a fighter. The Collector made me forget how good that feels.')],
    'pre:ember': [S('ember', 'Zhou\'s capital is under my guard. One strike is all I need.'), S('you', 'Then make it a good one.')],
    'post:ember': [S('ember', 'The capital is yours. One more guards the islands. He does not move for anyone.')],
    'pre:ox': [S('ox', '...'), S('you', 'You are not going to say anything?'), S('ox', 'Push me out of the ring.')],
    'post:ox': [S('ox', 'Pushed.'), S('duelist', 'The East is free, {you}. Rest, then sail west.')],
    'pre:silas': [S('silas', 'Ah, a guest! Do mind the cane, it bites.'), S('you', 'So do I.')],
    'post:silas': [S('silas', 'Charming. Truly. Your footwork needs a tailor, but your heart is well dressed.')],
    'pre:corvin': [S('corvin', 'En garde. I will be finished before you feel it.'), S('you', 'I have felt worse.')],
    'post:corvin': [S('corvin', 'Touché... It seems I was the one who felt it.')],
    'pre:jack': [S('jack', 'The fjords are cold, little one. Warm yourself on my axe.'), S('you', 'I brought my own fire.')],
    'post:jack': [S('jack', 'A good fight! Tell the Collector Jack sends his regards. With the axe.')],
    'pre:bertha': [S('bertha', 'I raised nine sons. You will not be the one who finally beats me.'), S('you', 'Then I will be the tenth to try.')],
    'post:bertha': [S('bertha', 'Hmph. Eat something, you are too thin. Then go and break the Citadel.')],
    'pre:aldric': [S('aldric', 'My order burned for him. I will not fail him twice.'), S('you', 'He is not your master. He is your prison.')],
    'post:aldric': [S('aldric', 'The fire is out... Go south. The Sun Kingdoms remember what chi is.')],
    'pre:rook': [S('rook', 'Hold the line. I am the line.'), S('you', 'Then I will go through it.')],
    'post:rook': [S('rook', 'The earth listened to you, not me. The Collector\'s grip is weakening.')],
    'pre:vesper': [S('vesper', 'You fight like a statue. Let me show you the wind.'), S('you', 'Show me.')],
    'post:vesper': [S('vesper', 'Okay, okay! You can dance. Take the river north, it is faster.')],
    'pre:magda': [S('magda', 'Look up, little thing. The sky is falling on you.'), S('you', 'I have been looking up for a long time.')],
    'post:magda': [S('magda', 'My stars went out... and yet I feel lighter.')],
    'pre:tessaly': [S('tessaly', 'Two dragons. One high, one low. Choose wisely.'), S('you', 'I choose both.')],
    'post:tessaly': [S('tessaly', 'Bold answer. The Temple of the Sun is the last door of the living world.')],
    'pre:lotus': [S('lotus', '...'), S('duelist', 'Lotus took a vow of silence. Her chi speaks for her. Listen carefully.')],
    'post:lotus': [S('lotus', 'Thank you.'), S('you', 'You spoke.'), S('lotus', 'The vow was to the Collector. It is broken now.')],
    'pre:dregg': [S('dregg', 'Fresh meat at the Gate. I\'ll chop you up proper.'), S('you', 'You\'re a long way from your alley.')],
    'post:dregg': [S('dregg', 'Ugh. Fine. The gate\'s open. Don\'t say I never did nothin\' for ya.')],
    'pre:seraph': [S('seraph', 'Shh. Listen... the choir is singing your name.'), S('you', 'Then let\'s give them a reason to stop.')],
    'post:seraph': [S('seraph', 'The singing stopped. It\'s so quiet. I had forgotten quiet.')],
    'pre:nyx': [S('nyx', 'You never saw me. You will never see me.'), S('you', 'I don\'t need to see you to hit you.')],
    'post:nyx': [S('nyx', '...You found me. Nobody finds me.')],
    'pre:juno': [S('juno', 'The pike wall holds. It has always held.'), S('you', 'Walls fall.')],
    'post:juno': [S('juno', 'And so it does. One guard remains. The gravedigger.')],
    'pre:grimm': [S('grimm', 'I have dug a grave for every fighter who came this far.'), S('you', 'Dig one more. For your scythe.')],
    'post:grimm': [S('grimm', 'Twenty chains broken. He knows you are coming now, {you}. He is... delighted.')],
    'pre:vharzun': [
      S('vharzun', 'Twenty champions freed. Twenty pieces of my collection, gone.'),
      S('vharzun', 'And yet here you stand: the finest piece I have ever seen.'),
      S('you', 'I am not a piece. I am the repercussion.'),
      S('vharzun', 'Then let us see what will become of the world.')
    ],
    'post:vharzun': [
      S('vharzun', 'Impossible... my collection... my world...'),
      S('warden', 'It was never yours.'),
      S('duelist', 'The vault is empty, {you}. The champions are free. The world goes on.'),
      S('you', 'Then I will keep walking it.')
    ],
    'master:duelist': [S('duelist', 'You want to fight me for real? I will not hold back. You will not like it.')],
    'master:warden': [S('warden', 'For real, then. My hammer has broken better than you.')],
    'beat:duelist': [S('duelist', '...Well cut. You have nothing more to learn from me. Almost nothing.')],
    'beat:warden': [S('warden', 'Hrm. You hit like a gate falling. Good.')]
  };

  /* ------------------------------------------------------------------
   * Progress (stored in the profile)
   * ------------------------------------------------------------------ */
  const Story = {
    CHAPTERS, STAGES, LAST, FIGHTS_PER_STAGE, SCENES, CHAMPION_CHI, npcDef,

    get() { const p = REP.Profile.get(); return p.story || null; },
    save(s) { const p = REP.Profile.get(); p.story = s; REP.Profile.save(p); },
    start(fighter) {
      const s = { fighter, stage: 0, fight: 0, best: 0, done: false, chi: false, seen: {}, masters: {}, losses: 0, startedAt: Date.now() };
      this.save(s);
      return s;
    },
    reset() { const p = REP.Profile.get(); delete p.story; REP.Profile.save(p); },
    fighterId() { const s = this.get(); return s && REP.Profile.created(s.fighter) ? s.fighter : REP.Profile.createdIds()[0] || null; },
    setFighter(id) { const s = this.get(); if (s && REP.Profile.created(id)) { s.fighter = id; this.save(s); } },

    stage(i) { return STAGES[Math.max(0, Math.min(LAST, i))]; },
    chapterOf(i) { return CHAPTERS[this.stage(i).chapter]; },
    /** The opponent id for a stage and fight. */
    opponent(stage, fight) {
      const st = this.stage(stage);
      if (st.boss) return 'vharzun';
      return fight >= FIGHTS_PER_STAGE - 1 ? st.champion : `npc:${stage}:${fight}`;
    },
    isChampionFight(s) { return s.stage === LAST || s.fight >= FIGHTS_PER_STAGE - 1; },

    /** Scene to play before the next fight (or null). */
    sceneBefore(s) {
      if (!s.seen.intro) return 'intro';
      const st = this.stage(s.stage);
      if (s.fight === 0 && st.local === 0 && !st.boss) {
        const key = 'chapter' + (st.chapter + 1);
        if (!s.seen[key]) return key;
      }
      if (st.chapter >= 2 && !s.chi && !s.seen.chi) return 'chi';
      if (this.isChampionFight(s)) {
        const key = 'pre:' + this.opponent(s.stage, s.fight);
        if (!s.seen[key]) return key;
      }
      return null;
    },
    markSeen(key) {
      const s = this.get();
      if (!s) return;
      s.seen[key] = 1;
      if (key === 'chi') s.chi = true;
      this.save(s);
    },

    /** Each stage has two arenas: its fights alternate between them and the champion waits in the second. */
    arenaFor(stage, fight) {
      const st = this.stage(stage), list = st.arenas || CHAPTERS[st.chapter].arenas;
      if (st.boss) return 'vault';
      return fight >= FIGHTS_PER_STAGE - 1 ? list[1] : list[fight % 2];
    },
    /** Story arenas the player has reached (for Versus). */
    reachedArenas() {
      const s = this.get(), out = [];
      if (!s) return out;
      const top = Math.max(s.best || 0, s.stage || 0);
      for (let i = 0; i <= Math.min(top, LAST); i++) (STAGES[i].arenas || []).forEach((a) => { if (!out.includes(a)) out.push(a); });
      if (REP.Profile && REP.Profile.createdIds().length) out.push('dojo');
      return out;
    },

    /** Game options for the next story fight. */
    fightOptions(onEnd) {
      const s = this.get();
      const st = this.stage(s.stage), ch = CHAPTERS[st.chapter];
      const opp = this.opponent(s.stage, s.fight);
      const champ = this.isChampionFight(s);
      const g = s.stage;
      const spec = REP.Profile.spec(s.fighter);
      const arena = this.arenaFor(s.stage, s.fight);
      const npcDiff = ['easy', 'normal', 'hard', 'hard'][st.chapter];
      const champDiff = ['normal', 'hard', 'hard', 'brutal'][st.chapter];
      const o = {
        mode: 'story', quitTo: 'story',
        p1: s.fighter, p2: opp, arena,
        difficulty: st.boss ? 'brutal' : champ ? champDiff : (g === 0 && s.fight < 3 ? 'easy' : npcDiff),
        personality: REP.Characters.get(opp).personality,
        rounds: champ ? 2 : 1,
        hpMul2: st.boss ? 1.6 : champ ? 1 + g * 0.015 : 0.82 + g * 0.02,
        dmgMul2: st.boss ? 1.35 : champ ? 1 + g * 0.01 : 1,
        chi1: s.chi ? (spec.chi || 'blast') : null,
        chi2: CHAMPION_CHI[opp] && champ ? CHAMPION_CHI[opp] : null,
        chiGain2: 1.1,
        boss: !!st.boss, infiniteTime: !!st.boss,
        title: st.boss ? 'THE THRONE OF VHARZUN' : `${st.name.toUpperCase()} · FIGHT ${s.fight + 1} OF ${FIGHTS_PER_STAGE}`,
        onEnd
      };
      if (st.boss) o.rounds = 1;
      return o;
    },

    /** A dojo bout against one of the masters (spar = training, real = full strength). */
    masterOptions(master, real, onEnd) {
      const s = this.get();
      return {
        mode: 'story', quitTo: 'dojo', p1: s.fighter, p2: master, arena: 'dojo',
        difficulty: real ? 'brutal' : 'easy', personality: REP.Characters.get(master).personality,
        rounds: real ? 2 : 1, hpMul2: real ? 2.2 : 0.8, dmgMul2: real ? 1.6 : 0.5,
        chi1: s.chi ? (REP.Profile.spec(s.fighter).chi || 'blast') : null,
        title: real ? `THE MASTER'S TRIAL · ${REP.Characters.get(master).name.toUpperCase()}` : 'SPARRING',
        dojo: { master, real }, onEnd
      };
    },

    /** Record a story win. Returns { stageCleared, champion, finished, scene }. */
    recordWin() {
      const s = this.get();
      const st = this.stage(s.stage);
      const opp = this.opponent(s.stage, s.fight);
      const out = { opponent: opp, stageCleared: false, finished: false, scene: null };
      if (st.boss) {
        s.done = true; out.finished = true; out.stageCleared = true; out.scene = 'post:vharzun';
        REP.Campaign.unlock('vharzun');
      } else if (s.fight >= FIGHTS_PER_STAGE - 1) {
        out.stageCleared = true; out.champion = opp; out.scene = 'post:' + opp;
        REP.Campaign.unlock(opp);
        s.stage++; s.fight = 0;
      } else {
        s.fight++;
      }
      s.best = Math.max(s.best || 0, s.stage);
      this.save(s);
      return out;
    },
    /** A loss sends you back to the start of the stage (the checkpoint). */
    recordLoss() {
      const s = this.get();
      const reached = s.fight;
      s.fight = 0; s.losses = (s.losses || 0) + 1;
      this.save(s);
      return { reached };
    }
  };

  /* Generated fighters join the roster lookups. */
  const C = REP.Characters;
  const baseGet = C.get;
  C.get = (id) => (typeof id === 'string' && id.startsWith('npc:') ? npcDef(id) : baseGet(id));

  REP.Story = Story;
})();
