/* REPERCUSSION — movesets: the animated fighting styles.
 *
 * A moveset is a weapon-independent style of fighting. Each move is authored
 * as three key poses (partial overrides of the guard pose, see animations.js):
 *   wind    the peak of the wind-up, just before the weapon travels
 *   strike  reached the instant the hitbox turns on, held while it is active
 *   follow  the follow-through during recovery
 * Frame data: startup / active / recovery (60 fps). Hitboxes are in body
 * units relative to the fighter's feet (x0..x1 forward, y0..y1 up, depth = z).
 * Weapons pick a moveset and scale it with their own stats (weapons.js).
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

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


  /* Spear / polearms: longest reach, jabs and a low sweep. */
  const SPEAR_SET = {
    guard_pose: { hx: -2, hy: -48, lean: 0.1, hFx: 18, hFy: 22, w: -0.15, fFx: 15, fBx: -17 },
    trail: { style: 'arc', width: 0.8 }, victory: 'raise',
    light: [
      { name: 'Quick Jab', startup: 6, active: 3, recovery: 10, damage: 44, knockback: 3, stun: 16,
        hitbox: { x0: 24, x1: 100, y0: 60, y1: 108, depth: 16 },
        wind: { hFx: 4, hFy: 22, w: -0.1, hx: -4, lean: 0 },
        strike: { hFx: 36, hFy: 16, w: -0.08, hx: 8, lean: 0.25, fFx: 20 } },
      { name: 'Second Jab', startup: 6, active: 3, recovery: 11, damage: 46, knockback: 3.4, stun: 17,
        hitbox: { x0: 24, x1: 100, y0: 70, y1: 118, depth: 16 },
        wind: { hFx: 6, hFy: 14, w: -0.25, hx: -3 },
        strike: { hFx: 36, hFy: 8, w: -0.22, hx: 9, lean: 0.3, fFx: 22 } },
      { name: 'Sweeping Arc', startup: 9, active: 4, recovery: 16, damage: 60, knockback: 6, stun: 22,
        hitbox: { x0: 10, x1: 96, y0: 0, y1: 80, depth: 22 },
        wind: { hFx: -6, hFy: 8, w: -2.6, lean: -0.1, hx: -4 },
        strike: { hFx: 28, hFy: 30, w: 0.55, lean: 0.35, hx: 6, hy: -44, fFx: 22 },
        follow: { hFx: 22, hFy: 32, w: 0.9, lean: 0.3, hy: -44 } }
    ],
    heavy: { name: 'Impaling Lunge', startup: 16, active: 5, recovery: 24, damage: 140, knockback: 10, lift: 4, knockdown: true,
      stun: 30, blockstun: 18, guardDamage: 45, lunge: 8, cooldown: 32,
      hitbox: { x0: 14, x1: 112, y0: 50, y1: 110, depth: 18 },
      wind: { hFx: -8, hFy: 22, w: 0, hx: -8, lean: -0.15, fFx: 10 },
      strike: { hFx: 40, hFy: 16, w: 0, hx: 14, lean: 0.5, fFx: 32, fBx: -26, hy: -44 },
      follow: { hFx: 38, hFy: 18, w: 0.05, hx: 12, lean: 0.45, fFx: 30, fBx: -24 } },
    air: { name: 'Skewer Drop', startup: 5, active: 7, recovery: 10, damage: 56, knockback: 3, stun: 18,
      hitbox: { x0: 10, x1: 80, y0: -30, y1: 70, depth: 20 },
      wind: { hFx: 6, hFy: -16, w: -1.0 },
      strike: { hFx: 26, hFy: 24, w: 0.95 } }
  };

  /* Rapier: needle-fast thrusts, the fencer's off hand held high. */
  const RAPIER_SET = {
    guard_pose: { hx: -2, hy: -49, lean: 0.06, hFx: 22, hFy: 16, w: -0.12, fFx: 17, fBx: -19, hBx: -14, hBy: -4, wB: 1.2 },
    trail: { style: 'arc', width: 0.6 }, victory: 'sheathe',
    light: [
      { name: 'Feint', startup: 4, active: 2, recovery: 8, damage: 34, knockback: 2, stun: 15,
        hitbox: { x0: 12, x1: 84, y0: 64, y1: 112, depth: 14 },
        wind: { hFx: 10, hFy: 20, w: -0.1, hx: -2 },
        strike: { hFx: 38, hFy: 14, w: -0.05, hx: 6, lean: 0.2, fFx: 22 } },
      { name: 'Riposte', startup: 4, active: 2, recovery: 9, damage: 36, knockback: 2.2, stun: 16,
        hitbox: { x0: 12, x1: 84, y0: 50, y1: 104, depth: 14 },
        wind: { hFx: 14, hFy: 8, w: -0.6 },
        strike: { hFx: 38, hFy: 22, w: 0.15, hx: 7, lean: 0.25, fFx: 24 } },
      { name: 'Fleche', startup: 6, active: 3, recovery: 14, damage: 50, knockback: 6, stun: 20, lunge: 7,
        hitbox: { x0: 12, x1: 92, y0: 58, y1: 110, depth: 14 },
        wind: { hFx: 6, hFy: 18, w: -0.05, hx: -6, lean: -0.05 },
        strike: { hFx: 42, hFy: 12, w: -0.04, hx: 16, lean: 0.5, fFx: 34, fBx: -30, hy: -42 } }
    ],
    heavy: { name: 'Thousand Needles', startup: 12, active: 7, recovery: 20, damage: 120, knockback: 8, lift: 3, knockdown: true,
      stun: 28, blockstun: 16, guardDamage: 40, lunge: 8, cooldown: 28,
      hitbox: { x0: 10, x1: 96, y0: 50, y1: 112, depth: 16 },
      wind: { hFx: 2, hFy: 16, w: -0.4, hx: -8, lean: -0.12, hy: -44 },
      strike: { hFx: 42, hFy: 10, w: -0.08, hx: 16, lean: 0.5, fFx: 34, fBx: -28, hy: -42 },
      follow: { hFx: 30, hFy: 20, w: 0.3, hx: 10, lean: 0.3 } },
    air: { name: 'Stoop', startup: 4, active: 6, recovery: 8, damage: 40, knockback: 2, stun: 16,
      hitbox: { x0: 6, x1: 76, y0: -20, y1: 80, depth: 16 },
      wind: { hFx: 10, hFy: -10, w: -0.8 },
      strike: { hFx: 30, hFy: 22, w: 0.7 } }
  };

  /* Dual blades: a four-hit flurry, short reach, a spinning heavy. */
  const DUAL_SET = {
    guard_pose: { hx: 0, hy: -44, lean: 0.22, hFx: 16, hFy: 16, w: 0.3, hBx: 8, hBy: 14, wB: 0.15, fFx: 15, fBx: -16 },
    trail: { style: 'arc', width: 0.7 }, victory: 'raise',
    light: [
      { name: 'Slash', startup: 4, active: 2, recovery: 7, damage: 30, knockback: 1.8, stun: 15,
        hitbox: { x0: 4, x1: 54, y0: 40, y1: 116, depth: 20 },
        wind: { hFx: 2, hFy: 2, w: -2.2 },
        strike: { hFx: 30, hFy: 20, w: 0.6, lean: 0.3, hx: 4 } },
      { name: 'Cross', startup: 4, active: 2, recovery: 7, damage: 30, knockback: 1.8, stun: 15,
        hitbox: { x0: 4, x1: 54, y0: 40, y1: 116, depth: 20 },
        wind: { hBx: -4, hBy: 0, wB: -2.2 },
        strike: { hBx: 28, hBy: 18, wB: 0.7, lean: 0.3, hx: 5 } },
      { name: 'Rising Fangs', startup: 4, active: 2, recovery: 8, damage: 32, knockback: 2, stun: 16,
        hitbox: { x0: 4, x1: 54, y0: 50, y1: 128, depth: 20 },
        wind: { hFx: 14, hFy: 30, w: 1.2, hBx: 10, hBy: 30, wB: 1.2 },
        strike: { hFx: 24, hFy: -10, w: -1.3, hBx: 20, hBy: -6, wB: -1.1, hx: 5 } },
      { name: 'Twin Fang', startup: 6, active: 3, recovery: 14, damage: 48, knockback: 6.5, stun: 22, lunge: 4,
        hitbox: { x0: 4, x1: 62, y0: 40, y1: 116, depth: 20 },
        wind: { hFx: 0, hFy: 10, w: -0.4, hBx: -6, hBy: 12, wB: -0.4, lean: 0.05 },
        strike: { hFx: 34, hFy: 14, w: 0, hBx: 32, hBy: 18, wB: 0.1, lean: 0.45, hx: 10, fFx: 26 } }
    ],
    heavy: { name: 'Whirlwind', startup: 12, active: 9, recovery: 20, damage: 112, knockback: 8, lift: 4, knockdown: true,
      stun: 26, blockstun: 16, guardDamage: 36, lunge: 4, cooldown: 30,
      hitbox: { x0: -40, x1: 66, y0: 20, y1: 116, depth: 26 },
      wind: { hy: -38, hFx: -10, hFy: 20, w: 2.6, hBx: -16, hBy: 22, wB: 2.8, lean: 0.4 },
      strike: { hy: -40, hFx: 32, hFy: 10, w: 0.2, hBx: -28, hBy: 8, wB: 3.0, lean: 0.1, hx: 6 },
      follow: { hy: -42, hFx: -20, hFy: 12, w: 2.9, hBx: 30, hBy: 10, wB: 0.1, lean: 0.15 } },
    air: { name: 'Diving Fangs', startup: 4, active: 6, recovery: 8, damage: 42, knockback: 3, stun: 18,
      hitbox: { x0: 0, x1: 56, y0: -20, y1: 90, depth: 22 },
      wind: { hFx: 4, hFy: -18, w: -1.8, hBx: 0, hBy: -16, wB: -1.8 },
      strike: { hFx: 26, hFy: 28, w: 1.1, hBx: 22, hBy: 30, wB: 1.2 } }
  };

  /* Fists (gauntlets, tonfa): jab, cross, hook and a launching uppercut. */
  const FIST_SET = {
    guard_pose: { hx: 0, hy: -46, lean: 0.14, hFx: 18, hFy: 6, w: -0.5, hBx: 12, hBy: 8, wB: -0.5, fFx: 14, fBx: -15 },
    trail: { style: 'smear', width: 1.2 }, victory: 'raise',
    light: [
      { name: 'Jab', startup: 4, active: 2, recovery: 7, damage: 32, knockback: 2, stun: 15, trail: false,
        hitbox: { x0: 4, x1: 48, y0: 70, y1: 120, depth: 18 },
        wind: { hFx: 10, hFy: 8, w: -0.4 },
        strike: { hFx: 34, hFy: 4, w: 0, lean: 0.22, hx: 4 } },
      { name: 'Cross', startup: 5, active: 2, recovery: 8, damage: 36, knockback: 2.4, stun: 16, trail: false,
        hitbox: { x0: 4, x1: 50, y0: 70, y1: 120, depth: 18 },
        wind: { hBx: 4, hBy: 8, wB: -0.4, lean: 0.05 },
        strike: { hBx: 34, hBy: 4, wB: 0, lean: 0.34, hx: 7, fFx: 20 } },
      { name: 'Hook', startup: 6, active: 3, recovery: 12, damage: 50, knockback: 5.5, stun: 21,
        hitbox: { x0: 0, x1: 52, y0: 60, y1: 124, depth: 22 },
        wind: { hFx: 2, hFy: -2, w: -1.8, lean: 0.05, hx: -2 },
        strike: { hFx: 28, hFy: 2, w: 0.5, lean: 0.38, hx: 7, fFx: 20 } }
    ],
    heavy: { name: 'Skybreaker Uppercut', startup: 12, active: 4, recovery: 22, damage: 135, knockback: 4, lift: 10, knockdown: true,
      stun: 30, blockstun: 16, guardDamage: 50, cooldown: 30,
      hitbox: { x0: 0, x1: 54, y0: 40, y1: 140, depth: 20 },
      wind: { hy: -34, hFx: 6, hFy: 32, w: -1.2, lean: 0.35, hx: -2 },
      strike: { hy: -54, hFx: 22, hFy: -36, w: -1.5, lean: -0.1, hx: 7, fFx: 16, fBy: -4 },
      follow: { hy: -52, hFx: 18, hFy: -32, w: -1.5, lean: -0.05 } },
    air: { name: 'Hammer Fist', startup: 5, active: 6, recovery: 9, damage: 44, knockback: 3, stun: 18,
      hitbox: { x0: 0, x1: 50, y0: -20, y1: 90, depth: 20 },
      wind: { hFx: 4, hFy: -30, w: -1.6, hBx: 2, hBy: -28, wB: -1.6 },
      strike: { hFx: 24, hFy: 26, w: 1.2, hBx: 22, hBy: 26, wB: 1.2 } }
  };

  /* Greatsword: wide, heavy cleaves. */
  const GREATSWORD_SET = {
    guard_pose: { hx: 0, hy: -48, lean: 0.06, hFx: 12, hFy: 26, w: -1.0, fFx: 14, fBx: -16 },
    trail: { style: 'smear', width: 1.4 }, victory: 'rest',
    light: [
      { name: 'Cleave', startup: 9, active: 4, recovery: 14, damage: 68, knockback: 5, stun: 21,
        hitbox: { x0: 6, x1: 90, y0: 30, y1: 124, depth: 24 },
        wind: { hFx: -6, hFy: 4, w: -2.7, lean: -0.1, hx: -4 },
        strike: { hFx: 30, hFy: 18, w: 0.3, lean: 0.3, hx: 8, fFx: 22 },
        follow: { hFx: 20, hFy: 28, w: 1.1, lean: 0.25, hx: 6 } },
      { name: 'Reverse Cleave', startup: 10, active: 4, recovery: 17, damage: 76, knockback: 7, stun: 23,
        hitbox: { x0: 6, x1: 90, y0: 40, y1: 132, depth: 24 },
        wind: { hFx: 18, hFy: 30, w: 1.3, lean: 0.3, hx: 5 },
        strike: { hFx: 26, hFy: -4, w: -1.4, lean: 0.12, hx: 8 },
        follow: { hFx: 12, hFy: -12, w: -2.2, hx: 6 } }
    ],
    heavy: { name: 'Executioner', startup: 20, active: 6, recovery: 28, damage: 172, knockback: 10, lift: 5, knockdown: true,
      stun: 32, blockstun: 20, guardDamage: 70, cooldown: 36, hitstop: 11, shake: 11,
      hitbox: { x0: 10, x1: 96, y0: 0, y1: 120, depth: 30 },
      wind: { hFx: -2, hFy: -30, w: -2.3, lean: -0.28, hy: -52, hx: -6 },
      strike: { hFx: 32, hFy: 28, w: 0.75, lean: 0.55, hy: -40, hx: 10, fFx: 26, fBx: -22 },
      follow: { hFx: 30, hFy: 32, w: 0.9, lean: 0.5, hy: -40, hx: 10, fFx: 26, fBx: -22 } },
    air: { name: 'Plunging Cleave', startup: 7, active: 8, recovery: 12, damage: 74, knockback: 4, stun: 22,
      hitbox: { x0: 0, x1: 76, y0: -24, y1: 90, depth: 24 },
      wind: { hFx: 0, hFy: -28, w: -2.2 },
      strike: { hFx: 28, hFy: 30, w: 0.95 } }
  };

  /* Chain weapons (flail, whip, kusarigama): long lashes with a dead zone up close. */
  const CHAIN_SET = {
    guard_pose: { hx: -2, hy: -48, lean: 0.08, hFx: 12, hFy: 22, w: 1.15, fFx: 14, fBx: -16, hBx: 4, hBy: 26, wB: 1.2 },
    trail: { style: 'arc', width: 0.7 }, victory: 'raise', chain: true,
    light: [
      { name: 'Lash', startup: 8, active: 4, recovery: 12, damage: 46, knockback: 3.5, stun: 18,
        hitbox: { x0: 30, x1: 116, y0: 40, y1: 112, depth: 18 },
        wind: { hFx: -2, hFy: -8, w: -2.4, lean: -0.05 },
        strike: { hFx: 32, hFy: 10, w: 0.05, lean: 0.25, hx: 5 },
        follow: { hFx: 24, hFy: 20, w: 0.8 } },
      { name: 'Backlash', startup: 9, active: 4, recovery: 14, damage: 50, knockback: 5, stun: 20,
        hitbox: { x0: 30, x1: 116, y0: 50, y1: 124, depth: 18 },
        wind: { hFx: 24, hFy: 26, w: 1.2, lean: 0.2 },
        strike: { hFx: 28, hFy: -8, w: -0.35, lean: 0.15, hx: 5 },
        follow: { hFx: 14, hFy: -16, w: -1.6 } }
    ],
    heavy: { name: 'Orbit', startup: 16, active: 8, recovery: 22, damage: 122, knockback: 9, lift: 4, knockdown: true,
      stun: 28, blockstun: 18, guardDamage: 44, cooldown: 32,
      hitbox: { x0: -50, x1: 124, y0: 30, y1: 130, depth: 30 },
      wind: { hFx: 0, hFy: -36, w: -1.57, hy: -50, lean: -0.1 },
      strike: { hFx: 32, hFy: -8, w: 0.08, lean: 0.22, hx: 6 },
      follow: { hFx: -10, hFy: -24, w: 3.0, lean: 0.05 } },
    air: { name: 'Falling Chain', startup: 6, active: 7, recovery: 10, damage: 48, knockback: 3, stun: 18,
      hitbox: { x0: 10, x1: 96, y0: -40, y1: 70, depth: 20 },
      wind: { hFx: 4, hFy: -24, w: -1.4 },
      strike: { hFx: 26, hFy: 20, w: 0.9 } }
  };

  /* Scythe: huge reaping arcs. */
  const SCYTHE_SET = {
    guard_pose: { hx: -2, hy: -48, lean: 0.08, hFx: 14, hFy: 18, w: -1.2, fFx: 14, fBx: -17 },
    trail: { style: 'smear', width: 1.2 }, victory: 'rest',
    light: [
      { name: 'Reap', startup: 9, active: 4, recovery: 13, damage: 60, knockback: 4.5, stun: 20,
        hitbox: { x0: 10, x1: 102, y0: 20, y1: 124, depth: 22 },
        wind: { hFx: -6, hFy: 2, w: -2.6, lean: -0.08 },
        strike: { hFx: 30, hFy: 18, w: 0.4, lean: 0.3, hx: 6, fFx: 22 },
        follow: { hFx: 22, hFy: 26, w: 1.0, lean: 0.25 } },
      { name: 'Return Reap', startup: 10, active: 4, recovery: 15, damage: 64, knockback: 6, stun: 22,
        hitbox: { x0: 10, x1: 102, y0: 30, y1: 132, depth: 22 },
        wind: { hFx: 20, hFy: 30, w: 1.4, lean: 0.25 },
        strike: { hFx: 24, hFy: -6, w: -1.3, lean: 0.12, hx: 6 } }
    ],
    heavy: { name: 'The Harvest', startup: 18, active: 7, recovery: 26, damage: 158, knockback: 9, lift: 5, knockdown: true,
      stun: 30, blockstun: 18, guardDamage: 55, cooldown: 34,
      hitbox: { x0: -36, x1: 112, y0: 10, y1: 130, depth: 30 },
      wind: { hFx: -10, hFy: -20, w: -2.8, lean: -0.3, hy: -50 },
      strike: { hFx: 34, hFy: 24, w: 0.6, lean: 0.5, hx: 10, fFx: 26, hy: -42 },
      follow: { hFx: 28, hFy: 30, w: 1.2, lean: 0.4, hy: -42 } },
    air: { name: 'Grave Drop', startup: 6, active: 8, recovery: 12, damage: 64, knockback: 4, stun: 20,
      hitbox: { x0: 0, x1: 84, y0: -30, y1: 90, depth: 24 },
      wind: { hFx: 0, hFy: -26, w: -2.2 },
      strike: { hFx: 28, hFy: 28, w: 0.9 } }
  };

  /* Axe / cleaver: brutal chops, a three-hit chain. */
  const AXE_SET = {
    guard_pose: { hx: 0, hy: -48, lean: 0.1, hFx: 12, hFy: 20, w: -1.1, fFx: 14, fBx: -16 },
    trail: { style: 'arc', width: 1.1 }, victory: 'raise',
    light: [
      { name: 'Chop', startup: 7, active: 3, recovery: 12, damage: 56, knockback: 3.5, stun: 19,
        hitbox: { x0: 6, x1: 68, y0: 30, y1: 124, depth: 20 },
        wind: { hFx: 2, hFy: -14, w: -2.2, lean: -0.05 },
        strike: { hFx: 28, hFy: 22, w: 0.7, lean: 0.3, hx: 6, fFx: 20 } },
      { name: 'Hack', startup: 8, active: 3, recovery: 13, damage: 60, knockback: 4, stun: 20,
        hitbox: { x0: 6, x1: 68, y0: 40, y1: 124, depth: 20 },
        wind: { hFx: 22, hFy: 28, w: 1.2, lean: 0.25 },
        strike: { hFx: 26, hFy: 0, w: -0.6, lean: 0.15, hx: 6 } },
      { name: 'Splitting Blow', startup: 10, active: 4, recovery: 17, damage: 78, knockback: 6.5, stun: 23,
        hitbox: { x0: 6, x1: 74, y0: 10, y1: 130, depth: 22 },
        wind: { hFx: 0, hFy: -30, w: -1.8, lean: -0.2, hy: -52 },
        strike: { hFx: 30, hFy: 26, w: 0.9, lean: 0.42, hx: 8, fFx: 24, hy: -44 } }
    ],
    heavy: { name: 'Berserk Cleave', startup: 16, active: 5, recovery: 24, damage: 158, knockback: 9.5, lift: 5, knockdown: true,
      stun: 30, blockstun: 18, guardDamage: 60, lunge: 5, cooldown: 32,
      hitbox: { x0: 6, x1: 82, y0: 10, y1: 130, depth: 24 },
      wind: { hFx: -6, hFy: -26, w: -2.6, lean: -0.3, hy: -52, hx: -5 },
      strike: { hFx: 32, hFy: 26, w: 0.85, lean: 0.55, hy: -40, hx: 12, fFx: 28, fBx: -22 },
      follow: { hFx: 30, hFy: 30, w: 1.0, lean: 0.5, hy: -40, hx: 10 } },
    air: { name: 'Headsman Drop', startup: 6, active: 7, recovery: 11, damage: 64, knockback: 4, stun: 20,
      hitbox: { x0: 0, x1: 66, y0: -24, y1: 90, depth: 22 },
      wind: { hFx: 0, hFy: -28, w: -2.0 },
      strike: { hFx: 26, hFy: 28, w: 1.0 } }
  };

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
    }),
    spear: SPEAR_SET,
    rapier: RAPIER_SET,
    dual: DUAL_SET,
    fist: FIST_SET,
    greatsword: GREATSWORD_SET,
    chain: CHAIN_SET,
    scythe: SCYTHE_SET,
    axe: AXE_SET
  };

  REP.MOVESETS = MOVESETS;
})();
