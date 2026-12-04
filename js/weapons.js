/* REPERCUSSION — weapon definitions and weapon rendering. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  /* ---------------------------------------------------------------
   * Weapon drawing. Each painter receives the hand position, the
   * weapon direction (unit vector, already mirrored) and the scale,
   * and returns the tip position (used for weapon trails).
   * --------------------------------------------------------------- */
  const tipOut = { x: 0, y: 0 };

  function line(ctx, x1, y1, x2, y2, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  const Draw = {
    /** Thin straight blade with a cup guard (rapier, cane sword). */
    rapier(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, nx = -dy, ny = dx;
      line(ctx, x - dx * 7 * s, y - dy * 7 * s, x + dx * 3 * s, y + dy * 3 * s, 3.5 * s, c.handle);
      if (wp.crook) { // cane handle
        ctx.strokeStyle = c.handle; ctx.lineWidth = 3.5 * s;
        ctx.beginPath(); ctx.arc(x - dx * 7 * s + nx * 4 * s * c.facing, y - dy * 7 * s + ny * 4 * s * c.facing, 4 * s, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.strokeStyle = c.metal; ctx.lineWidth = 2 * s;
        ctx.beginPath(); ctx.arc(x + dx * 4 * s, y + dy * 4 * s, 5 * s, 0, Math.PI * 2); ctx.stroke();
        line(ctx, x + dx * 4 * s - nx * 7 * s, y + dy * 4 * s - ny * 7 * s, x + dx * 4 * s + nx * 7 * s, y + dy * 4 * s + ny * 7 * s, 2 * s, c.metalDark);
      }
      const tx = x + dx * L, ty = y + dy * L;
      line(ctx, x + dx * 5 * s, y + dy * 5 * s, tx, ty, 1.8 * s, c.metal);
      tipOut.x = tx; tipOut.y = ty; return tipOut;
    },

    /** Short blade (daggers). */
    dagger(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, nx = -dy, ny = dx;
      line(ctx, x - dx * 5 * s, y - dy * 5 * s, x + dx * 3 * s, y + dy * 3 * s, 3.5 * s, c.handle);
      line(ctx, x + dx * 3 * s - nx * 4 * s, y + dy * 3 * s - ny * 4 * s, x + dx * 3 * s + nx * 4 * s, y + dy * 3 * s + ny * 4 * s, 2.5 * s, c.metalDark);
      const tx = x + dx * L, ty = y + dy * L;
      ctx.fillStyle = c.metal;
      ctx.beginPath();
      ctx.moveTo(x + dx * 4 * s + nx * 2.2 * s, y + dy * 4 * s + ny * 2.2 * s);
      ctx.lineTo(tx, ty);
      ctx.lineTo(x + dx * 4 * s - nx * 2.2 * s, y + dy * 4 * s - ny * 2.2 * s);
      ctx.closePath(); ctx.fill();
      tipOut.x = tx; tipOut.y = ty; return tipOut;
    },

    /** Sickle / kama: short handle, hooked blade. */
    sickle(ctx, wp, x, y, dx, dy, s, c) {
      const H = (wp.handleLen || 16) * s, f = c.facing;
      const nx = -dy * f, ny = dx * f;
      const hx = x + dx * H, hy = y + dy * H;
      line(ctx, x - dx * 4 * s, y - dy * 4 * s, hx, hy, 3.5 * s, c.handle);
      const ex = hx + nx * 18 * s - dx * 4 * s, ey = hy + ny * 18 * s - dy * 4 * s;
      ctx.fillStyle = c.metal;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.quadraticCurveTo(hx + dx * 12 * s + nx * 6 * s, hy + dy * 12 * s + ny * 6 * s, ex, ey);
      ctx.quadraticCurveTo(hx + dx * 6 * s + nx * 6 * s, hy + dy * 6 * s + ny * 6 * s, hx + dx * 1 * s, hy + dy * 1 * s);
      ctx.closePath(); ctx.fill();
      tipOut.x = hx + dx * 10 * s + nx * 10 * s; tipOut.y = hy + dy * 10 * s + ny * 10 * s;
      if (wp.chainTo) { // kusarigama: weighted chain from the butt
        Draw._chain(ctx, x - dx * 4 * s, y - dy * 4 * s, -dx, -dy, (wp.chainLen || 60) * s, s, c, true);
      }
      return tipOut;
    },

    /** Iron war fan. */
    fan(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, a = Math.atan2(dy, dx);
      ctx.fillStyle = c.accent;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, L, a - 0.55, a + 0.55); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c.metalDark; ctx.lineWidth = 1.2 * s;
      for (let i = -2; i <= 2; i++) {
        const b = a + i * 0.26;
        line(ctx, x, y, x + Math.cos(b) * L, y + Math.sin(b) * L, 1.2 * s, c.metal);
      }
      ctx.strokeStyle = c.metal; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.arc(x, y, L, a - 0.55, a + 0.55); ctx.stroke();
      tipOut.x = x + dx * L; tipOut.y = y + dy * L; return tipOut;
    },

    /** Armored gauntlet. */
    fist(ctx, wp, x, y, dx, dy, s, c) {
      const r = 6.5 * s;
      const cx = x + dx * 2 * s, cy = y + dy * 2 * s;
      ctx.fillStyle = c.metal; ctx.strokeStyle = '#050505'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // knuckle spikes
      ctx.fillStyle = c.accent;
      for (let i = -1; i <= 1; i++) {
        const nx = -dy, ny = dx;
        const bx = cx + dx * r * 0.8 + nx * i * 3.5 * s, by = cy + dy * r * 0.8 + ny * i * 3.5 * s;
        ctx.beginPath(); ctx.moveTo(bx + nx * 1.6 * s, by + ny * 1.6 * s); ctx.lineTo(bx + dx * 5 * s, by + dy * 5 * s); ctx.lineTo(bx - nx * 1.6 * s, by - ny * 1.6 * s); ctx.fill();
      }
      tipOut.x = cx + dx * r; tipOut.y = cy + dy * r; return tipOut;
    },

    /** Wrapped bare knuckles (no weapon): a cloth-bound fist. */
    wraps(ctx, wp, x, y, dx, dy, s, c) {
      const r = 4.6 * s, cx = x + dx * 1.5 * s, cy = y + dy * 1.5 * s;
      ctx.fillStyle = c.handle; ctx.strokeStyle = '#050505'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = c.accent; ctx.lineWidth = 1.4 * s;
      const nx = -dy, ny = dx;
      ctx.beginPath(); ctx.moveTo(cx - dx * r * 0.2 - nx * r, cy - dy * r * 0.2 - ny * r); ctx.lineTo(cx - dx * r * 0.2 + nx * r, cy - dy * r * 0.2 + ny * r); ctx.stroke();
      tipOut.x = cx + dx * r; tipOut.y = cy + dy * r; return tipOut;
    },

    /** Sai: a blunt steel prong with two curled side tines. */
    sai(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, nx = -dy, ny = dx;
      line(ctx, x - dx * 5 * s, y - dy * 5 * s, x + dx * 2 * s, y + dy * 2 * s, 3.5 * s, c.handle);
      const gx = x + dx * 3 * s, gy = y + dy * 3 * s;
      ctx.strokeStyle = c.metalDark; ctx.lineWidth = 2 * s; ctx.beginPath();
      ctx.moveTo(gx + dx * 7 * s + nx * 6 * s, gy + dy * 7 * s + ny * 6 * s); ctx.lineTo(gx + nx * 4 * s, gy + ny * 4 * s);
      ctx.lineTo(gx - nx * 4 * s, gy - ny * 4 * s); ctx.lineTo(gx + dx * 7 * s - nx * 6 * s, gy + dy * 7 * s - ny * 6 * s); ctx.stroke();
      const tx = gx + dx * L, ty = gy + dy * L;
      line(ctx, gx, gy, tx, ty, 2.2 * s, c.metal);
      tipOut.x = tx; tipOut.y = ty; return tipOut;
    },

    /** Trident: a long haft and three barbed prongs. */
    trident(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, nx = -dy, ny = dx;
      Draw._haft(ctx, x, y, dx, dy, 24 * s, L, s, c, 3.6);
      const bx = x + dx * L, by = y + dy * L;
      ctx.strokeStyle = c.metal; ctx.lineWidth = 2.4 * s; ctx.beginPath();
      ctx.moveTo(bx - nx * 6 * s, by - ny * 6 * s); ctx.lineTo(bx + nx * 6 * s, by + ny * 6 * s);
      for (const k of [-6, 0, 6]) { ctx.moveTo(bx + nx * k * s, by + ny * k * s); ctx.lineTo(bx + dx * (k ? 12 : 17) * s + nx * k * s, by + dy * (k ? 12 : 17) * s + ny * k * s); }
      ctx.stroke();
      tipOut.x = bx + dx * 17 * s; tipOut.y = by + dy * 17 * s; return tipOut;
    },

    /** Tonfa: a side-handled baton along the forearm. */
    tonfa(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s;
      line(ctx, x - dx * L * 0.35, y - dy * L * 0.35, x + dx * L, y + dy * L, 4.5 * s, c.handle);
      ctx.fillStyle = c.accent;
      ctx.fillRect(x + dx * L * 0.7 - 2 * s, y + dy * L * 0.7 - 2 * s, 4 * s, 4 * s);
      tipOut.x = x + dx * L; tipOut.y = y + dy * L; return tipOut;
    },

    /** Long haft helper. */
    _haft(ctx, x, y, dx, dy, back, fwd, s, c, w) {
      line(ctx, x - dx * back, y - dy * back, x + dx * fwd, y + dy * fwd, (w || 4) * s, c.handle);
    },

    spear(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, nx = -dy, ny = dx;
      Draw._haft(ctx, x, y, dx, dy, 26 * s, L, s, c, 3.6);
      const tx = x + dx * (L + 16 * s), ty = y + dy * (L + 16 * s);
      const bx = x + dx * L, by = y + dy * L;
      ctx.fillStyle = c.metal;
      ctx.beginPath();
      ctx.moveTo(bx + nx * 4.5 * s, by + ny * 4.5 * s); ctx.lineTo(tx, ty); ctx.lineTo(bx - nx * 4.5 * s, by - ny * 4.5 * s);
      ctx.lineTo(bx - dx * 3 * s, by - dy * 3 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.accent; ctx.fillRect(bx - dx * 6 * s - 2 * s, by - dy * 6 * s - 2 * s, 4 * s, 4 * s);
      tipOut.x = tx; tipOut.y = ty; return tipOut;
    },

    staff(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s;
      Draw._haft(ctx, x, y, dx, dy, L * 0.55, L, s, c, 4.4);
      ctx.strokeStyle = c.accent; ctx.lineWidth = 5.5 * s;
      for (const k of [0.82, 0.92, -0.38, -0.48]) {
        ctx.beginPath(); ctx.moveTo(x + dx * L * k, y + dy * L * k); ctx.lineTo(x + dx * (L * k + 3 * s), y + dy * (L * k + 3 * s)); ctx.stroke();
      }
      tipOut.x = x + dx * L; tipOut.y = y + dy * L; return tipOut;
    },

    glaive(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, f = c.facing, nx = -dy * f, ny = dx * f;
      Draw._haft(ctx, x, y, dx, dy, 24 * s, L, s, c, 3.8);
      const bx = x + dx * L, by = y + dy * L;
      const tx = bx + dx * 30 * s + nx * 6 * s, ty = by + dy * 30 * s + ny * 6 * s;
      ctx.fillStyle = c.metal;
      ctx.beginPath();
      ctx.moveTo(bx - nx * 3 * s, by - ny * 3 * s);
      ctx.quadraticCurveTo(bx + dx * 16 * s - nx * 4 * s, by + dy * 16 * s - ny * 4 * s, tx, ty);
      ctx.quadraticCurveTo(bx + dx * 14 * s + nx * 9 * s, by + dy * 14 * s + ny * 9 * s, bx + nx * 4 * s, by + ny * 4 * s);
      ctx.closePath(); ctx.fill();
      line(ctx, bx - nx * 5 * s, by - ny * 5 * s, bx + nx * 5 * s, by + ny * 5 * s, 2.5 * s, c.metalDark);
      tipOut.x = tx; tipOut.y = ty; return tipOut;
    },

    halberd(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, f = c.facing, nx = -dy * f, ny = dx * f;
      Draw._haft(ctx, x, y, dx, dy, 26 * s, L + 14 * s, s, c, 4);
      const hx = x + dx * L, hy = y + dy * L;
      // axe blade on the front side
      ctx.fillStyle = c.metal;
      ctx.beginPath();
      ctx.moveTo(hx - dx * 6 * s, hy - dy * 6 * s);
      ctx.lineTo(hx - dx * 10 * s + nx * 14 * s, hy - dy * 10 * s + ny * 14 * s);
      ctx.quadraticCurveTo(hx + nx * 18 * s, hy + ny * 18 * s, hx + dx * 10 * s + nx * 14 * s, hy + dy * 10 * s + ny * 14 * s);
      ctx.lineTo(hx + dx * 6 * s, hy + dy * 6 * s);
      ctx.closePath(); ctx.fill();
      // back hook
      line(ctx, hx, hy, hx - nx * 10 * s + dx * 4 * s, hy - ny * 10 * s + dy * 4 * s, 2.5 * s, c.metalDark);
      // spike
      const tx = x + dx * (L + 26 * s), ty = y + dy * (L + 26 * s);
      line(ctx, hx + dx * 12 * s, hy + dy * 12 * s, tx, ty, 2.5 * s, c.metal);
      tipOut.x = tx; tipOut.y = ty; return tipOut;
    },

    /** Bare hands (claws and fists are drawn with the arm). */
    none(ctx, wp, x, y) { tipOut.x = x; tipOut.y = y; return tipOut; },

    scythe(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, f = c.facing, nx = -dy * f, ny = dx * f;
      Draw._haft(ctx, x, y, dx, dy, 22 * s, L, s, c, 3.8);
      const bx = x + dx * L, by = y + dy * L;
      const BL = (wp.bladeLen || 44) * s;
      const tx = bx + nx * BL - dx * BL * 0.35, ty = by + ny * BL - dy * BL * 0.35;
      ctx.fillStyle = c.metal;
      ctx.beginPath();
      ctx.moveTo(bx + dx * 3 * s, by + dy * 3 * s);
      ctx.quadraticCurveTo(bx + nx * BL * 0.6 + dx * BL * 0.35, by + ny * BL * 0.6 + dy * BL * 0.35, tx, ty);
      ctx.quadraticCurveTo(bx + nx * BL * 0.5 + dx * BL * 0.05, by + ny * BL * 0.5 + dy * BL * 0.05, bx - dx * 4 * s, by - dy * 4 * s);
      ctx.closePath(); ctx.fill();
      if (wp.glow) {
        ctx.strokeStyle = c.accent; ctx.lineWidth = 2 * s;
        ctx.beginPath(); ctx.moveTo(bx + dx * 3 * s, by + dy * 3 * s);
        ctx.quadraticCurveTo(bx + nx * BL * 0.6 + dx * BL * 0.35, by + ny * BL * 0.6 + dy * BL * 0.35, tx, ty); ctx.stroke();
        // reliquary cage at the head
        ctx.fillStyle = c.accent;
        ctx.beginPath(); ctx.arc(bx, by, 4.5 * s, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = c.metalDark; ctx.lineWidth = 1.5 * s; ctx.stroke();
      }
      tipOut.x = tx; tipOut.y = ty; return tipOut;
    },

    /** Chain helper: from (x,y) along (dx,dy) with sag when not extended. */
    _chain(ctx, x, y, dx, dy, len, s, c, weight) {
      const ext = c.ext || 0;
      const L = len * (0.45 + 0.55 * ext);
      const sag = (1 - ext) * L * 0.7;
      const ex = x + dx * L * (0.5 + 0.5 * ext), ey = y + dy * L * (0.5 + 0.5 * ext) + sag;
      const mx = (x + ex) / 2, my = (y + ey) / 2 + sag * 0.5;
      ctx.strokeStyle = c.metalDark; ctx.lineWidth = 2.4 * s;
      ctx.setLineDash([3 * s, 2 * s]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ctx.setLineDash([]);
      if (weight) {
        ctx.fillStyle = c.metal;
        ctx.beginPath(); ctx.arc(ex, ey, 3.5 * s, 0, Math.PI * 2); ctx.fill();
      }
      tipOut.x = ex; tipOut.y = ey;
      return tipOut;
    },

    flail(ctx, wp, x, y, dx, dy, s, c) {
      const hx = x + dx * 14 * s, hy = y + dy * 14 * s;
      line(ctx, x - dx * 6 * s, y - dy * 6 * s, hx, hy, 4 * s, c.handle);
      const t = Draw._chain(ctx, hx, hy, dx, dy, wp.length * s, s, c, false);
      const bx = t.x, by = t.y, r = 7 * s;
      ctx.fillStyle = c.metal; ctx.strokeStyle = '#050505'; ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        line(ctx, bx, by, bx + Math.cos(a) * r * 1.5, by + Math.sin(a) * r * 1.5, 2.2 * s, c.metalDark);
      }
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.accent; ctx.beginPath(); ctx.arc(bx, by, r * 0.35, 0, Math.PI * 2); ctx.fill();
      tipOut.x = bx; tipOut.y = by; return tipOut;
    },

    whip(ctx, wp, x, y, dx, dy, s, c) {
      const hx = x + dx * 10 * s, hy = y + dy * 10 * s;
      line(ctx, x - dx * 4 * s, y - dy * 4 * s, hx, hy, 4 * s, c.handle);
      const ext = c.ext || 0;
      const L = wp.length * s * (0.4 + 0.6 * ext);
      const sag = (1 - ext) * L * 0.8;
      const ex = hx + dx * L, ey = hy + dy * L + sag;
      const wave = Math.sin((c.time || 0) * 9) * (1 - ext) * 6 * s;
      const mx = hx + dx * L * 0.5 + wave, my = hy + dy * L * 0.5 + sag * 0.2;
      // tapered lash
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i === 2 ? c.accent : c.handle;
        ctx.lineWidth = (3.2 - i * 1.1) * s;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      }
      tipOut.x = ex; tipOut.y = ey; return tipOut;
    },

    axe(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, f = c.facing, nx = -dy * f, ny = dx * f;
      Draw._haft(ctx, x, y, dx, dy, 12 * s, L + 4 * s, s, c, 4.2);
      const hx = x + dx * L, hy = y + dy * L;
      const bw = (wp.bladeW || 14) * s;
      ctx.fillStyle = c.metal; ctx.strokeStyle = '#050505'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx - dx * 5 * s + nx * 2 * s, hy - dy * 5 * s + ny * 2 * s);
      ctx.lineTo(hx - dx * 11 * s + nx * bw, hy - dy * 11 * s + ny * bw);
      ctx.quadraticCurveTo(hx + nx * bw * 1.35, hy + ny * bw * 1.35, hx + dx * 11 * s + nx * bw, hy + dy * 11 * s + ny * bw);
      ctx.lineTo(hx + dx * 5 * s + nx * 2 * s, hy + dy * 5 * s + ny * 2 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if (wp.doubleBit) {
        ctx.beginPath();
        ctx.moveTo(hx - dx * 5 * s - nx * 2 * s, hy - dy * 5 * s - ny * 2 * s);
        ctx.lineTo(hx - dx * 9 * s - nx * bw * 0.8, hy - dy * 9 * s - ny * bw * 0.8);
        ctx.quadraticCurveTo(hx - nx * bw * 1.1, hy - ny * bw * 1.1, hx + dx * 9 * s - nx * bw * 0.8, hy + dy * 9 * s - ny * bw * 0.8);
        ctx.lineTo(hx + dx * 5 * s - nx * 2 * s, hy + dy * 5 * s - ny * 2 * s);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      tipOut.x = hx + nx * bw * 1.2; tipOut.y = hy + ny * bw * 1.2; return tipOut;
    },

    mace(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s;
      Draw._haft(ctx, x, y, dx, dy, 10 * s, L, s, c, 4.5);
      const hx = x + dx * L, hy = y + dy * L, r = (wp.headR || 9) * s;
      ctx.fillStyle = c.metalDark;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + Math.atan2(dy, dx);
        ctx.beginPath();
        ctx.moveTo(hx + Math.cos(a - 0.3) * r, hy + Math.sin(a - 0.3) * r);
        ctx.lineTo(hx + Math.cos(a) * r * 1.6, hy + Math.sin(a) * r * 1.6);
        ctx.lineTo(hx + Math.cos(a + 0.3) * r, hy + Math.sin(a + 0.3) * r);
        ctx.fill();
      }
      ctx.fillStyle = c.metal; ctx.strokeStyle = '#050505'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      tipOut.x = hx + dx * r; tipOut.y = hy + dy * r; return tipOut;
    },

    cleaver(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, f = c.facing, nx = -dy * f, ny = dx * f;
      line(ctx, x - dx * 6 * s, y - dy * 6 * s, x + dx * 6 * s, y + dy * 6 * s, 4.5 * s, c.handle);
      const bw = 13 * s;
      ctx.fillStyle = c.metal; ctx.strokeStyle = '#050505'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + dx * 6 * s - nx * 2 * s, y + dy * 6 * s - ny * 2 * s);
      ctx.lineTo(x + dx * L - nx * 2 * s, y + dy * L - ny * 2 * s);
      ctx.lineTo(x + dx * L + nx * bw, y + dy * L + ny * bw);
      ctx.lineTo(x + dx * 8 * s + nx * bw, y + dy * 8 * s + ny * bw);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#050505';
      ctx.beginPath(); ctx.arc(x + dx * (L - 6 * s) + nx * 3 * s, y + dy * (L - 6 * s) + ny * 3 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
      tipOut.x = x + dx * L + nx * bw * 0.6; tipOut.y = y + dy * L + ny * bw * 0.6; return tipOut;
    },
    /** Straight or slightly curved blade with a guard (katana, sword). */
    blade(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s, H = (wp.handle || 12) * s;
      const nx = -dy, ny = dx; // normal
      const curve = (wp.curve || 0) * s;
      // handle
      line(ctx, x - dx * H * 0.6, y - dy * H * 0.6, x + dx * H * 0.4, y + dy * H * 0.4, 4 * s, c.handle);
      // guard
      const gx = x + dx * H * 0.45, gy = y + dy * H * 0.45, gw = (wp.guard || 5) * s;
      line(ctx, gx - nx * gw, gy - ny * gw, gx + nx * gw, gy + ny * gw, 3.5 * s, c.metalDark);
      // blade
      const bx = gx + dx * 2 * s, by = gy + dy * 2 * s;
      const tx = gx + dx * L, ty = gy + dy * L;
      const mx = (bx + tx) / 2 - nx * curve, my = (by + ty) / 2 - ny * curve;
      ctx.strokeStyle = c.metal; ctx.lineWidth = (wp.width || 3) * s;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
      // edge glint
      ctx.strokeStyle = c.glint; ctx.lineWidth = 1 * s;
      ctx.beginPath(); ctx.moveTo(bx + nx * s, by + ny * s); ctx.quadraticCurveTo(mx + nx * s, my + ny * s, tx, ty); ctx.stroke();
      tipOut.x = tx; tipOut.y = ty;
      return tipOut;
    },

    /** Long haft with a heavy head (war hammer, maul). */
    hammer(ctx, wp, x, y, dx, dy, s, c) {
      const L = wp.length * s;
      const nx = -dy, ny = dx;
      const bx = x - dx * 16 * s, by = y - dy * 16 * s;
      const tx = x + dx * L, ty = y + dy * L;
      line(ctx, bx, by, tx, ty, 4.5 * s, c.handle);
      // pommel
      ctx.fillStyle = c.metalDark;
      ctx.beginPath(); ctx.arc(bx, by, 3.2 * s, 0, Math.PI * 2); ctx.fill();
      // head: a block perpendicular to the haft
      const hw = (wp.headW || 14) * s, hh = (wp.headH || 10) * s;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = c.metal;
      ctx.strokeStyle = c.metalDark; ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.rect(-hh / 2, -hw, hh, hw * 2);
      ctx.fill(); ctx.stroke();
      // spike on the back
      ctx.beginPath(); ctx.moveTo(-hh / 2 + 1, hw * 0.25); ctx.lineTo(-hh / 2 + 1, -hw * 0.25); ctx.lineTo(hh * 0.5 + 2, -hw * 1.35); ctx.closePath();
      ctx.fillStyle = c.metalDark; ctx.fill();
      // crimson band
      ctx.fillStyle = c.accent;
      ctx.fillRect(-hh / 2, -hw * 0.18, hh, hw * 0.36);
      ctx.restore();
      // tip used for trails = the striking face
      tipOut.x = tx - nx * hw * 0.9; tipOut.y = ty - ny * hw * 0.9;
      return tipOut;
    }
  };

  /* ---------------------------------------------------------------
   * Moves
   * A move is authored with three key poses (partial overrides of the
   * weapon's guard pose): `wind` at the end of startup, `strike` at the
   * end of the active window and `follow` partway through recovery.
   * Hitboxes are in body units relative to the fighter's feet:
   *   x0..x1 forward reach, y0..y1 height above ground, depth = z tolerance.
   * --------------------------------------------------------------- */
  const { easeInOutSine, easeOutCubic, easeInCubic } = REP.U;

  const EASES = { in: easeInCubic, out: easeOutCubic, inout: easeInOutSine };

  /** Shift a partial pose a little further along the motion from `from`
   *  to `to`, so the weapon keeps travelling through the hit instead of
   *  freezing in mid-air while the hitbox is active. */
  function carry(from, to, amt) {
    const o = Object.assign({}, to);
    for (const k of ['w', 'wB', 'hFx', 'hFy', 'hBx', 'hBy', 'lean']) {
      if (to[k] === undefined) continue;
      const a = from[k] === undefined ? to[k] : from[k];
      o[k] = to[k] + (to[k] - a) * amt;
    }
    return o;
  }

  function compileMove(raw, wp, kind) {
    const S0 = raw.unarmed ? { speed: 1, damage: 1, range: 1, knockback: 1 } : wp.stats;
    const spd = S0.speed;
    const m = Object.assign({
      kind, startup: 6, active: 3, recovery: 10, damage: 50, knockback: 3, lift: 0,
      stun: 16, blockstun: 10, guardDamage: 10, hitstop: kind === 'heavy' ? 9 : 4,
      shake: kind === 'heavy' ? 7 : 2, staminaCost: kind === 'heavy' ? 10 : 3,
      hitbox: { x0: 8, x1: 60, y0: 20, y1: 110, depth: 20 }, trail: true
    }, raw);
    m.startup = Math.max(2, Math.round(m.startup / spd));
    m.active = Math.max(2, Math.round(m.active));
    m.recovery = Math.max(3, Math.round(m.recovery / spd));
    m.damage = Math.round(m.damage * S0.damage);
    m.knockback = m.knockback * S0.knockback;
    const reach = S0.range;
    m.hitbox = Object.assign({}, m.hitbox, { x1: m.hitbox.x1 * reach });
    const total = m.startup + m.active + m.recovery;
    // The weapon travels during the last part of startup so the strike pose
    // is reached exactly when the hitbox becomes active, then carries on.
    const swing = Math.max(2, Math.round(m.startup * (m.swingShare || 0.4)));
    m.swingStart = m.startup - swing;
    const W = m.swingStart / total;
    const S = (m.startup + 1) / total, A = (m.startup + m.active) / total;
    const F = Math.min(0.97, A + (m.recovery * 0.45) / total);
    if (m.keys) {
      // Authored choreography: keys placed by phase, sampled with a spline.
      const phase = { startup: [0, m.startup + 1], active: [m.startup + 1, m.startup + m.active], recovery: [m.startup + m.active, total] };
      m.track = [{ t: 0, p: m.ready || {} }];
      for (const key of m.keys) {
        const [a, b] = phase[key.ph];
        const t = Math.min(0.995, (a + (b - a) * key.u) / total);
        m.track.push({ t, p: key.p, ease: key.ease ? EASES[key.ease] : undefined });
      }
      m.track.push({ t: 1, p: m.endPose || {} });
      m.track.sort((x, y) => x.t - y.t);
      m.track.smooth = true;
      m.track.polarFeet = !!m.polarFeet;
    } else {
      const strike = m.strike || {};
      m.track = [
        { t: 0, p: m.ready || {} },
        { t: W, p: m.wind || {}, ease: easeInOutSine },
        { t: S, p: strike, ease: easeOutCubic },
        { t: A, p: carry(m.wind || {}, strike, 0.12) },
        { t: F, p: m.follow || carry(m.wind || {}, strike, 0.2), ease: easeInOutSine },
        { t: 1, p: {}, ease: easeInOutSine }
      ];
    }
    m.total = total;
    return m;
  }

  function compileWeapon(wp) {
    if (wp.moves && wp.moves._compiled) return wp;
    const set = REP.MOVESETS[wp.moveset];
    if (!set) throw new Error('Unknown moveset ' + wp.moveset);
    wp.stats = Object.assign({ range: 1, speed: 1, damage: 1, knockback: 1 }, wp.stats);
    wp.trail = Object.assign({ style: 'arc', width: 1 }, set.trail, wp.trail);
    wp.specials = (wp.specials || []).slice();
    wp.guard_pose = Object.assign({}, set.guard_pose, wp.guard_pose);
    wp.victory = wp.victory || set.victory;
    const raw = {
      light: set.light,
      heavy: Object.assign({}, set.heavy, wp.heavy),
      air: set.air
    };
    // specials can modify moves
    if (wp.specials.includes('guardbreak')) raw.heavy.guardBreak = true;
    if (wp.specials.includes('armor')) raw.heavy.armor = raw.heavy.armor || 20;
    if (wp.specials.includes('shockwave')) raw.heavy.shockwave = true;
    if (wp.specials.includes('launcher')) raw.heavy.lift = (raw.heavy.lift || 4) * 1.7;
    wp.moves = {
      _compiled: true,
      light: raw.light.map((mv, i) => Object.assign(compileMove(mv, wp, 'light'), { comboIndex: i })),
      heavy: compileMove(raw.heavy, wp, 'heavy'),
      air: compileMove(Object.assign({ air: true }, raw.air || raw.light[0]), wp, 'light')
    };
    if (wp.specials.includes('crusher')) {
      [...wp.moves.light, wp.moves.heavy, wp.moves.air].forEach((m) => { m.guardDamage = Math.round(m.guardDamage * 1.6); });
    }
    return wp;
  }

  /* ---------------------------------------------------------------
   * Special properties. `desc` is shown in the collection; the combat
   * hooks are implemented in combat.js.
   * --------------------------------------------------------------- */
  const SPECIALS = {
    precision: { name: 'Precision', desc: 'Counter hits deal 60% more damage instead of 25%. Tip-of-the-blade hits deal a clean bonus.' },
    quickdraw: { name: 'Quickdraw', desc: 'The heavy attack lunges forward, closing distance in a blink.' },
    armor: { name: 'Super Armor', desc: 'The heavy attack cannot be interrupted during its wind-up.' },
    guardbreak: { name: 'Guard Breaker', desc: 'The heavy attack shatters any guard on contact.' },
    shockwave: { name: 'Shockwave', desc: 'The heavy attack sends a shockwave through the floor, hitting wide in depth.' },
    heavyweight: { name: 'Heavyweight', desc: 'Takes less knockback and recovers faster from light hits.' },
    reach: { name: 'Long Reach', desc: 'Strikes from outside most weapons\' range, but struggles up close.' },
    flurry: { name: 'Flurry', desc: 'Light attacks chain into a four-hit flurry.' },
    crusher: { name: 'Crusher', desc: 'Every blow drains 60% more stamina from a blocking opponent.' },
    launcher: { name: 'Launcher', desc: 'The heavy attack launches opponents high into the air.' },
    lifesteal: { name: 'Lifesteal', desc: 'Recovers health equal to a fifth of the damage dealt.' },
    bleed: { name: 'Bleed', desc: 'Clean hits open wounds that drain a little extra health.' },
    swift: { name: 'Swift', desc: 'Dashes cost less stamina and stamina recovers faster.' },
    collector: { name: 'The Collection', desc: 'Vharzun draws power from the champions he has taken. Lifesteal, armor and a relentless guard.' }
  };

  /* ---------------------------------------------------------------
   * Weapon catalogue.
   *   stats.range      reach multiplier for hitboxes
   *   stats.speed      attack speed (divides startup and recovery)
   *   stats.damage     damage modifier
   *   stats.knockback  knockback modifier
   *   trail            weapon trail effect
   *   specials         special properties (see SPECIALS)
   * --------------------------------------------------------------- */
  const Weapons = {
    katana: {
      id: 'katana', name: 'Katana', moveset: 'katana', draw: 'blade', grip: 'two', gripSep: 9,
      length: 58, handle: 14, curve: 3, width: 3, guard: 4,
      stats: { range: 1, speed: 1.1, damage: 1, knockback: 0.9 },
      trail: { style: 'arc', color: '#ff2a44', width: 0.8 },
      specials: ['precision', 'quickdraw'],
      desc: 'A curved single-edged blade. Rewards precise spacing and fast punishes.'
    },
    warhammer: {
      id: 'warhammer', name: 'War Hammer', moveset: 'hammer', draw: 'hammer', grip: 'two', gripSep: 15,
      length: 60, headW: 12, headH: 13,
      stats: { range: 1.05, speed: 0.92, damage: 1.12, knockback: 1.3 },
      trail: { style: 'smear', color: '#cfd6dd', width: 1.8, embers: true },
      specials: ['armor', 'guardbreak', 'shockwave'],
      desc: 'An iron maul on an oak haft. Every swing is a commitment; every hit is a verdict.'
    },
    twin_daggers: {
      id: 'twin_daggers', name: 'Twin Daggers', moveset: 'dual', draw: 'dagger', grip: 'dual', length: 22,
      stats: { range: 1, speed: 1.15, damage: 0.95, knockback: 0.9 },
      trail: { color: '#ff2a44' }, specials: ['flurry', 'bleed'],
      desc: 'A matched pair of stilettos. Death by a dozen quiet cuts.'
    },
    scythe: {
      id: 'scythe', name: 'Grave Scythe', moveset: 'scythe', draw: 'scythe', grip: 'two', gripSep: 22, length: 70, bladeLen: 44,
      stats: { range: 1.05, speed: 0.95, damage: 1.05, knockback: 1 },
      trail: { color: '#bfc6cf' }, specials: ['reach', 'lifesteal'],
      desc: 'A farmer\'s tool turned to a darker harvest.'
    },
    greatsword: {
      id: 'greatsword', name: 'Greatsword', moveset: 'greatsword', draw: 'blade', grip: 'two', gripSep: 10,
      length: 74, handle: 18, curve: 0, width: 6, guard: 9,
      stats: { range: 1, speed: 0.95, damage: 1.08, knockback: 1.15 },
      trail: { color: '#dfe4ea' }, specials: ['armor', 'crusher'],
      desc: 'Six feet of tempered steel. Swung by the strong, survived by the lucky.'
    },
    bo_staff: {
      id: 'bo_staff', name: 'Bo Staff', moveset: 'spear', draw: 'staff', grip: 'two', gripSep: 18, length: 62,
      stats: { range: 0.92, speed: 1.2, damage: 0.82, knockback: 1.1 },
      trail: { color: '#e8c26a' }, specials: ['swift', 'launcher'],
      desc: 'Hardened ash wood. Every end is the striking end.'
    },
    spear: {
      id: 'spear', name: 'War Spear', moveset: 'spear', draw: 'spear', grip: 'two', gripSep: 20, length: 72,
      stats: { range: 1.05, speed: 1, damage: 1, knockback: 1 },
      trail: { color: '#ff2a44' }, specials: ['reach'],
      desc: 'The oldest argument in war: keep them at the point.'
    },
    rapier: {
      id: 'rapier', name: 'Rapier', moveset: 'rapier', draw: 'rapier', grip: 'one', length: 64,
      stats: { range: 1, speed: 1.15, damage: 0.95, knockback: 0.9 },
      trail: { color: '#f2efe9' }, specials: ['precision', 'bleed'],
      desc: 'A gentleman\'s needle, sharpened for ungentlemanly work.'
    },
    flail: {
      id: 'flail', name: 'Morning Flail', moveset: 'chain', draw: 'flail', grip: 'one', length: 54,
      stats: { range: 1, speed: 0.95, damage: 1.1, knockback: 1.15 },
      trail: { color: '#cfd6dd', style: 'smear' }, specials: ['reach', 'crusher'],
      desc: 'A spiked ball on a chain. It goes around shields — and heads.'
    },
    gauntlets: {
      id: 'gauntlets', name: 'Iron Gauntlets', moveset: 'fist', draw: 'fist', grip: 'dual', length: 10,
      stats: { range: 1, speed: 1.05, damage: 1.05, knockback: 1.1 },
      trail: { color: '#ff2a44', style: 'smear' }, specials: ['launcher', 'crusher'],
      desc: 'Riveted plate over scarred knuckles. Grabs hit harder with these on.'
    },
    sickles: {
      id: 'sickles', name: 'Twin Sickles', moveset: 'dual', draw: 'sickle', grip: 'dual', length: 26, handleLen: 14,
      stats: { range: 1.05, speed: 1.08, damage: 1, knockback: 1 },
      trail: { color: '#bfc6cf' }, specials: ['flurry', 'bleed'],
      desc: 'Hooked blades that catch, pull and open.'
    },
    axe: {
      id: 'axe', name: 'Bearded Axe', moveset: 'axe', draw: 'axe', grip: 'two', gripSep: 12, length: 50, bladeW: 14,
      stats: { range: 1, speed: 1, damage: 1.08, knockback: 1.05 },
      trail: { color: '#ff7a2a' }, specials: ['armor'],
      desc: 'Simple, honest and terribly effective.'
    },
    glaive: {
      id: 'glaive', name: 'Moon Glaive', moveset: 'spear', draw: 'glaive', grip: 'two', gripSep: 20, length: 66,
      stats: { range: 1.08, speed: 1.05, damage: 0.95, knockback: 1 },
      trail: { color: '#e8c26a' }, specials: ['reach', 'swift'],
      desc: 'A curved blade on a long pole, made to dance.'
    },
    mace: {
      id: 'mace', name: 'Flanged Mace', moveset: 'hammer', draw: 'mace', grip: 'two', gripSep: 12, length: 50, headR: 10,
      stats: { range: 0.95, speed: 0.95, damage: 1.15, knockback: 1.25 },
      trail: { color: '#cfd6dd', style: 'smear', embers: true }, specials: ['armor', 'guardbreak', 'heavyweight'],
      desc: 'An iron club for a man built like a quarry.'
    },
    whip: {
      id: 'whip', name: 'Bullwhip', moveset: 'chain', draw: 'whip', grip: 'one', length: 78,
      stats: { range: 1.12, speed: 1.1, damage: 0.85, knockback: 0.9 },
      trail: { color: '#ff2a44' }, specials: ['reach', 'swift'],
      desc: 'Braided leather with a crimson cracker. Faster than the eye.'
    },
    tonfa: {
      id: 'tonfa', name: 'Temple Tonfa', moveset: 'fist', draw: 'tonfa', grip: 'dual', length: 22,
      stats: { range: 1.15, speed: 1.1, damage: 0.95, knockback: 1 },
      trail: { color: '#e8c26a', style: 'smear' }, specials: ['swift', 'launcher'],
      desc: 'Side-handled batons that guard as well as they strike.'
    },
    cane_sword: {
      id: 'cane_sword', name: 'Cane Sword', moveset: 'rapier', draw: 'rapier', grip: 'one', length: 58, crook: true,
      stats: { range: 0.95, speed: 1.12, damage: 1, knockback: 0.95 },
      trail: { color: '#e8c26a' }, specials: ['precision'],
      desc: 'A walking stick with an opinion.'
    },
    halberd: {
      id: 'halberd', name: 'Halberd', moveset: 'spear', draw: 'halberd', grip: 'two', gripSep: 20, length: 64,
      stats: { range: 1.1, speed: 0.88, damage: 1.15, knockback: 1.2 },
      trail: { color: '#cfd6dd', style: 'smear' }, specials: ['reach', 'guardbreak'],
      desc: 'Axe, hook and spike on one pole — a whole armoury in two hands.'
    },
    war_fans: {
      id: 'war_fans', name: 'War Fans', moveset: 'dual', draw: 'fan', grip: 'dual', length: 20,
      stats: { range: 1.05, speed: 1.12, damage: 0.9, knockback: 1.1 },
      trail: { color: '#ff2a44' }, specials: ['flurry', 'swift'],
      desc: 'Iron ribs, silk leaves, sharpened edges.'
    },
    cleaver: {
      id: 'cleaver', name: 'Butcher\'s Cleaver', moveset: 'axe', draw: 'cleaver', grip: 'one', length: 34,
      stats: { range: 0.9, speed: 1.08, damage: 1.12, knockback: 1 },
      trail: { color: '#ff2a44' }, specials: ['bleed', 'crusher'],
      desc: 'It has never been used on meat.'
    },
    longsword: {
      id: 'longsword', name: 'Ashen Longsword', moveset: 'greatsword', draw: 'blade', grip: 'two', gripSep: 9,
      length: 62, handle: 15, curve: 0, width: 4, guard: 8,
      stats: { range: 0.95, speed: 1.1, damage: 0.98, knockback: 1 },
      trail: { color: '#dfe4ea' }, specials: ['armor'],
      desc: 'A knight\'s sword, scorched black by the fire that took his order.'
    },
    kusarigama: {
      id: 'kusarigama', name: 'Kusarigama', moveset: 'chain', draw: 'sickle', grip: 'one', length: 70, handleLen: 16,
      chainTo: true, chainLen: 70,
      stats: { range: 1.05, speed: 1.05, damage: 0.95, knockback: 1 },
      trail: { color: '#bfc6cf' }, specials: ['reach', 'bleed'],
      desc: 'A sickle on a weighted chain: one end to catch, one end to cut.'
    },
    /* Forged at the Blacksmith (Story mode) for custom fighters. */
    bare_hands: {
      id: 'bare_hands', name: 'Wrapped Fists', moveset: 'fist', draw: 'wraps', grip: 'dual', length: 8,
      stats: { range: 0.92, speed: 1.12, damage: 0.85, knockback: 0.95 },
      trail: { color: '#f2efe9', style: 'smear' }, specials: ['swift'],
      desc: 'Cloth, tape and grit. Everyone starts here.'
    },
    nodachi: {
      id: 'nodachi', name: 'Nodachi', moveset: 'katana', draw: 'blade', grip: 'two', gripSep: 12,
      length: 78, handle: 20, curve: 4, width: 3.4, guard: 4,
      stats: { range: 1.06, speed: 0.98, damage: 1.06, knockback: 1 },
      trail: { style: 'arc', color: '#ff2a44', width: 0.9 }, specials: ['precision', 'reach'],
      desc: 'A field sword taller than its owner, drawn from over the shoulder.'
    },
    jian: {
      id: 'jian', name: 'Jian', moveset: 'rapier', draw: 'blade', grip: 'one', length: 56, handle: 11, curve: 0, width: 2.4, guard: 5,
      stats: { range: 1, speed: 1.14, damage: 0.96, knockback: 0.9 },
      trail: { color: '#e8c26a' }, specials: ['swift', 'precision'],
      desc: 'The gentleman of weapons: a straight, double-edged scholar\'s sword.'
    },
    dao: {
      id: 'dao', name: 'Broad Dao', moveset: 'axe', draw: 'cleaver', grip: 'one', length: 44,
      stats: { range: 0.96, speed: 1.05, damage: 1.08, knockback: 1.05 },
      trail: { color: '#ff2a44' }, specials: ['bleed'],
      desc: 'A heavy saber with a broad, curved belly. The general of weapons.'
    },
    war_club: {
      id: 'war_club', name: 'War Club', moveset: 'hammer', draw: 'mace', grip: 'two', gripSep: 12, length: 52, headR: 8,
      stats: { range: 0.95, speed: 1, damage: 1.06, knockback: 1.2 },
      trail: { color: '#cfd6dd', style: 'smear' }, specials: ['crusher'],
      desc: 'Studded hardwood. Simple, honest and very loud.'
    },
    sai: {
      id: 'sai', name: 'Iron Sai', moveset: 'dual', draw: 'sai', grip: 'dual', length: 22,
      stats: { range: 1, speed: 1.14, damage: 0.92, knockback: 0.95 },
      trail: { color: '#f2efe9' }, specials: ['flurry', 'swift'],
      desc: 'Blunt prongs that catch blades and break wrists.'
    },
    trident: {
      id: 'trident', name: 'Trident', moveset: 'spear', draw: 'trident', grip: 'two', gripSep: 20, length: 70,
      stats: { range: 1.06, speed: 0.98, damage: 1.02, knockback: 1.05 },
      trail: { color: '#7ad8ff' }, specials: ['reach', 'bleed'],
      desc: 'A fisherman\'s spear with three barbed points.'
    },
    reliquary: {
      id: 'reliquary', name: 'The Reliquary', moveset: 'scythe', draw: 'scythe', grip: 'two', gripSep: 22, length: 78, bladeLen: 54, glow: true,
      stats: { range: 1.12, speed: 1.02, damage: 1.15, knockback: 1.15 },
      trail: { color: '#ff2a44', style: 'smear', embers: true }, specials: ['collector', 'lifesteal', 'armor', 'reach'],
      desc: 'Vharzun\'s scythe. Its cage holds a sliver of every champion it has claimed.'
    }
  };

  Object.values(Weapons).forEach(compileWeapon);

  function drawWeapon(ctx, wp, x, y, dx, dy, s, colors) {
    const fn = Draw[wp.draw] || Draw.blade;
    return fn(ctx, wp, x, y, dx, dy, s, colors);
  }

  REP.Weapons = Weapons;
  REP.compileWeapon = compileWeapon;
  REP.compileMove = compileMove;
  REP.SPECIALS = SPECIALS;
  REP.WeaponDraw = Draw;
  REP.drawWeapon = drawWeapon;
})();
