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
    confirmBox,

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
            el('p', { class: 'lead dim', html: '<b>One fighter, one life.</b> The fighter you choose is yours for the whole run, and a single defeat sends you back to the first fight.' }),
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

        // next opponent dossier + the fighter locked in for this run
        const mine = REP.Characters.get(c.fighter);
        const pickWrap = el('div', { class: 'locked-fighter' }, [
          portrait(c.fighter, 'lf-portrait', {}),
          el('div', { class: 'lf-info' }, [
            el('b', { text: mine.name }),
            el('span', { text: REP.Weapons[mine.weapon].name + ' · locked in for this run' + (c.best ? ` · best: fight ${c.best + 1}` : '') })
          ])
        ]);
        body.append(el('div', { class: 'opp-panel panel' + (boss ? ' boss' : '') }, [
          el('div', { class: 'opp-art' }, [portrait(oppId, 'opp-portrait', { animate: true, flip: true })]),
          el('div', { class: 'opp-info' }, [
            el('div', { class: 'kicker', text: boss ? 'THE COLLECTOR' : 'NEXT CHAMPION' }),
            el('h3', { class: 'opp-name', text: opp.name }),
            el('div', { class: 'opp-title', text: opp.title }),
            el('div', { class: 'tags' }, [
              el('span', { class: 'tag', text: wp.name }),
              el('span', { class: 'tag', text: REP.Arts.of(opp.id).name }),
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
        const coins = REP.Profile.award(REP.Profile.reward(res, res.stats, { mode: 'campaign', difficulty: res.opts.difficulty, bonus: res.opts.boss ? 15 : 0 }));
        if (res.playerWon) {
          const r = REP.Campaign.recordWin();
          const st = REP.Storage.getStats(); st.wins++; REP.Storage.saveStats(st);
          if (!r) return {};
          const unlockLine = r.newlyUnlocked
            ? `<b>${escapeHTML(r.name)}</b> joins your collection. Weapon unlocked: <b>${escapeHTML(r.weapon)}</b>.`
            : `${escapeHTML(r.name)} is already part of your collection.`;
          if (r.completed) {
            return { title: 'The Collector falls', message: `Vharzun's vault lies open. ${unlockLine}${coins}`, next: back, nextLabel: 'Claim victory', noRematch: true, quitLabel: 'Menu' };
          }
          const c = REP.Campaign.get();
          const left = REP.Campaign.ROSTER_SIZE - c.index;
          return {
            title: `${r.name} defeated`,
            message: `${unlockLine}<br>${left > 0 ? `${left} champion${left === 1 ? '' : 's'} remain.` : 'Only Vharzun remains.'}${coins}`,
            next: back, nextLabel: left > 0 ? 'Next champion' : 'Face Vharzun', noRematch: true, quitLabel: 'Campaign'
          };
        }
        const lost = REP.Campaign.recordLoss();
        const st = REP.Storage.getStats(); st.losses++; REP.Storage.saveStats(st);
        const reached = lost ? lost.reached : 0;
        return {
          title: `${oppDef.name} prevails`,
          message: reached > 0
            ? `You fell at fight ${reached + 1}. The gauntlet starts again from the first champion.${coins}`
            : 'The gauntlet starts again from the first champion.' + coins,
          next: () => { REP.Game.stop(); REP.Game.start(REP.Campaign.fightOptions((r) => this.onFightEnd(r))); }, nextLabel: 'Start over', noRematch: true, quitLabel: 'Campaign'
        };
      }
    },

    /* ---------------------------- VERSUS ---------------------------- */
    versus: {
      state: null,
      enter(opts) {
        Portraits.clear();
        const settings = REP.Storage.getSettings();
        const playable = REP.Characters.playableIds();
        if (!this.state) this.state = { p1: 'duelist', p2: 'warden', arena: 'hall', difficulty: settings.difficulty, rounds: 2 };
        if (opts && opts.p1) this.state.p1 = opts.p1;
        if (!playable.includes(this.state.p1)) this.state.p1 = 'duelist';
        this.render();
      },

      opponentIds() {
        const C = REP.Characters;
        const ids = [...C.starterIds, ...C.championIds];
        if (C.isUnlocked('vharzun')) ids.push('vharzun');
        return ids;
      },

      render() {
        const st = this.state;
        const body = document.getElementById('versus-body');
        body.innerHTML = '';
        Portraits.clear();

        const d1 = REP.Characters.get(st.p1);
        const d2 = st.p2 === 'random' ? null : REP.Characters.get(st.p2);
        // ---- VS banner ----
        body.append(el('div', { class: 'vs-banner' }, [
          el('div', { class: 'vs-side left' }, [
            el('div', { class: 'vs-art' }, [portrait(st.p1, 'vs-portrait', { animate: true })]),
            el('div', { class: 'vs-name', text: d1.name }),
            el('div', { class: 'vs-sub', text: REP.Weapons[d1.weapon].name + ' · ' + REP.Arts.of(d1.id).name })
          ]),
          el('div', { class: 'vs-mark', text: 'VS' }),
          el('div', { class: 'vs-side right' }, [
            el('div', { class: 'vs-art' }, [d2 ? portrait(st.p2, 'vs-portrait', { animate: true, flip: true }) : el('div', { class: 'vs-random', text: '?' })]),
            el('div', { class: 'vs-name', text: d2 ? d2.name : 'Random' }),
            el('div', { class: 'vs-sub', text: d2 ? REP.Weapons[d2.weapon].name + ' · ' + REP.Arts.of(d2.id).name : 'Any champion' })
          ])
        ]));

        // ---- pickers ----
        body.append(el('div', { class: 'section-label', text: 'Your fighter' }));
        body.append(fighterPicker(st.p1, (id) => { st.p1 = id; this.render(); }));

        body.append(el('div', { class: 'section-label', text: 'AI opponent' }));
        const oppRow = el('div', { class: 'chip-row' });
        const rnd = el('button', { class: 'fighter-chip random' + (st.p2 === 'random' ? ' selected' : '') }, [el('div', { class: 'chip-portrait chip-q', text: '?' }), el('span', { text: 'Random' })]);
        rnd.addEventListener('click', () => { st.p2 = 'random'; this.render(); });
        oppRow.append(rnd);
        this.opponentIds().forEach((id) => {
          const d = REP.Characters.get(id);
          const b = el('button', { class: 'fighter-chip' + (id === st.p2 ? ' selected' : '') + (REP.Characters.isUnlocked(id) ? '' : ' foe'), title: d.name }, [
            portrait(id, 'chip-portrait', { flip: true }), el('span', { text: d.name.replace(/^The /, '') })
          ]);
          b.addEventListener('click', () => { st.p2 = id; this.render(); });
          oppRow.append(b);
        });
        body.append(oppRow);

        // ---- arena ----
        body.append(el('div', { class: 'section-label', text: 'Arena' }));
        const arenas = el('div', { class: 'arena-row' });
        // the classic arenas, then every Story arena the player has travelled to
        const reached = REP.Story ? REP.Story.reachedArenas() : [];
        const list = REP.Stages.CLASSIC.concat(reached.filter((id) => !REP.Stages.CLASSIC.includes(id)));
        const hidden = (REP.Stages.WORLD || []).filter((id) => !list.includes(id)).length;
        list.map((id) => REP.Renderer.ARENAS[id]).filter(Boolean).forEach((a) => {
          const c = el('canvas', { class: 'arena-thumb' });
          const btn = el('button', { class: 'arena-card' + (a.id === st.arena ? ' selected' : '') }, [c, el('span', { text: a.name })]);
          btn.addEventListener('click', () => { st.arena = a.id; this.render(); });
          arenas.append(btn);
          requestAnimationFrame(() => drawArenaThumb(c, a));
        });
        body.append(arenas);
        if (hidden) body.append(el('p', { class: 'arena-hint dim', text: `${hidden} more arenas are waiting to be found in Story mode.` }));

        // ---- difficulty & rounds ----
        const seg = (label, options, value, onPick) => el('div', { class: 'seg-group' }, [
          el('div', { class: 'section-label', text: label }),
          el('div', { class: 'segmented', role: 'radiogroup' }, options.map(([v, t]) => {
            const b = el('button', { class: v === value ? 'on' : '', role: 'radio', 'aria-checked': v === value ? 'true' : 'false', text: t });
            b.addEventListener('click', () => onPick(v));
            return b;
          }))
        ]);
        body.append(el('div', { class: 'seg-row' }, [
          seg('Difficulty', Object.entries(REP.AI.DIFFICULTY).map(([k, v]) => [k, v.label]), st.difficulty, (v) => { st.difficulty = v; this.render(); }),
          seg('Rounds to win', [[1, '1'], [2, '2'], [3, '3']], st.rounds, (v) => { st.rounds = v; this.render(); })
        ]));

        body.append(el('div', { class: 'fight-bar' }, [
          el('button', { class: 'btn primary big', text: 'Fight', onclick: () => this.launch() })
        ]));
      },

      launch() {
        const st = this.state;
        let p2 = st.p2;
        if (p2 === 'random') p2 = REP.U.pick(this.opponentIds().filter((id) => id !== st.p1));
        const d2 = REP.Characters.get(p2);
        REP.UI.go('game', {
          mode: 'versus', p1: st.p1, p2, arena: st.arena, difficulty: st.difficulty,
          personality: d2.personality, rounds: st.rounds,
          title: `${REP.Characters.get(st.p1).name} vs ${d2.name}`,
          onEnd: (res) => {
            const s2 = REP.Storage.getStats();
            if (res.playerWon) s2.wins++; else s2.losses++;
            REP.Storage.saveStats(s2);
            return { title: res.playerWon ? `${REP.Characters.get(st.p1).name} wins` : `${d2.name} wins`, message: `Rounds ${res.roundWins[0]} – ${res.roundWins[1]}`, quitLabel: 'Versus' };
          }
        });
      }
    },

    /* -------------------------- COLLECTION -------------------------- */
    collection: {
      tab: 'fighters',
      selected: 'duelist',
      enter() {
        Portraits.clear();
        this.render();
      },

      render() {
        const body = document.getElementById('collection-body');
        body.innerHTML = '';
        Portraits.clear();
        const C = REP.Characters;
        const unlockedChamps = C.championIds.filter((id) => C.isUnlocked(id)).length;
        const weapons = REP.Campaign.unlockedWeapons();
        const tabs = el('div', { class: 'tabs', role: 'tablist' }, [['fighters', 'Fighters'], ['weapons', 'Weapons']].map(([k, t]) => {
          const b = el('button', { class: this.tab === k ? 'on' : '', role: 'tab', 'aria-selected': this.tab === k ? 'true' : 'false', text: t });
          b.addEventListener('click', () => { this.tab = k; this.render(); });
          return b;
        }));
        body.append(el('div', { class: 'coll-head' }, [
          tabs,
          el('div', { class: 'coll-count', html: this.tab === 'fighters'
            ? `<b>${unlockedChamps}</b> / ${C.championIds.length} champions collected`
            : `<b>${weapons.length}</b> / ${Object.keys(REP.Weapons).length} weapons owned` })
        ]));
        if (this.tab === 'fighters') this.renderFighters(body); else this.renderWeapons(body, weapons);
      },

      renderFighters(body) {
        const C = REP.Characters;
        const layout = el('div', { class: 'coll-layout' });
        const grid = el('div', { class: 'coll-grid' });
        const group = (label, ids) => {
          grid.append(el('div', { class: 'coll-group', text: label }));
          ids.forEach((id) => {
            const d = C.get(id), unlocked = C.isUnlocked(id);
            const card = el('button', { class: 'coll-card' + (unlocked ? '' : ' locked') + (id === this.selected ? ' selected' : ''), title: d.name }, [
              portrait(id, 'cc-portrait', { silhouette: !unlocked }),
              el('span', { class: 'cc-name', text: d.name }),
              el('span', { class: 'cc-weapon', text: REP.Weapons[d.weapon].name }),
              unlocked ? null : el('span', { class: 'cc-lock', 'aria-label': 'Locked', html: '&#128274;' })
            ]);
            card.addEventListener('click', () => { this.selected = id; this.render(); });
            grid.append(card);
          });
        };
        group('Your fighters', C.starterIds);
        group('Vharzun\'s champions', C.championIds);
        group('The Collector', [C.bossId]);
        layout.append(grid, this.detail(this.selected));
        body.append(layout);
      },

      detail(id) {
        const C = REP.Characters;
        const d = C.get(id), unlocked = C.isUnlocked(id), wp = REP.Weapons[d.weapon];
        const isBoss = id === C.bossId;
        const art = REP.Arts.of(id), moves = REP.Arts.movesFor(d, REP.compileWeapon(wp));
        const specials = [...new Set([...(wp.specials || []), ...(d.traits || [])])].map((k) => REP.SPECIALS[k]).filter(Boolean);
        return el('aside', { class: 'coll-detail panel' + (unlocked ? '' : ' locked') }, [
          el('div', { class: 'cd-art' }, [portrait(id, 'cd-portrait', { animate: unlocked, silhouette: !unlocked, pose: unlocked ? 'victory' : 'idle' })]),
          el('div', { class: 'kicker', text: unlocked ? (C.starterIds.includes(id) ? 'STARTER' : 'COLLECTED') : 'LOCKED' }),
          el('h3', { class: 'opp-name', text: d.name }),
          el('div', { class: 'opp-title', text: d.title }),
          isBoss && unlocked ? el('div', { class: 'cd-forms' }, ['The Human', 'The Monstrous Arm', 'The True Monster'].map((label, i) =>
            el('figure', { class: 'cd-form' }, [portrait(id, 'cd-form-art', { form: i, pose: 'idle' }), el('figcaption', { text: (i + 1) + ' · ' + label })]))) : null,
          el('div', { class: 'tags' }, [
            el('span', { class: 'tag', text: wp.name }),
            el('span', { class: 'tag', text: d.style }),
            el('span', { class: 'tag dim', text: REP.AI.PERSONALITY[d.personality].label })
          ]),
          statBars(d.stats),
          el('div', { class: 'section-label', text: 'Martial art' }),
          el('p', { class: 'cd-special' }, [el('b', { text: art.name }), document.createTextNode(' · ' + art.origin)]),
          el('p', { class: 'cd-art-desc', text: art.desc + ' String: ' + moves.light.map((m) => m.name).join(' → ') + '.' }),
          el('div', { class: 'section-label', text: 'Special ability' }),
          el('p', { class: 'cd-special', text: d.special }),
          specials.length ? el('ul', { class: 'cd-specials' }, specials.map((sp) => el('li', {}, [el('b', { text: sp.name }), document.createTextNode(' — ' + sp.desc)]))) : null,
          el('p', { class: 'opp-bio', text: d.bio }),
          unlocked
            ? el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [
              el('button', { class: 'btn primary', text: 'Fight as ' + d.name.replace(/^The /, ''), onclick: () => REP.UI.go('versus', { p1: id }) })
            ])
            : el('p', { class: 'cd-lockmsg', text: isBoss ? 'Defeat Vharzun at the end of a campaign to claim him.' : 'Defeat this champion in the campaign to unlock them and their weapon.' })
        ]);
      },

      renderWeapons(body, owned) {
        const list = el('div', { class: 'weapon-list' });
        const users = {};
        Object.values(REP.Characters.all).forEach((d) => { users[d.weapon] = d.name; });
        Object.values(REP.Weapons).forEach((wp) => {
          const have = owned.includes(wp.id);
          const c = el('canvas', { class: 'wp-thumb' });
          const statRow = (label, v) => el('div', { class: 'wp-stat' }, [el('span', { text: label }), el('i', {}, [el('b', { style: { width: Math.round(REP.U.clamp(v / 1.3, 0, 1) * 100) + '%' } })])]);
          list.append(el('div', { class: 'weapon-card' + (have ? '' : ' locked') }, [
            c,
            el('div', { class: 'wp-info' }, [
              el('div', { class: 'wp-name', text: wp.name }),
              el('div', { class: 'wp-user', text: (have ? 'Wielded by ' : 'Locked · ') + users[wp.id] + ' · ' + wp.moveset + ' style' }),
              el('div', { class: 'wp-stats' }, [statRow('Range', wp.stats.range), statRow('Speed', wp.stats.speed), statRow('Damage', wp.stats.damage), statRow('Knockback', wp.stats.knockback)]),
              el('div', { class: 'tags' }, (wp.specials || []).map((k) => el('span', { class: 'tag dim', text: REP.SPECIALS[k].name }))),
              el('p', { class: 'wp-desc', text: wp.desc })
            ])
          ]));
          requestAnimationFrame(() => drawWeaponThumb(c, wp, have));
        });
        body.append(list);
      }
    },

    /* --------------------------- SETTINGS --------------------------- */
    settings: {
      enter() {
        Portraits.clear();
        this.render();
      },

      render() {
        const body = document.getElementById('settings-body');
        body.innerHTML = '';
        const S = REP.Storage.getSettings();
        const save = (k, v) => { const cur = REP.Storage.getSettings(); cur[k] = v; REP.Storage.saveSettings(cur); if (REP.Audio && REP.Audio.applySettings) REP.Audio.applySettings(cur); if (REP.Game) REP.Game.settings = cur; };

        const slider = (label, key, min, max, step, fmt) => {
          const out = el('output', { text: fmt(S[key]) });
          const input = el('input', { type: 'range', min, max, step, value: S[key], 'aria-label': label });
          input.addEventListener('input', () => { out.textContent = fmt(+input.value); save(key, +input.value); if (key.startsWith('control')) updatePreview(); });
          input.addEventListener('change', () => { if (key === 'sfxVolume' && REP.Audio) REP.Audio.play('hit'); });
          return el('label', { class: 'set-row' }, [el('span', { class: 'set-label', text: label }), input, out]);
        };
        const toggle = (label, key, hint) => {
          const input = el('input', { type: 'checkbox', 'aria-label': label });
          input.checked = !!S[key];
          input.addEventListener('change', () => save(key, input.checked));
          return el('label', { class: 'set-row toggle' }, [el('span', { class: 'set-label', html: label + (hint ? `<small>${hint}</small>` : '') }), el('span', { class: 'switch' }, [input, el('i')])]);
        };
        const seg = (label, key, options) => el('div', { class: 'set-row' }, [
          el('span', { class: 'set-label', text: label }),
          el('div', { class: 'segmented' }, options.map(([v, t]) => {
            const b = el('button', { class: S[key] === v ? 'on' : '', text: t });
            b.addEventListener('click', () => { save(key, v); this.render(); });
            return b;
          }))
        ]);
        const pct = (v) => Math.round(v * 100) + '%';

        // live preview of the touch control layout
        const preview = el('div', { class: 'ctl-preview', 'aria-hidden': 'true' }, [
          el('div', { class: 'cp-pad' }), el('div', { class: 'cp-acts' }, [el('i'), el('i'), el('i'), el('i')])
        ]);
        const updatePreview = () => {
          const c = REP.Storage.getSettings();
          preview.style.setProperty('--s', c.controlSize);
          preview.style.setProperty('--o', c.controlOpacity);
          preview.style.setProperty('--dx', c.controlOffsetX * 0.35 + 'px');
          preview.style.setProperty('--dy', c.controlOffsetY * 0.35 + 'px');
        };
        updatePreview();

        body.append(el('div', { class: 'settings-grid' }, [
          el('section', { class: 'panel' }, [
            el('h3', { text: 'Audio' }),
            slider('Music', 'musicVolume', 0, 1, 0.05, pct),
            slider('Sound effects', 'sfxVolume', 0, 1, 0.05, pct)
          ]),
          el('section', { class: 'panel' }, [
            el('h3', { text: 'Gameplay' }),
            seg('Default difficulty', 'difficulty', Object.entries(REP.AI.DIFFICULTY).map(([k, v]) => [k, v.label])),
            toggle('Screen shake', 'screenShake'),
            toggle('Vibration', 'vibration', 'Light haptics on button presses (Android)'),
            toggle('Performance mode', 'lowQuality', 'Fewer particles and lower resolution for older phones'),
            toggle('Show hitboxes', 'showHitboxes', 'Debug overlay (H on keyboard)')
          ]),
          el('section', { class: 'panel' }, [
            el('h3', { text: 'Touch controls' }),
            preview,
            slider('Button size', 'controlSize', 0.7, 1.5, 0.05, pct),
            slider('Opacity', 'controlOpacity', 0.2, 0.95, 0.05, pct),
            slider('Horizontal position', 'controlOffsetX', -60, 120, 5, (v) => (v > 0 ? '+' : '') + v),
            slider('Vertical position', 'controlOffsetY', -20, 160, 5, (v) => (v > 0 ? '+' : '') + v),
            toggle('Always show touch controls', 'forceTouch', 'Even on devices without a touchscreen')
          ]),
          el('section', { class: 'panel' }, [
            el('h3', { text: 'Privacy' }),
            el('p', { class: 'set-note', html: 'Choose whether Floats counts your visits and play time, download or delete your Floats ID data.' }),
            (() => { const b = el('button', { class: 'btn', text: 'Privacy & data' }); b.addEventListener('click', () => { if (window.Floats && window.Floats.privacy) window.Floats.privacy.open(); }); return b; })(),
            el('p', { class: 'set-note', html: '<a href="../FLOATS-ID/legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a> · <a href="../FLOATS-ID/legal/terms.html" target="_blank" rel="noopener">Terms of Service</a>' })
          ]),
          el('section', { class: 'panel' }, [
            el('h3', { text: 'Keyboard (desktop testing)' }),
            el('div', { class: 'keys', html:
              '<div><b>W A S D</b> move (W/S = depth)</div><div><b>Space</b> jump · double-tap <b>A</b>/<b>D</b> dash</div>' +
              '<div><b>J</b> light · <b>K</b> heavy</div><div><b>L</b> block · <b>I</b> grab</div><div><b>Esc</b>/<b>P</b> pause · <b>H</b> hitboxes</div>' }),
            el('h3', { text: 'Touch', style: { marginTop: '14px' } }),
            el('div', { class: 'keys', html: '<div>Double-tap <b>UP</b> to jump</div><div>Double-tap <b>LEFT</b>/<b>RIGHT</b> to dash</div><div>Light → Light → … chains combos; Light → Heavy on hit</div>' })
          ]),
          el('section', { class: 'panel' }, [
            el('h3', { text: 'Floats ID' }),
            el('p', { class: 'lead dim', text: window.Floats && window.Floats.user
              ? `Signed in as ${window.Floats.displayName()}. Your campaign, champions and stats are saved to the cloud, and your achievements show in the Floats launcher.`
              : 'Sign in with a Floats ID to save your progress to the cloud, play on any device and track achievements in the Floats launcher.' }),
            el('div', { class: 'btn-row' }, [
              el('button', { class: 'btn', text: window.Floats && window.Floats.user ? 'Floats account' : 'Sign in', onclick: () => { if (window.Floats) window.Floats.openAccount().then(() => this.render()); } })
            ]),
            el('h3', { text: 'Data', style: { marginTop: '14px' } }),
            el('p', { class: 'lead dim', text: (window.Floats && window.Floats.user ? 'Progress is saved in this browser and in your Floats cloud save.' : 'Progress is saved in this browser.') + (REP.Storage.available ? '' : ' (Storage is unavailable here — progress will not persist.)') }),
            el('div', { class: 'btn-row' }, [
              el('button', { class: 'btn subtle', text: 'Reset settings', onclick: () => { REP.Storage.resetSettings(); this.render(); } }),
              el('button', { class: 'btn subtle', text: 'Erase all progress', onclick: () => confirmBox('Erase everything?', 'This deletes your campaign, unlocked champions and weapons, and statistics' + (window.Floats && window.Floats.user ? ', here and in your Floats cloud save. Achievements you have earned stay.' : '.'), 'Erase', () => { const s2 = REP.Storage.getSettings(); REP.Storage.wipeAll(); REP.Storage.saveSettings(s2); if (REP.Cloud) REP.Cloud.afterErase(); this.render(); }) })
            ]),
            el('details', { class: 'test-options' }, [
              el('summary', { text: 'Testing options' }),
              el('div', { class: 'btn-row' }, [
                el('button', { class: 'btn subtle', text: 'Unlock all champions', onclick: () => { Object.keys(REP.Characters.all).forEach((id) => REP.Campaign.unlock(id)); this.render(); } })
              ])
            ])
          ])
        ]));
      }
    }
  };

  /* -------- thumbnails -------- */
  function drawArenaThumb(c, a) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round((c.clientWidth || 160) * dpr); c.height = Math.round((c.clientHeight || 80) * dpr);
    REP.Stages.paintPreview(c.getContext('2d'), a, c.width, c.height);
  }

  function drawWeaponThumb(c, wp, have) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round((c.clientWidth || 90) * dpr); c.height = Math.round((c.clientHeight || 90) * dpr);
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const owner = Object.values(REP.Characters.all).find((d) => d.weapon === wp.id);
    const L = owner ? owner.look : REP.Characters.get('duelist').look;
    const col = have ? { metal: L.metal, metalDark: L.metalDark, handle: L.handle, glint: L.glint, accent: L.accent, facing: 1, ext: 1, time: 0 }
      : { noTint: true, metal: '#232327', metalDark: '#18181b', handle: '#1d1d20', glint: '#2a2a2e', accent: '#202024', facing: 1, ext: 1, time: 0 };
    const reach = (wp.length || 50) + (['spear', 'glaive', 'halberd'].includes(wp.draw) ? 30 : 10) + (wp.draw === 'scythe' ? 10 : 0);
    const s = Math.min(2.2, (c.width * 0.8) / Math.max(30, reach) / 1.0);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const ang = -Math.PI / 4;
    const x = c.width * 0.2, y = c.height * 0.8;
    REP.drawWeapon(g, wp, x, y, Math.cos(ang), Math.sin(ang), s, col);
  }

  REP.Screens = Screens;
})();
