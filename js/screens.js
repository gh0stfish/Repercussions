/* REPERCUSSION — menu screens (campaign, versus, collection, settings) */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { el, escapeHTML } = REP.U;

  /* ---------------------------------------------------------------
   * Portrait animation: canvases registered here are redrawn while
   * their screen is visible (cheap idle loop for menu characters).
   * --------------------------------------------------------------- */
  const Portraits = {
    list: [], raf: 0, t0: 0,
    clear() { this.list.length = 0; cancelAnimationFrame(this.raf); this.raf = 0; },
    add(canvas, charId, opts = {}) {
      const item = { canvas, charId, opts };
      requestAnimationFrame(() => REP.Renderer.drawPortrait(canvas, charId, Object.assign({ time: 0 }, opts)));
      if (opts.animate) { this.list.push(item); this.start(); }
      return item;
    },
    start() {
      if (this.raf) return;
      this.t0 = performance.now();
      let last = 0;
      const loop = (now) => {
        this.raf = requestAnimationFrame(loop);
        if (now - last < 33) return; // ~30 fps is plenty for menus
        last = now;
        const t = (now - this.t0) / 1000;
        for (const it of this.list) {
          if (!it.canvas.isConnected) continue;
          REP.Renderer.drawPortrait(it.canvas, it.charId, Object.assign({}, it.opts, { time: t }));
        }
      };
      this.raf = requestAnimationFrame(loop);
    }
  };

  function portrait(charId, cls, opts) {
    const c = el('canvas', { class: 'portrait ' + (cls || ''), 'aria-hidden': 'true' });
    Portraits.add(c, charId, opts || {});
    return c;
  }

  function statBars(stats) {
    const names = { power: 'Power', speed: 'Speed', reach: 'Reach', defense: 'Defense', mobility: 'Mobility' };
    return el('div', { class: 'stat-bars' }, Object.keys(names).map((k) =>
      el('div', { class: 'stat-row' }, [
        el('span', { class: 'stat-name', text: names[k] }),
        el('span', { class: 'stat-pips' }, [1, 2, 3, 4, 5].map((i) => el('i', { class: i <= stats[k] ? 'on' : '' })))
      ])));
  }

  /** Small custom confirm dialog. */
  function confirmBox(title, text, okLabel, onOk) {
    const wrap = el('div', { class: 'confirm-wrap' });
    const close = () => wrap.remove();
    wrap.append(el('div', { class: 'modal-card' }, [
      el('h3', { text: title }),
      el('p', { class: 'result-msg', text }),
      el('div', { class: 'modal-actions' }, [
        el('button', { class: 'btn primary', text: okLabel, onclick: () => { close(); onOk(); } }),
        el('button', { class: 'btn', text: 'Cancel', onclick: close })
      ])
    ]));
    document.getElementById('app').append(wrap);
  }

  function fighterPicker(selected, onPick) {
    const ids = REP.Characters.playableIds();
    return el('div', { class: 'chip-row' }, ids.map((id) => {
      const d = REP.Characters.get(id);
      const b = el('button', { class: 'fighter-chip' + (id === selected ? ' selected' : ''), 'aria-pressed': id === selected ? 'true' : 'false', title: d.name }, [
        portrait(id, 'chip-portrait'),
        el('span', { text: d.name.replace(/^The /, '') })
      ]);
      b.addEventListener('click', () => onPick(id));
      return b;
    }));
  }

  /* =============================================================== */
  const Screens = {
    Portraits,
    portrait,
    statBars,
    fighterPicker,

    /* --------------------------- CAMPAIGN --------------------------- */
    campaign: {
      enter() {
        Portraits.clear();
        const body = document.getElementById('campaign-body');
        body.innerHTML = '';
        const c = REP.Campaign.get();
        if (!c) this.renderIntro(body);
        else if (c.completed) this.renderComplete(body, c);
        else this.renderRun(body, c);
      },

      renderIntro(body) {
        let fighter = 'duelist';
        const pickWrap = el('div');
        const drawPick = () => { pickWrap.innerHTML = ''; pickWrap.append(fighterPicker(fighter, (id) => { fighter = id; drawPick(); })); };
        drawPick();
        const seedInput = el('input', { type: 'text', class: 'text-input', placeholder: 'e.g. 1234 or crimson', maxlength: '32', 'aria-label': 'Campaign seed' });
        body.append(el('div', { class: 'camp-intro' }, [
          el('div', { class: 'panel intro-panel' }, [
            el('div', { class: 'kicker', text: 'THE COLLECTOR\'S GAUNTLET' }),
            el('h3', { text: 'Vharzun is waiting' }),
            el('p', { class: 'lead', html: 'Vharzun, <b>The Collector</b>, keeps twenty of history\'s greatest champions in his vault. Each campaign he sends <b>ten of them</b>, chosen at random, to break you. Survive them all and face Vharzun himself.' }),
            el('p', { class: 'lead dim', text: 'Every champion you defeat joins your collection forever — along with their weapon.' }),
            el('div', { class: 'section-label', text: 'Choose your fighter' }),
            pickWrap,
            el('details', { class: 'test-options' }, [
              el('summary', { text: 'Testing options' }),
              el('label', { class: 'field' }, [el('span', { text: 'Random seed (optional) — the same seed always draws the same ten champions in the same order.' }), seedInput])
            ]),
            el('div', { class: 'btn-row', style: { marginTop: '14px' } }, [
              el('button', { class: 'btn primary', text: 'Begin Campaign', onclick: () => {
                REP.Campaign.start({ fighter, seed: seedInput.value });
                this.enter();
              } })
            ])
          ])
        ]));
      },

      renderRun(body, c) {
        const oppId = REP.Campaign.nextOpponent(c);
        const opp = REP.Characters.get(oppId);
        const boss = REP.Campaign.isBossFight(c);
        const wp = REP.Weapons[opp.weapon];

        // progress
        const pct = Math.round((c.defeated.length / REP.Campaign.ROSTER_SIZE) * 100);
        body.append(el('div', { class: 'camp-progress' }, [
          el('div', { class: 'cp-label', html: boss ? '<b>FINAL BATTLE</b> · All ten champions defeated' : `Champion <b>${c.index + 1}</b> of ${REP.Campaign.ROSTER_SIZE}` }),
          el('div', { class: 'cp-bar' }, [el('i', { style: { width: pct + '%' } })]),
          el('div', { class: 'cp-seed', text: (c.seeded ? 'Seed ' : 'Run #') + c.seed })
        ]));

        // ladder
        const ladder = el('div', { class: 'ladder', role: 'list' });
        c.roster.forEach((id, i) => {
          const d = REP.Characters.get(id);
          const state = i < c.index ? 'defeated' : i === c.index ? 'current' : 'hidden';
          ladder.append(el('div', { class: 'ladder-card ' + state, role: 'listitem', title: state === 'hidden' ? 'Unknown champion' : d.name }, [
            el('span', { class: 'lc-num', text: String(i + 1) }),
            portrait(id, 'lc-portrait', { silhouette: state === 'hidden' }),
            el('span', { class: 'lc-name', text: state === 'hidden' ? '???' : d.name }),
            state === 'defeated' ? el('span', { class: 'lc-stamp', text: 'DEFEATED' }) : null,
            state === 'current' ? el('span', { class: 'lc-badge', text: 'NEXT' }) : null
          ]));
        });
        ladder.append(el('div', { class: 'ladder-card boss ' + (boss ? 'current' : 'hidden'), role: 'listitem' }, [
          el('span', { class: 'lc-num', text: '★' }),
          portrait('vharzun', 'lc-portrait', { silhouette: !boss }),
          el('span', { class: 'lc-name', text: 'Vharzun' }),
          boss ? el('span', { class: 'lc-badge', text: 'BOSS' }) : null
        ]));
        body.append(ladder);
        requestAnimationFrame(() => {
          const cur = ladder.querySelector('.current');
          if (cur) ladder.scrollLeft = cur.offsetLeft - ladder.clientWidth / 2 + cur.clientWidth / 2;
        });

        // next opponent dossier + fighter picker
        const pickWrap = el('div');
        const drawPick = () => {
          pickWrap.innerHTML = '';
          pickWrap.append(fighterPicker(REP.Campaign.get().fighter, (id) => { REP.Campaign.setFighter(id); drawPick(); }));
        };
        drawPick();
        body.append(el('div', { class: 'opp-panel panel' + (boss ? ' boss' : '') }, [
          el('div', { class: 'opp-art' }, [portrait(oppId, 'opp-portrait', { animate: true, flip: true })]),
          el('div', { class: 'opp-info' }, [
            el('div', { class: 'kicker', text: boss ? 'THE COLLECTOR' : 'NEXT CHAMPION' }),
            el('h3', { class: 'opp-name', text: opp.name }),
            el('div', { class: 'opp-title', text: opp.title }),
            el('div', { class: 'tags' }, [
              el('span', { class: 'tag', text: wp.name }),
              el('span', { class: 'tag', text: opp.style }),
              el('span', { class: 'tag', text: REP.AI.PERSONALITY[opp.personality].label }),
              el('span', { class: 'tag dim', text: REP.AI.DIFFICULTY[REP.Campaign.difficultyFor(c)].label })
            ]),
            el('p', { class: 'opp-bio', text: opp.bio }),
            el('div', { class: 'section-label', text: 'Your fighter' }),
            pickWrap,
            el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [
              el('button', { class: 'btn primary big', text: boss ? 'Face Vharzun' : 'Fight', onclick: () => Screens.campaign.launch() }),
              el('button', { class: 'btn subtle', text: 'Abandon', onclick: () => confirmBox('Abandon campaign?', 'Your progress in this run will be lost. Champions you have already unlocked stay in your collection.', 'Abandon', () => { REP.Campaign.abandon(); this.enter(); }) })
            ])
          ])
        ]));
      },

      renderComplete(body, c) {
        body.append(el('div', { class: 'panel intro-panel complete' }, [
          el('div', { class: 'opp-art small' }, [portrait(c.fighter, 'opp-portrait', { animate: true, pose: 'victory' })]),
          el('div', { class: 'kicker', text: 'CAMPAIGN COMPLETE' }),
          el('h3', { text: 'The Collector has fallen' }),
          el('p', { class: 'lead', html: `You defeated ${c.defeated.length} champions and Vharzun himself${c.losses ? ` (with ${c.losses} setback${c.losses === 1 ? '' : 's'})` : ' without a single loss'}. Vharzun and The Reliquary now belong to <b>your</b> collection.` }),
          el('div', { class: 'btn-row' }, [
            el('button', { class: 'btn primary', text: 'New Campaign', onclick: () => { REP.Campaign.abandon(); this.enter(); } }),
            el('button', { class: 'btn', text: 'Collection', onclick: () => REP.UI.go('collection') })
          ])
        ]));
      },

      launch() {
        const opts = REP.Campaign.fightOptions((res) => this.onFightEnd(res));
        REP.UI.go('game', opts);
      },

      onFightEnd(res) {
        const back = () => REP.UI.go('campaign');
        const oppDef = REP.Characters.get(res.opts.p2);
        if (res.playerWon) {
          const r = REP.Campaign.recordWin();
          const st = REP.Storage.getStats(); st.wins++; REP.Storage.saveStats(st);
          if (!r) return {};
          const unlockLine = r.newlyUnlocked
            ? `<b>${escapeHTML(r.name)}</b> joins your collection. Weapon unlocked: <b>${escapeHTML(r.weapon)}</b>.`
            : `${escapeHTML(r.name)} is already part of your collection.`;
          if (r.completed) {
            return { title: 'The Collector falls', message: `Vharzun's vault lies open. ${unlockLine}`, next: back, nextLabel: 'Claim victory', noRematch: true, quitLabel: 'Menu' };
          }
          const c = REP.Campaign.get();
          const left = REP.Campaign.ROSTER_SIZE - c.index;
          return {
            title: `${r.name} defeated`,
            message: `${unlockLine}<br>${left > 0 ? `${left} champion${left === 1 ? '' : 's'} remain.` : 'Only Vharzun remains.'}`,
            next: back, nextLabel: left > 0 ? 'Next champion' : 'Face Vharzun', noRematch: true, quitLabel: 'Campaign'
          };
        }
        REP.Campaign.recordLoss();
        const st = REP.Storage.getStats(); st.losses++; REP.Storage.saveStats(st);
        return { title: `${oppDef.name} prevails`, message: 'Your campaign progress is saved. Try again, or change fighters.', retryLabel: 'Retry', quitLabel: 'Campaign' };
      }
    },

    /* ---------------------------- VERSUS ---------------------------- */
    versus: {
      enter() {
        Portraits.clear();
        const body = document.getElementById('versus-body');
        body.innerHTML = '';
        body.append(el('div', { class: 'panel' }, [
          el('h3', { text: 'Versus' }),
          el('p', { class: 'placeholder-note', text: 'Full fighter, opponent, arena and difficulty selection arrives in the next milestone.' }),
          el('div', { class: 'btn-row', style: { marginTop: '14px' } }, [
            el('button', { class: 'btn primary', text: 'Quick Fight', onclick: () => REP.UI.go('game', { mode: 'versus' }) })
          ])
        ]));
      }
    },

    /* -------------------------- COLLECTION -------------------------- */
    collection: {
      enter() {
        Portraits.clear();
        const body = document.getElementById('collection-body');
        body.innerHTML = '';
        body.append(el('div', { class: 'panel' }, [
          el('h3', { text: 'Collection' }),
          el('p', { class: 'placeholder-note', text: 'Defeated champions will appear here.' })
        ]));
      }
    },

    /* --------------------------- SETTINGS --------------------------- */
    settings: {
      enter() {
        Portraits.clear();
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
