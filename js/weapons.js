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
   * Moves
   * A move is authored with three key poses (partial overrides of the
   * weapon's guard pose): `wind` at the end of startup, `strike` at the
   * end of the active window and `follow` partway through recovery.
   * Hitboxes are in body units relative to the fighter's feet:
   *   x0..x1 forward reach, y0..y1 height above ground, depth = z tolerance.
   * --------------------------------------------------------------- */
  const { easeInOutSine, easeOutCubic } = REP.U;

  function compileMove(raw, wp, kind) {
    const S0 = wp.stats;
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
    // is reached exactly when the hitbox becomes active, then holds.
    const swing = Math.max(2, Math.round(m.startup * (m.swingShare || 0.4)));
    m.swingStart = m.startup - swing;
    const W = m.swingStart / total;
    const S = (m.startup + 1) / total, A = (m.startup + m.active) / total;
    const F = Math.min(0.97, A + (m.recovery * 0.45) / total);
    m.track = [
      { t: 0, p: m.ready || {} },
      { t: W, p: m.wind || {}, ease: easeInOutSine },
      { t: S, p: m.strike || {}, ease: easeOutCubic },
      { t: A, p: m.strike || {} },
      { t: F, p: m.follow || m.strike || {}, ease: easeInOutSine },
      { t: 1, p: {}, ease: easeInOutSine }
    ];
    m.total = total;
    return m;
  }

  function compileWeapon(wp) {
    if (wp.moves && wp.moves._compiled) return wp;
    const set = MOVESETS[wp.moveset];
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
    wp.moves = {
      _compiled: true,
      light: raw.light.map((mv, i) => Object.assign(compileMove(mv, wp, 'light'), { comboIndex: i })),
      heavy: compileMove(raw.heavy, wp, 'heavy'),
      air: compileMove(Object.assign({ air: true }, raw.air || raw.light[0]), wp, 'light')
    };
    return wp;
  }

  /* Katana: fast iaido swordplay. */
  const KATANA_SET = {
    light: [
      { name: 'Rising Cut', startup: 5, active: 3, recovery: 9, damage: 52, knockback: 2.4, stun: 17,
        hitbox: { x0: 6, x1: 66, y0: 40, y1: 118, depth: 20 },
        wind: { hFx: -2, hFy: 4, w: -2.6, lean: -0.05, hx: -3 },
        strike: { hFx: 30, hFy: 14, w: 0.25, lean: 0.3, hx: 6, fFx: 20 },
        follow: { hFx: 24, hFy: 22, w: 0.9, lean: 0.25, hx: 5 } },
      { name: 'Return Cut', startup: 5, active: 3, recovery: 10, damage: 52, knockback: 2.6, stun: 18,
        hitbox: { x0: 6, x1: 66, y0: 40, y1: 128, depth: 20 },
        wind: { hFx: 22, hFy: 30, w: 1.4, lean: 0.25, hx: 4 },
        strike: { hFx: 26, hFy: -6, w: -1.2, lean: 0.15, hx: 7 },
        follow: { hFx: 14, hFy: -14, w: -2.0, hx: 6 } },
      { name: 'Piercing Thrust', startup: 7, active: 4, recovery: 16, damage: 72, knockback: 7, stun: 22, lunge: 5,
        hitbox: { x0: 10, x1: 82, y0: 50, y1: 105, depth: 16 },
        wind: { hFx: -4, hFy: 18, w: 0.05, lean: -0.1, hx: -6, fFx: 8 },
        strike: { hFx: 38, hFy: 12, w: 0.05, lean: 0.4, hx: 12, fFx: 28, fBx: -22 },
        follow: { hFx: 34, hFy: 14, w: 0.15, lean: 0.35, hx: 10, fFx: 26 } }
    ],
    heavy: { name: 'Iaido Rush', startup: 14, active: 5, recovery: 22, damage: 150, knockback: 9, lift: 5, knockdown: true,
      stun: 30, blockstun: 18, guardDamage: 48, lunge: 10, cooldown: 30,
      hitbox: { x0: 0, x1: 76, y0: 30, y1: 120, depth: 22 },
      wind: { hy: -40, hFx: -10, hFy: 32, w: 2.8, lean: 0.35, fFx: 18, fBx: -20, hx: -4 },
      strike: { hy: -42, hFx: 36, hFy: 6, w: -0.15, lean: 0.45, hx: 14, fFx: 32, fBx: -26 },
      follow: { hFx: 30, hFy: -10, w: -0.9, lean: 0.3, hx: 10, fFx: 28, fBx: -22 } },
    air: { name: 'Falling Slash', startup: 4, active: 6, recovery: 8, damage: 58, knockback: 3, stun: 18,
      hitbox: { x0: 0, x1: 62, y0: -10, y1: 100, depth: 22 },
      wind: { hFx: 4, hFy: -20, w: -2.2 },
      strike: { hFx: 28, hFy: 26, w: 0.9 } }
  };

  /* Hammer: slow, crushing blows. */
  const HAMMER_SET = {
    light: [
      { name: 'Haft Jab', startup: 8, active: 4, recovery: 12, damage: 62, knockback: 4.5, stun: 20,
        hitbox: { x0: 8, x1: 62, y0: 50, y1: 120, depth: 20 },
        wind: { hFx: 2, hFy: 22, w: -1.0, hx: -4, lean: -0.05 },
        strike: { hFx: 30, hFy: 14, w: -0.35, hx: 8, lean: 0.25, fFx: 20 } },
      { name: 'Iron Sweep', startup: 11, active: 5, recovery: 17, damage: 88, knockback: 8, stun: 24,
        hitbox: { x0: 4, x1: 84, y0: 20, y1: 120, depth: 24 },
        wind: { hFx: -8, hFy: 10, w: -2.8, lean: -0.15, hx: -6 },
        strike: { hFx: 28, hFy: 16, w: 0.1, lean: 0.3, hx: 8, fFx: 22 },
        follow: { hFx: 18, hFy: 26, w: 1.0, lean: 0.25, hx: 6 } }
    ],
    heavy: { name: 'Gatebreaker', startup: 24, active: 6, recovery: 30, damage: 185, knockback: 11, lift: 6, knockdown: true,
      stun: 34, blockstun: 22, guardDamage: 100, cooldown: 40, hitstop: 12, shake: 13,
      hitbox: { x0: 10, x1: 96, y0: 0, y1: 110, depth: 40 },
      wind: { hFx: -2, hFy: -30, w: -2.4, lean: -0.3, hy: -52, hx: -6 },
      strike: { hFx: 30, hFy: 30, w: 0.9, lean: 0.55, hy: -40, hx: 10, fFx: 26, fBx: -22 },
      follow: { hFx: 30, hFy: 32, w: 1.0, lean: 0.5, hy: -40, hx: 10, fFx: 26, fBx: -22 } },
    air: { name: 'Meteor Drop', startup: 7, active: 8, recovery: 12, damage: 80, knockback: 5, stun: 22,
      hitbox: { x0: 0, x1: 70, y0: -20, y1: 90, depth: 26 },
      wind: { hFx: 0, hFy: -28, w: -2.2 },
      strike: { hFx: 28, hFy: 30, w: 1.0 } }
  };

  /* ---------------------------------------------------------------
   * Movesets: the animated fighting styles. A weapon picks a moveset and
   * layers its own stats on top (range, speed, damage, knockback).
   * --------------------------------------------------------------- */
  const MOVESETS = {
    /** Fast, precise iaido swordplay: three-hit chain ending in a thrust. */
    katana: Object.assign(KATANA_SET, {
      guard_pose: { hx: -2, hy: -47, lean: 0.14, hFx: 15, hFy: 20, w: -0.75, fFx: 14, fBx: -16 },
      trail: { style: 'arc', width: 1 }, victory: 'sheathe'
    }),
    /** Slow, crushing two-hit chain and an armored overhead smash. */
    hammer: Object.assign(HAMMER_SET, {
      guard_pose: { hx: 0, hy: -49, lean: 0.04, hFx: 10, hFy: 22, w: -1.25, fFx: 13, fBx: -15 },
      trail: { style: 'smear', width: 1.6 }, victory: 'rest'
    })
  };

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
    heavyweight: { name: 'Heavyweight', desc: 'Takes less knockback and recovers faster from light hits.' }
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
    }
  };

  Object.values(Weapons).forEach(compileWeapon);

  function drawWeapon(ctx, wp, x, y, dx, dy, s, colors) {
    const fn = Draw[wp.draw] || Draw.blade;
    return fn(ctx, wp, x, y, dx, dy, s, colors);
  }

  REP.Weapons = Weapons;
  REP.compileWeapon = compileWeapon;
  REP.MOVESETS = MOVESETS;
  REP.SPECIALS = SPECIALS;
  REP.WeaponDraw = Draw;
  REP.drawWeapon = drawWeapon;
})();
