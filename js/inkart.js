/* REPERCUSSION — ink character art.
 *
 * The procedural art layer that dresses the jointed fighter skeletons. Every
 * fighter keeps the same skeleton and animation (js/animations.js); this
 * module only decides how each bone, garment, head and accessory is inked.
 *
 * Visual rules (from the roster art):
 *  - bodies are black ink with a pale rim of moonlight around every shape,
 *    so they read against both dark arenas and pale menu cards;
 *  - one signature colour per fighter, used sparingly (cloth, eyes, trims);
 *  - white-ink line work for folds, plates and stitching;
 *  - distinct heads, builds and silhouettes, never a palette swap.
 *
 * Everything is drawn in a mirrored "frame" where the fighter always faces
 * +x (forward) and y points down, so painters are authored once. Cloth,
 * hair and capes are short verlet chains in stage space: they lag behind
 * movement, swing on turns and settle when the fighter stops. Portraits
 * (no previous frame) use the analytic rest shape instead.
 *
 * Cost per fighter: ~60 path fills, no shadows, no per-frame gradients
 * except a couple of glows, no allocations in the steady state.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ------------------------------------------------------------------
   * Shared palette
   * ------------------------------------------------------------------ */
  const INK = '#0b0b0d';
  const BODY = '#141417';
  const BACK = '#0a0a0c';
  // A soft rim of light, not an outline: fighters read as solid dark shapes.
  const RIM = 'rgba(214,206,196,0.58)';
  const RIM_BACK = 'rgba(190,184,176,0.26)';
  const LINE = 'rgba(214,208,198,0.42)';
  const FLASH = '#c9c2ba', FLASH_BACK = '#9d968f'; // hit flash
  /* Anatomy: limbs and garments are authored in "stick" widths; the
   * silhouette pass gives them believable mass. */
  const LIMB_K = 2.3;   // leg mass relative to the old brush width
  const ARM_K = 2.65;   // arms (a touch heroic so they read at play size)
  const WEAR_K = 1.5;   // garments over the legs and arms grow with them
  const HAND_K = 1.2, FOOT_K = 1.45, NECK_K = 1.55;
  const HEAD_K = 0.85;  // grounded proportions (no oversized heads)
  const SIL = { body: '#0d0d0f', back: '#0b0b0c', rim: 'rgba(70,70,78,0.9)', rimBack: 'rgba(60,60,66,0.5)', line: 'rgba(60,60,66,0.7)', cloth: '#0f0f11', cloth2: '#111113', metal: '#121214', metalHi: '#1a1a1d', accent: '#18181b', accent2: '#141416', eye: null, hair: '#0f0f11', skin: '#121214', glow: null };

  /* ------------------------------------------------------------------
   * Scratch state (reused every draw; nothing allocated per frame)
   * ------------------------------------------------------------------ */
  const J = {};      // joints in frame space (facing +x)
  const A = { B: {}, ctx: null, f: null, s: 1, t: 0, d: null, P: null, sil: false, rw: 2, dt: 1, stat: false, ux: 0, uy: -1, nx: 1, ny: 0, tl: 40, vx: 0, vy: 0, J };
  let PX = 0, PY = 0; // result of sp()

  /** Point along the spine (t: 0 hip → 1 shoulder), pushed `off` forward. */
  function sp(t, off) {
    PX = J.hipX + (J.shX - J.hipX) * t + A.nx * off;
    PY = J.hipY + (J.shY - J.hipY) * t + A.ny * off;
  }
  function lerpPt(ax, ay, bx, by, k) { PX = ax + (bx - ax) * k; PY = ay + (by - ay) * k; }

  /* ------------------------------------------------------------------
   * Brush primitives
   * ------------------------------------------------------------------ */
  function segPath(ctx, ax, ay, aw, bx, by, bw) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    ctx.moveTo(ax - nx * aw / 2, ay - ny * aw / 2); ctx.lineTo(bx - nx * bw / 2, by - ny * bw / 2);
    ctx.lineTo(bx + nx * bw / 2, by + ny * bw / 2); ctx.lineTo(ax + nx * aw / 2, ay + ny * aw / 2); ctx.closePath();
  }
  function dotPath(ctx, x, y, w) { ctx.moveTo(x + w / 2, y); ctx.arc(x, y, w / 2, 0, TAU); }
  /** Tapered stroke through 2–3 points, appended to the current path. */
  function brushPath(ctx, x1, y1, w1, x2, y2, w2, x3, y3, w3) {
    segPath(ctx, x1, y1, w1, x2, y2, w2); dotPath(ctx, x1, y1, w1); dotPath(ctx, x2, y2, w2);
    if (x3 !== undefined) { segPath(ctx, x2, y2, w2, x3, y3, w3); dotPath(ctx, x3, y3, w3); }
  }
  /** Rimmed brush stroke: a pale outline pass, then the fill. */
  function limb(fill, rim, x1, y1, w1, x2, y2, w2, x3, y3, w3) {
    const ctx = A.ctx, r = A.rw;
    if (rim) {
      ctx.fillStyle = rim; ctx.beginPath();
      brushPath(ctx, x1, y1, w1 + r, x2, y2, w2 + r, x3, y3, w3 === undefined ? undefined : w3 + r); ctx.fill();
    }
    ctx.fillStyle = fill; ctx.beginPath();
    brushPath(ctx, x1, y1, w1, x2, y2, w2, x3, y3, w3); ctx.fill();
  }

  /** Closed polygon / smooth blob from a flat point list. */
  const PTS = new Float32Array(96);
  let NP = 0;
  function P0() { NP = 0; }
  function pt(x, y) { PTS[NP++] = x; PTS[NP++] = y; }
  function polyPath(ctx, smooth) {
    const n = NP / 2;
    ctx.beginPath();
    if (!smooth) {
      ctx.moveTo(PTS[0], PTS[1]);
      for (let i = 1; i < n; i++) ctx.lineTo(PTS[i * 2], PTS[i * 2 + 1]);
      ctx.closePath(); return;
    }
    // quadratic through midpoints: a smooth closed curve
    const lx = PTS[(n - 1) * 2], ly = PTS[(n - 1) * 2 + 1];
    ctx.moveTo((lx + PTS[0]) / 2, (ly + PTS[1]) / 2);
    for (let i = 0; i < n; i++) {
      const x = PTS[i * 2], y = PTS[i * 2 + 1];
      const nx = PTS[((i + 1) % n) * 2], ny = PTS[((i + 1) % n) * 2 + 1];
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    ctx.closePath();
  }
  /** Fill the current point list, outlined with the rim (or a line colour). */
  function shape(fill, line, lw, smooth) {
    const ctx = A.ctx;
    polyPath(ctx, smooth);
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw === undefined ? A.rw : lw; ctx.stroke(); }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  }
  function stroke(col, w, x1, y1, x2, y2, x3, y3) {
    const ctx = A.ctx;
    ctx.strokeStyle = col; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    if (x3 !== undefined) ctx.quadraticCurveTo(x2, y2, x3, y3); else ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  function disc(x, y, r, fill, line, lw) {
    const ctx = A.ctx;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = lw === undefined ? A.rw : lw; ctx.stroke(); }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  }
  /** Soft glow without shadowBlur: two translucent discs. */
  function glow(x, y, r, col, a) {
    if (!col) return;
    const ctx = A.ctx, ga = ctx.globalAlpha;
    ctx.fillStyle = col;
    ctx.globalAlpha = ga * (a || 0.22); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.globalAlpha = ga * (a || 0.22) * 1.6; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.fill();
    ctx.globalAlpha = ga;
  }

  /* ------------------------------------------------------------------
   * Cloth: verlet chains in stage space
   * ------------------------------------------------------------------ */
  /**
   * A hanging chain of n points anchored at (ax, ay) in frame space. It rests
   * along (rdx, rdy) with a gentle sway and lags behind the fighter's motion.
   * Returns a Float32Array of frame-space points (owned by the chain).
   * opt: { stiff, grav, sway, sf (sway freq), ph (phase), damp }
   */
  function chain(key, ax, ay, n, seg, rdx, rdy, opt) {
    const f = A.f, fc = f.facing, s = A.s;
    const C = f._cloth || (f._cloth = {});
    let st = C[key];
    if (!st || st.n !== n) st = C[key] = { n, p: new Float32Array(n * 2), q: new Float32Array(n * 2), out: new Float32Array(n * 2), init: false };
    const ox = f.x || 0, oy = -(f.y || 0);
    const stiff = opt && opt.stiff !== undefined ? opt.stiff : 0.1;
    const grav = (opt && opt.grav !== undefined ? opt.grav : 0.35) * s;
    const swayA = (opt && opt.sway !== undefined ? opt.sway : 0.25) * seg;
    const sf = opt && opt.sf || 2.2, ph = opt && opt.ph || 0;
    const damp = opt && opt.damp || 0.86;
    const p = st.p, q = st.q, out = st.out, t = A.t;
    const rl = Math.hypot(rdx, rdy) || 1, rx0 = rdx / rl, ry0 = rdy / rl;
    const wax = ox + ax * fc, way = oy + ay;
    const reset = !st.init || A.stat || Math.abs(p[0] - wax) > 90 * s || Math.abs(p[1] - way) > 90 * s;
    st.init = true;
    const dt = A.dt;
    p[0] = q[0] = wax; p[1] = q[1] = way;
    for (let i = 1; i < n; i++) {
      const k = i / (n - 1);
      const sw = Math.sin(t * sf + i * 0.8 + ph) * swayA * k;
      const rx = ax + rx0 * seg * i - ry0 * sw, ry = ay + ry0 * seg * i + rx0 * sw;
      const wx = ox + rx * fc, wy = Math.min(0, oy + ry);
      const ix = i * 2;
      if (reset) { p[ix] = q[ix] = wx; p[ix + 1] = q[ix + 1] = wy; continue; }
      const vx = (p[ix] - q[ix]) * damp, vy = (p[ix + 1] - q[ix + 1]) * damp;
      q[ix] = p[ix]; q[ix + 1] = p[ix + 1];
      p[ix] += vx + (wx - p[ix]) * stiff * dt;
      p[ix + 1] += vy + ((wy - p[ix + 1]) * stiff + grav) * dt;
    }
    if (!reset) {
      for (let it = 0; it < 2; it++) {
        for (let i = 1; i < n; i++) {
          const ix = i * 2, dx = p[ix] - p[ix - 2], dy = p[ix + 1] - p[ix - 1];
          const d = Math.hypot(dx, dy) || 1, m = seg / d;
          p[ix] = p[ix - 2] + dx * m; p[ix + 1] = p[ix - 1] + dy * m;
          if (p[ix + 1] > 0) p[ix + 1] = 0; // never through the floor
        }
      }
    }
    for (let i = 0; i < n; i++) { out[i * 2] = (p[i * 2] - ox) * fc; out[i * 2 + 1] = p[i * 2 + 1] - oy; }
    return out;
  }

  /** Tapered ribbon along chain points (w0 at the root → w1 at the tip). */
  function ribbon(c, n, w0, w1, fill, line, jag) {
    const ctx = A.ctx;
    P0();
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < n; k++) {
        const i = side ? n - 1 - k : k;
        const x = c[i * 2], y = c[i * 2 + 1];
        const a = i > 0 ? i - 1 : 0, b = i < n - 1 ? i + 1 : n - 1;
        let tx = c[b * 2] - c[a * 2], ty = c[b * 2 + 1] - c[a * 2 + 1];
        const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2 * (side ? -1 : 1);
        if (jag && i === n - 1 && side === 0) {
          // ragged hem: three teeth across the end
          for (let z = 0; z < 3; z++) {
            const u = 1 - z / 2;
            pt(x - ty * w * u * 2 + w * 0.1 + tx * (z % 2 ? -jag : jag), y + tx * w * u * 2 + ty * (z % 2 ? -jag : jag));
          }
          pt(x + ty * w, y - tx * w);
          continue;
        }
        pt(x - ty * w, y + tx * w);
      }
    }
    if (NP > PTS.length - 4) NP = PTS.length - 4;
    shape(fill, line, line ? A.rw * 0.7 : 0, false);
  }

  /* ------------------------------------------------------------------
   * Body
   * ------------------------------------------------------------------ */
  const TORSO_K = 2.85; // torso widths are authored in body units, then widened
  const TORSO_KEYS = ['waist', 'belly', 'chest', 'sh', 'wBack', 'bBack', 'cBack', 'sBack'];
  const DEF_BUILD = { head: 1, neck: 1, arm: 1, leg: 1, hand: 1, foot: 1, waist: 3.0, belly: 3.2, chest: 4.0, sh: 3.4, wBack: 3.0, bBack: 2.8, cBack: 3.6, sBack: 3.2 };

  function torsoPath(grow) {
    const s = A.s, ctx = A.ctx;
    P0();
    sp(-0.04, A.B.waist * s + grow); pt(PX, PY);
    sp(0.38, A.B.belly * s + grow); pt(PX, PY);
    sp(0.74, A.B.chest * s + grow); pt(PX, PY);
    sp(1.0, A.B.sh * s + grow); pt(PX, PY);
    pt(J.neckX + A.nx * (1.6 * s + grow), J.neckY + A.ny * (1.6 * s + grow) - grow * 0.4);
    pt(J.neckX - A.nx * (1.6 * s + grow), J.neckY - A.ny * (1.6 * s + grow) - grow * 0.4);
    sp(1.0, -(A.B.sBack * s + grow)); pt(PX, PY);
    sp(0.74, -(A.B.cBack * s + grow)); pt(PX, PY);
    sp(0.38, -(A.B.bBack * s + grow)); pt(PX, PY);
    sp(-0.04, -(A.B.wBack * s + grow)); pt(PX, PY);
    polyPath(ctx, true);
  }
  function torso(fill, rim) {
    const ctx = A.ctx;
    if (rim) { torsoPath(A.rw / 2); ctx.fillStyle = rim; ctx.fill(); }
    torsoPath(0); ctx.fillStyle = fill; ctx.fill();
  }

  /**
   * Muscled limb: a smooth outline through shoulder/hip → elbow/knee → hand/
   * ankle with anatomical bulges (quads and calves, deltoid and forearm).
   * prof: [u, wPlus, wMinus] samples (u 0..1 on the upper segment, 1..2 on
   * the lower; widths as fractions of W, "plus" is the back of a leg / the
   * outside of an arm).
   */
  const LEG_PROF = [0, 0.5, 0.5, 0.45, 0.44, 0.56, 1, 0.31, 0.31, 1.3, 0.42, 0.29, 1.75, 0.25, 0.22, 2, 0.2, 0.2];
  const ARM_PROF = [0, 0.5, 0.48, 0.42, 0.44, 0.42, 1, 0.3, 0.3, 1.3, 0.38, 0.36, 2, 0.23, 0.23];
  const MP = new Float32Array(32);
  function musclePath(ax, ay, bx, by, cx, cy, W, prof, grow) {
    const ctx = A.ctx, n = prof.length / 3;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const u = prof[i * 3];
      let x, y, dx, dy;
      if (u <= 1) { x = ax + (bx - ax) * u; y = ay + (by - ay) * u; dx = bx - ax; dy = by - ay; }
      else { x = bx + (cx - bx) * (u - 1); y = by + (cy - by) * (u - 1); dx = cx - bx; dy = cy - by; }
      if (u === 1) { dx = cx - ax; dy = cy - ay; } // bisect at the joint
      const l = Math.hypot(dx, dy) || 1;
      MP[m++] = x; MP[m++] = y; MP[m++] = -dy / l; MP[m++] = dx / l;
    }
    P0();
    for (let i = 0; i < n; i++) { const w = prof[i * 3 + 1] * W + grow; pt(MP[i * 4] + MP[i * 4 + 2] * w, MP[i * 4 + 1] + MP[i * 4 + 3] * w); }
    for (let i = n - 1; i >= 0; i--) { const w = prof[i * 3 + 2] * W + grow; pt(MP[i * 4] - MP[i * 4 + 2] * w, MP[i * 4 + 1] - MP[i * 4 + 3] * w); }
    polyPath(ctx, true);
    // round caps and joint so the outline never pinches
    dotPath(ctx, ax, ay, (prof[1] + prof[2]) * W + grow * 2);
    dotPath(ctx, bx, by, 0.62 * W + grow * 2);
    dotPath(ctx, cx, cy, (prof[(n - 1) * 3 + 1] + prof[(n - 1) * 3 + 2]) * W + grow * 2);
  }
  function muscle(fill, rim, ax, ay, bx, by, cx, cy, W, prof) {
    const ctx = A.ctx;
    if (rim) { musclePath(ax, ay, bx, by, cx, cy, W, prof, A.rw * 0.5); ctx.fillStyle = rim; ctx.fill(); }
    musclePath(ax, ay, bx, by, cx, cy, W, prof, 0); ctx.fillStyle = fill; ctx.fill();
  }

  /** Boot / foot wedge at the end of a shin, pointing along the toe. */
  function foot(kx, ky, fx, fy, fill, rim, len, h) {
    const s = A.s, dx = fx - kx, dy = fy - ky, l = Math.hypot(dx, dy) || 1;
    const ux = dy / l, uy = -dx / l; // toe direction (shin rotated 90°)
    const L = (len || 7) * s * A.d.build.foot * FOOT_K, H = (h || 3.2) * s * 1.3;
    P0();
    pt(fx - ux * 2.4 * s - dx / l * H * 0.6, fy - uy * 2.4 * s - dy / l * H * 0.6);
    pt(fx + ux * L * 0.55 - dx / l * H * 0.8, fy + uy * L * 0.55 - dy / l * H * 0.8);
    pt(fx + ux * L, fy + uy * L + dy / l * 0.6);
    pt(fx + ux * L * 0.9 + dx / l * H * 0.35, fy + uy * L * 0.9 + dy / l * H * 0.35);
    pt(fx - ux * 2.8 * s + dx / l * H * 0.35, fy - uy * 2.8 * s + dy / l * H * 0.35);
    shape(fill, rim, A.rw, false);
  }

  /* ------------------------------------------------------------------
   * Shared garments / pieces (frame space; forward is +x)
   * ------------------------------------------------------------------ */
  /** A tube over a leg (trousers, hakama, greaves). len: fraction of shin covered. */
  function legTube(front, wTop, wKnee, wHem, len, fill, line) {
    const s = A.s;
    const kx = front ? J.kFx : J.kBx, ky = front ? J.kFy : J.kBy, fx = front ? J.ftFx : J.ftBx, fy = front ? J.ftFy : J.ftBy;
    const ex = kx + (fx - kx) * len, ey = ky + (fy - ky) * len;
    const k = s * WEAR_K;
    limb(fill, line, J.hipX, J.hipY, wTop * k, kx, ky, wKnee * k, ex, ey, wHem * k);
  }
  /** A sleeve or bracer over an arm segment. from/to in 0..2 (0 shoulder, 1 elbow, 2 hand). */
  function armTube(front, a, b, wa, wb, fill, line) {
    const s = A.s * WEAR_K;
    const ex = front ? J.eFx : J.eBx, ey = front ? J.eFy : J.eBy, hx = front ? J.hFx : J.hBx, hy = front ? J.hFy : J.hBy;
    const at = (u) => {
      if (u <= 1) { PX = J.shX + (ex - J.shX) * u; PY = J.shY + (ey - J.shY) * u; } else { PX = ex + (hx - ex) * (u - 1); PY = ey + (hy - ey) * (u - 1); }
    };
    if (a < 1 && b > 1) {
      at(a); const x1 = PX, y1 = PY; at(b); const x3 = PX, y3 = PY;
      limb(fill, line, x1, y1, wa * s, ex, ey, (wa + wb) / 2 * s, x3, y3, wb * s);
    } else {
      at(a); const x1 = PX, y1 = PY; at(b);
      limb(fill, line, x1, y1, wa * s, PX, PY, wb * s);
    }
  }
  /** Rounded shoulder plate. size in body units; spikes: count. */
  function pauldron(front, size, fill, line, spikes, hi) {
    const s = A.s, r = size * s;
    const ex = front ? J.eFx : J.eBx, ey = front ? J.eFy : J.eBy;
    const ang = Math.atan2(ey - J.shY, ex - J.shX);
    const ctx = A.ctx;
    ctx.save(); ctx.translate(J.shX + (front ? 0 : -1.5 * s), J.shY + (front ? 0 : -0.5 * s)); ctx.rotate(ang - Math.PI / 2);
    P0();
    pt(-r * 1.05, -r * 0.35); pt(-r * 0.7, -r * 1.0); pt(0, -r * 1.25); pt(r * 0.75, -r * 1.0); pt(r * 1.1, -r * 0.3);
    pt(r * 1.0, r * 0.55); pt(r * 0.25, r * 0.9); pt(-r * 0.55, r * 0.8); pt(-r * 1.0, r * 0.4);
    shape(fill, line, A.rw, true);
    if (hi) { stroke(hi, 1.2 * s, -r * 0.7, r * 0.15, 0, r * 0.55, r * 0.75, r * 0.2); stroke(hi, 1.2 * s, -r * 0.55, -r * 0.45, 0, -r * 0.05, r * 0.65, -r * 0.4); }
    if (spikes) {
      for (let i = 0; i < spikes; i++) {
        const a = -Math.PI * (0.25 + 0.5 * (i + 0.5) / spikes);
        const bx = Math.cos(a) * r * 0.9, by = Math.sin(a) * r * 1.05;
        P0(); pt(bx - r * 0.18, by + r * 0.05); pt(Math.cos(a) * r * 1.75, Math.sin(a) * r * 1.8); pt(bx + r * 0.18, by + r * 0.08);
        shape(fill, line, A.rw * 0.8, false);
      }
    }
    ctx.restore();
  }
  /**
   * Skirt / robe / coat skirt hanging from the waist and following the knees.
   * o: { top, len (1 = knee, 2 = ankle), flare, fill, line, back (extra length
   *      at the back), tatter, slit }
   */
  function skirt(o) {
    const s = A.s, b = A.d.build;
    const len = o.len || 1;
    const legPt = (front) => {
      const kx = front ? J.kFx : J.kBx, ky = front ? J.kFy : J.kBy, fx = front ? J.ftFx : J.ftBx, fy = front ? J.ftFy : J.ftBy;
      if (len <= 1) lerpPt(J.hipX, J.hipY, kx, ky, len); else lerpPt(kx, ky, fx, fy, len - 1);
    };
    const top = o.top === undefined ? 0.08 : o.top;
    const fl = (o.flare || 4) * s;
    P0();
    sp(top, -(A.B.wBack + 1.2) * s); const bx0 = PX, by0 = PY;
    pt(bx0, by0);
    sp(top, (A.B.waist + 1.4) * s); pt(PX, PY);
    legPt(true); const fxh = PX + fl, fyh = PY;
    legPt(false); const bxh = PX - fl - (o.back || 0) * s, byh = PY + (o.back || 0) * s * 0.4;
    // the hem is whichever leg is further forward / back
    const front = fxh > bxh ? [fxh, fyh] : [bxh + fl * 2, byh];
    const backP = fxh > bxh ? [bxh, byh] : [fxh - fl * 2, fyh];
    pt(front[0], front[1]);
    if (o.tatter) {
      const n = 4;
      for (let i = 1; i < n; i++) {
        const u = i / n;
        const x = front[0] + (backP[0] - front[0]) * u, y = front[1] + (backP[1] - front[1]) * u;
        pt(x + 1.5 * s, y + (i % 2 ? -o.tatter : o.tatter * 0.6) * s);
      }
    } else {
      pt((front[0] + backP[0]) / 2, Math.max(front[1], backP[1]) + 2 * s);
    }
    pt(backP[0], backP[1]);
    shape(o.fill, o.line, A.rw, !o.tatter);
    if (o.fold) {
      lerpPt(bx0, by0, backP[0], backP[1], 0.5);
      const ms = A.ctx.globalAlpha; A.ctx.globalAlpha = ms * 0.6;
      sp(top, (A.B.waist * 0.2) * s);
      stroke(o.fold, 1.1 * s, PX, PY, (PX + (front[0] + backP[0]) / 2) / 2, (PY + front[1]) / 2 + 2 * s, (front[0] + backP[0]) / 2, Math.max(front[1], backP[1]));
      A.ctx.globalAlpha = ms;
    }
  }
  /** Band around the waist (belt / sash). */
  function belt(fill, w, line, buckle) {
    const s = A.s, b = A.d.build;
    sp(0.1, (A.B.waist + 0.9) * s); const x1 = PX, y1 = PY;
    sp(0.1, -(A.B.wBack + 0.9) * s);
    limb(fill, line, PX, PY, w * s, x1, y1, w * s);
    if (buckle) { sp(0.1, (A.B.waist + 0.7) * s); disc(PX, PY, 1.8 * s, buckle, null); }
  }
  /** Neck wrap with two trailing tails (scarf). */
  function scarf(key, col, len, w, line) {
    const s = A.s;
    const ax = J.neckX - 1.5 * s, ay = J.neckY + 1.5 * s;
    const n = 6, seg = len * s / (n - 1);
    const sp0 = 0.6 + Math.min(1, Math.abs(A.vx) / 4);
    const c1 = chain(key + 'a', ax, ay, n, seg, -1, 0.55 / sp0, { stiff: 0.07, sway: 0.35, sf: 6, grav: 0.28 });
    ribbon(c1, n, w * s, w * 0.55 * s, col, line, 1.5 * s);
    const c2 = chain(key + 'b', ax, ay + 1 * s, n - 1, seg * 0.85, -1, 0.85 / sp0, { stiff: 0.07, sway: 0.4, sf: 5.2, ph: 1.7, grav: 0.3 });
    ribbon(c2, n - 1, w * 0.85 * s, w * 0.45 * s, col, line, 1.5 * s);
  }
  function scarfWrap(col, line) {
    const s = A.s;
    limb(col, line, J.neckX - 3 * s, J.neckY + 1.5 * s, 4.2 * s, J.neckX + 3 * s, J.neckY + 0.5 * s, 4.2 * s);
  }
  /** A cape hanging from the upper back. */
  function cape(key, o) {
    const s = A.s, n = o.n || 6;
    sp(0.97, -(A.B.sBack + 0.5) * s);
    const ax = PX, ay = PY;
    const run = Math.min(1, Math.abs(A.vx) / 5);
    const seg = o.len * s / (n - 1);
    const c = chain(key, ax, ay, n, seg, -0.35 - run * 0.9, 1, { stiff: o.stiff || 0.09, sway: 0.18, sf: 1.8, grav: 0.4 });
    ribbon(c, n, o.w0 * s, o.w1 * s, o.fill, o.line, o.jag ? o.jag * s : 0);
    if (o.lining) {
      const ctx = A.ctx, ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * 0.9;
      stroke(o.lining, 1.6 * s, c[0] + 1.5 * s, c[1], c[(n >> 1) * 2] + 1.5 * s, c[(n >> 1) * 2 + 1], c[(n - 1) * 2] + o.w1 * 0.4 * s, c[(n - 1) * 2 + 1]);
      ctx.globalAlpha = ga;
    }
    return c;
  }
  /** Strand of hair / tail / ribbon from a point. */
  function strand(key, x, y, n, len, dx, dy, w0, w1, col, line, opt) {
    const c = chain(key, x, y, n, len * A.s / (n - 1), dx, dy, opt);
    ribbon(c, n, w0 * A.s, w1 * A.s, col, line, 0);
    return c;
  }
  /** Bandage stripes along an arm segment. */
  function wraps(front, col, n, a, b) {
    const s = A.s;
    const ex = front ? J.eFx : J.eBx, ey = front ? J.eFy : J.eBy, hx = front ? J.hFx : J.hBx, hy = front ? J.hFy : J.hBy;
    const dx = hx - ex, dy = hy - ey, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const ctx = A.ctx;
    ctx.strokeStyle = col; ctx.lineWidth = 1.1 * s; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const u = (a || 0.35) + ((b || 0.92) - (a || 0.35)) * i / Math.max(1, n - 1);
      const x = ex + dx * u, y = ey + dy * u, w = 3.4 * s;
      ctx.moveTo(x - nx * w + dx / l * 1.2 * s, y - ny * w + dy / l * 1.2 * s); ctx.lineTo(x + nx * w - dx / l * 1.2 * s, y + ny * w - dy / l * 1.2 * s);
    }
    ctx.stroke();
  }
  /** Fist / glove at a hand. */
  function hand(front, fill, rim, size) {
    const x = front ? J.hFx : J.hBx, y = front ? J.hFy : J.hBy;
    const ex = front ? J.eFx : J.eBx, ey = front ? J.eFy : J.eBy;
    const r = (size || 2.6) * A.s * A.d.build.hand * HAND_K;
    // a closed fist: longer along the forearm than across it, knuckles squared off
    const dx = x - ex, dy = y - ey, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
    const cx = x + ux * r * 0.25, cy = y + uy * r * 0.25, L = r * 1.12, W = r * 0.86;
    P0();
    pt(cx - ux * L * 0.9 + nx * W * 0.7, cy - uy * L * 0.9 + ny * W * 0.7); // wrist
    pt(cx + ux * L * 0.55 + nx * W, cy + uy * L * 0.55 + ny * W);
    pt(cx + ux * L + nx * W * 0.45, cy + uy * L + ny * W * 0.45); // knuckles
    pt(cx + ux * L - nx * W * 0.55, cy + uy * L - ny * W * 0.55);
    pt(cx + ux * L * 0.35 - nx * W, cy + uy * L * 0.35 - ny * W); // thumb
    pt(cx - ux * L * 0.9 - nx * W * 0.7, cy - uy * L * 0.9 - ny * W * 0.7);
    shape(fill, rim, A.rw, true);
  }

  /* ------------------------------------------------------------------
   * Head helpers. Head painters work in head units: origin at the head
   * centre, radius 1, facing +x, tilted with the head.
   * ------------------------------------------------------------------ */
  let HR = 10;
  function headBegin(scale) {
    const ctx = A.ctx, f = A.f;
    const r = J.headR * (scale || A.d.build.head) * HEAD_K;
    HR = r;
    const tilt = (f.pose.lean + f.pose.head + (f.pose.rot || 0));
    ctx.save();
    ctx.translate(J.headX, J.headY + (r - J.headR) * 0.35);
    ctx.rotate(tilt);
    ctx.scale(r, r);
  }
  function headEnd() { A.ctx.restore(); }
  const U = () => A.rw / HR; // rim width in head units
  function hdisc(fill, rim) { disc(0, 0, 1, fill, rim === undefined ? A.P.rim : rim, U()); }
  /** Glowing eye. style: 'slit' | 'dot' | 'visor' | 'angry' | 'round' */
  function eye(x, y, style, col, size) {
    if (!col) return;
    const ctx = A.ctx, z = size || 1;
    glow(x, y, 0.42 * z, col, 0.14);
    ctx.fillStyle = col; ctx.strokeStyle = col;
    if (style === 'dot' || style === 'round') { ctx.beginPath(); ctx.arc(x, y, (style === 'round' ? 0.2 : 0.15) * z, 0, TAU); ctx.fill(); return; }
    if (style === 'visor') { ctx.fillRect(x - 0.36 * z, y - 0.07 * z, 0.62 * z, 0.14 * z); return; }
    ctx.beginPath();
    if (style === 'angry') { ctx.moveTo(x - 0.3 * z, y - 0.14 * z); ctx.lineTo(x + 0.32 * z, y + 0.02 * z); ctx.lineTo(x - 0.22 * z, y + 0.1 * z); }
    else { ctx.moveTo(x - 0.3 * z, y - 0.06 * z); ctx.lineTo(x + 0.34 * z, y - 0.02 * z); ctx.lineTo(x - 0.26 * z, y + 0.09 * z); }
    ctx.closePath(); ctx.fill();
  }
  function hshape(fill, line, smooth, lw) { shape(fill, line, lw === undefined ? U() : lw, smooth); }

  /* ------------------------------------------------------------------
   * Weapon: inked by stamping a dark copy around it, then the colours.
   * ------------------------------------------------------------------ */
  const INK_COLORS = { noTint: true, metal: INK, metalDark: INK, handle: INK, glint: INK, accent: INK, facing: 1, ext: 0, time: 0 };
  const RIM_COLORS = { noTint: true, metal: RIM, metalDark: RIM, handle: RIM, glint: RIM, accent: RIM, facing: 1, ext: 0, time: 0 };
  const STAMP = [1, 0, -1, 0, 0, 1, 0, -1];
  // under sustained load (slow phones) the outline drops to two diagonal stamps
  const STAMP_LITE = [0.8, 0.8, -0.8, -0.8];
  let loadAvg = 1; // smoothed frame interval in 60 fps frames
  function weapon(wp, x, y, dx, dy, colors) {
    const ctx = A.ctx, s = A.s;
    if (wp.draw === 'none') return REP.drawWeapon(ctx, wp, x, y, dx, dy, s, colors);
    if (!A.flat) {
      const stamp = (C, o) => {
        C.ext = colors.ext; C.time = colors.time; C.facing = 1;
        const S = loadAvg > 1.35 && !A.stat ? STAMP_LITE : STAMP;
        for (let i = 0; i < S.length; i += 2) REP.drawWeapon(ctx, wp, x + S[i] * o, y + S[i + 1] * o, dx, dy, s, C);
      };
      if (!A.sil) stamp(RIM_COLORS, 1.9 * s);
      stamp(INK_COLORS, 1.05 * s);
    }
    // blade steel and fittings keep their colours (edges must read in play)
    toneOff = true;
    try { return REP.drawWeapon(ctx, wp, x, y, dx, dy, s, colors); } finally { toneOff = false; }
  }

  /* ------------------------------------------------------------------
   * Main entry
   * ------------------------------------------------------------------ */
  const PAL = {};
  function palette(f, d) {
    const L = f.look, sil = f.silhouette;
    if (sil) return SIL;
    const p = PAL;
    const accent = f.altColors ? (d.alt || L.accent) : L.accent;
    p.body = d.body || BODY; p.back = d.backCol || BACK;
    p.rim = d.rim || RIM; p.rimBack = RIM_BACK; p.line = d.line || LINE;
    p.cloth = d.cloth || '#26262b'; p.cloth2 = d.cloth2 || '#3a3a40';
    p.metal = d.metal || '#4a4d55'; p.metalHi = d.metalHi || '#9aa0aa';
    p.accent = accent; p.accent2 = (f.altColors && d.alt2) || d.accent2 || accent;
    p.eye = d.eye || '#f2efe9'; p.hair = d.hair || p.body; p.skin = d.skin || p.body; p.glow = d.glow || accent;
    p.accentDeep = deepen(accent);
    if (f.flash > 0) { p.body = FLASH; p.back = FLASH_BACK; p.cloth = FLASH; p.skin = FLASH; p.hair = FLASH_BACK; }
    return p;
  }

  const SPECTRAL = { noTint: true, metal: '#e6fbff', metalDark: '#5fb8e0', handle: '#8fe3ff', glint: '#ffffff', accent: '#8fe3ff' };
  const SIL_W = { noTint: true, metal: '#1c1c1f', metalDark: '#111113', handle: '#141416', glint: '#26262a', accent: '#1d1d20' };

  /* Silhouettes (locked portraits, the menu hero) must hide every colour,
   * including the ones designs paint directly, so the context is wrapped and
   * any colour outside the silhouette palette is mapped to ink. Portraits
   * only: matches never take this path. */
  const SIL_SET = new Set();
  for (const k in SIL) if (SIL[k]) SIL_SET.add(SIL[k]);
  for (const k in SIL_W) SIL_SET.add(SIL_W[k]);
  const silMap = new Map();
  function silColor(v) {
    if (typeof v !== 'string') return SIL.body;
    if (SIL_SET.has(v)) return v;
    let c = silMap.get(v);
    if (c) return c;
    let r = 0, g = 0, b = 0;
    if (v[0] === '#') {
      const h = v.length === 4 ? v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : v.slice(1, 7);
      r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    } else {
      const m = v.match(/[\d.]+/g);
      if (m) { r = +m[0]; g = +m[1]; b = +m[2]; }
    }
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    c = lum > 0.5 ? SIL.metalHi : SIL.cloth;
    silMap.set(v, c);
    return c;
  }
  let silProxy = null, silTarget = null;
  const silBound = new Map();
  function silCtx(ctx) {
    if (silTarget === ctx) return silProxy;
    silTarget = ctx; silBound.clear();
    silProxy = new Proxy(ctx, {
      get(t, k) {
        const v = Reflect.get(t, k, t);
        if (typeof v !== 'function') return v;
        let fn = silBound.get(k);
        if (!fn) { fn = v.bind(t); silBound.set(k, fn); }
        return fn;
      },
      set(t, k, v) {
        if (k === 'fillStyle' || k === 'strokeStyle') v = silColor(v);
        return Reflect.set(t, k, v, t);
      }
    });
    return silProxy;
  }

  /* Ink tone: every colour a design paints is pushed down to a deep charcoal
   * that keeps a trace of its hue (cloth, leather, armour plates), so the
   * fighter reads as one dark silhouette. Only the signature accent, eyes,
   * glows, blade metal, rim light and white-ink detail stay bright. The
   * context is wrapped (fill/stroke colours remapped, cached) for matches and
   * portraits alike; locked silhouettes use the stricter SIL palette. */
  function rgbOf(v) {
    let r = 0, g = 0, b = 0, a = 1;
    if (v[0] === '#') {
      const h = v.length === 4 ? v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : v.slice(1, 7);
      r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    } else {
      const m = v.match(/[\d.]+/g);
      if (!m) return null;
      r = +m[0]; g = +m[1]; b = +m[2]; if (m[3] !== undefined) a = +m[3];
    }
    return [r, g, b, a];
  }
  const toneMap = new Map();
  function toneOf(v) {
    let c = toneMap.get(v);
    if (c) return c;
    const q = rgbOf(v);
    if (!q) { toneMap.set(v, v); return v; }
    const [r, g, b, a] = q;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 510;
    // keep a little of the hue, compress the value into the ink range
    const L = 0.045 + l * 0.15, k = mx > 0 ? L / Math.max(0.001, l) : 0;
    const sat = 0.55;
    const grey = (r + g + b) / 3;
    const ch = (x) => Math.round(Math.min(255, Math.max(0, (grey + (x - grey) * sat) * k)));
    c = `rgba(${ch(r)},${ch(g)},${ch(b)},${a})`;
    toneMap.set(v, c);
    return c;
  }
  /** A deep version of an accent for large garments (the bright accent stays for trims). */
  const deepMap = new Map();
  function deepen(v) {
    if (typeof v !== 'string') return v;
    let c = deepMap.get(v);
    if (c) return c;
    const q = rgbOf(v);
    c = q ? `rgb(${Math.round(q[0] * 0.36 + 9)},${Math.round(q[1] * 0.36 + 9)},${Math.round(q[2] * 0.36 + 11)})` : v;
    deepMap.set(v, c);
    return c;
  }
  const KEEP = new Set([RIM, RIM_BACK, LINE, FLASH, FLASH_BACK, '#ffffff', '#fff', '#f2efe9', '#e8c26a', '#ff2a44', '#d0142c', '#8fe3ff']);
  const keepNow = new Set();
  let toneProxy = null, toneTarget = null, toneOff = false;
  const toneBound = new Map();
  function toneCtx(ctx) {
    if (toneTarget === ctx) return toneProxy;
    toneTarget = ctx; toneBound.clear();
    toneProxy = new Proxy(ctx, {
      get(t, k) {
        const v = Reflect.get(t, k, t);
        if (typeof v !== 'function') return v;
        let fn = toneBound.get(k);
        if (!fn) { fn = v.bind(t); toneBound.set(k, fn); }
        return fn;
      },
      set(t, k, v) {
        if (!toneOff && (k === 'fillStyle' || k === 'strokeStyle') && typeof v === 'string' && !KEEP.has(v) && !keepNow.has(v)) v = toneOf(v);
        return Reflect.set(t, k, v, t);
      }
    });
    return toneProxy;
  }
  function keepColours(P, C, L) {
    keepNow.clear();
    for (const v of [P.accent, P.accent2, P.accentDeep, P.glow, P.eye, L.trail, L.accent]) if (v) keepNow.add(v);

  }

  function draw(ctx, f, R) {
    if (f.silhouette) ctx = silCtx(ctx);
    const j = f.joints, fc = f.facing;
    let d = (f.def && f.def.custom && f.def.spec) ? customDesign(f.def.spec) : (DESIGNS[f.charId] || DESIGNS.duelist);
    if (f.charId === 'vharzun' && f.isBoss) d = DESIGNS.vharzun_boss;
    if (!d.build._full) d.build = Object.assign({}, DEF_BUILD, d.build, { _full: true });
    // un-mirror the joints into frame space
    for (const k in j) {
      if (k === '_tmp') continue;
      const c = k.charCodeAt(k.length - 1);
      J[k] = (c === 88 || c === 120) /* X or x */ ? j[k] * fc : j[k];
    }
    const s = f.scale;
    A.ctx = ctx; A.f = f; A.s = s; A.d = d; A.t = f.time || 0; A.sil = !!f.silhouette; A.flat = !!(R && R.flat);
    A.stat = !!f.portrait;
    A.rw = 1.7 * s * (d.rimW || 1);
    A.vx = (f.vx || 0) * fc; A.vy = f.vy || 0;
    const now = (typeof performance !== 'undefined' ? performance.now() : 0);
    A.dt = f._artLast ? clamp((now - f._artLast) / 16.667, 0, 2.5) : 1;
    if (!A.stat && f._artLast) loadAvg += (A.dt - loadAvg) * 0.02;
    f._artLast = now;
    const dx = J.shX - J.hipX, dy = J.shY - J.hipY, l = Math.hypot(dx, dy) || 1;
    A.ux = dx / l; A.uy = dy / l; A.nx = -A.uy; A.ny = A.ux; A.tl = l;
    // keep "forward" pointing forward even when the torso folds past horizontal
    if (A.nx < 0 && Math.abs(A.ny) < 0.5 && !(f.pose.rot)) { /* deep forward bows still read fine */ }
    const bk = (1 + (f.bulk || 0) * 0.6) * TORSO_K, B = A.B;
    for (let i = 0; i < TORSO_KEYS.length; i++) B[TORSO_KEYS[i]] = d.build[TORSO_KEYS[i]] * bk;
    const P = A.P = (d.palette || palette)(f, d);

    ctx.save();
    if (f.alpha !== undefined && f.alpha < 1) ctx.globalAlpha *= f.alpha;
    ctx.scale(fc, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    const L = f.look, wpn = f.weapon;
    let C;
    if (A.sil) C = SIL_W;
    else if (f.spectral > 0) C = SPECTRAL;
    else {
      // weapon colours, cached per look (boss forms swap looks) and per mirror colour
      if (f._cLook !== L || f._cAlt !== !!f.altColors) {
        f._cLook = L; f._cAlt = !!f.altColors;
        f._colors = { metal: L.metal, metalDark: L.metalDark, handle: L.handle, glint: L.glint, accent: f.altColors ? (d.alt || L.accent) : L.accent };
      }
      C = f._colors;
    }
    C.facing = 1; C.ext = f.extend || 0; C.time = f.time;
    if (!A.sil) {
      keepColours(P, C, L);
      if (d.keep) for (const v of d.keep) keepNow.add(v);
      ctx = A.ctx = toneCtx(ctx);
    }

    const b = d.build;
    const lw = 4.3 * s;

    // ---- behind the figure ----
    if (d.fxBack && !A.sil) d.fxBack(A, P);
    if (d.behind) d.behind(A, P);

    // ---- back leg, back arm ----
    A.legK = 1; A.armK = 1;
    if (d.adjust) d.adjust(A, f);
    const legW = lw * b.leg * A.legK, armW = lw * 0.92 * b.arm * A.armK;
    muscle(P.back, P.rimBack, J.hipX, J.hipY, J.kBx, J.kBy, J.ftBx, J.ftBy, legW * LIMB_K, LEG_PROF);
    if (d.legB) d.legB(A, P); else foot(J.kBx, J.kBy, J.ftBx, J.ftBy, P.back, P.rimBack);
    muscle(P.back, P.rimBack, J.shX, J.shY, J.eBx, J.eBy, J.hBx, J.hBy, armW * ARM_K, ARM_PROF);
    if (d.armB) d.armB(A, P);
    if (wpn.grip === 'dual') {
      if (f.spectral > 0) glowOn(ctx, f, s);
      weapon(wpn, J.hBx, J.hBy, J.wBdx, J.wBdy, C);
      if (f.spectral > 0) ctx.restore();
    }
    if (d.handB) d.handB(A, P); else if (wpn.grip !== 'two') hand(false, P.back, P.rimBack);

    // ---- front leg, torso, garments ----
    muscle(P.body, P.rim, J.hipX, J.hipY, J.kFx, J.kFy, J.ftFx, J.ftFy, legW * LIMB_K, LEG_PROF);
    if (d.legF) d.legF(A, P); else foot(J.kFx, J.kFy, J.ftFx, J.ftFy, P.body, P.rim);
    if (d.lowerBack) d.lowerBack(A, P);
    torso(P.body, P.rim);
    if (d.lower) d.lower(A, P);
    if (d.torso) d.torso(A, P);
    // neck
    limb(P.skin, null, J.shX, J.shY, 2.6 * s * b.neck * NECK_K, J.neckX, J.neckY, 2.4 * s * b.neck * NECK_K);

    // ---- head ----
    if (d.head) d.head(A, P); else { headBegin(); hdisc(P.body); eye(0.45, -0.1, 'slit', P.eye); headEnd(); }

    // ---- weapon, front arm ----
    if (f.spectral > 0) glowOn(ctx, f, s);
    const tip = weapon(wpn, J.hFx, J.hFy, J.wdx, J.wdy, C);
    if (f.spectral > 0) ctx.restore();
    f.tipX = tip.x * fc; f.tipY = tip.y;
    const big = f.monsterArm || 0;
    const aw = armW * (1 + big * 1.25);
    muscle(f.armColor && !A.sil ? f.armColor : P.body, P.rim, J.shX, J.shY, J.eFx, J.eFy, J.hFx, J.hFy, aw * ARM_K, ARM_PROF);
    if (d.armF) d.armF(A, P);
    if (d.handF) d.handF(A, P); else if (wpn.draw !== 'fist') hand(true, P.body, P.rim);
    if (d.front) d.front(A, P);
    if (d.fxFront && !A.sil) d.fxFront(A, P);

    // dizzy stars when guard-broken
    if (f.state === 'stunned' && !A.sil) {
      for (let i = 0; i < 3; i++) {
        const a = f.time * 5 + i * 2.1;
        ctx.fillStyle = i % 2 ? '#e8c26a' : '#f2efe9';
        star(ctx, J.headX + Math.cos(a) * 14 * s, J.headY - J.headR - 8 * s + Math.sin(a) * 4 * s, 3.2 * s);
      }
    }
    ctx.restore();
  }

  function glowOn(ctx, f, s) {
    ctx.save();
    ctx.globalAlpha *= f.spectral;
    ctx.shadowColor = '#8fe3ff'; ctx.shadowBlur = 14 * s;
  }
  function star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }

  /* ==================================================================
   * THE ROSTER
   * Each design: build (proportions), palette, and layer painters:
   *   fxBack, behind, legB, armB, handB, legF, lowerBack, lower, torso,
   *   head, armF, handF, front, fxFront
   * ================================================================== */
  const DESIGNS = {};

  /* ---------------- THE DUELIST ----------------
   * Lean swordsman: wild swept-back hair with a red-corded topknot, a long
   * crimson scarf that streams behind every dash, dark gi and hakama. */
  DESIGNS.duelist = {
    build: { head: 1.0, arm: 0.9, leg: 0.92, waist: 2.6, belly: 2.6, chest: 3.5, sh: 3.0, wBack: 2.6, bBack: 2.4, cBack: 3.0, sBack: 2.8 },
    cloth: '#1d1d21', cloth2: '#2c2c32', eye: '#ffffff', alt: '#e8e2d8',
    behind(A, P) {
      scarf('sc', P.accent, 44, 4.2, P.rim);
    },
    lower(A, P) {
      legTube(false, 6.5, 6.8, 8.5, 0.82, P.cloth, P.rimBack);
      legTube(true, 6.5, 6.8, 8.5, 0.82, P.cloth, P.rim);
      skirt({ top: 0.1, len: 0.55, flare: 2, fill: P.cloth, line: P.rim });
    },
    torso(A, P) {
      const s = A.s;
      // gi lapel and red sash with a hanging tail
      sp(0.95, 1.8 * s); const x1 = PX, y1 = PY; sp(0.3, -1.2 * s);
      stroke(P.line, 1.2 * s, x1, y1, PX, PY);
      belt(P.accent, 3.4, P.rim);
      sp(0.1, -(A.B.wBack + 0.5) * s);
      strand('sash', PX, PY, 4, 13, -0.5, 1, 3, 1.6, P.accent, P.rim, { sway: 0.3, sf: 4 });
      scarfWrap(P.accent, P.rim);
    },
    head(A, P) {
      headBegin();
      const sw = clamp(-A.vx * 0.04, -0.25, 0.25) + Math.sin(A.t * 3) * 0.03;
      P0();
      pt(0.55, -0.8); pt(0.1, -1.05); pt(-0.1 + sw, -1.62); pt(-0.32, -1.05); pt(-1.15 + sw, -1.5); pt(-0.85, -0.78);
      pt(-1.85 + sw * 1.4, -0.95); pt(-1.0, -0.4); pt(-1.75 + sw * 1.4, -0.12); pt(-0.95, 0.12); pt(-1.3 + sw, 0.55); pt(-0.7, 0.62);
      hshape(P.hair, P.rim, false);
      hdisc(P.body, null);
      // topknot with a red cord
      disc(-0.55, -1.08, 0.3, P.hair, P.rim, U());
      stroke(P.accent, 0.16, -0.55, -0.85, -0.9, -0.8, -1.25, -0.45);
      eye(0.45, -0.08, 'angry', P.eye, 1.05);
      headEnd();
    },
    armF(A, P) { wraps(true, P.line, 3, 0.45, 0.85); }
  };

  /* ---------------- THE WARDEN ----------------
   * A walking gaol door: barred great helm, massive layered shoulders, iron
   * ring of keys at the hip, plated skirt. Broad and square. */
  DESIGNS.warden = {
    build: { head: 1.1, arm: 1.3, leg: 1.25, hand: 1.3, foot: 1.25, waist: 4.6, belly: 5.2, chest: 6.4, sh: 5.4, wBack: 4.4, bBack: 4.6, cBack: 5.6, sBack: 5.2 },
    cloth: '#1b2233', metal: '#2a3b5c', metalHi: '#6f8fc4', eye: '#bfe0ff', alt: '#c9a14a',
    behind(A, P) {
      pauldron(false, 7.2, P.metal, P.rimBack, 0, null);
      cape('cp', { len: 30, w0: 12, w1: 18, fill: '#101318', line: P.rimBack, jag: 3, n: 5 });
    },
    legB(A, P) { legTube(false, 7, 7.2, 8, 1, P.metal, P.rimBack); foot(J.kBx, J.kBy, J.ftBx, J.ftBy, P.metal, P.rimBack, 9, 4); },
    legF(A, P) { legTube(true, 7, 7.2, 8, 1, P.metal, P.rim); foot(J.kFx, J.kFy, J.ftFx, J.ftFy, P.metal, P.rim, 9, 4); disc(J.kFx, J.kFy, 3.4 * A.s, P.metal, P.rim); },
    lower(A, P) {
      skirt({ top: 0.12, len: 0.62, flare: 3, fill: P.metal, line: P.rim, tatter: 1.5 });
      // ring of keys
      const s = A.s; sp(0.08, (A.B.waist + 1) * s);
      const kx = PX + 1 * s, ky = PY + 5 * s, sw = Math.sin(A.t * 4) * 1.5 * s - A.vx * 0.3;
      disc(kx + sw, ky, 3 * s, null, P.metalHi, 1.3 * s);
      stroke(P.metalHi, 1.4 * s, kx + sw, ky + 3 * s, kx + sw + 0.5 * s, ky + 8 * s);
      stroke(P.metalHi, 1.4 * s, kx + sw - 2 * s, ky + 2.5 * s, kx + sw - 3.5 * s, ky + 7 * s);
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.metal, P.rim, 0.15, 1.0, 0.9);
      sp(0.55, 0); const cx = PX, cy = PY;
      stroke(P.metalHi, 1.3 * s, cx - A.ux * 6 * s, cy - A.uy * 6 * s, cx + A.ux * 6 * s, cy + A.uy * 6 * s);
      belt('#0e0f12', 4, P.rim, P.metalHi);
    },
    head(A, P) {
      headBegin();
      // great helm with a barred visor and a short crest blade
      P0(); pt(-0.25, -1.1); pt(0.15, -1.75); pt(0.35, -1.1); hshape(P.metal, P.rim, false);
      P0(); pt(-1.05, 1.05); pt(-1.1, -0.5); pt(-0.75, -1.15); pt(0.35, -1.25); pt(1.05, -0.75); pt(1.12, 0.3); pt(1.0, 1.1);
      hshape(P.metal, P.rim, true);
      A.ctx.fillStyle = '#05070b'; A.ctx.fillRect(0.12, -0.45, 1.0, 0.85);
      eye(0.6, -0.12, 'visor', P.eye, 1.1);
      A.ctx.fillStyle = P.metal;
      for (let i = 0; i < 3; i++) A.ctx.fillRect(0.28 + i * 0.28, -0.45, 0.09, 0.85);
      stroke(P.metalHi, 0.07, -0.7, -0.85, 0.2, -1.05, 0.9, -0.7);
      headEnd();
    },
    armF(A, P) { armTube(true, 1.15, 2, 6.6, 6, P.metal, P.rim); },
    handF() {},
    front(A, P) { pauldron(true, 7.8, P.metal, P.rim, 0, P.metalHi); }
  };

  /** Breast plate over the torso (from t0 to t1, k = width factor). */
  function torsoPlate(fill, line, t0, t1, k) {
    const s = A.s;
    P0();
    sp(t0, A.B.waist * k * s + 0.6 * s); pt(PX, PY);
    sp((t0 + t1) / 2, A.B.belly * k * s + 0.8 * s); pt(PX, PY);
    sp(t1 * 0.85, A.B.chest * k * s + 0.8 * s); pt(PX, PY);
    sp(t1, A.B.sh * k * s); pt(PX, PY);
    sp(t1, -A.B.sBack * k * s); pt(PX, PY);
    sp(t1 * 0.85, -A.B.cBack * k * s - 0.6 * s); pt(PX, PY);
    sp(t0, -A.B.wBack * k * s - 0.6 * s); pt(PX, PY);
    shape(fill, line, A.rw, true);
  }

  /* ---------------- SERAPH VALE ----------------
   * A fallen choir-girl: rounded hood with a crimson lining, a broken halo
   * hovering behind, a white ruff collar and a short torn choir robe. */
  DESIGNS.seraph = {
    build: { head: 0.95, arm: 0.82, leg: 0.85, waist: 2.2, belly: 2.3, chest: 3.0, sh: 2.6, wBack: 2.3, bBack: 2.1, cBack: 2.7, sBack: 2.5, foot: 0.85 },
    cloth: '#1a1418', cloth2: '#efe9e0', eye: '#ff3048', alt: '#efe9e0',
    fxBack(A, P) {
      // broken halo floating behind the head
      const s = A.s, ctx = A.ctx;
      const r = J.headR * A.d.build.head;
      const hx = J.headX - 3 * s, hy = J.headY - r * 2.1 + Math.sin(A.t * 2) * 1.2 * s;

      for (let k = 0; k < 2; k++) {
        ctx.strokeStyle = k ? P.accent : '#0a0809'; ctx.lineWidth = (k ? 2.2 : 4.6) * s;
        ctx.beginPath(); ctx.ellipse(hx, hy, 12 * s, 3.8 * s, -0.22, 0.25, Math.PI * 1.5); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(hx, hy, 12 * s, 3.8 * s, -0.22, Math.PI * 1.68, Math.PI * 2.08); ctx.stroke();
      }
    },
    behind(A, P) {
      cape('cp', { len: 24, w0: 8, w1: 13, fill: P.cloth, line: P.rim, jag: 3, lining: P.accent, n: 5 });
      scarf('sc', P.accent, 26, 2.8, P.rim);
    },
    lower(A, P) { skirt({ top: 0.12, len: 0.8, flare: 3.5, fill: P.cloth, line: P.rim, tatter: 2.5 }); },
    torso(A, P) {
      const s = A.s;
      // white ruff collar
      for (let i = -1; i <= 1; i++) disc(J.neckX + i * 2.2 * s, J.neckY + 1.6 * s - Math.abs(i) * 0.3 * s, 2.2 * s, P.cloth2, P.rim, A.rw * 0.6);
      sp(0.6, 0); const x = PX, y = PY; sp(0.15, 0);
      stroke(P.accent, 1.4 * s, x, y, PX, PY); // stitched cross on the robe
      lerpPt(x, y, PX, PY, 0.3);
      stroke(P.accent, 1.4 * s, PX - A.nx * 2.2 * s, PY - A.ny * 2.2 * s, PX + A.nx * 2.2 * s, PY + A.ny * 2.2 * s);
    },
    head(A, P) {
      headBegin();
      // rounded hood swept back into a point
      P0(); pt(0.95, 0.75); pt(1.1, -0.55); pt(0.55, -1.35); pt(-0.5, -1.45); pt(-1.35, -0.75); pt(-2.0, 0.2); pt(-1.25, 0.6); pt(-0.6, 1.25);
      hshape(P.cloth, P.rim, true);
      P0(); pt(0.82, 0.55); pt(0.9, -0.5); pt(0.35, -1.0); pt(-0.25, -0.5); pt(-0.1, 0.6);
      hshape(P.accent, null, true);
      disc(0.3, -0.05, 0.62, '#060506', null);
      eye(0.52, -0.12, 'slit', P.eye, 0.9);
      eye(0.12, -0.12, 'dot', P.eye, 0.7);
      headEnd();
    }
  };

  /* ---------------- GRIMM HALLOWAY ----------------
   * Gravedigger reaper: a tall pointed hood over a bone-white skull face
   * with violet sockets, a ground-length tattered shroud, bony limbs. */
  DESIGNS.grimm = {
    build: { head: 0.98, arm: 0.72, leg: 0.74, hand: 0.85, waist: 2.2, belly: 2.0, chest: 2.9, sh: 2.8, wBack: 2.4, bBack: 2.6, cBack: 3.4, sBack: 3.4 },
    cloth: '#1e1a24', cloth2: '#d9d2c4', eye: '#b57bff', alt: '#7fc4a8',
    behind(A, P) {
      const c = cape('cp', { len: 52, w0: 12, w1: 24, fill: P.cloth, line: P.rim, jag: 4, n: 6, stiff: 0.07 });
      void c;
    },
    lower(A, P) { skirt({ top: 0.2, len: 1.75, flare: 6, back: 4, fill: P.cloth, line: P.rim, tatter: 3.5, fold: P.line }); },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.1, 1.0, 1.05);
      // rope belt with a hanging grave bell
      belt('#3b3346', 2.2, P.rim);
      sp(0.08, (A.B.waist + 0.6) * s);
      const c = strand('bell', PX, PY, 3, 9, 0.1, 1, 1.2, 1.2, '#3b3346', null, { sway: 0.2, sf: 3 });
      disc(c[4], c[5] + 1.5 * s, 2.2 * s, P.accent, P.rim, A.rw * 0.6);
      // bony ribs drawn in white ink
      for (let i = 0; i < 3; i++) { sp(0.55 + i * 0.13, 0.5 * s); const x = PX, y = PY; sp(0.5 + i * 0.13, -2.5 * s); stroke(P.line, 0.9 * s, x, y, PX, PY); }
    },
    head(A, P) {
      headBegin();
      P0(); pt(0.95, 0.9); pt(1.15, -0.4); pt(0.6, -1.4); pt(-0.2, -2.35); pt(-0.85, -1.2); pt(-1.6, 0.1); pt(-0.9, 1.0);
      hshape(P.cloth, P.rim, true);
      // skull face
      P0(); pt(0.92, 0.35); pt(0.95, -0.45); pt(0.45, -0.95); pt(-0.1, -0.55); pt(-0.05, 0.55); pt(0.4, 0.85); pt(0.85, 0.7);
      hshape(P.cloth2, null, true);
      disc(0.52, -0.22, 0.24, '#100c14', null); disc(0.1, -0.2, 0.17, '#100c14', null);
      eye(0.52, -0.22, 'dot', P.eye, 1); eye(0.1, -0.2, 'dot', P.eye, 0.6);
      const ctx = A.ctx; ctx.strokeStyle = '#100c14'; ctx.lineWidth = 0.08; ctx.beginPath();
      for (let i = 0; i < 4; i++) { ctx.moveTo(0.3 + i * 0.15, 0.42); ctx.lineTo(0.3 + i * 0.15, 0.68); }
      ctx.stroke();
      headEnd();
    }
  };

  /* ---------------- BERTHA KRAG ----------------
   * The Iron Matron: horned half-helm over a stern face, two heavy braids,
   * a shaggy fur mantle, bronze plate and a broad armoured skirt. */
  DESIGNS.bertha = {
    build: { head: 1.0, arm: 1.2, leg: 1.18, hand: 1.2, foot: 1.2, waist: 4.4, belly: 4.8, chest: 5.4, sh: 4.6, wBack: 4.6, bBack: 4.4, cBack: 4.8, sBack: 4.6 },
    cloth: '#221a12', metal: '#4e3416', metalHi: '#e8b452', hair: '#1a1410', eye: '#ffe3a0', alt: '#b9c3cf',
    behind(A, P) {
      const s = A.s;
      // braids behind the shoulders
      strand('br1', J.headX - 6 * s, J.headY + 3 * s, 5, 30, -0.35, 1, 3.6, 2.4, P.hair, P.rim, { sway: 0.15, sf: 2.4 });
      pauldron(false, 6.5, P.metal, P.rimBack, 2, null);
    },
    legB(A, P) { legTube(false, 7, 6.6, 7, 1, P.cloth, P.rimBack); foot(J.kBx, J.kBy, J.ftBx, J.ftBy, P.metal, P.rimBack, 8.5, 4); },
    legF(A, P) { legTube(true, 7, 6.6, 7, 1, P.cloth, P.rim); armorShin(true, P); foot(J.kFx, J.kFy, J.ftFx, J.ftFy, P.metal, P.rim, 8.5, 4); },
    lower(A, P) { skirt({ top: 0.12, len: 0.9, flare: 4.5, fill: P.metal, line: P.rim, fold: P.metalHi }); },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.metal, P.rim, 0.12, 0.95, 1.0);
      sp(0.45, 0); const x = PX, y = PY; sp(0.85, 0);
      stroke(P.metalHi, 1.3 * s, x, y, PX, PY);
      belt('#1d140c', 3.6, P.rim, P.metalHi);
      // fur mantle
      P0();
      for (let i = 0; i < 9; i++) {
        const u = i / 8, a = -Math.PI * 0.9 + u * Math.PI * 1.2;
        const r = (i % 2 ? 7.5 : 10) * s;
        pt(J.neckX + Math.cos(a) * r - 1 * s, J.neckY + 3 * s + Math.sin(a) * r * 0.55 + (i % 2 ? 0 : 2.5 * s));
      }
      shape('#3a2f24', P.rim, A.rw, false);
    },
    head(A, P) {
      const s = A.s;
      strand('br2', J.headX + 2 * s, J.headY + 5 * s, 4, 18, 0.15, 1, 3.4, 2.2, P.hair, P.rim, { sway: 0.1, sf: 2.4, ph: 1 });
      headBegin();
      hdisc(P.body);
      // horned half-helm (open face)
      for (const side of [-1, 1]) {
        P0(); pt(side * 0.55 - 0.1, -0.75); pt(side * 1.55 - 0.1, -1.2); pt(side * 1.75 - 0.1, -2.0); pt(side * 1.2 - 0.1, -1.35); pt(side * 0.4 - 0.1, -1.05);
        hshape('#e8dcc0', P.rim, true);
      }
      P0(); pt(-1.1, 0.25); pt(-1.1, -0.45); pt(-0.6, -1.1); pt(0.45, -1.15); pt(1.08, -0.5); pt(1.05, -0.2); pt(0.15, -0.2); pt(0.05, 0.6); pt(-0.6, 0.65);
      hshape(P.metal, P.rim, false);
      stroke(P.metalHi, 0.1, -0.6, -0.95, 0.4, -1.0, 0.95, -0.45);
      eye(0.55, 0.02, 'angry', P.eye, 0.95);
      headEnd();
    },
    armF(A, P) { armTube(true, 1.2, 2, 5.6, 5.2, P.metal, P.rim); },
    front(A, P) { pauldron(true, 7, P.metal, P.rim, 2, P.metalHi); }
  };
  function armorShin(front, P) {
    const kx = front ? J.kFx : J.kBx, ky = front ? J.kFy : J.kBy, fx = front ? J.ftFx : J.ftBx, fy = front ? J.ftFy : J.ftBy;
    const s = A.s;
    limb(P.metal, front ? P.rim : P.rimBack, kx, ky, 6.4 * s, kx + (fx - kx) * 0.85, ky + (fy - ky) * 0.85, 5.4 * s);
    disc(kx, ky, 3.2 * s, P.metal, front ? P.rim : P.rimBack);
  }

  /* ---------------- LOTUS ----------------
   * Temple guardian under a vow of silence: twin hair buns with long pink
   * ribbons, a cloth veil over the mouth, a wrap tunic and wide trousers. */
  DESIGNS.lotus = {
    build: { head: 0.95, arm: 0.8, leg: 0.84, foot: 0.85, waist: 2.3, belly: 2.4, chest: 3.1, sh: 2.6, wBack: 2.5, bBack: 2.3, cBack: 2.8, sBack: 2.5 },
    cloth: '#221c22', cloth2: '#efe9e0', eye: '#ffd1e6', hair: '#0b0b0d', alt: '#58c7c0',
    behind(A, P) {
      const s = A.s;
      strand('rb1', J.headX - 5 * s, J.headY - 8 * s, 5, 30, -1, 0.7, 2, 1.2, P.accent, null, { sway: 0.4, sf: 4.5 });
      strand('rb2', J.headX - 7 * s, J.headY - 4 * s, 5, 26, -1, 1, 2, 1.2, P.accent, null, { sway: 0.45, sf: 3.8, ph: 2 });
    },
    lower(A, P) {
      legTube(false, 7, 7, 4.2, 0.9, P.cloth, P.rimBack);
      legTube(true, 7, 7, 4.2, 0.9, P.cloth, P.rim);
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.1, 1.0, 1.08);
      sp(0.98, 2 * s); const x = PX, y = PY; sp(0.45, -1.5 * s);
      stroke(P.accent, 1.4 * s, x, y, PX, PY);
      belt(P.accent, 3.6, P.rim);
      sp(0.1, (A.B.waist + 0.5) * s);
      strand('sash', PX, PY, 5, 22, 0.15, 1, 3, 1.4, P.accent, P.rim, { sway: 0.4, sf: 3.2 });
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      disc(-0.45, -1.1, 0.48, P.hair, P.rim, U());
      disc(0.25, -1.2, 0.42, P.hair, P.rim, U());
      stroke(P.accent, 0.16, -0.75, -0.85, -0.45, -1.15, -0.15, -0.9);
      // fringe
      P0(); pt(1.0, -0.35); pt(0.6, -1.0); pt(-0.4, -1.0); pt(-0.95, -0.2); pt(-0.2, -0.55); pt(0.4, -0.3);
      hshape(P.hair, null, true);
      // vow veil over the mouth
      P0(); pt(1.05, 0.05); pt(1.15, 0.6); pt(0.45, 1.25); pt(0.05, 0.9); pt(0.1, 0.12);
      hshape(P.accent, P.rim, false, U() * 0.6);
      eye(0.55, -0.15, 'slit', P.eye, 0.9);
      headEnd();
    },
    armF(A, P) { armTube(true, 0.05, 0.9, 6, 7.5, P.cloth, P.rim); wraps(true, P.line, 3, 0.4, 0.85); }
  };

  /* ---------------- ROOK ADEBAYO ----------------
   * The Tower: a legionary's crested helm with cheek guards, banded lorica,
   * a skirt of leather strips, greaves. Tall and upright. */
  DESIGNS.rook = {
    build: { head: 1.0, arm: 1.05, leg: 1.05, waist: 3.0, belly: 3.4, chest: 4.4, sh: 3.8, wBack: 3.0, bBack: 3.2, cBack: 4.0, sBack: 3.6 },
    cloth: '#1c2433', metal: '#1f3a73', metalHi: '#d8b25a', eye: '#cfe2ff', alt: '#c7463a',
    behind(A, P) {
      pauldron(false, 5, P.metal, P.rimBack, 0, null);
      cape('cp', { len: 38, w0: 9, w1: 15, fill: '#5d1a1a', line: P.rimBack, n: 5 });
    },
    legB(A, P) { armorShin(false, P); foot(J.kBx, J.kBy, J.ftBx, J.ftBy, P.back, P.rimBack); },
    legF(A, P) { armorShin(true, P); foot(J.kFx, J.kFy, J.ftFx, J.ftFy, P.body, P.rim); },
    lower(A, P) {
      // pteruges: a skirt of strips
      skirt({ top: 0.1, len: 0.62, flare: 3, fill: '#2a2018', line: P.rim, tatter: 2 });
      const s = A.s, ctx = A.ctx;
      ctx.strokeStyle = P.metalHi; ctx.lineWidth = 0.9 * s; ctx.beginPath();
      for (let i = 0; i < 4; i++) { sp(0.08, (-2.5 + i * 2.2) * s); ctx.moveTo(PX, PY); ctx.lineTo(PX + (i - 1.5) * 1.2 * s, PY + 12 * s); }
      ctx.stroke();
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.metal, P.rim, 0.12, 1.0, 1.0);
      for (let i = 0; i < 4; i++) { sp(0.22 + i * 0.17, 3.8 * s); const x = PX, y = PY; sp(0.22 + i * 0.17, -3.8 * s); stroke(P.metalHi, 1 * s, x, y, PX, PY); }
      belt('#2a2018', 3, P.rim, P.metalHi);
    },
    head(A, P) {
      headBegin();
      // transverse crest
      const sw = Math.sin(A.t * 3) * 0.05 - A.vx * 0.02;
      P0(); pt(0.9, -1.0); pt(0.6, -1.95); pt(-0.3, -2.25 + sw); pt(-1.3, -1.85 + sw); pt(-1.8, -1.0 + sw * 2); pt(-1.0, -1.3); pt(-0.1, -1.55); pt(0.55, -1.15);
      hshape(P.accent, P.rim, true);
      P0(); pt(-1.1, 0.95); pt(-1.15, -0.4); pt(-0.6, -1.2); pt(0.5, -1.2); pt(1.1, -0.5); pt(1.15, 0.0); pt(0.45, 0.05); pt(0.5, 0.95); pt(0.15, 1.15); pt(-0.3, 0.2);
      hshape(P.metal, P.rim, false);
      stroke(P.metalHi, 0.09, -0.85, -0.75, 0.2, -1.1, 0.95, -0.4);
      eye(0.72, -0.15, 'slit', P.eye, 0.9);
      headEnd();
    },
    armF(A, P) { armTube(true, 1.25, 1.95, 5.6, 5.0, '#2a2018', P.rim); },
    front(A, P) { pauldron(true, 5.4, P.metal, P.rim, 0, P.metalHi); }
  };

  /* ---------------- CORVIN ASH ----------------
   * The Plague Fencer: wide flat-brimmed hat, a long curved beak mask with
   * glowing green lenses, high-collared greatcoat with split tails. */
  DESIGNS.corvin = {
    build: { head: 0.98, arm: 0.78, leg: 0.8, waist: 2.3, belly: 2.3, chest: 3.0, sh: 2.7, wBack: 2.4, bBack: 2.3, cBack: 2.8, sBack: 2.7 },
    cloth: '#18201a', cloth2: '#cdc5b4', eye: '#7dff6a', alt: '#d9b45a',
    behind(A, P) {
      const s = A.s;
      sp(0.12, -2 * s);
      const run = Math.min(1, Math.abs(A.vx) / 5);
      const c1 = chain('t1', PX, PY, 5, 9.5 * s, -0.25 - run, 1, { stiff: 0.08, sway: 0.12 });
      ribbon(c1, 5, 7 * s, 10 * s, P.cloth, P.rim, 2 * s);
    },
    lower(A, P) {
      legTube(false, 5.6, 5.2, 5, 0.9, '#0f1110', P.rimBack);
      legTube(true, 5.6, 5.2, 5, 0.9, '#0f1110', P.rim);
      skirt({ top: 0.12, len: 1.55, flare: 3, fill: P.cloth, line: P.rim, fold: P.line });
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.08, 1.02, 1.1);
      // buttons and a belt of vials
      for (let i = 0; i < 3; i++) { sp(0.4 + i * 0.18, 2.6 * s); disc(PX, PY, 0.8 * s, P.cloth2, null); }
      belt('#0c0d0c', 2.6, P.rim);
      for (let i = 0; i < 2; i++) { sp(0.12, (0.5 + i * 2.2) * s); disc(PX, PY + 2.4 * s, 1.4 * s, P.accent, P.rim, A.rw * 0.5); }
      // high collar
      P0(); pt(J.neckX - 3 * s, J.neckY + 3 * s); pt(J.neckX - 3.6 * s, J.neckY - 5 * s); pt(J.neckX + 2.4 * s, J.neckY - 1 * s); pt(J.neckX + 3 * s, J.neckY + 3 * s);
      shape(P.cloth, P.rim, A.rw * 0.7, false);
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      // beak mask
      P0(); pt(0.35, -0.5); pt(1.4, -0.3); pt(2.35, 0.55); pt(2.5, 0.95); pt(1.6, 0.75); pt(0.6, 0.65); pt(0.2, 0.2);
      hshape(P.cloth2, P.rim, true);
      stroke('#6d6656', 0.08, 0.8, 0.25, 1.6, 0.45, 2.35, 0.9);
      disc(0.52, -0.22, 0.27, '#061006', P.rim, U() * 0.6);
      eye(0.52, -0.22, 'dot', P.eye, 1.2);
      // wide brim hat
      const ctx = A.ctx;
      ctx.save(); ctx.translate(0, -0.72); ctx.rotate(-0.06);
      P0(); pt(-2.1, 0.08); pt(-1.9, -0.14); pt(2.2, -0.18); pt(2.35, 0.05); pt(1.0, 0.22); pt(-1.0, 0.22);
      hshape('#0d0f0d', P.rim, true);
      P0(); pt(-0.85, -0.1); pt(-0.7, -1.05); pt(0.75, -1.12); pt(0.95, -0.1);
      hshape('#0d0f0d', P.rim, false);
      ctx.fillStyle = P.accent; ctx.fillRect(-0.85, -0.38, 1.8, 0.2);
      ctx.restore();
      headEnd();
    },
    armF(A, P) { armTube(true, 0.05, 1.85, 5.2, 6.2, P.cloth, P.rim); },
    handF(A, P) { hand(true, '#2b2620', P.rim, 2.6); }
  };

  /* ---------------- MAGDA THORN ----------------
   * The Iron Rose: a huge mane of crimson hair, laced corset bodice, a torn
   * ballgown skirt slit for the fight, a rose and thorn vines. */
  DESIGNS.magda = {
    build: { head: 0.95, arm: 0.84, leg: 0.86, foot: 0.9, waist: 2.0, belly: 2.2, chest: 3.3, sh: 2.6, wBack: 2.4, bBack: 2.2, cBack: 3.0, sBack: 2.6 },
    cloth: '#1d1013', cloth2: '#3b1018', hair: '#9e1526', eye: '#ffd6dc', alt: '#e0b04a',
    behind(A, P) {
      const s = A.s;
      for (let i = 0; i < 4; i++) {
        strand('h' + i, J.headX - (3 + i * 1.5) * s, J.headY - (6 - i * 3) * s, 6, 30 + i * 4, -1, 0.35 + i * 0.25, 6 - i * 0.6, 1.5, P.hair, P.rim, { sway: 0.32, sf: 2.6 + i * 0.4, ph: i * 1.3, stiff: 0.06 });
      }
    },
    lower(A, P) { skirt({ top: 0.12, len: 1.25, flare: 6, back: 5, fill: P.cloth2, line: P.rim, tatter: 3.2, fold: P.accent }); },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.08, 0.92, 1.0);
      // lacing
      const ctx = A.ctx; ctx.strokeStyle = P.accent; ctx.lineWidth = 0.8 * s; ctx.beginPath();
      for (let i = 0; i < 4; i++) { sp(0.18 + i * 0.16, 2.2 * s); ctx.moveTo(PX, PY); sp(0.26 + i * 0.16, 0.4 * s); ctx.lineTo(PX, PY); }
      ctx.stroke();
      belt('#0e0607', 2.4, P.rim, P.accent);
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      // mane over the crown, sweeping back
      const sw = clamp(-A.vx * 0.05, -0.3, 0.3);
      P0(); pt(1.0, -0.35); pt(0.95, -1.05); pt(0.45, -1.75); pt(-0.3, -1.55); pt(-0.75, -2.05); pt(-1.35 + sw, -1.45);
      pt(-2.05 + sw, -1.5); pt(-1.85 + sw, -0.75); pt(-2.45 + sw, -0.35); pt(-1.9 + sw, 0.2); pt(-2.2 + sw, 0.95); pt(-1.35 + sw, 1.05);
      pt(-0.95, 1.55); pt(-0.6, 0.7); pt(-0.35, -0.3); pt(0.3, -0.55); pt(0.7, -0.25);
      hshape(P.hair, P.rim, true);
      stroke('#5e0a16', 0.09, 0.4, -1.3, -0.4, -1.1, -1.3 + sw, -0.6);
      stroke('#5e0a16', 0.09, -0.2, -0.6, -1.0, -0.2, -1.5 + sw, 0.6);
      // a rose tucked into the hair
      disc(-0.45, -0.95, 0.32, P.accent, P.rim, U() * 0.6);
      stroke('#2a0508', 0.07, -0.55, -1.0, -0.4, -0.88, -0.35, -1.05);
      eye(0.55, -0.12, 'slit', P.eye, 0.9);
      headEnd();
    },
    armF(A, P) {
      // thorn vine around the flail arm
      const s = A.s, ctx = A.ctx;
      ctx.strokeStyle = '#3d7a3a'; ctx.lineWidth = 1 * s; ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const u = i / 8, x = J.eFx + (J.hFx - J.eFx) * u, y = J.eFy + (J.hFy - J.eFy) * u, w = (i % 2 ? 3 : -3) * s;
        const dx = J.hFx - J.eFx, dy = J.hFy - J.eFy, l = Math.hypot(dx, dy) || 1;
        const px = x - dy / l * w, py = y + dx / l * w;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  };

  /* ---------------- BRUTUS KAEL ----------------
   * The Knuckle: a towering V of muscle on a narrow waist, small head with a
   * flame-orange mohawk, taped forearms, champion's belt and trunks. */
  DESIGNS.brutus = {
    build: { head: 0.84, arm: 2.7, leg: 1.35, hand: 1.25, neck: 1.9, waist: 3.6, belly: 4.6, chest: 8.6, sh: 8.0, wBack: 3.4, bBack: 4.2, cBack: 6.4, sBack: 7.0 },
    cloth: '#1d1410', metal: '#3a3a40', metalHi: '#ffb35a', eye: '#ffffff', hair: '#e8862a', alt: '#4fb0ff',
    lower(A, P) {
      legTube(false, 8.2, 7, 6, 0.3, P.cloth, P.rimBack);
      legTube(true, 8.2, 7, 6, 0.3, P.cloth, P.rim);
      skirt({ top: 0.08, len: 0.32, flare: 2, fill: P.accentDeep, line: P.rim });
    },
    torso(A, P) {
      const s = A.s;
      // muscle highlights in the signature colour
      const ctx = A.ctx, ga = ctx.globalAlpha; ctx.globalAlpha = ga * 0.85;
      sp(0.95, 5.5 * s); const x1 = PX, y1 = PY; sp(0.62, 2.0 * s); const x2 = PX, y2 = PY; sp(0.55, 6.2 * s);
      stroke(P.accent, 1.5 * s, x1, y1, PX, PY, x2, y2);
      for (let i = 0; i < 3; i++) { sp(0.22 + i * 0.12, 3.6 * s); const x = PX, y = PY; sp(0.24 + i * 0.12, 1.2 * s); stroke(P.accent, 1.2 * s, x, y, PX, PY); }
      ctx.globalAlpha = ga;
      // champion's belt
      belt('#2a2014', 5, P.rim);
      sp(0.1, (A.B.waist + 0.6) * s);
      disc(PX, PY, 3.6 * s, P.metalHi, P.rim, A.rw * 0.7);
      disc(PX, PY, 1.6 * s, P.accent, null);
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      // mohawk
      const sw = clamp(-A.vx * 0.04, -0.25, 0.2);
      P0();
      pt(0.55, -0.75);
      for (let i = 0; i < 5; i++) { const a = -1.1 - i * 0.42; pt(Math.cos(a) * (1.9 - i * 0.08) + sw * i * 0.3, Math.sin(a) * (1.9 - i * 0.08)); pt(Math.cos(a - 0.21) * 0.95, Math.sin(a - 0.21) * 0.95); }
      hshape(P.hair, P.rim, false);
      // brow ridge and a grim eye
      stroke('#050505', 0.2, 0.15, -0.35, 0.95, -0.2);
      eye(0.58, -0.08, 'angry', P.eye, 0.85);
      stroke(P.line, 0.07, 0.7, 0.4, 0.95, 0.45);
      headEnd();
    },
    armB(A, P) { wraps(false, P.line, 3, 0.3, 0.8); },
    armF(A, P) {
      const s = A.s, ctx = A.ctx, ga = ctx.globalAlpha;
      const mx = (J.shX + J.eFx) / 2, my = (J.shY + J.eFy) / 2;
      // deltoid and bicep mass over the arm
      const aw = 4.3 * 0.92 * A.d.build.arm * s;
      limb(P.body, P.rim, J.shX, J.shY, aw * 1.45, mx, my, aw * 1.3, J.eFx + (J.shX - J.eFx) * 0.15, J.eFy + (J.shY - J.eFy) * 0.15, aw * 0.95);
      ctx.globalAlpha = ga * 0.85;
      stroke(P.accent, 1.3 * s, J.shX, J.shY - 2 * s, mx, my - 3.5 * s, J.eFx, J.eFy);
      ctx.globalAlpha = ga;
      wraps(true, P.line, 4, 0.3, 0.8);
    }
  };

  /* ---------------- NYX ----------------
   * The Quiet Crescent: a tight cowl crowned with a crescent moon, a full
   * mask with one violet eye-slit, long cowl tails and wrapped limbs. */
  DESIGNS.nyx = {
    build: { head: 0.92, arm: 0.78, leg: 0.82, foot: 0.85, waist: 2.1, belly: 2.1, chest: 2.8, sh: 2.5, wBack: 2.2, bBack: 2.1, cBack: 2.6, sBack: 2.4 },
    cloth: '#17121f', eye: '#c08bff', alt: '#7fe0ff',
    behind(A, P) {
      const s = A.s;
      strand('t1', J.headX - 7 * s, J.headY + 1 * s, 6, 40, -1, 0.3, 3.2, 1, P.cloth, P.rim, { sway: 0.35, sf: 5, stiff: 0.06 });
      strand('t2', J.headX - 6 * s, J.headY + 3 * s, 6, 34, -1, 0.6, 2.6, 0.8, P.accent, P.rim, { sway: 0.4, sf: 4.2, ph: 1.4, stiff: 0.06 });
    },
    lower(A, P) {
      legTube(false, 5.2, 4.8, 4.6, 1, P.cloth, P.rimBack);
      legTube(true, 5.2, 4.8, 4.6, 1, P.cloth, P.rim);
      skirt({ top: 0.12, len: 0.5, flare: 2.5, fill: P.cloth, line: P.rim, tatter: 2 });
    },
    torso(A, P) {
      const s = A.s;
      sp(0.95, -2 * s); const x = PX, y = PY; sp(0.15, 2.4 * s);
      stroke(P.accent, 1.3 * s, x, y, PX, PY);
      belt(P.accent, 2.2, P.rim);
    },
    head(A, P) {
      headBegin();
      // crescent crest
      P0();
      for (let i = 0; i <= 10; i++) { const a = -0.35 + i / 10 * 3.6; pt(-0.15 + Math.cos(a) * 1.05, -1.95 + Math.sin(a) * 1.05); }
      for (let i = 10; i >= 0; i--) { const a = -0.1 + i / 10 * 3.05; pt(0.25 + Math.cos(a) * 0.82, -2.2 + Math.sin(a) * 0.82); }
      hshape(P.accent, P.rim, false);
      // cowl
      P0(); pt(1.0, 0.6); pt(1.1, -0.45); pt(0.5, -1.15); pt(-0.6, -1.15); pt(-1.3, -0.3); pt(-1.15, 0.7); pt(-0.3, 1.1);
      hshape(P.cloth, P.rim, true);
      // mask with a single slit
      disc(0.25, -0.05, 0.85, '#08070a', null);
      eye(0.55, -0.12, 'slit', P.eye, 1.15);
      stroke(P.accent, 0.08, -0.5, 0.35, 0.25, 0.42, 0.95, 0.3);
      headEnd();
    },
    armF(A, P) { wraps(true, P.accent, 3, 0.3, 0.9); },
    armB(A, P) { wraps(false, P.accent, 3, 0.3, 0.9); }
  };

  /* ---------------- HOLLOW JACK ----------------
   * The Sackcloth Man: an oversized burlap sack head tied with rope, a
   * stitched grin glowing orange, straw bursting from neck and cuffs, a
   * patched ragged coat with strips that flap. */
  DESIGNS.jack = {
    build: { head: 1.28, arm: 0.86, leg: 0.86, hand: 0.9, waist: 2.6, belly: 2.8, chest: 3.4, sh: 3.0, wBack: 2.8, bBack: 3.0, cBack: 3.6, sBack: 3.4 },
    cloth: '#3a2a1a', cloth2: '#8c6a40', eye: '#ff8a2a', skin: '#2a1f15', alt: '#8adf5a',
    behind(A, P) {
      const s = A.s;
      for (let i = 0; i < 3; i++) {
        sp(0.1 + i * 0.05, -(2.6 + i) * s);
        strand('r' + i, PX, PY, 4, 18 + i * 4, -0.35 - i * 0.2, 1, 3.2, 1, P.cloth, P.rim, { sway: 0.45, sf: 3 + i, ph: i * 2 });
      }
    },
    lower(A, P) {
      legTube(false, 6, 5.4, 6, 0.85, '#241a10', P.rimBack);
      legTube(true, 6, 5.4, 6, 0.85, '#241a10', P.rim);
      skirt({ top: 0.12, len: 0.95, flare: 3, fill: P.cloth, line: P.rim, tatter: 3.5 });
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.08, 1.0, 1.1);
      // patch with cross stitches
      sp(0.55, 0.5 * s); A.ctx.fillStyle = P.cloth2; A.ctx.fillRect(PX - 2 * s, PY - 2 * s, 4 * s, 4 * s);
      stroke('#1a120a', 0.7 * s, PX - 2 * s, PY - 2 * s, PX + 2 * s, PY + 2 * s);
      belt('#6b5a3a', 1.8, P.rim);
      straw(J.neckX, J.neckY + 1 * A.s, -1.2, P);
    },
    head(A, P) {
      headBegin();
      // sack: lumpy, bigger, tied at the bottom
      P0(); pt(0.95, 0.75); pt(1.08, -0.2); pt(0.8, -0.95); pt(0.0, -1.12); pt(-0.85, -0.9); pt(-1.08, 0.0); pt(-0.8, 0.85); pt(-0.15, 1.0);
      hshape(P.cloth2, P.rim, true);
      // tied tuft on top
      P0(); pt(-0.25, -1.0); pt(-0.7, -1.6); pt(-0.35, -1.35); pt(-0.15, -1.75); pt(0.05, -1.05); hshape(P.cloth2, P.rim, false);
      stroke('#6b5a3a', 0.12, -0.35, -1.05, -0.1, -0.95);
      // hollow eye (X) and glowing eye
      stroke('#1a120a', 0.11, 0.05, -0.45, 0.35, -0.15); stroke('#1a120a', 0.11, 0.05, -0.15, 0.35, -0.45);
      disc(0.68, -0.25, 0.2, '#140c05', null); eye(0.68, -0.25, 'dot', P.eye, 1.1);
      // stitched grin
      A.ctx.fillStyle = '#140c05';
      A.ctx.beginPath(); A.ctx.moveTo(-0.15, 0.25); A.ctx.quadraticCurveTo(0.5, 0.75, 1.0, 0.2); A.ctx.quadraticCurveTo(0.5, 0.5, -0.15, 0.25); A.ctx.fill();
      glow(0.45, 0.4, 0.5, P.eye, 0.18);
      const ctx = A.ctx; ctx.strokeStyle = P.eye; ctx.lineWidth = 0.06; ctx.beginPath();
      for (let i = 0; i < 4; i++) { const x = 0.05 + i * 0.25; ctx.moveTo(x, 0.22 + i * 0.03); ctx.lineTo(x + 0.04, 0.62 - Math.abs(i - 1.5) * 0.08); }
      ctx.stroke();
      headEnd();
      // rope at the neck
      limb('#6b5a3a', null, J.neckX - 3 * A.s, J.neckY, 2.2 * A.s, J.neckX + 3 * A.s, J.neckY - 0.6 * A.s, 2.2 * A.s);
    },
    armF(A, P) { armTube(true, 0.05, 1.85, 5, 6.4, P.cloth, P.rim); straw(J.hFx - (J.hFx - J.eFx) * 0.15, J.hFy - (J.hFy - J.eFy) * 0.15, 1, P); },
    handF(A, P) { hand(true, P.skin, P.rim, 2.3); }
  };
  function straw(x, y, dir, P) {
    const s = A.s, ctx = A.ctx;
    ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 0.9 * s; ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45 + Math.sin(A.t * 3 + i) * 0.08;
      ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 5 * s * dir, y + Math.sin(a) * 4 * s);
    }
    ctx.stroke();
    void P;
  }

  /* ---------------- TESSALY RUNE ----------------
   * The Glaivedancer: a crescent tiara trailing a long veil, a face veil
   * beneath the eyes, glowing runes, dancer's silks from the wrists. */
  DESIGNS.tessaly = {
    build: { head: 0.92, arm: 0.78, leg: 0.84, foot: 0.85, waist: 1.9, belly: 2.0, chest: 2.9, sh: 2.5, wBack: 2.3, bBack: 2.0, cBack: 2.6, sBack: 2.4 },
    cloth: '#22152a', cloth2: '#4a2a5c', eye: '#f6d7ff', glow: '#e7a6ff', alt: '#e8c24a',
    behind(A, P) {
      const s = A.s;
      strand('veil', J.headX - 4 * s, J.headY - 8 * s, 6, 46, -1, 0.75, 7, 4, P.cloth2, P.rim, { sway: 0.3, sf: 2.2, stiff: 0.05 });
    },
    lower(A, P) {
      skirt({ top: 0.08, len: 1.7, flare: 7, back: 3, fill: P.cloth2, line: P.rim, tatter: 2.2 });
      // gold rune line down the slit
      sp(0.06, 1 * A.s); const x = PX, y = PY;
      stroke(P.accent, 1.1 * A.s, x, y, (x + J.kFx) / 2 + 2 * A.s, (y + J.kFy) / 2, J.kFx + 2 * A.s, J.kFy + 6 * A.s);
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.45, 1.0, 1.05);
      belt(P.accent, 2.2, P.rim);
      // runes on the bare midriff
      sp(0.28, 0.6 * s); runeGlyph(PX, PY, 2.2 * s, P.glow);
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      P0(); pt(1.0, -0.3); pt(0.5, -1.0); pt(-0.5, -1.05); pt(-1.1, -0.3); pt(-0.95, 0.6); pt(-0.4, 0.0); pt(0.4, -0.45);
      hshape('#0b0b0d', null, true);
      // crescent tiara
      P0(); pt(0.6, -0.9); pt(0.25, -1.55); pt(-0.35, -1.75); pt(-0.15, -1.35); pt(0.0, -1.0);
      hshape(P.accent, P.rim, true);
      disc(0.15, -1.08, 0.13, P.glow, null);
      // face veil
      P0(); pt(1.05, 0.08); pt(1.2, 0.75); pt(0.55, 1.35); pt(0.1, 0.9); pt(0.15, 0.12);
      hshape(P.cloth2, P.rim, false, U() * 0.6);
      eye(0.55, -0.15, 'slit', P.eye, 0.9);
      headEnd();
    },
    armF(A, P) {
      const s = A.s;
      strand('silkF', J.hFx, J.hFy, 5, 26, -1, 0.6, 2.4, 0.8, P.accent, null, { sway: 0.5, sf: 4 });
      sp(0, 0); runeGlyph((J.eFx + J.hFx) / 2, (J.eFy + J.hFy) / 2, 1.6 * s, P.glow);
    },
    armB(A, P) { strand('silkB', J.hBx, J.hBy, 5, 22, -1, 0.8, 2.2, 0.8, P.accent, null, { sway: 0.5, sf: 3.4, ph: 2 }); }
  };
  function runeGlyph(x, y, r, col) {
    const ctx = A.ctx, ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * (0.65 + 0.35 * Math.sin(A.t * 4));
    ctx.strokeStyle = col; ctx.lineWidth = 0.8 * A.s;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.7, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.7, y); ctx.closePath();
    ctx.moveTo(x, y - r * 1.4); ctx.lineTo(x, y + r * 1.4);
    ctx.stroke();
    ctx.globalAlpha = ga;
  }

  /* ---------------- OX MORROW ----------------
   * The Mountain: a barrel of a body with the head sunk between the
   * shoulders, a bull-horned helm with a nose ring, broken shackles still
   * on both wrists, a loincloth and chains. */
  DESIGNS.ox = {
    build: { head: 1.0, arm: 1.75, leg: 1.55, hand: 1.5, foot: 1.35, neck: 2.2, waist: 5.6, belly: 8.0, chest: 8.4, sh: 7.0, wBack: 5.8, bBack: 6.6, cBack: 8.0, sBack: 7.6 },
    cloth: '#1c2416', metal: '#2f3a28', metalHi: '#8fd16a', eye: '#d6ff9e', alt: '#d9573a',
    behind(A, P) { pauldron(false, 8, P.metal, P.rimBack, 3, null); },
    lower(A, P) {
      skirt({ top: 0.1, len: 0.72, flare: 3, fill: P.accentDeep, line: P.rim, tatter: 2.5 });
      belt('#14140f', 5.5, P.rim, P.metalHi);
    },
    torso(A, P) {
      const s = A.s, ctx = A.ctx;
      // belly / chest lines and a crossing chain
      sp(0.72, 6 * s); const x1 = PX, y1 = PY; sp(0.45, 7.2 * s);
      stroke(P.line, 1.1 * s, x1, y1, PX - 3 * s, PY - 1 * s, PX, PY);
      sp(1.0, -5 * s); const cx1 = PX, cy1 = PY; sp(0.15, 6 * s);
      ctx.setLineDash([2.4 * s, 1.6 * s]); stroke(P.metalHi, 1.6 * s, cx1, cy1, PX, PY); ctx.setLineDash([]);
    },
    head(A, P) {
      headBegin(1.0);
      const ctx = A.ctx;
      // bull horns
      for (const side of [-1, 1]) {
        P0(); pt(side * 0.6 - 0.1, -0.5); pt(side * 1.7 - 0.1, -0.7); pt(side * 2.3, -1.55); pt(side * 1.95, -0.65 - 0.25); pt(side * 0.75, -0.9);
        hshape('#ddd3bd', P.rim, true);
      }
      P0(); pt(-1.0, 0.8); pt(-1.05, -0.5); pt(-0.5, -1.05); pt(0.55, -1.05); pt(1.08, -0.35); pt(1.15, 0.7); pt(0.2, 0.95);
      hshape(P.metal, P.rim, true);
      ctx.fillStyle = '#060805'; ctx.fillRect(0.2, -0.4, 0.95, 0.28);
      eye(0.7, -0.27, 'visor', P.eye, 0.8);
      disc(1.1, 0.45, 0.28, null, P.metalHi, 0.1);
      headEnd();
    },
    armB(A, P) { shackle(false, P); },
    armF(A, P) { shackle(true, P); },
    handF(A, P) { hand(true, P.body, P.rim, 3); },
    front(A, P) { pauldron(true, 8.6, P.metal, P.rim, 3, P.metalHi); }
  };
  function shackle(front, P) {
    const s = A.s;
    const ex = front ? J.eFx : J.eBx, ey = front ? J.eFy : J.eBy, hx = front ? J.hFx : J.hBx, hy = front ? J.hFy : J.hBy;
    const x = ex + (hx - ex) * 0.75, y = ey + (hy - ey) * 0.75;
    const dx = hx - ex, dy = hy - ey, l = Math.hypot(dx, dy) || 1;
    limb(P.metal, front ? P.rim : P.rimBack, x - dx / l * 2.5 * s, y - dy / l * 2.5 * s, 9 * s, x + dx / l * 2.5 * s, y + dy / l * 2.5 * s, 9 * s);
    if (front) {
      const c = chain('shk', x, y + 3 * s, 4, 4 * s, -0.3, 1, { sway: 0.3, sf: 3 });
      A.ctx.setLineDash([1.8 * s, 1.2 * s]);
      stroke(P.metalHi, 1.4 * s, c[0], c[1], c[2], c[3], c[6], c[7]);
      A.ctx.setLineDash([]);
    }
  }

  /* ---------------- VESPER LUNE ----------------
   * The Lash: a ringmistress's plumed bicorne, long wavy hair, a scarlet
   * tailcoat with gold-fringed epaulettes and swallow tails, tall boots. */
  DESIGNS.vesper = {
    build: { head: 0.95, arm: 0.84, leg: 0.88, waist: 2.1, belly: 2.2, chest: 3.2, sh: 2.8, wBack: 2.4, bBack: 2.2, cBack: 2.9, sBack: 2.7 },
    cloth: '#5e0d18', cloth2: '#e3b04b', hair: '#0d0b0b', eye: '#ffd28a', alt: '#3a8f6a',
    behind(A, P) {
      const s = A.s;
      strand('hair', J.headX - 6 * s, J.headY - 2 * s, 6, 30, -0.6, 1, 6, 2, P.hair, P.rim, { sway: 0.25, sf: 2.5 });
      sp(0.2, -2.5 * s);
      const run = Math.min(1, Math.abs(A.vx) / 5);
      const c = chain('tails', PX, PY, 5, 8.5 * s, -0.35 - run, 1, { stiff: 0.07, sway: 0.2, sf: 2.4 });
      ribbon(c, 5, 6 * s, 3 * s, P.accent, P.rim, 2.5 * s);
    },
    legB(A, P) { legTube(false, 5.4, 5.6, 5.6, 1, '#0e0c0c', P.rimBack); foot(J.kBx, J.kBy, J.ftBx, J.ftBy, '#0e0c0c', P.rimBack, 7.5); },
    legF(A, P) { boot(true, '#0e0c0c', P); },
    lower(A, P) { skirt({ top: 0.12, len: 0.42, flare: 2, fill: '#0e0c0c', line: P.rim }); },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.accentDeep, P.rim, 0.1, 1.02, 1.06);
      // gold frogging across the chest
      for (let i = 0; i < 3; i++) { sp(0.45 + i * 0.15, 3.2 * s); const x = PX, y = PY; sp(0.45 + i * 0.15, -0.5 * s); stroke(P.cloth2, 1 * s, x, y, PX, PY); }
      belt('#0e0c0c', 2.6, P.rim, P.cloth2);
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      P0(); pt(0.95, -0.25); pt(0.55, -1.0); pt(-0.5, -1.05); pt(-1.1, -0.2); pt(-0.95, 0.9); pt(-0.5, 0.3); pt(0.25, -0.45);
      hshape(P.hair, null, true);
      eye(0.55, -0.1, 'slit', P.eye, 0.9);
      // red lips
      stroke(P.accent, 0.12, 0.62, 0.48, 0.92, 0.45);
      // plumed bicorne
      const ctx = A.ctx;
      ctx.save(); ctx.translate(-0.1, -0.85); ctx.rotate(-0.12);
      P0(); pt(-1.9, 0.2); pt(-1.2, -0.45); pt(-0.2, -0.95); pt(0.7, -0.6); pt(1.7, 0.15); pt(0.4, -0.05); pt(-0.6, 0.0);
      hshape('#0c0909', P.rim, true);
      stroke(P.cloth2, 0.1, -1.6, 0.1, -0.2, -0.45, 1.45, 0.08);
      const sw = Math.sin(A.t * 3) * 0.1 - A.vx * 0.03;
      P0(); pt(-0.2, -0.6); pt(-0.9 + sw, -1.6); pt(-1.6 + sw, -1.9); pt(-1.2 + sw, -1.3); pt(-0.6, -0.55);
      hshape(P.accent, P.rim, true);
      ctx.restore();
      headEnd();
    },
    armF(A, P) { armTube(true, 0.05, 1.8, 5.2, 5.4, P.accentDeep, P.rim); },
    front(A, P) { epaulette(P); }
  };
  function boot(front, col, P) {
    const kx = front ? J.kFx : J.kBx, ky = front ? J.kFy : J.kBy, fx = front ? J.ftFx : J.ftBx, fy = front ? J.ftFy : J.ftBy;
    const s = A.s;
    limb(col, front ? P.rim : P.rimBack, kx + (fx - kx) * 0.15, ky + (fy - ky) * 0.15, 6.2 * s, fx, fy, 5 * s);
    foot(kx, ky, fx, fy, col, front ? P.rim : P.rimBack, 7.5);
  }
  function epaulette(P) {
    const s = A.s;
    disc(J.shX, J.shY - 0.5 * s, 3.4 * s, P.cloth2, P.rim, A.rw * 0.7);
    const ctx = A.ctx; ctx.strokeStyle = P.cloth2; ctx.lineWidth = 0.8 * s; ctx.beginPath();
    for (let i = 0; i < 5; i++) { const x = J.shX - 3 * s + i * 1.5 * s; ctx.moveTo(x, J.shY + 1.5 * s); ctx.lineTo(x - A.vx * 0.2 + Math.sin(A.t * 6 + i) * 0.4 * s, J.shY + 5.5 * s); }
    ctx.stroke();
  }

  /* ---------------- BROTHER EMBER ----------------
   * The Lantern Monk: a shaved head with a flame-shaped crest, a one-shoulder
   * kasaya robe, huge prayer beads, a paper lantern glowing at his hip and
   * embers rising off him. */
  DESIGNS.ember = {
    build: { head: 0.98, arm: 1.0, leg: 0.95, waist: 3.0, belly: 3.4, chest: 4.2, sh: 3.6, wBack: 3.0, bBack: 3.0, cBack: 3.8, sBack: 3.4 },
    cloth: '#8a3c0e', cloth2: '#4a1d08', eye: '#ffe0a0', glow: '#ffb03a', alt: '#5fc2ff',
    fxBack(A, P) {
      // embers drifting upward
      const s = A.s, ctx = A.ctx;
      ctx.fillStyle = P.glow;
      for (let i = 0; i < 5; i++) {
        const u = ((A.t * 0.45 + i * 0.23) % 1);
        const x = J.hipX + Math.sin(i * 2.1 + A.t * 1.5) * 9 * s - u * 4 * s, y = J.hipY - u * 70 * s;
        ctx.globalAlpha = (1 - u) * 0.8;
        ctx.fillRect(x, y, 1.6 * s, 1.6 * s);
      }
      ctx.globalAlpha = 1;
    },
    lower(A, P) {
      legTube(false, 7, 6.8, 6.2, 0.75, P.cloth2, P.rimBack);
      legTube(true, 7, 6.8, 6.2, 0.75, P.cloth2, P.rim);
      skirt({ top: 0.1, len: 0.9, flare: 3.5, fill: P.cloth, line: P.rim, fold: '#c9692a' });
    },
    torso(A, P) {
      const s = A.s, b = A.d.build;
      // one-shoulder robe: diagonal from the back shoulder to the front hip
      P0();
      sp(1.0, -A.B.sBack * s - 0.6 * s); pt(PX, PY);
      sp(0.85, 1.0 * s); pt(PX, PY);
      sp(0.05, A.B.waist * s + 0.6 * s); pt(PX, PY);
      sp(0.05, -A.B.wBack * s - 0.6 * s); pt(PX, PY);
      shape(P.cloth, P.rim, A.rw, false);
      belt(P.cloth2, 3, P.rim);
      // big prayer beads
      const ctx = A.ctx;
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (-0.05 + i * 0.13);
        disc(J.neckX + Math.cos(a) * 6 * s - 1 * s, J.neckY + 1 * s + Math.sin(a) * 9 * s, 1.5 * s, '#2a120a', P.rim, A.rw * 0.4);
      }
      void ctx;
      // lantern at the hip
      sp(0.06, (A.B.waist + 0.8) * s);
      const c = chain('lan', PX, PY, 3, 4 * s, 0.1, 1, { sway: 0.2, sf: 3 });
      const lx = c[4], ly = c[5] + 3.5 * s;
      stroke(P.line, 0.8 * s, c[0], c[1], lx, ly - 3 * s);
      glow(lx, ly, 9 * s, P.glow, 0.18 + 0.05 * Math.sin(A.t * 9));
      P0(); pt(lx - 2.2 * s, ly - 3 * s); pt(lx + 2.2 * s, ly - 3 * s); pt(lx + 2.8 * s, ly); pt(lx + 2.2 * s, ly + 3 * s); pt(lx - 2.2 * s, ly + 3 * s); pt(lx - 2.8 * s, ly);
      shape('#ffcf6a', P.rim, A.rw * 0.5, true);
      stroke('#8a3c0e', 0.6 * s, lx - 2.6 * s, ly, lx + 2.6 * s, ly);
    },
    head(A, P) {
      headBegin();
      // flame crest
      const fl = Math.sin(A.t * 8) * 0.08;
      P0(); pt(0.4, -0.8); pt(0.2, -1.5 + fl); pt(-0.05, -1.15); pt(-0.3, -1.85 - fl); pt(-0.5, -1.15); pt(-0.85, -1.55 + fl); pt(-0.8, -0.7);
      hshape(P.glow, P.rim, false);
      hdisc(P.body);
      // incense marks
      for (let i = 0; i < 3; i++) disc(-0.1 + i * 0.28, -0.72 - (i === 1 ? 0.08 : 0), 0.08, P.glow, null);
      eye(0.55, -0.1, 'slit', P.eye, 0.9);
      headEnd();
    },
    armF(A, P) { wraps(true, '#c9692a', 3, 0.3, 0.8); },
    armB(A, P) { wraps(false, '#c9692a', 3, 0.3, 0.8); }
  };

  /* ---------------- SILAS CRANE ----------------
   * The Gentleman: a tall top hat, a gold monocle on a chain, white cravat,
   * navy frock coat with long tails, slim and tall. */
  DESIGNS.silas = {
    build: { head: 0.92, arm: 0.8, leg: 0.84, waist: 2.2, belly: 2.2, chest: 3.0, sh: 2.8, wBack: 2.4, bBack: 2.2, cBack: 2.8, sBack: 2.7 },
    cloth: '#121a30', cloth2: '#efe9e0', metalHi: '#e6c36a', eye: '#dfe8ff', alt: '#8a2a3a',
    behind(A, P) {
      const s = A.s;
      sp(0.16, -2.2 * s);
      const run = Math.min(1, Math.abs(A.vx) / 5);
      const c = chain('tails', PX, PY, 5, 9 * s, -0.25 - run, 1, { stiff: 0.08, sway: 0.15 });
      ribbon(c, 5, 6 * s, 4 * s, P.cloth, P.rim, 2.2 * s);
    },
    lower(A, P) {
      legTube(false, 5.2, 4.8, 4.6, 0.95, '#0d1120', P.rimBack);
      legTube(true, 5.2, 4.8, 4.6, 0.95, '#0d1120', P.rim);
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.05, 1.02, 1.1);
      // waistcoat V, cravat, watch chain
      sp(1.0, 1.5 * s); const x1 = PX, y1 = PY; sp(0.5, 2.8 * s); const x2 = PX, y2 = PY;
      P0(); pt(x1, y1); pt(x2, y2); sp(0.95, -0.5 * s); pt(PX, PY); shape(P.accent, null);
      limb(P.cloth2, null, J.neckX + 0.5 * s, J.neckY + 1 * s, 3 * s, x1 + 0.5 * s, y1 + 2.5 * s, 2 * s);
      sp(0.35, 2.6 * s); const wx = PX, wy = PY; sp(0.3, -0.5 * s);
      stroke(P.metalHi, 0.8 * s, wx, wy, (wx + PX) / 2, wy + 2.5 * s, PX, PY);
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      P0(); pt(0.9, -0.5); pt(0.3, -0.95); pt(-0.6, -0.9); pt(-1.05, -0.2); pt(-0.6, 0.3); pt(-0.2, -0.35);
      hshape('#0b0b0d', null, true);
      // monocle and chain
      disc(0.55, -0.12, 0.3, null, P.metalHi, 0.1);
      eye(0.55, -0.12, 'dot', P.eye, 0.9);
      stroke(P.metalHi, 0.05, 0.55, 0.18, 0.4, 0.8, 0.05, 1.1);
      // moustache
      stroke('#050505', 0.14, 0.55, 0.45, 0.85, 0.35, 1.05, 0.52);
      // top hat
      const ctx = A.ctx;
      ctx.save(); ctx.translate(0, -0.78); ctx.rotate(-0.08);
      P0(); pt(-1.35, 0.1); pt(-1.25, -0.12); pt(1.3, -0.12); pt(1.45, 0.1); pt(0, 0.22);
      hshape('#09090c', P.rim, true);
      P0(); pt(-0.8, -0.05); pt(-0.85, -1.95); pt(0.85, -1.95); pt(0.8, -0.05);
      hshape('#09090c', P.rim, false);
      ctx.fillStyle = P.accent; ctx.fillRect(-0.8, -0.42, 1.6, 0.26);
      ctx.restore();
      headEnd();
    },
    armF(A, P) { armTube(true, 0.05, 1.85, 5, 5.2, P.cloth, P.rim); },
    handF(A, P) { hand(true, P.cloth2, P.rim, 2.4); }
  };

  /* ---------------- JUNO PIKE ----------------
   * The Breach: a barbute helm with a T-visor and a long braided ponytail
   * streaming out the top, spiked pauldron, plate and a tabard. */
  DESIGNS.juno = {
    build: { head: 1.0, arm: 1.08, leg: 1.08, foot: 1.1, waist: 3.2, belly: 3.4, chest: 4.4, sh: 3.9, wBack: 3.2, bBack: 3.2, cBack: 4.0, sBack: 3.8 },
    cloth: '#1d2838', metal: '#41546e', metalHi: '#bfe0ff', hair: '#0b0b0d', eye: '#dff1ff', alt: '#e0763a',
    behind(A, P) {
      const s = A.s;
      strand('pony', J.headX - 4 * s, J.headY - 11 * s, 7, 40, -0.5, 0.85, 4.2, 1.8, P.hair, P.rim, { sway: 0.3, sf: 3, stiff: 0.05 });
      pauldron(false, 5.6, P.metal, P.rimBack, 0, null);
    },
    legB(A, P) { armorShin(false, P); foot(J.kBx, J.kBy, J.ftBx, J.ftBy, P.metal, P.rimBack, 8, 3.8); },
    legF(A, P) { armorShin(true, P); foot(J.kFx, J.kFy, J.ftFx, J.ftFy, P.metal, P.rim, 8, 3.8); },
    lower(A, P) {
      // tabard falling between the legs
      const s = A.s;
      sp(0.15, 1.5 * s);
      const c = chain('tab', PX, PY, 4, 8 * s, 0.25, 1, { stiff: 0.12, sway: 0.1 });
      ribbon(c, 4, 7 * s, 6.5 * s, P.accent, P.rim, 0);
      stroke(P.cloth, 1.4 * s, c[2] - 2.5 * s, c[3] + 2 * s, c[2] + 2.5 * s, c[3] + 2 * s);
      stroke(P.cloth, 1.4 * s, c[2], c[3] - 1 * s, c[2], c[3] + 5 * s);
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.metal, P.rim, 0.12, 1.0, 1.0);
      sp(0.88, 0); const x = PX, y = PY; sp(0.3, 0);
      stroke(P.metalHi, 1.1 * s, x, y, PX, PY);
      belt('#141a24', 3, P.rim, P.metalHi);
    },
    head(A, P) {
      headBegin();
      P0(); pt(-1.08, 1.0); pt(-1.12, -0.4); pt(-0.6, -1.15); pt(0.5, -1.15); pt(1.08, -0.45); pt(1.1, 0.55); pt(0.85, 1.12);
      hshape(P.metal, P.rim, true);
      // T visor
      const ctx = A.ctx; ctx.fillStyle = '#05070a';
      ctx.fillRect(0.2, -0.32, 0.95, 0.26); ctx.fillRect(0.55, -0.32, 0.26, 1.0);
      eye(0.72, -0.2, 'visor', P.eye, 0.75);
      stroke(P.metalHi, 0.08, -0.85, -0.8, 0.0, -1.05, 0.8, -0.65);
      // ponytail clasp on top
      disc(-0.15, -1.15, 0.22, P.metalHi, P.rim, U() * 0.6);
      headEnd();
    },
    armF(A, P) { armTube(true, 1.15, 1.95, 5.6, 5, P.metal, P.rim); },
    front(A, P) { pauldron(true, 6.2, P.metal, P.rim, 3, P.metalHi); }
  };

  /* ---------------- MARA VENN ----------------
   * The Silk Tempest: a tall lacquered bun skewered with hairpins and
   * dangling ornaments, a kimono with long trailing sleeves and a great obi
   * bow at the back, a high slit for kicking. */
  DESIGNS.mara = {
    build: { head: 0.92, arm: 0.78, leg: 0.84, foot: 0.85, waist: 1.9, belly: 2.0, chest: 2.9, sh: 2.5, wBack: 2.2, bBack: 2.1, cBack: 2.6, sBack: 2.4 },
    cloth: '#24183a', cloth2: '#d9c7f5', hair: '#0b0b0d', eye: '#f3e6ff', metalHi: '#e6c36a', alt: '#e05a7a',
    behind(A, P) {
      const s = A.s;
      // obi bow
      sp(0.32, -(A.B.wBack + 2) * s);
      const bx = PX, by = PY;
      P0(); pt(bx, by - 1 * s); pt(bx - 7 * s, by - 6 * s); pt(bx - 9 * s, by + 1 * s); pt(bx - 2 * s, by + 1.5 * s); pt(bx - 8 * s, by + 8 * s); pt(bx - 3 * s, by + 9 * s); pt(bx + 1 * s, by + 2 * s);
      shape(P.accent, P.rim, A.rw, true);
      strand('obi', bx - 1 * s, by + 2 * s, 4, 16, -0.4, 1, 3.5, 3, P.accent, P.rim, { sway: 0.3, sf: 3 });
    },
    lower(A, P) {
      skirt({ top: 0.1, len: 1.65, flare: 3, back: 2, fill: P.cloth, line: P.rim, fold: P.cloth2 });
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.cloth, P.rim, 0.05, 1.02, 1.1);
      sp(1.0, 2 * s); const x = PX, y = PY; sp(0.4, -1.2 * s);
      stroke(P.cloth2, 1.3 * s, x, y, PX, PY);
      belt(P.accent, 4.4, P.rim, P.metalHi);
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      // tall bun and hairpins
      P0(); pt(0.5, -0.85); pt(0.35, -1.6); pt(-0.3, -1.95); pt(-0.95, -1.5); pt(-0.95, -0.7);
      hshape(P.hair, P.rim, true);
      stroke(P.metalHi, 0.09, -1.5, -1.0, 0.7, -1.75);
      stroke(P.metalHi, 0.09, -1.3, -1.8, 0.5, -1.05);
      const sw = Math.sin(A.t * 4) * 0.08 - A.vx * 0.02;
      stroke(P.metalHi, 0.05, -1.45, -0.98, -1.5 + sw, -0.4);
      disc(-1.5 + sw, -0.35, 0.12, P.accent, null);
      P0(); pt(1.0, -0.3); pt(0.5, -0.95); pt(-0.5, -0.95); pt(-1.0, -0.2); pt(-0.4, -0.45); pt(0.3, -0.5);
      hshape(P.hair, null, true);
      eye(0.55, -0.1, 'slit', P.eye, 0.9);
      stroke(P.accent, 0.11, 0.65, 0.48, 0.92, 0.45);
      headEnd();
    },
    armF(A, P) {
      // long trailing sleeve
      const s = A.s;
      armTube(true, 0.05, 1.5, 5, 7, P.cloth, P.rim);
      lerpPt(J.eFx, J.eFy, J.hFx, J.hFy, 0.5);
      strand('slF', PX, PY + 2 * s, 4, 18, -0.6, 1, 8, 5, P.cloth, P.rim, { sway: 0.3, sf: 3 });
    },
    armB(A, P) {
      const s = A.s;
      lerpPt(J.eBx, J.eBy, J.hBx, J.hBy, 0.5);
      strand('slB', PX, PY + 2 * s, 4, 16, -0.6, 1, 7, 4.5, P.cloth, P.rimBack, { sway: 0.3, sf: 2.6, ph: 1 });
    }
  };

  /* ---------------- DREGG ----------------
   * The Butcher: bald, small piggy eyes over a stubbled jaw, a huge belly
   * under a blood-spattered apron, rolled sleeves, a meat hook at the belt. */
  DESIGNS.dregg = {
    build: { head: 0.92, arm: 1.35, leg: 1.25, hand: 1.25, neck: 2.0, waist: 5.2, belly: 7.6, chest: 6.0, sh: 5.0, wBack: 4.6, bBack: 4.8, cBack: 5.4, sBack: 5.2 },
    cloth: '#cfc8bb', cloth2: '#2a221c', metalHi: '#9aa0a8', eye: '#ff5a4a', alt: '#5aa0ff',
    lower(A, P) {
      legTube(false, 8, 7, 7, 0.8, P.cloth2, P.rimBack);
      legTube(true, 8, 7, 7, 0.8, P.cloth2, P.rim);
    },
    torso(A, P) {
      const s = A.s, b = A.d.build;
      // apron from chest to below the knees
      P0();
      sp(0.86, (A.B.chest - 0.5) * s); pt(PX, PY);
      sp(0.86, 0); pt(PX, PY);
      sp(0.1, A.B.waist * 0.2 * s); pt(PX, PY);
      lerpPt(J.hipX, J.hipY, J.kFx, J.kFy, 1.2); pt(PX + 4 * s, PY);
      lerpPt(J.hipX, J.hipY, J.kFx, J.kFy, 1.15); pt(PX + 11 * s, PY);
      sp(0.38, (A.B.belly + 1.2) * s); pt(PX, PY);
      shape(P.cloth, P.rim, A.rw, true);
      // blood splatter
      const ctx = A.ctx; ctx.fillStyle = P.accent;
      sp(0.45, (A.B.belly - 0.5) * s); disc(PX, PY, 1.6 * s, P.accent, null); disc(PX - 2 * s, PY + 3 * s, 0.9 * s, P.accent, null);
      sp(0.2, (A.B.belly - 2) * s); disc(PX, PY, 1.1 * s, P.accent, null);
      lerpPt(J.hipX, J.hipY, J.kFx, J.kFy, 0.9); disc(PX + 6 * s, PY, 1.4 * s, P.accent, null); ctx.fillRect(PX + 5.6 * s, PY, 0.8 * s, 4 * s);
      // apron strap
      stroke(P.cloth, 1.3 * s, J.neckX - 1 * s, J.neckY + 1 * s, J.shX + 1 * s, J.shY + 3 * s);
      // meat hook
      sp(0.12, -(A.B.wBack + 0.5) * s);
      const c = chain('hook', PX, PY, 3, 4 * s, -0.2, 1, { sway: 0.2, sf: 3 });
      stroke(P.metalHi, 1.2 * s, c[0], c[1], c[4], c[5]);
      ctx.strokeStyle = P.metalHi; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.arc(c[4] + 2 * s, c[5] + 2 * s, 2.5 * s, Math.PI, Math.PI * 0.2, true); ctx.stroke();
    },
    head(A, P) {
      headBegin();
      hdisc(P.body);
      // bald sheen, stubble jaw, piggy eyes, scar
      stroke('rgba(255,255,255,0.35)', 0.1, -0.55, -0.55, -0.15, -0.85);
      const ctx = A.ctx; ctx.fillStyle = 'rgba(150,140,130,0.55)';
      for (let i = 0; i < 7; i++) ctx.fillRect(0.1 + (i % 4) * 0.2, 0.45 + (i > 3 ? 0.2 : 0), 0.07, 0.07);
      eye(0.62, -0.1, 'dot', P.eye, 0.9);
      stroke('#050505', 0.18, 0.3, -0.35, 0.95, -0.28);
      stroke(P.line, 0.07, 0.2, -0.65, 0.45, 0.15);
      headEnd();
    },
    armF(A, P) { armTube(true, 0.05, 0.75, 6.8, 6.4, P.cloth2, P.rim); },
    armB(A, P) { armTube(false, 0.05, 0.75, 6.8, 6.4, P.cloth2, P.rimBack); }
  };

  /* ---------------- SIR ALDRIC GREY ----------------
   * The Ashen Knight: a pale great helm with a cross visor and an ash-grey
   * plume, full plate, a tabard with a faded sun, and a long tattered cape
   * whose ragged hem still smoulders. */
  DESIGNS.aldric = {
    build: { head: 1.02, arm: 1.12, leg: 1.12, foot: 1.15, waist: 3.4, belly: 3.6, chest: 4.6, sh: 4.0, wBack: 3.4, bBack: 3.4, cBack: 4.2, sBack: 4.0 },
    body: '#2a2c31', backCol: '#1a1b1f', cloth: '#d9d7d2', cloth2: '#3c4a62', metal: '#b9bcc2', metalHi: '#ffffff', eye: '#9fd3ff', alt: '#c9a14a',
    behind(A, P) {
      const c = cape('cp', { len: 50, w0: 13, w1: 22, fill: P.accentDeep, line: P.rim, lining: P.accent, jag: 4, n: 6, stiff: 0.07 });
      // smouldering hem
      const n = 6, x = c[(n - 1) * 2], y = c[(n - 1) * 2 + 1], s = A.s;
      A.ctx.fillStyle = '#ff7a2a';
      for (let i = 0; i < 3; i++) { A.ctx.globalAlpha = 0.5 + 0.5 * Math.sin(A.t * 7 + i * 2); A.ctx.fillRect(x - 6 * s + i * 5 * s, y + 1 * s - i * s, 1.4 * s, 1.4 * s); }
      A.ctx.globalAlpha = 1;
      pauldron(false, 6, P.metal, P.rimBack, 0, null);
    },
    legB(A, P) { legTube(false, 6.6, 6.2, 6, 1, P.metal, P.rimBack); foot(J.kBx, J.kBy, J.ftBx, J.ftBy, P.metal, P.rimBack, 8.5, 3.8); },
    legF(A, P) { legTube(true, 6.6, 6.2, 6, 1, P.metal, P.rim); disc(J.kFx, J.kFy, 3.3 * A.s, P.metal, P.rim); foot(J.kFx, J.kFy, J.ftFx, J.ftFy, P.metal, P.rim, 8.5, 3.8); },
    lower(A, P) {
      const s = A.s;
      sp(0.15, 1.2 * s);
      const c = chain('tab', PX, PY, 4, 8.5 * s, 0.2, 1, { stiff: 0.12, sway: 0.1 });
      ribbon(c, 4, 8 * s, 7 * s, P.cloth2, P.rim, 1.5 * s);
    },
    torso(A, P) {
      const s = A.s;
      torsoPlate(P.metal, P.rim, 0.12, 1.0, 1.02);
      // tabard over the plate with a faded sun
      torsoPlate(P.cloth2, null, 0.1, 0.82, 0.6);
      sp(0.55, 0.6 * s);
      disc(PX, PY, 2.2 * s, null, '#c9a14a', 0.9 * s);
      belt('#191b20', 3, P.rim, P.metalHi);
    },
    head(A, P) {
      headBegin();
      const sw = Math.sin(A.t * 2.6) * 0.08 - A.vx * 0.03;
      P0(); pt(-0.1, -1.1); pt(-0.6, -1.8); pt(-1.5 + sw, -1.9); pt(-2.1 + sw * 2, -1.2); pt(-1.1, -1.25); pt(-0.6, -0.95);
      hshape('#8c8a86', P.rim, true);
      P0(); pt(-1.08, 1.05); pt(-1.1, -0.75); pt(-0.85, -1.15); pt(0.85, -1.15); pt(1.1, -0.75); pt(1.08, 1.05);
      hshape(P.metal, P.rim, false);
      const ctx = A.ctx; ctx.fillStyle = '#07080a';
      ctx.fillRect(0.1, -0.28, 1.0, 0.22); ctx.fillRect(0.5, -0.28, 0.22, 0.95);
      eye(0.75, -0.17, 'visor', P.eye, 0.7);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      for (let i = 0; i < 3; i++) ctx.fillRect(0.75, 0.25 + i * 0.22, 0.25, 0.08);
      stroke(P.metalHi, 0.08, -0.9, 0.9, -0.9, -0.7);
      headEnd();
    },
    armF(A, P) { armTube(true, 0.05, 1.95, 6.2, 5.6, P.metal, P.rim); },
    armB(A, P) { armTube(false, 0.05, 1.95, 6.2, 5.6, P.metal, P.rimBack); },
    handF(A, P) { hand(true, P.metal, P.rim, 3); },
    front(A, P) { pauldron(true, 6.6, P.metal, P.rim, 0, P.metalHi); }
  };

  /* ---------------- WICK ----------------
   * The Chain Sickle: a rigging rat with a sea-green bandana whose tails
   * whip behind, spiky hair, coils of rope across the chest, cropped
   * trousers and wrapped shins. Wiry and quick. */
  DESIGNS.wick = {
    build: { head: 0.95, arm: 0.8, leg: 0.84, foot: 0.85, waist: 2.2, belly: 2.2, chest: 3.0, sh: 2.6, wBack: 2.3, bBack: 2.2, cBack: 2.8, sBack: 2.6 },
    cloth: '#1a2420', cloth2: '#c9b38a', eye: '#cfffe8', alt: '#ffb34a',
    behind(A, P) {
      const s = A.s;
      strand('bd1', J.headX - 8 * s, J.headY - 5 * s, 5, 24, -1, 0.2, 2.8, 1.2, P.accent, P.rim, { sway: 0.45, sf: 6 });
      strand('bd2', J.headX - 8 * s, J.headY - 4 * s, 4, 18, -1, 0.5, 2.6, 1.2, P.accent, P.rim, { sway: 0.45, sf: 5.4, ph: 1.6 });
    },
    lower(A, P) {
      legTube(false, 6.2, 5.6, 6, 0.4, P.cloth, P.rimBack);
      legTube(true, 6.2, 5.6, 6, 0.4, P.cloth, P.rim);
      wrapsLeg(true, P.line); wrapsLeg(false, P.rimBack);
    },
    torso(A, P) {
      const s = A.s;
      // rope coil across the chest
      sp(1.0, -2.5 * s); const x1 = PX, y1 = PY; sp(0.1, 3 * s);
      limb(P.cloth2, P.rim, x1, y1, 2.6 * s, PX, PY, 2.6 * s);
      const ctx = A.ctx; ctx.strokeStyle = '#6b5a3a'; ctx.lineWidth = 0.7 * s; ctx.beginPath();
      for (let i = 1; i < 6; i++) { const u = i / 6; const x = x1 + (PX - x1) * u, y = y1 + (PY - y1) * u; ctx.moveTo(x - 1.2 * s, y - 0.8 * s); ctx.lineTo(x + 1.2 * s, y + 0.8 * s); }
      ctx.stroke();
      belt(P.accent, 2.2, P.rim);
    },
    head(A, P) {
      headBegin();
      const sw = clamp(-A.vx * 0.05, -0.3, 0.2);
      P0(); pt(0.6, -0.8); pt(0.55, -1.45); pt(0.1, -1.05); pt(-0.35 + sw, -1.7); pt(-0.5, -1.05); pt(-1.25 + sw, -1.25); pt(-0.95, -0.6); pt(-1.5 + sw, -0.3); pt(-0.9, 0.05);
      hshape('#0b0b0d', P.rim, false);
      hdisc(P.body, null);
      // bandana
      P0(); pt(1.05, -0.35); pt(0.8, -0.85); pt(-0.2, -1.0); pt(-1.0, -0.55); pt(-1.0, -0.2); pt(-0.1, -0.5); pt(0.6, -0.3);
      hshape(P.accent, P.rim, true, U() * 0.7);
      eye(0.55, -0.05, 'angry', P.eye, 0.85);
      stroke(P.line, 0.07, 0.6, 0.45, 0.9, 0.4);
      headEnd();
    },
    armF(A, P) { wraps(true, P.line, 2, 0.6, 0.85); }
  };
  function wrapsLeg(front, col) {
    const s = A.s;
    const kx = front ? J.kFx : J.kBx, ky = front ? J.kFy : J.kBy, fx = front ? J.ftFx : J.ftBx, fy = front ? J.ftFy : J.ftBy;
    const dx = fx - kx, dy = fy - ky, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const ctx = A.ctx; ctx.strokeStyle = col; ctx.lineWidth = 1 * s; ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const u = 0.45 + i * 0.15, x = kx + dx * u, y = ky + dy * u, w = 3.4 * s;
      ctx.moveTo(x - nx * w, y - ny * w - 1 * s); ctx.lineTo(x + nx * w, y + ny * w + 1 * s);
    }
    ctx.stroke();
  }

  /* ==================================================================
   * VHARZUN, THE COLLECTOR
   * One parametric design driven by the boss's live transformation values
   * (monsterArm, monsterness, crown), so every transformation morphs in
   * front of the player rather than swapping sprites.
   *   Form I   — composed gentleman: swept-back hair with a widow's peak,
   *              high-collared frock coat lined in crimson, red eyes; dark
   *              soul-shards orbit his hand (his weapons are summoned).
   *   Form II  — the coat torn from the arm, which swells into a black,
   *              crimson-veined monstrous limb with claws; horns break out
   *              of his skull and his arm burns.
   *   Form III — pale, faceless, a branching black-and-crimson crown,
   *              crimson markings, long claws, talons and reversed knees,
   *              with two crimson crescent blades hovering behind him.
   * ================================================================== */
  const VCRIM = '#d0142c', VCRIM_HI = '#ff2a44';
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
    const mains = [-1.35, -0.85, -0.38, 0.05, 0.5, 0.95, 1.4];
    mains.forEach((a, i) => {
      const bx = Math.sin(a * 0.75) * 0.9, by = -Math.cos(a * 0.75) * 0.9;
      grow(bx, by, a * 1.05, 1.6 + rnd() * 0.7 + (i === 3 ? 0.6 : 0), 0.42, 0);
    });
    return segs;
  })();
  function taper(x0, y0, x1, y1, w0, w1) {
    const ctx = A.ctx, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    ctx.moveTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2); ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2);
    ctx.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2); ctx.lineTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2); ctx.closePath();
  }
  /** The branching crown, in head units. */
  function vCrown(grow) {
    const ctx = A.ctx, g = clamp(grow, 0, 1), sway = Math.sin(A.t * 1.3) * 0.03;
    for (let pass = 0; pass < 3; pass++) {
      ctx.fillStyle = pass === 0 ? 'rgba(226,220,210,0.55)' : pass === 1 ? '#060505' : '#b80f26';
      ctx.beginPath();
      for (const sg of CROWN) {
        if (g < 1 && sg.d > g * 4) continue;
        const k = clamp(g * 4 - sg.d, 0, 1);
        const x1 = sg.x0 + (sg.x1 - sg.x0) * k + sway * sg.d, y1 = sg.y0 + (sg.y1 - sg.y0) * k;
        const add = pass === 0 ? 0.12 : 0;
        const w0 = sg.w0 * (pass === 2 ? 0.3 : 1) + add, w1 = sg.w1 * (pass === 2 ? 0.22 : 1) + add;
        taper(sg.x0 + sway * (sg.d - 1), sg.y0, x1, y1, w0, w1);
      }
      ctx.fill();
    }
  }
  /** Curved claws fanning out of a hand along (dx, dy) — frame space. */
  function claws(x, y, dx, dy, len, n, col, rim, thin) {
    const s = A.s * (thin || 1), ctx = A.ctx, nx = -dy, ny = dx;
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) / 2) * 0.34;
      const c = Math.cos(spread), sn = Math.sin(spread);
      const ux = dx * c - nx * sn, uy = dy * c - ny * sn;
      const tx = x + ux * len, ty = y + uy * len;
      const mx = x + ux * len * 0.55 + nx * len * 0.2, my = y + uy * len * 0.55 + ny * len * 0.2;
      ctx.beginPath();
      ctx.moveTo(x - nx * 2.6 * s, y - ny * 2.6 * s);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.quadraticCurveTo(mx + nx * 3 * s, my + ny * 3 * s, x + nx * 2.6 * s, y + ny * 2.6 * s);
      ctx.closePath();
      if (rim) { ctx.strokeStyle = rim; ctx.lineWidth = A.rw * 0.6; ctx.stroke(); }
      ctx.fillStyle = '#050505'; ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1 * s;
      ctx.beginPath(); ctx.moveTo(x + ux * len * 0.2, y + uy * len * 0.2); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
    }
  }
  function markings(ax, ay, bx, by, a) {
    const s = A.s, ctx = A.ctx;
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const ga = ctx.globalAlpha; ctx.globalAlpha = ga * a;
    ctx.strokeStyle = VCRIM; ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const u = 0.12 + i * 0.13, z = (i % 2 ? 1 : -1) * 1.6 * s;
      const px = ax + dx * u + nx * z, py = ay + dy * u + ny * z;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    const u = (A.t * 0.6) % 1;
    ctx.fillStyle = '#ff4a5e'; ctx.beginPath(); ctx.arc(ax + dx * u, ay + dy * u, 1.8 * s, 0, TAU); ctx.fill();
    ctx.globalAlpha = ga;
  }
  function talon(kx, ky, fx, fy, k, rim) {
    const s = A.s * k;
    P0();
    pt(fx - 3 * s, fy - 3 * s); pt(fx + 17 * s, fy + 0.5 * s); pt(fx + 4 * s, fy + 2 * s); pt(fx - 10 * s, fy + 1 * s);
    shape('#050505', rim, A.rw * 0.7, false);
    stroke(VCRIM, 1.2 * s, fx, fy - 1 * s, fx + 13 * s, fy + 0.5 * s);
    const dx = fx - kx, dy = fy - ky, l = Math.hypot(dx, dy) || 1;
    P0(); pt(kx - dy / l * 3 * s, ky + dx / l * 3 * s); pt(kx - 10 * s, ky - 2 * s); pt(kx + dy / l * 3 * s, ky - dx / l * 3 * s);
    shape('#050505', rim, A.rw * 0.6, false);
  }

  /** A crescent blade around (x, y): radius R, half-span th (radians), max thickness w.
   *  It bulges toward angle `dir`, tapering to points at both tips. */
  function crescent(x, y, R, th, w, dir) {
    const ctx = A.ctx, N = 14;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const a = dir - th + 2 * th * i / N; ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); }
    for (let i = N; i >= 0; i--) {
      const a = dir - th + 2 * th * i / N, r = R - w * Math.sin(Math.PI * i / N);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(40,4,10,0.9)'; ctx.lineWidth = A.rw; ctx.stroke();
    ctx.fillStyle = VCRIM; ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,135,0.55)'; ctx.lineWidth = 1.1 * A.s;
    ctx.beginPath();
    for (let i = 2; i <= N - 2; i++) { const a = dir - th + 2 * th * i / N; ctx.lineTo(x + Math.cos(a) * (R - 2 * A.s), y + Math.sin(a) * (R - 2 * A.s)); }
    ctx.stroke();
  }

  /** A curved horn in head units: base, bend, tip, base width. */
  function horn(bx, by, cx, cy, tx, ty, w, P) {
    const ctx = A.ctx;
    ctx.beginPath();
    ctx.moveTo(bx - w, by + 0.1); ctx.quadraticCurveTo(cx - w * 0.6, cy, tx, ty);
    ctx.quadraticCurveTo(cx + w * 0.6, cy + w * 0.4, bx + w, by);
    ctx.closePath();
    ctx.strokeStyle = P.rim; ctx.lineWidth = U(); ctx.stroke();
    ctx.fillStyle = '#0b0809'; ctx.fill();
    ctx.strokeStyle = VCRIM; ctx.lineWidth = 0.06;
    ctx.beginPath(); ctx.moveTo(bx, by - 0.1); ctx.quadraticCurveTo(cx, cy + 0.15, (cx + tx) / 2, (cy + ty) / 2); ctx.stroke();
  }

  const VBOSS = {
    build: { head: 1.0, arm: 0.95, leg: 0.95, waist: 2.6, belly: 2.6, chest: 3.6, sh: 3.2, wBack: 2.6, bBack: 2.6, cBack: 3.3, sBack: 3.1 },
    cloth: '#120d12', cloth2: '#e9e3d9', hair: '#0b080b', eye: VCRIM_HI, accent2: '#5c0613',
    adjust(A, f) {
      const mon = f.monsterness || 0, arm = f.monsterArm || 0, B = A.B;
      if (mon > 0.5) {
        // the True Monster: a wide, ribbed chest on a wasp waist, spindly limbs
        B.waist *= 0.55; B.wBack *= 0.55; B.belly *= 0.62; B.bBack *= 0.62;
        B.chest *= 1.08; B.cBack *= 1.08; B.sh *= 1.25; B.sBack *= 1.2;
        A.legK = 0.78; A.armK = 0.8;
      } else if (arm > 0.05) {
        B.sh *= 1 + 0.3 * arm; B.chest *= 1 + 0.15 * arm; A.legK = 1 + 0.15 * arm;
      }
    },
    front(A, P) {
      const arm = A.f.monsterArm || 0, s = A.s;
      if (arm <= 0.3 || (A.f.monsterness || 0) > 0.5) return;
      // a swollen, spined shoulder where the coat tore away
      const k = clamp((arm - 0.3) / 0.6, 0, 1);
      const ctx = A.ctx;
      ctx.save(); lerpPt(J.shX, J.shY, J.eFx, J.eFy, 0.22); ctx.translate(PX - J.shX, PY - J.shY);
      pauldron(true, 5 + 3 * k, '#14070a', P.rim, 3, null);
      ctx.restore();
      const ga = ctx.globalAlpha; ctx.globalAlpha = ga * k;
      ctx.strokeStyle = VCRIM_HI; ctx.lineWidth = 1 * s; ctx.beginPath();
      ctx.moveTo(PX - 4 * s, PY - 3 * s); ctx.lineTo(PX - 1 * s, PY); ctx.lineTo(PX - 2.5 * s, PY + 2 * s); ctx.lineTo(PX + 1.5 * s, PY + 5 * s);
      ctx.moveTo(PX + 3 * s, PY - 4 * s); ctx.lineTo(PX + 2 * s, PY - 1 * s); ctx.lineTo(PX + 4.5 * s, PY + 1 * s);
      ctx.stroke();
      ctx.globalAlpha = ga;
    },
    fxBack(A, P) {
      const f = A.f, s = A.s, mon = f.monsterness || 0, arm = f.monsterArm || 0;
      const ctx = A.ctx;
      if (mon > 0.25) {
        // crimson crescent blades bracketing him, front and back, like the drawing
        const ga = ctx.globalAlpha, k = clamp((mon - 0.25) / 0.6, 0, 1);
        const cy = (J.hipY + J.shY) / 2 + Math.sin(A.t * 1.6) * 2 * s, mx = (J.hipX + J.shX) / 2;
        ctx.globalAlpha = ga * k;
        const sw = Math.sin(A.t * 1.2) * 0.06;
        crescent(mx + 4 * s, cy - 14 * s, 40 * s * (0.75 + 0.25 * k), 0.95, 9 * s, Math.PI * 1.08 + sw);
        crescent(mx + 2 * s, cy + 16 * s, 34 * s * (0.75 + 0.25 * k), 0.85, 7.5 * s, Math.PI * 0.86 - sw);
        ctx.globalAlpha = ga;
      }
      if (arm > 0.3 && mon < 0.5) {
        // the monstrous arm burns
        const ga = ctx.globalAlpha; ctx.fillStyle = VCRIM_HI;
        for (let i = 0; i < 6; i++) {
          const u = ((A.t * 0.9 + i * 0.17) % 1);
          const x = J.eFx + (J.hFx - J.eFx) * (i / 6) + Math.sin(i * 3 + A.t * 4) * 3 * s, y = J.eFy + (J.hFy - J.eFy) * (i / 6) - u * 26 * s;
          ctx.globalAlpha = ga * (1 - u) * 0.7 * arm;
          ctx.beginPath(); ctx.moveTo(x, y - 4 * s); ctx.lineTo(x + 2 * s, y + 2 * s); ctx.lineTo(x - 2 * s, y + 2 * s); ctx.fill();
        }
        ctx.globalAlpha = ga;
      }
    },
    behind(A, P) {
      const f = A.f, s = A.s, mon = f.monsterness || 0;
      if (mon < 0.5) {
        // frock coat tails, crimson lining showing as they swing
        sp(0.2, -2.6 * s);
        const run = Math.min(1, Math.abs(A.vx) / 5);
        const c = chain('vt', PX, PY, 6, 9 * s, -0.3 - run, 1, { stiff: 0.07, sway: 0.18, sf: 1.9 });
        ribbon(c, 6, 9 * s, 7 * s, P.accent2, null, 0);
        ribbon(c, 6, 7 * s, 5 * s, P.cloth, P.rim, 2.5 * s);
      }
    },
    legB(A, P) {
      const f = A.f, mon = f.monsterness || 0;
      if (mon > 0.5) talon(J.kBx, J.kBy, J.ftBx, J.ftBy, mon, P.rimBack);
      else { legTube(false, 5, 4.8, 4.6, 0.95, '#0c090c', P.rimBack); foot(J.kBx, J.kBy, J.ftBx, J.ftBy, '#0c090c', P.rimBack, 7.5); }
    },
    armB(A, P) {
      const f = A.f, mon = f.monsterness || 0;
      if (mon > 0.5) {
        const dx = J.hBx - J.eBx, dy = J.hBy - J.eBy, l = Math.hypot(dx, dy) || 1;
        claws(J.hBx, J.hBy, dx / l, dy / l, 21 * A.s * mon, 3, VCRIM, P.rimBack, 0.65);
      } else armTube(false, 0.05, 1.85, 5, 5, P.cloth, P.rimBack);
    },
    handB(A, P) { if ((A.f.monsterness || 0) <= 0.5) hand(false, '#0c090c', P.rimBack, 2.4); },
    legF(A, P) {
      const f = A.f, mon = f.monsterness || 0;
      if (mon > 0.5) { talon(J.kFx, J.kFy, J.ftFx, J.ftFy, mon, P.rim); markings(J.kFx, J.kFy, J.ftFx, J.ftFy, mon * 0.8); markings(J.hipX, J.hipY, J.kFx, J.kFy, mon * 0.8); }
      else { legTube(true, 5, 4.8, 4.6, 0.95, '#0c090c', P.rim); foot(J.kFx, J.kFy, J.ftFx, J.ftFy, '#0c090c', P.rim, 7.5); }
    },
    lower(A, P) {
      const f = A.f, mon = f.monsterness || 0;
      if (mon < 0.5) skirt({ top: 0.15, len: 1.3, flare: 3, back: 3, fill: P.cloth, line: P.rim, fold: P.accent2 });
    },
    torso(A, P) {
      const f = A.f, s = A.s, mon = f.monsterness || 0, arm = f.monsterArm || 0;
      if (mon > 0.5) {
        markings(J.hipX, J.hipY, J.shX, J.shY, mon);
        // ribs and a crimson heart-seam
        const ctx = A.ctx;
        for (let i = 0; i < 3; i++) { sp(0.5 + i * 0.13, 1.5 * s); const x = PX, y = PY; sp(0.46 + i * 0.13, -2.8 * s); stroke('rgba(20,10,12,0.7)', 0.9 * s, x, y, PX, PY); }
        sp(0.7, 0.8 * s); glow(PX, PY, 4 * s, VCRIM_HI, 0.3 + 0.15 * Math.sin(A.t * 5));
        void ctx;
        return;
      }
      torsoPlate(P.cloth, P.rim, 0.05, 1.02, 1.08);
      // open coat over a white shirt front and cravat, crimson lapel (front edge, past the arm)
      const B = A.B;
      P0();
      sp(1.0, B.sh * s * 0.55); pt(PX, PY);
      sp(0.98, B.sh * s * 1.02); pt(PX, PY);
      sp(0.7, B.chest * s * 1.0); pt(PX, PY);
      sp(0.42, B.belly * s * 0.9); pt(PX, PY);
      sp(0.6, B.chest * s * 0.72); pt(PX, PY);
      shape(P.cloth2, null);
      sp(0.98, B.sh * s * 0.5); const lx = PX, ly = PY; sp(0.4, B.belly * s * 0.8);
      stroke(P.accent, 1.6 * s, lx, ly, PX, PY);
      sp(0.95, B.sh * s * 0.95); limb(P.accent, null, J.neckX + 1.2 * s, J.neckY + 1.5 * s, 3 * s, PX, PY + 2.5 * s, 2.2 * s);
      // high collar
      P0(); pt(J.neckX - 3.5 * s, J.neckY + 4 * s); pt(J.neckX - 9 * s, J.neckY - 13 * s); pt(J.neckX - 4.5 * s, J.neckY - 10 * s); pt(J.neckX - 1 * s, J.neckY - 3 * s); pt(J.neckX + 1.5 * s, J.neckY + 3 * s);
      shape(P.cloth, P.rim, A.rw * 0.7, false);
      stroke(P.accent, 1.2 * s, J.neckX - 3.2 * s, J.neckY + 2.5 * s, J.neckX - 8 * s, J.neckY - 11 * s);
      if (arm > 0.2) {
        // torn sleeve stub on the monstrous side
        const ga = A.ctx.globalAlpha; A.ctx.globalAlpha = ga * arm;
        P0(); pt(J.shX - 3 * A.s, J.shY - 2 * A.s); pt(J.shX + 4 * A.s, J.shY - 1 * A.s); pt(J.shX + 3 * A.s, J.shY + 6 * A.s); pt(J.shX + 0.5 * A.s, J.shY + 4 * A.s); pt(J.shX - 1.5 * A.s, J.shY + 7 * A.s);
        shape(P.cloth, P.rim, A.rw * 0.7, false);
        A.ctx.globalAlpha = ga;
      }
    },
    head(A, P) {
      const f = A.f, mon = f.monsterness || 0, arm = f.monsterArm || 0;
      headBegin();
      if (mon > 0.5) {
        // faceless pale head under the branching crown
        if (f.crown > 0) vCrown(f.crown);
        hdisc(P.body);
        const ga = A.ctx.globalAlpha; A.ctx.globalAlpha = ga * mon;
        stroke(VCRIM, 0.14, 0.35, -0.75, 0.62, 0.0, 0.3, 0.8);
        stroke('rgba(40,20,24,0.55)', 0.07, 0.6, -0.2, 0.95, -0.1);
        A.ctx.globalAlpha = ga;
        headEnd();
        return;
      }
      if (arm > 0.3) {
        // horns breaking out of the skull: two great sweeps and a jagged crest
        const k = clamp((arm - 0.3) / 0.6, 0, 1);
        horn(-0.2, -0.82, -0.3, -1.6 - 0.4 * k, -1.3 - 0.5 * k, -1.9 - 0.5 * k, 0.5, P);
        horn(0.3, -0.75, 0.5, -1.45 - 0.3 * k, -0.2 - 0.3 * k, -1.95 - 0.5 * k, 0.42, P);
        horn(-0.75, -0.55, -1.2, -1.05 - 0.3 * k, -1.85 - 0.4 * k, -1.15 - 0.4 * k, 0.36, P);
      }
      hdisc(P.body);
      // slicked-back hair: a widow's peak in front, long points swept behind
      const hs = clamp(-A.vx * 0.04, -0.25, 0.25);
      P0(); pt(0.62, -0.6); pt(0.42, -0.36); pt(0.22, -0.7); pt(-0.3, -1.1); pt(-1.1, -1.02); pt(-1.85 + hs * 1.5, -0.5); pt(-2.2 + hs * 1.8, 0.1);
      pt(-1.55 + hs, -0.05); pt(-1.05, 0.5); pt(-0.75, 0.3); pt(-0.5, -0.3); pt(0.05, -0.55);
      hshape(P.hair, P.rim, true, U() * 0.6);
      stroke('rgba(226,220,210,0.35)', 0.05, 0.1, -0.85, -0.8, -0.85, -1.6, -0.55);
      eye(0.55, -0.1, 'angry', P.eye, 0.95);
      stroke('rgba(226,220,210,0.4)', 0.06, 0.75, 0.5, 0.95, 0.47);
      headEnd();
    },
    armF(A, P) {
      const f = A.f, s = A.s, arm = f.monsterArm || 0, mon = f.monsterness || 0;
      if (arm > 0.05) {
        // veins and bony ridges on the monstrous arm, then huge claws
        const ctx = A.ctx, ga = ctx.globalAlpha;
        ctx.globalAlpha = ga * 0.85 * arm;
        stroke(VCRIM_HI, 1.6 * s, J.shX, J.shY, (J.shX + J.eFx) / 2 + 3 * s, (J.shY + J.eFy) / 2 - 2 * s, J.eFx, J.eFy);
        stroke(VCRIM_HI, 1.4 * s, J.eFx, J.eFy, (J.eFx + J.hFx) / 2 - 3 * s, (J.eFy + J.hFy) / 2 + 2 * s, J.hFx, J.hFy);
        ctx.globalAlpha = ga;
        const dx = J.hFx - J.eFx, dy = J.hFy - J.eFy, l = Math.hypot(dx, dy) || 1;
        for (let i = 1; i <= 3; i++) {
          const u = i / 4, px = J.eFx + dx * u, py = J.eFy + dy * u;
          P0(); pt(px - dx / l * 3 * s, py - dy / l * 3 * s); pt(px - dy / l * 9 * s * arm - dx / l * 4 * s, py + dx / l * 9 * s * arm - dy / l * 4 * s); pt(px + dx / l * 3 * s, py + dy / l * 3 * s);
          shape('#050505', P.rim, A.rw * 0.5, false);
        }
        claws(J.hFx, J.hFy, J.wdx, J.wdy, (14 + 14 * arm) * s, 4, VCRIM_HI, P.rim);
      } else if (mon > 0.5) {
        markings(J.shX, J.shY, J.eFx, J.eFy, mon);
        claws(J.hFx, J.hFy, J.wdx, J.wdy, 24 * s * mon, 3, VCRIM, P.rim, 0.65);
      } else {
        armTube(true, 0.05, 1.85, 5, 5, P.cloth, P.rim);
      }
      // Time Lock orb charging in the hand
      if (f.orbCharge > 0) {
        const r = (4 + 9 * f.orbCharge) * s, ctx = A.ctx;
        const g = ctx.createRadialGradient(J.hFx, J.hFy, 1, J.hFx, J.hFy, r * 2.2);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#8fe3ff'); g.addColorStop(1, 'rgba(60,120,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(J.hFx, J.hFy, r * 2.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#8fe3ff'; ctx.lineWidth = 1.5 * s;
        ctx.beginPath(); ctx.arc(J.hFx, J.hFy, r * (2.6 - f.orbCharge) + Math.sin(A.t * 20) * 2, 0, TAU); ctx.stroke();
      }
    },
    handF(A, P) {
      const f = A.f;
      if ((f.monsterArm || 0) <= 0.05 && (f.monsterness || 0) <= 0.5) hand(true, '#0c090c', P.rim, 2.4);
    },
    fxFront(A, P) {
      const f = A.f, s = A.s;
      if ((f.monsterArm || 0) > 0.05 || (f.monsterness || 0) > 0.3 || f.spectral > 0 || f.orbCharge > 0) return;
      // soul shards orbiting the open hand: the weapons he has yet to summon
      const ctx = A.ctx;
      for (let i = 0; i < 3; i++) {
        const a = A.t * 1.6 + i * 2.09;
        const x = J.hFx + Math.cos(a) * 7 * s, y = J.hFy - 6 * s + Math.sin(a) * 3.5 * s;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a * 0.7);
        P0(); pt(0, -3 * s); pt(1.4 * s, 0); pt(0, 3 * s); pt(-1.4 * s, 0);
        shape(i === 0 ? VCRIM : '#1a1016', 'rgba(255,90,110,0.65)', 0.8 * s, false);
        ctx.restore();
      }
      void P;
    }
  };
  DESIGNS.vharzun_boss = VBOSS;

  /** Vharzun as a playable fighter: the composed human form, carrying the Reliquary. */
  DESIGNS.vharzun = VBOSS;

  /** Per-form palette override: the True Monster is pale, outlined in dark blood. */
  VBOSS.palette = function (f, d) {
    const p = palette(f, d);
    if (f.silhouette) return p;
    const mon = f.monsterness || 0;
    if (mon > 0.5) {
      p.body = f.flash > 0 ? '#ffffff' : '#ece6dc'; p.back = '#bdb5aa'; p.skin = p.body;
      p.rim = 'rgba(40,6,12,0.95)'; p.rimBack = 'rgba(40,6,12,0.6)';
    }
    return p;
  };

  /* ---------------- CUSTOM FIGHTERS ----------------
   * Built from the creator's choices: body type sets the proportions, and
   * each slot adds its own layer (hair, headwear, face, torso, shoulders,
   * arms, belt, legs, feet, back, metal finish and aura) in the fighter's
   * own colours. Designs are cached per look. */
  const CUSTOM_BUILD = {
    s: { head: 0.97, arm: 0.84, leg: 0.86, hand: 0.9, foot: 0.9, waist: 2.3, belly: 2.3, chest: 3.0, sh: 2.7, wBack: 2.3, bBack: 2.1, cBack: 2.7, sBack: 2.5 },
    m: { head: 1.0, arm: 0.95, leg: 0.95, waist: 2.8, belly: 2.9, chest: 3.8, sh: 3.3, wBack: 2.8, bBack: 2.6, cBack: 3.3, sBack: 3.0 },
    l: { head: 1.04, arm: 1.25, leg: 1.2, hand: 1.25, foot: 1.2, waist: 4.4, belly: 5.0, chest: 6.0, sh: 5.0, wBack: 4.2, bBack: 4.4, cBack: 5.2, sBack: 4.8 }
  };
  const LOOK_KEYS = ['body', 'hair', 'hairColor', 'head', 'face', 'torso', 'lower', 'belt', 'feet', 'back', 'shoulders', 'arms', 'finish', 'aura', 'cloth', 'accent', 'trim', 'eyes', 'skin'];
  const BONE = '#d9d0bf', GOLD = '#e8c26a', LEATHER = '#3a2618';
  const AURA_COL = { embers: '#ff7a2a', frost: '#bfe8ff', petals: '#ff9ac8', sparks: '#9fe2ff', shadow: '#3a2a4a', blood: '#a3101f', gold: GOLD, void: '#6b4cff' };
  const FINISH_FALLBACK = { metal: '#3a3d45', hi: '#9aa0aa' };
  function darker(v, k) {
    const q = rgbOf(v); if (!q) return v;
    return `rgb(${Math.round(q[0] * k)},${Math.round(q[1] * k)},${Math.round(q[2] * k)})`;
  }
  const customCache = new Map();
  function customDesign(raw) {
    const Pr = REP.Profile;
    const spec = Pr && Pr.normalize ? Pr.normalize(raw) : raw;
    let key = '';
    for (const k of LOOK_KEYS) key += spec[k] + '|';
    let d = customCache.get(key);
    if (d) return d;
    const fin = (Pr && Pr.gearItem ? Pr.gearItem('finish', spec.finish) : null) || FINISH_FALLBACK;
    const H = spec.head, F = spec.face, T = spec.torso, L = spec.lower, BK = spec.back, SH = spec.shoulders, AR = spec.arms;
    const trim = spec.trim || spec.accent, trimDeep = deepen(trim);
    const big = spec.body === 'l';
    const covered = H === 'hood' || H === 'greathelm';           // hair hidden
    const FULL_MASK = ['oni', 'kitsune', 'skull', 'void'].includes(F); // these draw their own eyes
    const auraCol = AURA_COL[spec.aura];
    d = {
      build: Object.assign({}, CUSTOM_BUILD[spec.body] || CUSTOM_BUILD.m),
      body: spec.skin || BODY, backCol: spec.skin && spec.skin !== BODY ? darker(spec.skin, 0.62) : BACK,
      cloth: spec.cloth || '#1d1d21', cloth2: '#3a3a40', metal: fin.metal, metalHi: fin.hi,
      hair: spec.hairColor || '#141216', eye: spec.eyes || '#ffffff', alt: '#e8e2d8', accent2: trim,
      keep: [fin.hi, spec.hairColor, trim, trimDeep, BONE, GOLD, auraCol].filter(Boolean),
      fxBack: auraCol ? (A, P) => aura(spec.aura, auraCol, A, P) : null,
      behind(A, P) {
        const s = A.s, hr = spec.hair;
        // flowing hair and headwear tails
        if (!covered) {
          if (hr === 'long') strand('hair', J.headX - 5 * s, J.headY - 2 * s, 5, 26, -0.6, 1, 4.2, 1.8, P.hair, P.rim, { sway: 0.2, sf: 3 });
          if (hr === 'ponytail') strand('pony', J.headX - 7 * s, J.headY - 4 * s, 5, 22, -1, 0.6, 3.2, 1.2, P.hair, P.rim, { sway: 0.35, sf: 4 });
          if (hr === 'braids') {
            strand('br1', J.headX - 6 * s, J.headY + 1 * s, 5, 24, -0.4, 1, 2.2, 1.4, P.hair, P.rim, { sway: 0.2, sf: 3.2 });
            strand('br2', J.headX - 3 * s, J.headY + 2 * s, 5, 22, -0.2, 1, 2.2, 1.4, P.hair, P.rimBack, { sway: 0.22, sf: 3.6, ph: 1.3 });
          }
          if (hr === 'wild') strand('mane', J.headX - 6 * s, J.headY - 1 * s, 4, 16, -1, 0.5, 6, 2, P.hair, P.rim, { sway: 0.3, sf: 3.5 });
        }
        if (H === 'bandana') strand('band', J.headX - 7 * s, J.headY - 3 * s, 4, 14, -1, 0.4, 2.2, 1.2, P.accent, P.rim, { sway: 0.35, sf: 5 });
        if (H === 'headband') strand('hb', J.headX - 7 * s, J.headY - 4 * s, 5, 20, -1, 0.3, 1.6, 1.1, trim, null, { sway: 0.45, sf: 5.5 });
        if (H === 'turban') strand('tb', J.headX - 7 * s, J.headY - 2 * s, 4, 14, -1, 0.9, 2.6, 1.6, trimDeep, P.rim, { sway: 0.25, sf: 3 });
        // things worn on the back
        if (BK === 'wings') wings(A, P);
        if (BK === 'banner') banner(A, P, trim, trimDeep);
        if (BK === 'scabbard') {
          sp(0.95, -(A.B.sBack + 1) * s); const x1 = PX - 4 * s, y1 = PY - 6 * s;
          sp(0.05, -(A.B.wBack + 3) * s);
          limb('#1a120c', P.rim, x1, y1, 3.4 * s, PX - 10 * s, PY + 6 * s, 3 * s);
          disc(x1, y1, 2.2 * s, P.metalHi, null);
          limb(P.metal, null, PX - 10 * s, PY + 6 * s, 3.4 * s, PX - 12 * s, PY + 8.5 * s, 2 * s);
        }
        if (SH !== 'none' && SH !== 'cloth') pauldronOf(false, A, P);
        if (SH === 'cloth') pauldron(false, big ? 6.4 : 5.4, P.cloth, P.rimBack, 0, null);
        if (BK === 'cape') cape('cp', { len: 34, w0: 10, w1: 16, fill: P.cloth, line: P.rim, jag: 0, lining: trim, n: 6 });
        if (BK === 'cloak') cape('cp', { len: 46, w0: 12, w1: 22, fill: '#16151a', line: P.rim, jag: 4, n: 6, stiff: 0.07 });
        if (BK === 'royal') cape('cp', { len: 54, w0: 13, w1: 24, fill: trimDeep, line: P.rim, jag: 0, lining: GOLD, n: 7, stiff: 0.08 });
        if (BK === 'scarf') scarf('sc', trim, 40, 4, P.rim);
        if (BK === 'shield') {
          sp(0.62, -(A.B.cBack + 2.5) * s);
          const r = (big ? 11 : 9.5) * s;
          disc(PX, PY, r, '#2a1d14', P.rim);
          disc(PX, PY, r * 0.82, null, P.metal, 1.6 * s);
          const ctx = A.ctx; ctx.strokeStyle = trimDeep; ctx.lineWidth = 2.2 * s;
          ctx.beginPath(); ctx.moveTo(PX - r * 0.8, PY); ctx.lineTo(PX + r * 0.8, PY); ctx.moveTo(PX, PY - r * 0.8); ctx.lineTo(PX, PY + r * 0.8); ctx.stroke();
          disc(PX, PY, 2.6 * s, P.metalHi, P.rim, A.rw * 0.6);
        }
      },
      armB(A, P) { armWear(false, A, P); },
      lower(A, P) {
        const s = A.s;
        const tube = (wHem, len, fill) => { legTube(false, 6.5, 6.6, wHem, len, fill, P.rimBack); legTube(true, 6.5, 6.6, wHem, len, fill, P.rim); };
        if (L === 'trousers' || L === 'wrapped' || L === 'loincloth') tube(7.6, 0.75, P.cloth);
        if (L === 'hakama') tube(7.6, 0.85, P.cloth);
        if (L === 'shorts') { thigh(false, 0.62, P.cloth, P.rimBack); thigh(true, 0.62, P.cloth, P.rim); }
        if (L === 'chain' || L === 'warlord') {
          tube(6.8, 0.9, P.metal);
          const ctx = A.ctx; ctx.setLineDash([1.2 * s, 1.4 * s]); ctx.strokeStyle = P.metalHi; ctx.lineWidth = 0.8 * s; ctx.globalAlpha *= 0.7;
          ctx.beginPath(); ctx.moveTo(J.hipX + 2 * s, J.hipY); ctx.lineTo(J.kFx + 2 * s, J.kFy); ctx.lineTo(J.kFx + (J.ftFx - J.kFx) * 0.85 + 1.5 * s, J.kFy + (J.ftFy - J.kFy) * 0.85); ctx.stroke();
          ctx.globalAlpha /= 0.7; ctx.setLineDash([]);
        }
        if (L === 'greaves' || L === 'warlord') { if (L === 'greaves') tube(7.2, 0.6, P.cloth); armorShin(false, P); armorShin(true, P); }
        if (L === 'wrapped') { wrapsLeg(false, P.line); wrapsLeg(true, P.line); }
        if (L === 'hakama') skirt({ top: 0.1, len: 0.6, flare: 2, fill: P.cloth, line: P.rim });
        if (L === 'kilt') skirt({ top: 0.1, len: 0.62, flare: 3, fill: P.accentDeep, line: P.rim, fold: P.line });
        if (L === 'longrobe') skirt({ top: 0.12, len: 1.6, flare: 5, back: 3, fill: P.cloth, line: P.rim, fold: P.line });
        if (L === 'tassets' || L === 'warlord') skirt({ top: 0.12, len: 0.72, flare: 3.5, fill: P.metal, line: P.rim, fold: P.metalHi });
        if (L === 'loincloth') { sp(0.08, (A.B.waist + 0.4) * s); strand('flap', PX, PY, 4, 24, 0.15, 1, 5.5, 4.5, trimDeep, P.rim, { sway: 0.2, sf: 3, stiff: 0.12 }); }
      },
      legB(A, P) { footWear(false, A, P); },
      legF(A, P) { footWear(true, A, P); },
      torso(A, P) {
        const s = A.s, ctx = A.ctx;
        if (T === 'gi' || T === 'tunic') torsoPlate(P.cloth, P.rim, 0.05, 1.0, 1.0);
        if (T === 'vest') torsoPlate(LEATHER, P.rim, 0.25, 0.98, 0.85);
        if (T === 'robe') torsoPlate(P.cloth, P.rim, 0.1, 1.0, 1.02);
        if (T === 'haori') { torsoPlate(P.cloth, P.rim, 0.0, 1.0, 1.06); sp(0.0, A.B.waist * s); const x = PX, y = PY; sp(1.0, A.B.sh * 0.6 * s); stroke(trim, 1.8 * s, x, y, PX, PY); }
        if (T === 'chain' || T === 'tabard') {
          torsoPlate(P.metal, P.rim, 0.05, 1.0, 0.98);
          ctx.setLineDash([1.1 * s, 1.3 * s]);
          for (let i = 0; i < 5; i++) { sp(0.15 + i * 0.17, A.B.waist * 0.9 * s); const x = PX, y = PY; sp(0.15 + i * 0.17, -A.B.wBack * 0.9 * s); stroke(P.metalHi, 0.7 * s, x, y, PX, PY); }
          ctx.setLineDash([]);
        }
        if (T === 'scale' || T === 'dragon') {
          torsoPlate(P.metal, P.rim, 0.1, 0.98, 0.98);
          const col = T === 'dragon' ? GOLD : P.metalHi;
          for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
            sp(0.2 + r * 0.15, (c - 1) * A.B.chest * 0.55 * s + (r % 2) * 1.2 * s);
            ctx.strokeStyle = col; ctx.lineWidth = 0.7 * s; ctx.beginPath(); ctx.arc(PX, PY, 1.6 * s, 0.2, Math.PI - 0.2); ctx.stroke();
          }
        }
        if (T === 'lamellar' || T === 'plate' || T === 'shadow') torsoPlate(T === 'shadow' ? INK : P.metal, P.rim, 0.12, 0.98, 0.95);
        if (T === 'lamellar') {
          for (let i = 0; i < 4; i++) { sp(0.3 + i * 0.16, A.B.waist * 0.9 * s); const x = PX, y = PY; sp(0.3 + i * 0.16, -A.B.wBack * 0.9 * s); stroke(P.metalHi, 0.9 * s, x, y, PX, PY); }
        }
        if (T === 'brigandine') {
          torsoPlate(P.cloth, P.rim, 0.1, 0.98, 0.98);
          for (let r = 0; r < 4; r++) for (let c = -1; c <= 1; c++) { sp(0.25 + r * 0.18, c * A.B.chest * 0.5 * s); disc(PX, PY, 0.75 * s, P.metalHi, null); }
        }
        if (T === 'plate') { sp(0.45, 0); const x = PX, y = PY; sp(0.88, 0); stroke(P.metalHi, 1.3 * s, x, y, PX, PY); }
        if (T === 'dragon') { sp(0.7, A.B.chest * 0.2 * s); disc(PX, PY, 2.2 * s, P.accent, GOLD, 0.9 * s); }
        if (T === 'shadow') {
          ctx.strokeStyle = P.accent; ctx.lineWidth = 1 * s;
          sp(0.2, A.B.waist * 0.6 * s); const x1 = PX, y1 = PY; sp(0.62, A.B.chest * 0.2 * s); const x2 = PX, y2 = PY; sp(0.95, A.B.sh * 0.5 * s);
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(PX, PY); ctx.stroke();
          glow(x2, y2, 4 * s, P.accent, 0.25);
        }
        if (T === 'tabard') {
          // a cloth panel over the mail, with the fighter's cross on it
          P0(); sp(-0.25, A.B.waist * 0.55 * s); pt(PX, PY); sp(-0.25, -A.B.wBack * 0.3 * s); pt(PX, PY);
          sp(0.98, -A.B.sBack * 0.3 * s); pt(PX, PY); sp(0.98, A.B.sh * 0.55 * s); pt(PX, PY);
          shape(trimDeep, P.rim, A.rw * 0.8, false);
          sp(0.15, A.B.waist * 0.15 * s); const x1 = PX, y1 = PY; sp(0.85, A.B.sh * 0.1 * s); stroke(P.accent, 1.3 * s, x1, y1, PX, PY);
          sp(0.62, A.B.chest * 0.5 * s); const x2 = PX, y2 = PY; sp(0.62, -A.B.cBack * 0.25 * s); stroke(P.accent, 1.3 * s, x2, y2, PX, PY);
        }
        if (T === 'gi' || T === 'robe') { sp(0.95, 1.8 * s); const x1 = PX, y1 = PY; sp(0.3, -1.2 * s); stroke(P.line, 1.2 * s, x1, y1, PX, PY); }
        if (T === 'tunic') { sp(0.98, 1.2 * s); const x1 = PX, y1 = PY; sp(0.8, 0.2 * s); const x2 = PX, y2 = PY; sp(0.98, -1 * s); stroke(P.line, 1 * s, x1, y1, x2, y2); stroke(P.line, 1 * s, x2, y2, PX, PY); }
        if (T === 'bare' || T === 'harness') { for (let i = 0; i < 2; i++) { sp(0.62 + i * 0.14, 0.6 * s); const x = PX, y = PY; sp(0.58 + i * 0.14, -2 * s); stroke(P.line, 0.8 * s, x, y, PX, PY); } }
        if (T === 'harness') {
          sp(1.0, A.B.sh * 0.7 * s); const x1 = PX, y1 = PY; sp(0.1, -A.B.wBack * 0.8 * s);
          limb(LEATHER, P.rim, x1, y1, 1.9 * s, PX, PY, 1.9 * s);
          sp(1.0, -A.B.sBack * 0.7 * s); const x2 = PX, y2 = PY; sp(0.1, A.B.waist * 0.8 * s);
          limb(LEATHER, P.rim, x2, y2, 1.9 * s, PX, PY, 1.9 * s);
          sp(0.58, 0); disc(PX, PY, 1.5 * s, P.metalHi, null);
        }
        beltOf(A, P);
        if (BK === 'sash') { sp(0.1, -(A.B.wBack + 0.5) * s); strand('sash', PX, PY, 4, 16, -0.5, 1, 3, 1.6, trim, P.rim, { sway: 0.3, sf: 4 }); }
        if (BK === 'scarf') scarfWrap(trim, P.rim);
        if (T === 'fur' || BK === 'royal') {
          P0();
          for (let i = 0; i < 9; i++) {
            const u = i / 8, a = -Math.PI * 0.9 + u * Math.PI * 1.2, r = (i % 2 ? 7 : 9.5) * s;
            pt(J.neckX + Math.cos(a) * r - 1 * s, J.neckY + 3 * s + Math.sin(a) * r * 0.55 + (i % 2 ? 0 : 2.5 * s));
          }
          shape(BK === 'royal' ? '#4a4038' : '#3a2f24', P.rim, A.rw, false);
        }
      },
      head(A, P) { headOf(A, P); },
      armF(A, P) { armWear(true, A, P); },
      front(A, P) {
        if (SH === 'cloth') pauldron(true, big ? 6.8 : 5.8, P.cloth, P.rim, 0, trim);
        else if (SH !== 'none') pauldronOf(true, A, P);
      }
    };
    // armoured hands
    if (AR === 'gauntlets' || AR === 'spiked') {
      d.handF = (A, P) => { if (A.f.weapon.draw !== 'fist') hand(true, P.metal, P.rim); };
      d.handB = (A, P) => { if (A.f.weapon.grip !== 'two') hand(false, P.metal, P.rimBack); };
    }

    /* ---- pieces ---- */
    function pauldronOf(front, A, P) {
      const sz = (big ? 7 : 5.8) + (front ? 0.4 : 0);
      const line = front ? P.rim : P.rimBack, hi = front ? P.metalHi : null;
      if (SH === 'pauldron') pauldron(front, sz, P.metal, line, 0, hi);
      if (SH === 'spiked') pauldron(front, sz, P.metal, line, 2, hi);
      if (SH === 'gilded') pauldron(front, sz + 0.6, P.metal, line, 1, GOLD);
      if (SH === 'fur') { pauldron(front, sz + 0.8, '#3a2f24', line, 0, null); pauldron(front, sz - 1.2, P.metal, line, 0, hi); }
      if (SH === 'skull') { pauldron(front, sz, P.metal, line, 0, hi); if (front) skullAt(J.shX + 1 * A.s, J.shY - 1 * A.s, 2.6 * A.s, P); }
      if (SH === 'sode') {
        // big flat samurai plates hanging off the shoulder
        const s = A.s, ex = front ? J.eFx : J.eBx, ey = front ? J.eFy : J.eBy;
        const dx = ex - J.shX, dy = ey - J.shY, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
        const w = (big ? 7 : 6) * s, h = l * 0.85;
        P0();
        pt(J.shX - nx * w - ux * 2 * s, J.shY - ny * w - uy * 2 * s); pt(J.shX + nx * w - ux * 2 * s, J.shY + ny * w - uy * 2 * s);
        pt(J.shX + nx * w * 1.1 + ux * h, J.shY + ny * w * 1.1 + uy * h); pt(J.shX - nx * w * 1.1 + ux * h, J.shY - ny * w * 1.1 + uy * h);
        shape(P.metal, line, A.rw, false);
        if (hi) for (let i = 1; i < 4; i++) { const k = h * i / 4 - 2 * s; stroke(trim, 0.8 * s, J.shX - nx * w + ux * k, J.shY - ny * w + uy * k, J.shX + nx * w + ux * k, J.shY + ny * w + uy * k); }
      }
    }
    function armWear(front, A, P) {
      const line = front ? P.rim : P.rimBack;
      if (AR === 'sleeves') armTube(front, 0.05, 0.95, 5.2, 4.8, P.cloth, line);
      if (AR === 'chain') {
        armTube(front, 0.05, 1.2, 4.9, 4.4, P.metal, line);
        if (front) {
          const ctx = A.ctx, s = A.s; ctx.setLineDash([1 * s, 1.2 * s]); ctx.strokeStyle = P.metalHi; ctx.lineWidth = 0.8 * s; ctx.globalAlpha *= 0.7;
          ctx.beginPath(); ctx.moveTo(J.shX, J.shY + 2 * s); ctx.lineTo(J.eFx, J.eFy); ctx.stroke();
          ctx.globalAlpha /= 0.7; ctx.setLineDash([]);
        }
      }
      if (AR === 'leather') armTube(front, 1.3, 1.92, 4.4, 4.0, LEATHER, line);
      if (AR === 'bracers' || AR === 'chain') armTube(front, 1.3, 1.95, 4.6, 4.2, P.metal, line);
      if (AR === 'gauntlets' || AR === 'spiked') armTube(front, 1.2, 2.0, 4.8, 4.6, P.metal, line);
      if (AR === 'spiked' && front) {
        const s = A.s, ex = J.eFx, ey = J.eFy, hx = J.hFx, hy = J.hFy, dx = hx - ex, dy = hy - ey, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        for (let i = 0; i < 3; i++) {
          const u = 0.35 + i * 0.22, x = ex + dx * u, y = ey + dy * u;
          P0(); pt(x + nx * 2.4 * s - dx / l * 1.4 * s, y + ny * 2.4 * s - dy / l * 1.4 * s); pt(x + nx * 6 * s, y + ny * 6 * s); pt(x + nx * 2.4 * s + dx / l * 1.4 * s, y + ny * 2.4 * s + dy / l * 1.4 * s);
          shape(P.metalHi, null, 0, false);
        }
      }
      if (AR === 'wraps' && front) wraps(true, P.line, 3, 0.45, 0.85);
      if (AR === 'tattoo' && front) {
        const s = A.s, ctx = A.ctx;
        ctx.strokeStyle = P.accent; ctx.lineWidth = 1 * s; ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const u = 0.3 + i * 0.2, x = J.shX + (J.eFx - J.shX) * u, y = J.shY + (J.eFy - J.shY) * u;
          ctx.moveTo(x - 3 * s, y - 1 * s); ctx.lineTo(x + 1 * s, y + 1.5 * s); ctx.lineTo(x + 3.5 * s, y - 1.2 * s);
        }
        ctx.stroke();
      }
    }
    function beltOf(A, P) {
      const B = spec.belt, s = A.s;
      if (B === 'sash') belt(P.accent, 3.2, P.rim, null);
      if (B === 'rope') { belt('#6a5a3a', 1.6, P.rim, null); sp(0.1, (A.B.waist + 0.6) * s); strand('knot', PX, PY, 3, 9, 0.2, 1, 1.2, 0.8, '#6a5a3a', null, { sway: 0.3, sf: 4 }); }
      if (B === 'leather' || B === 'skull' || B === 'trophy') belt(LEATHER, 2.6, P.rim, B === 'leather' ? P.metalHi : null);
      if (B === 'obi') { belt(trimDeep, 5, P.rim, null); belt(P.accent, 1, null, null); }
      if (B === 'chain') { belt(P.metal, 2.2, P.rim, null); A.ctx.setLineDash([1.2 * s, 1 * s]); belt(P.metalHi, 0.9, null, null); A.ctx.setLineDash([]); }
      if (B === 'gold') { belt(GOLD, 4.2, P.rim, null); sp(0.1, (A.B.waist + 0.7) * s); disc(PX, PY, 2.6 * s, P.accent, GOLD, 0.8 * s); }
      if (B === 'skull') { sp(0.1, (A.B.waist + 0.8) * s); skullAt(PX, PY, 2.2 * s, P); }
      if (B === 'trophy') {
        for (let i = 0; i < 3; i++) {
          sp(0.08, (A.B.waist - i * 1.8) * s);
          strand('tr' + i, PX, PY, 3, 8 + i * 2, 0.1, 1, 1.1, 0.7, P.line, null, { sway: 0.3, sf: 4 + i, ph: i });
          disc(PX, PY + (8 + i * 2) * s, 1.3 * s, i === 1 ? BONE : P.metalHi, null);
        }
      }
    }
    function footWear(front, A, P) {
      const kx = front ? J.kFx : J.kBx, ky = front ? J.kFy : J.kBy, fx = front ? J.ftFx : J.ftBx, fy = front ? J.ftFy : J.ftBy;
      const fill = front ? P.body : P.back, rim = front ? P.rim : P.rimBack, s = A.s, ft = spec.feet;
      if (ft === 'boots' || ft === 'furboots') boot(front, '#24170f', P);
      else if (ft === 'sabatons' || ft === 'gilded') {
        boot(front, P.metal, P);
        stroke(ft === 'gilded' ? GOLD : P.metalHi, 0.9 * s, kx + (fx - kx) * 0.3, ky + (fy - ky) * 0.3, fx, fy);
      } else foot(kx, ky, fx, fy, ft === 'tabi' ? P.cloth : fill, rim);
      if (ft === 'furboots') { lerpPt(kx, ky, fx, fy, 0.25); disc(PX, PY, 4.2 * s, '#3a2f24', rim, A.rw * 0.7); }
      if (ft === 'wraps' || ft === 'sandals') {
        const dx = fx - kx, dy = fy - ky, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, ctx = A.ctx;
        ctx.strokeStyle = ft === 'sandals' ? LEATHER : P.line; ctx.lineWidth = (ft === 'sandals' ? 1.2 : 0.9) * s; ctx.beginPath();
        const n = ft === 'sandals' ? 2 : 4;
        for (let i = 0; i < n; i++) { const u = 0.7 + i * 0.09, x = kx + dx * u, y = ky + dy * u, w = 3.2 * s; ctx.moveTo(x - nx * w, y - ny * w - 0.8 * s); ctx.lineTo(x + nx * w, y + ny * w + 0.8 * s); }
        ctx.stroke();
      }
    }
    function skullAt(x, y, r, P) {
      disc(x, y, r, BONE, P.rim, A.rw * 0.5);
      disc(x - r * 0.35, y - r * 0.05, r * 0.26, INK, null);
      disc(x + r * 0.35, y - r * 0.05, r * 0.26, INK, null);
    }
    function headOf(A, P) {
      headBegin();
      const ctx = A.ctx, hr = spec.hair;
      if (H === 'hood') {
        P0(); pt(0.95, 0.75); pt(1.1, -0.55); pt(0.55, -1.35); pt(-0.5, -1.45); pt(-1.35, -0.75); pt(-1.9, 0.3); pt(-1.2, 0.6); pt(-0.6, 1.25);
        hshape(P.cloth, P.rim, true);
        disc(0.3, -0.05, 0.62, '#060506', null);
        faceOf(A, P, true);
        if (!FULL_MASK) eye(0.5, -0.1, 'slit', P.eye, 0.9);
        headEnd(); return;
      }
      if (H === 'greathelm') {
        P0(); pt(-1.05, 1.05); pt(-1.1, -0.5); pt(-0.75, -1.15); pt(0.35, -1.25); pt(1.05, -0.75); pt(1.12, 0.3); pt(1.0, 1.1);
        hshape(P.metal, P.rim, true);
        ctx.fillStyle = '#05070b'; ctx.fillRect(0.12, -0.45, 1.0, 0.85);
        eye(0.6, -0.12, 'visor', P.eye, 1.1);
        ctx.fillStyle = P.metal;
        for (let i = 0; i < 3; i++) ctx.fillRect(0.28 + i * 0.28, -0.45, 0.09, 0.85);
        stroke(P.metalHi, 0.08, -0.9, -0.6, 0.3, -1.05, 1.0, -0.6);
        headEnd(); return;
      }
      // hair behind the face
      if (hr === 'crop' || hr === 'ponytail' || hr === 'braids' || hr === 'bun' || hr === 'mohawk') { P0(); pt(0.7, -0.75); pt(0.2, -1.12); pt(-0.5, -1.1); pt(-1.08, -0.55); pt(-1.12, 0.25); pt(-0.6, 0.4); hshape(P.hair, P.rim, true); }
      if (hr === 'topknot') { P0(); pt(0.55, -0.8); pt(0.1, -1.05); pt(-0.4, -1.1); pt(-1.05, -0.7); pt(-1.15, 0.2); pt(-0.6, 0.5); hshape(P.hair, P.rim, true); }
      if (hr === 'long') { P0(); pt(0.6, -0.8); pt(0.1, -1.12); pt(-0.6, -1.1); pt(-1.15, -0.5); pt(-1.25, 0.9); pt(-0.6, 0.8); hshape(P.hair, P.rim, true); }
      if (hr === 'wild') {
        P0();
        for (let i = 0; i < 14; i++) { const a = -0.25 * Math.PI - i * (1.25 * Math.PI / 13), r = i % 2 ? 1.2 : 1.6; pt(Math.cos(a) * r - 0.2, Math.sin(a) * r * 0.95 - 0.05); }
        hshape(P.hair, P.rim, false);
      }
      if (hr === 'spikes') {
        P0(); pt(0.75, -0.6); pt(0.9, -1.25); pt(0.35, -1.0); pt(0.15, -1.75); pt(-0.25, -1.1); pt(-0.75, -1.6); pt(-0.8, -0.95); pt(-1.5, -1.05); pt(-1.12, -0.4); pt(-1.45, 0.1); pt(-1.0, 0.3);
        hshape(P.hair, P.rim, false);
      }
      hdisc(P.body, hr === 'shaved' ? undefined : null);
      if (hr === 'topknot') { disc(-0.55, -1.08, 0.3, P.hair, P.rim, U()); stroke(trim, 0.16, -0.55, -0.85, -0.9, -0.8, -1.2, -0.5); }
      if (hr === 'bun') { disc(-0.75, -0.85, 0.4, P.hair, P.rim, U()); stroke(trim, 0.12, -0.45, -1.1, -0.95, -0.55); }
      if (hr === 'mohawk') { P0(); pt(0.45, -0.95); pt(0.35, -1.55); pt(-0.2, -1.75); pt(-0.8, -1.5); pt(-1.1, -0.95); pt(-0.7, -1.0); pt(-0.1, -1.1); hshape(P.hair, P.rim, true); }
      if (hr === 'shaved') stroke(P.line, 0.05, -0.2, -0.9, 0.2, -0.95);
      faceOf(A, P, false);
      // headwear
      if (H === 'headband') stroke(trim, 0.22, -1.02, -0.45, 0.1, -0.62, 1.0, -0.38);
      if (H === 'bandana') { P0(); pt(1.02, -0.35); pt(0.75, -0.95); pt(-0.2, -1.12); pt(-1.0, -0.7); pt(-1.05, -0.2); hshape(P.accent, P.rim, true); }
      if (H === 'circlet') { stroke(P.metalHi, 0.16, -1.0, -0.5, 0.1, -0.68, 0.98, -0.42); disc(0.55, -0.62, 0.12, P.accent, null); }
      if (H === 'turban') {
        P0(); pt(1.05, -0.35); pt(1.0, -1.0); pt(0.4, -1.45); pt(-0.5, -1.5); pt(-1.15, -1.05); pt(-1.15, -0.3);
        hshape(trimDeep, P.rim, true);
        stroke(P.line, 0.07, -1.0, -0.65, 0.1, -1.05, 1.0, -0.7); stroke(P.line, 0.07, -1.05, -0.95, 0.0, -1.3, 0.8, -1.1);
        disc(0.75, -0.75, 0.16, P.accent, GOLD, 0.05);
      }
      if (H === 'straw') {
        P0(); pt(-2.0, -0.5); pt(-0.2, -1.75); pt(1.8, -0.45); pt(1.2, -0.38); pt(-0.2, -0.62); pt(-1.4, -0.4);
        hshape('#3a2e1c', P.rim, false);
        stroke('#6a5432', 0.08, -1.2, -0.75, -0.2, -1.4, 1.1, -0.7);
      }
      if (H === 'kabuto' || H === 'horned') {
        P0(); pt(-1.1, 0.3); pt(-1.15, -0.45); pt(-0.7, -1.12); pt(0.45, -1.18); pt(1.08, -0.6); pt(1.05, -0.25); pt(-0.1, -0.3); pt(-0.2, 0.5);
        hshape(P.metal, P.rim, false);
        stroke(P.metalHi, 0.07, -1.05, -0.4, 0.0, -0.45, 1.0, -0.3);
      }
      if (H === 'kabuto') {
        P0(); pt(0.05, -1.05); pt(-0.25, -1.9); pt(-0.05, -1.95); pt(0.35, -1.25); pt(0.75, -2.0); pt(0.95, -1.9); pt(0.6, -1.0);
        hshape(P.accent, P.rim, false);
      }
      if (H === 'horned') {
        P0(); pt(-0.55, -1.0); pt(-1.2, -1.45); pt(-1.55, -2.15); pt(-1.15, -1.75); pt(-0.25, -1.15); hshape(BONE, P.rim, true);
        P0(); pt(0.4, -1.05); pt(0.95, -1.5); pt(1.15, -2.2); pt(1.2, -1.55); pt(0.75, -0.9); hshape(BONE, P.rim, true);
      }
      if (H === 'crown') {
        P0(); pt(-0.95, -0.55); pt(-1.0, -1.35); pt(-0.6, -0.95); pt(-0.3, -1.6); pt(0.05, -1.0); pt(0.4, -1.6); pt(0.6, -0.95); pt(0.98, -1.3); pt(0.95, -0.5); pt(0.0, -0.7);
        hshape(GOLD, P.rim, false);
        disc(0.05, -0.85, 0.13, P.accent, null); disc(-0.6, -0.75, 0.09, P.accent, null); disc(0.6, -0.72, 0.09, P.accent, null);
      }
      if (H === 'demonhorns') {
        glow(0.4, -1.6, 0.7, P.accent, 0.18);
        P0(); pt(0.15, -0.85); pt(0.25, -1.5); pt(-0.15, -2.15); pt(0.45, -1.6); pt(0.55, -0.85); hshape(P.accent, P.rim, true);
        P0(); pt(-0.55, -0.9); pt(-0.75, -1.45); pt(-1.25, -1.9); pt(-0.6, -1.65); pt(-0.25, -0.95); hshape(P.accentDeep, P.rim, true);
      }
      if (F !== 'eyepatch' && !FULL_MASK) eye(0.48, -0.08, F === 'warpaint' ? 'angry' : 'slit', P.eye, 1);
      headEnd();
    }
    function faceOf(A, P, inHood) {
      const ctx = A.ctx;
      if (!inHood) {
        if (F === 'scar') stroke(P.line, 0.07, 0.2, -0.55, 0.45, -0.1, 0.75, 0.35);
        if (F === 'warpaint') { stroke(P.accent, 0.12, 0.15, 0.12, 0.55, 0.15, 0.9, 0.1); stroke(P.accent, 0.12, 0.2, 0.32, 0.55, 0.36, 0.85, 0.32); }
        if (F === 'eyepatch') { stroke(INK, 0.09, 1.0, -0.4, 0.0, -0.55, -1.0, -0.45); disc(0.5, -0.08, 0.24, INK, P.rim, U() * 0.6); }
      }
      if (F === 'veil') { P0(); pt(1.1, -0.02); pt(1.12, 0.5); pt(0.7, 0.98); pt(-0.1, 1.0); pt(-0.15, 0.08); hshape(trimDeep, P.rim, true); }
      if (F === 'menpo') {
        P0(); pt(1.1, -0.02); pt(1.14, 0.5); pt(0.8, 0.95); pt(0.05, 0.95); pt(0.0, 0.05); hshape(P.metal, P.rim, true);
        for (let i = 0; i < 3; i++) stroke(P.metalHi, 0.05, 0.6 + i * 0.12, 0.55, 0.6 + i * 0.12, 0.75);
      }
      if (F === 'oni') {
        P0(); pt(1.05, -0.5); pt(1.12, 0.35); pt(0.8, 0.9); pt(0.15, 0.95); pt(0.05, -0.55);
        hshape('#7a0c18', P.rim, true);
        P0(); pt(0.35, -0.6); pt(0.25, -1.25); pt(0.6, -0.7); hshape(BONE, P.rim, false);
        ctx.fillStyle = '#f2efe9'; ctx.fillRect(0.45, 0.45, 0.5, 0.1);
        eye(0.55, -0.1, 'angry', P.eye, 1);
      }
      if (F === 'kitsune') {
        P0(); pt(0.0, -0.75); pt(0.55, -0.65); pt(1.5, 0.2); pt(1.05, 0.55); pt(0.3, 0.9); pt(-0.05, 0.4);
        hshape('#e6dfd2', P.rim, true);
        P0(); pt(0.05, -0.65); pt(0.15, -1.35); pt(0.45, -0.7); hshape('#e6dfd2', P.rim, false);
        stroke(P.accent, 0.08, 0.35, -0.35, 0.65, -0.25); stroke(P.accent, 0.08, 0.7, 0.2, 1.2, 0.25);
        eye(0.6, -0.12, 'slit', P.eye, 0.85);
      }
      if (F === 'skull') {
        P0(); pt(0.0, -0.85); pt(0.75, -0.7); pt(1.12, -0.1); pt(1.05, 0.45); pt(0.75, 0.95); pt(0.1, 0.9); pt(-0.05, 0.2);
        hshape(BONE, P.rim, true);
        disc(0.58, -0.12, 0.24, INK, null); disc(0.9, 0.3, 0.08, INK, null);
        for (let i = 0; i < 3; i++) stroke(INK, 0.04, 0.45 + i * 0.13, 0.6, 0.45 + i * 0.13, 0.85);
        eye(0.58, -0.12, 'dot', P.eye, 0.9);
      }
      if (F === 'void') {
        glow(0.55, -0.05, 0.9, P.eye, 0.12);
        P0(); pt(0.0, -0.9); pt(0.8, -0.72); pt(1.15, 0.0); pt(1.0, 0.65); pt(0.5, 1.0); pt(0.0, 0.85);
        hshape(INK, P.rim, true);
        eye(0.62, -0.1, 'slit', P.eye, 1.15);
        stroke(P.eye, 0.04, 0.55, 0.2, 0.55, 0.7);
      }
    }
    function thigh(front, k, fill, line) {
      const s = A.s, kx = front ? J.kFx : J.kBx, ky = front ? J.kFy : J.kBy;
      const ex = J.hipX + (kx - J.hipX) * k, ey = J.hipY + (ky - J.hipY) * k;
      limb(fill, line, J.hipX, J.hipY, 6.8 * s * WEAR_K, ex, ey, 6.6 * s * WEAR_K);
    }
    function wings(A, P) {
      const s = A.s, ctx = A.ctx;
      sp(0.88, -(A.B.sBack + 1) * s);
      const bx = PX, by = PY, flap = Math.sin(A.t * 2.2) * 0.12;
      for (let side = 0; side < 2; side++) {
        const k = side ? 0.8 : 1, base = side ? -2.2 : -2.5;
        for (let i = 0; i < 4; i++) {
          const a = base + i * 0.3 + flap, len = (50 - i * 7) * s * k;
          const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
          limb(side ? darker(BONE, 0.55) : BONE, side ? P.rimBack : P.rim, bx, by, 3 * s, (bx + ex) / 2 + 4 * s, (by + ey) / 2 - 3 * s, 2 * s, ex, ey, 0.8 * s);
          if (!side) glow(ex, ey, 2.5 * s, P.accent, 0.3);
        }
      }
      ctx.globalAlpha = 1;
    }
    function banner(A, P, col, deep) {
      const s = A.s;
      sp(0.55, -(A.B.cBack + 1.5) * s);
      const px = PX - 2 * s, py = PY, tx = px - 4 * s, ty = J.headY - 30 * s;
      stroke('#2a1d14', 1.8 * s, px, py, tx, ty);
      const c = chain('flag', tx, ty + 2 * s, 4, 6 * s, -1, 0.05, { stiff: 0.2, sway: 0.5, sf: 3.5, grav: 0.05 });
      P0();
      for (let i = 0; i < 4; i++) pt(c[i * 2], c[i * 2 + 1]);
      for (let i = 3; i >= 0; i--) pt(c[i * 2] + 0.5 * s, c[i * 2 + 1] + 18 * s);
      shape(deep, P.rim, A.rw * 0.7, false);
      disc((c[2] + c[4]) / 2, (c[3] + c[5]) / 2 + 9 * s, 3 * s, col, null);
    }
    customCache.set(key, d);
    return d;
  }
  /** Aura: particles around the fighter, drawn behind them. */
  function aura(kind, col, A, P) {
    const s = A.s, ctx = A.ctx, t = A.t, ga = ctx.globalAlpha;
    const cx = (J.hipX + J.shX) / 2, top = J.headY - J.headR * 2, bot = Math.max(J.ftFy, J.ftBy);
    const H = bot - top;
    if (kind === 'void') {
      ctx.strokeStyle = col; ctx.lineWidth = 1.6 * s; ctx.globalAlpha = ga * (0.35 + 0.15 * Math.sin(t * 3));
      ctx.beginPath(); ctx.ellipse(cx, bot - 2 * s, 26 * s, 6 * s, 0, 0, TAU); ctx.stroke();
    }
    if (kind === 'shadow' || kind === 'blood') glow(cx, bot - H * 0.15, H * 0.22, col, 0.08);
    const n = kind === 'sparks' ? 3 : 9;
    for (let i = 0; i < n; i++) {
      const ph = i * 0.6180339 % 1;
      if (kind === 'sparks') {
        if ((t * 10 + i * 3 | 0) % 4) continue;
        let x = cx + Math.sin(i * 5.1 + (t * 7 | 0)) * 16 * s, y = top + H * (0.2 + ph * 0.6);
        ctx.strokeStyle = i % 2 ? '#ffffff' : col; ctx.lineWidth = 1.1 * s; ctx.globalAlpha = ga * 0.9; ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += Math.sin(k * 7.3 + i + (t * 20 | 0)) * 5 * s; y += 5 * s; ctx.lineTo(x, y); }
        ctx.stroke();
        continue;
      }
      if (kind === 'petals' || kind === 'frost') {
        // drifting down and back
        const u = (t * (kind === 'petals' ? 0.22 : 0.16) + ph) % 1;
        const x = cx + 30 * s - u * 70 * s + Math.sin(t * 2 + i * 2.3) * 6 * s, y = top - 10 * s + u * (H + 20 * s);
        ctx.globalAlpha = ga * Math.min(1, (1 - u) * 2) * 0.85; ctx.fillStyle = col;
        if (kind === 'petals') { ctx.beginPath(); ctx.ellipse(x, y, 2.2 * s, 1.1 * s, t * 2 + i, 0, TAU); ctx.fill(); }
        else { ctx.fillRect(x - 0.9 * s, y - 0.9 * s, 1.8 * s, 1.8 * s); }
        continue;
      }
      if (kind === 'gold' || kind === 'void') {
        // motes orbiting the body
        const a = t * (kind === 'void' ? -1.6 : 1.2) + i * TAU / n, r = (18 + ph * 10) * s;
        const x = cx + Math.cos(a) * r, y = top + H * (0.25 + ph * 0.55) + Math.sin(a) * 4 * s;
        ctx.globalAlpha = ga * (Math.sin(a) < 0 ? 0.9 : 0.35); ctx.fillStyle = i % 3 ? col : '#ffffff';
        ctx.beginPath(); ctx.arc(x, y, 1.3 * s, 0, TAU); ctx.fill();
        continue;
      }
      // embers, shadow wisps, blood mist: rising
      const sp0 = kind === 'embers' ? 0.45 : 0.25;
      const u = (t * sp0 + ph) % 1;
      const x = cx + Math.sin(i * 2.1 + t * 1.5) * 12 * s - u * 6 * s, y = bot - u * H * 1.05;
      ctx.globalAlpha = ga * (1 - u) * (kind === 'embers' ? 0.9 : 0.5);
      ctx.fillStyle = kind === 'embers' && i % 2 ? '#ffd27a' : col;
      if (kind === 'embers') ctx.fillRect(x, y, 1.7 * s, 1.7 * s);
      else { ctx.beginPath(); ctx.arc(x, y, (kind === 'shadow' ? 5 : 3.5) * s * (0.5 + u), 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = ga;
  }

  REP.InkArt = { draw, DESIGNS, customDesign };
})();
