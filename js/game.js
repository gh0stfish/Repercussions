/* REPERCUSSION — game screen (placeholder arena for milestone 1) */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const Game = {
    canvas: null,
    ctx: null,
    running: false,
    raf: 0,

    init() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      window.addEventListener('resize', () => this.resize());
    },

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth, h = window.innerHeight;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.dpr = dpr;
    },

    start() {
      this.resize();
      const overlay = document.getElementById('game-overlay');
      overlay.innerHTML = '';
      const exit = document.createElement('button');
      exit.className = 'btn';
      exit.textContent = 'Exit';
      Object.assign(exit.style, { position: 'absolute', top: '12px', right: '12px' });
      exit.addEventListener('click', () => REP.UI.go('menu'));
      overlay.append(exit);
      this.running = true;
      const loop = (t) => {
        if (!this.running) return;
        this.drawPlaceholder(t / 1000);
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    },

    stop() {
      this.running = false;
      cancelAnimationFrame(this.raf);
      document.getElementById('game-overlay').innerHTML = '';
    },

    drawPlaceholder(t) {
      const { ctx, canvas } = this;
      const w = canvas.width, h = canvas.height;
      ctx.fillStyle = '#0a0a0b';
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h * 0.7, 10, w / 2, h * 0.7, w * 0.6);
      g.addColorStop(0, 'rgba(208,20,44,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f2efe9';
      ctx.lineWidth = 2 * this.dpr;
      ctx.beginPath(); ctx.moveTo(0, h * 0.75); ctx.lineTo(w, h * 0.75); ctx.stroke();
      ctx.fillStyle = '#f2efe9';
      ctx.font = `${Math.round(h * 0.09)}px Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.globalAlpha = 0.6 + Math.sin(t * 3) * 0.2;
      ctx.fillText('ARENA', w / 2, h * 0.45);
      ctx.globalAlpha = 1;
    }
  };

  REP.Game = Game;
})();
