/* REPERCUSSION — fighter roster. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  /** Playable from the start. */
  const STARTERS = {
    duelist: {
      id: 'duelist', name: 'The Duelist', title: 'Edge of the Last Breath',
      weapon: 'katana', style: 'Precision', personality: 'balanced',
      bio: 'A wandering swordsman who answers every insult with a single, perfect cut.',
      stats: { power: 3, speed: 5, reach: 3, defense: 3, mobility: 5 },
      special: 'Iaido Rush — a lunging draw-cut that closes distance in a blink.',
      look: {
        body: '#f2efe9', accent: '#d0142c', lineW: 5.5, scale: 1,
        head: 'plain', accessories: ['topknot', 'scarf'],
        metal: '#e9edf2', metalDark: '#6f7680', handle: '#2a1416', glint: '#ffffff'
      },
      traits: [],
      stance: 'light'
    },
    warden: {
      id: 'warden', name: 'The Warden', title: 'Keeper of the Iron Gate',
      weapon: 'warhammer', style: 'Power', personality: 'defensive',
      bio: 'A gaoler who outlived his prison. He swings slow, and only once is ever needed.',
      stats: { power: 5, speed: 2, reach: 4, defense: 5, mobility: 2 },
      special: 'Gatebreaker — an overhead smash that shatters guards and shakes the ground.',
      look: {
        body: '#c9c4ba', accent: '#d0142c', lineW: 7, scale: 1.1,
        head: 'helm', accessories: ['pauldron', 'belt'],
        metal: '#9aa0a8', metalDark: '#3d4148', handle: '#3b2a1c', glint: '#dfe4ea'
      },
      traits: ['heavyweight'],
      stance: 'heavy'
    }
  };

  const Characters = {
    STARTERS,
    all: Object.assign({}, STARTERS),
    get(id) { return this.all[id] || STARTERS.duelist; }
  };

  REP.Characters = Characters;
})();
