/* REPERCUSSION — the Story mode arenas: four lands, forty places to fight.
 *
 * Each Story stage has two arenas of its own (its fights alternate between
 * them; the champion is always met in the second), so the 160 fights of the
 * journey never sit on the same backdrop for long. Every arena is painted
 * procedurally into the same parallax layers as the classic arenas in
 * stages.js, using its toolkit (REP.Stages.T) plus the painters below.
 *
 *   asia     sands, caravans, the long wall, clay soldiers, bamboo, rice
 *            terraces, the vermilion palace, the eastern harbour
 *   europe   Paris at night, a cathedral nave, the blade court, a fjord,
 *            a frozen march, the Black Forest, a stone circle, a burning mill
 *   africa   the Gold Coast, a royal compound, the Nile, the hall of pillars,
 *            the savanna, baobabs, floating plateaus, the great falls, the
 *            temple of the sun
 *   hell     gates, chains, ash, bone, shadow, cages, pikes, fire, harvest,
 *            skulls
 *   dojo     the masters' hall, for bouts in the Dojo
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const S = REP.Stages, T = S.T, FB = S.FB, TAU = Math.PI * 2;
  const { rgba, vgrad, ridge, fog, moon, clouds, tower, column, arch, banner, torii, pagoda, deadTree, smoke, wall, spears, rubble, rooftops, chainDown } = T;

  /* ------------------------------------------------------------------
   * More painters
   * ------------------------------------------------------------------ */
  function tri(g, x0, y0, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.closePath(); g.fill(); }

  /** Smooth rolling dunes or hills, filled down past the floor. */
  function dunes(g, w, base, amp, col, rnd, span) {
    span = span || 260;
    g.fillStyle = col; g.beginPath(); g.moveTo(-20, FB + 30);
    let x = -20, y = base - amp * rnd();
    g.lineTo(x, y);
    while (x < w + 40) {
      const nx = x + span * (0.55 + rnd() * 0.8), ny = base - amp * (0.15 + rnd() * 0.85);
      g.quadraticCurveTo(x + (nx - x) * (0.4 + rnd() * 0.3), Math.min(y, ny) - amp * 0.35 * rnd(), nx, ny);
      x = nx; y = ny;
    }
    g.lineTo(w + 40, FB + 30); g.closePath(); g.fill();
  }

  function stars(g, w, hMax, n, rnd, a) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(255,248,232,${(a || 0.7) * (0.25 + rnd() * 0.75)})`;
      const s = rnd() < 0.08 ? 2.2 : 1.2;
      g.fillRect(rnd() * w, rnd() * hMax, s, s);
    }
  }

  function sun(g, x, y, r, col, glow, glowR, rays) {
    moon(g, x, y, r, col, glow, glowR);
    if (!rays) return;
    g.strokeStyle = rgba(glow, 0.16); g.lineWidth = 4;
    for (let i = 0; i < rays; i++) {
      const a = i / rays * TAU;
      g.beginPath(); g.moveTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35); g.lineTo(x + Math.cos(a) * r * 2.7, y + Math.sin(a) * r * 2.7); g.stroke();
    }
  }

  function aurora(g, w, y, cols, rnd) {
    cols.forEach((c, b) => {
      const yy = y + b * 28, ph = rnd() * 6;
      g.fillStyle = vgrad(g, yy - 70, yy + 30, [[0, rgba(c, 0)], [0.75, rgba(c, 0.3)], [1, rgba(c, 0)]]);
      g.beginPath();
      for (let x = -20; x <= w + 40; x += 30) g.lineTo(x, yy - 70 + Math.sin(x * 0.005 + ph) * 26);
      for (let x = w + 40; x >= -20; x -= 30) g.lineTo(x, yy + 30 + Math.sin(x * 0.005 + ph) * 26);
      g.closePath(); g.fill();
    });
  }

  /** A band of water to the horizon, with glints. */
  function sea(g, w, top, bottom, col, glint, rnd) {
    g.fillStyle = col; g.fillRect(-20, top, w + 60, bottom - top + 40);
    if (!glint) return;
    g.fillStyle = glint;
    for (let i = 0; i < 70; i++) { const y = top + 4 + Math.pow(rnd(), 1.6) * (bottom - top); g.fillRect(rnd() * w, y, 8 + rnd() * 30, 1.2); }
  }

  function curvedRoof(g, cx, y, hw, h) {
    g.beginPath();
    g.moveTo(cx - hw - h * 0.55, y - h * 0.5);
    g.quadraticCurveTo(cx - hw * 0.8, y + h * 0.12, cx - hw * 0.45, y - h);
    g.lineTo(cx + hw * 0.45, y - h);
    g.quadraticCurveTo(cx + hw * 0.8, y + h * 0.12, cx + hw + h * 0.55, y - h * 0.5);
    g.lineTo(cx + hw * 0.9, y + 2); g.lineTo(cx - hw * 0.9, y + 2); g.closePath(); g.fill();
  }

  function yurt(g, x, base, s, col, door) {
    g.fillStyle = col;
    g.fillRect(x - 30 * s, base - 26 * s, 60 * s, 30 * s);
    g.beginPath(); g.moveTo(x - 34 * s, base - 24 * s); g.quadraticCurveTo(x, base - 62 * s, x + 34 * s, base - 24 * s); g.closePath(); g.fill();
    if (door) { g.fillStyle = door; g.fillRect(x - 6 * s, base - 18 * s, 12 * s, 18 * s); }
  }

  function camel(g, x, base, s, col, rider) {
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
    g.lineWidth = 3.2 * s;
    for (const lx of [-15, -9, 11, 17]) { g.beginPath(); g.moveTo(x + lx * s, base - 32 * s); g.lineTo(x + (lx + (lx < 0 ? -2 : 3)) * s, base); g.stroke(); }
    g.beginPath(); g.ellipse(x, base - 37 * s, 23 * s, 10 * s, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(x - 3 * s, base - 47 * s, 11 * s, 9 * s, 0, 0, TAU); g.fill();
    g.lineWidth = 5.5 * s; g.beginPath(); g.moveTo(x + 18 * s, base - 40 * s); g.quadraticCurveTo(x + 31 * s, base - 44 * s, x + 31 * s, base - 60 * s); g.stroke();
    g.beginPath(); g.ellipse(x + 35 * s, base - 62 * s, 7 * s, 4 * s, 0.25, 0, TAU); g.fill();
    if (rider) { g.fillRect(x - 7 * s, base - 72 * s, 9 * s, 18 * s); g.beginPath(); g.arc(x - 2.5 * s, base - 76 * s, 5 * s, 0, TAU); g.fill(); }
  }

  /** A crenellated wall riding a ridge line, with watchtowers. */
  function greatWall(g, w, base, amp, hill, wallCol, rnd, sc) {
    sc = sc || 1;
    const ph = rnd() * 6, pts = [];
    for (let x = -40; x <= w + 60; x += 20) pts.push([x, base - amp * (0.5 + 0.5 * Math.sin(x * 0.0042 + ph) * Math.cos(x * 0.0017 + ph * 0.5))]);
    g.fillStyle = hill; g.beginPath(); g.moveTo(-40, FB + 30); pts.forEach((p) => g.lineTo(p[0], p[1] + 4)); g.lineTo(w + 60, FB + 30); g.closePath(); g.fill();
    g.fillStyle = wallCol; g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1] - 14 * sc) : g.moveTo(p[0], p[1] - 14 * sc)));
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1] + 4);
    g.closePath(); g.fill();
    pts.forEach((p) => { g.fillRect(p[0], p[1] - 20 * sc, 6 * sc, 7 * sc); g.fillRect(p[0] + 10, p[1] - 20 * sc, 6 * sc, 7 * sc); });
    for (let i = 3; i < pts.length; i += 6 + ((rnd() * 4) | 0)) {
      const [x, y] = pts[i];
      g.fillRect(x - 16 * sc, y - 48 * sc, 32 * sc, 50 * sc);
      curvedRoof(g, x, y - 48 * sc, 18 * sc, 12 * sc);
    }
  }

  function soldiers(g, w, base, rows, col, rnd) {
    g.fillStyle = col;
    for (let r = 0; r < rows; r++) {
      const s = 0.45 + r * 0.16, y = base - (rows - 1 - r) * 16;
      for (let x = 6 + rnd() * 20; x < w + 20; x += 25 * s + rnd() * 3) {
        g.beginPath(); g.arc(x, y - 33 * s, 5 * s, 0, TAU); g.fill();
        g.fillRect(x - 1.5 * s, y - 42 * s, 3 * s, 5 * s);
        g.fillRect(x - 8 * s, y - 27 * s, 16 * s, 9 * s);
        g.beginPath(); g.moveTo(x - 7 * s, y - 19 * s); g.lineTo(x - 9 * s, y); g.lineTo(x + 9 * s, y); g.lineTo(x + 7 * s, y - 19 * s); g.closePath(); g.fill();
      }
    }
  }

  function bamboo(g, x, base, h, wd, col, rnd, leaf) {
    g.save(); g.translate(x, base); g.rotate((rnd() - 0.5) * 0.08);
    g.fillStyle = col; g.fillRect(-wd / 2, -h, wd, h + 6);
    g.fillStyle = 'rgba(255,255,255,0.07)';
    for (let y = 30 + rnd() * 30; y < h; y += 34 + rnd() * 16) g.fillRect(-wd / 2 - 1, -y, wd + 2, 2.4);
    g.fillStyle = leaf || col;
    for (let y = h * 0.35; y < h; y += 26 + rnd() * 40) {
      if (rnd() < 0.45) continue;
      const side = rnd() < 0.5 ? -1 : 1;
      for (let k = 0; k < 3; k++) {
        g.save(); g.translate(0, -y); g.rotate(side * (0.5 + k * 0.35) + (rnd() - 0.5) * 0.3);
        g.beginPath(); g.ellipse(side * 18, 0, 20, 3.4, 0, 0, TAU); g.fill(); g.restore();
      }
    }
    g.restore();
  }

  function terraces(g, w, base, n, cols, rnd, shine) {
    for (let i = 0; i < n; i++) {
      const y = base - (n - i) * 16, ph = rnd() * 6;
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.moveTo(-20, FB + 30);
      for (let x = -20; x <= w + 40; x += 30) g.lineTo(x, y + Math.sin(x * 0.008 + ph) * 9);
      g.lineTo(w + 40, FB + 30); g.closePath(); g.fill();
      if (shine) {
        g.strokeStyle = shine; g.lineWidth = 1; g.beginPath();
        for (let x = -20; x <= w + 40; x += 30) g.lineTo(x, y + 2 + Math.sin(x * 0.008 + ph) * 9);
        g.stroke();
      }
    }
  }

  function waterfall(g, x, top, base, wd, rnd, a) {
    a = a || 0.5;
    g.fillStyle = vgrad(g, top, base, [[0, `rgba(232,240,240,${a})`], [1, `rgba(232,240,240,${a * 0.5})`]]);
    g.fillRect(x - wd / 2, top, wd, base - top);
    g.strokeStyle = `rgba(255,255,255,${a * 0.7})`; g.lineWidth = 1.4;
    for (let i = 0; i < wd / 4; i++) { const xx = x - wd / 2 + rnd() * wd; g.beginPath(); g.moveTo(xx, top + rnd() * 30); g.lineTo(xx, base - rnd() * 40); g.stroke(); }
    const gr = g.createRadialGradient(x, base, 4, x, base, wd * 1.4 + 30);
    gr.addColorStop(0, `rgba(240,244,244,${a * 0.8})`); gr.addColorStop(1, 'rgba(240,244,244,0)');
    g.fillStyle = gr; g.fillRect(x - wd * 1.5 - 30, base - wd - 30, wd * 3 + 60, wd + 60);
  }

  function palaceHall(g, cx, base, s, col, glow) {
    g.fillStyle = col;
    for (let i = 0; i < 3; i++) g.fillRect(cx - (180 - i * 18) * s, base - (i + 1) * 10 * s, (360 - i * 36) * s, 10 * s + 2);
    const top = base - 30 * s;
    for (let i = -4; i <= 4; i++) g.fillRect(cx + i * 32 * s - 4.5 * s, top - 74 * s, 9 * s, 76 * s);
    if (glow) { g.fillStyle = glow; for (let i = -4; i < 4; i++) g.fillRect(cx + i * 32 * s + 8 * s, top - 56 * s, 15 * s, 34 * s); }
    g.fillStyle = col;
    curvedRoof(g, cx, top - 72 * s, 172 * s, 34 * s);
    g.fillRect(cx - 112 * s, top - 124 * s, 224 * s, 22 * s);
    curvedRoof(g, cx, top - 120 * s, 132 * s, 32 * s);
  }

  function junk(g, x, base, s, col, sail) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - 66 * s, base - 30 * s); g.lineTo(x + 70 * s, base - 36 * s);
    g.quadraticCurveTo(x + 50 * s, base, x, base); g.quadraticCurveTo(x - 50 * s, base, x - 66 * s, base - 30 * s); g.fill();
    for (const [m, hh] of [[-30, 0.7], [8, 1], [42, 0.75]]) {
      const mx = x + m * s, mh = 120 * s * hh;
      g.fillStyle = col; g.fillRect(mx - 1.5 * s, base - 28 * s - mh, 3 * s, mh);
      g.fillStyle = sail || col;
      g.beginPath(); g.moveTo(mx, base - 32 * s - mh); g.lineTo(mx + 26 * s * hh, base - 30 * s - mh * 0.95);
      g.lineTo(mx + 30 * s * hh, base - 40 * s); g.lineTo(mx - 4 * s, base - 40 * s); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
      for (let k = 1; k < 6; k++) { const yy = base - 40 * s - (mh - 8 * s) * k / 6; g.beginPath(); g.moveTo(mx, yy); g.lineTo(mx + 28 * s * hh, yy - 2); g.stroke(); }
    }
  }

  function lanternString(g, x0, x1, y, sag, n, col, glow) {
    g.strokeStyle = col; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y); g.stroke();
    for (let i = 1; i < n; i++) {
      const t = i / n, xx = x0 + (x1 - x0) * t, yy = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * (y + sag * 2) + t * t * y;
      const gr = g.createRadialGradient(xx, yy + 9, 1, xx, yy + 9, 22);
      gr.addColorStop(0, rgba(glow, 0.45)); gr.addColorStop(1, rgba(glow, 0));
      g.fillStyle = gr; g.fillRect(xx - 22, yy - 13, 44, 44);
      g.fillStyle = glow; g.beginPath(); g.ellipse(xx, yy + 9, 5, 7, 0, 0, TAU); g.fill();
      g.fillStyle = col; g.fillRect(xx - 3, yy + 1, 6, 2); g.fillRect(xx - 3, yy + 16, 6, 2);
    }
  }

  function stoneLion(g, x, base, s, col) {
    g.fillStyle = col;
    g.fillRect(x - 26 * s, base - 30 * s, 52 * s, 34 * s);
    g.beginPath(); g.moveTo(x - 20 * s, base - 30 * s); g.lineTo(x - 16 * s, base - 76 * s); g.lineTo(x + 14 * s, base - 70 * s); g.lineTo(x + 20 * s, base - 30 * s); g.closePath(); g.fill();
    g.beginPath(); g.arc(x - 2 * s, base - 86 * s, 16 * s, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x - 14 * s + i * 5 * s, base - 98 * s + (i % 2) * 3 * s, 5 * s, 0, TAU); g.fill(); }
    g.beginPath(); g.arc(x + 14 * s, base - 40 * s, 9 * s, 0, TAU); g.fill();
  }

  function cathedral(g, cx, base, s, col, win) {
    g.fillStyle = col;
    g.fillRect(cx - 92 * s, base - 150 * s, 184 * s, 154 * s);
    tri(g, cx - 96 * s, base - 150 * s, cx, base - 214 * s, cx + 96 * s, base - 150 * s);
    for (const sx of [-1, 1]) {
      const tx = cx + sx * 116 * s;
      g.fillRect(tx - 28 * s, base - 262 * s, 56 * s, 266 * s);
      tri(g, tx - 32 * s, base - 262 * s, tx, base - 380 * s, tx + 32 * s, base - 262 * s);
      for (const px of [-26, 26]) tri(g, tx + px * s - 5 * s, base - 262 * s, tx + px * s, base - 292 * s, tx + px * s + 5 * s, base - 262 * s);
      if (win) { g.fillStyle = win; for (let k = 0; k < 3; k++) { g.fillRect(tx - 5 * s, base - (230 - k * 60) * s, 10 * s, 30 * s); } g.fillStyle = col; }
    }
    if (win) {
      g.fillStyle = win; g.beginPath(); g.arc(cx, base - 122 * s, 24 * s, 0, TAU); g.fill();
      g.strokeStyle = col; g.lineWidth = 2 * s;
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(cx, base - 122 * s); g.lineTo(cx + Math.cos(a) * 24 * s, base - 122 * s + Math.sin(a) * 24 * s); g.stroke(); }
      g.fillStyle = win; g.globalAlpha = 0.6;
      g.beginPath(); g.moveTo(cx - 18 * s, base); g.lineTo(cx - 18 * s, base - 50 * s); g.quadraticCurveTo(cx, base - 80 * s, cx + 18 * s, base - 50 * s); g.lineTo(cx + 18 * s, base); g.fill();
      g.globalAlpha = 1;
    }
  }

  /** A wall pierced by tiers of round arches (holes are cut out). */
  function arcade(g, x0, x1, base, tiers, aw, ah, col, broken, rnd) {
    const th = ah + 16, H = tiers * th;
    g.fillStyle = col; g.fillRect(x0, base - H - 10, x1 - x0, H + 14);
    g.save(); g.globalCompositeOperation = 'destination-out';
    for (let t = 0; t < tiers; t++) {
      const yb = base - t * th - 6;
      for (let x = x0 + aw; x < x1 - aw * 0.5; x += aw * 1.6) {
        g.beginPath(); g.moveTo(x - aw / 2, yb); g.lineTo(x - aw / 2, yb - ah + aw / 2); g.arc(x, yb - ah + aw / 2, aw / 2, Math.PI, 0); g.lineTo(x + aw / 2, yb); g.closePath(); g.fill();
      }
    }
    if (broken) {
      g.beginPath(); g.moveTo(x0 - 10, base - H - 20);
      for (let x = x0; x <= x1 + 20; x += 30) g.lineTo(x, base - H - 12 + (x - x0) / (x1 - x0) * H * 0.7 + rnd() * 24);
      g.lineTo(x1 + 20, base - H - 20); g.closePath(); g.fill();
    }
    g.restore();
  }

  function longship(g, x, base, s, col, sail) {
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - 74 * s, base - 26 * s); g.quadraticCurveTo(x - 60 * s, base + 2 * s, x, base + 2 * s);
    g.quadraticCurveTo(x + 60 * s, base + 2 * s, x + 74 * s, base - 26 * s); g.lineTo(x + 64 * s, base - 22 * s); g.lineTo(x - 64 * s, base - 22 * s); g.closePath(); g.fill();
    g.lineWidth = 4 * s;
    g.beginPath(); g.moveTo(x + 72 * s, base - 24 * s); g.quadraticCurveTo(x + 86 * s, base - 50 * s, x + 76 * s, base - 58 * s); g.stroke();
    g.beginPath(); g.moveTo(x - 72 * s, base - 24 * s); g.quadraticCurveTo(x - 84 * s, base - 46 * s, x - 76 * s, base - 52 * s); g.stroke();
    g.fillRect(x - 2 * s, base - 112 * s, 4 * s, 92 * s);
    if (sail) {
      g.fillStyle = sail; g.fillRect(x - 34 * s, base - 106 * s, 68 * s, 52 * s);
      g.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 3; k++) g.fillRect(x - 34 * s + k * 26 * s, base - 106 * s, 10 * s, 52 * s);
    }
    g.fillStyle = col; for (let k = -4; k <= 4; k++) { g.beginPath(); g.arc(x + k * 13 * s, base - 22 * s, 5 * s, 0, TAU); g.fill(); }
  }

  function pine(g, x, base, h, col, snow) {
    g.fillStyle = col; g.fillRect(x - h * 0.025, base - h * 0.2, h * 0.05, h * 0.2 + 4);
    for (let i = 0; i < 4; i++) {
      const y0 = base - h * 0.12 - i * h * 0.2, wd = h * (0.27 - i * 0.05);
      g.fillStyle = col; tri(g, x - wd, y0, x, y0 - h * 0.38, x + wd, y0);
      if (snow) { g.fillStyle = snow; tri(g, x - wd * 0.45, y0 - h * 0.22, x, y0 - h * 0.38, x + wd * 0.45, y0 - h * 0.22); }
    }
  }
  function pines(g, w, base, hMin, hMax, gap, col, rnd, snow) {
    for (let x = -20; x < w + 40; x += gap * (0.5 + rnd())) pine(g, x, base + rnd() * 8, hMin + rnd() * (hMax - hMin), col, snow);
  }

  function standingStones(g, cx, base, s, col, rnd) {
    g.fillStyle = col;
    for (let i = -3; i <= 3; i++) {
      const x = cx + i * 64 * s, h = (92 + rnd() * 30) * s * (1 - Math.abs(i) * 0.08);
      g.beginPath(); g.moveTo(x - 13 * s, base + 4); g.lineTo(x - 15 * s, base - h); g.quadraticCurveTo(x, base - h - 10 * s, x + 14 * s, base - h + 4 * s); g.lineTo(x + 13 * s, base + 4); g.closePath(); g.fill();
      if (i < 3 && i % 2 === 0 && rnd() < 0.85) g.fillRect(x - 18 * s, base - h - 14 * s, 82 * s, 15 * s);
    }
  }

  function windmill(g, x, base, s, col, rot, fire) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - 24 * s, base + 4); g.lineTo(x - 15 * s, base - 112 * s); g.lineTo(x + 15 * s, base - 112 * s); g.lineTo(x + 24 * s, base + 4); g.closePath(); g.fill();
    g.beginPath(); g.arc(x, base - 112 * s, 17 * s, Math.PI, 0); g.fill();
    g.save(); g.translate(x, base - 116 * s); g.rotate(rot);
    g.strokeStyle = col; g.lineWidth = 1.4 * s;
    for (let k = 0; k < 4; k++) {
      g.rotate(TAU / 4);
      g.fillRect(-2.5 * s, 0, 5 * s, 92 * s);
      if (!(fire && k === 1)) {
        g.strokeRect(2.5 * s, 18 * s, 16 * s, 72 * s);
        for (let y = 26; y < 90; y += 9) { g.beginPath(); g.moveTo(2.5 * s, y * s); g.lineTo(18.5 * s, y * s); g.stroke(); }
      }
    }
    g.restore();
    if (fire) {
      const gr = g.createRadialGradient(x, base - 60 * s, 4, x, base - 60 * s, 120 * s);
      gr.addColorStop(0, rgba(fire, 0.55)); gr.addColorStop(1, rgba(fire, 0));
      g.fillStyle = gr; g.fillRect(x - 120 * s, base - 180 * s, 240 * s, 240 * s);
    }
  }

  function palm(g, x, base, h, col, rnd) {
    const dir = rnd() < 0.5 ? -1 : 1, tx = x + dir * h * 0.16, ty = base - h;
    g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = Math.max(3, h * 0.045);
    g.beginPath(); g.moveTo(x, base + 4); g.quadraticCurveTo(x + dir * h * 0.02, base - h * 0.6, tx, ty); g.stroke();
    g.fillStyle = col;
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + (k / 7 - 0.5) * 3.4 + (rnd() - 0.5) * 0.2, L = h * (0.34 + rnd() * 0.12);
      const ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.5 + L * 0.35;
      const cx = tx + Math.cos(a) * L * 0.5, cy = ty + Math.sin(a) * L * 0.6 - L * 0.08;
      g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(cx, cy - L * 0.08, ex, ey); g.quadraticCurveTo(cx, cy + L * 0.1, tx, ty + 3); g.fill();
    }
  }

  function acacia(g, x, base, h, col, rnd) {
    g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = h * 0.05;
    g.beginPath(); g.moveTo(x, base + 4); g.lineTo(x + h * 0.02, base - h * 0.45);
    g.lineTo(x - h * 0.22, base - h * 0.82); g.moveTo(x + h * 0.02, base - h * 0.45); g.lineTo(x + h * 0.26, base - h * 0.86); g.stroke();
    g.fillStyle = col;
    g.beginPath(); g.ellipse(x, base - h * 0.9, h * 0.62, h * 0.1, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(x - h * 0.2, base - h * 0.98, h * 0.34, h * 0.08, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(x + h * 0.26, base - h * 0.95, h * 0.3, h * 0.07, 0, 0, TAU); g.fill();
  }

  function baobab(g, x, base, h, col, rnd) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - h * 0.17, base + 4); g.quadraticCurveTo(x - h * 0.24, base - h * 0.5, x - h * 0.09, base - h * 0.78);
    g.lineTo(x + h * 0.09, base - h * 0.78); g.quadraticCurveTo(x + h * 0.24, base - h * 0.5, x + h * 0.17, base + 4); g.closePath(); g.fill();
    g.strokeStyle = col; g.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (k / 6 - 0.5) * 2.2, L = h * (0.16 + rnd() * 0.12);
      g.lineWidth = h * 0.035;
      const sx = x + (k / 6 - 0.5) * h * 0.16, sy = base - h * 0.78;
      const ex = sx + Math.cos(a) * L, ey = sy + Math.sin(a) * L;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
      g.lineWidth = h * 0.014;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(a - 0.6) * L * 0.5, ey + Math.sin(a - 0.6) * L * 0.5); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(a + 0.6) * L * 0.45, ey + Math.sin(a + 0.6) * L * 0.45); g.stroke();
    }
  }

  function giraffe(g, x, base, s, col) {
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
    g.lineWidth = 3 * s;
    for (const lx of [-12, -7, 10, 14]) { g.beginPath(); g.moveTo(x + lx * s, base - 44 * s); g.lineTo(x + lx * s, base); g.stroke(); }
    g.beginPath(); g.moveTo(x - 16 * s, base - 40 * s); g.lineTo(x + 16 * s, base - 50 * s); g.lineTo(x + 18 * s, base - 40 * s); g.lineTo(x - 16 * s, base - 34 * s); g.closePath(); g.fill();
    g.lineWidth = 6 * s; g.beginPath(); g.moveTo(x + 14 * s, base - 46 * s); g.lineTo(x + 30 * s, base - 96 * s); g.stroke();
    g.beginPath(); g.ellipse(x + 35 * s, base - 98 * s, 8 * s, 4 * s, 0.4, 0, TAU); g.fill();
  }

  function roundHut(g, x, base, s, col, door) {
    g.fillStyle = col;
    g.fillRect(x - 25 * s, base - 30 * s, 50 * s, 34 * s);
    tri(g, x - 36 * s, base - 26 * s, x, base - 78 * s, x + 36 * s, base - 26 * s);
    g.beginPath(); g.moveTo(x - 36 * s, base - 26 * s);
    for (let k = 0; k <= 12; k++) g.lineTo(x - 36 * s + k * 6 * s, base - (k % 2 ? 20 : 26) * s);
    g.lineTo(x + 36 * s, base - 30 * s); g.fill();
    if (door) { g.fillStyle = door; g.beginPath(); g.moveTo(x - 7 * s, base); g.lineTo(x - 7 * s, base - 14 * s); g.arc(x, base - 14 * s, 7 * s, Math.PI, 0); g.lineTo(x + 7 * s, base); g.fill(); }
  }

  function mudMosque(g, cx, base, s, col, rnd) {
    g.fillStyle = col;
    g.fillRect(cx - 120 * s, base - 70 * s, 240 * s, 74 * s);
    for (let x = cx - 120 * s; x < cx + 120 * s; x += 16 * s) { g.fillRect(x + 4 * s, base - 82 * s, 8 * s, 14 * s); g.beginPath(); g.arc(x + 8 * s, base - 82 * s, 4 * s, Math.PI, 0); g.fill(); }
    for (const [ox, h, wd] of [[-80, 150, 34], [0, 180, 40], [80, 150, 34]]) {
      const x = cx + ox * s;
      g.fillStyle = col;
      g.beginPath(); g.moveTo(x - wd / 2 * s, base); g.lineTo(x - wd / 2 * s * 0.8, base - h * s); g.quadraticCurveTo(x, base - (h + 22) * s, x + wd / 2 * s * 0.8, base - h * s); g.lineTo(x + wd / 2 * s, base); g.closePath(); g.fill();
      g.fillRect(x - 3 * s, base - (h + 30) * s, 6 * s, 14 * s);
      g.beginPath(); g.arc(x, base - (h + 32) * s, 5 * s, 0, TAU); g.fill();
      for (let y = 30; y < h - 10; y += 24) for (const sx of [-1, 1]) g.fillRect(x + sx * (wd / 2 * s * (1 - y / h * 0.2)) - (sx < 0 ? 9 * s : 0), base - y * s, 9 * s, 2.2 * s);
    }
  }

  function pyramid(g, x, base, wd, col, lit) {
    g.fillStyle = col; tri(g, x - wd / 2, base + 4, x, base - wd * 0.62, x + wd / 2, base + 4);
    if (lit) { g.fillStyle = lit; tri(g, x, base - wd * 0.62, x + wd / 2, base + 4, x + wd * 0.08, base + 4); }
  }

  function obelisk(g, x, base, h, wd, col) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - wd / 2, base + 4); g.lineTo(x - wd * 0.36, base - h); g.lineTo(x, base - h - wd * 0.6); g.lineTo(x + wd * 0.36, base - h); g.lineTo(x + wd / 2, base + 4); g.closePath(); g.fill();
  }

  function papyrusColumn(g, x, base, h, wd, col, band) {
    g.fillStyle = col;
    g.fillRect(x - wd / 2, base - h, wd, h + 4);
    g.beginPath(); g.moveTo(x - wd / 2, base - h); g.quadraticCurveTo(x - wd * 1.05, base - h - wd * 0.45, x - wd * 0.95, base - h - wd * 0.75);
    g.lineTo(x + wd * 0.95, base - h - wd * 0.75); g.quadraticCurveTo(x + wd * 1.05, base - h - wd * 0.45, x + wd / 2, base - h); g.closePath(); g.fill();
    g.fillRect(x - wd * 0.7, base - h - wd * 0.95, wd * 1.4, wd * 0.22);
    if (band) { g.fillStyle = band; for (const y of [0.18, 0.5, 0.82]) g.fillRect(x - wd / 2, base - h * y, wd, 2); }
  }

  function colossus(g, x, base, s, col, eye) {
    g.fillStyle = col;
    g.fillRect(x - 40 * s, base - 70 * s, 80 * s, 74 * s);
    g.fillRect(x - 30 * s, base - 150 * s, 60 * s, 86 * s);
    g.fillRect(x - 26 * s, base - 70 * s, 20 * s, 74 * s); g.fillRect(x + 6 * s, base - 70 * s, 20 * s, 74 * s);
    g.beginPath(); g.moveTo(x - 34 * s, base - 150 * s); g.lineTo(x - 24 * s, base - 200 * s); g.lineTo(x + 24 * s, base - 200 * s); g.lineTo(x + 34 * s, base - 150 * s); g.closePath(); g.fill();
    g.beginPath(); g.arc(x, base - 196 * s, 22 * s, Math.PI, 0); g.fill();
    g.fillRect(x - 4 * s, base - 154 * s, 8 * s, 22 * s);
    if (eye) { g.fillStyle = eye; g.fillRect(x - 12 * s, base - 186 * s, 8 * s, 2.5 * s); g.fillRect(x + 4 * s, base - 186 * s, 8 * s, 2.5 * s); }
  }

  function mesa(g, x, base, wd, h, col) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - wd / 2 - h * 0.5, base + 4); g.lineTo(x - wd / 2, base - h * 0.75); g.lineTo(x - wd / 2 + h * 0.08, base - h);
    g.lineTo(x + wd / 2 - h * 0.1, base - h); g.lineTo(x + wd / 2, base - h * 0.8); g.lineTo(x + wd / 2 + h * 0.6, base + 4); g.closePath(); g.fill();
  }

  function floatingRock(g, x, y, s, col, glow, rnd, fall) {
    if (glow) {
      const gr = g.createRadialGradient(x, y + 20 * s, 4, x, y + 20 * s, 90 * s);
      gr.addColorStop(0, rgba(glow, 0.35)); gr.addColorStop(1, rgba(glow, 0));
      g.fillStyle = gr; g.fillRect(x - 90 * s, y - 70 * s, 180 * s, 180 * s);
    }
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - 50 * s, y);
    for (let k = 0; k <= 6; k++) g.lineTo(x - 50 * s + k * 100 / 6 * s, y - (4 + rnd() * 8) * s);
    g.lineTo(x + 52 * s, y + 4 * s); g.lineTo(x + 20 * s, y + 40 * s); g.lineTo(x + 4 * s, y + 80 * s); g.lineTo(x - 14 * s, y + 36 * s); g.closePath(); g.fill();
    if (rnd() < 0.6) { g.strokeStyle = col; g.lineWidth = 2 * s; deadTree(g, x + (rnd() - 0.5) * 60 * s, y - 8 * s, 50 * s, col, rnd, null); }
    if (fall) waterfall(g, x + 34 * s, y + 2 * s, y + 200 * s, 7 * s, rnd, 0.35);
  }

  function sunEmblem(g, cx, cy, r, col, rnd) {
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 3;
    g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.55, 0, TAU); g.fill();
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; tri(g, cx + Math.cos(a - 0.08) * r * 1.1, cy + Math.sin(a - 0.08) * r * 1.1, cx + Math.cos(a) * r * (k % 2 ? 1.45 : 1.7), cy + Math.sin(a) * r * (k % 2 ? 1.45 : 1.7), cx + Math.cos(a + 0.08) * r * 1.1, cy + Math.sin(a + 0.08) * r * 1.1); }
  }

  /** Dry-stone walls with a chevron frieze (a great stone city). */
  function stoneCity(g, x0, x1, base, h, col, chev) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x0, base + 4); g.lineTo(x0 + 10, base - h); g.quadraticCurveTo((x0 + x1) / 2, base - h - 14, x1 - 10, base - h); g.lineTo(x1, base + 4); g.closePath(); g.fill();
    if (chev) {
      g.strokeStyle = chev; g.lineWidth = 2; g.beginPath();
      for (let x = x0 + 14; x < x1 - 14; x += 14) { g.moveTo(x, base - h * 0.78); g.lineTo(x + 7, base - h * 0.86); g.lineTo(x + 14, base - h * 0.78); }
      g.stroke();
    }
  }

  function conicalTower(g, x, base, h, wd, col) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - wd / 2, base + 4); g.lineTo(x - wd * 0.3, base - h); g.quadraticCurveTo(x, base - h - wd * 0.2, x + wd * 0.3, base - h); g.lineTo(x + wd / 2, base + 4); g.closePath(); g.fill();
  }

  function lavaRiver(g, w, y, h, rnd) {
    g.fillStyle = vgrad(g, y, y + h, [[0, '#ffcf6a'], [0.4, '#ff7a1e'], [1, '#8a1d08']]);
    g.fillRect(-20, y, w + 60, h + 40);
    g.fillStyle = 'rgba(30,8,4,0.75)';
    for (let i = 0; i < 40; i++) { const yy = y + rnd() * h; g.beginPath(); g.ellipse(rnd() * w, yy, 14 + rnd() * 40, 2 + rnd() * 3 * (1 + (yy - y) / h), 0, 0, TAU); g.fill(); }
    const gr = g.createLinearGradient(0, y - 80, 0, y);
    gr.addColorStop(0, 'rgba(255,110,40,0)'); gr.addColorStop(1, 'rgba(255,110,40,0.45)');
    g.fillStyle = gr; g.fillRect(-20, y - 80, w + 60, 80);
  }

  function hellGate(g, cx, base, s, col, glow) {
    const gr = g.createRadialGradient(cx, base - 90 * s, 6, cx, base - 90 * s, 170 * s);
    gr.addColorStop(0, rgba(glow, 0.85)); gr.addColorStop(0.5, rgba(glow, 0.3)); gr.addColorStop(1, rgba(glow, 0));
    g.fillStyle = gr; g.fillRect(cx - 170 * s, base - 260 * s, 340 * s, 270 * s);
    g.fillStyle = col;
    for (const sx of [-1, 1]) {
      const px = cx + sx * 96 * s;
      g.fillRect(px - 28 * s, base - 230 * s, 56 * s, 234 * s);
      g.beginPath(); g.moveTo(px - 24 * s * sx, base - 228 * s); g.quadraticCurveTo(px + 30 * sx * s, base - 300 * s, px + 80 * sx * s, base - 300 * s); g.quadraticCurveTo(px + 30 * sx * s, base - 274 * s, px + 20 * s * sx, base - 228 * s); g.closePath(); g.fill();
    }
    g.fillRect(cx - 130 * s, base - 236 * s, 260 * s, 22 * s);
    for (let k = -5; k <= 5; k++) tri(g, cx + k * 22 * s - 5 * s, base - 236 * s, cx + k * 22 * s, base - (256 + (k % 2 ? 0 : 12)) * s, cx + k * 22 * s + 5 * s, base - 236 * s);
    g.lineWidth = 3 * s; g.strokeStyle = col;
    for (let x = cx - 64 * s; x <= cx + 64 * s; x += 16 * s) { g.beginPath(); g.moveTo(x, base - 214 * s); g.lineTo(x, base - 110 * s - Math.abs(x - cx) * 0.3); g.stroke(); tri(g, x - 4 * s, base - 110 * s - Math.abs(x - cx) * 0.3, x, base - 96 * s - Math.abs(x - cx) * 0.3, x + 4 * s, base - 110 * s - Math.abs(x - cx) * 0.3); }
  }

  function chainSag(g, x0, y0, x1, y1, sag, col) {
    g.strokeStyle = col; g.lineWidth = 2;
    const n = Math.max(6, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 9));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag;
      g.beginPath(); g.ellipse(x, y, i % 2 ? 4.6 : 2.6, i % 2 ? 2.6 : 4.6, 0, 0, TAU); g.stroke();
    }
  }

  function boneSpire(g, x, base, h, col, rnd) {
    const d = rnd() < 0.5 ? -1 : 1;
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - h * 0.08, base + 4); g.quadraticCurveTo(x - h * 0.06, base - h * 0.6, x + h * 0.16 * d, base - h);
    g.quadraticCurveTo(x + h * 0.04, base - h * 0.55, x + h * 0.08, base + 4); g.closePath(); g.fill();
  }

  function ribcage(g, cx, base, s, col) {
    g.strokeStyle = col; g.lineCap = 'round';
    g.lineWidth = 9 * s; g.beginPath(); g.moveTo(cx - 150 * s, base - 10 * s); g.quadraticCurveTo(cx, base - 190 * s, cx + 150 * s, base - 30 * s); g.stroke();
    g.lineWidth = 6 * s;
    for (let k = -5; k <= 5; k++) {
      const t = (k + 5) / 10, sx = cx - 150 * s + t * 300 * s, sy = base - 10 * s - Math.sin(t * Math.PI) * 95 * s - t * 20 * s;
      g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + 34 * s, sy + 30 * s, sx + 12 * s, base + 4); g.stroke();
    }
  }

  function skull(g, x, y, s, col, eye) {
    g.fillStyle = col;
    g.beginPath(); g.arc(x, y, 11 * s, 0, TAU); g.fill();
    g.fillRect(x - 7 * s, y + 5 * s, 14 * s, 9 * s);
    g.fillStyle = eye; g.beginPath(); g.arc(x - 4 * s, y + 1 * s, 3 * s, 0, TAU); g.arc(x + 4 * s, y + 1 * s, 3 * s, 0, TAU); g.fill();
  }

  function cage(g, x, top, len, s, col, glow) {
    chainDown(g, x, top + len, col);
    const y = top + len;
    if (glow) {
      const gr = g.createRadialGradient(x, y + 30 * s, 2, x, y + 30 * s, 60 * s);
      gr.addColorStop(0, rgba(glow, 0.45)); gr.addColorStop(1, rgba(glow, 0));
      g.fillStyle = gr; g.fillRect(x - 60 * s, y - 30 * s, 120 * s, 120 * s);
    }
    g.strokeStyle = col; g.lineWidth = 2.4 * s;
    g.beginPath(); g.arc(x, y + 14 * s, 20 * s, Math.PI, 0); g.stroke();
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 10 * s, y + 14 * s - Math.sqrt(400 - k * k * 100) * s * 0.9); g.lineTo(x + k * 10 * s, y + 62 * s); g.stroke(); }
    g.lineWidth = 4 * s; g.beginPath(); g.moveTo(x - 22 * s, y + 62 * s); g.lineTo(x + 22 * s, y + 62 * s); g.moveTo(x - 21 * s, y + 34 * s); g.lineTo(x + 21 * s, y + 34 * s); g.stroke();
  }

  function palisade(g, x0, x1, base, h, col, rnd) {
    g.fillStyle = col;
    for (let x = x0; x < x1; x += 11) {
      const hh = h * (0.85 + rnd() * 0.3);
      g.fillRect(x, base - hh, 9, hh + 4);
      tri(g, x, base - hh, x + 4.5, base - hh - 16, x + 9, base - hh);
    }
  }

  function scarecrow(g, x, base, s, col) {
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
    g.fillRect(x - 2.5 * s, base - 120 * s, 5 * s, 124 * s);
    g.lineWidth = 4 * s; g.beginPath(); g.moveTo(x - 42 * s, base - 92 * s); g.lineTo(x + 42 * s, base - 96 * s); g.stroke();
    g.beginPath(); g.moveTo(x - 30 * s, base - 96 * s); g.lineTo(x + 30 * s, base - 98 * s); g.lineTo(x + 22 * s, base - 46 * s); g.lineTo(x + 8 * s, base - 54 * s); g.lineTo(x - 4 * s, base - 40 * s); g.lineTo(x - 16 * s, base - 52 * s); g.lineTo(x - 24 * s, base - 44 * s); g.closePath(); g.fill();
    g.beginPath(); g.arc(x, base - 110 * s, 12 * s, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(x - 24 * s, base - 116 * s); g.lineTo(x + 24 * s, base - 118 * s); g.lineTo(x + 4 * s, base - 140 * s); g.lineTo(x - 6 * s, base - 132 * s); g.closePath(); g.fill();
  }

  function wheat(g, w, base, h, col, rnd, n) {
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1.3;
    for (let i = 0; i < (n || 260); i++) {
      const x = rnd() * w, hh = h * (0.6 + rnd() * 0.5), lean = (rnd() - 0.3) * 0.35;
      const ex = x + Math.sin(lean) * hh, ey = base - Math.cos(lean) * hh;
      g.beginPath(); g.moveTo(x, base + 4); g.quadraticCurveTo(x + (ex - x) * 0.3, base - hh * 0.6, ex, ey); g.stroke();
      if (rnd() < 0.7) { g.beginPath(); g.ellipse(ex, ey - 4, 1.8, 6, lean, 0, TAU); g.fill(); }
    }
  }

  function grassTufts(g, w, base, h, col, rnd, n) {
    g.fillStyle = col;
    for (let i = 0; i < (n || 40); i++) {
      const x = rnd() * w;
      for (let k = 0; k < 7; k++) {
        const bx = x + k * 4, hh = h * (0.5 + rnd() * 0.6), lean = (k - 3) * 2.5 + (rnd() - 0.5) * 6;
        g.beginPath(); g.moveTo(bx - 2, base + 4); g.quadraticCurveTo(bx + lean * 0.3, base - hh * 0.6, bx + lean, base - hh); g.lineTo(bx + 2, base + 4); g.fill();
      }
    }
  }

  function skullWall(g, x0, x1, base, h, col, niche, bone, rnd) {
    g.fillStyle = col; g.fillRect(x0, base - h, x1 - x0, h + 4);
    for (let y = base - 22; y > base - h + 20; y -= 34) {
      for (let x = x0 + 18 + ((y / 34) % 2) * 14; x < x1 - 18; x += 30) {
        g.fillStyle = niche; g.beginPath(); g.moveTo(x - 11, y + 12); g.lineTo(x - 11, y - 4); g.arc(x, y - 4, 11, Math.PI, 0); g.lineTo(x + 11, y + 12); g.fill();
        if (rnd() < 0.8) skull(g, x, y, 0.62, bone, niche);
      }
    }
  }

  function candles(g, x, base, n, col, flame, rnd) {
    for (let i = 0; i < n; i++) {
      const cx = x + i * 9 + rnd() * 4, h = 10 + rnd() * 22;
      g.fillStyle = col; g.fillRect(cx - 2.5, base - h, 5, h + 2);
      const gr = g.createRadialGradient(cx, base - h - 4, 1, cx, base - h - 4, 16);
      gr.addColorStop(0, rgba(flame, 0.6)); gr.addColorStop(1, rgba(flame, 0));
      g.fillStyle = gr; g.fillRect(cx - 16, base - h - 20, 32, 32);
      g.fillStyle = flame; g.beginPath(); g.ellipse(cx, base - h - 4, 1.8, 4, 0, 0, TAU); g.fill();
    }
  }

  function robedFigure(g, x, base, s, col) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x - 20 * s, base + 4); g.lineTo(x - 13 * s, base - 70 * s); g.quadraticCurveTo(x, base - 96 * s, x + 13 * s, base - 70 * s); g.lineTo(x + 20 * s, base + 4); g.closePath(); g.fill();
    g.beginPath(); g.arc(x, base - 82 * s, 10 * s, 0, TAU); g.fill();
  }

  function shoji(g, x, y, wd, h, frame, paper) {
    g.fillStyle = paper; g.fillRect(x, y, wd, h);
    g.strokeStyle = frame; g.lineWidth = 3; g.strokeRect(x, y, wd, h);
    g.lineWidth = 1.4; g.beginPath();
    for (let k = 1; k < 4; k++) { g.moveTo(x + wd * k / 4, y); g.lineTo(x + wd * k / 4, y + h); }
    for (let k = 1; k < 6; k++) { g.moveTo(x, y + h * k / 6); g.lineTo(x + wd, y + h * k / 6); }
    g.stroke();
  }

  function weaponRack(g, x, base, s, col, rnd) {
    g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round';
    g.fillRect(x - 40 * s, base - 110 * s, 6 * s, 114 * s); g.fillRect(x + 34 * s, base - 110 * s, 6 * s, 114 * s);
    g.fillRect(x - 46 * s, base - 112 * s, 92 * s, 6 * s); g.fillRect(x - 46 * s, base - 50 * s, 92 * s, 5 * s);
    g.lineWidth = 2.6 * s;
    for (let k = 0; k < 6; k++) { const xx = x - 28 * s + k * 11 * s; g.beginPath(); g.moveTo(xx, base); g.lineTo(xx + (rnd() - 0.5) * 6 * s, base - (120 + rnd() * 30) * s); g.stroke(); }
  }

  function crow(g, x, y, s, col) {
    g.strokeStyle = col; g.lineWidth = 2 * s;
    g.beginPath(); g.moveTo(x - 9 * s, y - 3 * s); g.quadraticCurveTo(x - 4 * s, y - 6 * s, x, y); g.quadraticCurveTo(x + 4 * s, y - 6 * s, x + 9 * s, y - 3 * s); g.stroke();
  }

  function gaslamp(g, x, base, h, col, glow) {
    g.fillStyle = col;
    g.fillRect(x - 2.5, base - h, 5, h + 4); g.fillRect(x - 8, base - 10, 16, 12);
    const gr = g.createRadialGradient(x, base - h - 8, 2, x, base - h - 8, 60);
    gr.addColorStop(0, rgba(glow, 0.55)); gr.addColorStop(1, rgba(glow, 0));
    g.fillStyle = gr; g.fillRect(x - 60, base - h - 68, 120, 120);
    g.fillStyle = col; tri(g, x - 10, base - h - 18, x, base - h - 28, x + 10, base - h - 18);
    g.fillStyle = glow; g.fillRect(x - 6, base - h - 17, 12, 14);
  }

  /* ------------------------------------------------------------------
   * The arenas
   * ------------------------------------------------------------------ */
  const ADD = {};
  function A(id, world, name, story, o) {
    ADD[id] = Object.assign({ id, world, name, story, haze: [0.55, 0.32, 0.12], fg: 'stones' }, o);
  }
  const floorOf = (top, bottom, extra) => Object.assign({ top, bottom, seam: 'rgba(0,0,0,0.3)', glint: 'rgba(255,240,220,0.04)' }, extra || {});

  /* ======================= I · THE MIDDLE KINGDOM ======================= */

  A('dunes', 'asia', 'Taklamakan Sands', 'The desert of no return, crossed by caravans and the bandits who wait for them.', {
    sky: ['#3a2418', '#a8683a', '#e9b77a'], hazeCol: '#d29a62', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#a77a4c', '#2a190d', { kind: 'plain' }), fogBand: ['#e8b884', 0.42], ambient: 'sand', music: 'steppe',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.7, 210, 46, '#ffe0a8', '#ff9a4a', 300); clouds(g, w, 120, 6, '#f0c090', 0.25, rnd, 8); },
    far(g, w, h, rnd) { dunes(g, w, FB - 70, 70, '#b07c4c', rnd, 320); dunes(g, w, FB - 30, 50, '#8c5c36', rnd, 260); },
    mid(g, w, h, rnd) {
      dunes(g, w, FB - 10, 40, '#4a2e1a', rnd, 300);
      for (let x = 80; x < w; x += 520 + rnd() * 300) { for (let k = 0; k < 4; k++) camel(g, x + k * 62, FB - 26 - k * 2, 0.7, '#2c1a0e', k % 2 === 0); }
      for (let x = 340; x < w; x += 700 + rnd() * 200) { yurt(g, x, FB - 4, 0.9, '#2c1a0e', 'rgba(255,170,90,0.6)'); yurt(g, x + 70, FB - 2, 0.7, '#2c1a0e'); }
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 240) { deadTree(g, x, FB + 6, 200 + rnd() * 60, '#140b06', rnd, null); rubble(g, x + 90, FB + 6, 120, 22, '#140b06', rnd); }
    }
  });

  A('silkroad', 'asia', 'The Jade Gate', 'The last fortress on the Silk Road, where lanterns burn for every caravan.', {
    sky: ['#1b1424', '#5a3a52', '#c98a6a'], hazeCol: '#9a6a6a', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#7d5d48', '#1a120d', { kind: 'plain' }), fogBand: ['#c79a84', 0.4], ambient: 'sand', music: 'steppe',
    skyPaint(g, w, h, rnd) { stars(g, w, 160, 90, rnd, 0.6); moon(g, w * 0.25, 90, 22, '#f4e6d0', '#f2b98a', 140); },
    far(g, w, h, rnd) {
      for (let x = 0; x < w; x += 260 + rnd() * 200) mesa(g, x, FB - 40, 140 + rnd() * 120, 70 + rnd() * 50, '#5a3c40');
      dunes(g, w, FB - 30, 30, '#4a3238', rnd, 300);
    },
    mid(g, w, h, rnd) {
      const cx = w * 0.5;
      wall(g, -20, FB - 2, cx - 120, 70, '#2a1a1c', rnd); wall(g, cx + 140, FB - 2, w - cx, 70, '#2a1a1c', rnd);
      g.fillStyle = '#2a1a1c'; g.fillRect(cx - 120, FB - 140, 260, 142);
      g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(cx - 30, FB); g.lineTo(cx - 30, FB - 60); g.arc(cx + 10, FB - 60, 40, Math.PI, 0); g.lineTo(cx + 50, FB); g.fill(); g.restore();
      g.fillStyle = '#2a1a1c'; curvedRoof(g, cx + 10, FB - 140, 120, 28); g.fillRect(cx - 50, FB - 196, 120, 30); curvedRoof(g, cx + 10, FB - 192, 80, 24);
      for (let x = 60; x < w; x += 300 + rnd() * 120) if (Math.abs(x - cx) > 200) banner(g, x, FB - 150, 24, 80, '#6a2a1e', rnd, 'rgba(232,194,106,0.35)');
      lanternString(g, cx - 380, cx - 140, FB - 120, 20, 6, '#2a1a1c', '#ffae5a');
      lanternString(g, cx + 160, cx + 420, FB - 120, 20, 6, '#2a1a1c', '#ffae5a');
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 380 + rnd() * 200) {
        g.fillStyle = '#0f0909'; g.fillRect(x, FB - 180, 16, 186); g.fillRect(x - 30, FB - 180, 76, 8);
        lanternString(g, x - 30, x + 46, FB - 172, 4, 2, '#0f0909', '#ff9a4a');
        g.fillRect(x + 80, FB - 30, 40, 36); g.fillRect(x + 110, FB - 52, 34, 58);
      }
    }
  });

  A('greatwall', 'asia', 'The Long Wall', 'Ten thousand li of stone riding the mountains of Qin.', {
    sky: ['#3d4a4e', '#93a19e', '#dcdccb'], hazeCol: '#b6bdb4', haze: [0.6, 0.34, 0.1],
    floor: floorOf('#868476', '#1c1c18'), fogBand: ['#dcdccc', 0.46], ambient: 'ash', music: 'pass',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.3, 110, 26, '#fff8e8', '#fff2d8', 200); clouds(g, w, 150, 10, '#e8e8dc', 0.4, rnd, 12); },
    far(g, w, h, rnd) {
      ridge(g, w, FB - 140, 150, 60, rnd, '#7d8a86', 0.6);
      greatWall(g, w, FB - 90, 90, '#66726e', '#56605c', rnd, 0.6);
      fog(g, w, FB - 120, FB - 60, FB, '#dcdccc', 0.5);
    },
    mid(g, w, h, rnd) { greatWall(g, w, FB - 20, 70, '#343b38', '#262b29', rnd, 1); },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 400 + rnd() * 220) {
        deadTree(g, x, FB + 6, 230 + rnd() * 60, '#0e100f', rnd, 'rgba(40,60,40,0.95)');
        rubble(g, x + 110, FB + 6, 110, 26, '#0e100f', rnd);
      }
    }
  });

  A('terracotta', 'asia', 'The Clay Army', 'The buried legion of the first emperor. Some say they still stand to attention.', {
    sky: ['#24170f', '#6b4630', '#b88a62'], hazeCol: '#9a7050', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#8a6448', '#1c120b', { kind: 'plain' }), fogBand: ['#c39a76', 0.42], ambient: 'ash', music: 'pass',
    skyPaint(g, w, h, rnd) { clouds(g, w, 100, 12, '#3a2618', 0.5, rnd, 12); sun(g, w * 0.6, 160, 30, '#ffd8a0', '#ff9a50', 200); },
    far(g, w, h, rnd) {
      dunes(g, w, FB - 60, 50, '#7a5a42', rnd, 360);
      pyramid(g, w * 0.5, FB - 30, 420, '#6a4a36', '#7a5840');
    },
    mid(g, w, h, rnd) {
      g.fillStyle = '#3e2a1c'; g.fillRect(-20, FB - 90, w + 40, 10);
      soldiers(g, w, FB - 6, 4, '#3e2a1c', rnd);
      for (let x = 0; x < w; x += 200) g.fillRect(x, FB - 96, 14, 100);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 460 + rnd() * 200) {
        // a clay soldier statue, life size and then some
        g.fillStyle = '#120b07'; const sx = x + 40;
        g.beginPath(); g.arc(sx, FB - 196, 20, 0, TAU); g.fill(); g.fillRect(sx - 4, FB - 230, 8, 18);
        g.fillRect(sx - 36, FB - 176, 72, 34); g.fillRect(sx - 44, FB - 170, 16, 70); g.fillRect(sx + 28, FB - 170, 16, 70);
        g.beginPath(); g.moveTo(sx - 32, FB - 142); g.lineTo(sx - 40, FB - 60); g.lineTo(sx + 40, FB - 60); g.lineTo(sx + 32, FB - 142); g.closePath(); g.fill();
        g.fillRect(sx - 30, FB - 62, 24, 68); g.fillRect(sx + 6, FB - 62, 24, 68);
        g.fillStyle = 'rgba(200,150,110,0.15)'; for (let k = 0; k < 4; k++) g.fillRect(sx - 30, FB - 136 + k * 18, 60, 2);
        rubble(g, x + 120, FB + 6, 120, 24, '#120b07', rnd);
      }
    }
  });

  A('bamboo', 'asia', 'Whispering Bamboo', 'A green cathedral of bamboo on the road to Shu. Every gust sounds like footsteps.', {
    sky: ['#16241c', '#46664f', '#a9c3a8'], hazeCol: '#87a68c', haze: [0.6, 0.36, 0.1],
    floor: floorOf('#55644c', '#10150e', { kind: 'plain' }), fogBand: ['#c3d6be', 0.5], ambient: 'leaves', music: 'shrine', fg: 'grass',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.55, 70, 20, '#f6f8e8', '#e6f0c8', 220); },
    far(g, w, h, rnd) { for (let x = -10; x < w + 20; x += 12 + rnd() * 18) bamboo(g, x, FB, 300 + rnd() * 120, 5 + rnd() * 3, '#6d8a72', rnd, '#6d8a72'); },
    mid(g, w, h, rnd) { for (let x = -10; x < w + 20; x += 40 + rnd() * 60) bamboo(g, x, FB, 380 + rnd() * 60, 8 + rnd() * 4, '#2c3e30', rnd, '#2c3e30'); },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 300 + rnd() * 200) { for (let k = 0; k < 3; k++) bamboo(g, x + k * 26, FB + 6, 420, 14 + rnd() * 5, '#0a110c', rnd, '#0a110c'); }
    }
  });

  A('terraces', 'asia', 'Terraces of Shu', 'Rice fields climbing the mountain in the rain, and a waterfall that never stops.', {
    sky: ['#1e2629', '#55676a', '#a7b5b0'], hazeCol: '#8a9c98', haze: [0.35, 0.18, 0.08],
    floor: floorOf('#5f6a5c', '#121612'), fogBand: ['#b9c8c2', 0.34], ambient: 'rain', music: 'shrine',
    skyPaint(g, w, h, rnd) { clouds(g, w, 90, 16, '#2c383a', 0.7, rnd, 18); clouds(g, w, 180, 10, '#93a5a1', 0.35, rnd, 12); },
    far(g, w, h, rnd) {
      ridge(g, w, FB - 120, 190, 80, rnd, '#5c6e6a', 0.5);
      for (let x = 160; x < w; x += 520 + rnd() * 200) waterfall(g, x, FB - 250, FB - 30, 12, rnd, 0.5);
      terraces(g, w, FB - 20, 7, ['#3e5a44', '#4a6a4e', '#36503c'], rnd, 'rgba(225,240,230,0.55)');
    },
    mid(g, w, h, rnd) {
      terraces(g, w, FB, 4, ['#1e2c22', '#243428'], rnd, 'rgba(210,230,215,0.4)');
      for (let x = 120; x < w; x += 480 + rnd() * 240) {
        g.fillStyle = '#1c2421'; g.fillRect(x - 40, FB - 60, 80, 64); curvedRoof(g, x, FB - 60, 52, 22);
        g.fillStyle = 'rgba(255,190,110,0.5)'; g.fillRect(x - 8, FB - 40, 12, 14);
      }
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 380 + rnd() * 220) {
        for (let k = 0; k < 2; k++) bamboo(g, x + k * 22, FB + 6, 360, 12, '#0b0f0d', rnd, '#0b0f0d');
        rubble(g, x + 90, FB + 6, 110, 30, '#0b0f0d', rnd);
      }
    }
  });

  A('palace', 'asia', 'The Vermilion Court', 'The palace of Zhou at sunset, its golden roofs burning red.', {
    sky: ['#2a0f0e', '#8a3a24', '#e7a35e'], hazeCol: '#c27a50', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#8a6a56', '#1e1210', { seam: 'rgba(40,18,12,0.45)', glint: 'rgba(255,200,140,0.06)' }), fogBand: ['#e2a878', 0.4], ambient: 'petals', music: 'rooftop',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.5, 230, 60, '#ffd28a', '#ff7a3a', 330); clouds(g, w, 110, 10, '#5a1e14', 0.45, rnd, 10); },
    far(g, w, h, rnd) {
      for (let x = -40; x < w; x += 160 + rnd() * 80) { g.fillStyle = '#6a3424'; g.fillRect(x, FB - 60 - rnd() * 30, 120, 100); curvedRoof(g, x + 60, FB - 76, 74, 20); }
      for (let i = 0; i < 3; i++) pagoda(g, w * (0.2 + i * 0.3), FB - 60, 1.1, 5, '#5a2a1c', rnd, 'rgba(255,190,110,0.6)');
    },
    mid(g, w, h, rnd) {
      palaceHall(g, w * 0.5, FB - 2, 1, '#3a1410', 'rgba(255,170,90,0.45)');
      for (let x = 40; x < w; x += 260 + rnd() * 100) if (Math.abs(x - w * 0.5) > 260) { g.fillStyle = '#3a1410'; g.fillRect(x - 6, FB - 120, 12, 124); curvedRoof(g, x, FB - 120, 24, 12); }
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 200) {
        stoneLion(g, x + 40, FB + 6, 1.1, '#120707');
        g.fillStyle = '#4a0c0c'; g.fillRect(x + 150, FB - 240, 22, 246);
        lanternString(g, x + 140, x + 182, FB - 200, 3, 2, '#120707', '#ff5a3a');
      }
    }
  });

  A('harbour', 'asia', 'Harbour of the Rising Sun', 'The eastern islands at dawn: junks at anchor, a gate standing in the sea.', {
    sky: ['#2a1a26', '#a0525a', '#f0b896'], hazeCol: '#d28c84', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#6e5446', '#160f0c', { kind: 'planks', seam: 'rgba(30,16,12,0.5)' }), fogBand: ['#f0c2a6', 0.4], ambient: 'petals', music: 'shrine',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.62, 200, 54, '#e8303a', '#ff7a5a', 280); clouds(g, w, 140, 8, '#f0b090', 0.3, rnd, 6); },
    far(g, w, h, rnd) {
      g.fillStyle = '#7a5a6e'; tri(g, w * 0.22 - 260, FB - 40, w * 0.22, FB - 230, w * 0.22 + 260, FB - 40);
      g.fillStyle = '#e8d8dc'; tri(g, w * 0.22 - 52, FB - 192, w * 0.22, FB - 230, w * 0.22 + 52, FB - 192);
      sea(g, w, FB - 60, FB, '#a06a74', 'rgba(255,200,180,0.35)', rnd);
      for (let x = 60; x < w; x += 360 + rnd() * 200) junk(g, x, FB - 52, 0.45, '#5a3a4a', '#6a4656');
    },
    mid(g, w, h, rnd) {
      torii(g, w * 0.78, FB - 30, 1.2, '#6a1414');
      for (let x = 0; x < w; x += 440 + rnd() * 200) if (Math.abs(x - w * 0.78) > 200) junk(g, x, FB - 20, 0.95, '#2a1a20', '#3a2228');
      g.fillStyle = '#2a1a20'; g.fillRect(-20, FB - 8, w + 40, 12);
      for (let x = 0; x < w; x += 70) g.fillRect(x, FB - 22, 7, 26);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 360 + rnd() * 220) {
        g.fillStyle = '#100a0a'; g.fillRect(x, FB - 110, 22, 116); g.fillRect(x + 50, FB - 70, 18, 76);
        g.strokeStyle = '#100a0a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 11, FB - 104); g.quadraticCurveTo(x + 36, FB - 60, x + 59, FB - 66); g.stroke();
        g.beginPath(); g.ellipse(x + 130, FB - 4, 40, 12, 0, 0, TAU); g.fillStyle = '#100a0a'; g.fill();
      }
    }
  });

  /* ========================== II · THE IRON WEST ========================== */

  A('ateliers', 'europe', 'The Paris Ateliers', 'Night over the painters\' quarter: lamplight, wet cobbles and a cathedral on the river.', {
    sky: ['#0d1220', '#2c3450', '#6c6a80'], hazeCol: '#5a6078', haze: [0.55, 0.32, 0.12],
    floor: floorOf('#4c4c56', '#0c0c10', { kind: 'tiles', seam: 'rgba(10,10,16,0.55)', glint: 'rgba(255,200,130,0.08)' }), fogBand: ['#8a8ca2', 0.36], ambient: 'rain', music: 'rooftop',
    skyPaint(g, w, h, rnd) { moon(g, w * 0.78, 80, 28, '#eef0f6', '#c8d0ea', 160); clouds(g, w, 110, 12, '#1e2438', 0.6, rnd, 10); },
    far(g, w, h, rnd) {
      rooftops(g, w, FB - 40, 50, 120, '#2a3044', rnd, 'rgba(255,200,120,0.45)');
      cathedral(g, w * 0.32, FB - 40, 0.62, '#262a3c', 'rgba(255,190,120,0.5)');
      g.fillStyle = '#262a3c'; g.beginPath(); g.arc(w * 0.75, FB - 150, 46, Math.PI, 0); g.fill(); g.fillRect(w * 0.75 - 50, FB - 152, 100, 112); g.fillRect(w * 0.75 - 3, FB - 230, 6, 40);
    },
    mid(g, w, h, rnd) { rooftops(g, w, FB - 4, 70, 150, '#141826', rnd, 'rgba(255,190,110,0.65)'); },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 380 + rnd() * 200) {
        gaslamp(g, x + 20, FB + 6, 170, '#07080c', '#ffc27a');
        g.fillStyle = '#07080c';
        g.strokeStyle = '#07080c'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 100, FB + 6); g.lineTo(x + 120, FB - 80); g.moveTo(x + 140, FB + 6); g.lineTo(x + 120, FB - 80); g.moveTo(x + 120, FB - 80); g.lineTo(x + 120, FB + 6); g.stroke();
        g.fillRect(x + 104, FB - 70, 34, 42);
      }
    }
  });

  A('cathedral', 'europe', 'Nave of Saint Ossian', 'A cathedral emptied of its faithful. Coloured light still falls where they knelt.', {
    sky: ['#0c0a10', '#22202c', '#3e3a46'], hazeCol: '#4a4656', haze: [0.45, 0.28, 0.1],
    floor: floorOf('#4a4652', '#0b0a0e', { seam: 'rgba(8,6,12,0.55)', glint: 'rgba(200,160,255,0.05)' }), fogBand: ['#7a7488', 0.36], ambient: 'dust', music: 'hall',
    skyPaint(g, w, h, rnd) {
      const cx = w * 0.5;
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, h);
      const cols = ['#d0303a', '#3a6ad0', '#e0b040', '#4aa060'];
      const wy = 180, wr = 58;
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; g.fillStyle = rgba(cols[k % 4], 0.38); g.beginPath(); g.moveTo(cx, wy); g.arc(cx, wy, wr, a, a + TAU / 18); g.closePath(); g.fill(); }
      g.strokeStyle = '#0c0a10'; g.lineWidth = 3; g.beginPath(); g.arc(cx, wy, wr, 0, TAU); g.stroke(); g.beginPath(); g.arc(cx, wy, wr * 0.42, 0, TAU); g.stroke();
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; g.beginPath(); g.moveTo(cx + Math.cos(a) * wr * 0.42, wy + Math.sin(a) * wr * 0.42); g.lineTo(cx + Math.cos(a) * wr, wy + Math.sin(a) * wr); g.stroke(); }
      g.fillStyle = 'rgba(255,230,190,0.07)'; tri(g, cx - 50, wy + 20, cx + 50, wy + 20, cx + 220, FB);
      g.fillStyle = 'rgba(255,230,190,0.05)'; tri(g, cx - 60, wy + 20, cx - 260, FB, cx + 140, FB);
    },
    far(g, w, h, rnd) {
      for (let x = 60; x < w; x += 140) if (Math.abs(x - w * 0.5) > 120) { g.fillStyle = rgba(['#c03a4a', '#3a5ac0', '#c8a040'][(x / 140 | 0) % 3], 0.4); g.beginPath(); g.moveTo(x - 14, FB - 120); g.lineTo(x - 14, FB - 230); g.quadraticCurveTo(x, FB - 262, x + 14, FB - 230); g.lineTo(x + 14, FB - 120); g.fill(); }
      for (let x = -20; x < w + 40; x += 140) arch(g, x + 70, FB - 80, 100, 160, 16, '#25222e');
    },
    mid(g, w, h, rnd) {
      for (let x = 0; x < w; x += 180) { arch(g, x, FB - 2, 120, 190, 20, '#16141c'); }
      for (let x = 90; x < w; x += 360) candles(g, x - 20, FB - 4, 5, '#16141c', '#ffc070', rnd);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 400 + rnd() * 160) {
        column(g, x, FB + 6, 400, 56, '#060509', rnd, 'rgba(200,160,255,0.12)');
        g.fillStyle = '#060509'; g.fillRect(x + 90, FB - 50, 70, 56); g.fillRect(x + 84, FB - 56, 82, 8);
      }
    }
  });

  A('colosseum', 'europe', 'The Blade Court', 'An old amphitheatre where the duellists of the West still settle their quarrels.', {
    sky: ['#2c3a4c', '#7f96a8', '#e7d6b2'], hazeCol: '#c2b49a', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#a68a62', '#2a1f14', { kind: 'plain' }), fogBand: ['#e6d4b2', 0.42], ambient: 'dust', music: 'fortress',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.2, 90, 28, '#fff6e0', '#fff0c8', 220); clouds(g, w, 130, 10, '#f6f0e4', 0.35, rnd, 10); },
    far(g, w, h, rnd) { arcade(g, -20, w + 40, FB - 50, 3, 30, 54, '#9a8a70', true, rnd); },
    mid(g, w, h, rnd) {
      arcade(g, -20, w + 40, FB - 2, 1, 44, 80, '#4a3e30', false, rnd);
      for (let x = 90; x < w; x += 340) { banner(g, x, FB - 140, 30, 70, '#6a1a14', rnd, 'rgba(232,194,106,0.4)'); }
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 200) {
        column(g, x, FB + 6, 220 + rnd() * 120, 44, '#18120c', rnd, 'rgba(255,230,190,0.1)');
        g.fillStyle = '#18120c'; g.fillRect(x + 80, FB - 70, 50, 76); g.fillRect(x + 74, FB - 76, 62, 8);
        g.beginPath(); g.arc(x + 105, FB - 96, 16, 0, TAU); g.fill(); g.fillRect(x + 92, FB - 84, 26, 16);
        spears(g, x + 160, FB + 6, 4, '#18120c', rnd, 70);
      }
    }
  });

  A('fjord', 'europe', 'Fjord of Ravens', 'Black cliffs, black water, and the longships of the North drawn up on the shingle.', {
    sky: ['#141c26', '#4a5c6c', '#a4b2b8'], hazeCol: '#7d8e98', haze: [0.6, 0.34, 0.12],
    floor: floorOf('#55585a', '#0e1012', { kind: 'plain' }), fogBand: ['#b0bec4', 0.46], ambient: 'snow', music: 'north',
    skyPaint(g, w, h, rnd) { clouds(g, w, 100, 14, '#1e2832', 0.6, rnd, 16); moon(g, w * 0.4, 120, 18, '#f0f4f6', '#d8e4ea', 150); },
    far(g, w, h, rnd) {
      ridge(g, w, FB - 110, 170, 90, rnd, '#4e5c66', 0.7);
      sea(g, w, FB - 50, FB, '#6a7a84', 'rgba(220,235,240,0.3)', rnd);
      for (let x = 100; x < w; x += 380 + rnd() * 160) longship(g, x, FB - 46, 0.45, '#3a4650', '#4a2a2a');
    },
    mid(g, w, h, rnd) {
      ridge(g, w, FB - 10, 50, 50, rnd, '#1f262c', 0.4);
      for (let x = 60; x < w; x += 460 + rnd() * 200) longship(g, x, FB - 6, 1, '#1a2026', '#5a1e1e');
      pines(g, w, FB - 20, 60, 110, 90, '#1a2026', rnd, 'rgba(230,240,245,0.5)');
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 400 + rnd() * 200) {
        g.fillStyle = '#080a0c'; g.beginPath(); g.moveTo(x, FB + 6); g.lineTo(x + 6, FB - 120); g.quadraticCurveTo(x + 30, FB - 140, x + 54, FB - 118); g.lineTo(x + 60, FB + 6); g.fill();
        g.strokeStyle = 'rgba(180,200,210,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 18, FB - 100); g.quadraticCurveTo(x + 40, FB - 80, x + 20, FB - 50); g.quadraticCurveTo(x + 6, FB - 30, x + 40, FB - 20); g.stroke();
        pine(g, x + 140, FB + 6, 260, '#080a0c', 'rgba(220,232,240,0.35)');
      }
    }
  });

  A('snowfield', 'europe', 'The Frozen March', 'A night of green fire over the snow, and a wooden church nobody prays in.', {
    sky: ['#06101a', '#14304a', '#4c6a86'], hazeCol: '#5a7a96', haze: [0.55, 0.32, 0.12],
    floor: floorOf('#c4ced6', '#2a3440', { kind: 'plain', glint: 'rgba(255,255,255,0.1)' }), fogBand: ['#a8c0d2', 0.42], ambient: 'snow', music: 'north',
    skyPaint(g, w, h, rnd) { stars(g, w, 240, 160, rnd, 0.8); aurora(g, w, 110, ['#40e0a0', '#30b0d0', '#a060e0'], rnd); },
    far(g, w, h, rnd) {
      ridge(g, w, FB - 110, 160, 80, rnd, '#5c7488', 0.6);
      ridge(g, w, FB - 60, 60, 60, rnd, '#9fb2c2', 0.3);
    },
    mid(g, w, h, rnd) {
      pines(g, w, FB - 4, 90, 170, 70, '#16222e', rnd, 'rgba(230,240,250,0.6)');
      const cx = w * 0.62; g.fillStyle = '#16222e';
      g.fillRect(cx - 50, FB - 90, 100, 94); tri(g, cx - 62, FB - 88, cx, FB - 150, cx + 62, FB - 88);
      g.fillRect(cx - 14, FB - 190, 28, 60); tri(g, cx - 20, FB - 188, cx, FB - 250, cx + 20, FB - 188);
      g.fillStyle = 'rgba(255,200,120,0.55)'; g.fillRect(cx - 6, FB - 60, 12, 20);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 380 + rnd() * 220) {
        pine(g, x, FB + 6, 330, '#05090e', 'rgba(220,232,244,0.4)');
        g.fillStyle = '#05090e'; g.beginPath(); g.ellipse(x + 140, FB + 6, 90, 22, 0, Math.PI, 0); g.fill();
      }
    }
  });

  A('blackforest', 'europe', 'The Black Forest', 'Old pines, older paths. Lights move between the trees that are not lanterns.', {
    sky: ['#070b0a', '#18241e', '#3c4e44'], hazeCol: '#3e5248', haze: [0.6, 0.36, 0.12],
    floor: floorOf('#3c4236', '#090b08', { kind: 'plain' }), fogBand: ['#7c9284', 0.46], ambient: 'fireflies', music: 'north', fg: 'grass',
    skyPaint(g, w, h, rnd) { moon(g, w * 0.66, 70, 24, '#e6ecde', '#b8c8b0', 140); },
    far(g, w, h, rnd) { pines(g, w, FB - 30, 160, 250, 32, '#2c3a32', rnd); },
    mid(g, w, h, rnd) {
      pines(g, w, FB - 4, 200, 300, 70, '#121a15', rnd);
      for (let x = 260; x < w; x += 700 + rnd() * 200) {
        g.fillStyle = '#121a15'; g.fillRect(x - 46, FB - 60, 92, 64); tri(g, x - 58, FB - 58, x, FB - 112, x + 58, FB - 58);
        g.fillStyle = 'rgba(255,190,110,0.6)'; g.fillRect(x - 24, FB - 42, 12, 14); g.fillRect(x + 12, FB - 42, 12, 14);
      }
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 300 + rnd() * 200) {
        g.fillStyle = '#030504'; g.fillRect(x, -10, 46 + rnd() * 20, FB + 20);
        g.beginPath(); g.moveTo(x - 30, FB + 6); g.quadraticCurveTo(x, FB - 20, x + 10, FB - 60); g.lineTo(x + 50, FB - 60); g.quadraticCurveTo(x + 66, FB - 20, x + 100, FB + 6); g.fill();
      }
    }
  });

  A('stones', 'europe', 'The Old Circle', 'Stones older than the kingdoms, raised for a purpose nobody remembers.', {
    sky: ['#0e1218', '#2e3a4a', '#7a8494'], hazeCol: '#6a7686', haze: [0.55, 0.34, 0.12],
    floor: floorOf('#4c5244', '#0c0e0a', { kind: 'plain' }), fogBand: ['#a4afbc', 0.48], ambient: 'ash', music: 'pass', fg: 'grass',
    skyPaint(g, w, h, rnd) { stars(g, w, 200, 100, rnd, 0.5); moon(g, w * 0.5, 100, 40, '#f2f2ea', '#c8d4e4', 220); clouds(g, w, 150, 8, '#3a4656', 0.5, rnd, 10); },
    far(g, w, h, rnd) { dunes(g, w, FB - 60, 70, '#3e4a50', rnd, 420); },
    mid(g, w, h, rnd) {
      dunes(g, w, FB - 6, 20, '#1e2420', rnd, 300);
      standingStones(g, w * 0.5, FB - 6, 1.05, '#1e2420', rnd);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 200) {
        deadTree(g, x, FB + 6, 260, '#060806', rnd, null);
        g.fillStyle = '#060806'; g.beginPath(); g.moveTo(x + 100, FB + 6); g.lineTo(x + 108, FB - 140); g.quadraticCurveTo(x + 126, FB - 156, x + 140, FB - 130); g.lineTo(x + 146, FB + 6); g.fill();
      }
    }
  });

  A('village', 'europe', 'The Burning Mill', 'Aldric\'s riders came through here. The mill is still turning, and still burning.', {
    sky: ['#1a0c08', '#5c2414', '#c0602a'], hazeCol: '#9a5030', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#5c4636', '#120c08', { kind: 'plain' }), fogBand: ['#c27a50', 0.4], ambient: 'embersAsh', music: 'fortress',
    skyPaint(g, w, h, rnd) {
      const gr = g.createRadialGradient(w * 0.6, FB, 20, w * 0.6, FB, 560); gr.addColorStop(0, 'rgba(255,140,60,0.5)'); gr.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h); clouds(g, w, 100, 14, '#2a120a', 0.7, rnd, 14);
    },
    far(g, w, h, rnd) {
      dunes(g, w, FB - 60, 60, '#4a2a1c', rnd, 360);
      for (let i = 0; i < 4; i++) smoke(g, rnd() * w, FB - 60, 260, '#2a140c', 0.4, rnd);
      for (let x = 80; x < w; x += 300 + rnd() * 200) windmill(g, x, FB - 40, 0.5, '#3a2014', rnd() * 3, null);
    },
    mid(g, w, h, rnd) {
      rooftops(g, w, FB - 4, 30, 70, '#1c0f0a', rnd, 'rgba(255,140,60,0.6)');
      windmill(g, w * 0.7, FB - 4, 1.1, '#1c0f0a', 0.4, '#ff7a2a');
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 380 + rnd() * 200) {
        g.fillStyle = '#0a0605';
        for (let k = 0; k < 5; k++) g.fillRect(x + k * 22, FB - 50 - (k % 2) * 6, 6, 56);
        g.fillRect(x - 4, FB - 40, 110, 5); g.fillRect(x - 4, FB - 20, 110, 5);
        g.strokeStyle = '#0a0605'; g.lineWidth = 4; g.beginPath(); g.arc(x + 180, FB - 26, 30, 0, TAU); g.stroke();
        for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g.beginPath(); g.moveTo(x + 180, FB - 26); g.lineTo(x + 180 + Math.cos(a) * 30, FB - 26 + Math.sin(a) * 30); g.stroke(); }
      }
    }
  });

  /* ========================= III · THE SUN KINGDOMS ========================= */

  A('goldcoast', 'africa', 'The Gold Coast', 'Palm shadows and a white fort above the surf, where the gold ships came and went.', {
    sky: ['#2a1630', '#b0505a', '#f2b07a'], hazeCol: '#d08a7a', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#b89068', '#2e1e12', { kind: 'plain' }), fogBand: ['#f0c09c', 0.42], ambient: 'dust', music: 'savanna', fg: 'grass',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.4, 230, 52, '#ffe0a0', '#ff8a5a', 300); clouds(g, w, 120, 8, '#e88a80', 0.3, rnd, 8); },
    far(g, w, h, rnd) {
      sea(g, w, FB - 60, FB, '#b06a6a', 'rgba(255,220,170,0.4)', rnd);
      const fx = w * 0.78; g.fillStyle = '#c8a8a0'; g.fillRect(fx - 90, FB - 110, 180, 60); tower(g, fx - 70, FB - 110, 30, 40, '#c8a8a0', rnd, { spire: false }); tower(g, fx + 70, FB - 110, 30, 50, '#c8a8a0', rnd, { spire: false });
      g.fillStyle = '#7a4a4a'; tri(g, fx - 200, FB - 50, fx - 60, FB - 112, fx + 200, FB - 50);
    },
    mid(g, w, h, rnd) {
      for (let x = 30; x < w; x += 160 + rnd() * 160) palm(g, x, FB - 2, 150 + rnd() * 90, '#2e1a1a', rnd);
      for (let x = 200; x < w; x += 500) { g.fillStyle = '#2e1a1a'; g.beginPath(); g.ellipse(x, FB - 6, 50, 8, 0, 0, Math.PI); g.fill(); }
    },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 360 + rnd() * 200) palm(g, x, FB + 6, 330 + rnd() * 60, '#0e0808', rnd); }
  });

  A('kraal', 'africa', 'The Golden Stool', 'A royal compound of the Sun Kingdoms, its drums answered from hill to hill.', {
    sky: ['#1c0e16', '#6a2e2c', '#d8864a'], hazeCol: '#b06a44', haze: [0.32, 0.12, 0.06],
    floor: floorOf('#93603c', '#1e120a', { kind: 'plain' }), fogBand: ['#d89a6a', 0.26], ambient: 'embers', music: 'savanna',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.7, 200, 40, '#ffd89a', '#ff9a4a', 260, 12); },
    far(g, w, h, rnd) { dunes(g, w, FB - 60, 60, '#7a4430', rnd, 380); mudMosque(g, w * 0.3, FB - 40, 0.6, '#6a3a28', rnd); },
    mid(g, w, h, rnd) {
      g.fillStyle = '#2c1610'; g.fillRect(-20, FB - 40, w + 40, 44);
      for (let x = 40; x < w; x += 150 + rnd() * 90) roundHut(g, x, FB - 2, 1.2 + rnd() * 0.4, '#24120c', rnd() < 0.5 ? 'rgba(255,170,90,0.7)' : null);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 400 + rnd() * 200) {
        g.fillStyle = '#0e0706';
        g.beginPath(); g.moveTo(x, FB + 6); g.lineTo(x + 6, FB - 70); g.lineTo(x + 54, FB - 70); g.lineTo(x + 60, FB + 6); g.fill(); g.beginPath(); g.ellipse(x + 30, FB - 70, 26, 7, 0, 0, TAU); g.fill();
        g.fillRect(x + 100, FB - 34, 60, 10); g.fillRect(x + 110, FB - 24, 10, 30); g.fillRect(x + 140, FB - 24, 10, 30); g.beginPath(); g.ellipse(x + 130, FB - 38, 34, 8, 0, Math.PI, 0); g.fill();
        g.fillRect(x + 200, FB - 180, 12, 186); g.fillRect(x + 190, FB - 186, 32, 10);
      }
    }
  });

  A('nile', 'africa', 'River of Kings', 'Pyramids across the water, sails on the river, and the long dusk of the desert.', {
    sky: ['#1e1428', '#8a4a50', '#eaa66a'], hazeCol: '#c48a6a', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#b09070', '#281c12', { kind: 'plain' }), fogBand: ['#e8b890', 0.42], ambient: 'dust', music: 'savanna', fg: 'grass',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.5, 220, 40, '#ffe0a8', '#ff9a5a', 280); stars(g, w, 90, 40, rnd, 0.4); },
    far(g, w, h, rnd) {
      dunes(g, w, FB - 60, 30, '#8a5a46', rnd, 400);
      pyramid(g, w * 0.28, FB - 50, 300, '#7a4a3a', '#a46a4a'); pyramid(g, w * 0.48, FB - 50, 220, '#7a4a3a', '#a46a4a'); pyramid(g, w * 0.62, FB - 50, 130, '#7a4a3a', '#a46a4a');
      sea(g, w, FB - 48, FB, '#a06a5a', 'rgba(255,210,160,0.4)', rnd);
    },
    mid(g, w, h, rnd) {
      for (let x = 60; x < w; x += 420 + rnd() * 200) {
        g.fillStyle = '#2a1812'; g.beginPath(); g.moveTo(x - 50, FB - 32); g.quadraticCurveTo(x, FB - 16, x + 50, FB - 34); g.lineTo(x + 40, FB - 26); g.lineTo(x - 40, FB - 24); g.fill();
        g.fillRect(x - 2, FB - 120, 3, 92); tri(g, x - 34, FB - 40, x + 2, FB - 128, x + 44, FB - 44);
      }
      for (let x = 0; x < w; x += 150 + rnd() * 150) palm(g, x, FB - 2, 120 + rnd() * 60, '#2a1812', rnd);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 360 + rnd() * 200) {
        g.strokeStyle = '#0d0806'; g.lineWidth = 2.5;
        for (let k = 0; k < 9; k++) { const bx = x + k * 9, hh = 90 + rnd() * 80, lx = bx + (rnd() - 0.5) * 30; g.beginPath(); g.moveTo(bx, FB + 6); g.quadraticCurveTo(bx, FB - hh * 0.6, lx, FB - hh); g.stroke(); g.fillStyle = '#0d0806'; g.beginPath(); g.ellipse(lx, FB - hh, 9, 5, 0, 0, TAU); g.fill(); }
        obelisk(g, x + 180, FB + 6, 220, 26, '#0d0806');
      }
    }
  });

  A('karnak', 'africa', 'The Hall of Pillars', 'A forest of stone columns, carved with the names of kings and their gods.', {
    sky: ['#241a14', '#8a6040', '#e8c08a'], hazeCol: '#c4a070', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#a08060', '#241a10', { seam: 'rgba(40,26,14,0.45)' }), fogBand: ['#e8cc9a', 0.44], ambient: 'dust', music: 'pass',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.35, 90, 30, '#fff2d0', '#ffd890', 240, 16); },
    far(g, w, h, rnd) {
      const cx = w * 0.5; g.fillStyle = '#9a7a56';
      g.beginPath(); g.moveTo(cx - 260, FB - 30); g.lineTo(cx - 230, FB - 210); g.lineTo(cx - 60, FB - 210); g.lineTo(cx - 40, FB - 30); g.fill();
      g.beginPath(); g.moveTo(cx + 40, FB - 30); g.lineTo(cx + 60, FB - 210); g.lineTo(cx + 230, FB - 210); g.lineTo(cx + 260, FB - 30); g.fill();
      obelisk(g, cx - 330, FB - 30, 200, 24, '#9a7a56'); obelisk(g, cx + 330, FB - 30, 180, 22, '#9a7a56');
    },
    mid(g, w, h, rnd) { for (let x = 30; x < w; x += 110) papyrusColumn(g, x, FB - 2, 210 + (x % 220 ? 0 : 20), 34, '#3e2c1c', 'rgba(232,200,140,0.2)'); },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 480 + rnd() * 200) { colossus(g, x + 50, FB + 6, 1.4, '#120c08', 'rgba(255,200,120,0.3)'); rubble(g, x + 170, FB + 6, 100, 22, '#120c08', rnd); } }
  });

  A('savanna', 'africa', 'The Great Savanna', 'Gold grass to the end of the world, and the shapes of animals against the sun.', {
    sky: ['#3a1a10', '#c0602a', '#f6c070'], hazeCol: '#d89050', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#b08a4a', '#2a1c0a', { kind: 'plain' }), fogBand: ['#f2c88a', 0.42], ambient: 'dust', music: 'savanna', fg: 'grass',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.55, 250, 90, '#ffd47a', '#ff8a3a', 360); },
    far(g, w, h, rnd) {
      dunes(g, w, FB - 40, 24, '#9a6034', rnd, 400);
      for (let x = 100; x < w; x += 420 + rnd() * 200) { g.fillStyle = '#8a5230'; g.beginPath(); g.ellipse(x, FB - 40, 70, 30, 0, Math.PI, 0); g.fill(); }
    },
    mid(g, w, h, rnd) {
      for (let x = 40; x < w; x += 300 + rnd() * 200) acacia(g, x, FB - 4, 150 + rnd() * 60, '#2c160a', rnd);
      for (let x = 180; x < w; x += 600 + rnd() * 200) { giraffe(g, x, FB - 6, 1, '#2c160a'); giraffe(g, x + 60, FB - 4, 0.8, '#2c160a'); }
      grassTufts(g, w, FB - 2, 26, '#2c160a', rnd, 50);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 440 + rnd() * 200) acacia(g, x, FB + 6, 300, '#0e0704', rnd);
      grassTufts(g, w, FB + 6, 50, '#0e0704', rnd, 40);
    }
  });

  A('baobabs', 'africa', 'Avenue of Baobabs', 'The upside-down trees, planted by the gods with their roots in the sky.', {
    sky: ['#140c22', '#5c3060', '#e08a7a'], hazeCol: '#a46a80', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#8a5a46', '#1a0e0a', { kind: 'plain' }), fogBand: ['#d8a0a0', 0.42], ambient: 'fireflies', music: 'savanna', fg: 'grass',
    skyPaint(g, w, h, rnd) { stars(g, w, 180, 120, rnd, 0.6); moon(g, w * 0.3, 150, 64, '#ffe8d0', '#ffb0a0', 280); },
    far(g, w, h, rnd) { dunes(g, w, FB - 40, 20, '#5c3448', rnd, 400); for (let x = 30; x < w; x += 120 + rnd() * 60) baobab(g, x, FB - 40, 90 + rnd() * 30, '#4a2a3e', rnd); },
    mid(g, w, h, rnd) { for (let x = 40; x < w; x += 260 + rnd() * 140) baobab(g, x, FB - 2, 220 + rnd() * 60, '#20101c', rnd); },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 520 + rnd() * 200) baobab(g, x, FB + 6, 420, '#09050a', rnd); }
  });

  A('plateau', 'africa', 'The Sky Plateau', 'Mountains that float on chi. Waterfalls pour from their roots into nothing.', {
    sky: ['#081a22', '#24586a', '#9ad0c8'], hazeCol: '#6aa4a4', haze: [0.55, 0.32, 0.1],
    floor: floorOf('#6a7a62', '#10160e', { kind: 'plain', glint: 'rgba(160,255,220,0.06)' }), fogBand: ['#bfe4da', 0.48], ambient: 'motesGold', music: 'shrine',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.7, 90, 24, '#f8fff4', '#c8fff0', 240); clouds(g, w, 220, 12, '#d8f0ea', 0.45, rnd, 14); },
    far(g, w, h, rnd) {
      for (let x = 40; x < w; x += 220 + rnd() * 160) floatingRock(g, x, 80 + rnd() * 120, 0.5 + rnd() * 0.3, '#3e6a6a', null, rnd, rnd() < 0.5);
      for (let x = 0; x < w; x += 300 + rnd() * 200) mesa(g, x, FB - 30, 160, 110, '#4a7270');
    },
    mid(g, w, h, rnd) {
      for (let x = 100; x < w; x += 420 + rnd() * 200) floatingRock(g, x, 110 + rnd() * 60, 1, '#1c3434', '#7affd8', rnd, true);
      ridge(g, w, FB - 4, 40, 60, rnd, '#1c2e2a', 0.3);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 200) {
        g.fillStyle = '#060c0b'; g.beginPath(); g.moveTo(x - 20, FB + 6); g.lineTo(x, FB - 160); g.lineTo(x + 40, FB - 200); g.lineTo(x + 70, FB - 150); g.lineTo(x + 90, FB + 6); g.fill();
        g.fillStyle = 'rgba(120,255,210,0.5)'; for (let k = 0; k < 3; k++) g.fillRect(x + 30 + k * 6, FB - 120 + k * 30, 3, 14);
      }
    }
  });

  A('falls', 'africa', 'The Smoke That Thunders', 'The great falls, where the river drops off the world in a roar of white mist.', {
    sky: ['#1a2a2a', '#5e8a84', '#cfe2d8'], hazeCol: '#a6c6be', haze: [0.6, 0.36, 0.1],
    floor: floorOf('#5e6a58', '#0e120c', { kind: 'plain' }), fogBand: ['#e0eee8', 0.5], ambient: 'spray', music: 'pass', fg: 'grass',
    skyPaint(g, w, h, rnd) {
      sun(g, w * 0.2, 80, 22, '#ffffff', '#f0fff8', 200);
      ['#e05050', '#e0a040', '#e0e050', '#50c060', '#5080e0', '#9050c0'].forEach((c, i) => { g.strokeStyle = rgba(c, 0.22); g.lineWidth = 7; g.beginPath(); g.arc(w * 0.6, FB + 40, 300 - i * 7, Math.PI, 0); g.stroke(); });
    },
    far(g, w, h, rnd) {
      g.fillStyle = '#4e6a60'; g.fillRect(-20, FB - 230, w + 40, 30);
      for (let x = 0; x < w; x += 26 + rnd() * 16) waterfall(g, x, FB - 206, FB - 20, 22 + rnd() * 10, rnd, 0.5);
      fog(g, w, FB - 140, FB - 40, FB, '#f0f8f4', 0.7);
    },
    mid(g, w, h, rnd) {
      for (let x = 0; x < w; x += 340 + rnd() * 200) { g.fillStyle = '#1a2a24'; g.beginPath(); g.moveTo(x - 60, FB + 4); g.lineTo(x - 40, FB - 120); g.lineTo(x + 20, FB - 150); g.lineTo(x + 70, FB - 110); g.lineTo(x + 90, FB + 4); g.fill(); palm(g, x + 30, FB - 140, 90, '#1a2a24', rnd); }
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 380 + rnd() * 200) {
        g.fillStyle = '#050a07';
        for (let k = 0; k < 7; k++) {
          g.save(); g.translate(x + 30, FB + 6); g.rotate(-1.25 + k * 0.42);
          g.beginPath(); g.ellipse(0, -70, 7, 70, 0, 0, TAU); g.fill();
          for (let j = 1; j < 7; j++) { g.beginPath(); g.ellipse(-9, -20 - j * 16, 10, 3, -0.5, 0, TAU); g.ellipse(9, -20 - j * 16, 10, 3, 0.5, 0, TAU); g.fill(); }
          g.restore();
        }
      }
    }
  });

  A('suntemple', 'africa', 'The Temple of the Sun', 'Walls without mortar, a tower without a door, and a sun carved to hold chi.', {
    sky: ['#2a120a', '#a0481c', '#f8c45a'], hazeCol: '#d8904a', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#a07a4a', '#22160a', { seam: 'rgba(40,24,10,0.4)', glint: 'rgba(255,220,120,0.08)', runes: true }), fogBand: ['#f4c47a', 0.42], ambient: 'motesGold', music: 'savanna',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.5, 130, 50, '#fff0b0', '#ffb040', 320, 20); },
    far(g, w, h, rnd) { dunes(g, w, FB - 60, 60, '#8a5228', rnd, 360); stoneCity(g, w * 0.15, w * 0.85, FB - 40, 80, '#7a4a26', 'rgba(255,210,140,0.35)'); },
    mid(g, w, h, rnd) {
      stoneCity(g, -20, w * 0.4, FB - 2, 120, '#3a200e', 'rgba(255,200,120,0.3)');
      stoneCity(g, w * 0.6, w + 20, FB - 2, 120, '#3a200e', 'rgba(255,200,120,0.3)');
      conicalTower(g, w * 0.66, FB - 2, 230, 70, '#3a200e');
      sunEmblem(g, w * 0.2, FB - 160, 32, 'rgba(255,200,90,0.75)', rnd);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 200) {
        g.fillStyle = '#100804'; g.fillRect(x, FB - 200, 30, 206); g.beginPath(); g.moveTo(x - 6, FB - 200); g.lineTo(x + 15, FB - 236); g.lineTo(x + 36, FB - 200); g.fill();
        g.fillStyle = 'rgba(255,190,80,0.5)'; g.beginPath(); g.arc(x + 15, FB - 170, 6, 0, TAU); g.fill();
        rubble(g, x + 80, FB + 6, 120, 26, '#100804', rnd);
      }
    }
  });

  /* ======================== IV · THE COLLECTOR'S HELL ======================== */

  A('hellgate', 'hell', 'The Gate of Chains', 'The first gate of Vharzun\'s hell, bound shut with the chains of every soul he took.', {
    sky: ['#0a0204', '#3a0a0a', '#8a2210'], hazeCol: '#6a1a10', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#3a2420', '#080404', { cracks: '#ff6a1a' }), fogBand: ['#a04030', 0.4], ambient: 'embers', music: 'inferno', fg: 'chains',
    skyPaint(g, w, h, rnd) { clouds(g, w, 80, 16, '#1a0606', 0.8, rnd, 14); },
    far(g, w, h, rnd) { ridge(g, w, FB - 100, 160, 60, rnd, '#3a0e0c', 0.7); lavaRiver(g, w, FB - 40, 40, rnd); },
    mid(g, w, h, rnd) {
      hellGate(g, w * 0.5, FB - 2, 1, '#140606', '#ff5a1a');
      chainSag(g, -10, 40, w * 0.5 - 120, FB - 200, 60, 'rgba(20,6,6,0.95)');
      chainSag(g, w * 0.5 + 120, FB - 200, w + 10, 30, 60, 'rgba(20,6,6,0.95)');
    },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 360 + rnd() * 200) { boneSpire(g, x, FB + 6, 260 + rnd() * 80, '#070202', rnd); chainDown(g, x + 120, 140 + rnd() * 100, 'rgba(10,3,3,0.95)'); } }
  });

  A('chainbridge', 'hell', 'The Hanging Bridge', 'A bridge of planks and chain over a drop with no bottom.', {
    sky: ['#06030a', '#1c0a1a', '#4a1418'], hazeCol: '#3a1018', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#4a3428', '#0a0604', { kind: 'planks', seam: 'rgba(8,4,2,0.7)' }), fogBand: ['#7a2a2a', 0.36], ambient: 'embersAsh', music: 'inferno', fg: 'chains',
    skyPaint(g, w, h, rnd) {
      const gr = g.createRadialGradient(w * 0.5, FB + 200, 20, w * 0.5, FB + 200, 500); gr.addColorStop(0, 'rgba(255,90,30,0.45)'); gr.addColorStop(1, 'rgba(255,90,30,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    },
    far(g, w, h, rnd) {
      for (let x = 0; x < w; x += 200 + rnd() * 120) { g.fillStyle = '#20080c'; g.beginPath(); g.moveTo(x - 50, FB + 30); g.lineTo(x - 20, 60 + rnd() * 120); g.lineTo(x + 30, FB + 30); g.fill(); }
      for (let x = 60; x < w; x += 240 + rnd() * 100) cage(g, x, 0, 60 + rnd() * 100, 0.6, 'rgba(40,10,14,0.95)', '#ff5a2a');
    },
    mid(g, w, h, rnd) {
      for (let x = 0; x < w; x += 280) { g.fillStyle = '#12060a'; g.fillRect(x, FB - 90, 14, 94); chainSag(g, x + 7, FB - 86, x + 287, FB - 86, 30, '#12060a'); }
    },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 420 + rnd() * 160) { g.fillStyle = '#050204'; g.fillRect(x, FB - 160, 26, 166); g.beginPath(); g.arc(x + 13, FB - 166, 16, 0, TAU); g.fill(); chainSag(g, x + 13, FB - 150, x + 200, FB - 100, 50, '#050204'); } }
  });

  A('ashchoir', 'hell', 'The Choir of Ash', 'Robed statues singing a hymn that never ends, under a snow of ash.', {
    sky: ['#121010', '#3a3634', '#7a726c'], hazeCol: '#6a625c', haze: [0.6, 0.34, 0.12],
    floor: floorOf('#5a5450', '#0c0b0a'), fogBand: ['#a09890', 0.48], ambient: 'ash', music: 'hall',
    skyPaint(g, w, h, rnd) { moon(g, w * 0.5, 110, 50, '#2a2624', '#8a2a2a', 240); clouds(g, w, 160, 12, '#4a4440', 0.5, rnd, 12); },
    far(g, w, h, rnd) { for (let x = -20; x < w + 40; x += 150) arch(g, x, FB - 40, 90, 170, 16, '#4a4440'); },
    mid(g, w, h, rnd) {
      for (let x = 30; x < w; x += 70 + rnd() * 30) robedFigure(g, x, FB - 4, 1 + rnd() * 0.3, '#221e1c');
      for (let x = 200; x < w; x += 460) candles(g, x, FB - 4, 4, '#221e1c', '#ff9a5a', rnd);
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 400 + rnd() * 200) {
        robedFigure(g, x + 40, FB + 6, 3.2, '#080707');
        column(g, x + 190, FB + 6, 300, 44, '#080707', rnd, null);
      }
    }
  });

  A('bonefield', 'hell', 'The Ossuary Fields', 'The bones of giants, half buried in a plain of grey dust.', {
    sky: ['#140a08', '#4a2a1e', '#a0745a'], hazeCol: '#8a6450', haze: [0.55, 0.32, 0.1],
    floor: floorOf('#6a5a4c', '#110c08', { kind: 'plain' }), fogBand: ['#c0a088', 0.46], ambient: 'ash', music: 'inferno', fg: 'bones',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.3, 140, 34, '#e8c8a0', '#c86a40', 240); clouds(g, w, 100, 10, '#2a1810', 0.5, rnd, 12); },
    far(g, w, h, rnd) { dunes(g, w, FB - 50, 40, '#6a4c3a', rnd, 360); for (let x = 30; x < w; x += 90 + rnd() * 60) boneSpire(g, x, FB - 40, 80 + rnd() * 80, '#7a6050', rnd); },
    mid(g, w, h, rnd) { ribcage(g, w * 0.5, FB - 2, 1.2, '#2a1e16'); for (let x = 40; x < w; x += 200 + rnd() * 100) if (Math.abs(x - w * 0.5) > 220) boneSpire(g, x, FB - 2, 160 + rnd() * 80, '#2a1e16', rnd); },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 200) {
        g.fillStyle = '#0a0705'; g.beginPath(); g.arc(x + 60, FB - 50, 60, 0, TAU); g.fill(); g.fillRect(x + 20, FB - 10, 80, 16);
        g.fillStyle = 'rgba(255,100,40,0.35)'; g.beginPath(); g.arc(x + 40, FB - 56, 12, 0, TAU); g.arc(x + 82, FB - 56, 12, 0, TAU); g.fill();
        boneSpire(g, x + 200, FB + 6, 300, '#0a0705', rnd);
      }
    }
  });

  A('shadowpit', 'hell', 'The Shadow Pits', 'Where the light goes to die. Something in the dark is always watching.', {
    sky: ['#030306', '#151428', '#3a3260'], hazeCol: '#3e3866', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#3a3448', '#050408'), fogBand: ['#6a62a0', 0.5], ambient: 'souls', music: 'inferno',
    skyPaint(g, w, h, rnd) {
      for (let i = 0; i < 26; i++) { const x = rnd() * w, y = 40 + rnd() * 240, s = 0.6 + rnd() * 0.8; g.fillStyle = rnd() < 0.5 ? 'rgba(255,40,60,0.7)' : 'rgba(200,180,255,0.5)'; g.beginPath(); g.ellipse(x - 6 * s, y, 3 * s, 1.6 * s, 0, 0, TAU); g.ellipse(x + 6 * s, y, 3 * s, 1.6 * s, 0, 0, TAU); g.fill(); }
    },
    far(g, w, h, rnd) { ridge(g, w, FB - 80, 160, 50, rnd, '#14121c', 0.8); },
    mid(g, w, h, rnd) {
      for (let x = 0; x < w; x += 260 + rnd() * 120) {
        g.fillStyle = '#0a0910'; g.beginPath(); g.moveTo(x - 60, FB + 4); g.lineTo(x - 30, FB - 160 - rnd() * 60); g.lineTo(x + 10, FB - 120); g.lineTo(x + 40, FB - 200 - rnd() * 40); g.lineTo(x + 80, FB + 4); g.fill();
      }
      for (let x = 120; x < w; x += 330) { const gr = g.createRadialGradient(x, FB, 4, x, FB, 90); gr.addColorStop(0, 'rgba(140,120,255,0.35)'); gr.addColorStop(1, 'rgba(140,120,255,0)'); g.fillStyle = gr; g.fillRect(x - 90, FB - 90, 180, 120); }
    },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 380 + rnd() * 200) { g.fillStyle = '#010102'; g.beginPath(); g.moveTo(x - 30, FB + 6); g.quadraticCurveTo(x + 10, FB - 200, x + 60, FB - 380); g.quadraticCurveTo(x + 40, FB - 160, x + 90, FB + 6); g.fill(); } }
  });

  A('cages', 'hell', 'The Pit of Cages', 'Hundreds of cages hanging over the fire. Not all of them are empty.', {
    sky: ['#0c0404', '#2e0c08', '#6a2010'], hazeCol: '#5a1c10', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#3e2a22', '#080404', { cracks: '#ff7a2a' }), fogBand: ['#904030', 0.4], ambient: 'embers', music: 'inferno', fg: 'chains',
    skyPaint(g, w, h, rnd) { const gr = g.createLinearGradient(0, FB - 200, 0, FB); gr.addColorStop(0, 'rgba(255,90,30,0)'); gr.addColorStop(1, 'rgba(255,90,30,0.45)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); },
    far(g, w, h, rnd) { for (let x = 20; x < w; x += 60 + rnd() * 50) cage(g, x, -10, 40 + rnd() * 140, 0.45, 'rgba(50,14,10,0.9)', null); },
    mid(g, w, h, rnd) {
      for (let x = 40; x < w; x += 150 + rnd() * 80) cage(g, x, -10, 60 + rnd() * 120, 0.9, '#160606', rnd() < 0.5 ? '#ff6a2a' : null);
      for (let x = 100; x < w; x += 360) { g.fillStyle = '#160606'; g.fillRect(x - 20, FB - 30, 40, 34); const gr = g.createRadialGradient(x, FB - 40, 4, x, FB - 40, 70); gr.addColorStop(0, 'rgba(255,140,40,0.6)'); gr.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = gr; g.fillRect(x - 70, FB - 110, 140, 110); }
    },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 380 + rnd() * 200) { cage(g, x, -10, 80 + rnd() * 60, 1.8, '#060202', null); g.fillStyle = '#060202'; g.fillRect(x + 160, FB - 140, 20, 146); } }
  });

  A('pikewall', 'hell', 'The Pike Wall', 'A wall of sharpened stakes around Vharzun\'s inner hell, its banners torn by a hot wind.', {
    sky: ['#1a0606', '#6a1410', '#c84a24'], hazeCol: '#9a3020', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#4a2e24', '#0c0605', { kind: 'plain' }), fogBand: ['#c06048', 0.4], ambient: 'ash', music: 'inferno', fg: 'spears',
    skyPaint(g, w, h, rnd) { sun(g, w * 0.66, 120, 46, '#2a0606', '#ff4a2a', 260); for (let i = 0; i < 14; i++) crow(g, rnd() * w, 60 + rnd() * 140, 0.8 + rnd() * 0.6, 'rgba(20,4,4,0.8)'); },
    far(g, w, h, rnd) { dunes(g, w, FB - 60, 40, '#5a1e16', rnd, 360); palisade(g, -20, w + 20, FB - 50, 50, '#4a1812', rnd); },
    mid(g, w, h, rnd) {
      palisade(g, -20, w + 20, FB - 2, 110, '#1e0a08', rnd);
      for (let x = 60; x < w; x += 240 + rnd() * 100) { g.fillStyle = '#1e0a08'; g.fillRect(x, FB - 200, 4, 100); banner(g, x + 4, FB - 200, 28, 70, '#5a0c0c', rnd, null); }
    },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 300 + rnd() * 200) { spears(g, x, FB + 6, 6, '#070202', rnd, 150); rubble(g, x + 100, FB + 6, 100, 22, '#070202', rnd); } }
  });

  A('lavariver', 'hell', 'The River of Fire', 'A river of molten stone between black glass spires.', {
    sky: ['#0e0404', '#3e0e06', '#a03410'], hazeCol: '#7a2410', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#2e2220', '#060303', { cracks: '#ffa040' }), fogBand: ['#c05a30', 0.4], ambient: 'embers', music: 'inferno',
    skyPaint(g, w, h, rnd) { clouds(g, w, 90, 16, '#200806', 0.8, rnd, 14); },
    far(g, w, h, rnd) {
      for (let x = 0; x < w; x += 120 + rnd() * 100) { g.fillStyle = '#2a0c0a'; tri(g, x - 30, FB - 30, x + (rnd() - 0.5) * 30, FB - 160 - rnd() * 120, x + 30, FB - 30); }
      lavaRiver(g, w, FB - 60, 60, rnd);
    },
    mid(g, w, h, rnd) { for (let x = 0; x < w; x += 200 + rnd() * 120) { g.fillStyle = '#100404'; tri(g, x - 40, FB + 4, x + (rnd() - 0.5) * 40, FB - 200 - rnd() * 100, x + 40, FB + 4); g.fillStyle = 'rgba(255,120,40,0.25)'; tri(g, x - 2, FB, x + 4, FB - 140, x + 10, FB); } },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 380 + rnd() * 200) { g.fillStyle = '#040101'; tri(g, x - 50, FB + 6, x + 10, FB - 340, x + 60, FB + 6); rubble(g, x + 90, FB + 6, 120, 26, '#040101', rnd); } }
  });

  A('harvest', 'hell', 'The Last Harvest', 'A field of dead wheat under a red sickle moon. The scarecrows turn to watch.', {
    sky: ['#120606', '#4a1612', '#a04a2a'], hazeCol: '#7a3a26', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#5a3e2a', '#0e0806', { kind: 'plain' }), fogBand: ['#b0684a', 0.42], ambient: 'ash', music: 'inferno', fg: 'grass',
    skyPaint(g, w, h, rnd) {
      moon(g, w * 0.4, 110, 46, '#e04030', '#ff5a3a', 240);
      g.fillStyle = '#4a1612'; g.beginPath(); g.arc(w * 0.4 + 18, 100, 44, 0, TAU); g.fill();
      for (let i = 0; i < 10; i++) crow(g, rnd() * w, 50 + rnd() * 120, 0.8 + rnd() * 0.5, 'rgba(20,4,4,0.8)');
    },
    far(g, w, h, rnd) { dunes(g, w, FB - 50, 40, '#5a2a1c', rnd, 380); wheat(g, w, FB - 30, 30, '#4a2418', rnd, 300); },
    mid(g, w, h, rnd) { wheat(g, w, FB - 2, 60, '#241008', rnd, 360); for (let x = 120; x < w; x += 360 + rnd() * 200) scarecrow(g, x, FB - 2, 1, '#241008'); },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 420 + rnd() * 200) { scarecrow(g, x + 40, FB + 6, 2.2, '#080303'); deadTree(g, x + 220, FB + 6, 260, '#080303', rnd, null); } }
  });

  A('ossuary', 'hell', 'The Hall of Skulls', 'Every wall is built of the dead. Candles burn in their eyes.', {
    sky: ['#080606', '#201816', '#4a3a30'], hazeCol: '#4a3a30', haze: [0.5, 0.3, 0.1],
    floor: floorOf('#4a3e34', '#090706', { seam: 'rgba(8,6,4,0.6)' }), fogBand: ['#806a58', 0.4], ambient: 'dust', music: 'hall', fg: 'bones',
    skyPaint(g, w, h, rnd) { skullWall(g, -20, w + 20, FB, FB, '#2e261f', '#1c1612', 'rgba(200,180,150,0.13)', rnd); },
    far(g, w, h, rnd) { for (let x = -20; x < w + 40; x += 180) arch(g, x, FB - 30, 110, 150, 18, '#3a2e26'); },
    mid(g, w, h, rnd) { for (let x = 0; x < w; x += 300 + rnd() * 100) { skullWall(g, x, x + 120, FB - 2, 160, '#1a1410', '#0a0807', 'rgba(200,180,150,0.4)', rnd); candles(g, x + 150, FB - 4, 6, '#1a1410', '#ffb060', rnd); } },
    near(g, w, h, rnd) { for (let x = 0; x < w; x += 420 + rnd() * 160) { column(g, x, FB + 6, 380, 60, '#060404', rnd, null); g.fillStyle = '#060404'; for (let k = 0; k < 4; k++) skull(g, x + 100 + k * 26, FB - 8, 1, '#060404', 'rgba(255,140,60,0.4)'); } }
  });

  /* ============================== THE DOJO ============================== */

  A('dojo', 'dojo', 'The Masters\' Dojo', 'Polished boards, paper walls, and two masters who have never lost here.', {
    sky: ['#1a120c', '#3a2618', '#6a4a30'], hazeCol: '#6a4a30', haze: [0.3, 0.2, 0.06],
    floor: floorOf('#8a6440', '#1c120a', { kind: 'planks', seam: 'rgba(30,18,8,0.55)', glint: 'rgba(255,220,160,0.08)' }), fogBand: ['#c89a6a', 0.3], ambient: 'dust', music: 'shrine',
    skyPaint(g, w, h, rnd) { for (let x = 0; x < w; x += 120) shoji(g, x + 6, 70, 108, FB - 80, '#2a1a10', 'rgba(255,224,170,0.55)'); },
    far(g, w, h, rnd) {
      g.fillStyle = '#2a1a10'; g.fillRect(-20, 40, w + 40, 30);
      for (let x = 0; x < w; x += 240) g.fillRect(x - 8, 40, 16, FB);
      for (let x = 120; x < w; x += 480) { g.fillStyle = 'rgba(240,226,200,0.85)'; g.fillRect(x - 24, 90, 48, 150); g.fillStyle = '#1a100a'; for (let k = 0; k < 4; k++) g.fillRect(x - 8 + (k % 2) * 4, 110 + k * 30, 14, 18); }
    },
    mid(g, w, h, rnd) {
      for (let x = 60; x < w; x += 340 + rnd() * 100) weaponRack(g, x, FB - 2, 1, '#160d07', rnd);
      for (let x = 260; x < w; x += 640) { g.fillStyle = '#160d07'; g.beginPath(); g.ellipse(x, FB - 50, 40, 44, 0, 0, TAU); g.fill(); g.fillRect(x - 30, FB - 10, 8, 14); g.fillRect(x + 22, FB - 10, 8, 14); g.fillStyle = 'rgba(232,200,150,0.25)'; g.beginPath(); g.ellipse(x - 30, FB - 50, 8, 34, 0, 0, TAU); g.fill(); }
    },
    near(g, w, h, rnd) {
      for (let x = 0; x < w; x += 420 + rnd() * 120) { g.fillStyle = '#090503'; g.fillRect(x, -10, 44, FB + 20); g.fillRect(x - 80, -10, 210, 40); lanternString(g, x + 60, x + 120, 30, 6, 2, '#090503', '#ffb060'); }
    }
  });

  Object.assign(S.ARENAS, ADD);
  S.WORLD = Object.keys(ADD);
})();
