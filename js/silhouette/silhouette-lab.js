/* REPERCUSSION — Silhouette Lab (silhouette-lab.html)
 *
 * A standalone test bench for a solid silhouette look on ONE fighter.
 * It reuses the game's own fighter, move and pose data (REP.Fighter,
 * buildPose, REP.solvePose), so every joint is exactly where the game puts
 * it, but it runs no game loop and never touches the main renderer.
 *
 * Per frame:
 *   1. pose the fighter (state + frame → buildPose → solve: the game's joints)
 *   2. clear the reusable offscreen buffer and draw every body part into it
 *      as filled shapes (tapered capsules, torso, head, hands, feet, scarf,
 *      weapon), or the PNG parts pinned to the joints
 *   3. 'source-in' fill the buffer with #09090d, so everything merges into one
 *      seamless silhouette, then reset to 'source-over'
 *   4. composite onto the visible canvas: rim-light copy offset toward the
 *      light, optional faint outline, then the silhouette itself
 *   5. draw the glowing eyes on the visible canvas, on top
 */
(function () {
  'use strict';
  const REP = window.REP;

  const SIL = '#09090d';
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ------------------------------------------------------------------
   * Canvases: the visible stage, plus two offscreen buffers created ONCE
   * and only resized when the stage size changes.
   * ------------------------------------------------------------------ */
  const stage = $('stage');
  const ctx = stage.getContext('2d');
  const buf = document.createElement('canvas');   // the silhouette
  const bctx = buf.getContext('2d');
  const rimBuf = document.createElement('canvas'); // the silhouette tinted as rim light
  const rctx = rimBuf.getContext('2d');
  let W = 0, H = 0, dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.round(window.innerWidth * dpr);
    H = Math.round(window.innerHeight * dpr);
    if (stage.width !== W || stage.height !== H) {
      stage.width = W; stage.height = H;
      buf.width = W; buf.height = H;      // resizing also clears; done only here
      rimBuf.width = W; rimBuf.height = H;
    }
  }
  window.addEventListener('resize', resize);
  resize();

  /* ------------------------------------------------------------------
   * State
   * ------------------------------------------------------------------ */
  const S = {
    charId: 'duelist',
    pose: 'idle',
    frame: 0,          // frames into the current pose
    playing: true,
    facing: 1,
    zoom: 2.6,
    rim: 0,            // index into RIMS
    outline: true,
    bg: 0,             // index into BACKDROPS
    eyes: true,
    source: 'shapes',  // 'shapes' | 'png'
    joints: false
  };
  const RIMS = [
    { name: 'Rim: upper left', dx: -1, dy: -1 },
    { name: 'Rim: upper right', dx: 1, dy: -1 },
    { name: 'Rim: above', dx: 0, dy: -1.3 },
    { name: 'Rim: off', dx: 0, dy: 0, off: true }
  ];
  const BACKDROPS = [
    { name: 'Crimson dusk', paint: (c) => { gradient(c, '#7a2a30', '#2a1216'); moon(c, 'rgba(230,70,60,0.55)'); floor(c, 'rgba(20,8,10,0.55)'); } },
    { name: 'Night', paint: (c) => { gradient(c, '#1d1d26', '#0c0c10'); floor(c, 'rgba(0,0,0,0.4)'); } },
    { name: 'Mid grey', paint: (c) => { gradient(c, '#86838a', '#5d5a60'); floor(c, 'rgba(0,0,0,0.18)'); } },
    { name: 'Pale dawn', paint: (c) => { gradient(c, '#efe6d6', '#cfc2ae'); moon(c, 'rgba(255,250,235,0.9)'); floor(c, 'rgba(60,40,30,0.15)'); } }
  ];

  let F = null;          // the test fighter
  let POSES = [];        // [{id, label, key, ...}]

  /* ------------------------------------------------------------------
   * The fighter and its poses (all from the game's own data)
   * ------------------------------------------------------------------ */
  function makeFighter(id) {
    const f = new REP.Fighter(id, 0, {});
    f.blendIn = 0;
    f.time = 0;
    f.seed = 1.3;
    return f;
  }

  function findMove(f, re) {
    const all = [...(f.moves.light || []), f.moves.heavy, f.moves.air].filter(Boolean);
    return all.find((m) => re.test(m.name || ''));
  }

  /** A technique from the martial-arts library, compiled for this fighter's weapon. */
  function technique(f, id) {
    const T = REP.Arts.TECHNIQUES[id];
    return REP.compileMove(Object.assign({}, T, { unarmed: true, trail: false, technique: id }), f.weapon, 'light');
  }

  function buildPoses(f) {
    const punch = findMove(f, /jab|cross|hook|punch|uppercut/i) || f.moves.light[0];
    const kick = findMove(f, /kick/i) || technique(f, 'front');
    // play the whole move, then hold the last frame briefly before looping
    const atk = (m) => { const total = m.startup + m.active + m.recovery; return { kind: 'attack', move: m, total, len: total + 24 }; };
    return [
      { id: 'idle', label: 'Idle', key: '1', kind: 'idle', len: 240 },
      Object.assign({ id: 'punch', label: punch === f.moves.light[0] && !/jab|cross|hook|punch|uppercut/i.test(punch.name) ? 'Strike · ' + punch.name : 'Punch · ' + punch.name, key: '2' }, atk(punch)),
      Object.assign({ id: 'kick', label: 'Kick · ' + kick.name, key: '3' }, atk(kick)),
      { id: 'block', label: 'Block', key: '4', kind: 'block', len: 240 },
      { id: 'jump', label: 'Jump', key: '5', kind: 'jump', len: 64 },
      { id: 'crouch', label: 'Crouch', key: '6', kind: 'crouch', len: 240 },
      { id: 'walk', label: 'Walk', key: '7', kind: 'walk', len: 120 },
      Object.assign({ id: 'heavy', label: 'Heavy · ' + f.moves.heavy.name, key: '8' }, atk(f.moves.heavy)),
      { id: 'dodge', label: 'Dodge', key: '9', kind: 'dodge', len: REP.DODGE.frames + 14 },
      { id: 'hit', label: 'Hit', key: '0', kind: 'hit', len: 40 },
      { id: 'down', label: 'Knockdown', kind: 'knockdown', len: 70 },
      { id: 'victory', label: 'Victory', kind: 'victory', len: 120 }
    ];
  }

  /** Put the fighter in pose P at frame t, using the game's own pose builder. */
  function applyPose(f, P, t) {
    f.facing = S.facing;
    f.time = t / 60;
    f.vx = 0; f.vy = 0; f.vz = 0; f.y = 0;
    f.jumpSquat = 0; f.landT = 0; // "grounded" is derived from y
    f.crouchBlock = false; f.blendIn = 0;
    f.move = null;
    const tt = t % P.len;
    switch (P.kind) {
      case 'attack':
        f.state = 'attack'; f.move = P.move;
        f.stateTime = Math.min(tt, P.total);
        break;
      case 'jump': {
        // a full arc: rise, apex, fall (y for the drawing, vy for the pose)
        const u = tt / P.len, v0 = 11;
        f.state = 'jump';
        f.vy = -v0 + 2 * v0 * u;
        f.y = Math.sin(u * Math.PI) * 44;
        f.stateTime = tt;
        break;
      }
      case 'walk':
        f.state = 'walk'; f.vx = f.walkSpeed * f.facing; f.stateTime = tt;
        if (tt === 0) f.walkPhase = 0;
        break;
      case 'dodge':
        f.state = 'dodge'; f.dodgeDir = -1; f.stateTime = Math.min(tt, REP.DODGE.frames);
        break;
      case 'hit':
        f.state = 'hitstun'; f.stunFrames = 26; f.lastHitHeavy = true; f.hitHigh = true; f.stateTime = Math.min(tt, 26);
        break;
      case 'knockdown':
        if (tt < 30) { f.state = 'knockdown'; f.stateTime = tt; } else { f.state = 'down'; f.stateTime = tt - 30; }
        break;
      case 'victory':
        f.state = 'victory'; f.stateTime = tt;
        break;
      default:
        f.state = P.kind; f.stateTime = tt;
    }
    f.buildPose();
    f.solve();
  }

  /* ------------------------------------------------------------------
   * Joints in frame space (x un-mirrored; the drawing mirrors with scale)
   * ------------------------------------------------------------------ */
  const J = {};
  function loadJoints(f) {
    const j = f.joints, fc = f.facing;
    for (const k in j) {
      if (k === '_tmp') continue;
      const c = k.charCodeAt(k.length - 1);
      J[k] = (c === 88 || c === 120) ? j[k] * fc : j[k];
    }
  }

  /* ------------------------------------------------------------------
   * Shape primitives (all filled, never stroked)
   * ------------------------------------------------------------------ */
  /** Tapered capsule from (x1,y1) radius r1 to (x2,y2) radius r2, added to the current path. */
  function capsule(c, x1, y1, r1, x2, y2, r2) {
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
    if (d <= Math.abs(r1 - r2) + 0.01) {
      const big = r1 > r2;
      c.moveTo((big ? x1 : x2) + (big ? r1 : r2), big ? y1 : y2);
      c.arc(big ? x1 : x2, big ? y1 : y2, big ? r1 : r2, 0, Math.PI * 2);
      return;
    }
    const th = Math.atan2(dy, dx), a = Math.acos((r1 - r2) / d);
    c.moveTo(x1 + r1 * Math.cos(th + a), y1 + r1 * Math.sin(th + a));
    c.arc(x1, y1, r1, th + a, th - a + Math.PI * 2);        // round end around joint 1
    c.arc(x2, y2, r2, th - a, th + a);                      // round end around joint 2
    c.closePath();
  }
  function disc(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }

  /* ------------------------------------------------------------------
   * Step 3a: the body as filled shapes (body units × fighter scale)
   * ------------------------------------------------------------------ */
  function drawShapes(c, f) {
    const s = f.scale, L = f.look || {}, acc = L.accessories || [];
    const bulk = 1 + (f.bulk || 0) * 0.5;
    c.beginPath();

    // legs: thigh hip→knee, shin knee→ankle, foot from the ankle forward
    for (const side of ['B', 'F']) {
      const kx = J['k' + side + 'x'], ky = J['k' + side + 'y'], ax = J['ft' + side + 'x'], ay = J['ft' + side + 'y'];
      capsule(c, J.hipX, J.hipY, 6.8 * s * bulk, kx, ky, 4.5 * s * bulk);
      capsule(c, kx, ky, 4.4 * s * bulk, ax, ay, 2.7 * s);
      // foot: forward is the shin's normal that points toward the facing side
      const sl = Math.hypot(ax - kx, ay - ky) || 1, ux = (ax - kx) / sl, uy = (ay - ky) / sl;
      const tx = uy, ty = -ux; // perpendicular, +x when the shin is upright
      capsule(c, ax - tx * 2 * s, ay - ty * 2 * s + uy * 1.2 * s, 2.9 * s, ax + tx * 8.5 * s + ux * 1.6 * s, ay + ty * 8.5 * s + uy * 1.6 * s, 1.7 * s);
    }

    // torso: a tapered wedge hip → shoulders, chest carried forward
    {
      const dx = J.shX - J.hipX, dy = J.shY - J.hipY, l = Math.hypot(dx, dy) || 1;
      const ux = dx / l, uy = dy / l, nx = uy, ny = -ux; // n = toward the front when upright
      const at = (t, front, back) => [
        [J.hipX + dx * t + nx * front * s * bulk, J.hipY + dy * t + ny * front * s * bulk],
        [J.hipX + dx * t - nx * back * s * bulk, J.hipY + dy * t - ny * back * s * bulk]
      ];
      const rows = [at(0, 6.5, 6.8), at(0.35, 6.2, 6.4), at(0.7, 8.4, 7.4), at(0.95, 7.2, 7.6)];
      c.moveTo(rows[0][0][0], rows[0][0][1]);
      for (let i = 1; i < rows.length; i++) c.lineTo(rows[i][0][0], rows[i][0][1]);
      for (let i = rows.length - 1; i >= 0; i--) c.lineTo(rows[i][1][0], rows[i][1][1]);
      c.closePath();
      disc(c, J.hipX, J.hipY, 6.8 * s * bulk);                         // pelvis
      disc(c, J.shX - ux * 3 * s, J.shY - uy * 3 * s, 7.2 * s * bulk); // shoulder girdle
    }

    // neck and head
    capsule(c, J.shX, J.shY, 3.4 * s, J.neckX, J.neckY, 2.9 * s);
    const hr = J.headR;
    const hdx = J.headX - J.neckX, hdy = J.headY - J.neckY, hl = Math.hypot(hdx, hdy) || 1;
    const hux = hdx / hl, huy = hdy / hl, hfx = -huy, hfy = hux; // head up / head forward
    if (L.head === 'helm') {
      disc(c, J.headX, J.headY, hr * 1.08);
      capsule(c, J.headX - hux * hr * 0.9, J.headY - huy * hr * 0.9, hr * 0.15, J.headX + hux * hr * 1.35, J.headY + huy * hr * 1.35, hr * 0.12);
    } else {
      disc(c, J.headX, J.headY, hr * 0.96);
      // jaw: a little forward and down, so the head reads in profile
      disc(c, J.headX + (hfx * 0.32 - hux * 0.42) * hr, J.headY + (hfy * 0.32 - huy * 0.42) * hr, hr * 0.62);
    }
    if (acc.includes('topknot')) {
      const bx = J.headX + hux * hr * 0.75 - hfx * hr * 0.55, by = J.headY + huy * hr * 0.75 - hfy * hr * 0.55;
      disc(c, bx, by, hr * 0.32);
      capsule(c, bx, by, hr * 0.2, bx - hfx * hr * 0.9 + hux * hr * 0.25, by - hfy * hr * 0.9 + huy * hr * 0.25, hr * 0.08);
    }

    // arms: back arm first (order does not matter once filled as one colour)
    for (const side of ['B', 'F']) {
      const ex = J['e' + side + 'x'], ey = J['e' + side + 'y'], hx = J['h' + side + 'x'], hy = J['h' + side + 'y'];
      capsule(c, J.shX, J.shY, 4.6 * s * bulk, ex, ey, 3.5 * s * bulk);
      capsule(c, ex, ey, 3.5 * s * bulk, hx, hy, 2.6 * s);
      disc(c, hx, hy, 3.3 * s);                                        // fist
    }
    if (acc.includes('pauldron')) disc(c, J.shX, J.shY - 1 * s, 6.5 * s);
    c.fill();

    // scarf: wraps the neck and trails behind, rippling with time
    if (acc.includes('scarf')) scarf(c, f, s);
  }

  function scarf(c, f, s) {
    const t = f.time;
    c.beginPath();
    capsule(c, J.shX, J.shY - 1 * s, 4.6 * s, J.neckX, J.neckY + 1 * s, 4.1 * s);
    c.fill();
    for (let tail = 0; tail < 2; tail++) {
      const len = (tail ? 22 : 30) * s, segs = 10, w0 = 3.3 * s;
      const baseX = J.neckX - 2 * s, baseY = J.neckY + 2 * s;
      const top = [], bot = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = baseX - u * len;
        const y = baseY + u * (9 + tail * 6) * s + Math.sin(t * 7 + u * 5 + tail) * u * 3.2 * s;
        const w = w0 * (1 - u * 0.65);
        top.push([x, y - w]); bot.push([x, y + w]);
      }
      c.beginPath();
      c.moveTo(top[0][0], top[0][1]);
      for (const p of top) c.lineTo(p[0], p[1]);
      for (let i = bot.length - 1; i >= 0; i--) c.lineTo(bot[i][0], bot[i][1]);
      c.closePath();
      c.fill();
    }
  }

  /* ------------------------------------------------------------------
   * Step 3b (optional): PNG parts pinned to the joints
   * Uses The Duelist's cut-out parts and their pivots (a → b along the bone).
   * ------------------------------------------------------------------ */
  const PNG = { ready: false, imgs: {} };
  function loadPng() {
    const R = REP.DuelistRig;
    if (!R || PNG.loading) return;
    PNG.loading = true;
    const names = Object.keys(R.parts);
    let left = names.length;
    names.forEach((n) => {
      const img = new Image();
      img.onload = () => { PNG.imgs[n] = img; if (--left === 0) PNG.ready = true; };
      img.onerror = () => { console.warn('PNG part failed to load:', n); if (--left === 0) PNG.ready = true; };
      img.src = R.base + R.parts[n].file;
    });
  }
  function jointXY(name) {
    const X = J[name + 'X'] !== undefined ? J[name + 'X'] : J[name + 'x'];
    const Y = J[name + 'Y'] !== undefined ? J[name + 'Y'] : J[name + 'y'];
    return [X, Y];
  }
  function drawPngParts(c, f) {
    const R = REP.DuelistRig, s = f.scale;
    for (const sl of R.slots) {
      if (typeof sl === 'string') { if (sl === 'weaponF') drawWeapon(c, f, false); continue; }
      const part = R.parts[sl.part], img = PNG.imgs[sl.part];
      if (!img) continue;
      const [ax, ay] = jointXY(sl.from), [bx, by] = jointXY(sl.to);
      let dx = bx - ax, dy = by - ay;
      const bone = Math.hypot(dx, dy) || 1;
      dx /= bone; dy /= bone;
      if (sl.level) { // ease toward the body's upright axis (feet stay flatter)
        const ux = J.shX - J.hipX, uy = J.shY - J.hipY, ul = Math.hypot(ux, uy) || 1;
        let da = Math.atan2(uy / ul, ux / ul) - Math.atan2(dy, dx);
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const a = Math.atan2(dy, dx) + da * sl.level;
        dx = Math.cos(a); dy = Math.sin(a);
      }
      const at = sl.at || 0;
      const x = ax + (bx - ax) * at + dx * (sl.shift || 0) * s;
      const y = ay + (by - ay) * at + dy * (sl.shift || 0) * s;
      const len = sl.len ? sl.len * s : bone * (sl.lenK || 1);
      const ab = Math.hypot(part.b[0] - part.a[0], part.b[1] - part.a[1]) || 1;
      const k = len / ab;
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(dy, dx));
      c.scale(k, k * (sl.widthK || 1));
      c.rotate(-Math.atan2(part.b[1] - part.a[1], part.b[0] - part.a[0]));
      c.drawImage(img, -part.a[0], -part.a[1]);
      c.restore();
    }
  }

  /** The fighter's weapon, from the game's weapon drawer (colours are discarded by the fill pass). */
  function drawWeapon(c, f, back) {
    const L = f.look;
    const C = { metal: L.metal, metalDark: L.metalDark, handle: L.handle, glint: L.glint, accent: L.accent, facing: 1, ext: 0, time: f.time };
    const x = back ? J.hBx : J.hFx, y = back ? J.hBy : J.hFy;
    const dx = back ? J.wBdx : J.wdx, dy = back ? J.wBdy : J.wdy;
    if (f.weapon.draw === 'fist') return;
    REP.drawWeapon(c, f.weapon, x, y, dx, dy, f.scale, C);
  }

  /* ------------------------------------------------------------------
   * Frame
   * ------------------------------------------------------------------ */
  function originX() { return W * (window.innerWidth > 720 ? 0.56 : 0.6); }
  function groundY() { return H * 0.8; }

  function render() {
    const P = POSES.find((p) => p.id === S.pose) || POSES[0];
    applyPose(F, P, S.frame);
    loadJoints(F);
    const Z = S.zoom * dpr * (H / dpr < 500 ? 0.55 : 1);
    const ox = originX(), gy = groundY();

    // ---- background (visible canvas) ----
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    BACKDROPS[S.bg].paint(ctx);
    // ground shadow, shrinking as the fighter leaves the floor
    const lift = clamp(1 - F.y / 120, 0.35, 1);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.42 * lift).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(ox, gy + 2 * Z, 30 * F.scale * Z * lift, 5 * Z * lift, 0, 0, Math.PI * 2); ctx.fill();

    // ---- step 3: silhouette into the reusable offscreen buffer ----
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalCompositeOperation = 'source-over';
    bctx.clearRect(0, 0, W, H);
    bctx.setTransform(Z, 0, 0, Z, ox, gy - F.y * Z);
    bctx.scale(F.facing, 1);
    bctx.lineCap = 'round'; bctx.lineJoin = 'round';
    bctx.fillStyle = SIL;
    if (S.source === 'png' && PNG.ready && F.charId === 'duelist') {
      drawPngParts(bctx, F);
    } else {
      if (F.weapon.grip === 'dual') drawWeapon(bctx, F, true);
      drawShapes(bctx, F);
      drawWeapon(bctx, F, false);
    }
    // one colour for everything drawn: parts, weapon, scarf merge without seams
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalCompositeOperation = 'source-in';
    bctx.fillStyle = SIL;
    bctx.fillRect(0, 0, W, H);
    bctx.globalCompositeOperation = 'source-over';

    // ---- step 4: composite with a rim light ----
    const rim = RIMS[S.rim];
    const rimCol = S.bg === 3 ? 'rgba(255,255,255,0.95)' : 'rgba(255,226,200,0.9)';
    if (!rim.off || S.outline) {
      rctx.setTransform(1, 0, 0, 1, 0, 0);
      rctx.globalCompositeOperation = 'source-over';
      rctx.clearRect(0, 0, W, H);
      rctx.drawImage(buf, 0, 0);
      rctx.globalCompositeOperation = 'source-in';
      rctx.fillStyle = rimCol;
      rctx.fillRect(0, 0, W, H);
      rctx.globalCompositeOperation = 'source-over';
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (S.outline) { // faint all-round edge so the shape separates from any backdrop
      const o = Math.max(1, 0.55 * Z);
      ctx.globalAlpha = 0.22;
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        ctx.drawImage(rimBuf, Math.cos(a) * o, Math.sin(a) * o);
      }
      ctx.globalAlpha = 1;
    }
    if (!rim.off) { // directional rim: a lit copy nudged toward the light
      const o = 0.75 * Z;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(rimBuf, rim.dx * o, rim.dy * o);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(buf, 0, 0);

    // ---- step 5: details on top of the composited silhouette ----
    if (S.eyes) drawEyes(Z, ox, gy);
    if (S.joints) drawJoints(Z, ox, gy);
    readout(P);
  }

  /** Glowing eye on the visible canvas, placed from the head joint. */
  function drawEyes(Z, ox, gy) {
    const f = F, hr = J.headR;
    const hdx = J.headX - J.neckX, hdy = J.headY - J.neckY, hl = Math.hypot(hdx, hdy) || 1;
    const ux = hdx / hl, uy = hdy / hl;          // head "up"
    const fx = -uy, fy = ux;                     // head "forward"
    const lx = J.headX + fx * hr * 0.58 + ux * hr * 0.05;
    const ly = J.headY + fy * hr * 0.58 + uy * hr * 0.05;
    const sx = ox + lx * f.facing * Z, sy = gy - f.y * Z + ly * Z;
    const flicker = 0.85 + Math.sin(f.time * 9) * 0.08;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(fy, fx * f.facing));
    ctx.shadowColor = 'rgba(255,60,50,0.95)';
    ctx.shadowBlur = 7 * Z;
    ctx.fillStyle = 'rgba(255,70,55,' + flicker.toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(0, 0, 2.4 * Z, 0.9 * Z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe2d8';
    ctx.beginPath(); ctx.ellipse(0.4 * Z, 0, 0.95 * Z, 0.38 * Z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawJoints(Z, ox, gy) {
    const names = ['hip', 'sh', 'neck', 'head', 'kF', 'kB', 'ftF', 'ftB', 'eF', 'eB', 'hF', 'hB'];
    ctx.save();
    ctx.fillStyle = '#4dff88';
    for (const n of names) {
      const [x, y] = jointXY(n);
      ctx.beginPath(); ctx.arc(ox + x * F.facing * Z, gy - F.y * Z + y * Z, 2.2 * dpr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /* ---- backdrop helpers ---- */
  function gradient(c, top, bottom) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  function moon(c, col) {
    c.fillStyle = col;
    c.beginPath(); c.arc(W * 0.7, H * 0.3, Math.min(W, H) * 0.13, 0, Math.PI * 2); c.fill();
  }
  function floor(c, col) {
    c.fillStyle = col; c.fillRect(0, groundY(), W, H - groundY());
  }

  /* ------------------------------------------------------------------
   * Controls
   * ------------------------------------------------------------------ */
  function setPose(id) { S.pose = id; S.frame = 0; syncUI(); }
  function buildPoseButtons() {
    const box = $('poses');
    box.innerHTML = '';
    for (const p of POSES) {
      const b = document.createElement('button');
      b.dataset.pose = p.id;
      b.innerHTML = '<span></span>' + (p.key ? '<kbd>' + p.key + '</kbd>' : '');
      b.firstChild.textContent = p.label;
      b.addEventListener('click', () => setPose(p.id));
      box.append(b);
    }
  }
  function syncUI() {
    document.querySelectorAll('#poses button').forEach((b) => b.classList.toggle('on', b.dataset.pose === S.pose));
    $('play').firstChild.textContent = S.playing ? 'Pause ' : 'Play ';
    $('rim').firstChild.textContent = RIMS[S.rim].name + ' ';
    $('rim').classList.toggle('on', !RIMS[S.rim].off);
    $('outline').classList.toggle('on', S.outline);
    $('bg').firstChild.textContent = BACKDROPS[S.bg].name + ' ';
    $('eyes').classList.toggle('on', S.eyes);
    $('joints').classList.toggle('on', S.joints);
    const pngOK = F && F.charId === 'duelist' && !!REP.DuelistRig;
    $('source').disabled = !pngOK;
    $('source').firstChild.textContent = (S.source === 'png' && pngOK ? 'PNG parts' : 'Shapes') + ' ';
    $('source').classList.toggle('on', S.source === 'png' && pngOK);
    $('zoom').value = S.zoom;
  }
  function readout(P) {
    const len = P.len;
    $('scrub').value = (S.frame % len) / len;
    $('readout').textContent = `${P.label}\nstate ${F.state}  frame ${S.frame % len}/${len}${F.move ? '\nmove ' + F.move.name : ''}`;
  }
  const A = {
    play() { S.playing = !S.playing; },
    flip() { S.facing = -S.facing; },
    rim() { S.rim = (S.rim + 1) % RIMS.length; },
    outline() { S.outline = !S.outline; },
    bg() { S.bg = (S.bg + 1) % BACKDROPS.length; },
    eyes() { S.eyes = !S.eyes; },
    source() { S.source = S.source === 'png' ? 'shapes' : 'png'; if (S.source === 'png') loadPng(); },
    joints() { S.joints = !S.joints; },
    collapse() { $('panel').classList.toggle('min'); }
  };
  for (const k in A) { const el = $(k); if (el) el.addEventListener('click', () => { A[k](); el.blur(); syncUI(); }); }
  // plain-text labels for buttons that change text
  ['play', 'rim', 'bg', 'source'].forEach((id) => { const b = $(id); const kbd = b.querySelector('kbd'); b.textContent = ''; b.append(document.createTextNode(''), kbd); });
  $('zoom').addEventListener('input', (e) => { S.zoom = +e.target.value; });
  $('scrub').addEventListener('input', (e) => {
    const P = POSES.find((p) => p.id === S.pose);
    S.playing = false; S.frame = Math.round(+e.target.value * (P.len - 1)); syncUI();
  });
  $('fighter').addEventListener('change', (e) => { loadFighter(e.target.value); e.target.blur(); });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
    const P = POSES.find((p) => p.key === e.key);
    if (P) { setPose(P.id); return; }
    const map = { ' ': 'play', f: 'flip', r: 'rim', o: 'outline', b: 'bg', e: 'eyes', p: 'source', j: 'joints', h: 'collapse' };
    const k = map[e.key.toLowerCase()];
    if (k) { e.preventDefault(); A[k](); syncUI(); return; }
    if (e.key === ',' || e.key === '.') { S.playing = false; S.frame = Math.max(0, S.frame + (e.key === '.' ? 1 : -1)); syncUI(); }
    if (e.key === '+' || e.key === '=') S.zoom = clamp(S.zoom + 0.2, 1, 5);
    if (e.key === '-') S.zoom = clamp(S.zoom - 0.2, 1, 5);
  });

  function loadFighter(id) {
    S.charId = id;
    F = makeFighter(id);
    POSES = buildPoses(F);
    if (!POSES.some((p) => p.id === S.pose)) S.pose = 'idle';
    if (id !== 'duelist') S.source = 'shapes';
    S.frame = 0;
    buildPoseButtons();
    syncUI();
  }

  /* ---- boot ---- */
  const C = REP.Characters;
  const sel = $('fighter');
  for (const id of Object.keys(C.all)) {
    const o = document.createElement('option');
    o.value = id; o.textContent = C.all[id].name || id;
    sel.append(o);
  }
  sel.value = 'duelist';
  if (window.innerWidth < 720 || window.innerHeight < 500) $('panel').classList.add('min');
  loadFighter('duelist');

  let last = performance.now(), acc = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    acc += Math.min(100, now - last); last = now;
    while (acc >= 1000 / 60) { acc -= 1000 / 60; if (S.playing) S.frame++; }
    render();
  }
  requestAnimationFrame(loop);

  REP.SilhouetteLab = { S, setPose, get fighter() { return F; }, A };
})();
