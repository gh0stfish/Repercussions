/* REPERCUSSION — match controller: fixed-timestep loop, rounds, pause. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { el } = REP.U;

  const STEP = 1000 / 60;
  const ROUND_TIME = 99;
  const IDLE_INTENT = { mx: 0, mz: 0, jump: false, dash: 0, block: false };

  const Game = {
    canvas: null,
    running: false,
    paused: false,
    raf: 0,
    acc: 0,
    last: 0,
    frame: 0,
    fighters: [],
    effects: null,
    announcement: null,
    settings: null,
    opts: null,

    init() {
      this.canvas = document.getElementById('game-canvas');
      this.settings = REP.Storage.getSettings();
      REP.Renderer.init(this.canvas);
      window.addEventListener('resize', () => { if (this.running) REP.Renderer.resize(); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.running && this.phase === 'fight') this.pause(true);
      });
      if (document.fonts && document.fonts.load) document.fonts.load('40px "Anton"').catch(() => {});
    },

    /**
     * opts: { p1, p2, arena, difficulty, mode: 'versus'|'campaign'|'quick', rounds, onEnd(result) }
     */
    start(opts) {
      this.opts = Object.assign({ p1: 'duelist', p2: 'warden', arena: 'hall', mode: 'quick', rounds: 2 }, opts || {});
      this.settings = REP.Storage.getSettings();
      REP.Renderer.resize();
      REP.Renderer.setArena(this.opts.arena);
      this.roundsToWin = this.opts.rounds;
      this.roundWins = [0, 0];
      this.round = 0;
      this.matchOver = false;
      this.buildOverlay();
      REP.Input.mount();
      this.newRound();
      this.running = true;
      this.paused = false;
      this.last = performance.now();
      this.acc = 0;
      const loop = (now) => {
        if (!this.running) return;
        this.raf = requestAnimationFrame(loop);
        let dt = now - this.last;
        this.last = now;
        if (dt > 250) dt = 250; // tab was asleep; don't spiral
        if (!this.paused) {
          this.acc += dt;
          let steps = 0;
          while (this.acc >= STEP && steps < 5) { this.step(); this.acc -= STEP; steps++; }
          if (steps === 5) this.acc = 0;
        }
        REP.Renderer.render(this);
      };
      this.raf = requestAnimationFrame(loop);
    },

    stop() {
      this.running = false;
      cancelAnimationFrame(this.raf);
      REP.Input.unmount();
      document.getElementById('game-overlay').innerHTML = '';
      document.getElementById('hud').innerHTML = '';
    },

    newRound() {
      this.round++;
      this.fighters = [
        new REP.Fighter(this.opts.p1, 0, { ai: false }),
        new REP.Fighter(this.opts.p2, 1, { ai: true })
      ];
      this.timer = ROUND_TIME;
      this.frame = 0;
      this.phase = 'intro';
      this.phaseTime = 0;
      this.announce(`ROUND ${this.round}`, 60, { sub: this.round === 1 ? REP.Renderer.arena.name.toUpperCase() : null });
      REP.Renderer.camX = 700;
    },

    announce(text, dur, extra) {
      this.announcement = Object.assign({ text, dur, t: 0 }, extra || {});
    },

    step() {
      this.frame++;
      this.phaseTime++;
      const [a, b] = this.fighters;

      if (this.announcement) {
        this.announcement.t++;
        if (this.announcement.dur && this.announcement.t >= this.announcement.dur) this.announcement = null;
      }

      if (this.phase === 'intro') {
        if (this.phaseTime === 62) this.announce('FIGHT!', 40, { burst: true, size: 110 });
        if (this.phaseTime >= 80) { this.phase = 'fight'; this.phaseTime = 0; }
      } else if (this.phase === 'fight') {
        this.timer -= 1 / 60;
        if (this.timer <= 0) { this.timer = 0; this.endRound('time'); }
      } else if (this.phase === 'roundEnd') {
        if (this.phaseTime >= 150) {
          if (this.matchOver) this.finishMatch(); else this.newRound();
        }
      }

      REP.Input.tick();
      const live = this.phase === 'fight';
      const playerIntent = live ? REP.Input.intent() : IDLE_INTENT;
      if (!live) REP.Input.clearBuffer();
      for (const f of this.fighters) {
        const opp = f === a ? b : a;
        f.applyMovement(f.isAI ? IDLE_INTENT : playerIntent, opp);
        f.update();
      }
      REP.Renderer.updateCamera(this.fighters);
      REP.Renderer.updateAmbient();
    },

    endRound(reason) {
      if (this.phase !== 'fight') return;
      const [a, b] = this.fighters;
      let winner = -1;
      if (a.hp > b.hp) winner = 0; else if (b.hp > a.hp) winner = 1;
      if (winner >= 0) this.roundWins[winner]++;
      this.phase = 'roundEnd';
      this.phaseTime = 0;
      this.lastRoundWinner = winner;
      this.announce(reason === 'time' ? 'TIME' : 'K.O.', 110, { burst: reason !== 'time', size: 120 });
      if (this.roundWins[0] >= this.roundsToWin || this.roundWins[1] >= this.roundsToWin) this.matchOver = true;
    },

    finishMatch() {
      this.phase = 'over';
      const playerWon = this.roundWins[0] > this.roundWins[1];
      this.showResult(playerWon);
    },

    /* ---------- DOM overlay: pause button, pause menu, results ---------- */
    buildOverlay() {
      const ov = document.getElementById('game-overlay');
      ov.innerHTML = '';
      const pauseBtn = el('button', { class: 'pause-btn', 'aria-label': 'Pause', html: '<span></span><span></span>' });
      pauseBtn.addEventListener('click', () => this.pause(!this.paused));
      ov.append(pauseBtn);
    },

    pause(on) {
      if (!this.running || this.phase === 'over') return;
      this.paused = on;
      const ov = document.getElementById('game-overlay');
      const existing = ov.querySelector('.game-modal');
      if (existing) existing.remove();
      if (!on) { this.last = performance.now(); return; }
      const modal = el('div', { class: 'game-modal' }, [
        el('div', { class: 'modal-card' }, [
          el('h3', { text: 'Paused' }),
          el('div', { class: 'modal-actions' }, [
            el('button', { class: 'btn primary', text: 'Resume', onclick: () => this.pause(false) }),
            el('button', { class: 'btn', text: 'Restart', onclick: () => { this.stop(); this.start(this.opts); } }),
            el('button', { class: 'btn', text: 'Quit', onclick: () => this.quit() })
          ])
        ])
      ]);
      ov.append(modal);
    },

    quit() {
      const back = this.opts.mode === 'campaign' ? 'campaign' : (this.opts.mode === 'versus' ? 'versus' : 'menu');
      REP.UI.go(back);
    },

    showResult(playerWon) {
      const ov = document.getElementById('game-overlay');
      const res = { playerWon, opts: this.opts };
      const extra = (this.opts.onEnd && this.opts.onEnd(res)) || {};
      const actions = [];
      if (extra.next) actions.push(el('button', { class: 'btn primary', text: extra.nextLabel || 'Continue', onclick: extra.next }));
      actions.push(el('button', { class: 'btn' + (extra.next ? '' : ' primary'), text: 'Rematch', onclick: () => { this.stop(); this.start(this.opts); } }));
      actions.push(el('button', { class: 'btn', text: 'Quit', onclick: () => this.quit() }));
      const modal = el('div', { class: 'game-modal result ' + (playerWon ? 'win' : 'lose') }, [
        el('div', { class: 'modal-card' }, [
          el('div', { class: 'result-kicker', text: playerWon ? 'VICTORY' : 'DEFEAT' }),
          el('h3', { text: extra.title || (playerWon ? 'You prevail' : 'You have fallen') }),
          extra.message ? el('p', { class: 'result-msg', html: extra.message }) : null,
          el('div', { class: 'modal-actions' }, actions)
        ])
      ]);
      ov.append(modal);
    }
  };

  REP.Game = Game;
})();
