/* REPERCUSSION — bootstrap & navigation */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const UI = {
    current: 'menu',
    busy: false,

    go(name, opts) {
      if (this.busy || name === this.current) return;
      const wipe = document.getElementById('transition-wipe');
      const swap = () => this._show(name, opts);
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) { swap(); return; }
      this.busy = true;
      wipe.className = 'in';
      setTimeout(() => {
        swap();
        wipe.className = 'out';
        setTimeout(() => { wipe.className = ''; this.busy = false; }, 380);
      }, 300);
    },

    _show(name, opts) {
      const prev = this.current;
      if (prev === 'game' && REP.Game) REP.Game.stop();
      if (REP.Screens && REP.Screens.Portraits) REP.Screens.Portraits.clear();
      document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.dataset.screen === name));
      this.current = name;
      document.body.classList.toggle('in-game', name === 'game');
      // The Floats ID button sits in the bottom corner of the main menu and settings only,
      // never over fighter pickers or a fight.
      if (window.Floats) window.Floats.showCorner(name === 'menu' || name === 'settings');
      if (name === 'menu') { MenuFx.start(); MenuHero.pick(); renderRecord(); } else MenuFx.stop();
      if (name === 'game') REP.Game.start(opts);
      else if (REP.Screens && REP.Screens[name]) REP.Screens[name].enter(opts);
    }
  };

  /* Ambient embers + drifting ash behind the main menu. */
  const MenuFx = {
    canvas: null, ctx: null, parts: [], raf: 0, on: false,
    init() {
      this.canvas = document.getElementById('menu-canvas');
      this.ctx = this.canvas.getContext('2d');
      window.addEventListener('resize', () => this.resize());
      this.resize();
    },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.canvas.width = Math.round(window.innerWidth * dpr);
      this.canvas.height = Math.round(window.innerHeight * dpr);
      this.dpr = dpr;
    },
    spawn(initial) {
      const w = this.canvas.width, h = this.canvas.height;
      return {
        x: Math.random() * w,
        y: initial ? Math.random() * h : h + 10,
        vy: -(0.2 + Math.random() * 0.8) * this.dpr,
        vx: (Math.random() - 0.3) * 0.4 * this.dpr,
        r: (0.6 + Math.random() * 2.2) * this.dpr,
        red: Math.random() < 0.55,
        a: 0.2 + Math.random() * 0.6
      };
    },
    start() {
      if (this.on) return;
      this.on = true;
      if (!this.parts.length) for (let i = 0; i < 60; i++) this.parts.push(this.spawn(true));
      const loop = () => {
        if (!this.on) return;
        this.draw();
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    },
    stop() { this.on = false; cancelAnimationFrame(this.raf); },
    draw() {
      const { ctx, canvas } = this;
      MenuHero.draw();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i];
        p.x += p.vx; p.y += p.vy;
        if (p.y < -10) this.parts[i] = this.spawn(false);
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.red ? '#b8333a' : '#e8dfc9';
        ctx.fillRect(p.x, p.y, p.r, p.r);
      }
      ctx.globalAlpha = 1;
    }
  };

  /* A champion from the player's collection looms in silhouette against the blood moon. */
  const MenuHero = {
    canvas: null, id: 'duelist', t: 0, last: 0,
    pick() {
      this.canvas = this.canvas || document.getElementById('menu-hero');
      const C = REP.Characters;
      const ids = C.playableIds().filter((id) => id !== 'warden');
      const champs = ids.filter((id) => C.CHAMPIONS[id] || id === C.bossId);
      const pool = champs.length ? champs : ids;
      this.id = pool[Math.floor(Math.random() * pool.length)] || 'duelist';
      this.t = 0;
    },
    draw() {
      if (!this.canvas || !REP.Renderer || !REP.Renderer.drawPortrait) return;
      const now = performance.now();
      if (now - this.last < 33) return; // 30 fps is plenty for a slow idle sway
      this.last = now;
      this.t += 1;
      try { REP.Renderer.drawPortrait(this.canvas, this.id, { silhouette: true, time: this.t * 2, flip: true }); } catch (e) { this.canvas = null; }
    }
  };

  /** One line of progress under the logo: champions, wins, the run in progress. */
  function renderRecord() {
    const el = document.getElementById('menu-record');
    if (!el || !REP.Storage) return;
    const C = REP.Characters, st = REP.Storage.getStats();
    const owned = REP.Storage.getUnlocks().characters.filter((id) => C.CHAMPIONS[id]).length;
    const camp = REP.Campaign && REP.Campaign.get();
    const parts = [
      '<span><b>' + owned + '</b>/' + C.championIds.length + ' champions</span>',
      '<span><b>' + (st.wins || 0) + '</b> wins</span>'
    ];
    if (camp && !camp.completed) parts.push('<span class="hot">Run in progress · fight <b>' + Math.min(camp.index + 1, 11) + '</b>/11</span>');
    else if (st.campaignsCompleted) parts.push('<span><b>' + st.campaignsCompleted + '</b>× Collector defeated</span>');
    el.innerHTML = parts.join('<i></i>');
  }

  function boot() {
    document.querySelectorAll('[data-nav]').forEach((b) => {
      b.addEventListener('click', () => {
        if (REP.Audio && REP.Audio.ui) REP.Audio.ui('click');
        UI.go(b.dataset.nav);
      });
    });
    // Hardware/browser back button → return to menu instead of leaving the page.
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && UI.current !== 'menu' && UI.current !== 'game') UI.go('menu');
    });
    // Prevent pinch-zoom & double-tap zoom on iOS.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

    REP.Input.init();
    REP.Game.init();
    MenuFx.init();
    MenuHero.pick();
    renderRecord();
    MenuFx.start();
    if (REP.FloatsBoot) REP.FloatsBoot();
  }

  REP.UI = UI;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
