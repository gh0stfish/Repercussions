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
 * Every pose is authored facing right; the renderer mirrors it with `facing`.
 * Knees and elbows are resolved with two-bone IK, so the joints always stay attached.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { lerp, clamp } = REP.U;

  const KEYS = ['hx', 'hy', 'lean', 'head', 'fFx', 'fFy', 'fBx', 'fBy', 'hFx', 'hFy', 'hBx', 'hBy', 'w', 'wB'];

  /** Body proportions at scale 1. */
  const BODY = {
    headR: 10, neck: 5, torso: 42,
    upperArm: 21, foreArm: 20,
    thigh: 27, shin: 27
  };

  const Pose = {
    KEYS,
    make(p) {
      const o = { hx: 0, hy: -50, lean: 0.08, head: 0, fFx: 11, fFy: 0, fBx: -13, fBy: 0, hFx: 12, hFy: 26, hBx: 6, hBy: 28, w: -0.9, wB: 1.2 };
      return p ? Object.assign(o, p) : o;
    },
    copy(src, dst) {
      dst = dst || {};
      for (let i = 0; i < KEYS.length; i++) dst[KEYS[i]] = src[KEYS[i]];
      return dst;
    },
    /** out = a + (b - a) * t. Missing keys in b keep a's value. */
    blend(a, b, t, out) {
      out = out || {};
      for (let i = 0; i < KEYS.length; i++) {
        const k = KEYS[i];
        const av = a[k];
        const bv = b[k] === undefined ? av : b[k];
        out[k] = av + (bv - av) * t;
      }
      return out;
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
      out = Pose.copy(base, out || {});
      if (!track || !track.length) return out;
      let i = 0;
      while (i < track.length - 1 && track[i + 1].t <= t) i++;
      const A = track[i];
      const B = track[Math.min(i + 1, track.length - 1)];
      let k = 0;
      if (B !== A && B.t > A.t) k = clamp((t - A.t) / (B.t - A.t), 0, 1);
      if (B.ease) k = B.ease(k);
      for (let j = 0; j < KEYS.length; j++) {
        const key = KEYS[j];
        const av = A.p[key] !== undefined ? A.p[key] : base[key];
        const bv = B.p[key] !== undefined ? B.p[key] : base[key];
        out[key] = av + (bv - av) * k;
      }
      return out;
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
  function solve(pose, facing, scale, grip, gripSep, out) {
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
    ik(shX, shY, shX + pose.hFx * f * s, shY + pose.hFy * s, B.upperArm * s, B.foreArm * s, f, tmp);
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
    return out;
  }

  /* ------------------------------------------------------------------
   * Shared animation library (weapon-independent movements).
   * Each function returns a partial pose or writes into `out`.
   * ------------------------------------------------------------------ */
  // shared scratch poses (no allocations in the per-frame path)
  const _getDown = {};
  const KNEEL = Pose.make({ hx: -4, hy: -30, lean: 0.45, head: 0.1, fFx: 14, fFy: 0, fBx: -14, fBy: 0, hFx: 10, hFy: 30, hBx: 4, hBy: 30, w: 0.6, wB: 1.1 });
  const TUCK = Pose.make({ hx: 0, hy: -18, lean: 1.0, head: 0.5, fFx: 12, fFy: -6, fBx: 4, fBy: -2, hFx: 10, hFy: 20, hBx: 8, hBy: 20, w: 0.9, wB: 1.2 });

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
    walk(guard, phase, speed01, dir, out) {
      out = Pose.copy(guard, out);
      const s = Math.sin(phase), c = Math.cos(phase);
      const stride = 13 * speed01;
      out.fFx = guard.fFx + s * stride;
      out.fFy = -Math.max(0, c) * 9 * speed01;
      out.fBx = guard.fBx - s * stride;
      out.fBy = -Math.max(0, -c) * 9 * speed01;
      out.hy = guard.hy - Math.abs(c) * 2.5 * speed01 + 1;
      out.lean = guard.lean + 0.06 * dir * speed01;
      out.hFx += -s * 2 * speed01;
      out.hBx += s * 3 * speed01;
      out.w += s * 0.06 * speed01;
      out.head += -0.04 * dir * speed01;
      return out;
    },

    crouch(guard, out) {
      out = Pose.copy(guard, out);
      out.hy = -36; out.lean = guard.lean + 0.2; out.fFx += 4; out.fBx -= 4;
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
