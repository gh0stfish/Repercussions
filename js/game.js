/* REPERCUSSION — match controller: fixed-timestep loop, rounds, pause. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { el } = REP.U;

  const STEP = 1000 / 60;
  const ROUND_TIME = 99;
  const IDLE_INTENT = { mx: 0, mz: 0, crouch: false, jump: false, dash: 0, dodge: 0, block: false };

  /** Input source that never does anything (intro, round end, training dummy). */
  const NO_FIGHTERS = [];
  const NULL_SOURCE = { intent: () => IDLE_INTENT, consume: () => false, peek: () => false };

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
    hitstop: 0,
    slowmo: 0,
    debugHitboxes: false,

    init() {
      this.canvas = document.getElementById('game-canvas');
      this.settings = REP.Storage.getSettings();
      REP.Renderer.init(this.canvas);
      window.addEventListener('resize', () => { if (this.running) REP.Renderer.resize(); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.running && this.phase === 'fight') this.pause(true);
      });
      if (document.fonts && document.fonts.load) { document.fonts.load('40px "Anton"').catch(() => {}); document.fonts.load('700 40px "Cinzel"').catch(() => {}); }
    },

    /**
     * opts: { p1, p2, arena, difficulty, personality, mode: 'versus'|'campaign'|'quick',
     *         rounds, hpMul2, title, onEnd(result) → {title, message, next, nextLabel} }
     */
    start(opts) {
      this.opts = Object.assign({ p1: 'duelist', p2: 'warden', arena: 'hall', mode: 'quick', rounds: 2, difficulty: null }, opts || {});
      this.settings = REP.Storage.getSettings();
      this.debugHitboxes = !!this.settings.showHitboxes;
      REP.Renderer.resize();
      REP.Renderer.setArena(this.opts.arena);
      this.effects = new REP.Effects();
      this.effects.lowQuality = !!this.settings.lowQuality;
      this.hazards = new REP.Hazards();
      REP.Renderer.flat = !!this.settings.lowQuality;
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
      this.frameAvg = 16.7; this.slowFrames = 0; this.autoLow = 0;
      // how the match is won (feeds the coin rewards)
      this.mstats = { p: [{}, {}], perfect: 0, hpLeft: 0, seconds: 0 };
      this._musicForm = -1;
      if (REP.Audio && REP.Audio.startMusic) REP.Audio.startMusic(this.opts.arena);
      const loop = (now) => {
        if (!this.running) return;
        this.raf = requestAnimationFrame(loop);
        let dt = now - this.last;
        this.last = now;
        if (dt > 250) dt = 250; // tab was asleep; don't spiral
        // Automatic performance mode: if frames keep arriving late for about
        // three seconds, drop the paper overlay, then the extra particles,
        // so slower phones keep a steady pace.
        if (!this.paused && dt < 200) {
          this.frameAvg = (this.frameAvg || 16.7) + (dt - (this.frameAvg || 16.7)) * 0.02;
          this.slowFrames = this.frameAvg > 21 ? (this.slowFrames || 0) + 1 : 0;
          if (this.slowFrames > 180 && this.autoLow < 2) {
            this.autoLow = (this.autoLow || 0) + 1;
            if (this.autoLow === 1) REP.Renderer.flat = true;
            else this.effects.lowQuality = true;
            this.slowFrames = 0; this.frameAvg = 16.7;
          }
        }
        if (!this.paused) {
          this.acc += this.slowmo > 0 ? dt * 0.35 : dt;
          let steps = 0;
          while (this.acc >= STEP && steps < 5) { this.step(); this.acc -= STEP; steps++; }
          if (steps === 5) this.acc = 0;
        }
        // Fraction of the way to the next simulation step: the renderer draws
        // fighters between their last two states so motion stays smooth on
        // any refresh rate and in slow motion.
        this.alpha = this.paused ? 1 : Math.min(1, this.acc / STEP);
        REP.Renderer.render(this);
      };
      this.raf = requestAnimationFrame(loop);
    },

    stop() {
      this.running = false;
      REP.Renderer.camOverride = null; REP.Renderer.reality = null;
      cancelAnimationFrame(this.raf);
      REP.Input.unmount();
      if (REP.Audio && REP.Audio.stopMusic) REP.Audio.stopMusic();
      document.getElementById('game-overlay').innerHTML = '';
      document.getElementById('hud').innerHTML = '';
    },

    newRound() {
      this.round++;
      const o = this.opts;
      const diff = REP.AI && REP.AI.DIFFICULTY[o.difficulty || this.settings.difficulty];
      this.fighters = [
        new REP.Fighter(o.p1, 0, { ai: false, hpMul: o.hpMul1 || 1, dmgMul: o.dmgMul1 || 1 }),
        new REP.Fighter(o.p2, 1, { ai: true, hpMul: (o.hpMul2 || 1) * (diff ? diff.hp : 1), dmgMul: o.dmgMul2 || 1 })
      ];
      this.sources = [REP.Input, this.makeAI(this.fighters[1], this.fighters[0])];
      // chi powers (Story mode): the player learns one in chapter three, some champions wield one
      if (REP.Chi) { if (o.chi1) REP.Chi.attach(this.fighters[0], o.chi1); if (o.chi2) REP.Chi.attach(this.fighters[1], o.chi2, { gain: o.chiGain2 || 1 }); }
      // Campaign final boss: one continuous three-form encounter.
      this.boss = null;
      if (this.hazards) this.hazards.clear();
      REP.Renderer.camOverride = null;
      REP.Renderer.reality = null;
      if (o.boss && REP.Boss) {
        this.boss = new REP.Boss.BossController(this, this.fighters[1], this.fighters[0], { hpMul: (o.hpMul2 || 1) * (diff ? diff.hp : 1), difficulty: o.difficulty });
        if (!o.dummy) this.sources[1] = this.boss.makeAI({ difficulty: o.difficulty || this.settings.difficulty, personality: 'tactical' });
      }
      this.timer = ROUND_TIME;
      this.timerInfinite = !!o.infiniteTime;
      this.frame = 0;
      this.hitstop = 0;
      this.slowmo = 0;
      this.combo = { by: -1, hits: 0, dmg: 0, timer: 0 };
      this.phase = 'intro';
      this.phaseTime = 0;
      if (o.boss) this.announce('VHARZUN', 60, { sub: 'THE FINAL BATTLE · THREE FORMS' });
      else this.announce(`ROUND ${this.round}`, 60, { sub: this.round === 1 ? (o.title || REP.Renderer.arena.name).toUpperCase() : (this.round === 3 ? 'FINAL ROUND' : null) });
      REP.Renderer.resetCamera(700);
      this.alpha = 1;
      if (REP.Audio && REP.Audio.play) REP.Audio.play('round');
    },

    makeAI(self, opp) {
      if (this.opts.dummy || !REP.AI) return NULL_SOURCE;
      return new REP.AI(self, opp, { difficulty: this.opts.difficulty || this.settings.difficulty, personality: this.opts.personality || self.def.personality });
    },

    announce(text, dur, extra) {
      this.announcement = Object.assign({ text, dur, t: 0 }, extra || {});
    },

    popText(f, str, color, big) {
      if (this.effects) this.effects.text(f.x, f.z, f.y + f.height + 18, str, color, big);
    },

    /** Count a match event for a side (hits, counters, parries, throws, spam...). */
    track(side, key, n) {
      const s = this.mstats && this.mstats.p[side];
      if (s) s[key] = (s[key] || 0) + (n === undefined ? 1 : n);
    },

    registerHit(att, def, dmg) {
      const c = this.combo;
      if (c.by === att.side && c.timer > 0) { c.hits++; c.dmg += dmg; } else { c.by = att.side; c.hits = 1; c.dmg = dmg; }
      this.track(att.side, 'hits');
      const ms = this.mstats && this.mstats.p[att.side];
      if (ms) ms.maxCombo = Math.max(ms.maxCombo || 0, c.hits);
      if (REP.Chi) REP.Chi.onHit(att, def);
      c.timer = 70;
      // the running count lives in the HUD; no per-hit popups over the fighters
    },

    onKO(att, def) {
      if (this.phase !== 'fight') return;
      if (this.boss && def === this.boss.f) this.boss.onFinalKO();
      this.slowmo = 80;
      this.hitstop = Math.max(this.hitstop, 14);
      REP.Renderer.addShake(16);
      if (this.effects) { this.effects.screenFlash = 6; this.effects.screenFlashColor = '#ffffff'; }
      if (REP.Audio && REP.Audio.play) REP.Audio.play('ko');
      this.endRound('ko');
    },

    step() {
      this.frame++;
      this.phaseTime++;
      if (this.slowmo > 0) this.slowmo--;
      const [a, b] = this.fighters;

      if (this.announcement) {
        this.announcement.t++;
        if (this.announcement.dur && this.announcement.t >= this.announcement.dur) this.announcement = null;
      }
      if (this.combo.timer > 0) this.combo.timer--;

      for (let i = 0; i < this.fighters.length; i++) this.fighters[i].snapshot();
      REP.Renderer.snapshotCamera();
      // Time Lock counts game time (hit-stop included), so it lasts exactly
      // 180 steps = 3 seconds, and always ends.
      for (let i = 0; i < this.fighters.length; i++) {
        const f = this.fighters[i];
        if (f.timeLock > 0 && --f.timeLock === 0) {
          if (this.sources[i] === REP.Input) REP.Input.clearBuffer(); // control returns cleanly
          if (this.effects) this.effects.shatter(f.x, f.z, f.height * 0.6, '#8fe3ff');
          if (REP.Audio && REP.Audio.play) REP.Audio.play('unlock');
        }
      }
      // Hit-stop: freeze the fighters for a few frames to sell the impact.
      // It always counts down, and the combat code caps it, so it can never
      // freeze the game. Input buffers are not aged while frozen.
      if (this.hitstop > 0) {
        this.hitstop--;
        for (let i = 0; i < this.fighters.length; i++) if (this.fighters[i].hitShake > 0) this.fighters[i].hitShake--;
        this.effects.update(NO_FIGHTERS);
        REP.Renderer.updateAmbient();
        return;
      }
      REP.Input.tick();
      for (let i = 0; i < this.fighters.length; i++) this.fighters[i].hitShake = 0;

      if (this.phase === 'intro') {
        if (this.phaseTime === 62) { this.announce('FIGHT!', 40, { burst: true, size: 110 }); if (REP.Audio && REP.Audio.play) REP.Audio.play('fight'); }
        if (this.phaseTime >= 80) { this.phase = 'fight'; this.phaseTime = 0; }
      } else if (this.phase === 'fight') {
        if (!this.timerInfinite) this.timer -= 1 / 60;
        if (this.timer <= 0) { this.timer = 0; this.endRound('time'); }
      } else if (this.phase === 'roundEnd') {
        this.roundEndStep();
      }

      const live = this.phase === 'fight';
      if (!live) REP.Input.clearBuffer();
      for (let i = 0; i < 2; i++) {
        const f = this.fighters[i], opp = this.fighters[1 - i];
        const src = live ? this.sources[i] : NULL_SOURCE;
        if (src.think) src.think(this);
        f.control(src, opp);
        f.update();
      }
      if (this.boss) this.boss.update(this);
      if (REP.Chi) REP.Chi.update(this);
      REP.Renderer.tickReality();
      this.hazards.update(this);
      REP.Combat.resolve(this);
      this.effects.update(this.fighters);
      REP.Renderer.updateCamera(this.fighters);
      REP.Renderer.updateAmbient();
      if (this.frame % 30 === 0) this.updateMusic();
    },

    /** Drive the score's intensity from the state of the fight. */
    updateMusic() {
      const A = REP.Audio;
      if (!A || !A.setIntensity) return;
      if (this.phase !== 'fight') { A.setIntensity(this.phase === 'intro' ? 1 : 0); return; }
      const [a, b] = this.fighters;
      const low = Math.min(a.hp / a.maxHp, b.hp / b.maxHp);
      let lv = 1;
      if (low < 0.65 || this.round > 1) lv = 2;
      const decider = this.roundWins[0] === this.roundsToWin - 1 && this.roundWins[1] === this.roundsToWin - 1;
      if (low < 0.3 || decider) lv = 3;
      if (this.boss) {
        const form = this.boss.form || 0;
        if (A.setBossForm && this._musicForm !== form) { this._musicForm = form; A.setBossForm(form); }
        lv = Math.max(lv, Math.min(3, 2 + form));
      }
      A.setIntensity(lv);
    },

    endRound(reason) {
      if (this.phase !== 'fight') return;
      const [a, b] = this.fighters;
      let winner = -1;
      if (a.hp > b.hp) winner = 0; else if (b.hp > a.hp) winner = 1;
      if (winner >= 0) this.roundWins[winner]++;
      this.phase = 'roundEnd';
      this.hazards.clear();
      for (const f of this.fighters) if (f.timeLock > 0) f.timeLock = 1;
      if (this.boss) { this.boss.abort(); REP.Renderer.camOverride = null; }
      this.phaseTime = 0;
      this.lastRoundWinner = winner;
      this.endReason = reason;
      const perfect = winner >= 0 && this.fighters[winner].hp >= this.fighters[winner].maxHp;
      if (this.mstats) {
        if (perfect && winner === 0) this.mstats.perfect++;
        this.mstats.seconds += this.frame / 60;
        this.mstats.hpLeft = a.hp / a.maxHp;
      }
      this.announce(reason === 'time' ? 'TIME' : 'K.O.', 100, { burst: reason !== 'time', size: 128, sub: perfect ? 'PERFECT' : null });
      if (this.roundWins[0] >= this.roundsToWin || this.roundWins[1] >= this.roundsToWin) this.matchOver = true;
    },

    roundEndStep() {
      const t = this.phaseTime;
      const w = this.lastRoundWinner;
      if (t === 70) {
        // Victory and defeat poses.
        this.fighters.forEach((f, i) => {
          if (i === w && !f.dead) { f.setState('victory'); f.vx = 0; }
          else if (w >= 0 && !f.dead && i !== w) { f.setState('defeat'); f.dead = true; }
        });
        if (w >= 0) {
          const name = this.fighters[w].name.toUpperCase();
          this.announce(this.matchOver ? `${name} WINS` : `${name}`, 90, { size: 64, sub: this.matchOver ? null : 'TAKES THE ROUND' });
          if (REP.Audio && REP.Audio.play) REP.Audio.play(w === 0 ? 'win' : 'lose');
        } else this.announce('DRAW', 80, { size: 90 });
      }
      if (t >= 190) {
        if (this.matchOver) this.finishMatch(); else this.newRound();
      }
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
      if (REP.Audio && REP.Audio.setPaused) REP.Audio.setPaused(on);
      if (!on) { this.last = performance.now(); return; }
      REP.Input.releaseAll();
      const keys = REP.Input.usingTouch ? '' :
        '<p class="pause-keys"><b>A</b>/<b>D</b> move · <b>W</b>/<b>Space</b> jump · <b>S</b> crouch · double-tap <b>A</b>/<b>D</b> dash<br><b>Q</b> dodge back · <b>E</b> dodge front · <b>J</b> light · <b>K</b> heavy · <b>L</b> block · <b>I</b> grab · <b>H</b> hitboxes</p>' +
        '<p class="pause-keys pause-routes"><b>S+J</b> low strike · <b>S+K</b> low reap · <b>back+K</b> rising strike · <b>S+L</b> low guard · string <b>J J J</b> then <b>K</b> on hit = finisher · strike out of a dodge = dash strike (closes the gap) · strike after a parry = riposte (parry stuns for ½ s)</p>';
      const modal = el('div', { class: 'game-modal' }, [
        el('div', { class: 'modal-card' }, [
          el('h3', { text: 'Paused' }),
          keys ? el('div', { html: keys }) : null,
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
      const back = this.opts.quitTo || (this.opts.mode === 'campaign' ? 'campaign' : (this.opts.mode === 'versus' ? 'versus' : 'menu'));
      REP.UI.go(back);
    },

    showResult(playerWon) {
      const ov = document.getElementById('game-overlay');
      if (REP.Audio && REP.Audio.setPaused) REP.Audio.setPaused(true);
      const res = { playerWon, opts: this.opts, roundWins: this.roundWins.slice(), stats: this.mstats };
      if (playerWon) {
        // Feeds the Flawless and Brutal Honesty achievements.
        const st = REP.Storage.getStats();
        if (this.roundWins[1] === 0) st.perfectWins = (st.perfectWins || 0) + 1;
        if (this.opts.difficulty === 'brutal') st.brutalWins = (st.brutalWins || 0) + 1;
        REP.Storage.saveStats(st);
      }
      const extra = (this.opts.onEnd && this.opts.onEnd(res)) || {};
      const actions = [];
      if (extra.next) actions.push(el('button', { class: 'btn primary', text: extra.nextLabel || 'Continue', onclick: extra.next }));
      if (!extra.noRematch) actions.push(el('button', { class: 'btn' + (extra.next ? '' : ' primary'), text: extra.retryLabel || 'Rematch', onclick: () => { this.stop(); this.start(this.opts); } }));
      actions.push(el('button', { class: 'btn', text: extra.quitLabel || 'Quit', onclick: () => this.quit() }));
      const winnerId = playerWon ? this.opts.p1 : this.opts.p2;
      const winner = REP.Characters.get(winnerId);
      const portrait = el('canvas', { class: 'result-portrait', 'aria-hidden': 'true' });
      const modal = el('div', { class: 'game-modal result ' + (playerWon ? 'win' : 'lose') }, [
        el('div', { class: 'result-stamp', text: playerWon ? 'WIN' : 'K.O.' }),
        el('div', { class: 'modal-card' }, [
          portrait,
          el('div', { class: 'result-body' }, [
            el('div', { class: 'result-kicker', text: playerWon ? 'VICTORY' : 'DEFEAT' }),
            el('h3', { text: extra.title || (playerWon ? 'You prevail' : 'You have fallen') }),
            el('div', { class: 'result-score', html: '<b>' + this.roundWins[0] + '</b><i>—</i><b>' + this.roundWins[1] + '</b><small>' + (winner && winner.name ? winner.name : '') + (playerWon && this.roundWins[1] === 0 ? ' · flawless' : '') + '</small>' }),
            extra.message ? el('p', { class: 'result-msg', html: extra.message }) : null,
            el('div', { class: 'modal-actions' }, actions)
          ])
        ])
      ]);
      ov.append(modal);
      // The winner strikes a victory pose beside the result.
      requestAnimationFrame(() => { try { REP.Renderer.drawPortrait(portrait, winnerId, { pose: 'victory', time: 40 }); } catch (e) { portrait.remove(); } });
    }
  };

  REP.Game = Game;
  REP.NULL_SOURCE = NULL_SOURCE;
})();
