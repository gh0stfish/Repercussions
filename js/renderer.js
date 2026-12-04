/* REPERCUSSION — canvas renderer (arena, fighters, HUD, announcements).
 * Pure drawing: reads game state, never changes combat state. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp, lerp } = REP.U;

  const FONT = '"Anton", Impact, "Arial Narrow Bold", sans-serif';
  const LOGICAL_H = 540, MIN_W = 960;
  const FLOOR_BACK = 372, FLOOR_FRONT = 478;

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  /* ---------------------------------------------------------------
   * Arena themes. `far` draws the parallax backdrop (logical units),
   * `ambient` returns a particle spawner.
   * --------------------------------------------------------------- */
  const ARENAS = {
    hall: {
      id: 'hall', name: 'The Crimson Hall',
      sky: ['#140608', '#2a070d', '#09090a'], floor: ['#1a1213', '#0b0909'], floorLine: 'rgba(208,20,44,0.25)',
      ambient: 'embers',
      far(ctx, w, h) {
        // moon window
        const mx = w * 0.5, my = 150;
        const g = ctx.createRadialGradient(mx, my, 10, mx, my, 260);
        g.addColorStop(0, 'rgba(255,60,80,0.55)'); g.addColorStop(0.35, 'rgba(160,10,30,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#d0142c';
        ctx.beginPath(); ctx.arc(mx, my, 92, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0a0506';
        ctx.fillRect(mx - 4, my - 96, 8, 192); ctx.fillRect(mx - 96, my - 4, 192, 8);
        // columns + banners
        for (let x = 40; x < w; x += 210) {
          ctx.fillStyle = '#0c0607';
          ctx.fillRect(x, 20, 46, FLOOR_BACK - 20);
          ctx.fillStyle = '#16090b';
          ctx.fillRect(x + 6, 20, 6, FLOOR_BACK - 20);
          ctx.fillStyle = '#7a0716';
          ctx.beginPath();
          ctx.moveTo(x + 60, 40); ctx.lineTo(x + 104, 40); ctx.lineTo(x + 104, 210); ctx.lineTo(x + 82, 190); ctx.lineTo(x + 60, 210);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(242,239,233,0.25)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x + 82, 100, 12, 0, Math.PI * 2); ctx.stroke();
        }
        // back wall base
        ctx.fillStyle = '#060404'; ctx.fillRect(0, FLOOR_BACK - 30, w, 40);
      }
    },
    rooftop: {
      id: 'rooftop', name: 'Bloodline Rooftops',
      sky: ['#3a0610', '#8c0c1e', '#1a0508'], floor: ['#151517', '#08080a'], floorLine: 'rgba(242,239,233,0.12)',
      ambient: 'rain',
      far(ctx, w, h) {
        ctx.fillStyle = 'rgba(255,220,200,0.9)';
        ctx.beginPath(); ctx.arc(w * 0.68, 120, 58, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(140,12,30,0.5)';
        ctx.beginPath(); ctx.arc(w * 0.68 + 18, 110, 50, 0, Math.PI * 2); ctx.fill();
        const rng = REP.U.mulberry32(77);
        for (let layer = 0; layer < 2; layer++) {
          let x = -20;
          ctx.fillStyle = layer ? '#070607' : '#1d0a0d';
          while (x < w) {
            const bw = 40 + rng() * 80, bh = (layer ? 90 : 150) + rng() * (layer ? 130 : 120);
            ctx.fillRect(x, FLOOR_BACK - bh, bw, bh + 10);
            if (layer) {
              ctx.fillStyle = 'rgba(255,60,80,0.55)';
              for (let wy = FLOOR_BACK - bh + 10; wy < FLOOR_BACK - 10; wy += 16)
                for (let wx = x + 6; wx < x + bw - 8; wx += 12)
                  if (rng() < 0.18) ctx.fillRect(wx, wy, 4, 6);
              ctx.fillStyle = '#070607';
            }
            if (rng() < 0.3) ctx.fillRect(x + bw * 0.4, FLOOR_BACK - bh - 30, 3, 30);
            x += bw + rng() * 14;
          }
        }
        ctx.fillStyle = '#0d0d0f'; ctx.fillRect(0, FLOOR_BACK - 14, w, 24);
        ctx.fillStyle = '#26262a'; ctx.fillRect(0, FLOOR_BACK - 14, w, 3);
      }
    },
    vault: {
      id: 'vault', name: 'The Collector\'s Vault',
      sky: ['#07070a', '#111016', '#050506'], floor: ['#121216', '#060608'], floorLine: 'rgba(232,194,106,0.12)',
      ambient: 'dust',
      far(ctx, w, h) {
        // display cases holding trophies of fallen champions
        for (let x = 30; x < w; x += 150) {
          ctx.fillStyle = '#0d0c10'; ctx.fillRect(x, 70, 110, FLOOR_BACK - 80);
          const g = ctx.createLinearGradient(0, 80, 0, 300);
          g.addColorStop(0, 'rgba(232,194,106,0.18)'); g.addColorStop(1, 'rgba(232,194,106,0)');
          ctx.fillStyle = g; ctx.fillRect(x + 8, 80, 94, 220);
          ctx.strokeStyle = 'rgba(232,194,106,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(x + 8, 80, 94, 220);
          // trophy weapon silhouette
          ctx.strokeStyle = 'rgba(242,239,233,0.55)'; ctx.lineWidth = 3;
          const k = (x / 150) % 3;
          ctx.beginPath();
          if (k < 1) { ctx.moveTo(x + 55, 100); ctx.lineTo(x + 55, 280); ctx.moveTo(x + 40, 250); ctx.lineTo(x + 70, 250); }
          else if (k < 2) { ctx.moveTo(x + 30, 270); ctx.lineTo(x + 80, 110); ctx.moveTo(x + 70, 110); ctx.lineTo(x + 92, 126); ctx.lineTo(x + 80, 150); }
          else { ctx.arc(x + 55, 170, 34, Math.PI * 0.2, Math.PI * 1.6); ctx.moveTo(x + 55, 204); ctx.lineTo(x + 55, 285); }
          ctx.stroke();
          ctx.fillStyle = '#d0142c'; ctx.fillRect(x + 40, 304, 30, 4);
        }
        // hanging chains
        ctx.strokeStyle = 'rgba(120,120,130,0.4)'; ctx.lineWidth = 2;
        for (let x = 100; x < w; x += 150) {
          ctx.beginPath();
          for (let y = 0; y < 60; y += 8) { ctx.moveTo(x, y); ctx.lineTo(x, y + 5); }
          ctx.stroke();
        }
      }
    },
    shrine: {
      id: 'shrine', name: 'Ashen Shrine',
      sky: ['#1a1a1d', '#2e2a2a', '#0c0b0b'], floor: ['#1c1917', '#0b0a09'], floorLine: 'rgba(242,239,233,0.08)',
      ambient: 'petals',
      far(ctx, w, h) {
        ctx.fillStyle = 'rgba(242,239,233,0.85)';
        ctx.beginPath(); ctx.arc(w * 0.3, 110, 46, 0, Math.PI * 2); ctx.fill();
        // misty mountains
        ctx.fillStyle = '#26231f';
        ctx.beginPath(); ctx.moveTo(0, FLOOR_BACK);
        for (let x = 0; x <= w; x += 60) ctx.lineTo(x, 200 + Math.sin(x * 0.011) * 50 + Math.sin(x * 0.037) * 20);
        ctx.lineTo(w, FLOOR_BACK); ctx.fill();
        // gates
        for (let x = 120; x < w; x += 420) {
          ctx.fillStyle = '#8a0b1b';
          ctx.fillRect(x, 150, 14, FLOOR_BACK - 150); ctx.fillRect(x + 150, 150, 14, FLOOR_BACK - 150);
          ctx.fillRect(x - 24, 140, 212, 14); ctx.fillRect(x - 6, 172, 176, 9);
          ctx.fillStyle = '#0b0a09'; ctx.fillRect(x - 30, 132, 224, 8);
        }
        ctx.fillStyle = '#100e0d'; ctx.fillRect(0, FLOOR_BACK - 10, w, 20);
      }
    }
  };

  /* ---------------------------------------------------------------
   * Renderer
   * --------------------------------------------------------------- */
  const Renderer = {
    canvas: null, ctx: null, dpr: 1, k: 1, viewW: MIN_W, viewH: LOGICAL_H, offY: 0,
    camX: 700, shake: 0, shakeX: 0, shakeY: 0,
    arena: ARENAS.hall, bg: null, bgKey: '',
    ambient: [],
    FLOOR_BACK, FLOOR_FRONT, FONT, ARENAS, shade,

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.resize();
    },

    resize() {
      const lowPower = REP.Storage && REP.Storage.getSettings().lowQuality;
      const dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 2);
      const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.dpr = dpr;
      const W = this.canvas.width, H = this.canvas.height;
      let k = H / LOGICAL_H;
      if (W / k < MIN_W) k = W / MIN_W;
      this.k = k;
      this.viewW = W / k;
      this.viewH = H / k;
      this.offY = (this.viewH - LOGICAL_H) / 2;
      this.bgKey = '';
    },

    setArena(id) {
      this.arena = ARENAS[id] || ARENAS.hall;
      this.bgKey = '';
      this.ambient.length = 0;
    },

    depthScale(z) { return 0.86 + 0.14 * (z / REP.ARENA.depth); },
    groundY(z) { return FLOOR_BACK + (FLOOR_FRONT - FLOOR_BACK) * (z / REP.ARENA.depth); },
    sx(x) { return x - this.camX + this.viewW / 2; },

    /* The camera is simulated per step (camSim) and drawn interpolated (camX). */
    camSim: 700, camPrev: 700,
    resetCamera(x) { this.camX = this.camSim = this.camPrev = x; },
    snapshotCamera() { this.camPrev = this.camSim; },

    updateCamera(fighters) {
      let mid = 700;
      if (fighters && fighters.length) mid = (fighters[0].x + fighters[1].x) / 2;
      const half = this.viewW / 2;
      const target = clamp(mid, half, REP.ARENA.width - half);
      this.camSim = this.viewW >= REP.ARENA.width ? REP.ARENA.width / 2 : lerp(this.camSim, target, 0.12);
    },

    addShake(amount) {
      if (REP.Storage && !REP.Game.settings.screenShake) return;
      // capped so the fight always stays readable
      this.shake = Math.min(14, Math.max(this.shake, amount));
    },

    /**
     * Interpolated view of a fighter for drawing: shares everything with the
     * fighter (prototype) but has its own position, pose and joints, blended
     * between the previous and current simulation step. Allocated once.
     */
    view(f, a) {
      let v = f._view;
      if (!v) { v = f._view = Object.create(f); v.joints = {}; v.pose = REP.Pose.make(); }
      const p = f.prev;
      v.x = p.x + (f.x - p.x) * a;
      v.y = p.y + (f.y - p.y) * a;
      v.z = p.z + (f.z - p.z) * a;
      v.bodyRot = p.bodyRot + (f.bodyRot - p.bodyRot) * a;
      REP.Pose.blend(p.pose, f.pose, a, v.pose);
      REP.solvePose(v.pose, f.facing, f.scale, f.weapon.grip, f.weapon.gripSep || 10, v.joints);
      // victim shudder during hit-stop
      if (f.hitShake > 0) v.x += ((f.hitShake & 1) ? 1 : -1) * Math.min(4, 1 + f.hitShake * 0.35);
      return v;
    },

    /* ---------- background ---------- */
    buildBackground() {
      const key = this.arena.id + '|' + this.canvas.width + 'x' + this.canvas.height;
      if (this.bgKey === key) return;
      this.bgKey = key;
      const par = 0.35;
      const lw = this.viewW + REP.ARENA.width * par + 40;
      const c = this.bg || (this.bg = document.createElement('canvas'));
      c.width = Math.ceil(lw * this.k);
      c.height = Math.ceil((FLOOR_BACK + 20) * this.k);
      const g = c.getContext('2d');
      g.setTransform(this.k, 0, 0, this.k, 0, 0);
      const a = this.arena;
      const grad = g.createLinearGradient(0, 0, 0, FLOOR_BACK);
      grad.addColorStop(0, a.sky[2]); grad.addColorStop(0.55, a.sky[0]); grad.addColorStop(1, a.sky[1]);
      g.fillStyle = grad; g.fillRect(0, 0, lw, FLOOR_BACK + 20);
      a.far(g, lw, FLOOR_BACK + 20);
      // halftone shading for a printed-comic feel
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (let y = 0; y < FLOOR_BACK; y += 7)
        for (let x = (y / 7) % 2 ? 3.5 : 0; x < lw; x += 7) {
          const r = 1.6 * (1 - y / FLOOR_BACK) + 0.2;
          g.fillRect(x, y, r, r);
        }
      this.bgPar = par;
    },

    drawBackground(ctx) {
      this.buildBackground();
      const left = this.camX - this.viewW / 2;
      const ox = -(left * this.bgPar) - 20;
      ctx.drawImage(this.bg, ox * this.k, this.offY * this.k);
      // Fill above if the view is taller than the logical stage.
      if (this.offY > 0) {
        ctx.fillStyle = this.arena.sky[2];
        ctx.fillRect(0, 0, this.canvas.width, Math.ceil(this.offY * this.k) + 1);
      }
    },

    drawFloor(ctx) {
      const a = this.arena;
      const k = this.k;
      ctx.save();
      ctx.setTransform(k, 0, 0, k, this.shakeX * k, (this.offY + this.shakeY) * k);
      const g = ctx.createLinearGradient(0, FLOOR_BACK, 0, this.viewH);
      g.addColorStop(0, a.floor[0]); g.addColorStop(1, a.floor[1]);
      ctx.fillStyle = g;
      ctx.fillRect(-20, FLOOR_BACK, this.viewW + 40, this.viewH - FLOOR_BACK + this.offY + 20);
      // perspective planks
      ctx.strokeStyle = a.floorLine; ctx.lineWidth = 1;
      ctx.beginPath();
      const vpX = this.viewW / 2, step = 90;
      const start = Math.floor((this.camX - this.viewW) / step) * step;
      for (let wx = start; wx < this.camX + this.viewW; wx += step) {
        const bx = this.sx(wx);
        const fx = vpX + (bx - vpX) * 1.6;
        ctx.moveTo(bx, FLOOR_BACK); ctx.lineTo(fx, this.viewH + 40);
      }
      for (let i = 0; i < 5; i++) {
        const y = FLOOR_BACK + Math.pow(i / 4, 1.6) * (this.viewH - FLOOR_BACK);
        ctx.moveTo(0, y); ctx.lineTo(this.viewW, y);
      }
      ctx.stroke();
      // arena edge markers
      ctx.fillStyle = 'rgba(208,20,44,0.6)';
      for (const ex of [REP.ARENA.minX - 25, REP.ARENA.maxX + 25]) {
        const x = this.sx(ex);
        if (x > -30 && x < this.viewW + 30) ctx.fillRect(x - 2, FLOOR_BACK, 4, FLOOR_FRONT - FLOOR_BACK + 20);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-20, FLOOR_BACK, this.viewW + 40, 3);
      ctx.restore();
    },

    /* ---------- ambient particles ---------- */
    updateAmbient() {
      const type = this.arena.ambient, list = this.ambient;
      const max = type === 'rain' ? 70 : 34;
      while (list.length < max) list.push(this.spawnAmbient(type, true));
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        p.x += p.vx; p.y += p.vy; p.life++;
        if (type === 'petals' || type === 'dust') p.x += Math.sin(p.life * 0.03 + p.seed) * 0.4;
        if (p.y > this.viewH + 10 || p.y < -20 || p.x < -40 || p.x > this.viewW + 40) list[i] = this.spawnAmbient(type, false);
      }
    },
    spawnAmbient(type, initial) {
      const W = this.viewW, H = this.viewH;
      const p = { x: Math.random() * W, y: 0, vx: 0, vy: 0, life: 0, seed: Math.random() * 6, r: 1 + Math.random() * 2 };
      if (type === 'rain') { p.y = initial ? Math.random() * H : -10; p.vx = -2.2; p.vy = 13 + Math.random() * 5; }
      else if (type === 'embers') { p.y = initial ? Math.random() * H : H + 5; p.vx = (Math.random() - 0.5) * 0.6; p.vy = -0.5 - Math.random() * 1.1; }
      else if (type === 'petals') { p.y = initial ? Math.random() * H : -10; p.vx = 0.4 + Math.random() * 0.6; p.vy = 0.5 + Math.random() * 0.6; }
      else { p.y = initial ? Math.random() * H : -10; p.vx = (Math.random() - 0.5) * 0.2; p.vy = 0.15 + Math.random() * 0.25; }
      return p;
    },
    drawAmbient(ctx) {
      const type = this.arena.ambient;
      ctx.save();
      ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
      if (type === 'rain') {
        ctx.strokeStyle = 'rgba(242,239,233,0.22)'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (const p of this.ambient) { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.vx * 1.4, p.y + p.vy * 1.4); }
        ctx.stroke();
      } else {
        for (const p of this.ambient) {
          if (type === 'embers') { ctx.fillStyle = `rgba(255,${60 + (p.seed * 20) | 0},70,${0.35 + 0.3 * Math.sin(p.life * 0.1 + p.seed)})`; ctx.fillRect(p.x, p.y, p.r, p.r); }
          else if (type === 'petals') { ctx.fillStyle = 'rgba(208,20,44,0.7)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.8, p.r, p.life * 0.05 + p.seed, 0, Math.PI * 2); ctx.fill(); }
          else { ctx.fillStyle = 'rgba(232,194,106,0.25)'; ctx.fillRect(p.x, p.y, p.r * 0.8, p.r * 0.8); }
        }
      }
      ctx.restore();
    },

    /* ---------- fighters ---------- */
    drawShadow(ctx, f) {
      const ds = this.depthScale(f.z);
      const x = this.sx(f.x), y = this.groundY(f.z);
      const lift = clamp(1 - f.y / 160, 0.35, 1);
      ctx.fillStyle = `rgba(0,0,0,${0.55 * lift})`;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 30 * ds * f.scale * lift, 7 * ds * lift, 0, 0, Math.PI * 2);
      ctx.fill();
    },

    drawFighter(ctx, f) {
      const ds = this.depthScale(f.z);
      const x = this.sx(f.x), y = this.groundY(f.z) - f.y * ds;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(ds, ds);
      if (f.bodyRot) {
        const pivot = 55 * f.scale;
        ctx.translate(0, -pivot); ctx.rotate(f.bodyRot); ctx.translate(0, pivot);
      }
      drawStickFigure(ctx, f, this);
      ctx.restore();
    },

    /* ---------- HUD ---------- */
    drawHUD(ctx, game) {
      const k = this.k;
      ctx.save();
      ctx.setTransform(k, 0, 0, k, 0, 0);
      const W = this.viewW;
      const top = 12 + Math.max(0, this.offY * 0.5);
      const barW = Math.min(380, W / 2 - 80), barH = 18;
      const f0 = game.fighters[0], f1 = game.fighters[1];
      this.drawBar(ctx, 18, top, barW, barH, f0, false);
      this.drawBar(ctx, W - 18 - barW, top, barW, barH, f1, true);

      // timer
      const cx = W / 2;
      ctx.save();
      ctx.translate(cx, top + 18);
      ctx.fillStyle = '#0a0a0b';
      ctx.strokeStyle = '#d0142c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-34, -20); ctx.lineTo(38, -20); ctx.lineTo(34, 24); ctx.lineTo(-38, 24); ctx.closePath();
      ctx.fill(); ctx.stroke();
      const tleft = Math.max(0, Math.ceil(game.timer));
      ctx.fillStyle = tleft <= 10 && game.phase === 'fight' && (game.frame % 30 < 15) ? '#ff2a44' : '#f2efe9';
      ctx.font = `34px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(game.timerInfinite ? '∞' : String(tleft), 0, 3);
      ctx.restore();

      // round pips
      const need = game.roundsToWin || 2;
      for (let s = 0; s < 2; s++) {
        for (let i = 0; i < need; i++) {
          const px = s === 0 ? cx - 52 - i * 16 : cx + 52 + i * 16;
          ctx.save(); ctx.translate(px, top + 46); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = game.roundWins[s] > i ? '#ff2a44' : '#0a0a0b';
          ctx.strokeStyle = '#f2efe9'; ctx.lineWidth = 1.5;
          ctx.fillRect(-5, -5, 10, 10); ctx.strokeRect(-5, -5, 10, 10);
          ctx.restore();
        }
      }
      this.drawCombos(ctx, game, W, top);
      ctx.restore();
    },

    /** "5 HITS" under the attacker's bar while a combo is landing, then a short fade. */
    drawCombos(ctx, game, W, top) {
      const c = this._combo || (this._combo = [{ n: 0, at: -999, popAt: -999 }, { n: 0, at: -999, popAt: -999 }]);
      const frame = game.frame || 0;
      for (let s = 0; s < 2; s++) {
        const victim = game.fighters[1 - s];
        const n = victim ? victim.comboTaken || 0 : 0;
        const k = c[s];
        if (frame < k.at) { k.n = 0; k.at = k.popAt = -999; } // a new match restarted the clock
        if (n >= 2) { if (n !== k.n) k.popAt = frame; k.n = n; k.at = frame; }
        const age = frame - k.at;
        if (k.n < 2 || age > 70) continue;
        const alpha = age < 40 ? 1 : 1 - (age - 40) / 30;
        const pop = 1 + 0.45 * Math.max(0, 1 - (frame - k.popAt) / 8);
        const x = s === 0 ? 34 : W - 34, y = top + 98;
        ctx.save();
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.translate(x, y); ctx.rotate(-0.08); ctx.scale(pop, pop);
        ctx.textAlign = s === 0 ? 'left' : 'right'; ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round';
        ctx.font = `46px ${FONT}`;
        const num = String(k.n);
        ctx.lineWidth = 7; ctx.strokeStyle = '#0a0a0b'; ctx.strokeText(num, 0, 0);
        ctx.fillStyle = k.n >= 5 ? '#ffd166' : '#ff2a44'; ctx.fillText(num, 0, 0);
        const nw = ctx.measureText(num).width;
        ctx.font = `20px ${FONT}`;
        const hx = s === 0 ? nw + 6 : -nw - 6;
        ctx.lineWidth = 5; ctx.strokeText('HITS', hx, -4);
        ctx.fillStyle = '#f2efe9'; ctx.fillText('HITS', hx, -4);
        ctx.restore();
      }
    },

    drawBar(ctx, x, y, w, h, f, right) {
      const sk = 10;
      const hp = clamp(f.hp / f.maxHp, 0, 1);
      const ghost = clamp((f.hpGhost == null ? f.hp : f.hpGhost) / f.maxHp, 0, 1);
      const shape = (frac, yy, hh) => {
        ctx.beginPath();
        if (!right) {
          const x2 = x + w * frac;
          ctx.moveTo(x + sk, yy); ctx.lineTo(x2 + sk, yy); ctx.lineTo(x2, yy + hh); ctx.lineTo(x, yy + hh);
        } else {
          const x1 = x + w * (1 - frac);
          ctx.moveTo(x1, yy); ctx.lineTo(x + w, yy); ctx.lineTo(x + w - sk, yy + hh); ctx.lineTo(x1 - sk, yy + hh);
        }
        ctx.closePath();
      };
      // frame
      ctx.fillStyle = 'rgba(10,10,11,0.85)'; shape(1, y - 3, h + 6); ctx.fill();
      ctx.fillStyle = '#f2efe9'; shape(ghost, y, h); ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, hp < 0.25 ? '#ff5468' : '#ff2a44'); g.addColorStop(1, '#8a0a1c');
      ctx.fillStyle = g; shape(hp, y, h); ctx.fill();
      ctx.strokeStyle = '#f2efe9'; ctx.lineWidth = 1.5; shape(1, y, h); ctx.stroke();
      // danger: the frame throbs red when a fighter is nearly out
      if (hp > 0 && hp < 0.25) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 140);
        ctx.save();
        ctx.shadowColor = '#ff2a44'; ctx.shadowBlur = 8 + 10 * pulse;
        ctx.strokeStyle = `rgba(255,42,68,${0.45 + 0.55 * pulse})`; ctx.lineWidth = 2.5;
        shape(1, y - 1, h + 2); ctx.stroke();
        ctx.restore();
      }
      // stamina
      const st = clamp(f.stamina / f.maxStamina, 0, 1);
      ctx.fillStyle = 'rgba(10,10,11,0.85)'; shape(1, y + h + 4, 5); ctx.fill();
      ctx.fillStyle = f.guardBroken > 0 ? '#ff2a44' : (st < 0.3 ? '#e8c26a' : '#cfd6dd'); shape(st, y + h + 4, 5); ctx.fill();
      // name
      ctx.font = `17px ${FONT}`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#f2efe9';
      ctx.textAlign = right ? 'right' : 'left';
      const label = f.name.toUpperCase() + (f.isAI ? '' : (f.side === 0 ? '  · P1' : ''));
      ctx.fillText(label, right ? x + w - 4 : x + 4, y + h + 12);
    },

    /* ---------- announcements ---------- */
    drawAnnouncement(ctx, a) {
      if (!a) return;
      const k = this.k, t = a.t;
      const W = this.viewW, H = this.viewH;
      const inT = clamp(t / 10, 0, 1), outT = a.dur ? clamp((a.dur - t) / 10, 0, 1) : 1;
      const s = lerp(2.2, 1, REP.U.easeOutBack(inT)) * (0.9 + 0.1 * outT);
      ctx.save();
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.globalAlpha = Math.min(inT * 1.5, outT);
      ctx.translate(W / 2, H * 0.42);
      // cinematic band behind ROUND / TIME calls: slides open from the centre
      if (!a.burst) {
        const open = REP.U.easeOutCubic ? REP.U.easeOutCubic(clamp(t / 9, 0, 1)) : clamp(t / 9, 0, 1);
        const bw = W * 1.6 * open, bh = (a.size || 92) * (a.sub ? 1.5 : 1.1);
        ctx.save();
        ctx.rotate(-0.06);
        ctx.fillStyle = 'rgba(10,10,11,0.86)';
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh + (a.sub ? 14 : 0));
        ctx.fillStyle = '#d0142c';
        ctx.fillRect(-bw / 2, -bh / 2 - 5, bw, 5);
        ctx.fillRect(-bw / 2, bh / 2 + (a.sub ? 14 : 0), bw, 5);
        // speed streaks
        ctx.fillStyle = 'rgba(242,239,233,0.08)';
        for (let i = 0; i < 6; i++) {
          const yy = -bh / 2 + ((i * 37 + t * 9) % bh);
          ctx.fillRect(-bw / 2 + ((i * 211 + t * 30) % bw), yy, 120 + i * 30, 2);
        }
        ctx.restore();
      }
      // comic burst
      if (a.burst) {
        ctx.save();
        ctx.rotate(t * 0.004);
        ctx.fillStyle = a.burstColor || '#d0142c';
        ctx.beginPath();
        const spikes = 16;
        for (let i = 0; i < spikes * 2; i++) {
          const r = (i % 2 ? 90 : 170 + (i % 4) * 14) * s * 0.9;
          const ang = (i / (spikes * 2)) * Math.PI * 2;
          ctx.lineTo(Math.cos(ang) * r * 1.5, Math.sin(ang) * r * 0.62);
        }
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.scale(s, s);
      ctx.rotate(-0.06);
      ctx.font = `${a.size || 92}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 12; ctx.strokeStyle = '#0a0a0b'; ctx.strokeText(a.text, 6, 6);
      ctx.fillStyle = '#0a0a0b'; ctx.fillText(a.text, 6, 6);
      ctx.lineWidth = 8; ctx.strokeStyle = '#0a0a0b'; ctx.strokeText(a.text, 0, 0);
      ctx.fillStyle = a.color || '#f2efe9'; ctx.fillText(a.text, 0, 0);
      if (a.sub) {
        ctx.font = `22px ${FONT}`;
        ctx.lineWidth = 5; ctx.strokeText(a.sub, 0, (a.size || 92) * 0.62);
        ctx.fillStyle = '#ff2a44'; ctx.fillText(a.sub, 0, (a.size || 92) * 0.62);
      }
      ctx.restore();
    },

    /**
     * Draw a character portrait into a canvas element (used by menus).
     * opts: { silhouette, pose: 'idle'|'victory'|'attack', time, flip }
     */
    drawPortrait(canvas, charId, opts = {}) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || canvas.width, chh = canvas.clientHeight || canvas.height;
      if (canvas.width !== Math.round(cw * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(chh * dpr); }
      const ctx = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const f = new REP.Fighter(charId, opts.flip ? 1 : 0, {});
      f.silhouette = !!opts.silhouette;
      f.time = opts.time || 0;
      f.seed = 1.3;
      if (opts.pose === 'victory') { f.state = 'victory'; f.stateTime = 40; }
      f.blendIn = 0;
      f.buildPose(); f.solve();
      const figH = 128 * f.scale;
      const k = Math.min((H * 0.78) / figH, (W * 0.62) / (60 * f.scale));
      ctx.setTransform(k, 0, 0, k, W / 2 - f.facing * 6 * k, H * 0.93);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.ellipse(0, 2, 30 * f.scale, 6, 0, 0, Math.PI * 2); ctx.fill();
      drawStickFigure(ctx, f, this);
      return f;
    },

    /** Full frame. */
    render(game) {
      const ctx = this.ctx, k = this.k;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

      // Shake decays in real time (same feel at 60, 120 or 144 Hz) and picks a
      // new offset at most 60 times a second.
      const now = performance.now();
      const dt = Math.min(100, now - (this._lastRender || now));
      this._lastRender = now;
      this._shakeAcc = (this._shakeAcc || 0) + dt;
      if (this.shake > 0.1) {
        if (this._shakeAcc >= 16) {
          this._shakeAcc = 0;
          this.shakeX = (Math.random() - 0.5) * this.shake * 2;
          this.shakeY = (Math.random() - 0.5) * this.shake * 2;
        }
        this.shake *= Math.pow(0.86, dt / 16.667);
      } else { this.shake = 0; this.shakeX = this.shakeY = 0; }

      const a = game.alpha === undefined ? 1 : game.alpha;
      this.camX = this.camPrev + (this.camSim - this.camPrev) * a;

      this.drawBackground(ctx);
      this.drawFloor(ctx);

      ctx.save();
      ctx.setTransform(k, 0, 0, k, this.shakeX * k, (this.offY + this.shakeY) * k);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const fs = this._drawList || (this._drawList = []);
      fs.length = 0;
      for (let i = 0; i < game.fighters.length; i++) fs.push(this.view(game.fighters[i], a));
      if (fs.length === 2 && fs[0].z > fs[1].z) { const t = fs[0]; fs[0] = fs[1]; fs[1] = t; }
      for (const f of fs) this.drawShadow(ctx, f);
      if (game.effects) game.effects.drawBehind(ctx, this);
      for (const f of fs) this.drawFighter(ctx, f);
      if (game.effects) game.effects.draw(ctx, this);
      if (game.debugHitboxes && REP.Combat) REP.Combat.drawDebug(ctx, game, this);
      ctx.restore();

      this.drawAmbient(ctx);
      if (game.effects && game.effects.drawScreen) game.effects.drawScreen(ctx, this);
      this.drawHUD(ctx, game);
      this.drawAnnouncement(ctx, game.announcement);
    }
  };

  /* ---------------------------------------------------------------
   * Stick figure painter. Local space: origin at the fighter's feet.
   * --------------------------------------------------------------- */
  function limb(ctx, x1, y1, x2, y2, x3, y3) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    if (x3 !== undefined) ctx.lineTo(x3, y3);
    ctx.stroke();
  }

  function drawStickFigure(ctx, f, R) {
    const j = f.joints, L = f.look, s = f.scale;
    const acc = L.accessories;
    const lw = L.lineW * s;
    const sil = f.silhouette;
    const col = sil ? '#151517' : (f.flash > 0 ? '#ffffff' : L.body);
    const back = sil ? '#0f0f11' : (f.flash > 0 ? '#ffd0d6' : (L.bodyBack || (L.bodyBack = shade(L.body, -0.42))));
    const ink = sil ? 'rgba(242,239,233,0.25)' : '#050505';
    const wpn = f.weapon;
    const colors = sil ? SIL_COLORS : (f._colors || (f._colors = {
      metal: L.metal, metalDark: L.metalDark, handle: L.handle, glint: L.glint, accent: L.accent
    }));
    colors.facing = f.facing; colors.ext = f.extend || 0; colors.time = f.time;
    const P = { f, j, s, L, col, ink, sil, acc: sil ? '#1d1d20' : L.accent };

    if (f.alpha !== undefined && f.alpha < 1) ctx.globalAlpha = f.alpha;

    // ---- behind everything: cloak, long hair, hood ----
    if (acc.includes('cloak')) drawCloak(ctx, P);
    if (acc.includes('longhair')) drawHair(ctx, P, false);
    if (acc.includes('braids')) drawHair(ctx, P, true);

    // ---- back layer: back arm, back leg (ink outline then colour) ----
    const backArm = () => limb(ctx, j.shX, j.shY, j.eBx, j.eBy, j.hBx, j.hBy);
    const backLeg = () => limb(ctx, j.hipX, j.hipY, j.kBx, j.kBy, j.ftBx, j.ftBy);
    ctx.strokeStyle = ink; ctx.lineWidth = lw + 3.5; backLeg(); backArm();
    ctx.strokeStyle = back; ctx.lineWidth = lw; backLeg(); backArm();

    // off-hand weapon (dual wielders) sits behind the body
    if (wpn.grip === 'dual') REP.drawWeapon(ctx, wpn, j.hBx, j.hBy, j.wBdx, j.wBdy, s, colors);

    if (acc.includes('scarf')) drawScarf(ctx, P);

    // ---- torso, front leg ----
    const torso = () => limb(ctx, j.hipX, j.hipY, j.shX, j.shY, j.neckX, j.neckY);
    const frontLeg = () => limb(ctx, j.hipX, j.hipY, j.kFx, j.kFy, j.ftFx, j.ftFy);
    ctx.strokeStyle = ink; ctx.lineWidth = lw + 3.5; torso(); frontLeg();
    ctx.strokeStyle = col; ctx.lineWidth = lw * 1.12; torso();
    ctx.lineWidth = lw; frontLeg();

    const along = (k) => [j.hipX + (j.shX - j.hipX) * k, j.hipY + (j.shY - j.hipY) * k];
    if (acc.includes('apron')) {
      const [ax, ay] = along(0.75);
      ctx.fillStyle = sil ? '#1a1a1d' : '#e9e3d8'; ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ax - 5 * s, ay); ctx.lineTo(ax + 5 * s, ay);
      ctx.lineTo(j.hipX + 8 * s, j.hipY + 20 * s); ctx.lineTo(j.hipX - 8 * s, j.hipY + 20 * s); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = P.acc; ctx.beginPath(); ctx.arc(j.hipX + 2 * s, j.hipY + 8 * s, 2.5 * s, 0, Math.PI * 2); ctx.fill();
    }
    if (acc.includes('sash')) {
      const [sx1, sy1] = along(0.95), [sx2, sy2] = along(0.1);
      ctx.strokeStyle = P.acc; ctx.lineWidth = 3.5 * s;
      limb(ctx, sx1 - f.facing * 5 * s, sy1, sx2 + f.facing * 5 * s, sy2);
      const sway = Math.sin(f.time * 4) * 3 * s;
      limb(ctx, sx2 - f.facing * 2 * s, sy2, sx2 - f.facing * (10 * s) + sway, sy2 + 14 * s);
    }
    if (acc.includes('belt')) {
      ctx.strokeStyle = P.acc; ctx.lineWidth = 3 * s;
      const [bx, by] = along(0.12);
      limb(ctx, bx - 6 * s, by + 1, bx + 6 * s, by - 1);
    }
    if (acc.includes('beads')) {
      ctx.fillStyle = sil ? '#222' : '#7a1f12';
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.15 + i * 0.12);
        ctx.beginPath(); ctx.arc(j.neckX + Math.cos(a) * 7 * s * f.facing, j.neckY + Math.sin(a) * 7 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ---- head ----
    drawHead(ctx, P);

    // ---- weapon then front arm ----
    const tip = REP.drawWeapon(ctx, wpn, j.hFx, j.hFy, j.wdx, j.wdy, s, colors);
    f.tipX = tip.x; f.tipY = tip.y;
    const frontArm = () => limb(ctx, j.shX, j.shY, j.eFx, j.eFy, j.hFx, j.hFy);
    ctx.strokeStyle = ink; ctx.lineWidth = lw + 3.5; frontArm();
    ctx.strokeStyle = col; ctx.lineWidth = lw; frontArm();
    if (wpn.draw !== 'fist') {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(j.hFx, j.hFy, lw * 0.62, 0, Math.PI * 2); ctx.fill();
    }

    if (acc.includes('pauldron')) {
      const ang = Math.atan2(j.eFy - j.shY, j.eFx - j.shX);
      const px = j.shX + Math.cos(ang) * 4 * s, py = j.shY + Math.sin(ang) * 4 * s;
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.fillStyle = sil ? '#1b1b1e' : L.metal; ctx.strokeStyle = ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-6 * s, -6 * s); ctx.quadraticCurveTo(6 * s, -9 * s, 9 * s, 0); ctx.lineTo(-4 * s, 2 * s); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // dizzy stars when guard-broken
    if (f.state === 'stunned' && !sil) {
      for (let i = 0; i < 3; i++) {
        const a = f.time * 5 + i * 2.1;
        const sx = j.headX + Math.cos(a) * 14 * s, sy = j.headY - j.headR - 6 * s + Math.sin(a) * 4 * s;
        ctx.fillStyle = i % 2 ? '#e8c26a' : '#f2efe9';
        star(ctx, sx, sy, 3.2 * s);
      }
    }
    ctx.globalAlpha = 1;
  }

  const SIL_COLORS = { metal: '#1c1c1f', metalDark: '#111113', handle: '#141416', glint: '#26262a', accent: '#1d1d20' };

  function star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawHead(ctx, P) {
    const { f, j, s, L, col, ink, sil } = P;
    const r = j.headR, x = j.headX, y = j.headY, fc = f.facing;
    const tilt = f.pose.lean + f.pose.head;
    const acc = L.accessories;
    const lw = L.lineW * s;
    const dark = sil ? '#121214' : '#0a0a0b';

    if (acc.includes('hood')) {
      ctx.fillStyle = sil ? '#141416' : (L.cloak || '#1c1919');
      ctx.strokeStyle = sil ? ink : col; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - r * 0.1, r * 1.45, Math.PI * 0.5 + fc * 0.2, Math.PI * 2.5 + fc * 0.2);
      ctx.lineTo(x - fc * r * 1.9, y + r * 1.1);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (acc.includes('topknot') || acc.includes('bun') || acc.includes('hairpin')) {
      ctx.fillStyle = sil ? '#151517' : '#050505';
      const bx = x - fc * r * 0.45, by = y - r * 1.05;
      ctx.beginPath(); ctx.arc(bx, by, r * (acc.includes('topknot') ? 0.38 : 0.55), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = P.acc; ctx.lineWidth = 2 * s;
      if (acc.includes('topknot')) limb(ctx, x - fc * r * 0.55, y - r * 0.75, x - fc * r * 1.0, y - r * 0.55);
      if (acc.includes('hairpin')) {
        limb(ctx, bx - r * 0.9, by - r * 0.5, bx + r * 0.8, by + r * 0.3);
        limb(ctx, bx - r * 0.7, by + r * 0.5, bx + r * 0.9, by - r * 0.4);
      }
    }

    const type = L.head;
    if (type === 'helm' || type === 'crested' || type === 'horned') {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(tilt * fc);
      if (type === 'horned') {
        ctx.fillStyle = sil ? '#1a1a1d' : '#e9e3d8'; ctx.strokeStyle = ink; ctx.lineWidth = 2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * r * 0.7, -r * 0.6);
          ctx.quadraticCurveTo(side * r * 2.0, -r * 0.9, side * r * 1.7, -r * 2.1);
          ctx.quadraticCurveTo(side * r * 1.45, -r * 1.2, side * r * 0.5, -r * 1.0);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
      if (type === 'crested') {
        ctx.fillStyle = P.acc; ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(fc * r * 0.6, -r * 1.1);
        ctx.quadraticCurveTo(0, -r * 2.4, -fc * r * 1.7, -r * 0.6);
        ctx.lineTo(-fc * r * 1.2, -r * 0.6);
        ctx.quadraticCurveTo(-fc * r * 0.2, -r * 1.5, fc * r * 0.2, -r * 1.1);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = sil ? '#1b1b1e' : L.metal; ctx.strokeStyle = ink; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 1.05, r * 1.0); ctx.lineTo(-r * 1.05, -r * 0.4);
      ctx.quadraticCurveTo(-r * 1.05, -r * 1.25, 0, -r * 1.25);
      ctx.quadraticCurveTo(r * 1.05, -r * 1.25, r * 1.05, -r * 0.4);
      ctx.lineTo(r * 1.05, r * 1.0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#050505';
      ctx.fillRect(fc > 0 ? -r * 0.1 : -r * 1.0, -r * 0.2, r * 1.1, r * 0.28);
      if (!sil) {
        ctx.fillStyle = L.accent;
        ctx.fillRect(fc > 0 ? r * 0.35 : -r * 0.75, -r * 0.16, r * 0.4, r * 0.2);
        ctx.fillStyle = L.metalDark; ctx.fillRect(-r * 0.12, -r * 1.25, r * 0.24, r * 2.2);
      }
      ctx.restore();
      if (acc.includes('crown')) drawCrown(ctx, P, x, y - r * 1.15, r);
      return;
    }

    // round head (plain / sack / beak)
    ctx.fillStyle = type === 'sack' ? (sil ? '#18181a' : '#a8916a') : dark;
    ctx.strokeStyle = ink; ctx.lineWidth = lw + 3.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fill();
    ctx.strokeStyle = type === 'sack' ? (sil ? '#222' : '#cdb991') : col; ctx.lineWidth = lw * 0.85;
    ctx.beginPath(); ctx.arc(x, y, r - 0.5, 0, Math.PI * 2); ctx.stroke();

    if (sil) { headExtras(ctx, P, x, y, r, fc); return; }

    if (type === 'sack') {
      // stitched mouth and button eyes
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 1.5 * s;
      limb(ctx, x - fc * r * 0.1, y + r * 0.35, x + fc * r * 0.75, y + r * 0.25);
      for (let i = 0; i < 4; i++) {
        const sx = x + fc * r * (0.05 + i * 0.2);
        limb(ctx, sx, y + r * 0.18, sx, y + r * 0.45);
      }
      ctx.strokeStyle = L.accent; ctx.lineWidth = 2 * s;
      const ex = x + fc * r * 0.4, ey = y - r * 0.2;
      limb(ctx, ex - 3 * s, ey - 3 * s, ex + 3 * s, ey + 3 * s);
      limb(ctx, ex - 3 * s, ey + 3 * s, ex + 3 * s, ey - 3 * s);
      // tied top
      ctx.strokeStyle = '#cdb991'; ctx.lineWidth = 2 * s;
      limb(ctx, x - fc * r * 0.2, y - r * 0.95, x - fc * r * 0.6, y - r * 1.5);
      limb(ctx, x - fc * r * 0.2, y - r * 0.95, x + fc * r * 0.1, y - r * 1.55);
    } else if (type === 'beak') {
      ctx.fillStyle = '#d9d4cb'; ctx.strokeStyle = ink; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + fc * r * 0.5, y - r * 0.15);
      ctx.quadraticCurveTo(x + fc * r * 1.8, y + r * 0.2, x + fc * r * 2.3, y + r * 0.95);
      ctx.quadraticCurveTo(x + fc * r * 1.4, y + r * 0.7, x + fc * r * 0.5, y + r * 0.6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = L.accent;
      ctx.beginPath(); ctx.arc(x + fc * r * 0.35, y - r * 0.25, r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#050505'; ctx.lineWidth = 1; ctx.stroke();
    } else {
      // eye slash
      ctx.strokeStyle = L.accent; ctx.lineWidth = 2.2 * s;
      limb(ctx, x + fc * r * 0.15, y - r * 0.12, x + fc * r * 0.7, y - r * 0.02);
    }
    headExtras(ctx, P, x, y, r, fc);
  }

  function headExtras(ctx, P, x, y, r, fc) {
    const { f, s, L, ink, sil } = P;
    const acc = L.accessories;
    const A = P.acc;
    if (acc.includes('mask')) {
      ctx.fillStyle = sil ? '#18181a' : '#1a1718';
      ctx.beginPath(); ctx.arc(x, y, r - 1, -0.1 * fc + (fc > 0 ? 0 : Math.PI), (fc > 0 ? Math.PI : 0) + 0.1 * fc, fc < 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = A; ctx.lineWidth = 1.5 * s;
      limb(ctx, x - r * 0.9, y + r * 0.05, x + r * 0.9, y + r * 0.05);
    }
    if (acc.includes('veil')) {
      ctx.fillStyle = sil ? 'rgba(30,30,33,0.8)' : 'rgba(232,194,106,0.55)';
      const sway = Math.sin(f.time * 3) * 2 * s;
      ctx.beginPath();
      ctx.moveTo(x - fc * r * 0.2, y - r * 0.05);
      ctx.lineTo(x + fc * r * 1.15, y - r * 0.05);
      ctx.lineTo(x + fc * r * 0.95 + sway, y + r * 1.4);
      ctx.lineTo(x + fc * r * 0.05 + sway, y + r * 1.2);
      ctx.closePath(); ctx.fill();
    }
    if (acc.includes('bandana')) {
      ctx.strokeStyle = A; ctx.lineWidth = 3.5 * s;
      limb(ctx, x - r * 0.95, y - r * 0.45, x + r * 0.95, y - r * 0.45);
      const sway = Math.sin(f.time * 6) * 3 * s;
      ctx.lineWidth = 2.5 * s;
      limb(ctx, x - fc * r, y - r * 0.45, x - fc * r * 2.0, y - r * 0.1 + sway, x - fc * r * 2.6, y + r * 0.3 + sway);
    }
    if (acc.includes('mohawk')) {
      ctx.fillStyle = A;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * (0.18 + i * 0.16) * 1 + (fc < 0 ? 0 : 0);
        const ang = fc > 0 ? -Math.PI + (i + 0.5) * Math.PI / 5 : -(i + 0.5) * Math.PI / 5;
        const bx = x + Math.cos(ang) * r, by = y + Math.sin(ang) * r;
        ctx.beginPath();
        ctx.moveTo(bx - 2.5 * s, by + 1); ctx.lineTo(x + Math.cos(ang) * r * 1.8, y + Math.sin(ang) * r * 1.8); ctx.lineTo(bx + 2.5 * s, by + 1);
        ctx.closePath(); ctx.fill();
        void a;
      }
    }
    if (acc.includes('bald') && !sil) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5 * s;
      ctx.beginPath(); ctx.arc(x, y, r * 0.6, -Math.PI * 0.8, -Math.PI * 0.55); ctx.stroke();
    }
    if (acc.includes('hat')) {
      ctx.fillStyle = sil ? '#141416' : '#141313'; ctx.strokeStyle = sil ? ink : P.col; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x, y - r * 0.7, r * 2.1, r * 0.35, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - r * 0.9, y - r * 0.75); ctx.lineTo(x - r * 0.7, y - r * 1.8); ctx.lineTo(x + r * 0.7, y - r * 1.8); ctx.lineTo(x + r * 0.9, y - r * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = A; ctx.fillRect(x - r * 0.85, y - r * 1.05, r * 1.7, r * 0.25);
    }
    if (acc.includes('tophat')) {
      ctx.fillStyle = sil ? '#141416' : '#0d0c0c'; ctx.strokeStyle = sil ? ink : P.col; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(x, y - r * 0.75, r * 1.4, r * 0.28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillRect(x - r * 0.8, y - r * 2.6, r * 1.6, r * 1.85); ctx.strokeRect(x - r * 0.8, y - r * 2.6, r * 1.6, r * 1.85);
      ctx.fillStyle = A; ctx.fillRect(x - r * 0.8, y - r * 1.1, r * 1.6, r * 0.28);
    }
    if (acc.includes('crown')) drawCrown(ctx, P, x, y - r * 0.9, r);
  }

  function drawCrown(ctx, P, x, y, r) {
    const { sil, ink } = P;
    ctx.fillStyle = sil ? '#1b1b1e' : P.acc; ctx.strokeStyle = sil ? ink : '#050505'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - r * 1.0, y);
    for (let i = 0; i <= 4; i++) {
      const px = x - r * 1.0 + i * r * 0.5;
      ctx.lineTo(px, y - (i % 2 ? r * 0.55 : r * 1.05));
    }
    ctx.lineTo(x + r * 1.0, y);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  function drawHair(ctx, P, braids) {
    const { f, j, s, sil, L } = P;
    const fc = f.facing, t = f.time;
    const x = j.headX, y = j.headY, r = j.headR;
    ctx.strokeStyle = sil ? '#141416' : (L.hair || (L.hairShade || (L.hairShade = shade(L.accent === '#d0142c' ? '#8a1020' : L.accent, -0.25))));
    ctx.lineWidth = (braids ? 4.5 : 6) * s;
    const count = braids ? 1 : 3;
    for (let i = 0; i < count; i++) {
      const sway = Math.sin(t * 3 + i) * 3 * s - clamp(f.vx * fc, -3, 3) * 2 * s;
      ctx.beginPath();
      ctx.moveTo(x - fc * r * (0.3 + i * 0.2), y - r * 0.6);
      ctx.quadraticCurveTo(x - fc * r * (1.6 + i * 0.3) + sway * 0.4, y + r * 0.4, x - fc * r * (1.3 + i * 0.35) + sway, y + r * (2.2 + i * 0.2));
      ctx.stroke();
    }
    if (braids) {
      ctx.fillStyle = sil ? '#141416' : P.acc;
      const sway = Math.sin(t * 3) * 3 * s;
      ctx.beginPath(); ctx.arc(x - fc * r * 1.3 + sway, y + r * 2.3, 2.5 * s, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawScarf(ctx, P) {
    const { f, j, s } = P;
    const fc = f.facing, t = f.time;
    const speed = clamp(Math.abs(f.vx) / 3, 0, 1.5);
    ctx.strokeStyle = P.acc; ctx.lineWidth = 3.5 * s;
    for (let tail = 0; tail < 2; tail++) {
      ctx.beginPath();
      ctx.moveTo(j.neckX, j.neckY + 1);
      let px = j.neckX, py = j.neckY + 1;
      for (let i = 1; i <= 5; i++) {
        const wave = Math.sin(t * 7 + i * 0.9 + tail * 1.7) * (2 + i * 0.9);
        px -= fc * (5 + speed * 2.5) * s;
        py += (2.2 - speed * 0.8 + tail * 0.9) * s + wave * 0.35;
        ctx.lineTo(px, py + wave * 0.4);
      }
      ctx.stroke();
    }
  }

  function drawCloak(ctx, P) {
    const { f, j, s, L, sil, ink } = P;
    const fc = f.facing, t = f.time;
    const sway = Math.sin(t * 2.5) * 3 - clamp(f.vx * fc, -3, 3) * 3;
    ctx.fillStyle = sil ? '#141416' : (L.cloak || L.accent);
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(j.shX + fc * 3 * s, j.shY - 2 * s);
    ctx.lineTo(j.shX - fc * 7 * s, j.shY);
    ctx.quadraticCurveTo(j.hipX - fc * (18 + sway) * s, j.hipY, j.hipX - fc * (16 + sway) * s, j.hipY + 34 * s);
    ctx.lineTo(j.hipX - fc * (4 + sway * 0.3) * s, j.hipY + 30 * s);
    ctx.lineTo(j.hipX + fc * 2 * s, j.hipY);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  REP.Renderer = Renderer;
})();
