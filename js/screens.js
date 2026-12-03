/* REPERCUSSION — menu screens (campaign, versus, collection, settings) */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { el } = REP.U;

  const Screens = {
    campaign: {
      enter() {
        const body = document.getElementById('campaign-body');
        body.innerHTML = '';
        body.append(el('div', { class: 'panel' }, [
          el('h3', { text: 'The Collector\'s Gauntlet' }),
          el('p', { class: 'placeholder-note', text: 'Ten champions stand between you and Vharzun. Campaign generation arrives in a later milestone.' }),
          el('div', { class: 'btn-row', style: { marginTop: '14px' } }, [
            el('button', { class: 'btn primary', text: 'Enter the Arena', onclick: () => REP.UI.go('game') })
          ])
        ]));
      }
    },
    versus: {
      enter() {
        const body = document.getElementById('versus-body');
        body.innerHTML = '';
        body.append(el('div', { class: 'panel' }, [
          el('h3', { text: 'Versus' }),
          el('p', { class: 'placeholder-note', text: 'Fighter, opponent, arena and difficulty selection arrive in a later milestone.' }),
          el('div', { class: 'btn-row', style: { marginTop: '14px' } }, [
            el('button', { class: 'btn primary', text: 'Quick Fight', onclick: () => REP.UI.go('game') })
          ])
        ]));
      }
    },
    collection: {
      enter() {
        const body = document.getElementById('collection-body');
        body.innerHTML = '';
        body.append(el('div', { class: 'panel' }, [
          el('h3', { text: 'Collection' }),
          el('p', { class: 'placeholder-note', text: 'Defeated champions will appear here.' })
        ]));
      }
    },
    settings: {
      enter() {
        const body = document.getElementById('settings-body');
        body.innerHTML = '';
        body.append(el('div', { class: 'panel' }, [
          el('h3', { text: 'Settings' }),
          el('p', { class: 'placeholder-note', text: 'Audio, difficulty and control settings arrive in a later milestone.' })
        ]));
      }
    }
  };

  REP.Screens = Screens;
})();
