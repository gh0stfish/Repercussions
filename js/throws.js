/* REPERCUSSION — throws: every fighter grabs in their own way.
 *
 * A throw is authored as keyframes over its whole length (k = 0..1):
 *   pose    attacker pose keys (partial poses over the guard, spline-sampled)
 *   path    where the victim is held: ox forward, oy height (figure units),
 *           rot body rotation (radians, positive tips them toward the thrower)
 *   hits    moments that deal damage: share of the throw's damage, and the
 *           last one releases the victim with a knockback (vx forward, vy up)
 * Each martial art picks one; a character may override with def.throwStyle.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const smooth = (t) => t * t * (3 - 2 * t);

  const T = {
    /** Lift over the shoulder and slam down in front (hammers, polearms). */
    overhead: {
      name: 'Overhead Slam', frames: 46,
      pose: [
        { t: 0, p: { hFx: 30, hFy: 8, hBx: 26, hBy: 10, lean: 0.25, w: 1.5 } },
        { t: 0.45, p: { hFx: 8, hFy: -34, hBx: 4, hBy: -32, lean: -0.35, w: 1.5 } },
        { t: 0.72, p: { hFx: -10, hFy: 30, hBx: -14, hBy: 28, lean: 0.65, hy: -40, w: 1.5 } },
        { t: 1, p: { hFx: -16, hFy: 34, hBx: -20, hBy: 30, lean: 0.35, w: 1.5 } }
      ],
      path: [{ t: 0, ox: 30, oy: 10, rot: 0 }, { t: 0.45, ox: 6, oy: 90, rot: 1.7 }, { t: 0.72, ox: 52, oy: 0, rot: 2.7 }],
      hits: [{ t: 0.72, share: 1, vx: 5, vy: 3.5, fx: 'slam' }]
    },
    /** German suplex: clasp, arch back, drive them into the floor behind. */
    suplex: {
      name: 'Suplex', frames: 52,
      pose: [
        { t: 0, p: { hFx: 26, hFy: 10, hBx: 24, hBy: 12, lean: 0.3 } },
        { t: 0.3, p: { hFx: 14, hFy: 8, hBx: 12, hBy: 10, lean: 0.1, hy: -44 } },
        { t: 0.62, p: { hFx: -18, hFy: -36, hBx: -20, hBy: -34, lean: -1.0, head: -0.6, hy: -38, fFx: 18 } },
        { t: 0.74, p: { hFx: -26, hFy: -20, hBx: -28, hBy: -18, lean: -1.2, head: -0.7, hy: -32, fFx: 20 } },
        { t: 1, p: { lean: -0.1 } }
      ],
      path: [{ t: 0, ox: 24, oy: 6, rot: 0 }, { t: 0.32, ox: 12, oy: 34, rot: -0.5 }, { t: 0.6, ox: -16, oy: 72, rot: -2.0 }, { t: 0.74, ox: -38, oy: 6, rot: -3.0 }],
      hits: [{ t: 0.74, share: 1, vx: -3, vy: 2.5, fx: 'slam' }]
    },
    /** Hip toss (o-goshi): turn in, load them over the hip, throw them flat. */
    hip: {
      name: 'Hip Toss', frames: 42,
      pose: [
        { t: 0, p: { hFx: 28, hFy: 6, hBx: 24, hBy: 8, lean: 0.3 } },
        { t: 0.3, p: { hFx: 14, hFy: 18, hBx: 10, hBy: 22, lean: 0.55, hx: 8, hy: -42 } },
        { t: 0.55, p: { hFx: 24, hFy: 34, hBx: 18, hBy: 36, lean: 0.95, hx: 8, hy: -38, head: 0.3 } },
        { t: 0.66, p: { hFx: 30, hFy: 38, hBx: 22, hBy: 38, lean: 0.85, hx: 6, hy: -40 } },
        { t: 1, p: { lean: 0.2 } }
      ],
      path: [{ t: 0, ox: 26, oy: 6, rot: 0 }, { t: 0.3, ox: 14, oy: 30, rot: 0.7 }, { t: 0.5, ox: 22, oy: 58, rot: 1.8 }, { t: 0.66, ox: 42, oy: 4, rot: 2.9 }],
      hits: [{ t: 0.66, share: 1, vx: 3.5, vy: 2.5, fx: 'slam' }]
    },
    /** Muay Thai clinch: hands behind the head, three knees, then a teep. */
    knees: {
      name: 'Clinch Knees', frames: 66,
      pose: [
        { t: 0, p: { hFx: 26, hFy: -6, hBx: 24, hBy: -4, lean: 0.25 } },
        { t: 0.14, p: { hFx: 22, hFy: -8, hBx: 20, hBy: -6, lean: 0.3, fBx: 4, fBy: 0 } },
        { t: 0.24, p: { hFx: 20, hFy: 0, hBx: 18, hBy: 2, lean: 0.15, fBx: 20, fBy: -42 } },
        { t: 0.34, p: { hFx: 22, hFy: -8, hBx: 20, hBy: -6, lean: 0.3, fBx: 0, fBy: 0 } },
        { t: 0.44, p: { hFx: 20, hFy: 0, hBx: 18, hBy: 2, lean: 0.15, fFx: 22, fFy: -42 } },
        { t: 0.54, p: { hFx: 22, hFy: -8, hBx: 20, hBy: -6, lean: 0.3, fFx: 10, fFy: 0 } },
        { t: 0.64, p: { hFx: 20, hFy: 2, hBx: 18, hBy: 4, lean: 0.1, fBx: 22, fBy: -46 } },
        { t: 0.72, p: { hFx: 4, hFy: 18, hBx: 0, hBy: 20, lean: -0.1, fBx: 4, fBy: 0 } },
        { t: 0.82, p: { hFx: 4, hFy: 14, hBx: 0, hBy: 16, lean: -0.3, fFx: 46, fFy: -42 } },
        { t: 1, p: {} }
      ],
      path: [{ t: 0, ox: 28, oy: 0, rot: 0 }, { t: 0.24, ox: 28, oy: 6, rot: 0.3 }, { t: 0.34, ox: 28, oy: 0, rot: 0.1 }, { t: 0.44, ox: 28, oy: 6, rot: 0.3 }, { t: 0.54, ox: 28, oy: 0, rot: 0.1 }, { t: 0.64, ox: 28, oy: 8, rot: 0.35 }, { t: 0.74, ox: 30, oy: 0, rot: 0.1 }, { t: 0.82, ox: 40, oy: 2, rot: -0.3 }],
      hits: [
        { t: 0.24, share: 0.2, fx: 'knee' }, { t: 0.44, share: 0.2, fx: 'knee' }, { t: 0.64, share: 0.25, fx: 'knee' },
        { t: 0.82, share: 0.35, vx: 7, vy: 2.5, fx: 'kick' }
      ]
    },
    /** Brawler: grab the collar, two headbutts, shove them away. */
    headbutt: {
      name: 'Headbutts', frames: 54,
      pose: [
        { t: 0, p: { hFx: 24, hFy: 2, hBx: 22, hBy: 4, lean: 0.2 } },
        { t: 0.24, p: { hFx: 20, hFy: 4, hBx: 18, hBy: 6, lean: -0.3, head: -0.5 } },
        { t: 0.34, p: { hFx: 22, hFy: 2, hBx: 20, hBy: 4, lean: 0.55, head: 0.6 } },
        { t: 0.48, p: { hFx: 20, hFy: 4, hBx: 18, hBy: 6, lean: -0.35, head: -0.55 } },
        { t: 0.58, p: { hFx: 22, hFy: 2, hBx: 20, hBy: 4, lean: 0.6, head: 0.65 } },
        { t: 0.7, p: { hFx: 18, hFy: 6, hBx: 16, hBy: 8, lean: 0.1, head: 0 } },
        { t: 0.8, p: { hFx: 40, hFy: 0, hBx: 38, hBy: 2, lean: 0.45 } },
        { t: 1, p: {} }
      ],
      path: [{ t: 0, ox: 28, oy: 0, rot: 0 }, { t: 0.3, ox: 28, oy: 0, rot: 0 }, { t: 0.36, ox: 30, oy: 0, rot: -0.35 }, { t: 0.5, ox: 28, oy: 0, rot: 0 }, { t: 0.6, ox: 30, oy: 0, rot: -0.4 }, { t: 0.72, ox: 28, oy: 0, rot: -0.1 }, { t: 0.8, ox: 42, oy: 0, rot: -0.4 }],
      hits: [{ t: 0.34, share: 0.3, fx: 'head' }, { t: 0.58, share: 0.35, fx: 'head' }, { t: 0.8, share: 0.35, vx: 7, vy: 2, fx: 'shove' }]
    },
    /** Leg reap (osoto-gari): step through, sweep their leg, drive them down. */
    sweep: {
      name: 'Leg Reap', frames: 40,
      pose: [
        { t: 0, p: { hFx: 28, hFy: 0, hBx: 24, hBy: 6, lean: 0.25 } },
        { t: 0.28, p: { hFx: 26, hFy: 2, hBx: 22, hBy: 8, lean: 0.4, fFx: 20, hx: 6 } },
        { t: 0.45, p: { hFx: 30, hFy: 16, hBx: 26, hBy: 18, lean: 0.75, fBx: 36, fBy: -30, hx: 8 } },
        { t: 0.6, p: { hFx: 34, hFy: 36, hBx: 30, hBy: 38, lean: 0.9, fBx: -10, fBy: -24, hx: 8, hy: -40 } },
        { t: 1, p: { lean: 0.2 } }
      ],
      path: [{ t: 0, ox: 30, oy: 0, rot: 0 }, { t: 0.3, ox: 30, oy: 0, rot: -0.2 }, { t: 0.45, ox: 32, oy: 22, rot: -1.2 }, { t: 0.6, ox: 40, oy: 2, rot: -1.6 }],
      hits: [{ t: 0.6, share: 1, vx: 2, vy: 2, fx: 'slam' }]
    },
    /** Swordsman: seize the collar, smash the pommel into the face, kick them off. */
    pommel: {
      name: 'Pommel Strike', frames: 46,
      pose: [
        { t: 0, p: { hBx: 26, hBy: 4, hFx: 10, hFy: 8, lean: 0.2, w: -2.4 } },
        { t: 0.24, p: { hBx: 22, hBy: 4, hFx: 2, hFy: -12, lean: -0.1, w: -2.6 } },
        { t: 0.36, p: { hBx: 22, hBy: 4, hFx: 32, hFy: -8, lean: 0.45, w: -2.9 } },
        { t: 0.52, p: { hBx: 18, hBy: 8, hFx: 8, hFy: 6, lean: 0, w: -1.2 } },
        { t: 0.66, p: { hBx: 4, hBy: 12, hFx: 6, hFy: 8, lean: -0.3, fFx: 46, fFy: -44, w: -0.8 } },
        { t: 1, p: {} }
      ],
      path: [{ t: 0, ox: 30, oy: 0, rot: 0 }, { t: 0.3, ox: 30, oy: 0, rot: 0 }, { t: 0.38, ox: 32, oy: 0, rot: -0.4 }, { t: 0.56, ox: 30, oy: 0, rot: -0.15 }, { t: 0.66, ox: 46, oy: 6, rot: -0.5 }],
      hits: [{ t: 0.36, share: 0.4, fx: 'head' }, { t: 0.66, share: 0.6, vx: 7.5, vy: 3, fx: 'kick' }]
    },
    /** Staff and wushu masters: whirl them round and hurl them away. */
    spin: {
      name: 'Whirlwind Throw', frames: 56,
      pose: [
        { t: 0, p: { hFx: 28, hFy: 4, hBx: 24, hBy: 8, lean: 0.2 } },
        { t: 0.25, p: { hFx: 6, hFy: -24, hBx: 4, hBy: -22, lean: -0.3, hy: -42 } },
        { t: 0.5, p: { hFx: -24, hFy: -26, hBx: -22, hBy: -24, lean: -0.45, hy: -40, fBx: -24 } },
        { t: 0.65, p: { hFx: 0, hFy: -32, hBx: 2, hBy: -30, lean: 0, hy: -42 } },
        { t: 0.78, p: { hFx: 38, hFy: -10, hBx: 34, hBy: -8, lean: 0.6, hy: -44, fFx: 24 } },
        { t: 1, p: {} }
      ],
      path: [{ t: 0, ox: 26, oy: 8, rot: 0 }, { t: 0.25, ox: 4, oy: 32, rot: 1.3 }, { t: 0.5, ox: -26, oy: 36, rot: 2.6 }, { t: 0.65, ox: 2, oy: 44, rot: 3.8 }, { t: 0.78, ox: 40, oy: 34, rot: 5.0 }],
      hits: [{ t: 0.78, share: 1, vx: 9, vy: 4.5, fx: 'whoosh', keepHeight: true }]
    },
    /** Ninja: knee to the gut, an elbow to the back, kick off into the air. */
    shadow: {
      name: 'Shadow Takedown', frames: 46,
      pose: [
        { t: 0, p: { hFx: 26, hFy: 4, hBx: 22, hBy: 6, lean: 0.2 } },
        { t: 0.26, p: { hFx: 18, hFy: 6, hBx: 16, hBy: 8, lean: 0.3, fBx: 18, fBy: -38 } },
        { t: 0.36, p: { hFx: 20, hFy: -10, hBx: 14, hBy: 6, lean: 0.2, fBx: 0, fBy: 0 } },
        { t: 0.5, p: { hFx: 24, hFy: 26, hBx: 16, hBy: 6, lean: 0.85, head: 0.3 } },
        { t: 0.6, p: { hFx: 8, hFy: -20, hBx: 4, hBy: -18, lean: -0.4, hy: -58, fFx: 30, fFy: -50, rot: -0.6 } },
        { t: 0.74, p: { hFx: 6, hFy: -18, hBx: 2, hBy: -16, lean: -0.3, hy: -48, fFx: 40, fFy: -40, rot: -0.3 } },
        { t: 1, p: {} }
      ],
      path: [{ t: 0, ox: 28, oy: 0, rot: 0 }, { t: 0.26, ox: 28, oy: 4, rot: 0.5 }, { t: 0.4, ox: 28, oy: 0, rot: 0.6 }, { t: 0.5, ox: 30, oy: 0, rot: 0.9 }, { t: 0.62, ox: 36, oy: 10, rot: 0.4 }, { t: 0.74, ox: 50, oy: 18, rot: -0.4 }],
      hits: [{ t: 0.26, share: 0.25, fx: 'knee' }, { t: 0.5, share: 0.3, fx: 'head' }, { t: 0.74, share: 0.45, vx: 7, vy: 5, fx: 'kick', keepHeight: true }]
    },
    /** Capoeira, taekwondo and savate: run up their body and flip-kick them away. */
    flipkick: {
      name: 'Flip Kick', frames: 48,
      pose: [
        { t: 0, p: { hFx: 26, hFy: 4, hBx: 22, hBy: 6, lean: 0.2 } },
        { t: 0.22, p: { hFx: 22, hFy: 0, hBx: 18, hBy: 2, lean: 0.1, fFx: 20, fFy: -30, hy: -52 } },
        { t: 0.4, p: { hFx: 10, hFy: -20, hBx: 6, hBy: -18, lean: -0.3, fFx: 26, fFy: -64, fBx: 16, fBy: -50, hy: -66 } },
        { t: 0.52, p: { hFx: -10, hFy: -10, hBx: -12, hBy: -8, lean: -0.6, fFx: 34, fFy: -88, hy: -70, rot: -2.2 } },
        { t: 0.7, p: { hFx: -4, hFy: -6, hBx: -6, hBy: -4, lean: -0.2, hy: -60, rot: -5.0 } },
        { t: 0.84, p: { hy: -46, rot: -6.28 } },
        { t: 1, p: { rot: -6.28 } }
      ],
      path: [{ t: 0, ox: 24, oy: 0, rot: 0 }, { t: 0.4, ox: 24, oy: 0, rot: -0.2 }, { t: 0.52, ox: 30, oy: 14, rot: -0.7 }],
      hits: [{ t: 0.52, share: 1, vx: 7.5, vy: 6, fx: 'kick', keepHeight: true }]
    },
    /** Sumo: a barrage of palm thrusts, then the double-hand shove (oshidashi). */
    thrusts: {
      name: 'Palm Barrage', frames: 58,
      pose: [
        { t: 0, p: { hFx: 26, hFy: 2, hBx: 22, hBy: 4, lean: 0.3 } },
        { t: 0.16, p: { hFx: 40, hFy: -6, hBx: 14, hBy: 8, lean: 0.45 } },
        { t: 0.26, p: { hFx: 14, hFy: 6, hBx: 40, hBy: -4, lean: 0.45 } },
        { t: 0.36, p: { hFx: 42, hFy: -4, hBx: 14, hBy: 8, lean: 0.5 } },
        { t: 0.46, p: { hFx: 14, hFy: 6, hBx: 42, hBy: -2, lean: 0.5 } },
        { t: 0.6, p: { hFx: 10, hFy: 8, hBx: 8, hBy: 10, lean: 0.1, hy: -40 } },
        { t: 0.72, p: { hFx: 48, hFy: -2, hBx: 46, hBy: 2, lean: 0.75, hy: -42, fBx: -30 } },
        { t: 1, p: {} }
      ],
      path: [{ t: 0, ox: 30, oy: 0, rot: 0 }, { t: 0.16, ox: 33, oy: 0, rot: -0.2 }, { t: 0.26, ox: 36, oy: 0, rot: -0.15 }, { t: 0.36, ox: 39, oy: 0, rot: -0.25 }, { t: 0.46, ox: 42, oy: 0, rot: -0.2 }, { t: 0.6, ox: 42, oy: 0, rot: 0 }, { t: 0.72, ox: 56, oy: 2, rot: -0.4 }],
      hits: [
        { t: 0.16, share: 0.13, fx: 'palm' }, { t: 0.26, share: 0.13, fx: 'palm' }, { t: 0.36, share: 0.13, fx: 'palm' }, { t: 0.46, share: 0.13, fx: 'palm' },
        { t: 0.72, share: 0.48, vx: 10, vy: 2.5, fx: 'shove' }
      ]
    },
    /** Chain fighter: wrap the chain round the throat, wrench them down. */
    choke: {
      name: 'Chain Choke', frames: 58,
      pose: [
        { t: 0, p: { hFx: 26, hFy: -6, hBx: 24, hBy: -4, lean: 0.2 } },
        { t: 0.25, p: { hFx: 6, hFy: -14, hBx: -4, hBy: -10, lean: -0.35, hx: -6 } },
        { t: 0.4, p: { hFx: 2, hFy: -18, hBx: -8, hBy: -14, lean: -0.5, hx: -8 } },
        { t: 0.55, p: { hFx: 6, hFy: -14, hBx: -4, hBy: -10, lean: -0.35, hx: -6 } },
        { t: 0.72, p: { hFx: 30, hFy: 30, hBx: 24, hBy: 32, lean: 0.95, hy: -40 } },
        { t: 1, p: {} }
      ],
      path: [{ t: 0, ox: 28, oy: 0, rot: 0 }, { t: 0.25, ox: 20, oy: 6, rot: -0.5 }, { t: 0.4, ox: 18, oy: 10, rot: -0.65 }, { t: 0.55, ox: 20, oy: 6, rot: -0.5 }, { t: 0.72, ox: 40, oy: 0, rot: 1.6 }],
      hits: [{ t: 0.32, share: 0.2, fx: 'squeeze' }, { t: 0.5, share: 0.2, fx: 'squeeze' }, { t: 0.72, share: 0.6, vx: 2.5, vy: 2, fx: 'slam' }]
    }
  };

  /** Which throw each martial art uses (see REP.Arts CHAR_ART). */
  const BY_ART = {
    iaido: 'pommel', fencing: 'pommel', liechtenauer: 'hip', hoplite: 'pommel',
    pollaxe: 'overhead', zweihander: 'suplex', meteor: 'spin', collector: 'overhead',
    kali: 'shadow', silat: 'sweep', swiss: 'sweep', ninjutsu: 'shadow', kusarigama: 'choke',
    shaolin: 'spin', wushu: 'spin', glima: 'suplex', karate: 'hip',
    muaythai: 'knees', brawler: 'headbutt', sumo: 'thrusts',
    capoeira: 'flipkick', taekwondo: 'flipkick', savate: 'flipkick'
  };

  // compile pose tracks once
  for (const id in T) {
    const th = T[id];
    th.id = id;
    th.track = th.pose.map((k) => ({ t: k.t, p: k.p }));
    th.track.smooth = true;
    th.last = th.hits[th.hits.length - 1];
  }

  const Throws = {
    T, BY_ART,
    /** The throw a fighter uses. */
    for(f) {
      const art = f.artId || (REP.Arts && REP.Arts.idOf(f.def || f.charId));
      const id = (f.def && f.def.throwStyle) || BY_ART[art] || (REP.Arts && REP.Arts.ARTS[art] && REP.Arts.ARTS[art].throwStyle) || 'overhead';
      return T[id] || T.overhead;
    },
    /** Attacker pose at progress k. */
    pose(th, guard, k, out) {
      return REP.Pose.sample(th.track, k, guard, out);
    },
    /** Victim hold position at progress k → {ox, oy, rot}. */
    path(th, k, out) {
      const P = th.path;
      let i = 0;
      while (i < P.length - 1 && P[i + 1].t <= k) i++;
      const A = P[i], B = P[Math.min(i + 1, P.length - 1)];
      const u = B === A || B.t <= A.t ? 1 : smooth(Math.min(1, Math.max(0, (k - A.t) / (B.t - A.t))));
      out.ox = A.ox + (B.ox - A.ox) * u;
      out.oy = A.oy + (B.oy - A.oy) * u;
      out.rot = A.rot + (B.rot - A.rot) * u;
      return out;
    },
    /** Hit frame indices for a throw (frame numbers). */
    hitFrame(th, h) { return Math.round(h.t * th.frames); }
  };

  REP.Throws = Throws;
})();
