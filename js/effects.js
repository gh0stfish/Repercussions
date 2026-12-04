/* REPERCUSSION — visual effects: impact flashes, sparks, dust, shockwaves,
 * weapon trails, pop-up text and full-screen flashes.
 * Effects live in world space (x, z, h = height) and are pooled lightly. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { rand } = REP.U;

  const MAX_PARTICLES = 220;

  /** '#rrggbb' → [r, g, b] (cached). */
  const RGB = new Map();
  function rgbOf(hex) {
    let v = RGB.get(hex);
    if (!v) {
      const h = (hex && hex[0] === '#' && hex.length === 7) ? hex : '#ffffff';
      const n = parseInt(h.slice(1), 16);
      v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      RGB.set(hex, v);
    }
    return v;
  }
  function rgbaOf(hex, a) { const c = rgbOf(hex); return `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`; }
  /** Mix a colour toward white by t (0..1). */
  function lighten(hex, t) {
    const c = rgbOf(hex), m = (v) => Math.round(v + (255 - v) * t);
    return `rgb(${m(c[0])},${m(c[1])},${m(c[2])})`;
  }

  class Effects {
    constructor() {
      this.parts = [];
      this.trails = new Map();   // fighter id → [{bx,bh,tx,th,z,age}]
      this.texts = [];
      this.screenFlash = 0;
      this.screenFlashColor = '#ffffff';
      this.lowQuality = false;
    }

    add(p) {
      if (this.parts.length >= MAX_PARTICLES) this.parts.shift();
      p.age = 0;
      this.parts.push(p);
      return p;
    }

    /* ------------ emitters ------------ */
    /** A clean hit: accent bloom, a sharp white core, a cut in the blow's
     * direction and sparks thrown along it. Lows kick up dust instead of
     * spraying upward; finishers add a ring and a wider bloom. */
    impact(x, z, h, dir, big, accent, opt) {
      opt = opt || {};
      const acc = accent || '#d0142c', fin = !!opt.finisher;
      this.add({ type: 'bloom', x, z, h, max: big ? 14 : 9, size: fin ? 120 : big ? 80 : 46, color: acc });
      this.add({ type: 'flash', x, z, h, max: big ? 9 : 6, size: big ? 46 : 28, rot: rand(0, 6), color: '#ffffff', accent: lighten(acc, 0.35), thin: true });
      this.add({ type: 'slash', x, z, h, max: big ? 10 : 7, size: big ? 96 : 62, rot: (opt.low ? rand(0.1, 0.35) : rand(-0.9, -0.3)) * dir, color: acc });
      const n = this.lowQuality ? 6 : (big ? 16 : 9);
      for (let i = 0; i < n; i++) {
        const a = (opt.low ? rand(-0.2, 0.6) : rand(-1.1, 1.1)) + (dir > 0 ? 0 : Math.PI);
        const sp = rand(3, big ? 11 : 7);
        this.add({ type: 'spark', x, z, h, vx: Math.cos(a) * sp, vh: -Math.sin(a) * sp + rand(0, 3), max: rand(10, 22), color: i % 3 ? lighten(acc, 0.6) : acc, size: rand(2, 4) });
      }
      if (opt.low) this.dust(x, z, 6, 0.9);
      if (fin) this.add({ type: 'ring', x, z, h, max: 16, size: 90, color: acc });
      if (big) { this.screenFlash = fin ? 3 : 2; this.screenFlashColor = fin ? acc : '#ffffff'; }
      if (big && !this.lowQuality) {
        // ink splatter flung along the blow, and manga focus lines
        for (let i = 0; i < 6; i++) {
          const a = rand(-0.8, 0.8) + (dir > 0 ? 0 : Math.PI);
          const sp = rand(2.5, 7);
          this.add({ type: 'ink', x, z, h, vx: Math.cos(a) * sp, vh: -Math.sin(a) * sp + rand(1, 3), max: rand(18, 30), size: rand(2, 5.5), color: i % 3 ? '#070606' : (accent || '#a3101f'), rot: rand(0, 6) });
        }
        this.add({ type: 'lines', x, z, h, max: 9, size: 120, rot: rand(0, 6) });
      }
    }

    /** Counter hit: gold. A double ring and a warm bloom, distinct from normal impacts. */
    counterFlash(x, z, h) {
      this.add({ type: 'bloom', x, z, h, max: 12, size: 90, color: '#e8c26a' });
      this.add({ type: 'ring', x, z, h, max: 14, size: 70, color: '#e8c26a' });
      this.add({ type: 'ring', x, z, h, max: 9, size: 40, color: '#fff3c4' });
    }

    /** Blocked: cold steel. A guard arc on the defender's side and short
     * metal-on-metal sparks; no bloom, so it never reads as a hit. */
    blockSpark(x, z, h, dir, heavy) {
      this.add({ type: 'guard', x, z, h, max: heavy ? 12 : 9, size: heavy ? 46 : 36, dir, color: '#9fb3c8' });
      for (let i = 0; i < (this.lowQuality ? 4 : 8); i++) {
        const a = rand(-0.7, 0.7) + (dir > 0 ? Math.PI : 0);
        const sp = rand(3, 7);
        this.add({ type: 'spark', x, z, h, vx: Math.cos(a) * sp, vh: -Math.sin(a) * sp + rand(1, 3), max: rand(6, 12), color: i % 3 ? '#c9d4df' : '#ffd9a0', size: rand(1.2, 2.4) });
      }
    }

    /** Parry: a bright cyan clash — crossed blades, a lens flare and a ring. */
    parry(x, z, h, dir) {
      this.add({ type: 'clash', x, z, h, max: 14, size: 64, color: '#7ad8ff' });
      this.add({ type: 'ring', x, z, h, max: 12, size: 58, color: '#7ad8ff' });
      for (let i = 0; i < (this.lowQuality ? 6 : 12); i++) {
        const a = rand(0, Math.PI * 2), sp = rand(3, 8);
        this.add({ type: 'spark', x, z, h, vx: Math.cos(a) * sp, vh: Math.sin(a) * sp + 1, max: rand(8, 16), color: i % 2 ? '#e6f8ff' : '#7ad8ff', size: rand(1.5, 3) });
      }
      this.screenFlash = Math.max(this.screenFlash, 2); this.screenFlashColor = '#7ad8ff';
    }

    armorSpark(x, z, h) {
      this.add({ type: 'ring', x, z, h, max: 12, size: 34, color: '#e8c26a' });
      for (let i = 0; i < 8; i++) this.add({ type: 'spark', x, z, h, vx: rand(-5, 5), vh: rand(-2, 6), max: rand(8, 14), color: '#e8c26a', size: 2.5 });
    }

    guardBreak(x, z, h, dir) {
      this.add({ type: 'flash', x, z, h, max: 14, size: 80, rot: 0, color: '#ffffff', accent: '#ff2a44' });
      this.add({ type: 'ring', x, z, h, max: 16, size: 60, color: '#ff2a44' });
      for (let i = 0; i < 14; i++) {
        // shards of the broken guard
        this.add({ type: 'shard', x, z, h, vx: rand(-6, 6) + dir * 3, vh: rand(1, 8), max: rand(20, 34), color: '#cfe3ff', size: rand(3, 6), rot: rand(0, 6), vr: rand(-0.3, 0.3) });
      }
      this.screenFlash = 4; this.screenFlashColor = '#ff2a44';
    }

    /** Blood-red droplet from a bleeding fighter. */
    drip(f) {
      this.add({ type: 'spark', x: f.x + rand(-8, 8), z: f.z, h: f.y + f.height * rand(0.4, 0.75), vx: rand(-0.6, 0.6), vh: rand(0, 1.2), max: 26, color: '#d0142c', size: 2.6 });
    }

    /** A flicker of flame from a burning fighter. */
    burn(f) {
      this.add({ type: 'spark', x: f.x + rand(-12, 12), z: f.z, h: f.y + f.height * rand(0.2, 0.8), vx: rand(-0.5, 0.5), vh: rand(1.5, 3), max: rand(14, 22), color: Math.random() < 0.5 ? '#ff7a2a' : '#ffd27a', size: rand(1.8, 3) });
    }
    /** A lightning arc thrown off a hit. */
    zap(x, z, h, color) {
      color = color || '#9fe2ff';
      this.add({ type: 'ring', x, z, h, max: 8, size: 40, color });
      for (let i = 0; i < (this.lowQuality ? 5 : 10); i++) {
        const a = rand(0, Math.PI * 2), sp = rand(4, 9);
        this.add({ type: 'spark', x, z, h, vx: Math.cos(a) * sp, vh: Math.sin(a) * sp, max: rand(6, 12), color: i % 2 ? '#ffffff' : color, size: rand(1.2, 2.4) });
      }
    }

    dust(x, z, n = 8, power = 1) {
      if (this.lowQuality) n = Math.ceil(n / 2);
      for (let i = 0; i < n; i++) {
        this.add({ type: 'dust', x: x + rand(-14, 14), z: z + rand(-4, 4), h: rand(0, 6), vx: rand(-2.2, 2.2) * power, vh: rand(0.2, 1.4) * power, max: rand(22, 40), size: rand(6, 13) * power, color: 'rgba(200,190,180,' });
      }
    }

    /* ---- supernatural effects (boss) ---- */
    /** Motes of light drawn inward to a point (summoning, charging). */
    converge(x, z, h, color) {
      const n = this.lowQuality ? 6 : 12;
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2), r = rand(40, 75), life = Math.round(rand(14, 20));
        this.add({ type: 'mote', x: x + Math.cos(a) * r, z, h: h + Math.sin(a) * r * 0.8, vx: -Math.cos(a) * r / life, vh: -Math.sin(a) * r * 0.8 / life, noDrag: true, max: life, size: rand(1.6, 3), color });
      }
    }
    /** A summoned weapon breaking apart into light. */
    shatter(x, z, h, color) {
      const n = this.lowQuality ? 6 : 14;
      for (let i = 0; i < n; i++) this.add({ type: 'shard', x: x + rand(-20, 20), z, h: h + rand(-20, 20), vx: rand(-3.5, 3.5), vh: rand(-1, 5), max: rand(16, 26), color, size: rand(2, 4.5), rot: rand(0, 6), vr: rand(-0.4, 0.4) });
      this.add({ type: 'ring', x, z, h, max: 12, size: 46, color });
    }
    /** Rising wisps (transformations, stances). */
    mist(x, z, h, color) {
      this.add({ type: 'mote', x, z, h, vx: rand(-0.5, 0.5), vh: rand(0.8, 2), max: rand(20, 34), size: rand(2, 4.5), color, soft: true });
    }
    /** Teleport smoke: dark expanding puffs with crimson sparks. */
    smoke(x, z, sc) {
      const n = this.lowQuality ? 5 : 10;
      for (let i = 0; i < n; i++) this.add({ type: 'puff', x: x + rand(-18, 18), z, h: rand(10, 120) * (sc || 1) / 1.32, vx: rand(-1.2, 1.2), vh: rand(-0.3, 1), max: rand(20, 32), size: rand(10, 20), color: 'rgba(14,6,9,' });
      for (let i = 0; i < 6; i++) this.add({ type: 'spark', x, z, h: rand(30, 110), vx: rand(-4, 4), vh: rand(-2, 4), max: rand(10, 18), color: '#ff2a44', size: 2 });
    }
    /** Bomb / dive blast. */
    explosion(x, z, r, noFlash) {
      this.add({ type: 'flash', x, z, h: 14, max: 12, size: r * 1.3, rot: rand(0, 6), color: '#fff3c4', accent: '#ff2a44' });
      this.add({ type: 'ring', x, z, h: 0, max: 18, size: r * 2.2, color: '#ffd27a', flat: true });
      const n = this.lowQuality ? 6 : 12;
      for (let i = 0; i < n; i++) this.add({ type: 'puff', x: x + rand(-r * 0.6, r * 0.6), z, h: rand(4, 40), vx: rand(-1.6, 1.6), vh: rand(0.5, 2.2), max: rand(22, 36), size: rand(12, 22), color: 'rgba(24,10,12,' });
      for (let i = 0; i < n; i++) this.add({ type: 'spark', x, z, h: 10, vx: rand(-6, 6), vh: rand(3, 10), max: rand(14, 24), color: i % 2 ? '#ffd27a' : '#ff2a44', size: rand(2, 3.5) });
      if (!noFlash) { this.screenFlash = Math.max(this.screenFlash, 2); this.screenFlashColor = '#ffd27a'; }
    }
    /** Absolute Guard: a crimson ward flares where the blow lands. */
    ward(x, z, h) {
      this.add({ type: 'ward', x, z, h, max: 14, size: 52 });
    }

    shockwave(x, z, power = 1, color) {
      this.add({ type: 'ring', x, z, h: 0, max: 22, size: 110 * power, color: color || '#ff2a44', flat: true });
      this.add({ type: 'ring', x, z, h: 0, max: 16, size: 70 * power, color: '#ffffff', flat: true });
      this.dust(x, z, 16, 1.6 * power);
      for (let i = 0; i < 10; i++) this.add({ type: 'shard', x: x + rand(-30, 30), z, h: 2, vx: rand(-4, 4), vh: rand(3, 9), max: rand(20, 30), color: '#3a3433', size: rand(3, 6), rot: rand(0, 6), vr: rand(-0.3, 0.3) });
    }

    /** Text pops above a fighter ("COUNTER", "GUARD BREAK", "3 HITS"). */
    text(x, z, h, str, color, big) {
      // stack instead of overlapping: a fresh popup near this one moves up
      let lift = 0;
      for (const t of this.texts) if (t.age < 24 && Math.abs(t.x - x) < 90) lift = Math.max(lift, t.h - h + 26);
      this.texts.push({ x, z, h: h + lift, str, color: color || '#f2efe9', age: 0, max: 46, big: !!big });
      if (this.texts.length > 4) this.texts.shift();
    }

    /** Record weapon trail points for a fighter mid-swing. */
    recordTrail(f) {
      let list = this.trails.get(f.id);
      if (!list) { list = []; this.trails.set(f.id, list); }
      const m = f.move;
      if (f.state === 'attack' && m && m.limb === 'footB' && f.stateTime >= m.startup - 3 && f.stateTime <= m.startup + m.active + 1) {
        // kick arc: a thin smear along the shin, foot end strongest
        const j = f.joints;
        list.push({ bx: f.x + (j.kBx + (j.ftBx - j.kBx) * 0.45), bh: f.y - (j.kBy + (j.ftBy - j.kBy) * 0.45), tx: f.x + j.ftBx, th: f.y - j.ftBy, z: f.z, age: 0, heavy: false, color: f.look.trail || f.look.accent, style: 'arc', width: 0.7 });
      }
      const swinging = f.state === 'attack' && m && m.trail !== false && f.stateTime >= m.swingStart && f.stateTime <= m.startup + m.active + 1;
      if (swinging) {
        const j = f.joints, len = (f.weapon.length || 50) * f.scale;
        const tr = f.weapon.trail;
        const baseK = tr.style === 'smear' ? 0.62 : 0.3;
        const bx = j.hFx + j.wdx * len * baseK, by = j.hFy + j.wdy * len * baseK;
        const ext = tr.style === 'smear' ? 1.12 : 1;
        const tx = j.hFx + j.wdx * len * ext, ty = j.hFy + j.wdy * len * ext;
        list.push({ bx: f.x + bx, bh: f.y - by, tx: f.x + tx, th: f.y - ty, z: f.z, age: 0, heavy: m.kind === 'heavy', color: (tr.force && tr.color) || f.look.trail || f.look.accent || tr.color, style: tr.style, width: tr.width });
        if (tr.embers && !this.lowQuality && Math.random() < (m.kind === 'heavy' ? 0.9 : 0.45)) {
          this.add({ type: 'spark', x: f.x + tx, z: f.z, h: f.y - ty, vx: -j.wdx * 1.5 + rand(-1, 1), vh: rand(0, 2), max: rand(10, 18), color: tr.force ? (Math.random() < 0.5 ? tr.color : '#ffffff') : Math.random() < 0.5 ? '#ff7a2a' : '#ffd27a', size: rand(1.5, 2.6) });
        }
        if (f.weapon.grip === 'dual') {
          const ox = j.hBx + j.wBdx * len, oy = j.hBy + j.wBdy * len;
          list.push({ bx: f.x + j.hBx + j.wBdx * len * 0.3, bh: f.y - (j.hBy + j.wBdy * len * 0.3), tx: f.x + ox, th: f.y - oy, z: f.z, age: 0, heavy: false, color: (tr.force && tr.color) || f.look.trail || f.look.accent, off: true });
        }
      }
      for (let i = list.length - 1; i >= 0; i--) if (++list[i].age > 9) list.splice(i, 1);
    }

    update(fighters) {
      if (this.screenFlash > 0) this.screenFlash--;
      for (const f of fighters) this.recordTrail(f);
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age++;
        if (p.vx !== undefined) {
          p.x += p.vx; p.h += p.vh;
          if (p.type === 'spark' || p.type === 'shard' || p.type === 'ink') { p.vh -= 0.45; p.vx *= 0.96; if (p.h < 0) { p.h = 0; p.vh *= -0.3; p.vx *= 0.6; } }
          else if (!p.noDrag) { p.vx *= 0.93; p.vh *= 0.95; }
          if (p.vr) p.rot += p.vr;
        }
        if (p.age >= p.max) this.parts.splice(i, 1);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) if (++this.texts[i].age > this.texts[i].max) this.texts.splice(i, 1);
    }

    /* ------------ drawing (logical stage space) ------------ */
    pos(R, p) {
      const ds = R.depthScale(p.z);
      return { x: R.sx(p.x), y: R.groundY(p.z) - p.h * ds, ds };
    }

    drawBehind(ctx, R) {
      for (const p of this.parts) {
        if (p.type === 'ring' && p.flat) {
          const q = this.pos(R, p), k = p.age / p.max;
          ctx.strokeStyle = p.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 6 * (1 - k) + 1;
          ctx.beginPath(); ctx.ellipse(q.x, q.y, p.size * (0.3 + k) * q.ds, p.size * 0.22 * (0.3 + k) * q.ds, 0, 0, Math.PI * 2); ctx.stroke();
        } else if (p.type === 'puff') {
          const q = this.pos(R, p), k = p.age / p.max;
          ctx.fillStyle = p.color + (0.6 * (1 - k)).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(q.x, q.y, p.size * (0.6 + k * 1.1) * q.ds, 0, Math.PI * 2); ctx.fill();
        } else if (p.type === 'dust') {
          const q = this.pos(R, p), k = p.age / p.max;
          ctx.fillStyle = p.color + (0.35 * (1 - k)).toFixed(3) + ')';
          ctx.beginPath(); ctx.arc(q.x, q.y, p.size * (0.6 + k * 0.9) * q.ds, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    draw(ctx, R) {
      // weapon trails: ribbons between blade base and tip
      // The ribbon covers only the outer part of the blade and stays
      // translucent, so it reads as motion without hiding the fighters.
      const INNER = 0.45;
      for (const list of this.trails.values()) {
        for (let pass = 0; pass < 2; pass++) {
          const off = pass === 1;
          let a = null;
          for (let i = 0; i < list.length; i++) {
            const b = list[i];
            if (!!b.off !== off) continue;
            if (!a) { a = b; continue; }
            const ds = R.depthScale(b.z), gy = R.groundY(b.z);
            const smear = b.style === 'smear';
            const alpha = (1 - b.age / 10) * (smear ? 0.32 : (b.heavy ? 0.5 : 0.38));
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.fillStyle = b.color;
            const aix = a.bx + (a.tx - a.bx) * INNER, aih = a.bh + (a.th - a.bh) * INNER;
            const bix = b.bx + (b.tx - b.bx) * INNER, bih = b.bh + (b.th - b.bh) * INNER;
            ctx.beginPath();
            ctx.moveTo(R.sx(aix), gy - aih * ds);
            ctx.lineTo(R.sx(a.tx), gy - a.th * ds);
            ctx.lineTo(R.sx(b.tx), gy - b.th * ds);
            ctx.lineTo(R.sx(bix), gy - bih * ds);
            ctx.closePath(); ctx.fill();
            // bright cutting edge
            ctx.globalAlpha = Math.max(0, (1 - b.age / 10) * 0.9);
            ctx.strokeStyle = b.edge || (b.edge = lighten(b.color, smear ? 0.45 : 0.7));
            ctx.lineWidth = (b.heavy ? 3 : 2) * (b.width || 1);
            ctx.beginPath(); ctx.moveTo(R.sx(a.tx), gy - a.th * ds); ctx.lineTo(R.sx(b.tx), gy - b.th * ds); ctx.stroke();
            a = b;
          }
        }
      }
      ctx.globalAlpha = 1;

      for (const p of this.parts) {
        const k = p.age / p.max;
        if (p.type === 'spark') {
          const q = this.pos(R, p);
          ctx.strokeStyle = p.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = p.size * q.ds;
          ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - p.vx * 1.6, q.y + p.vh * 1.6); ctx.stroke();
        } else if (p.type === 'shard') {
          const q = this.pos(R, p);
          ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(p.rot);
          ctx.globalAlpha = 1 - k * k; ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(p.size * 0.7, p.size * 0.6); ctx.lineTo(-p.size * 0.6, p.size * 0.4); ctx.closePath(); ctx.fill();
          ctx.restore();
        } else if (p.type === 'flash') {
          const q = this.pos(R, p);
          const s = p.size * (0.6 + k * 0.6) * q.ds;
          ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(p.rot);
          ctx.globalAlpha = 1 - k;
          // comic impact star: accent outer, white inner
          for (const [col, mul] of [[p.accent, 1], [p.color, 0.62]]) {
            ctx.fillStyle = col;
            ctx.beginPath();
            const n = p.thin ? 6 : 10;
            for (let i = 0; i < n * 2; i++) {
              const r = (i % 2 ? (p.thin ? 0.16 : 0.38) : 1) * s * mul * (i % 4 === 0 ? 1.15 : 1);
              const a = (i / (n * 2)) * Math.PI * 2;
              ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            ctx.closePath(); ctx.fill();
          }
          ctx.restore();
        } else if (p.type === 'slash') {
          const q = this.pos(R, p);
          const len = p.size * q.ds * (k < 0.3 ? k / 0.3 : 1);
          ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(p.rot);
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(0, -4 * (1 - k) - 1); ctx.lineTo(len, 0); ctx.lineTo(0, 4 * (1 - k) + 1); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.moveTo(-len * 0.8, 0); ctx.lineTo(0, -1.5); ctx.lineTo(len * 0.8, 0); ctx.lineTo(0, 1.5); ctx.closePath(); ctx.fill();
          ctx.restore();
        } else if (p.type === 'bloom') {
          const q = this.pos(R, p), r = p.size * (0.5 + k * 0.7) * q.ds;
          const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
          g.addColorStop(0, rgbaOf(p.color, 0.75 * (1 - k))); g.addColorStop(0.45, rgbaOf(p.color, 0.3 * (1 - k))); g.addColorStop(1, rgbaOf(p.color, 0));
          ctx.globalAlpha = 1; ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
        } else if (p.type === 'guard') {
          // a steel crescent on the defender's side, facing the blow
          const q = this.pos(R, p), r = p.size * (0.8 + k * 0.35) * q.ds, face = p.dir > 0 ? Math.PI : 0;
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = p.color; ctx.lineWidth = 5 * (1 - k) + 1.5;
          ctx.beginPath(); ctx.arc(q.x, q.y, r, face - 0.95, face + 0.95); ctx.stroke();
          ctx.strokeStyle = '#eef3f8'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(q.x, q.y, r * 0.82, face - 0.6, face + 0.6); ctx.stroke();
        } else if (p.type === 'clash') {
          // crossed steel and a horizontal lens flare
          const q = this.pos(R, p), s = p.size * (0.7 + k * 0.5) * q.ds;
          ctx.save(); ctx.translate(q.x, q.y);
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = p.color;
          for (const a of [0.78, -0.78]) {
            ctx.save(); ctx.rotate(a);
            ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(0, -3.5); ctx.lineTo(s, 0); ctx.lineTo(0, 3.5); ctx.closePath(); ctx.fill();
            ctx.restore();
          }
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.moveTo(-s * 1.6, 0); ctx.lineTo(0, -2); ctx.lineTo(s * 1.6, 0); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.arc(0, 0, 6 * (1 - k) + 2, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (p.type === 'mote') {
          const q = this.pos(R, p);
          ctx.globalAlpha = (p.soft ? 0.7 : 1) * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8);
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(q.x, q.y, p.size * q.ds, 0, Math.PI * 2); ctx.fill();
        } else if (p.type === 'ward') {
          // hexagonal ward segment facing the blow
          const q = this.pos(R, p), s = p.size * (0.8 + k * 0.4) * q.ds;
          ctx.save(); ctx.translate(q.x, q.y);
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = '#ff2a44'; ctx.lineWidth = 3 * (1 - k) + 1;
          ctx.fillStyle = 'rgba(208,20,44,0.18)';
          ctx.beginPath();
          for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; ctx.lineTo(Math.cos(a) * s * 0.55, Math.sin(a) * s); }
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#ffd0d6'; ctx.lineWidth = 1;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; ctx.lineTo(Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.55); }
          ctx.closePath(); ctx.stroke();
          ctx.restore();
        } else if (p.type === 'ink') {
          // a brush blot that stretches along its motion and dries on the floor
          const q = this.pos(R, p);
          const v = Math.hypot(p.vx, p.vh), st = p.h <= 0 ? 0.35 : Math.min(2.2, 1 + v * 0.18);
          ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(p.h <= 0 ? 0 : Math.atan2(-p.vh, p.vx));
          ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1; ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.ellipse(0, 0, p.size * st * q.ds, p.size * (p.h <= 0 ? 0.45 : 0.75) * q.ds, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(-p.size * st * 1.4 * q.ds, 0, p.size * 0.35 * q.ds, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (p.type === 'lines') {
          // focus lines radiating from the impact (manga speed lines)
          const q = this.pos(R, p);
          ctx.save(); ctx.translate(q.x, q.y);
          ctx.globalAlpha = (1 - k) * 0.55; ctx.fillStyle = '#f2efe9';
          ctx.beginPath();
          for (let i = 0; i < 18; i++) {
            const a = p.rot + i * 0.349 + (i % 3) * 0.05;
            const r0 = p.size * (0.35 + k * 0.25), r1 = p.size * (0.75 + (i % 4) * 0.12);
            const c = Math.cos(a), sn = Math.sin(a), w = 0.018 * (i % 2 ? 1 : 1.8);
            ctx.moveTo(c * r0, sn * r0);
            ctx.lineTo(Math.cos(a + w) * r1, Math.sin(a + w) * r1);
            ctx.lineTo(Math.cos(a - w) * r1, Math.sin(a - w) * r1);
            ctx.closePath();
          }
          ctx.fill();
          ctx.restore();
        } else if (p.type === 'ring' && !p.flat) {
          const q = this.pos(R, p);
          ctx.strokeStyle = p.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 4 * (1 - k) + 1;
          ctx.beginPath(); ctx.arc(q.x, q.y, p.size * (0.3 + k) * q.ds, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // pop-up text
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const t of this.texts) {
        const q = this.pos(R, t);
        const k = t.age / t.max;
        const s = t.age < 6 ? 0.6 + t.age / 6 * 0.6 : 1.2 - Math.min(0.2, (t.age - 6) / 20);
        ctx.save();
        ctx.translate(q.x, q.y - t.age * 0.8);
        ctx.rotate(-0.08);
        ctx.scale(s, s);
        ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        ctx.font = `${t.big ? 30 : 22}px ${R.FONT}`;
        ctx.lineWidth = 5; ctx.strokeStyle = '#050505'; ctx.lineJoin = 'round';
        ctx.strokeText(t.str, 0, 0);
        ctx.fillStyle = t.color; ctx.fillText(t.str, 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    drawScreen(ctx, R) {
      if (this.screenFlash > 0) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = this.screenFlash * 0.07;
        ctx.fillStyle = this.screenFlashColor;
        ctx.fillRect(0, 0, R.canvas.width, R.canvas.height);
        ctx.restore();
      }
    }
  }

  REP.Effects = Effects;
})();
