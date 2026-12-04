/* REPERCUSSION — canvas renderer (arena, fighters, HUD, announcements).
 * Pure drawing: reads game state, never changes combat state. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp, lerp } = REP.U;

  const FONT = '"Cinzel", "Palatino Linotype", Georgia, serif'; // medieval display face (bold)
  const IRON = '#18171a', BRONZE = '#c9a05e', BRONZE_HI = '#e2c38a', PARCH = '#e8dfc9', BLOOD = '#a3262e';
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
  const ARENAS = REP.Stages.ARENAS; // layered environments live in stages.js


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

    /** Size at a depth: 1 on the combat lane, smaller into the scene, larger towards the camera. */
    depthScale(z) { return 1 + 0.32 * ((z - (REP.LANE_Z || 65)) / REP.ARENA.depth); },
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
      const travel = Math.max(0, REP.ARENA.width - this.viewW);
      this.bgLayers = REP.Stages.build(this.arena, this.viewW, travel, this.k, this.bgCache || (this.bgCache = {}));
    },

    /** Logical stage → device transform, with shake and the cinematic zoom. */
    worldTransform(ctx, noShake) {
      const k = this.k, z = this.zoom || 1, Z = this.zf || ZF0;
      const e = (noShake ? 0 : this.shakeX * k), f = (this.offY + (noShake ? 0 : this.shakeY)) * k;
      ctx.setTransform(k * z, 0, 0, k * z, Z.x + (e - Z.x) * z, Z.y + (f - Z.y) * z);
    },

    drawBackground(ctx) {
      this.buildBackground();
      const left = this.camX - this.viewW / 2, k = this.k;
      const z = this.zoom || 1;
      // Fill above if the view is taller than the logical stage.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = this.arena.sky[0];
      ctx.fillRect(0, 0, this.canvas.width, Math.ceil(this.offY * k) + 2);
      if (z > 1) {
        // zoomed in: scale the backdrop about the same focus as the stage, a
        // little less than the stage itself (it is further away).
        const Z = this.zf || ZF0, zz = 1 + (z - 1) * 0.7;
        ctx.setTransform(zz, 0, 0, zz, Z.x * (1 - zz), Z.y * (1 - zz));
      }
      const H = REP.Stages.FB + 24, L = this.bgLayers.layers;
      for (const name of REP.Stages.DRAW_LAYERS) {
        const l = L[name];
        // shake moves the near layers slightly, never the sky
        const sh = name === 'near' ? 0.6 : name === 'mid' ? 0.3 : 0;
        const ox = -(left * l.par) - 30 + this.shakeX * sh;
        ctx.drawImage(l.c, ox * k, (this.offY + this.shakeY * sh) * k, l.lw * k, H * k);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },

    drawFloor(ctx) {
      const a = this.arena, F = a.floor;
      ctx.save();
      this.worldTransform(ctx);
      const bottom = this.viewH - this.offY + 300;
      const g = ctx.createLinearGradient(0, FLOOR_BACK, 0, FLOOR_FRONT + 40);
      g.addColorStop(0, F.top); g.addColorStop(1, F.bottom);
      ctx.fillStyle = g;
      ctx.fillRect(-300, FLOOR_BACK, this.viewW + 600, bottom - FLOOR_BACK);
      // perspective seams: flagstones (or roof tiles) that recede to a vanishing point
      // floor kinds: stone flags (default), roof tiles, planks, or plain ground (sand, grass, snow)
      const kind = F.kind || (F.tiles ? 'tiles' : 'stone'), plain = kind === 'plain';
      const vpX = this.viewW / 2, step = kind === 'tiles' ? 46 : kind === 'planks' ? 170 : 96;
      const start = Math.floor((this.camX - this.viewW * 1.5) / step) * step;
      ctx.strokeStyle = F.seam; ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (!plain) for (let wx = start; wx < this.camX + this.viewW * 1.5; wx += step) {
        const bx = this.sx(wx);
        ctx.moveTo(bx, FLOOR_BACK); ctx.lineTo(vpX + (bx - vpX) * 1.6, FLOOR_FRONT + 60);
      }
      const rows = plain ? 0 : kind === 'tiles' ? 7 : kind === 'planks' ? 11 : 5;
      for (let i = 1; i <= rows; i++) {
        const y = FLOOR_BACK + Math.pow(i / rows, 1.5) * (FLOOR_FRONT + 60 - FLOOR_BACK);
        ctx.moveTo(-this.viewW, y); ctx.lineTo(this.viewW * 2, y);
      }
      ctx.stroke();
      // worn highlights on alternate stones
      ctx.fillStyle = F.glint;
      if (plain) {
        // soft drifts and ripples instead of stones
        for (let wx = start; wx < this.camX + this.viewW * 1.5; wx += step) {
          const h = REP.U.mulberry32(Math.round(wx) * 13 + 7)();
          const y = FLOOR_BACK + 6 + h * (FLOOR_FRONT - FLOOR_BACK + 20), bx = this.sx(wx) + h * 40, k = 1 + (y - FLOOR_BACK) / 260;
          ctx.beginPath(); ctx.ellipse(vpX + (bx - vpX) * k, y, 60 * k, 3 * k, 0, 0, Math.PI * 2); ctx.fill();
        }
      } else
      for (let wx = start, n = 0; wx < this.camX + this.viewW * 1.5; wx += step, n++) {
        if ((n * 7) % 3) continue;
        const bx = this.sx(wx), w = step * 0.8;
        ctx.beginPath();
        ctx.moveTo(bx, FLOOR_BACK + 2); ctx.lineTo(bx + w, FLOOR_BACK + 2);
        ctx.lineTo(vpX + (bx + w - vpX) * 1.25, FLOOR_BACK + 40); ctx.lineTo(vpX + (bx - vpX) * 1.25, FLOOR_BACK + 40);
        ctx.fill();
      }
      if (F.cracks) {
        // glowing fissures in the rock
        ctx.strokeStyle = F.cracks; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.55 + 0.15 * Math.sin(performance.now() / 600);
        for (let wx = Math.floor((this.camX - this.viewW) / 230) * 230; wx < this.camX + this.viewW; wx += 230) {
          const r = REP.U.mulberry32(Math.round(wx) * 31 + 5);
          let x = this.sx(wx) + r() * 120, y = FLOOR_BACK + 4 + r() * 30;
          ctx.beginPath(); ctx.moveTo(x, y);
          for (let i = 0; i < 5; i++) { x += (r() - 0.3) * 40; y += 8 + r() * 18; ctx.lineTo(vpX + (x - vpX) * (1 + (y - FLOOR_BACK) / 300), y); }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (F.runes) {
        // a faint summoning circle under the boss arena's centre
        const cx = this.sx(REP.ARENA.width / 2), cy = (FLOOR_BACK + FLOOR_FRONT) / 2;
        ctx.strokeStyle = 'rgba(176,48,106,0.22)'; ctx.lineWidth = 2;
        for (const r of [1, 0.78]) { ctx.beginPath(); ctx.ellipse(cx, cy, 260 * r, 34 * r, 0, 0, Math.PI * 2); ctx.stroke(); }
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const t = i / 12 * Math.PI * 2;
          ctx.moveTo(cx + Math.cos(t) * 203, cy + Math.sin(t) * 26.5); ctx.lineTo(cx + Math.cos(t) * 260, cy + Math.sin(t) * 34);
        }
        ctx.stroke();
      }
      // mist where the floor meets the backdrop, and a contact shadow line
      const fb = a.fogBand;
      const mg = ctx.createLinearGradient(0, FLOOR_BACK - 6, 0, FLOOR_BACK + 34);
      mg.addColorStop(0, REP.Stages.rgba(fb[0], fb[1] * 0.55)); mg.addColorStop(1, REP.Stages.rgba(fb[0], 0));
      ctx.fillStyle = mg; ctx.fillRect(-this.viewW, FLOOR_BACK - 6, this.viewW * 3, 40);
      // the ring's edges: worn bronze studs rather than a hard red bar
      for (const ex of [REP.ARENA.minX - 25, REP.ARENA.maxX + 25]) {
        const x = this.sx(ex);
        if (x < -30 || x > this.viewW + 30) continue;
        for (let i = 0; i < 4; i++) {
          const t = i / 3, y = FLOOR_BACK + 8 + t * (FLOOR_FRONT - FLOOR_BACK + 6), sx = vpX + (x - vpX) * (1 + 0.6 * t);
          ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(sx - 3 - t * 2, y, 6 + t * 4, 3 + t * 2);
          ctx.fillStyle = 'rgba(176,132,74,0.55)'; ctx.fillRect(sx - 2 - t * 2, y - 1, 4 + t * 4, 2 + t);
        }
      }
      // vignette toward the bottom edge
      const vg = ctx.createLinearGradient(0, FLOOR_FRONT - 10, 0, FLOOR_FRONT + 80);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = vg; ctx.fillRect(-this.viewW, FLOOR_FRONT - 10, this.viewW * 3, bottom);
      ctx.restore();
    },

    /** Sparse debris in front of the fighters, along the bottom edge (fast parallax). */
    drawForeground(ctx) {
      const kind = this.arena.fg;
      if (!kind) return;
      ctx.save();
      this.worldTransform(ctx);
      const left = this.camX - this.viewW / 2, par = 1.3, base = this.viewH - this.offY + 4;
      const span = 520, start = Math.floor((left * par - 200) / span);
      ctx.fillStyle = '#050405';
      for (let i = start; i < start + Math.ceil(this.viewW * 1.1 / span) + 2; i++) {
        const h = REP.U.mulberry32(i * 7349 + 11)();
        const x = i * span + h * 260 - left * par;
        if (kind === 'chains') {
          ctx.strokeStyle = '#060408'; ctx.lineWidth = 3;
          const len = 70 + h * 90;
          ctx.beginPath();
          for (let y = -this.offY; y < len - this.offY; y += 12) { ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y + 7); ctx.moveTo(x + 4, y + 6); ctx.lineTo(x - 4, y + 13); }
          ctx.stroke();
          continue;
        }
        ctx.beginPath();
        if (kind === 'grass') {
          for (let k = 0; k < 9; k++) {
            const bx = x + k * 7, hh = 26 + ((h * 97 + k * 0.37) % 1) * 34, lean = (k - 4) * 3;
            ctx.moveTo(bx - 2.5, base); ctx.quadraticCurveTo(bx + lean * 0.3, base - hh * 0.6, bx + lean, base - hh); ctx.lineTo(bx + 2.5, base);
          }
          ctx.moveTo(x + 120, base);
        } else if (kind === 'bones') {
          ctx.ellipse(x + 20, base - 12, 16, 13, 0, 0, Math.PI * 2); ctx.rect(x + 10, base - 4, 20, 8);
          ctx.moveTo(x + 60, base - 4); ctx.lineTo(x + 140, base - 16 - h * 10); ctx.lineTo(x + 142, base - 8 - h * 10); ctx.lineTo(x + 60, base + 4);
        } else if (kind === 'spears') {
          ctx.moveTo(x, base); ctx.lineTo(x + 30, base - 52 - h * 30); ctx.lineTo(x + 36, base - 50 - h * 30); ctx.lineTo(x + 12, base);
          ctx.moveTo(x + 50, base); ctx.quadraticCurveTo(x + 90, base - 28, x + 140, base);
        } else if (kind === 'tiles') {
          ctx.moveTo(x - 20, base); ctx.lineTo(x + 10, base - 22); ctx.lineTo(x + 70, base - 30); ctx.lineTo(x + 120, base);
        } else {
          // rubble / stones
          ctx.moveTo(x - 10, base); ctx.quadraticCurveTo(x + 10, base - 30 - h * 16, x + 50, base - 24);
          ctx.quadraticCurveTo(x + 70, base - 40, x + 100, base - 14); ctx.lineTo(x + 130, base);
        }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    },

    /* ---------- ambient particles ---------- */
    updateAmbient() {
      const type = this.arena.ambient, list = this.ambient;
      const max = type === 'rain' || type === 'snow' ? 70 : type === 'sand' ? 50 : type === 'fireflies' ? 26 : 34;
      while (list.length < max) list.push(this.spawnAmbient(type, true));
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        p.x += p.vx; p.y += p.vy; p.life++;
        if (type !== 'rain' && type !== 'embers' && type !== 'sand') p.x += Math.sin(p.life * 0.03 + p.seed) * (type === 'fireflies' ? 0.7 : 0.4);
        if (type === 'fireflies') p.y += Math.cos(p.life * 0.021 + p.seed) * 0.35;
        if (p.y > this.viewH + 10 || p.y < -20 || p.x < -40 || p.x > this.viewW + 40) list[i] = this.spawnAmbient(type, false);
      }
    },
    spawnAmbient(type, initial) {
      const W = this.viewW, H = this.viewH;
      const p = { x: Math.random() * W, y: 0, vx: 0, vy: 0, life: 0, seed: Math.random() * 6, r: 1 + Math.random() * 2 };
      if (type === 'rain') { p.y = initial ? Math.random() * H : -10; p.vx = -2.2; p.vy = 13 + Math.random() * 5; }
      else if (type === 'embers') { p.y = initial ? Math.random() * H : H + 5; p.vx = (Math.random() - 0.5) * 0.6; p.vy = -0.5 - Math.random() * 1.1; }
      else if (type === 'petals') { p.y = initial ? Math.random() * H : -10; p.vx = 0.4 + Math.random() * 0.6; p.vy = 0.5 + Math.random() * 0.6; }
      else if (type === 'ash') { p.y = initial ? Math.random() * H : -10; p.vx = 0.3 + Math.random() * 0.5; p.vy = 0.35 + Math.random() * 0.4; }
      else if (type === 'embersAsh') {
        p.ember = Math.random() < 0.4;
        if (p.ember) { p.y = initial ? Math.random() * H : H + 5; p.vx = 0.3 + Math.random() * 0.6; p.vy = -0.6 - Math.random(); }
        else { p.y = initial ? Math.random() * H : -10; p.vx = 0.5 + Math.random() * 0.5; p.vy = 0.3 + Math.random() * 0.4; }
      } else if (type === 'snow') { p.y = initial ? Math.random() * H : -10; p.vx = (Math.random() - 0.6) * 0.5; p.vy = 0.5 + Math.random() * 0.8; }
      else if (type === 'sand') { p.x = initial ? Math.random() * W : -30; p.y = Math.random() * H; p.vx = 3 + Math.random() * 3; p.vy = 0.1 + Math.random() * 0.3; }
      else if (type === 'fireflies') { p.y = H * 0.3 + Math.random() * H * 0.55; p.vx = (Math.random() - 0.5) * 0.3; p.vy = (Math.random() - 0.5) * 0.2; }
      else if (type === 'leaves') { p.y = initial ? Math.random() * H : -10; p.vx = 0.6 + Math.random() * 0.8; p.vy = 0.6 + Math.random() * 0.6; }
      else if (type === 'spray') { p.y = initial ? Math.random() * H : H + 5; p.vx = 0.2 + Math.random() * 0.4; p.vy = -0.3 - Math.random() * 0.5; p.r = 2 + Math.random() * 5; }
      else if (type === 'souls') { p.y = initial ? Math.random() * H : H + 5; p.vx = (Math.random() - 0.5) * 0.3; p.vy = -0.3 - Math.random() * 0.5; p.r = 2 + Math.random() * 3; }
      else if (type === 'motes' || type === 'motesGold') { p.y = initial ? Math.random() * H : H + 5; p.vx = (Math.random() - 0.5) * 0.3; p.vy = -0.2 - Math.random() * 0.35; }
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
          else if (type === 'ash' || (type === 'embersAsh' && !p.ember)) { ctx.fillStyle = 'rgba(214,208,198,0.4)'; ctx.fillRect(p.x, p.y, p.r * 0.9, p.r * 0.7); }
          else if (type === 'embersAsh') { ctx.fillStyle = `rgba(255,${120 + (p.seed * 15) | 0},60,${0.4 + 0.3 * Math.sin(p.life * 0.12 + p.seed)})`; ctx.fillRect(p.x, p.y, p.r * 0.8, p.r * 0.8); }
          else if (type === 'snow') { ctx.fillStyle = 'rgba(240,246,255,0.7)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.8, 0, Math.PI * 2); ctx.fill(); }
          else if (type === 'sand') { ctx.fillStyle = 'rgba(236,206,160,0.35)'; ctx.fillRect(p.x, p.y, 4 + p.r * 3, 1); }
          else if (type === 'fireflies') { const a = 0.35 + 0.35 * Math.sin(p.life * 0.08 + p.seed * 3); ctx.fillStyle = `rgba(220,255,140,${a * 0.25})`; ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = `rgba(240,255,170,${a})`; ctx.fillRect(p.x - 1, p.y - 1, 2.2, 2.2); }
          else if (type === 'leaves') { ctx.fillStyle = 'rgba(120,150,70,0.7)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 2.4, p.r * 0.9, p.life * 0.04 + p.seed, 0, Math.PI * 2); ctx.fill(); }
          else if (type === 'spray') { ctx.fillStyle = 'rgba(240,248,248,0.12)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
          else if (type === 'souls') { ctx.fillStyle = `rgba(200,210,255,${0.12 + 0.1 * Math.sin(p.life * 0.04 + p.seed)})`; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 2.2, 0, 0, Math.PI * 2); ctx.fill(); }
          else if (type === 'motesGold') { ctx.fillStyle = `rgba(${p.seed > 3 ? '255,210,110' : '140,255,220'},${0.3 + 0.25 * Math.sin(p.life * 0.05 + p.seed)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.8, 0, Math.PI * 2); ctx.fill(); }
          else if (type === 'motes') { ctx.fillStyle = `rgba(${p.seed > 3 ? '255,60,110' : '170,90,255'},${0.25 + 0.25 * Math.sin(p.life * 0.05 + p.seed)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.8, 0, Math.PI * 2); ctx.fill(); }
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
      // stepping into the scene: the fighter recedes into the haze
      const deep = ((REP.LANE_Z || 65) - f.z) / ((REP.DODGE && REP.DODGE.dz) || 54);
      if (deep > 0.05) ctx.globalAlpha *= 1 - 0.32 * Math.min(1, deep);
      paintFighter(ctx, f, this);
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
      // Grain and vignette are baked once per screen size into a single
      // overlay, so each frame costs one unscaled image copy.
      const W = this.canvas.width, H = this.canvas.height;
      if (!this.paperC || this.paperKey !== W + 'x' + H) {
        const c = this.paperC || (this.paperC = document.createElement('canvas'));
        c.width = W; c.height = H;
        const g = c.getContext('2d');
        g.clearRect(0, 0, W, H);
        g.globalAlpha = 0.09; g.fillStyle = this.paper; g.fillRect(0, 0, W, H);
        g.globalAlpha = 1;
        const v = g.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
        g.fillStyle = v; g.fillRect(0, 0, W, H);
        this.paperKey = W + 'x' + H;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.paperC, 0, 0);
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
      // an iron medallion with a bronze rim
      const oct = (r) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r * 1.12, Math.sin(a) * r); } ctx.closePath(); };
      const mg = ctx.createLinearGradient(0, -24, 0, 24);
      mg.addColorStop(0, '#34322f'); mg.addColorStop(0.5, IRON); mg.addColorStop(1, '#0c0b0d');
      oct(26); ctx.fillStyle = mg; ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = BRONZE; ctx.lineWidth = 2; ctx.stroke();
      oct(21); ctx.strokeStyle = 'rgba(201,160,94,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      const tleft = Math.max(0, Math.ceil(game.timer));
      ctx.fillStyle = tleft <= 10 && game.phase === 'fight' && (game.frame % 30 < 15) ? '#d0453f' : PARCH;
      ctx.font = `${game.timerInfinite ? 30 : 26}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(game.timerInfinite ? '∞' : String(tleft), 0, 2);
      ctx.restore();

      // round pips
      const need = game.roundsToWin || 2;
      for (let s = 0; s < (game.boss ? 0 : 2); s++) {
        for (let i = 0; i < need; i++) {
          const px = s === 0 ? cx - 52 - i * 16 : cx + 52 + i * 16;
          ctx.save(); ctx.translate(px, top + 46); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = game.roundWins[s] > i ? BRONZE_HI : IRON;
          ctx.strokeStyle = BRONZE; ctx.lineWidth = 1.5;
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
      ctx.fillStyle = 'rgba(13,12,14,0.92)'; shape(1, y - 3, h + 6); ctx.fill();
      ctx.fillStyle = 'rgba(232,223,201,0.85)'; shape(ghost, y, h); ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, i === 0 ? '#d9ccff' : i === 1 ? '#ff2a44' : '#ff3b55'); g.addColorStop(1, i === 0 ? '#5b3fa8' : i === 1 ? '#6a0614' : '#2a0007');
      ctx.fillStyle = g; shape(hp, y, h); ctx.fill();
      // segment ticks so progress reads at a glance
      ctx.strokeStyle = 'rgba(10,10,11,0.6)'; ctx.lineWidth = 1;
      for (let q = 1; q < 4; q++) { const xx = x + w * q / 4; ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx - sk, y + h); ctx.stroke(); }
      ctx.strokeStyle = boss.transforming ? BRONZE_HI : BRONZE; ctx.lineWidth = 1.5; shape(1, y, h); ctx.stroke();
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
        ctx.font = `40px ${FONT}`;
        const num = String(k.n);
        ctx.lineWidth = 7; ctx.strokeStyle = '#0a0a0b'; ctx.strokeText(num, 0, 0);
        ctx.fillStyle = k.n >= 5 ? BRONZE_HI : '#c9393f'; ctx.fillText(num, 0, 0);
        const nw = ctx.measureText(num).width;
        ctx.font = `16px ${FONT}`;
        const hx = s === 0 ? nw + 6 : -nw - 6;
        ctx.lineWidth = 5; ctx.strokeText('HITS', hx, -4);
        ctx.fillStyle = PARCH; ctx.fillText('HITS', hx, -4);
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
      // iron frame, parchment "damage taken" ghost, blood-red health, bronze trim
      const fg = ctx.createLinearGradient(0, y - 3, 0, y + h + 3);
      fg.addColorStop(0, '#2c2a2d'); fg.addColorStop(1, '#0d0c0e');
      ctx.fillStyle = fg; shape(1, y - 3, h + 6); ctx.fill();
      ctx.fillStyle = 'rgba(232,223,201,0.85)'; shape(ghost, y, h); ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, hp < 0.25 ? '#d24a3f' : '#c0393d'); g.addColorStop(0.5, BLOOD); g.addColorStop(1, '#4e0c11');
      ctx.fillStyle = g; shape(hp, y, h); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,200,0.18)'; shape(hp, y + 1, 3); ctx.fill(); // sheen
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3; shape(1, y - 1, h + 2); ctx.stroke();
      ctx.strokeStyle = BRONZE; ctx.lineWidth = 1.5; shape(1, y - 1, h + 2); ctx.stroke();
      // danger: the frame throbs red when a fighter is nearly out
      if (hp > 0 && hp < 0.25) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 140);
        ctx.save();
        ctx.shadowColor = '#c0393d'; ctx.shadowBlur = 8 + 10 * pulse;
        ctx.strokeStyle = `rgba(200,58,60,${0.45 + 0.55 * pulse})`; ctx.lineWidth = 2.5;
        shape(1, y - 1, h + 2); ctx.stroke();
        ctx.restore();
      }
      // stamina
      const st = clamp(f.stamina / f.maxStamina, 0, 1);
      ctx.fillStyle = 'rgba(13,12,14,0.9)'; shape(1, y + h + 4, 5); ctx.fill();
      ctx.fillStyle = f.guardBroken > 0 ? '#c0393d' : (st < 0.3 ? BRONZE : '#aab4bc'); shape(st, y + h + 4, 5); ctx.fill();
      // name
      ctx.font = `15px ${FONT}`;
      ctx.textBaseline = 'top';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineJoin = 'round';
      ctx.fillStyle = PARCH;
      ctx.textAlign = right ? 'right' : 'left';
      const label = f.name.toUpperCase() + (f.isAI ? '' : (f.side === 0 ? '  · P1' : ''));
      const ly = y + h + (f.chi ? 17 : 13);
      ctx.strokeText(label, right ? x + w - 4 : x + 4, ly);
      ctx.fillText(label, right ? x + w - 4 : x + 4, ly);
      if (f.chi && REP.Chi) { ctx.save(); REP.Chi.drawMeter(ctx, x + (right ? w * 0.35 : 0), y + h + 11, w * 0.65, f, right); ctx.restore(); }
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
        // bronze rules above and below, a thin blood line inside
        ctx.fillStyle = BRONZE;
        ctx.fillRect(-bw / 2, -bh / 2 - 3, bw, 2);
        ctx.fillRect(-bw / 2, bh / 2 + (a.sub ? 14 : 0) + 1, bw, 2);
        ctx.fillStyle = 'rgba(142,27,35,0.8)';
        ctx.fillRect(-bw / 2, -bh / 2, bw, 1.5);
        ctx.fillRect(-bw / 2, bh / 2 + (a.sub ? 14 : 0) - 1.5, bw, 1.5);
        // drifting ash
        ctx.fillStyle = 'rgba(232,223,201,0.06)';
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
        ctx.fillStyle = a.burstColor || 'rgba(142,27,35,0.92)';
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
      ctx.font = `${Math.round((a.size || 92) * 0.78)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 12; ctx.strokeStyle = '#0a0a0b'; ctx.strokeText(a.text, 6, 6);
      ctx.fillStyle = '#0a0a0b'; ctx.fillText(a.text, 6, 6);
      ctx.lineWidth = 8; ctx.strokeStyle = '#0a0a0b'; ctx.strokeText(a.text, 0, 0);
      ctx.fillStyle = a.color || PARCH; ctx.fillText(a.text, 0, 0);
      if (a.sub) {
        ctx.font = `19px ${FONT}`;
        ctx.lineWidth = 5; ctx.strokeText(a.sub, 0, (a.size || 92) * 0.62);
        ctx.fillStyle = BRONZE_HI; ctx.fillText(a.sub, 0, (a.size || 92) * 0.62);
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
      f.portrait = true; // cloth rests in its analytic shape (no previous frame)
      f.time = opts.time || 0;
      f.seed = 1.3;
      if (opts.form !== undefined && REP.Boss && charId === 'vharzun') this.bossFormPreview(f, opts.form);
      if (opts.pose === 'victory') { f.state = 'victory'; f.stateTime = 40; }
      f.blendIn = 0;
      f.buildPose(); f.solve();
      if (opts.face) {
        // dialogue close-up: the head and shoulders fill the frame
        const J = f.joints, r = (J.headR || 8) * f.scale / REP.FIGURE_SCALE;
        const kf = H / (Math.max(6, J.headR || 8) * 4.4);
        ctx.setTransform(kf, 0, 0, kf, W / 2 - J.headX * kf, H * 0.46 - J.headY * kf);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        void r;
        paintFighter(ctx, f, this);
        return f;
      }
      const figH = 128 * f.scale;
      const k = Math.min((H * 0.78) / figH, (W * 0.62) / (60 * f.scale));
      ctx.setTransform(k, 0, 0, k, W / 2 - f.facing * 6 * k, H * 0.93);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.ellipse(0, 2, 30 * f.scale, 6, 0, 0, Math.PI * 2); ctx.fill();
      paintFighter(ctx, f, this);
      return f;
    },

    /** Dress a portrait fighter as one of Vharzun's three boss forms (menus only). */
    bossFormPreview(f, i) {
      const F = REP.Boss.FORMS[i];
      if (!F) return;
      f.isBoss = true; f.bossForm = i;
      f.weapon = F.weapon;
      f.guard = REP.Pose.make(F.weapon.guard_pose);
      f.pose = REP.Pose.copy(f.guard, {});
      f.look = Object.assign({}, F.look, { metal: '#cfe8ff', metalDark: '#2a2c31', handle: '#140608', glint: '#ffffff' });
      f._colors = null;
      f.armColor = F.look.armColor || null;
      f.scale = F.scale * REP.FIGURE_SCALE;
      f.armF = F.armF;
      f.monsterArm = i === 1 ? 1 : 0; f.monsterness = i === 2 ? 1 : 0; f.crown = i === 2 ? 1 : 0;
      f.bulk = i === 0 ? 0 : i === 1 ? 0.1 : 0.35;
      f.gait = REP.Arts.GAITS[F.gait] || f.gait;
      f.art = Object.assign({ name: F.title, stance: {} }, F.art);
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
      // mirror match: the second fighter wears their alternate colour
      if (fs.length === 2) { fs[0].altColors = false; fs[1].altColors = game.fighters[0].charId === game.fighters[1].charId; }
      if (fs.length === 2 && fs[0].z > fs[1].z) { const t = fs[0]; fs[0] = fs[1]; fs[1] = t; }
      for (const f of fs) this.drawShadow(ctx, f);
      if (game.effects) game.effects.drawBehind(ctx, this);
      if (!(game.effects && game.effects.lowQuality)) for (let i = 0; i < game.fighters.length; i++) this.drawGhosts(ctx, game.fighters[i]);
      for (const f of fs) this.drawFighter(ctx, f);
      if (game.hazards) game.hazards.draw(ctx, this);
      if (game.effects) game.effects.draw(ctx, this);
      if (game.debugHitboxes && REP.Combat) REP.Combat.drawDebug(ctx, game, this);
      ctx.restore();

      this.drawForeground(ctx);
      this.drawAmbient(ctx);
      if (!this.flat) this.drawPaper(ctx);
      if (game.effects && game.effects.drawScreen) game.effects.drawScreen(ctx, this);
      this.drawHUD(ctx, game);
      this.drawAnnouncement(ctx, game.announcement);
    }
  };

  /* ---------------------------------------------------------------
   * Fighter painter. Local space: origin at the fighter's feet.
   * Fighters are drawn as silhouettes by the character-art module (js/inkart.js).
   * --------------------------------------------------------------- */
  function paintFighter(ctx, f, R) { REP.InkArt.draw(ctx, f, R); }

  const ZF0 = { x: 0, y: 0 };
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

  REP.Renderer = Renderer;
})();
