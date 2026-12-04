/* REPERCUSSION — Vharzun, the true final boss.
 *
 * One continuous encounter, three forms, three health bars:
 *   I   THE HUMAN          mystic martial artist; summons temporary weapons
 *   II  THE MONSTROUS ARM  slow powerhouse; Time Lock, slams, shockwaves
 *   III THE TRUE MONSTER   fast and guarded; Phantom Step, flight, bombardment,
 *                          Reality Breaker
 *
 * The BossController owns the boss fighter during a campaign boss fight
 * (game.opts.boss). It swaps forms, intercepts the KO of the first two forms
 * (turning it into a transformation), and runs abilities as short scripted
 * sequences built from the fighter's own states:
 *   { cast }  a scripted state with its own pose, per-frame hook and timing
 *   { move }  an ordinary attack (normal hitboxes, blocking, counters)
 *   { call }  an instant action
 * If the boss is hit out of a sequence it is aborted and cleaned up
 * (summoned weapons vanish, flight ends, the camera returns).
 *
 * BossAI extends the normal AI: same perception rules (it only sees what
 * is on screen, late), with per-form tuning and ability choices on top.
 * Outside the campaign boss fight, Vharzun is an ordinary fighter.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp, rand, chance, lerp, easeInOutSine, easeOutCubic } = REP.U;
  const { Pose, Anim } = REP;
  const TAU = Math.PI * 2;
  const SPECTRAL = '#8fe3ff';
  const CRIMSON = '#d0142c';

  /* ------------------------------------------------------------------
   * Weapons. Hands and claws draw nothing themselves (the arm does);
   * summoned weapons are copies of real ones drawn as spectral light.
   * ------------------------------------------------------------------ */
  const NEUTRAL = { speed: 1, damage: 1, range: 1, knockback: 1 };
  const weapon = (o) => Object.assign({ specials: [], stats: NEUTRAL, victory: 'raise', gripSep: 10 }, o);
  const HANDS = weapon({ id: 'vh_hands', name: 'Open Hand', draw: 'none', grip: 'one', length: 12,
    trail: { style: 'smear', width: 1, color: '#c9b8ff' },
    guard_pose: { hx: -2, hy: -49, lean: 0.04, hFx: 20, hFy: 10, w: 0, hBx: 8, hBy: 22, wB: 0, fFx: 14, fBx: -16 } });
  const ARM = weapon({ id: 'vh_arm', name: 'The Arm', draw: 'none', grip: 'one', length: 30,
    trail: { style: 'arc', width: 1.3, color: CRIMSON },
    guard_pose: { hx: -4, hy: -46, lean: 0.16, hFx: 12, hFy: 28, w: 1.0, hBx: 10, hBy: 20, wB: 0.6, fFx: 15, fBx: -18 } });
  const CLAWS = weapon({ id: 'vh_claws', name: 'Claws', draw: 'none', grip: 'one', length: 26,
    trail: { style: 'arc', width: 0.9, color: CRIMSON },
    guard_pose: { hx: 0, hy: -44, lean: 0.22, hFx: 20, hFy: 16, w: 0.4, hBx: 14, hBy: 14, wB: 0.4, fFx: 16, fBx: -18 } });
  const spectral = (base, id) => weapon(Object.assign({}, REP.Weapons[base], { id, specials: [], trail: { style: 'arc', width: 1, color: SPECTRAL } }));
  const SWORD = spectral('katana', 'vh_sword');
  const SPEAR = spectral('spear', 'vh_spear');
  const BLADE = spectral('greatsword', 'vh_blade');

  /* ------------------------------------------------------------------
   * Moves (body units; see movesets.js).
   * ------------------------------------------------------------------ */
  const T = REP.Arts.TECHNIQUES;
  const HUMAN_MOVES = {
    light: [
      { name: 'Palm Strike', startup: 5, active: 2, recovery: 9, damage: 42, knockback: 2.6, stun: 16, trail: false,
        hitbox: { x0: 4, x1: 54, y0: 66, y1: 118, depth: 18 },
        wind: { hFx: 8, hFy: 14, w: 0, lean: -0.04, hx: -2 },
        strike: { hFx: 36, hFy: 2, w: 0, lean: 0.26, hx: 6, fFx: 20 } },
      { name: 'Spinning Backfist', startup: 7, active: 3, recovery: 11, damage: 50, knockback: 4, stun: 19, trail: false,
        hitbox: { x0: 0, x1: 58, y0: 70, y1: 124, depth: 20 },
        wind: { hBx: -14, hBy: 4, lean: -0.2, hx: -3, head: -0.2, hFx: 4, hFy: 22 },
        strike: { hBx: 34, hBy: -2, lean: 0.3, hx: 6, fFx: 18, hFx: 6, hFy: 24 } },
      Object.assign({}, T.crescent, { name: 'Moon Crescent' })
    ],
    heavy: { name: 'Void Palm', startup: 14, active: 4, recovery: 22, damage: 125, knockback: 9, lift: 4, knockdown: true,
      stun: 28, guardDamage: 42, cooldown: 40, lunge: 4, trail: false,
      hitbox: { x0: 4, x1: 64, y0: 50, y1: 120, depth: 22 },
      wind: { hy: -44, hFx: -6, hFy: 20, hBx: -10, hBy: 22, lean: -0.2, hx: -6 },
      strike: { hy: -46, hFx: 40, hFy: 6, hBx: 30, hBy: 10, lean: 0.4, hx: 10, fFx: 26, fBx: -24 } },
    air: T.flip
  };
  const ARM_MOVES = {
    light: [
      { name: 'Rending Jab', startup: 8, active: 3, recovery: 13, damage: 64, knockback: 4.5, stun: 20,
        hitbox: { x0: 6, x1: 80, y0: 60, y1: 122, depth: 22 },
        wind: { hFx: 6, hFy: 14, w: 0.2, lean: -0.06, hx: -3 },
        strike: { hFx: 38, hFy: 6, w: 0.05, lean: 0.32, hx: 8, fFx: 20 } },
      { name: 'Crushing Hook', startup: 10, active: 4, recovery: 17, damage: 80, knockback: 7, stun: 23,
        hitbox: { x0: 0, x1: 86, y0: 50, y1: 128, depth: 24 },
        wind: { hFx: -14, hFy: -4, w: -2.2, lean: -0.15, hx: -5 },
        strike: { hFx: 34, hFy: 10, w: 0.6, lean: 0.38, hx: 9, fFx: 22 } }
    ],
    heavy: { name: 'Hammerfall', startup: 20, active: 5, recovery: 28, damage: 150, knockback: 5, lift: 6, knockdown: true,
      stun: 30, guardDamage: 60, cooldown: 50, shockwave: true, armor: 12, shake: 9,
      hitbox: { x0: 0, x1: 98, y0: 0, y1: 92, depth: 36 },
      wind: { hy: -54, hFx: -6, hFy: -40, w: -1.6, lean: -0.25, hx: -5 },
      strike: { hy: -36, hFx: 34, hFy: 44, w: 1.4, lean: 0.6, hx: 10, fFx: 24, fBx: -24 },
      follow: { hy: -38, hFx: 34, hFy: 46, w: 1.5, lean: 0.55 } },
    air: { name: 'Meteor Fist', startup: 6, active: 8, recovery: 12, damage: 80, knockback: 5,
      hitbox: { x0: 0, x1: 72, y0: -30, y1: 92, depth: 24 },
      wind: { hFx: 4, hFy: -40, w: -1.6 }, strike: { hFx: 30, hFy: 36, w: 1.2 } }
  };
  const SWEEP = { name: 'Sweeping Backhand', startup: 17, active: 6, recovery: 24, damage: 110, knockback: 9, lift: 4, knockdown: true,
    stun: 26, guardDamage: 44, cooldown: 0, shake: 7,
    hitbox: { x0: -30, x1: 104, y0: 30, y1: 120, depth: 30 },
    wind: { hFx: -26, hFy: 10, w: 3.0, lean: -0.3, hx: -6 },
    strike: { hFx: 36, hFy: 14, w: 0.2, lean: 0.35, hx: 8 },
    follow: { hFx: 10, hFy: -6, w: -1.2, lean: 0.1 } };
  const MONSTER_MOVES = {
    light: [
      { name: 'Claw Rake', startup: 4, active: 3, recovery: 9, damage: 48, knockback: 2.5, stun: 17,
        hitbox: { x0: 4, x1: 66, y0: 50, y1: 125, depth: 22 },
        wind: { hFx: 2, hFy: -6, w: -1.8, lean: -0.05, hx: -2 },
        strike: { hFx: 34, hFy: 20, w: 0.8, lean: 0.3, hx: 7, fFx: 20 }, follow: { hFx: 26, hFy: 28, w: 1.2 } },
      { name: 'Rising Talon', startup: 5, active: 3, recovery: 10, damage: 52, knockback: 3, stun: 18,
        hitbox: { x0: 2, x1: 62, y0: 60, y1: 140, depth: 22 },
        wind: { hBx: 10, hBy: 30, wB: 1, lean: 0.2 }, strike: { hBx: 30, hBy: -26, wB: -1.4, lean: -0.05, hx: 6 } },
      { name: 'Rending Cross', startup: 7, active: 4, recovery: 14, damage: 70, knockback: 6.5, stun: 22,
        hitbox: { x0: 0, x1: 72, y0: 40, y1: 130, depth: 24 },
        wind: { hFx: -10, hFy: -10, w: -2.4, hBx: -8, hBy: -8, wB: -2.4, lean: -0.2, hx: -4 },
        strike: { hFx: 36, hFy: 24, w: 0.9, hBx: 30, hBy: 28, wB: 1.0, lean: 0.4, hx: 9, fFx: 22 } }
    ],
    heavy: { name: 'Reality Breaker', startup: 15, active: 4, recovery: 22, damage: 140, knockback: 10, lift: 5, knockdown: true,
      stun: 30, guardDamage: 56, cooldown: 45, realityBreak: true, lunge: 6, shake: 9,
      hitbox: { x0: 4, x1: 76, y0: 50, y1: 125, depth: 24 },
      wind: { hy: -44, hFx: -16, hFy: 18, w: 2.6, lean: -0.3, hx: -7, fBx: -24 },
      strike: { hy: -46, hFx: 42, hFy: 6, w: 0, lean: 0.5, hx: 12, fFx: 30, fBx: -28 } },
    air: { name: 'Talon Dive', startup: 5, active: 7, recovery: 10, damage: 60, knockback: 4,
      hitbox: { x0: -4, x1: 64, y0: -24, y1: 96, depth: 24 },
      wind: { hFx: 6, hFy: -36, w: -1.8, hBx: 2, hBy: -30, wB: -1.8 },
      strike: { hFx: 30, hFy: 30, w: 1.2, hBx: 26, hBy: 30, wB: 1.2 } }
  };
  const PHANTOM_REND = { name: 'Phantom Rend', startup: 8, active: 4, recovery: 16, damage: 80, knockback: 7, lift: 3, knockdown: true,
    stun: 24, guardDamage: 30,
    hitbox: { x0: 0, x1: 74, y0: 40, y1: 130, depth: 26 },
    wind: { hFx: -6, hFy: -16, w: -2.2, hBx: -4, hBy: -12, wB: -2.2, lean: -0.15 },
    strike: { hFx: 38, hFy: 22, w: 0.9, hBx: 32, hBy: 26, wB: 1.0, lean: 0.45, hx: 10, fFx: 24 } };

  function compile(raw, wp, kind, mul) {
    const m = REP.compileMove(Object.assign({ unarmed: true }, raw), wp, kind);
    m.damage = Math.round(m.damage * mul);
    m.boss = true;
    return m;
  }
  function compileSet(set, wp, mul) {
    return {
      light: set.light.map((r, i) => Object.assign(compile(r, wp, 'light', mul), { comboIndex: i })),
      heavy: compile(set.heavy, wp, 'heavy', mul),
      air: Object.assign(compile(set.air, wp, 'light', mul), { air: true })
    };
  }
  /** Summoned-weapon moves use the real weapon's moveset and stats. */
  function weaponMove(raw, wp, kind, mul, extra) {
    const m = REP.compileMove(Object.assign({}, raw, extra || {}), wp, kind);
    m.damage = Math.round(m.damage * mul);
    m.boss = true;
    return m;
  }

  /* ------------------------------------------------------------------
   * Forms.
   * ------------------------------------------------------------------ */
  const FORMS = [
    { key: 'human', title: 'THE HUMAN', numeral: 'I', hp: 1050, speed: 1.0, scale: 1.12, stamina: 110, armF: 1,
      traits: [], weapon: HANDS, set: HUMAN_MOVES, dmg: 1, color: '#c9b8ff',
      art: { idle: 'still', dash: { fwd: 'glide', back: 'skip' } }, gait: 'glide',
      look: { body: '#e9e3d9', accent: '#b31228', lineW: 6.4, scale: 1, head: 'plain', accessories: ['longhair', 'cloak', 'sash'], cloak: '#17101a', hair: '#141015', trail: '#c9b8ff' },
      ai: { block: 0.62, dodge: 0.3, punish: 0.85, mistake: 0.06, aggro: 0.85 }, pers: 'tactical' },
    { key: 'arm', title: 'THE MONSTROUS ARM', numeral: 'II', hp: 1450, speed: 0.74, scale: 1.18, stamina: 140, armF: 1.5,
      traits: ['heavyweight'], weapon: ARM, set: ARM_MOVES, dmg: 1.15, color: CRIMSON,
      art: { idle: 'heavy', dash: { fwd: 'run', back: 'hop' } }, gait: 'stomp',
      look: { body: '#e3dccf', accent: CRIMSON, lineW: 7, scale: 1, head: 'plain', accessories: ['longhair', 'sash'], hair: '#141015', armColor: '#2a090f', trail: CRIMSON },
      ai: { block: 0.32, dodge: 0.03, punish: 0.75, mistake: 0.08, aggro: 1.35 }, pers: 'aggressive' },
    { key: 'monster', title: 'THE TRUE MONSTER', numeral: 'III', hp: 1650, speed: 1.16, scale: 1.3, stamina: 160, armF: 1.1,
      traits: ['heavyweight'], weapon: CLAWS, set: MONSTER_MOVES, dmg: 1.12, color: '#ff2a44',
      art: { idle: 'flow', dash: { fwd: 'glide', back: 'backflip' } }, gait: 'prowl',
      look: { body: '#efe8de', accent: CRIMSON, lineW: 8, scale: 1, head: 'void', accessories: [], trail: CRIMSON },
      ai: { block: 0.93, dodge: 0.16, punish: 0.9, mistake: 0.03, aggro: 1.25, reaction: 8 }, pers: 'balanced' }
  ];

  // compiled once
  let COMPILED = null;
  function compiled() {
    if (COMPILED) return COMPILED;
    const K = REP.MOVESETS.katana, G = REP.MOVESETS.greatsword;
    COMPILED = {
      forms: FORMS.map((F) => compileSet(F.set, F.weapon, F.dmg)),
      sweep: compile(SWEEP, ARM, 'heavy', 1.15),
      rend: compile(PHANTOM_REND, CLAWS, 'light', 1.12),
      sword: K.light.map((r, i) => Object.assign(weaponMove(r, SWORD, 'light', 0.9, { trail: true }), { comboIndex: i })),
      reaver: weaponMove(G.heavy, BLADE, 'heavy', 1.15, { name: 'Soul Reaver', lunge: 9, knockdown: true, cooldown: 0, damage: 150 })
    };
    // The True Monster can't be mashed out of a wind-up: every strike carries
    // startup armor (blows still deal 55% and are shown with an ARMOR spark).
    // every form can crouch, reap low and rise into an anti-air like any fighter
    COMPILED.forms.forEach((m, i) => REP.Arts.markHeights(Object.assign(m, REP.Arts.stanceMoves(FORMS[i].weapon, FORMS[i].dmg))));
    const mf = COMPILED.forms[2];
    [...mf.light, mf.heavy, COMPILED.rend].forEach((m) => { m.armor = Math.max(m.armor || 0, m.startup); });
    return COMPILED;
  }

  /* ------------------------------------------------------------------
   * Pose helpers for scripted states.
   * ------------------------------------------------------------------ */
  const P = (g, out, o) => { Pose.copy(g, out); for (const k in o) out[k] = o[k]; return out; };
  const mix = (g, out, a, b, u) => { // blend two partial overrides of the guard
    Pose.copy(g, out);
    for (const k in a) out[k] = a[k];
    for (const k in b) out[k] = lerp(out[k], b[k], u);
    return out;
  };

  /* ------------------------------------------------------------------
   * Renderer extras: the monstrous arm, the claws, the markings, the
   * monster's legs, faceless head and branching crown.
   * ------------------------------------------------------------------ */
  const CROWN = (function build() {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const segs = [];
    const grow = (x, y, ang, len, w, depth) => {
      const x1 = x + Math.sin(ang) * len, y1 = y - Math.cos(ang) * len;
      segs.push({ x0: x, y0: y, x1, y1, w0: w, w1: w * 0.55, d: depth });
      if (depth < 3) {
        const at = 0.55 + rnd() * 0.25;
        const bx = x + (x1 - x) * at, by = y + (y1 - y) * at;
        grow(bx, by, ang + (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.35), len * (0.5 + rnd() * 0.15), w * 0.6, depth + 1);
        grow(x1, y1, ang + (rnd() - 0.5) * 0.7, len * (0.55 + rnd() * 0.15), w * 0.62, depth + 1);
      }
    };
    // main tendrils fan out from the crown of the skull, the outer ones
    // sweeping wide like antlers
    const mains = [-1.35, -0.85, -0.38, 0.05, 0.5, 0.95, 1.4];
    mains.forEach((a, i) => {
      const bx = Math.sin(a * 0.75) * 0.9, by = -Math.cos(a * 0.75) * 0.9;
      grow(bx, by, a * 1.05, 1.6 + rnd() * 0.7 + (i === 3 ? 0.6 : 0), 0.42, 0);
    });
    return segs;
  })();

  function strokeTaper(ctx, x0, y0, x1, y1, w0, w1) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    ctx.beginPath();
    ctx.moveTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2); ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2);
    ctx.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2); ctx.lineTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); ctx.closePath();
    ctx.fill();
  }

  /** Curved claws fanning out of a hand along direction (dx, dy). */
  function claws(ctx, x, y, dx, dy, len, s, fc, n, color) {
    const nx = -dy * fc, ny = dx * fc;
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) / 2) * 0.32;
      const c = Math.cos(spread), sn = Math.sin(spread);
      const ux = dx * c - nx * sn, uy = dy * c - ny * sn;
      const tx = x + ux * len, ty = y + uy * len;
      const mx = x + ux * len * 0.55 + nx * len * 0.18, my = y + uy * len * 0.55 + ny * len * 0.18;
      ctx.fillStyle = '#050505';
      ctx.beginPath();
      ctx.moveTo(x - nx * 2.6 * s, y - ny * 2.6 * s);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.quadraticCurveTo(mx + nx * 3 * s, my + ny * 3 * s, x + nx * 2.6 * s, y + ny * 2.6 * s);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1 * s;
      ctx.beginPath(); ctx.moveTo(x + ux * len * 0.2, y + uy * len * 0.2); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
    }
  }

  /** Thin crimson markings running down a limb segment. */
  function markings(ctx, ax, ay, bx, by, s, a, t) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    ctx.strokeStyle = CRIMSON; ctx.lineWidth = 1.6 * s; ctx.globalAlpha *= a;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const u = 0.12 + i * 0.13, z = (i % 2 ? 1 : -1) * 1.6 * s;
      const px = ax + dx * u + nx * z, py = ay + dy * u + ny * z;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // a glowing pulse travels along the marking
    const u = (t * 0.6) % 1;
    ctx.fillStyle = '#ff4a5e';
    ctx.beginPath(); ctx.arc(ax + dx * u, ay + dy * u, 1.8 * s, 0, TAU); ctx.fill();
    ctx.globalAlpha /= a;
  }

  /** Talon feet with a backward spur, and a spike at the reversed knee. */
  function talon(ctx, kx, ky, fx, fy, s, fc) {
    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.moveTo(fx - fc * 3 * s, fy - 3 * s);
    ctx.lineTo(fx + fc * 16 * s, fy + 0.5 * s);
    ctx.lineTo(fx + fc * 4 * s, fy + 2 * s);
    ctx.lineTo(fx - fc * 9 * s, fy + 1 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = CRIMSON; ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.moveTo(fx, fy - 1 * s); ctx.lineTo(fx + fc * 13 * s, fy + 0.5 * s); ctx.stroke();
    // knee spur pointing back
    const dx = fx - kx, dy = fy - ky, l = Math.hypot(dx, dy) || 1;
    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.moveTo(kx - dy / l * 3 * s, ky + dx / l * 3 * s);
    ctx.lineTo(kx - fc * 9 * s, ky - 2 * s);
    ctx.lineTo(kx + dy / l * 3 * s, ky - dx / l * 3 * s);
    ctx.closePath(); ctx.fill();
  }

  function drawCrown(ctx, x, y, r, tilt, fc, grow, t) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt * fc); ctx.scale(fc * r, r);
    const sway = Math.sin(t * 1.3) * 0.03;
    const g = clamp(grow, 0, 1);
    // black body of the tendrils, then crimson veins inside
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? '#060505' : '#b80f26';
      for (const sg of CROWN) {
        if (g < 1 && sg.d > g * 4) continue;
        const k = clamp(g * 4 - sg.d, 0, 1);
        const x1 = sg.x0 + (sg.x1 - sg.x0) * k + sway * sg.d, y1 = sg.y0 + (sg.y1 - sg.y0) * k;
        const w0 = sg.w0 * (pass ? 0.3 : 1), w1 = sg.w1 * (pass ? 0.22 : 1);
        strokeTaper(ctx, sg.x0 + sway * (sg.d - 1), sg.y0, x1, y1, w0, w1);
      }
    }
    ctx.restore();
  }

  function drawExtra(ctx, Pp, stage) {
    const f = Pp.f, j = Pp.j, s = Pp.s, fc = f.facing, t = f.time;
    if (Pp.sil) return;
    const arm = f.monsterArm || 0, mon = f.monsterness || 0;
    if (stage === 'body') {
      if (mon > 0) {
        markings(ctx, j.hipX, j.hipY, j.shX, j.shY, s, mon, t);
        markings(ctx, j.hipX, j.hipY, j.kFx, j.kFy, s, mon * 0.8, t + 0.3);
        markings(ctx, j.kFx, j.kFy, j.ftFx, j.ftFy, s, mon * 0.8, t + 0.6);
        if (mon > 0.5) {
          talon(ctx, j.kBx, j.kBy, j.ftBx, j.ftBy, s * mon, fc);
          talon(ctx, j.kFx, j.kFy, j.ftFx, j.ftFy, s * mon, fc);
          // back-hand claws (the back arm was drawn before this pass)
          const bdx = j.hBx - j.eBx, bdy = j.hBy - j.eBy, bl = Math.hypot(bdx, bdy) || 1;
          claws(ctx, j.hBx, j.hBy, bdx / bl, bdy / bl, 15 * s * mon, s, fc, 3, CRIMSON);
        }
      }
    } else if (stage === 'arm') {
      if (arm > 0.05) {
        // swollen knuckles, veins and huge claws on the monstrous arm
        ctx.strokeStyle = '#ff2a44'; ctx.lineWidth = 1.6 * s; ctx.globalAlpha *= 0.8 * arm;
        ctx.beginPath();
        ctx.moveTo(j.shX, j.shY);
        ctx.quadraticCurveTo((j.shX + j.eFx) / 2 + 3 * s, (j.shY + j.eFy) / 2 - 2 * s, j.eFx, j.eFy);
        ctx.quadraticCurveTo((j.eFx + j.hFx) / 2 - 3 * s, (j.eFy + j.hFy) / 2 + 2 * s, j.hFx, j.hFy);
        ctx.stroke();
        ctx.globalAlpha /= 0.8 * arm;
        // bony ridges along the forearm
        const dx = j.hFx - j.eFx, dy = j.hFy - j.eFy, l = Math.hypot(dx, dy) || 1;
        ctx.fillStyle = '#050505';
        for (let i = 1; i <= 3; i++) {
          const u = i / 4, px = j.eFx + dx * u, py = j.eFy + dy * u;
          ctx.beginPath();
          ctx.moveTo(px - dx / l * 3 * s, py - dy / l * 3 * s);
          ctx.lineTo(px - dy / l * 9 * s * arm - dx / l * 4 * s, py + dx / l * 9 * s * arm - dy / l * 4 * s);
          ctx.lineTo(px + dx / l * 3 * s, py + dy / l * 3 * s);
          ctx.closePath(); ctx.fill();
        }
        claws(ctx, j.hFx, j.hFy, j.wdx, j.wdy, (14 + 14 * arm) * s, s, fc, 4, '#ff2a44');
      }
      if (mon > 0.5) {
        markings(ctx, j.shX, j.shY, j.eFx, j.eFy, s, mon, t + 0.9);
        claws(ctx, j.hFx, j.hFy, j.wdx, j.wdy, 17 * s * mon, s, fc, 3, CRIMSON);
      }
      // Time Lock orb charging in the hand
      if (f.orbCharge > 0) {
        const r = (4 + 9 * f.orbCharge) * s;
        const g = ctx.createRadialGradient(j.hFx, j.hFy, 1, j.hFx, j.hFy, r * 2.2);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, SPECTRAL); g.addColorStop(1, 'rgba(60,120,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(j.hFx, j.hFy, r * 2.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = SPECTRAL; ctx.lineWidth = 1.5 * s;
        ctx.beginPath(); ctx.arc(j.hFx, j.hFy, r * (2.6 - f.orbCharge) + Math.sin(t * 20) * 2, 0, TAU); ctx.stroke();
      }
    } else if (stage === 'head') {
      if (f.crown > 0) {
        const tilt = f.pose.lean + f.pose.head + (f.pose.rot || 0);
        drawCrown(ctx, j.headX, j.headY, j.headR, tilt, fc, f.crown, t);
      }
      if (mon > 0.3) {
        // faceless: a smooth void with one crimson seam where a face should be
        ctx.strokeStyle = CRIMSON; ctx.lineWidth = 1.8 * s; ctx.globalAlpha *= mon;
        ctx.beginPath();
        ctx.moveTo(j.headX + fc * j.headR * 0.35, j.headY - j.headR * 0.75);
        ctx.quadraticCurveTo(j.headX + fc * j.headR * 0.62, j.headY, j.headX + fc * j.headR * 0.3, j.headY + j.headR * 0.8);
        ctx.stroke();
        ctx.globalAlpha /= mon;
      }
    }
  }

  /* ------------------------------------------------------------------
   * Controller.
   * ------------------------------------------------------------------ */
  const INTERRUPT = { hitstun: 1, blockstun: 1, knockdown: 1, down: 1, stunned: 1, thrown: 1, getup: 1, defeat: 1 };

  const GUARD_STATES = new Set(['idle', 'walk', 'block', 'blockstun', 'land', 'crouch']);

  class BossController {
    constructor(game, f, opp, opts) {
      this.game = game; this.f = f; this.opp = opp;
      this.hpMul = (opts && opts.hpMul) || 1;
      this.difficulty = (opts && opts.difficulty) || 'normal';
      this.form = 0;
      this.formMax = FORMS.map((F) => Math.round(F.hp * this.hpMul));
      this.cool = {};
      this.seq = null;
      this.transforming = 0;
      this.guardDown = 0;
      this.blocks = [];
      this.realityCool = 0;
      this.lastAbility = null;
      this.defeated = false;
      f.bossCtl = this;
      f.drawExtra = drawExtra;
      f.isBoss = true;
      this.applyForm(0);
    }

    get busy() { return !!this.seq || this.transforming > 0; }
    get formInfo() { return FORMS[this.form]; }

    applyForm(i) {
      const f = this.f, F = FORMS[i], C = compiled();
      this.form = i;
      f.bossForm = i;
      f.weapon = F.weapon;
      f.moves = C.forms[i];
      f.look = Object.assign({}, F.look, { metal: '#cfe8ff', metalDark: '#2a2c31', handle: '#140608', glint: '#ffffff', accessories: F.look.accessories.slice() });
      f._colors = null;
      f.armColor = F.look.armColor || null;
      f.scale = F.scale * REP.FIGURE_SCALE;
      f.speedMul = F.speed;
      f.maxStamina = F.stamina; f.stamina = F.stamina;
      f.def = Object.assign({}, f.def, { traits: F.traits.slice(), stats: Object.assign({}, f.def.stats) });
      f.art = Object.assign({ name: F.title, stance: {} }, F.art);
      f.gait = REP.Arts.GAITS[F.gait] || REP.Arts.GAITS.walk;
      f.guard = Pose.make(F.weapon.guard_pose);
      f.maxHp = this.formMax[i];
      f.hp = f.maxHp; f.hpGhost = f.hp;
      f.heavyCooldown = 0; f.comboTaken = 0;
      if (i === 0) { f.monsterArm = 0; f.armF = 1; f.monsterness = 0; f.crown = 0; f.bulk = 0; }
      if (i === 1) { f.monsterArm = 1; f.armF = F.armF; f.monsterness = 0; f.crown = 0; f.bulk = 0.1; }
      if (i === 2) { f.monsterArm = 0; f.armF = F.armF; f.monsterness = 1; f.crown = 1; f.bulk = 0.35; }
      if (this.ai) this.ai.setForm(i);
    }

    makeAI(opts) {
      this.ai = new BossAI(this.f, this.opp, opts, this);
      this.ai.setForm(this.form);
      return this.ai;
    }

    /* ---- per step ---- */
    update(game) {
      const f = this.f;
      for (const k in this.cool) if (this.cool[k] > 0) this.cool[k]--;
      if (this.guardDown > 0) this.guardDown--;
      if (this.realityCool > 0) this.realityCool--;
      if (game.phase !== 'fight' && !this.transforming) {
        if (this.seq) this.abort();
        return;
      }
      if (this.transforming > 0) return; // transformations run as a cast
      if (this.seq) this.runSeq();
      if (!this.seq && f.counterArmed && f.state !== 'scripted') f.counterArmed = null;
    }

    /* ---- sequences ---- */
    run(name, steps) {
      if (this.seq || this.f.dead) return false;
      this.seq = { name, steps, i: 0, started: false, ref: null };
      this.lastAbility = name;
      this.runSeq();
      return true;
    }

    runSeq() {
      const f = this.f, S = this.seq;
      for (let guard = 0; guard < 6 && this.seq === S; guard++) {
        const st = S.steps[S.i];
        if (!st) { this.finish(); return; }
        if (!S.started) {
          S.started = true;
          if (st.call) { st.call(this); S.ref = null; S.i++; S.started = false; continue; }
          if (st.cast) {
            const c = st.cast;
            this.face();
            f.move = null;
            f.script = c;
            f.setState('scripted');
            if (c.float) f.floating = true;
            if (c.onStart) c.onStart(f, this);
            S.ref = c;
          } else if (st.move) {
            this.face();
            f.startAttack(st.move, st.move.comboIndex || 0);
            S.ref = st.move;
          }
          return;
        }
        const live = st.cast ? (f.state === 'scripted' && f.script === S.ref) : (f.state === 'attack' && f.move === S.ref);
        if (live) return;
        if (INTERRUPT[f.state] || f.dead) { this.abort(); return; }
        S.i++; S.started = false;
      }
    }

    finish() { this.cleanup(); this.seq = null; }
    abort() {
      const f = this.f;
      this.cleanup();
      this.seq = null;
      if (f.state === 'scripted') f.setState(f.grounded ? 'idle' : 'jump');
    }
    cleanup() {
      const f = this.f;
      if (f.weapon !== FORMS[this.form].weapon) {
        if (this.game.effects && f.spectral > 0) this.game.effects.shatter(f.x + f.facing * 30, f.z, 80, SPECTRAL);
        f.weapon = FORMS[this.form].weapon;
      }
      f.spectral = 0; f.orbCharge = 0; f.alpha = 1; f.floating = false; f.counterArmed = null;
      if (REP.Renderer.camOverride && REP.Renderer.camOverride.owner === 'ability') REP.Renderer.camOverride = null;
    }
    face() {
      const dx = this.opp.x - this.f.x;
      if (Math.abs(dx) > 2) this.f.facing = dx > 0 ? 1 : -1;
    }

    /* ---- ability choice (called by the AI with what it perceives) ---- */
    choose(Pv) {
      const f = this.f, o = this.opp;
      if (this.busy || !f.canAct || f.dead || o.dead) return;
      const dx = Math.abs(Pv.x - f.x), dz = Math.abs(Pv.z - f.z);
      const oppDown = Pv.state === 'down' || Pv.state === 'knockdown' || Pv.state === 'getup' || Pv.state === 'thrown';
      const locked = o.timeLock > 0;
      const c = this.cool, opts = [];
      const add = (name, w, ok) => { if (ok && !(c[name] > 0) && !(name === this.lastAbility && name !== 'timeLock')) opts.push([name, w]); };
      if (this.form === 0) {
        add('bladeDance', 1.2, dx < 230 && dz < 30 && !oppDown);
        add('spearThrow', 1.4, dx > 200 && !oppDown);
        add('soulReaver', o.hp < o.maxHp * 0.6 ? 1 : 0.5, dx < 190 && dz < 26 && !oppDown);
        add('stillWater', 1, dx < 150 && Pv.state !== 'block');
      } else if (this.form === 1) {
        add('timeLock', 1.6, !locked && dx > 150 && !oppDown);
        add('sweep', 1, dx < 135 && dz < 30 && !oppDown);
        add('quake', 0.8, dx < 120 && !oppDown);
        add('ironCounter', 0.7, dx < 150 && Pv.state !== 'block');
      } else {
        add('phantomStep', 1.2, !oppDown && !locked && dx > 90);
        add('bombard', 1, !oppDown && dx > 140);
        add('flightStrike', 0.8, !oppDown && dx > 110);
      }
      if (!opts.length) return;
      // abilities punctuate the fight rather than replace it
      if (!chance(this.form === 2 ? 0.55 : 0.45)) return;
      let sum = 0; for (const [, w] of opts) sum += w;
      let r = Math.random() * sum;
      for (const [name, w] of opts) { r -= w; if (r <= 0) { this.use(name); return; } }
    }

    use(name) {
      const A = ABILITIES[name];
      if (!A) return false;
      const ok = this.run(name, A.steps(this));
      if (ok) this.cool[name] = A.cool;
      return ok;
    }

    /* ---- hooks from combat ---- */
    onBlock() {
      if (this.form !== 2) return;
      // Absolute Guard: impact feedback, but repeated pressure wears it down
      const fx = this.game.effects, f = this.f;
      if (fx) fx.ward(f.x + f.facing * 18 * f.scale, f.z, 70 * f.scale);
      if (REP.Audio) REP.Audio.play('ward');
      const now = this.game.frame;
      this.blocks.push(now);
      while (this.blocks.length && now - this.blocks[0] > 150) this.blocks.shift();
      if (this.blocks.length >= 4) {
        this.blocks.length = 0;
        this.guardDown = 100;
        this.game.popText(f, 'GUARD FALTERS', '#e8c26a', true);
        if (fx) fx.shatter(f.x + f.facing * 20, f.z, 80, '#ff2a44');
      }
    }

    /**
     * Absolute Guard (form III): blows from the front are warded while he is
     * grounded and in neutral. Counterplay: punish his attack and dive
     * recoveries, catch him in the air, cross him up, throw him (grabs ignore
     * guards), or keep up pressure until the guard falters (4 wards in 2.5s).
     */
    absoluteGuard(att, move) {
      if (this.form !== 2 || this.guardDown > 0 || this.transforming || this.seq) return false;
      const f = this.f;
      if (f.y > 4 || f.floating) return false;
      return GUARD_STATES.has(f.state);
    }

    onRealityHit() {
      if (this.realityCool > 0 || !chance(0.4)) return;
      this.realityCool = 60 * 14;
      REP.Renderer.realityBreak();
      if (REP.Audio) REP.Audio.play('reality');
      REP.Renderer.addShake(10);
      this.game.popText(this.opp, 'REALITY BREAKS', '#ff2a44', true);
    }

    /** First two forms: a lethal blow starts a transformation instead. */
    interceptKO(att, def) {
      if (def !== this.f || this.form >= 2) return false;
      this.transform(this.form + 1);
      return true;
    }

    transform(next) {
      const f = this.f, g = this.game, o = this.opp;
      this.abort();
      g.hazards.clear();
      if (o.timeLock > 0) o.timeLock = 1;
      f.hp = 0; f.hpGhost = 0;
      f.untouchable = true;
      f.move = null; f.vx = 0; f.vz = 0;
      f.comboTaken = 0;
      // shove the player back without hurting them
      const away = Math.sign(o.x - f.x) || 1;
      if (Math.abs(o.x - f.x) < 200 && !o.dead) o.vx = away * 7;
      g.hitstop = Math.max(g.hitstop, 14);
      g.slowmo = 0;
      if (g.effects) { g.effects.screenFlash = 5; g.effects.screenFlashColor = next === 2 ? '#ff2a44' : '#ffffff'; g.effects.shockwave(f.x, f.z, 1.4); }
      REP.Renderer.addShake(12);
      if (REP.Audio) REP.Audio.play(next === 2 ? 'transform2' : 'transform1');
      const dur = next === 1 ? 150 : 200;
      this.transforming = dur;
      REP.Renderer.camOverride = { owner: 'transform', zoom: next === 2 ? 1.38 : 1.28, focus: f, trackX: true };
      const ctl = this;
      const from = FORMS[next - 1], to = FORMS[next];
      let switched = false;
      const cast = {
        frames: dur,
        invuln: () => true,
        onFrame(fi, t) {
          const u = t / dur;
          ctl.transforming = dur - t;
          if (!switched && u >= 0.5) {
            switched = true;
            const keepArm = fi.monsterArm, keepCrown = fi.crown;
            ctl.applyForm(next);
            // the new body grows in over the rest of the sequence
            if (next === 1) { fi.monsterArm = keepArm; }
            if (next === 2) { fi.crown = keepCrown; fi.monsterness = 0.3; }
            fi.hp = 1; fi.hpGhost = 1;
            g.announce(to.title, 110, { sub: next === 2 ? 'FINAL FORM' : 'SECOND FORM', size: next === 2 ? 84 : 70, burst: true, burstColor: next === 2 ? '#5a0512' : '#2a0a10' });
            if (g.effects) { g.effects.screenFlash = 6; g.effects.screenFlashColor = next === 2 ? '#ff2a44' : '#ffffff'; }
            REP.Renderer.addShake(14);
            if (next === 2) REP.Renderer.realityBreak(140);
          }
          if (next === 1) {
            fi.monsterArm = clamp((u - 0.2) / 0.55, 0, 1);
            fi.armF = 1 + 0.5 * easeInOutSine(fi.monsterArm);
          } else {
            fi.crown = clamp((u - 0.3) / 0.5, 0, 1);
            fi.monsterness = clamp((u - 0.45) / 0.4, 0, 1);
            fi.bulk = 0.1 + 0.25 * fi.monsterness;
            fi.monsterArm = Math.max(0, 1 - u / 0.45);
            fi.armF = lerp(1.5, 1.1, clamp(u / 0.6, 0, 1));
            fi.scale = REP.FIGURE_SCALE * lerp(from.scale, to.scale, easeInOutSine(clamp((u - 0.3) / 0.5, 0, 1)));
            // rises off the ground while the change takes hold
            fi.y = Math.sin(Math.PI * clamp((u - 0.15) / 0.75, 0, 1)) * 34;
          }
          if (switched) { fi.hp = Math.max(1, Math.round(fi.maxHp * clamp((u - 0.5) / 0.42, 0, 1))); fi.hpGhost = fi.hp; }
          if (g.effects && t % 3 === 0) g.effects.mist(fi.x + rand(-30, 30), fi.z, rand(20, 120) * (fi.scale / REP.FIGURE_SCALE), next === 2 ? '#ff2a44' : '#3a0a14');
          if (next === 2 && t === Math.round(dur * 0.86)) {
            // the roar: a shockwave that pushes, never damages
            if (g.effects) g.effects.shockwave(fi.x, fi.z, 2);
            REP.Renderer.addShake(12);
            if (REP.Audio) REP.Audio.play('roar');
            const a2 = Math.sign(o.x - fi.x) || 1;
            if (Math.abs(o.x - fi.x) < 260 && o.grounded && !o.dead) o.vx = a2 * 6;
          }
        },
        onEnd(fi) {
          ctl.transforming = 0;
          fi.untouchable = false;
          fi.hp = fi.maxHp; fi.hpGhost = fi.hp;
          fi.y = Math.max(fi.y, 0.01); fi.vy = 0;
          if (next === 1) { fi.monsterArm = 1; fi.armF = to.armF; }
          if (next === 2) { fi.crown = 1; fi.monsterness = 1; fi.bulk = 0.35; fi.monsterArm = 0; fi.armF = to.armF; fi.scale = REP.FIGURE_SCALE * to.scale; }
          if (REP.Renderer.camOverride && REP.Renderer.camOverride.owner === 'transform') REP.Renderer.camOverride = null;
          ctl.cool = { phantomStep: 120, bombard: 300, flightStrike: 180, timeLock: 150 };
        },
        pose(fi, u, gd, out) {
          if (next === 1) {
            if (u < 0.3) { // staggered, clutching the arm
              const k = easeOutCubic(u / 0.3);
              mix(gd, out, {}, { hy: -36, lean: 0.55, head: 0.45, hFx: 6, hFy: 30, w: 1.4, hBx: 12, hBy: 18, fFx: 18, fBx: -16 }, k);
            } else if (u < 0.75) { // convulsing as the arm swells
              const k = (u - 0.3) / 0.45, sh = Math.sin(u * 90) * 0.06;
              mix(gd, out, { hy: -36, lean: 0.55, head: 0.45, hBx: 12, hBy: 18, fFx: 18, fBx: -16 },
                { hy: -42, lean: 0.15 + sh, head: -0.3, hFx: 24, hFy: -10 + Math.sin(u * 70) * 6, w: -1.2 }, easeInOutSine(k));
            } else { // rising, the arm raised in triumph
              const k = easeOutCubic((u - 0.75) / 0.25);
              mix(gd, out, { hy: -42, lean: 0.15, head: -0.3, hFx: 24, hFy: -10, w: -1.2 }, { hy: gd.hy, lean: -0.1, head: -0.35, hFx: 18, hFy: -34, w: -1.6, hBx: -10, hBy: 26 }, k);
            }
          } else {
            const sh = Math.sin(u * 120) * 0.05 * (u < 0.85 ? 1 : 0);
            if (u < 0.4) {
              const k = easeOutCubic(u / 0.4);
              mix(gd, out, {}, { hy: -40, lean: 0.7 + sh, head: 0.5, hFx: 4, hFy: 34, hBx: 2, hBy: 34, fFx: 10, fBx: -8, fFy: -6, fBy: -4 }, k);
            } else if (u < 0.85) { // arching back as the crown tears free
              const k = easeInOutSine((u - 0.4) / 0.45);
              mix(gd, out, { hy: -40, lean: 0.7, head: 0.5, hFx: 4, hFy: 34, hBx: 2, hBy: 34, fFx: 10, fBx: -8 },
                { hy: -52, lean: -0.45 + sh, head: -0.6, hFx: -2, hFy: -30, w: -1.8, hBx: -14, hBy: -24, fFy: -10, fBy: -8 }, k);
            } else { // the roar
              const k = easeOutCubic((u - 0.85) / 0.15);
              mix(gd, out, { hy: -52, lean: -0.45, head: -0.6, hFx: -2, hFy: -30, hBx: -14, hBy: -24 },
                { hy: -46, lean: 0.35, head: 0.25, hFx: 30, hFy: 20, w: 0.6, hBx: 26, hBy: 24 }, k);
            }
          }
        }
      };
      f.script = cast;
      f.setState('scripted');
      f.floating = next === 2;
      g.combo.timer = 0;
    }

    /** Final defeat flourish (form III's KO goes through the normal path). */
    onFinalKO() {
      this.defeated = true;
      this.abort();
      this.game.hazards.clear();
      if (this.opp.timeLock > 0) this.opp.timeLock = 1;
      this.game.slowmo = 150;
      if (REP.Audio) REP.Audio.play('bossDefeat');
      if (this.game.effects) { this.game.effects.shatter(this.f.x, this.f.z, 120, '#ff2a44'); this.game.effects.screenFlash = 8; this.game.effects.screenFlashColor = '#ff2a44'; }
      REP.Renderer.realityBreak(0);
    }
  }

  /* ------------------------------------------------------------------
   * Abilities. Each returns the step list for one use.
   * ------------------------------------------------------------------ */
  const fx = (ctl) => ctl.game.effects;
  const summonCast = (wp, frames, poseTo, sfx) => ({ cast: {
    frames,
    onStart(f, ctl) {
      f.weapon = wp; f.spectral = 0;
      if (REP.Audio) REP.Audio.play(sfx || 'summon');
      if (fx(ctl)) fx(ctl).converge(f.x + f.facing * 26 * f.scale, f.z, 85 * f.scale, SPECTRAL);
    },
    onFrame(f, t) { f.spectral = clamp(t / (frames * 0.8), 0, 1); },
    pose(f, u, g, out) { return mix(g, out, {}, poseTo, easeOutCubic(Math.min(1, u * 1.4))); }
  } });
  const vanishCast = (frames) => ({ cast: {
    frames,
    onStart(f, ctl) { if (REP.Audio) REP.Audio.play('vanish'); if (fx(ctl)) fx(ctl).shatter(f.x + f.facing * 34 * f.scale, f.z, 80 * f.scale, SPECTRAL); },
    onFrame(f, t) { f.spectral = clamp(1 - t / frames, 0, 1); if (t >= frames) { f.weapon = FORMS[f.bossForm].weapon; } },
    onEnd(f) { f.weapon = FORMS[f.bossForm].weapon; f.spectral = 0; },
    pose(f, u, g, out) { return Pose.copy(g, out); }
  } });
  const closeIn = (range) => ({ cast: {
    frames: 18,
    onFrame(f, t) {
      const ctl = f.bossCtl, d = ctl.opp.x - f.x;
      if (Math.abs(d) > range * f.scale / REP.FIGURE_SCALE) f.vx = Math.sign(d) * 6.5;
      else { f.vx *= 0.5; if (t > 3) f.script.frames = t; }
    },
    pose(f, u, g, out) { return Anim.dashStyle(g, 1, u, 'glide', out); }
  } });

  const counterStance = (riposteDmg, heavy) => ({ cast: {
    frames: 36,
    onStart(f, ctl) {
      if (REP.Audio) REP.Audio.play('stance');
      f.counterArmed = (att, move, game) => {
        if (f.state !== 'scripted' || f.stateTime < 3 || f.stateTime > 32 || !move || att.state === 'thrown') return false;
        // the blow is turned aside and answered
        f.counterArmed = null;
        const dir = Math.sign(att.x - f.x) || f.facing;
        f.facing = dir;
        const dmg = Math.round(riposteDmg * Math.max(0.6, 1 - att.comboTaken * 0.1));
        att.hp = Math.max(0, att.hp - dmg);
        game.registerHit(f, att, dmg);
        att.move = null;
        if (att.hp <= 0) { att.dead = true; att.knockDown(dir * 8, 6); game.onKO(f, att); }
        else att.knockDown(dir * (heavy ? 9 : 7), heavy ? 6 : 4.5);
        game.hitstop = Math.max(game.hitstop, 13);
        att.hitShake = 10;
        game.popText(f, heavy ? 'IRON COUNTER' : 'STILL WATER', '#e8c26a', true);
        if (game.effects) { game.effects.counterFlash(att.x - dir * 10, att.z, 80); game.effects.impact(att.x - dir * 8, att.z, 80, dir, true, heavy ? CRIMSON : SPECTRAL); }
        REP.Renderer.addShake(heavy ? 10 : 6);
        if (REP.Audio) REP.Audio.play('parry');
        // a short riposte pose, then back to the fight
        f.script = { frames: 16, pose(fi, u, g, out) { return mix(g, out, {}, { hFx: 40, hFy: 6, w: 0, lean: 0.45, hx: 10, fFx: 24, hBx: 20, hBy: 10 }, easeOutCubic(Math.min(1, u * 3))); } };
        f.setState('scripted');
        return true;
      };
    },
    onFrame(f, t) {
      const ctl = f.bossCtl;
      if (t % 4 === 0 && fx(ctl)) fx(ctl).mist(f.x + f.facing * 14, f.z, 60 * f.scale, heavy ? CRIMSON : SPECTRAL);
    },
    onEnd(f) { f.counterArmed = null; },
    pose(f, u, g, out) {
      // a calm, open guard: readable as a trap
      return mix(g, out, {}, heavy ? { hy: -44, lean: -0.05, hFx: 18, hFy: 6, w: -0.6, hBx: 14, hBy: 4, fFx: 18, fBx: -20 } : { hy: -46, lean: -0.08, hFx: 16, hFy: -2, w: -1.2, hBx: 10, hBy: 14, head: -0.1 }, easeOutCubic(Math.min(1, u * 4)));
    }
  } });

  /** Lift off, hover; returns the cast. */
  const ascend = (frames, height, zoom) => ({ cast: {
    frames, float: true,
    onStart(f, ctl) {
      f.vy = 0;
      if (REP.Audio) REP.Audio.play('flight');
      if (fx(ctl)) fx(ctl).shockwave(f.x, f.z, 0.8);
      REP.Renderer.camOverride = { owner: 'ability', zoom: zoom || 0.88, ground: true };
    },
    onFrame(f, t) {
      const k = easeOutCubic(Math.min(1, t / frames));
      f.y = height * k; f.vy = 0;
      // drift towards the middle of the stage so bombs cover the player's side
      const ctl = f.bossCtl, mid = (ctl.opp.x + 700) / 2;
      f.vx = clamp((mid - f.x) * 0.04, -3, 3);
      f.facing = ctl.opp.x > f.x ? 1 : -1;
    },
    pose(f, u, g, out) { return flyPose(f, g, out, u); }
  } });
  function flyPose(f, g, out, u) {
    Pose.copy(g, out);
    const b = Math.sin(f.time * 4);
    out.hy = -54 + b * 2; out.lean = 0.05; out.head = 0.1;
    out.fFx = g.fFx * 0.4 + 4; out.fFy = -22 - b * 3; out.fBx = g.fBx * 0.4 - 4; out.fBy = -14 - b * 2;
    out.hFx = 26; out.hFy = -6 + b * 3; out.w = -0.6; out.hBx = -16; out.hBy = -2 - b * 3;
    return out;
  }
  const hover = (frames, onFrame) => ({ cast: {
    frames, float: true,
    onFrame(f, t) {
      f.vy = 0; f.vx *= 0.9;
      f.y = Math.max(40, f.y + Math.sin(f.time * 3) * 0.4);
      const ctl = f.bossCtl; f.facing = ctl.opp.x > f.x ? 1 : -1;
      if (onFrame) onFrame(f, t, ctl);
    },
    pose(f, u, g, out) { return flyPose(f, g, out, u); }
  } });
  /** Telegraphed dive onto the player's position, then a vulnerable landing. */
  const diveSteps = () => {
    let tx = 0, tz = 0, sx = 0, sy = 0;
    return [
      hover(22, (f, t, ctl) => {
        if (t === 1) {
          tx = clamp(ctl.opp.x, REP.ARENA.minX + 30, REP.ARENA.maxX - 30); tz = ctl.opp.z;
          ctl.game.hazards.marker({ x: tx, z: tz, life: 22 + 14, radius: 54 });
          if (REP.Audio) REP.Audio.play('bombWarn');
        }
      }),
      { cast: {
        frames: 14, float: true,
        onStart(f) { sx = f.x; sy = f.y; f.facing = tx > f.x ? 1 : -1; },
        onFrame(f, t) {
          const k = easeInOutSine(Math.min(1, t / 14));
          f.x = sx + (tx - sx) * k; f.z = f.z + (tz - f.z) * 0.3; f.y = sy * (1 - k * k); f.vy = 0; f.vx = 0;
          if (t === 14) {
            const ctl = f.bossCtl, g = ctl.game;
            f.y = 0;
            if (g.effects) { g.effects.shockwave(f.x, f.z, 1.6); g.effects.explosion(f.x, f.z, 54, true); }
            REP.Renderer.addShake(9);
            if (REP.Audio) REP.Audio.play('slam');
            g.hazards.blast(g, f, ctl.opp, f.x, f.z, 54, { damage: 78, knockback: 7, lift: 5, knockdown: true, blockable: true, heavy: true, guardDamage: 30, maxH: 60 });
          }
        },
        pose(f, u, g, out) { return mix(g, out, {}, { hy: -48, lean: 0.55, head: 0.3, hFx: 34, hFy: 30, w: 1.2, hBx: 28, hBy: 32, wB: 1.2, fFy: -14, fBy: -20 }, easeOutCubic(Math.min(1, u * 2))); }
      } },
      { cast: { // landing recovery: the punish window
        frames: 28,
        onStart() { if (REP.Renderer.camOverride && REP.Renderer.camOverride.owner === 'ability') REP.Renderer.camOverride = null; },
        pose(f, u, g, out) {
          return mix(g, out, { hy: -30, lean: 0.6, head: 0.3, hFx: 22, hFy: 40, w: 1.3, hBx: 16, hBy: 40, fFx: 20, fBx: -20 }, {}, 0) && Pose.blend(out, g, easeInOutSine(Math.max(0, (u - 0.5) / 0.5)), out);
        }
      } }
    ];
  };

  const ABILITIES = {
    /* ---------- Form I ---------- */
    bladeDance: { cool: 60 * 9, steps: (ctl) => {
      const C = compiled();
      return [
        summonCast(SWORD, 22, { hFx: 14, hFy: -4, w: -1.4, hBx: 4, hBy: 10, lean: -0.05 }),
        closeIn(70),
        { move: C.sword[0] }, { move: C.sword[1] }, { move: C.sword[2] },
        vanishCast(10)
      ];
    } },
    spearThrow: { cool: 60 * 7, steps: (ctl) => [
      summonCast(SPEAR, 28, { hFx: -10, hFy: -22, w: 0.05, hBx: 14, hBy: 18, lean: -0.18, hx: -4, fBx: -22 }, 'summon'),
      { cast: {
        frames: 20,
        onFrame(f, t) {
          if (t === 5) {
            const g = ctl.game;
            g.hazards.bolt({ look: 'spear', owner: f, target: ctl.opp, x: f.x + f.facing * 40 * f.scale, z: f.z, h: 78 * f.scale / REP.FIGURE_SCALE, vx: f.facing * 9.5, radius: 8, depth: 14, life: 160,
              onHit(game, t2, h) { Hazards().hit(game, f, t2, { x: h.x - h.vx * 4, damage: Math.round(88 * FORMS[ctl.form].dmg), knockback: 6, stun: 22, blockable: true, guardDamage: 22 }); } });
            f.weapon = FORMS[ctl.form].weapon; f.spectral = 0;
            if (REP.Audio) REP.Audio.play('throw');
          }
        },
        pose(f, u, g, out) {
          const k = u < 0.25 ? easeOutCubic(u / 0.25) : 1;
          return mix(g, out, { hFx: -10, hFy: -22, w: 0.05, hBx: 14, hBy: 18, lean: -0.18, hx: -4, fBx: -22 }, { hFx: 34, hFy: 2, w: 0.05, hBx: -10, hBy: 20, lean: 0.4, hx: 8, fFx: 22 }, k);
        }
      } }
    ] },
    soulReaver: { cool: 60 * 14, steps: (ctl) => [
      summonCast(BLADE, 34, { hy: -46, hFx: 2, hFy: -34, w: -1.6, lean: -0.1, hx: -4 }, 'summonBig'),
      { move: compiled().reaver },
      vanishCast(12)
    ] },
    stillWater: { cool: 60 * 8, steps: () => [counterStance(72, false)] },

    /* ---------- Form II ---------- */
    timeLock: { cool: 60 * 8, steps: (ctl) => [
      { cast: {
        frames: 44,
        onStart() { if (REP.Audio) REP.Audio.play('lockCharge'); },
        onFrame(f, t) {
          f.orbCharge = t / 44;
          if (t % 5 === 0 && fx(ctl)) fx(ctl).converge(f.x + f.facing * 40 * f.scale, f.z, 70 * f.scale, SPECTRAL);
        },
        pose(f, u, g, out) { return mix(g, out, {}, { hFx: -14, hFy: 8, w: 2.6, lean: -0.2, hx: -5, hBx: 18, hBy: 4, fFx: 18, fBx: -22 }, easeOutCubic(Math.min(1, u * 2))); }
      } },
      { cast: {
        frames: 22,
        onFrame(f, t) {
          if (t === 3) {
            f.orbCharge = 0;
            ctl.game.hazards.bolt({ look: 'orb', owner: f, target: ctl.opp, x: f.x + f.facing * 50 * f.scale, z: f.z, h: 58, vx: f.facing * 5.6, radius: 11, depth: 13, life: 200,
              onHit(game, t2) { ctl.timeLock(t2); } });
            if (REP.Audio) REP.Audio.play('lockFire');
          }
        },
        pose(f, u, g, out) { return mix(g, out, { hFx: -14, hFy: 8, w: 2.6, lean: -0.2, hx: -5 }, { hFx: 40, hFy: 8, w: 0, lean: 0.35, hx: 8, fFx: 22 }, easeOutCubic(Math.min(1, u * 4))); }
      } }
    ] },
    sweep: { cool: 60 * 4, steps: () => [{ move: compiled().sweep }] },
    quake: { cool: 60 * 6, steps: (ctl) => [{ cast: {
      frames: 34,
      onFrame(f, t) {
        if (t === 1 && REP.Audio) REP.Audio.play('heavyWindup');
        if (t === 16) {
          const g = ctl.game;
          if (g.effects) { g.effects.shockwave(f.x - 55, f.z, 1.2); g.effects.shockwave(f.x + 55, f.z, 1.2); }
          REP.Renderer.addShake(8);
          if (REP.Audio) REP.Audio.play('slam');
          g.hazards.blast(g, f, ctl.opp, f.x, f.z, 92, { damage: Math.round(70 * FORMS[ctl.form].dmg), knockback: 7, lift: 4, knockdown: true, blockable: true, heavy: true, guardDamage: 34, maxH: 40 });
        }
      },
      pose(f, u, g, out) {
        if (u < 0.45) return mix(g, out, {}, { hy: -52, fFx: 22, fFy: -30, lean: -0.15, hFx: 10, hFy: -24, w: -1.4 }, easeOutCubic(u / 0.45));
        return mix(g, out, { hy: -52, fFx: 22, fFy: -30, lean: -0.15, hFx: 10, hFy: -24, w: -1.4 }, { hy: -38, fFx: 24, fFy: 0, lean: 0.45, hFx: 30, hFy: 44, w: 1.4 }, easeOutCubic(Math.min(1, (u - 0.45) / 0.15)));
      }
    } }] },
    ironCounter: { cool: 60 * 9, steps: () => [counterStance(110, true)] },

    /* ---------- Form III ---------- */
    phantomStep: { cool: 60 * 6.5, steps: (ctl) => [
      { cast: { // the tell: flicker and smoke, then gone
        frames: 18,
        invuln: (t) => t >= 9,
        onStart(f) { if (REP.Audio) REP.Audio.play('teleport'); if (fx(ctl)) fx(ctl).smoke(f.x, f.z, f.scale); },
        onFrame(f, t) { f.alpha = t < 9 ? 0.55 + 0.45 * ((t >> 1) & 1) : Math.max(0, 1 - (t - 9) / 5); f.vx *= 0.5; },
        onEnd(f) {
          const o = ctl.opp, A = REP.ARENA, off = 64 * f.scale / REP.FIGURE_SCALE;
          let x = o.x - o.facing * off;                          // behind the player
          if (x < A.minX + 10 || x > A.maxX - 10) x = o.x + o.facing * (off + 20); // wall: in front instead
          f.x = clamp(x, A.minX, A.maxX); f.z = o.z; f.vx = 0;
          f.facing = o.x > f.x ? 1 : -1;
          f.prev.x = f.x; f.prev.z = f.z; // no interpolated streak across the stage
        },
        pose(f, u, g, out) { return mix(g, out, {}, { hy: -40, lean: 0.3, head: 0.2 }, easeOutCubic(u)); }
      } },
      { cast: { // reappear: visible before the strike so it can be answered
        frames: 14,
        invuln: (t) => t < 4,
        onStart(f) { if (fx(ctl)) fx(ctl).smoke(f.x, f.z, f.scale); if (REP.Audio) REP.Audio.play('appear'); },
        onFrame(f, t) { f.alpha = Math.min(1, t / 7); f.facing = ctl.opp.x > f.x ? 1 : -1; },
        onEnd(f) { f.alpha = 1; },
        pose(f, u, g, out) { return mix(g, out, { hy: -36, lean: 0.4, head: 0.2, hFx: -6, hFy: -12, w: -2 }, {}, 0) && Pose.blend(out, g, easeOutCubic(u), out); }
      } },
      { move: compiled().rend }
    ] },
    bombard: { cool: 60 * 16, steps: (ctl) => {
      const drops = [12, 34, 56, 78, 100];
      return [
        ascend(32, 160, 0.78),
        hover(126, (f, t, c) => {
          if (drops.includes(t)) {
            const o = c.opp, A = REP.ARENA;
            const lead = clamp(o.vx * 24, -60, 60);
            const tx = clamp(o.x + lead + rand(-26, 26), A.minX + 30, A.maxX - 30);
            const tz = clamp(o.z + rand(-10, 10), A.minZ, A.maxZ);
            c.game.hazards.bomb({ owner: f, target: o, x: tx, z: tz, x0: f.x + f.facing * 10, h0: f.y + 70, fuse: 62, radius: 44,
              hitOpts: { damage: Math.round(70 * FORMS[c.form].dmg), knockback: 6, lift: 5, knockdown: true, blockable: true, heavy: true, guardDamage: 26, maxH: 70 } });
            if (REP.Audio) REP.Audio.play('bombWarn');
          }
        })
      ].concat(diveSteps());
    } },
    flightStrike: { cool: 60 * 9, steps: () => [ascend(24, 120), hover(16)].concat(diveSteps()) }
  };
  const Hazards = () => REP.Hazards;

  /** Time Lock: no damage, exactly three seconds of no control. */
  BossController.prototype.timeLock = function (t) {
    const g = this.game;
    if (t.timeLock > 0 || t.dead) return;
    t.timeLock = 180;
    t.timeLockMax = 180;
    t.move = null;
    if (t.state === 'attack' || t.state === 'block' || t.state === 'walk' || t.state === 'dash' || t.state === 'blockstun') t.setState('idle');
    t.vx = 0; t.vz = 0;
    g.hitstop = Math.max(g.hitstop, 6);
    g.popText(t, 'TIME LOCK', SPECTRAL, true);
    if (g.effects) { g.effects.counterFlash(t.x, t.z, 80); g.effects.converge(t.x, t.z, 70, SPECTRAL); }
    if (REP.Audio) REP.Audio.play('lockHit');
  };

  /* ------------------------------------------------------------------
   * Boss AI: the normal AI (same perception rules), retuned per form.
   * ------------------------------------------------------------------ */
  class BossAI extends REP.AI {
    constructor(self, opp, opts, ctl) {
      super(self, opp, opts);
      this.ctl = ctl;
      this.baseDiff = this.diff;
      this.abilityT = 90;
    }
    setForm(i) {
      const F = FORMS[i], b = this.baseDiff;
      this.diff = Object.assign({}, b, F.ai, {
        reaction: F.ai.reaction ? Math.min(b.reaction, F.ai.reaction) : Math.max(6, b.reaction - 2),
        think: [Math.max(8, b.think[0] - 2), Math.max(14, b.think[1] - 4)],
        block: Math.max(b.block * 0.6, F.ai.block * (0.85 + 0.15 * b.block / 0.7)),
        hp: b.hp
      });
      this.pers = Object.assign({}, REP.AI.PERSONALITY[F.pers]);
      if (i === 2) this.pers.block = 1.15;
      this.abilityT = 80;
      this.presses.length = 0;
      this.blockUntil = 0;
    }
    think(game) {
      const me = this.self, out = this.out;
      if (this.ctl.busy || me.dead) {
        this.frame++;
        this.observe();
        this.presses.length = 0;
        out.mx = out.mz = 0; out.jump = false; out.dash = 0; out.dodge = 0; out.crouch = false; out.block = false;
        this.blockUntil = 0; this.crouchUntil = 0; this.antiAirUntil = 0;
        return;
      }
      super.think(game);
      if (this.ctl.guardDown > 0) { out.block = false; this.blockUntil = 0; }
      if (--this.abilityT <= 0) {
        this.abilityT = Math.round(rand(16, 30));
        const Pv = this.perceived();
        if (Pv && me.canAct && !out.block) this.ctl.choose(Pv);
      }
    }
  }

  REP.Boss = { FORMS, BossController, BossAI, ABILITIES, drawExtra, compiled };
})();
