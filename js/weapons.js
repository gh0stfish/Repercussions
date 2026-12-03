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
   * Weapon catalogue. Combat data (moves) is added in weapons' `moves`.
   * --------------------------------------------------------------- */
  const Weapons = {
    katana: {
      id: 'katana', name: 'Katana', draw: 'blade', grip: 'two', gripSep: 9,
      length: 58, handle: 14, curve: 3, width: 3, guard: 4,
      guard_pose: { hx: -2, hy: -47, lean: 0.14, hFx: 15, hFy: 20, w: -0.75, fFx: 14, fBx: -16 }
    },
    warhammer: {
      id: 'warhammer', name: 'War Hammer', draw: 'hammer', grip: 'two', gripSep: 15,
      length: 60, headW: 12, headH: 13,
      guard_pose: { hx: 0, hy: -49, lean: 0.04, hFx: 10, hFy: 22, w: -1.25, fFx: 13, fBx: -15 }
    }
  };

  function drawWeapon(ctx, wp, x, y, dx, dy, s, colors) {
    const fn = Draw[wp.draw] || Draw.blade;
    return fn(ctx, wp, x, y, dx, dy, s, colors);
  }

  REP.Weapons = Weapons;
  REP.WeaponDraw = Draw;
  REP.drawWeapon = drawWeapon;
})();
