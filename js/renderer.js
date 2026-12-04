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
      const co = this.camOverride;
      if (co && co.trackX && co.focus) mid = lerp(mid, co.focus.x, 0.55); // frame the cinematic subject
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
      REP.solvePose(v.pose, f.facing, f.scale, f.weapon.grip, f.weapon.gripSep || 10, v.joints, f.armF || 1);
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

    /** Logical stage → device transform, with shake and the cinematic zoom. */
    worldTransform(ctx, noShake) {
      const k = this.k, z = this.zoom || 1, Z = this.zf || ZF0;
      const e = (noShake ? 0 : this.shakeX * k), f = (this.offY + (noShake ? 0 : this.shakeY)) * k;
      ctx.setTransform(k * z, 0, 0, k * z, Z.x + (e - Z.x) * z, Z.y + (f - Z.y) * z);
    },

    drawBackground(ctx) {
      this.buildBackground();
      const left = this.camX - this.viewW / 2;
      const ox = -(left * this.bgPar) - 20;
      const z = this.zoom || 1;
      if (z > 1) {
        // zoomed in: scale the backdrop about the same focus as the stage.
        // (On a pull-back the distant backdrop stays put, so its edges never show.)
        const Z = this.zf || ZF0;
        ctx.setTransform(z, 0, 0, z, Z.x * (1 - z), Z.y * (1 - z));
      }
      ctx.drawImage(this.bg, ox * this.k, this.offY * this.k);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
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
      this.worldTransform(ctx);
      const g = ctx.createLinearGradient(0, FLOOR_BACK, 0, this.viewH);
      g.addColorStop(0, a.floor[0]); g.addColorStop(1, a.floor[1]);
      ctx.fillStyle = g;
      ctx.fillRect(-300, FLOOR_BACK, this.viewW + 600, this.viewH - FLOOR_BACK + this.offY + 300);
      // perspective planks
      ctx.strokeStyle = a.floorLine; ctx.lineWidth = 1;
      ctx.beginPath();
      const vpX = this.viewW / 2, step = 90;
      const start = Math.floor((this.camX - this.viewW) / step) * step;
      for (let wx = start - this.viewW; wx < this.camX + this.viewW * 2; wx += step) {
        const bx = this.sx(wx);
        const fx = vpX + (bx - vpX) * 1.6;
        ctx.moveTo(bx, FLOOR_BACK); ctx.lineTo(fx, this.viewH + 40);
      }
      for (let i = 0; i < 5; i++) {
        const y = FLOOR_BACK + Math.pow(i / 4, 1.6) * (this.viewH - FLOOR_BACK);
        ctx.moveTo(-this.viewW, y); ctx.lineTo(this.viewW * 2, y);
      }
      ctx.stroke();
      // arena edge markers
      ctx.fillStyle = 'rgba(208,20,44,0.6)';
      for (const ex of [REP.ARENA.minX - 25, REP.ARENA.maxX + 25]) {
        const x = this.sx(ex);
        if (x > -30 && x < this.viewW + 30) ctx.fillRect(x - 2, FLOOR_BACK, 4, FLOOR_FRONT - FLOOR_BACK + 20);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-this.viewW, FLOOR_BACK, this.viewW * 3, 3);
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
      ctx.fillStyle = `rgba(0,0,0,${0.55 * lift * (f.alpha === undefined ? 1 : f.alpha)})`;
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
      if (f.timeLock > 0) drawTimeLock(ctx, f);
      ctx.restore();
    },

    /** Reality Breaker: the arena fractures into a darker state for a while. */
    /** Advanced from the fixed-step simulation (pauses with the game). */
    tickReality() {
      if (this.reality && ++this.reality.t > this.reality.dur) this.reality = null;
    },

    realityBreak(dur) {
      let seed = (Math.random() * 1e6) | 0;
      const rnd = () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;
      const cracks = [];
      for (let i = 0; i < 7; i++) {
        const pts = []; let x = rnd(), y = rnd() * 0.6, a = rnd() * 6.28;
        for (let n = 0; n < 7; n++) { pts.push(x, y); a += (rnd() - 0.5) * 1.4; x += Math.cos(a) * 0.07; y += Math.sin(a) * 0.05; }
        cracks.push(pts);
      }
      const shards = [];
      for (let i = 0; i < 14; i++) shards.push({ x: rnd(), y: rnd() * 0.7, s: 6 + rnd() * 16, r: rnd() * 6.28, v: (rnd() - 0.5) * 0.02, fy: 0.2 + rnd() * 0.5 });
      this.reality = { t: 0, dur: dur || 330, cracks, shards };
    },

    drawReality(ctx, layer) {
      const R = this.reality, t = R.t;
      const a = Math.min(1, t / 12) * Math.min(1, (R.dur - t) / 40);
      if (a <= 0) return;
      if (layer === 'back') {
        // backdrop only: the stage and fighters are untouched and readable
        const W = this.canvas.width, H = (this.offY + FLOOR_BACK) * this.k;
        ctx.save();
        ctx.globalAlpha = a * 0.78; ctx.fillStyle = '#12020a'; ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, W * 0.6);
        g.addColorStop(0, 'rgba(255,42,68,0.45)'); g.addColorStop(0.5, 'rgba(120,0,30,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // cracks of light through the world
        ctx.strokeStyle = '#ff2a44'; ctx.lineWidth = 2.5 * this.k; ctx.shadowColor = '#ff2a44'; ctx.shadowBlur = 10;
        for (const pts of R.cracks) {
          ctx.beginPath();
          for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i] * W, pts[i + 1] * H);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
        // inverted shards drifting upwards
        for (const s of R.shards) {
          const x = s.x * W, y = ((s.y - t * 0.0015 * s.fy) % 1 + 1) % 1 * H;
          ctx.save(); ctx.translate(x, y); ctx.rotate(s.r + t * s.v);
          ctx.fillStyle = 'rgba(242,239,233,0.55)';
          ctx.beginPath(); ctx.moveTo(0, -s.s * this.k * 0.5); ctx.lineTo(s.s * this.k * 0.35, s.s * this.k * 0.4); ctx.lineTo(-s.s * this.k * 0.3, s.s * this.k * 0.3); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      } else {
        // the floor splits along the fight line
        ctx.save();
        ctx.globalAlpha = a * 0.7; ctx.strokeStyle = '#ff2a44'; ctx.lineWidth = 2;
        ctx.beginPath();
        let x = -40, y = (FLOOR_BACK + FLOOR_FRONT) / 2;
        ctx.moveTo(x, y);
        for (let i = 0; i < 24; i++) { x += this.viewW / 22; y = (FLOOR_BACK + FLOOR_FRONT) / 2 + Math.sin(i * 1.7 + R.cracks[0][0] * 9) * 22; ctx.lineTo(x, y); }
        ctx.stroke();
        ctx.restore();
      }
    },

    /**
     * Motion afterimages: faint, fading silhouettes of the last few poses
     * during swings, kicks and dashes (the smear frames of hand-drawn
     * stick-fight animation). Lines only, one colour, no allocations.
     */
    drawGhosts(ctx, f) {
      const gs = f.ghosts;
      if (!gs) return;
      const J = this._ghostJ || (this._ghostJ = {});
      const col = f.look.trail || f.look.accent || '#ffffff';
      for (let i = 0; i < gs.length; i++) {
        const g = gs[i];
        if (g.age > 7) continue;
        const a = 0.28 * (1 - g.age / 8);
        REP.solvePose(g.pose, f.facing, f.scale, f.weapon.grip, f.weapon.gripSep || 10, J, f.armF || 1);
        const ds = this.depthScale(g.z);
        ctx.save();
        ctx.translate(this.sx(g.x), this.groundY(g.z) - g.y * ds);
        ctx.scale(ds, ds);
        ctx.globalAlpha = a;
        ctx.strokeStyle = col;
        ctx.lineWidth = f.look.lineW * f.scale * 0.9;
        ctx.beginPath();
        ctx.moveTo(J.ftFx, J.ftFy); ctx.lineTo(J.kFx, J.kFy); ctx.lineTo(J.hipX, J.hipY); ctx.lineTo(J.kBx, J.kBy); ctx.lineTo(J.ftBx, J.ftBy);
        ctx.moveTo(J.hipX, J.hipY); ctx.lineTo(J.neckX, J.neckY);
        ctx.moveTo(J.hFx, J.hFy); ctx.lineTo(J.eFx, J.eFy); ctx.lineTo(J.shX, J.shY); ctx.lineTo(J.eBx, J.eBy); ctx.lineTo(J.hBx, J.hBy);
        const len = (f.weapon.length || 50) * f.scale * 0.9;
        ctx.moveTo(J.hFx, J.hFy); ctx.lineTo(J.hFx + J.wdx * len, J.hFy + J.wdy * len);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(J.headX, J.headY, J.headR, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    },

    /** Paper grain and an ink-wash vignette over the stage (drawn, not rendered, feel). */
    drawPaper(ctx) {
      if (!this.paper) {
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const g = c.getContext('2d');
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 2600; i++) {
          g.fillStyle = rnd() < 0.5 ? 'rgba(255,248,235,0.5)' : 'rgba(0,0,0,0.55)';
          g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd(), 1 + rnd());
        }
        g.strokeStyle = 'rgba(255,248,235,0.25)'; g.lineWidth = 0.6;
        for (let i = 0; i < 60; i++) {
          const x = rnd() * 256, y = rnd() * 256, a = rnd() * 6.28, l = 4 + rnd() * 10;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 1) * l * 0.5, y + Math.sin(a + 1) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
        }
        this.paper = ctx.createPattern(c, 'repeat');
      }
      const W = this.canvas.width, H = this.canvas.height;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.09; ctx.fillStyle = this.paper; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      if (!this.vignette || this.vignetteKey !== W + 'x' + H) {
        const v = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
        this.vignette = v; this.vignetteKey = W + 'x' + H;
      }
      ctx.fillStyle = this.vignette; ctx.fillRect(0, 0, W, H);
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
      if (game.boss) this.drawBossBar(ctx, W - 18 - barW, top, barW, barH, f1, game.boss);
      else this.drawBar(ctx, W - 18 - barW, top, barW, barH, f1, true);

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
      for (let s = 0; s < (game.boss ? 0 : 2); s++) {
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

    /** Boss bar: name, current form, its own health, and the three-form track. */
    drawBossBar(ctx, x, y, w, h, f, boss) {
      const forms = REP.Boss.FORMS, i = boss.form, F = forms[i];
      const sk = 10;
      const hp = clamp(f.hp / f.maxHp, 0, 1), ghost = clamp(f.hpGhost / f.maxHp, 0, 1);
      const shape = (frac, yy, hh) => {
        const x1 = x + w * (1 - frac);
        ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x + w, yy); ctx.lineTo(x + w - sk, yy + hh); ctx.lineTo(x1 - sk, yy + hh); ctx.closePath();
      };
      ctx.fillStyle = 'rgba(10,10,11,0.9)'; shape(1, y - 3, h + 6); ctx.fill();
      ctx.fillStyle = '#f2efe9'; shape(ghost, y, h); ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, i === 0 ? '#d9ccff' : i === 1 ? '#ff2a44' : '#ff3b55'); g.addColorStop(1, i === 0 ? '#5b3fa8' : i === 1 ? '#6a0614' : '#2a0007');
      ctx.fillStyle = g; shape(hp, y, h); ctx.fill();
      // segment ticks so progress reads at a glance
      ctx.strokeStyle = 'rgba(10,10,11,0.6)'; ctx.lineWidth = 1;
      for (let q = 1; q < 4; q++) { const xx = x + w * q / 4; ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx - sk, y + h); ctx.stroke(); }
      ctx.strokeStyle = boss.transforming ? '#ffd27a' : '#f2efe9'; ctx.lineWidth = 1.5; shape(1, y, h); ctx.stroke();
      // name + form
      ctx.textBaseline = 'top'; ctx.textAlign = 'right';
      ctx.font = `20px ${FONT}`; ctx.fillStyle = '#f2efe9';
      ctx.fillText('VHARZUN', x + w - 4, y + h + 6);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = F.color;
      const nameW = ctx.measureText ? (ctx.font = `20px ${FONT}`, ctx.measureText('VHARZUN').width) : 80;
      ctx.font = `13px ${FONT}`;
      ctx.fillText(F.title, x + w - 4, y + h + 29);
      // three-form track: past forms struck through, the current one lit
      for (let n = 0; n < 3; n++) {
        const px = x + w - 14 - nameW - 18 - (2 - n) * 24, py = y + h + 17;
        ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = n < i ? '#2a2a2e' : n === i ? forms[n].color : '#0a0a0b';
        ctx.strokeStyle = n === i ? '#f2efe9' : 'rgba(242,239,233,0.5)'; ctx.lineWidth = 1.5;
        ctx.fillRect(-6, -6, 12, 12); ctx.strokeRect(-6, -6, 12, 12);
        ctx.restore();
        ctx.font = `10px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = n === i ? '#0a0a0b' : 'rgba(242,239,233,0.6)';
        ctx.fillText(forms[n].numeral, px, py - 5);
        if (n < i) { ctx.strokeStyle = '#ff2a44'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px - 8, py + 6); ctx.lineTo(px + 8, py - 6); ctx.stroke(); }
      }
      ctx.textAlign = 'left';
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

      // Cinematic zoom (transformations, aerial attacks): eases in and out
      // in real time and always returns to the normal side view.
      const co = this.camOverride;
      const zt = co ? co.zoom || 1 : 1;
      this.zoom = (this.zoom || 1) + (zt - (this.zoom || 1)) * (1 - Math.pow(0.9, dt / 16.667));
      if (!co && Math.abs(this.zoom - 1) < 0.003) this.zoom = 1;
      if (co) {
        const Z = this.zf || (this.zf = { x: 0, y: 0 });
        if (co.focus) {
          const ff = co.focus;
          Z.x = this.sx(ff.x) * k; Z.y = (this.offY + this.groundY(ff.z) - (ff.y + 55 * ff.scale)) * k;
        } else { Z.x = this.viewW / 2 * k; Z.y = (this.offY + FLOOR_FRONT) * k; }
      }

      this.drawBackground(ctx);
      if (this.reality) this.drawReality(ctx, 'back');
      this.drawFloor(ctx);

      ctx.save();
      this.worldTransform(ctx);
      if (this.reality) this.drawReality(ctx, 'floor');
      if (game.hazards) game.hazards.drawFloor(ctx, this);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const fs = this._drawList || (this._drawList = []);
      fs.length = 0;
      for (let i = 0; i < game.fighters.length; i++) fs.push(this.view(game.fighters[i], a));
      if (fs.length === 2 && fs[0].z > fs[1].z) { const t = fs[0]; fs[0] = fs[1]; fs[1] = t; }
      for (const f of fs) this.drawShadow(ctx, f);
      if (game.effects) game.effects.drawBehind(ctx, this);
      if (!(game.effects && game.effects.lowQuality)) for (let i = 0; i < game.fighters.length; i++) this.drawGhosts(ctx, game.fighters[i]);
      for (const f of fs) this.drawFighter(ctx, f);
      if (game.hazards) game.hazards.draw(ctx, this);
      if (game.effects) game.effects.draw(ctx, this);
      if (game.debugHitboxes && REP.Combat) REP.Combat.drawDebug(ctx, game, this);
      ctx.restore();

      this.drawAmbient(ctx);
      if (!this.flat) this.drawPaper(ctx);
      if (game.effects && game.effects.drawScreen) game.effects.drawScreen(ctx, this);
      this.drawHUD(ctx, game);
      this.drawAnnouncement(ctx, game.announcement);
    }
  };

  /* ---------------------------------------------------------------
   * Stick figure painter. Local space: origin at the fighter's feet.
   * --------------------------------------------------------------- */
  /* ---- ink brush ---- */
  const TAU = Math.PI * 2;
  function seg(ctx, ax, ay, aw, bx, by, bw) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    // wound clockwise like arc(), so overlapping pieces union under nonzero
    ctx.moveTo(ax - nx * aw / 2, ay - ny * aw / 2); ctx.lineTo(bx - nx * bw / 2, by - ny * bw / 2);
    ctx.lineTo(bx + nx * bw / 2, by + ny * bw / 2); ctx.lineTo(ax + nx * aw / 2, ay + ny * aw / 2); ctx.closePath();
  }
  function dot(ctx, x, y, w) { ctx.moveTo(x + w / 2, y); ctx.arc(x, y, w / 2, 0, TAU); }
  /** Tapered filled stroke through two or three points (one path, one fill). */
  function brush(ctx, x1, y1, w1, x2, y2, w2, x3, y3, w3) {
    ctx.beginPath();
    seg(ctx, x1, y1, w1, x2, y2, w2); dot(ctx, x1, y1, w1); dot(ctx, x2, y2, w2);
    if (x3 !== undefined) { seg(ctx, x2, y2, w2, x3, y3, w3); dot(ctx, x3, y3, w3); }
    ctx.fill();
  }
  /** Ink pass (offset towards the shadow side for line-weight variation) then colour pass. */
  function inked(ctx, ink, color, lw, s, a, b) {
    ctx.fillStyle = ink;
    ctx.save(); ctx.translate(0.6 * s, 0.8 * s);
    a(lw + 3.5); if (b) b(lw + 3.5);
    ctx.restore();
    a(lw + 3); if (b) b(lw + 3);
    ctx.fillStyle = color;
    a(lw); if (b) b(lw);
  }
  /** A darker band along the shadow side of a limb segment (form shading). */
  function shadeLimb(ctx, color, lw, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    if (nx * 0.55 + ny * 0.83 < 0) { nx = -nx; ny = -ny; } // light comes from the upper left
    const o = lw * 0.3;
    ctx.strokeStyle = color; ctx.lineWidth = lw * 0.34; ctx.globalAlpha *= 0.75;
    ctx.beginPath(); ctx.moveTo(ax + nx * o + dx * 0.12, ay + ny * o + dy * 0.12); ctx.lineTo(bx + nx * o - dx * 0.1, by + ny * o - dy * 0.1); ctx.stroke();
    ctx.globalAlpha /= 0.75;
  }
  /** Sparse pen hatching on the shadow side; redrawn ~8 times a second (line boil). */
  function hatch(ctx, ink, s, ax, ay, bx, by, lw, time, n) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    if (nx * 0.55 + ny * 0.83 < 0) { nx = -nx; ny = -ny; }
    const boil = Math.floor(time * 8);
    ctx.strokeStyle = ink; ctx.lineWidth = 0.9 * s; ctx.globalAlpha *= 0.45;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const h = ((boil * 7 + i * 13) % 10) / 10;
      const u = 0.25 + (i + h * 0.4) / (n + 1) * 0.6;
      const px = ax + dx * u + nx * lw * 0.15, py = ay + dy * u + ny * lw * 0.15;
      const len = lw * (0.45 + h * 0.2);
      ctx.moveTo(px - dx / l * len * 0.5, py - dy / l * len * 0.5);
      ctx.lineTo(px + nx * len * 0.55 + dx / l * len * 0.4, py + ny * len * 0.55 + dy / l * len * 0.4);
    }
    ctx.stroke();
    ctx.globalAlpha /= 0.45;
  }

  function limb(ctx, x1, y1, x2, y2, x3, y3) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    if (x3 !== undefined) ctx.lineTo(x3, y3);
    ctx.stroke();
  }

  function drawStickFigure(ctx, f, R) {
    const j = f.joints, L = f.look, s = f.scale;
    const acc = L.accessories;
    const lw = L.lineW * s * 1.18; // a bolder brush
    const sil = f.silhouette;
    const col = sil ? '#151517' : (f.flash > 0 ? '#ffffff' : L.body);
    const back = sil ? '#0f0f11' : (f.flash > 0 ? '#ffd0d6' : (L.bodyBack || (L.bodyBack = shade(L.body, -0.42))));
    const ink = sil ? 'rgba(242,239,233,0.25)' : '#050505';
    const wpn = f.weapon;
    const colors = sil ? SIL_COLORS : f.spectral > 0 ? SPECTRAL_COLORS : (f._colors || (f._colors = {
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
    // Brush-and-ink limbs: tapered filled strokes (thick at the body, thin
    // at the hands and feet), a heavier ink edge on the shadow side.
    const big = f.monsterArm || 0;
    const armW = lw * (1 + big * 1.4);
    const backArm = (w) => brush(ctx, j.shX, j.shY, w, j.eBx, j.eBy, w * 0.9, j.hBx, j.hBy, w * 0.7);
    const backLeg = (w) => brush(ctx, j.hipX, j.hipY, w * 1.1, j.kBx, j.kBy, w * 0.95, j.ftBx, j.ftBy, w * 0.68);
    inked(ctx, ink, back, lw, s, backLeg, backArm);

    // off-hand weapon (dual wielders) sits behind the body
    if (wpn.grip === 'dual') { glowOn(ctx, f, s); REP.drawWeapon(ctx, wpn, j.hBx, j.hBy, j.wBdx, j.wBdy, s, colors); glowOff(ctx, f); }

    if (acc.includes('scarf')) drawScarf(ctx, P);

    // ---- torso, front leg ----
    const torso = (w) => brush(ctx, j.hipX, j.hipY, w * 1.12, j.shX, j.shY, w * (1.3 + (f.bulk || 0)), j.neckX, j.neckY, w * 0.72);
    const frontLeg = (w) => brush(ctx, j.hipX, j.hipY, w * 1.12, j.kFx, j.kFy, w * 0.98, j.ftFx, j.ftFy, w * 0.7);
    inked(ctx, ink, col, lw, s, torso, frontLeg);
    if (!sil && !R.flat) {
      shadeLimb(ctx, back, lw, j.hipX, j.hipY, j.shX, j.shY);
      shadeLimb(ctx, back, lw, j.hipX, j.hipY, j.kFx, j.kFy);
      hatch(ctx, ink, s, j.hipX, j.hipY, j.shX, j.shY, lw, f.time, 4);
      hatch(ctx, ink, s, j.hipX, j.hipY, j.kFx, j.kFy, lw, f.time + 1.7, 3);
    }
    if (f.drawExtra) f.drawExtra(ctx, P, 'body');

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
    if (f.drawExtra) f.drawExtra(ctx, P, 'head');

    // ---- weapon then front arm ----
    glowOn(ctx, f, s);
    const tip = REP.drawWeapon(ctx, wpn, j.hFx, j.hFy, j.wdx, j.wdy, s, colors);
    glowOff(ctx, f);
    f.tipX = tip.x; f.tipY = tip.y;
    const frontArm = (w) => {
      const W = armW + (w - lw);
      brush(ctx, j.shX, j.shY, W * 1.05, j.eFx, j.eFy, W * 0.92, j.hFx, j.hFy, W * (0.72 + big * 0.25));
    };
    inked(ctx, ink, f.armColor || col, lw, s, frontArm);
    if (!sil && !R.flat) shadeLimb(ctx, back, armW, j.shX, j.shY, j.eFx, j.eFy);
    if (f.drawExtra) f.drawExtra(ctx, P, 'arm');
    if (wpn.draw !== 'fist' && wpn.draw !== 'none') {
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

  const ZF0 = { x: 0, y: 0 };
  /** Summoned (spectral) weapons: pale light with a soft glow, fading in and out. */
  const SPECTRAL_COLORS = { metal: '#e6fbff', metalDark: '#5fb8e0', handle: '#8fe3ff', glint: '#ffffff', accent: '#8fe3ff' };
  function glowOn(ctx, f, s) {
    if (!(f.spectral > 0)) return;
    ctx.save();
    ctx.globalAlpha *= f.spectral;
    ctx.shadowColor = '#8fe3ff'; ctx.shadowBlur = 14 * s;
  }
  function glowOff(ctx, f) { if (f.spectral > 0) ctx.restore(); }

  /** Time Lock: a pale clock-shell around the fighter, its hand counting down. */
  function drawTimeLock(ctx, f) {
    const s = f.scale, H = f.height, cy = -H * 0.5;
    const u = f.timeLock / (f.timeLockMax || 180);
    ctx.save();
    ctx.fillStyle = 'rgba(143,227,255,0.16)';
    ctx.strokeStyle = 'rgba(143,227,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, cy, 34 * s, H * 0.62, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // twelve marks and a countdown arc
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 30 * s, cy + Math.sin(a) * H * 0.56); ctx.lineTo(Math.cos(a) * 36 * s, cy + Math.sin(a) * H * 0.66); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, cy, 40 * s, H * 0.7, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * u); ctx.stroke();
    const ang = -Math.PI / 2 + Math.PI * 2 * u;
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(Math.cos(ang) * 26 * s, cy + Math.sin(ang) * H * 0.45); ctx.stroke();
    ctx.font = `${Math.round(22 * s)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = '#050505';
    const n = String(Math.ceil(f.timeLock / 60));
    ctx.strokeText(n, 0, -H - 22 * s); ctx.fillStyle = '#8fe3ff'; ctx.fillText(n, 0, -H - 22 * s);
    ctx.restore();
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
    const tilt = f.pose.lean + f.pose.head + (f.pose.rot || 0);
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
    ctx.beginPath(); ctx.arc(x + 0.6 * s, y + 0.8 * s, r, 0, Math.PI * 2); ctx.stroke();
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
    } else if (type !== 'void') {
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
