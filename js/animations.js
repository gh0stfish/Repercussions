/* REPERCUSSION — pose system, inverse kinematics and the shared animation library.
 *
 * A pose is a flat object of numbers so it can be blended cheaply:
 *   hx, hy     hip position relative to the fighter's ground point (y negative = up)
 *   lean       torso lean in radians (positive = towards the opponent)
 *   head       head tilt in radians
 *   fFx, fFy   front foot target relative to the ground point
 *   fBx, fBy   back foot target
 *   hFx, hFy   front (weapon) hand target relative to the shoulder
 *   hBx, hBy   back hand target relative to the shoulder
 *   w          weapon angle (radians, 0 = pointing at the opponent, negative = up)
 *   wB         off-hand weapon angle (dual wielders)
 *   rot        whole-body rotation about the waist (flips, rolls, cartwheels;
 *              positive = tipping towards the opponent)
 *
 * Interpolation follows arcs: hand targets are blended in polar form around
 * the shoulder (and, for kicks, feet around the hip), so a swing sweeps
 * round instead of sliding in a straight line. Authored multi-key tracks are
 * sampled with a Catmull-Rom spline so motion flows through the keys.
 * Every pose is authored facing right; the renderer mirrors it with `facing`.
 * Knees and elbows are resolved with two-bone IK, so the joints always stay attached.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { lerp, clamp } = REP.U;

  const KEYS = ['hx', 'hy', 'lean', 'head', 'fFx', 'fFy', 'fBx', 'fBy', 'hFx', 'hFy', 'hBx', 'hBy', 'w', 'wB', 'rot'];
  const TAU = Math.PI * 2;
  const wrap = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };

  /* ---- vector form used for interpolation ----
   * 0 hx 1 hy 2 lean 3 head 4 rot 5 w 6 wB
   * 7,8  front hand  (angle, radius) around the shoulder
   * 9,10 back hand   (angle, radius)
   * 11,12 front foot (x, y) — or (angle, radius) around the hip for kicks
   * 13,14 back foot */
  const VN = 15;
  const ANG = [7, 9, 11, 13];
  function toVec(pose, base, polarFeet, v) {
    const g = (k) => (pose[k] !== undefined ? pose[k] : base[k]);
    v[0] = g('hx'); v[1] = g('hy'); v[2] = g('lean'); v[3] = g('head'); v[4] = g('rot') || 0;
    v[5] = g('w'); v[6] = g('wB');
    let x = g('hFx'), y = g('hFy'); v[7] = Math.atan2(y, x); v[8] = Math.hypot(x, y);
    x = g('hBx'); y = g('hBy'); v[9] = Math.atan2(y, x); v[10] = Math.hypot(x, y);
    if (polarFeet) {
      x = g('fFx') - v[0]; y = g('fFy') - v[1]; v[11] = Math.atan2(y, x); v[12] = Math.hypot(x, y);
      x = g('fBx') - v[0]; y = g('fBy') - v[1]; v[13] = Math.atan2(y, x); v[14] = Math.hypot(x, y);
    } else { v[11] = g('fFx'); v[12] = g('fFy'); v[13] = g('fBx'); v[14] = g('fBy'); }
    return v;
  }
  function fromVec(v, polarFeet, out) {
    out.hx = v[0]; out.hy = v[1]; out.lean = v[2]; out.head = v[3]; out.rot = v[4];
    out.w = v[5]; out.wB = v[6];
    out.hFx = Math.cos(v[7]) * v[8]; out.hFy = Math.sin(v[7]) * v[8];
    out.hBx = Math.cos(v[9]) * v[10]; out.hBy = Math.sin(v[9]) * v[10];
    if (polarFeet) {
      out.fFx = v[0] + Math.cos(v[11]) * v[12]; out.fFy = Math.min(0, v[1] + Math.sin(v[11]) * v[12]);
      out.fBx = v[0] + Math.cos(v[13]) * v[14]; out.fBy = Math.min(0, v[1] + Math.sin(v[13]) * v[14]);
    } else { out.fFx = v[11]; out.fFy = v[12]; out.fBx = v[13]; out.fBy = v[14]; }
    return out;
  }
  /** Make each angle in `v` continuous with `ref` (shortest way round). */
  function unwrapTo(v, ref, polarFeet) {
    for (let i = 0; i < 4; i++) {
      const k = ANG[i];
      if (k >= 11 && !polarFeet) break;
      v[k] = ref[k] + wrap(v[k] - ref[k]);
    }
  }
  const V0 = new Float64Array(VN), V1 = new Float64Array(VN), V2 = new Float64Array(VN), V3 = new Float64Array(VN), VR = new Float64Array(VN);

  /** Body proportions at scale 1. */
  const BODY = {
    headR: 10, neck: 5, torso: 42,
    upperArm: 21, foreArm: 20,
    thigh: 27, shin: 27
  };

  const Pose = {
    KEYS,
    make(p) {
      const o = { hx: 0, hy: -50, lean: 0.08, head: 0, fFx: 11, fFy: 0, fBx: -13, fBy: 0, hFx: 12, hFy: 26, hBx: 6, hBy: 28, w: -0.9, wB: 1.2, rot: 0 };
      return p ? Object.assign(o, p) : o;
    },
    copy(src, dst) {
      dst = dst || {};
      for (let i = 0; i < KEYS.length; i++) dst[KEYS[i]] = src[KEYS[i]] || 0;
      return dst;
    },
    /** out = a + (b - a) * t, with the hands moving on arcs around the
     *  shoulder. Missing keys in b keep a's value. */
    blend(a, b, t, out) {
      out = out || {};
      if (t <= 0) return Pose.copy(a, out);
      toVec(a, a, false, V1); toVec(b, a, false, V2); unwrapTo(V2, V1, false);
      for (let i = 0; i < VN; i++) VR[i] = V1[i] + (V2[i] - V1[i]) * t;
      VR[4] = V1[4] + wrap(V2[4] - V1[4]) * t; // body rotation: shortest way round
      return fromVec(VR, false, out);
    },
    /** Apply a partial pose (overrides) on top of a base pose, weighted by t. */
    over(base, partial, t, out) {
      out = out || Pose.copy(base, {});
      for (const k in partial) {
        if (out[k] === undefined) continue;
        out[k] = base[k] + (partial[k] - base[k]) * t;
      }
      return out;
    },
    /** Add offsets. */
    add(p, d, s = 1) {
      for (const k in d) if (p[k] !== undefined) p[k] += d[k] * s;
      return p;
    },
    /**
     * Sample a keyframe track. frames: [{t: 0..1, p: partialPose, ease?}], sorted by t.
     * Values not given in a keyframe fall back to `base`.
     */
    sample(track, t, base, out) {
      out = out || {};
      if (!track || !track.length) return Pose.copy(base, out);
      let i = 0;
      while (i < track.length - 1 && track[i + 1].t <= t) i++;
      const A = track[i];
      const B = track[Math.min(i + 1, track.length - 1)];
      let k = 0;
      if (B !== A && B.t > A.t) k = clamp((t - A.t) / (B.t - A.t), 0, 1);
      const pf = !!track.polarFeet;
      toVec(A.p, base, pf, V1); toVec(B.p, base, pf, V2); unwrapTo(V2, V1, pf);
      if (track.smooth && !B.ease) {
        // Catmull-Rom through the neighbouring keys: no stop at every key
        const P0 = track[Math.max(0, i - 1)], P3 = track[Math.min(track.length - 1, i + 2)];
        toVec(P0.p, base, pf, V0); unwrapTo(V0, V1, pf);
        toVec(P3.p, base, pf, V3); unwrapTo(V3, V2, pf);
        const k2 = k * k, k3 = k2 * k;
        for (let j = 0; j < VN; j++) {
          const p0 = V0[j], p1 = V1[j], p2 = V2[j], p3 = V3[j];
          VR[j] = 0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k2 + (3 * p1 - p0 - 3 * p2 + p3) * k3);
        }
      } else {
        if (B.ease) k = B.ease(k);
        for (let j = 0; j < VN; j++) VR[j] = V1[j] + (V2[j] - V1[j]) * k;
      }
      return fromVec(VR, pf, out);
    }
  };

  /**
   * Two-bone IK. Returns the middle joint for a chain from (sx,sy) to target (tx,ty).
   * bend = +1 / -1 picks which side the joint folds to.
   */
  function ik(sx, sy, tx, ty, l1, l2, bend, out) {
    let dx = tx - sx, dy = ty - sy;
    let d = Math.sqrt(dx * dx + dy * dy);
    const max = l1 + l2 - 0.001;
    if (d > max) { const s = max / d; dx *= s; dy *= s; d = max; }
    if (d < 0.001) d = 0.001;
    const base = Math.atan2(dy, dx);
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const a = base + Math.acos(cos) * bend;
    out.jx = sx + Math.cos(a) * l1;
    out.jy = sy + Math.sin(a) * l1;
    out.ex = sx + dx;
    out.ey = sy + dy;
    return out;
  }

  /**
   * Solve a pose into joint positions (local space, facing applied, scale applied).
   * grip: 'one' | 'two' | 'dual' | 'fist'; gripSep: distance between hands on a two-handed weapon.
   */
  function solve(pose, facing, scale, grip, gripSep, out, armF) {
    const B = BODY, f = facing, s = scale;
    out = out || {};
    const hipX = pose.hx * f * s, hipY = pose.hy * s;
    const la = pose.lean;
    const shX = hipX + Math.sin(la) * B.torso * s * f;
    const shY = hipY - Math.cos(la) * B.torso * s;
    const nkX = shX + Math.sin(la + pose.head * 0.5) * B.neck * s * f;
    const nkY = shY - Math.cos(la) * B.neck * s;
    const hdX = nkX + Math.sin(la + pose.head) * B.headR * s * f;
    const hdY = nkY - Math.cos(la + pose.head) * B.headR * s;
    out.hipX = hipX; out.hipY = hipY;
    out.shX = shX; out.shY = shY;
    out.neckX = nkX; out.neckY = nkY;
    out.headX = hdX; out.headY = hdY;
    out.headR = B.headR * s;

    const tmp = out._tmp || (out._tmp = {});
    // Legs: knees bend towards the facing direction.
    ik(hipX, hipY, pose.fFx * f * s, pose.fFy * s, B.thigh * s, B.shin * s, -f, tmp);
    out.kFx = tmp.jx; out.kFy = tmp.jy; out.ftFx = tmp.ex; out.ftFy = tmp.ey;
    ik(hipX - 2 * f * s, hipY, pose.fBx * f * s, pose.fBy * s, B.thigh * s, B.shin * s, -f, tmp);
    out.kBx = tmp.jx; out.kBy = tmp.jy; out.ftBx = tmp.ex; out.ftBy = tmp.ey;

    // Front arm: elbow folds down/back.
    const af = armF || 1; // a monstrous front arm is longer
    ik(shX, shY, shX + pose.hFx * f * s * af, shY + pose.hFy * s * af, B.upperArm * s * af, B.foreArm * s * af, f, tmp);
    out.eFx = tmp.jx; out.eFy = tmp.jy; out.hFx = tmp.ex; out.hFy = tmp.ey;

    out.wdx = Math.cos(pose.w) * f;
    out.wdy = Math.sin(pose.w);

    // Back arm: either its own target, or gripping the weapon behind the front hand.
    let tbx, tby;
    if (grip === 'two') {
      tbx = out.hFx - out.wdx * gripSep * s;
      tby = out.hFy - out.wdy * gripSep * s;
    } else {
      tbx = shX + pose.hBx * f * s;
      tby = shY + pose.hBy * s;
    }
    ik(shX - 2 * f * s, shY + 1 * s, tbx, tby, B.upperArm * s, B.foreArm * s, f, tmp);
    out.eBx = tmp.jx; out.eBy = tmp.jy; out.hBx = tmp.ex; out.hBy = tmp.ey;
    out.wBdx = Math.cos(pose.wB) * f;
    out.wBdy = Math.sin(pose.wB);

    // Whole-body rotation about the waist (flips, rolls, cartwheels).
    const rot = pose.rot || 0;
    out.rot = rot;
    if (rot) {
      const th = rot * f, c = Math.cos(th), sn = Math.sin(th);
      const px = hipX + (shX - hipX) * 0.35, py = hipY + (shY - hipY) * 0.35;
      for (let i = 0; i < ROT_PTS.length; i += 2) {
        const kx = ROT_PTS[i], ky = ROT_PTS[i + 1];
        const dx = out[kx] - px, dy = out[ky] - py;
        out[kx] = px + dx * c - dy * sn;
        out[ky] = py + dx * sn + dy * c;
      }
      let dx = out.wdx, dy = out.wdy;
      out.wdx = dx * c - dy * sn; out.wdy = dx * sn + dy * c;
      dx = out.wBdx; dy = out.wBdy;
      out.wBdx = dx * c - dy * sn; out.wBdy = dx * sn + dy * c;
    }
    return out;
  }
  const ROT_PTS = ['hipX', 'hipY', 'shX', 'shY', 'neckX', 'neckY', 'headX', 'headY', 'kFx', 'kFy', 'ftFx', 'ftFy', 'kBx', 'kBy', 'ftBx', 'ftBy', 'eFx', 'eFy', 'hFx', 'hFy', 'eBx', 'eBy', 'hBx', 'hBy'];

  /* ------------------------------------------------------------------
   * Shared animation library (weapon-independent movements).
   * Each function returns a partial pose or writes into `out`.
   * ------------------------------------------------------------------ */
  // shared scratch poses (no allocations in the per-frame path)
  const _getDown = {};
  const KNEEL = Pose.make({ hx: -4, hy: -30, lean: 0.45, head: 0.1, fFx: 14, fFy: 0, fBx: -14, fBy: 0, hFx: 10, hFy: 30, hBx: 4, hBy: 30, w: 0.6, wB: 1.1 });
  const TUCK = Pose.make({ hx: 0, hy: -18, lean: 1.0, head: 0.5, fFx: 12, fFy: -6, fBx: 4, fBy: -2, hFx: 10, hFy: 20, hBx: 8, hBy: 20, w: 0.9, wB: 1.2 });

  const WALK = { lift: 9, bob: 2.5, stride: 1 };

  const Anim = {
    /** Idle: breathing, sway, weapon bob, occasional stance shift. */
    idle(guard, t, seed, out) {
      out = Pose.copy(guard, out);
      const br = Math.sin(t * 2.6 + seed);          // breathing
      const sway = Math.sin(t * 1.1 + seed * 2);     // body sway
      const shift = Math.sin(t * 0.37 + seed * 3);   // slow stance change
      out.hy += br * 1.4 + Math.max(0, shift) * 2.5;
      out.hx += sway * 1.2;
      out.lean += br * 0.02 + shift * 0.025;
      out.head += Math.sin(t * 0.9 + seed) * 0.05;
      out.hFx += Math.sin(t * 1.7 + seed) * 1.2;
      out.hFy += br * 1.5;
      out.hBy += br * 1.2;
      out.w += Math.sin(t * 1.9 + seed * 1.3) * 0.05;
      out.wB += Math.sin(t * 2.1 + seed) * 0.05;
      out.fFx += shift * 2;
      out.fBx -= shift * 1.5;
      return out;
    },

    /** Walking cycle. dir = +1 forward, -1 backward relative to facing; depth = |z velocity| share. */
    walk(guard, phase, speed01, dir, out, gait) {
      out = Pose.copy(guard, out);
      const G = gait || WALK;
      const s = Math.sin(phase), c = Math.cos(phase);
      const stride = 13 * speed01 * (G.stride || 1);
      const lift = G.lift || 9, bob = G.bob || 2.5;
      out.fFx = guard.fFx + s * stride;
      out.fFy = -Math.max(0, c) * lift * speed01;
      out.fBx = guard.fBx - s * stride;
      out.fBy = -Math.max(0, -c) * lift * speed01;
      out.hy = guard.hy - Math.abs(c) * bob * speed01 + 1;
      if (G.hop) { const h = Math.abs(Math.sin(phase * 2)) * G.hop * speed01; out.hy -= h; out.fFy -= h * 0.8; out.fBy -= h * 0.8; }
      out.lean = guard.lean + 0.06 * dir * speed01 + (G.lean || 0) * speed01;
      if (G.sway) out.lean += s * G.sway * speed01;
      if (G.hxSway) out.hx += c * G.hxSway * speed01;
      out.hFx += -s * 2 * speed01;
      out.hBx += s * 3 * speed01;
      out.w += s * 0.06 * speed01;
      out.head += -0.04 * dir * speed01 - (G.sway || 0) * s * 0.5 * speed01;
      return out;
    },

    /** Per-art idle rhythm layered on the shared idle. */
    idleStyle(out, t, seed, style, amt) {
      switch (style) {
        case 'still':   // a swordsman's stillness: only the breath
          out.hx *= 0.4; out.hy -= 0.5;
          break;
        case 'bounce': { // boxer's bounce on the balls of the feet
          const b = Math.abs(Math.sin(t * 5.2 + seed)) * (amt || 2);
          out.hy -= b; out.fFy -= b * 0.55; out.fBy -= b * 0.55;
          out.hFy -= b * 0.4; out.hBy -= b * 0.4;
          break;
        }
        case 'ginga': { // capoeira: rocking step back and forth
          const g = Math.sin(t * 3.1 + seed);
          out.fBx += g * 12; out.fFx -= g * 4; out.hx -= g * 5;
          out.lean += g * 0.12; out.hy += Math.abs(g) * 4;
          out.hBx -= g * 6; out.hBy -= Math.max(0, g) * 14;
          break;
        }
        case 'flow': { // continuous circular weapon motion
          out.hFx += Math.sin(t * 2.4 + seed) * 3; out.hFy += Math.cos(t * 2.4 + seed) * 3;
          out.w += Math.sin(t * 2.4 + seed) * 0.12; out.wB += Math.cos(t * 2.4 + seed) * 0.12;
          out.hx += Math.sin(t * 1.2 + seed) * 1.5;
          break;
        }
        case 'heavy': // slow, weighty breathing
          out.hy += Math.sin(t * 1.6 + seed) * 1.2; out.lean += Math.sin(t * 1.6 + seed) * 0.02;
          break;
        default: break;
      }
      return out;
    },

    /** A deep fighting crouch: hips low, feet wide, guard held in front. */
    crouch(guard, out) {
      out = Pose.copy(guard, out);
      out.hy = -29; out.lean = guard.lean + 0.26; out.head = (guard.head || 0) + 0.06;
      out.fFx = guard.fFx + 6; out.fBx = guard.fBx - 6;
      out.hFy += 6; out.hBy += 6;
      return out;
    },

    /** Turn a standing guard into a low guard (applied on top of block()). */
    crouchGuard(out) {
      out.hy = -30; out.lean += 0.2; out.fFx += 5; out.fBx -= 6;
      out.hFy += 10; out.hBy += 10; out.w += 0.35;
      return out;
    },

    /**
     * Front/back dodge. u = 0..1 through the evasion, dir = +1 towards the
     * camera, -1 into the scene. The body turns side-on and drops away from
     * the line of attack, then gathers back into guard.
     */
    dodge(guard, u, dir, out) {
      out = Pose.copy(guard, out);
      const k = Math.sin(Math.PI * Math.min(1, u * 1.15));
      out.hy = guard.hy + 13 * k;
      out.lean = guard.lean + (dir > 0 ? 0.32 : -0.28) * k;
      out.head = (guard.head || 0) - 0.12 * k;
      // feet cross over as the step is taken
      out.fFx = guard.fFx - 10 * k; out.fBx = guard.fBx + 6 * k; out.fBy = -5 * k;
      // weapon pulled in close
      out.hFx = guard.hFx - 8 * k; out.hFy = guard.hFy + 4 * k;
      out.hBx = guard.hBx - 6 * k; out.hBy = guard.hBy + 4 * k;
      out.w = guard.w + (dir > 0 ? 0.5 : -0.6) * k;
      return out;
    },

    /** Airborne. vy < 0 rising, > 0 falling. */
    jump(guard, vy, out) {
      out = Pose.copy(guard, out);
      const tuck = clamp(1 - Math.abs(vy) / 9, 0, 1);
      out.hy = -54;
      out.fFx = guard.fFx + 4; out.fFy = -14 - tuck * 12;
      out.fBx = guard.fBx + 2; out.fBy = -8 - tuck * 14;
      out.lean = guard.lean + 0.1;
      out.hFy -= 6; out.hBy -= 8;
      out.w -= 0.25;
      return out;
    },

    block(guard, out) {
      out = Pose.copy(guard, out);
      out.hy = guard.hy + 4;
      out.lean = -0.05;
      out.hFx = 14; out.hFy = 6;
      out.hBx = 10; out.hBy = 8;
      out.w = -1.45;
      out.wB = -1.3;
      out.head = 0.15;
      out.fFx = guard.fFx + 2; out.fBx = guard.fBx - 4;
      return out;
    },

    /**
     * Hit reaction. A sharp recoil that peaks early and recovers slowly.
     * high = struck around the head (head snaps back), otherwise the body
     * folds around the blow. Heavy hits stagger the whole stance.
     */
    hit(guard, t, heavy, out, high) {
      out = Pose.copy(guard, out);
      const u = clamp(t, 0, 1);
      const k = u < 0.18 ? REP.U.easeOutCubic(u / 0.18) : 1 - REP.U.easeInOutSine((u - 0.18) / 0.82);
      const p = heavy ? 1.5 : 1;
      if (high) {
        out.lean = guard.lean - 0.42 * k * p;
        out.head = -0.75 * k;
        out.hx = guard.hx - 5 * k * p;
      } else {
        // doubled over: hips pushed back, chest and head forward
        out.lean = guard.lean + 0.28 * k * (heavy ? 0.6 : 1) - (heavy ? 0.35 * k : 0);
        out.head = 0.3 * k;
        out.hx = guard.hx - 8 * k * p;
        out.hy = guard.hy + 4 * k * p;
      }
      out.hFx = guard.hFx - 10 * k; out.hFy = guard.hFy + 6 * k;
      out.hBx = lerp(guard.hBx, -14, k); out.hBy = lerp(guard.hBy, 10, k);
      out.w = guard.w + 0.8 * k;
      out.fFx = guard.fFx + 6 * k * p;
      out.fBx = guard.fBx - 4 * k * (heavy ? 1.6 : 0.5);
      return out;
    },

    /** Knocked down: 0..1 falling, then lying on the ground. */
    knockdown(guard, t, out) {
      out = Pose.copy(guard, out);
      const k = clamp(t, 0, 1);
      const e = 1 - Math.pow(1 - k, 2);
      out.hx = -18 * e;
      out.hy = lerp(guard.hy, -7, e);
      out.lean = lerp(guard.lean, -1.5, e);
      out.head = lerp(0, 0.2, e);
      out.fFx = lerp(guard.fFx, 30, e); out.fFy = lerp(0, -4, e);
      out.fBx = lerp(guard.fBx, 22, e); out.fBy = 0;
      out.hFx = lerp(guard.hFx, -6, e); out.hFy = lerp(guard.hFy, -26, e);
      out.hBx = lerp(guard.hBx, -2, e); out.hBy = lerp(guard.hBy, -30, e);
      out.w = lerp(guard.w, -2.6, e);
      return out;
    },

    getup(guard, t, out) {
      const down = Anim.knockdown(guard, 1, _getDown);
      out = out || {};
      if (t < 0.5) Pose.blend(down, KNEEL, REP.U.easeInOutSine(t / 0.5), out);
      else Pose.blend(KNEEL, guard, REP.U.easeInOutSine((t - 0.5) / 0.5), out);
      return out;
    },

    /** Recovery roll: tuck from the floor, roll along the ground, rise into guard.
     *  dir = +1 rolling forward, -1 backward (relative to facing). */
    getupRoll(guard, t, dir, out) {
      const down = Anim.knockdown(guard, 1, _getDown);
      out = out || {};
      if (t < 0.35) Pose.blend(down, TUCK, REP.U.easeInOutSine(t / 0.35), out);
      else if (t < 0.7) {
        Pose.copy(TUCK, out);
        const r = (t - 0.35) / 0.35;
        out.hy += Math.sin(r * Math.PI) * -6;           // body rolls over
        out.lean = TUCK.lean + Math.sin(r * Math.PI * 2) * 0.25 * dir;
      } else Pose.blend(KNEEL, guard, REP.U.easeInOutSine((t - 0.7) / 0.3), out);
      if (t >= 0.52 && t < 0.7) Pose.blend(out, KNEEL, REP.U.easeInOutSine((t - 0.52) / 0.18), out);
      return out;
    },

    grabbing(guard, t, out) {
      out = Pose.copy(guard, out);
      const k = Math.sin(clamp(t, 0, 1) * Math.PI);
      out.hFx = lerp(guard.hFx, 34, k); out.hFy = lerp(guard.hFy, 6, k);
      out.hBx = lerp(guard.hBx, 30, k); out.hBy = lerp(guard.hBy, 10, k);
      out.lean = guard.lean + 0.25 * k;
      out.fFx = guard.fFx + 8 * k;
      out.w = lerp(guard.w, 1.3, k);
      return out;
    },

    /** Throw: lift the victim over the shoulder and slam. */
    throwing(guard, t, out) {
      out = Pose.copy(guard, out);
      if (t < 0.45) {
        const k = t / 0.45;
        out.hFx = lerp(30, 8, k); out.hFy = lerp(8, -34, k);
        out.hBx = lerp(26, 4, k); out.hBy = lerp(10, -32, k);
        out.lean = lerp(0.25, -0.35, k);
        out.hy = guard.hy + 4 * Math.sin(k * Math.PI);
      } else {
        const k = REP.U.easeOutCubic((t - 0.45) / 0.55);
        out.hFx = lerp(8, -16, k); out.hFy = lerp(-34, 34, k);
        out.hBx = lerp(4, -20, k); out.hBy = lerp(-32, 30, k);
        out.lean = lerp(-0.35, 0.7, k) * (1 - Math.max(0, k - 0.7) / 0.3 * 0.5);
        out.hy = guard.hy + 10 * k;
        out.fFx = guard.fFx + 6;
      }
      out.w = 1.5;
      return out;
    },

    /** Being held / thrown: limbs flail. */
    held(guard, t, out) {
      out = Pose.copy(guard, out);
      const fl = Math.sin(t * 40);
      out.lean = -0.4; out.head = -0.4;
      out.hFx = -8 + fl * 6; out.hFy = -20;
      out.hBx = -16 - fl * 6; out.hBy = -14;
      out.fFx = 16 + fl * 6; out.fFy = -10;
      out.fBx = -6 - fl * 6; out.fBy = -4;
      out.w = -2.2;
      return out;
    },

    dash(guard, dir, out) {
      out = Pose.copy(guard, out);
      out.hy = guard.hy + 8;
      out.lean = guard.lean + 0.35 * dir;
      out.fFx = guard.fFx + 14 * dir; out.fBx = guard.fBx - 10 * dir; out.fBy = -6;
      out.hBx -= 8 * dir;
      return out;
    },

    /**
     * Styled dash. k = 0..1 through the dash, dir = +1 forward / -1 back.
     *   run      the default lunge          glide  low skim, feet on the floor
     *   slide    a long low slide            leap   a forward bound
     *   hop      a quick back step           skip   a light double-skip back
     *   backflip a full backward somersault
     * Height comes from the pose (hip and feet lift together), so the
     * physics stays on the ground and only the figure leaves it.
     */
    dashStyle(guard, dir, k, style, out) {
      const arc = Math.sin(Math.PI * Math.min(1, k));
      switch (style) {
        case 'glide':
          Anim.dash(guard, dir, out);
          out.hy = guard.hy + 4; out.lean = guard.lean + 0.15 * dir; out.fBy = -2;
          break;
        case 'slide':
          Anim.dash(guard, dir, out);
          out.hy = guard.hy + 20; out.lean = guard.lean + 0.5 * dir;
          out.fFx = guard.fFx + 26 * dir; out.fFy = 0; out.fBx = guard.fBx - 18 * dir; out.fBy = 0;
          out.hBx -= 6; out.hBy += 6;
          break;
        case 'leap': {
          Anim.dash(guard, dir, out);
          const h = arc * 16;
          out.hy -= h + 4; out.fFy = -h - 10 * arc; out.fBy = -h - 4 * arc;
          out.fFx = guard.fFx + 10; out.fBx = guard.fBx - 6;
          out.lean = guard.lean + 0.3;
          break;
        }
        case 'skip': {
          Anim.dash(guard, dir, out);
          const h = Math.abs(Math.sin(Math.PI * 2 * Math.min(1, k))) * 7;
          out.hy = guard.hy - h + 3; out.fFy = -h; out.fBy = -h * 0.6;
          out.lean = guard.lean - 0.12;
          break;
        }
        case 'backflip': {
          Pose.copy(guard, out);
          const u = Math.min(1, k / 0.85);
          const e = u * u * (3 - 2 * u);              // smoothstep spin
          const h = Math.sin(Math.PI * u) * 26;       // airborne height
          const tuck = Math.sin(Math.PI * u);
          out.rot = -TAU * e;
          out.hy = guard.hy - h + tuck * 6;
          out.fFx = guard.fFx * (1 - tuck) + 6 * tuck; out.fFy = -h - tuck * 10;
          out.fBx = guard.fBx * (1 - tuck) - 2 * tuck; out.fBy = -h - tuck * 8;
          out.hFy -= tuck * 6; out.hBy -= tuck * 6; out.head += tuck * 0.3;
          break;
        }
        default:
          Anim.dash(guard, dir, out);
      }
      return out;
    },

    victory(guard, t, style, out) {
      out = Pose.copy(guard, out);
      const k = REP.U.easeOutBack(clamp(t / 0.6, 0, 1));
      const bob = Math.sin(t * 3) * 1.5;
      if (style === 'raise') {
        out.hy = -52 + bob; out.lean = -0.08;
        out.hFx = lerp(guard.hFx, 6, k); out.hFy = lerp(guard.hFy, -40, k);
        out.w = lerp(guard.w, -1.57, k);
        out.hBx = -8; out.hBy = 30; out.head = -0.2;
      } else if (style === 'rest') {
        out.hy = -50 + bob; out.lean = 0.02;
        out.hFx = lerp(guard.hFx, 4, k); out.hFy = lerp(guard.hFy, -6, k);
        out.w = lerp(guard.w, -2.3, k);
        out.hBx = -10; out.hBy = 24;
      } else { // 'sheathe' — weapon lowered, head bowed
        out.hy = -51 + bob * 0.4; out.lean = 0.1; out.head = 0.35 * k;
        out.hFx = lerp(guard.hFx, 4, k); out.hFy = lerp(guard.hFy, 36, k);
        out.w = lerp(guard.w, 1.95, k);
        out.hBx = 2; out.hBy = 34;
      }
      out.fFx = 10; out.fBx = -10;
      return out;
    },

    /** Kneeling collapse when defeated (then knockdown pose takes over). */
    defeat(guard, t, out) {
      out = Pose.copy(guard, out);
      const k = REP.U.easeOutCubic(clamp(t, 0, 1));
      out.hy = lerp(guard.hy, -28, k);
      out.lean = lerp(guard.lean, 0.9, k);
      out.head = lerp(0, 0.6, k);
      out.fFx = lerp(guard.fFx, 16, k); out.fBx = lerp(guard.fBx, -16, k);
      out.hFx = lerp(guard.hFx, 6, k); out.hFy = lerp(guard.hFy, 40, k);
      out.hBx = lerp(guard.hBx, 0, k); out.hBy = lerp(guard.hBy, 40, k);
      out.w = lerp(guard.w, 1.4, k);
      return out;
    }
  };

  REP.Pose = Pose;
  REP.Anim = Anim;
  REP.BODY = BODY;
  REP.solvePose = solve;
})();
