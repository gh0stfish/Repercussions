/* REPERCUSSION — stages: cinematic layered environments.
 *
 * Every arena is painted procedurally (no image files) into a few parallax
 * layers, each cached once per arena and screen size:
 *   sky    gradient, moon / sun, cloud banks (barely moves)
 *   far    mountains, distant skylines (slow)
 *   mid    the location's architecture (medium)
 *   near   large silhouettes at the sides, framing the fight (fast)
 *   fg     sparse debris in front of the fighters, bottom edge only
 * Atmospheric haze is baked into each layer (far = most), and a pale fog
 * band always sits behind the fighters' bodies so the dark silhouettes and
 * their wind-ups read against any backdrop. High-contrast detail is kept to
 * the sides and the top; the centre of the stage stays calm.
 *
 * Coordinates are logical stage units (the renderer's 540-high stage):
 * the floor starts at FLOOR_BACK (372).
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const FB = 372; // FLOOR_BACK
  const TAU = Math.PI * 2;

  /* ------------------------------------------------------------------
   * Painting toolkit
   * ------------------------------------------------------------------ */
  function rngOf(seed) { return REP.U.mulberry32(seed); }
  function seedOf(id, li) { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h ^ (li * 131)) >>> 0; }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function vgrad(g, y0, y1, stops) {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    for (const [t, c] of stops) gr.addColorStop(t, c);
    return gr;
  }

  /** Jagged ridge line (mountains, rubble heaps) filled down past the floor. */
  function ridge(g, w, base, amp, step, rnd, col, sharp) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(-20, FB + 30);
    let y = base - amp * 0.5;
    for (let x = -20; x <= w + step; x += step * (0.6 + rnd() * 0.8)) {
      const peak = rnd() < (sharp || 0.35);
      y = base - amp * (peak ? 0.75 + rnd() * 0.35 : 0.15 + rnd() * 0.55);
      g.lineTo(x, y);
    }
    g.lineTo(w + 40, FB + 30); g.closePath(); g.fill();
  }

  /** Soft horizontal fog: a band brightest at `mid`. */
  function fog(g, w, y0, mid, y1, col, a) {
    g.fillStyle = vgrad(g, y0, y1, [[0, rgba(col, 0)], [(mid - y0) / (y1 - y0), rgba(col, a)], [1, rgba(col, 0)]]);
    g.fillRect(0, y0, w, y1 - y0);
  }

  function moon(g, x, y, r, col, glow, glowR) {
    const gr = g.createRadialGradient(x, y, r * 0.6, x, y, glowR);
    gr.addColorStop(0, rgba(glow, 0.55)); gr.addColorStop(0.4, rgba(glow, 0.16)); gr.addColorStop(1, rgba(glow, 0));
    g.fillStyle = gr; g.fillRect(x - glowR, y - glowR, glowR * 2, glowR * 2);
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }

  /** Long soft cloud banks. */
  function clouds(g, w, y, n, col, a, rnd, h) {
    for (let i = 0; i < n; i++) {
      const cx = rnd() * w, cw = 120 + rnd() * 260, ch = (h || 14) * (0.6 + rnd() * 0.8);
      g.fillStyle = rgba(col, a * (0.5 + rnd() * 0.5));
      g.beginPath(); g.ellipse(cx, y + (rnd() - 0.5) * 50, cw, ch, 0, 0, TAU); g.fill();
    }
  }

  /** Gothic spire tower. */
  function tower(g, x, base, w, h, col, rnd, opt) {
    opt = opt || {};
    g.fillStyle = col;
    g.fillRect(x - w / 2, base - h, w, h + 4);
    // battlement or spire
    if (opt.spire !== false) {
      g.beginPath(); g.moveTo(x - w * 0.62, base - h); g.lineTo(x, base - h - w * (1.4 + rnd() * 1.2)); g.lineTo(x + w * 0.62, base - h); g.closePath(); g.fill();
    } else {
      for (let i = 0; i < 3; i++) g.fillRect(x - w / 2 + i * w * 0.4, base - h - w * 0.25, w * 0.2, w * 0.25);
    }
    if (opt.broken) {
      g.save(); g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.moveTo(x - w, base - h - 10); g.lineTo(x + w * 0.2, base - h + w * 0.8); g.lineTo(x + w, base - h - w * 3); g.closePath(); g.fill();
      g.restore();
    }
    if (opt.win) {
      g.fillStyle = opt.win;
      for (let i = 0; i < 3; i++) if (rnd() < 0.55) g.fillRect(x - 1.5, base - h * (0.3 + i * 0.22), 3, 7);
    }
  }

  /** A gothic citadel: a central keep, flanking spires, a curtain wall. */
  function citadel(g, cx, base, sc, col, rnd, win) {
    g.fillStyle = col;
    g.fillRect(cx - 170 * sc, base - 60 * sc, 340 * sc, 64 * sc);
    for (let i = -3; i <= 3; i++) {
      const h = (150 - Math.abs(i) * 26 + rnd() * 30) * sc;
      tower(g, cx + i * 48 * sc, base - 40 * sc, (16 + (i === 0 ? 14 : rnd() * 6)) * sc, h, col, rnd, { win, broken: rnd() < 0.25 });
    }
    // great hall roof
    g.beginPath(); g.moveTo(cx - 70 * sc, base - 100 * sc); g.lineTo(cx, base - 170 * sc); g.lineTo(cx + 70 * sc, base - 100 * sc); g.closePath(); g.fill();
    g.fillRect(cx - 70 * sc, base - 100 * sc, 140 * sc, 60 * sc);
    // rose window
    if (win) { g.fillStyle = win; g.beginPath(); g.arc(cx, base - 118 * sc, 9 * sc, 0, TAU); g.fill(); }
  }

  /** A broken column (jagged top) with a capital band. */
  function column(g, x, base, h, w, col, rnd, light) {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x - w / 2, base + 4); g.lineTo(x - w / 2, base - h);
    const steps = 4;
    for (let i = 1; i <= steps; i++) g.lineTo(x - w / 2 + w * i / steps, base - h - (i % 2 ? rnd() * w * 0.9 : rnd() * w * 0.2));
    g.lineTo(x + w / 2, base + 4); g.closePath(); g.fill();
    g.fillRect(x - w * 0.65, base - 10, w * 1.3, 14);
    if (light) { g.fillStyle = light; g.fillRect(x - w / 2 + 2, base - h + 6, Math.max(1.5, w * 0.1), h - 12); }
  }

  /** Pointed gothic arch (a doorway of the ruin). */
  function arch(g, x, base, w, h, th, col) {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x - w / 2 - th, base + 4); g.lineTo(x - w / 2 - th, base - h);
    g.quadraticCurveTo(x - w / 2 - th, base - h - w * 0.75, x, base - h - w * 0.95 - th);
    g.quadraticCurveTo(x + w / 2 + th, base - h - w * 0.75, x + w / 2 + th, base - h);
    g.lineTo(x + w / 2 + th, base + 4); g.lineTo(x + w / 2, base + 4); g.lineTo(x + w / 2, base - h);
    g.quadraticCurveTo(x + w / 2, base - h - w * 0.62, x, base - h - w * 0.82);
    g.quadraticCurveTo(x - w / 2, base - h - w * 0.62, x - w / 2, base - h);
    g.lineTo(x - w / 2, base + 4); g.closePath(); g.fill();
  }

  /** Hanging banner, optionally torn. */
  function banner(g, x, top, w, h, col, rnd, emblem) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x, top); g.lineTo(x + w, top);
    g.lineTo(x + w, top + h * (0.8 + rnd() * 0.2));
    g.lineTo(x + w * 0.72, top + h * (0.65 + rnd() * 0.2));
    g.lineTo(x + w * 0.5, top + h * (0.95 + rnd() * 0.1));
    g.lineTo(x + w * 0.25, top + h * (0.7 + rnd() * 0.25));
    g.lineTo(x, top + h * (0.85 + rnd() * 0.15)); g.closePath(); g.fill();
    g.fillRect(x - 4, top - 3, w + 8, 4);
    if (emblem) { g.strokeStyle = emblem; g.lineWidth = 1.5; g.beginPath(); g.arc(x + w / 2, top + h * 0.32, w * 0.22, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(x + w / 2, top + h * 0.18); g.lineTo(x + w / 2, top + h * 0.48); g.stroke(); }
  }

  function torii(g, x, base, s, col) {
    g.fillStyle = col;
    g.fillRect(x - 46 * s, base - 120 * s, 9 * s, 124 * s); g.fillRect(x + 37 * s, base - 120 * s, 9 * s, 124 * s);
    g.beginPath(); g.moveTo(x - 70 * s, base - 128 * s); g.quadraticCurveTo(x, base - 120 * s, x + 70 * s, base - 128 * s);
    g.lineTo(x + 74 * s, base - 140 * s); g.quadraticCurveTo(x, base - 130 * s, x - 74 * s, base - 140 * s); g.closePath(); g.fill();
    g.fillRect(x - 56 * s, base - 106 * s, 112 * s, 6 * s);
    g.fillRect(x - 3 * s, base - 124 * s, 6 * s, 20 * s);
  }

  function pagoda(g, x, base, s, tiers, col, rnd, glow) {
    g.fillStyle = col;
    let y = base, w = 60 * s;
    g.fillRect(x - w * 0.6, y - 26 * s, w * 1.2, 30 * s);
    for (let i = 0; i < tiers; i++) {
      y -= 26 * s;
      const rw = w * (1.25 - i * 0.12);
      g.beginPath(); g.moveTo(x - rw, y + 4 * s); g.quadraticCurveTo(x - rw * 0.6, y - 2 * s, x - rw * 0.45, y - 10 * s);
      g.lineTo(x + rw * 0.45, y - 10 * s); g.quadraticCurveTo(x + rw * 0.6, y - 2 * s, x + rw, y + 4 * s); g.closePath(); g.fill();
      g.fillRect(x - rw * 0.42, y - 30 * s, rw * 0.84, 22 * s);
      if (glow && rnd() < 0.7) { g.fillStyle = glow; g.fillRect(x - 3 * s, y - 24 * s, 6 * s, 9 * s); g.fillStyle = col; }
      y -= 8 * s; w *= 0.84;
    }
    g.fillRect(x - 1.5 * s, y - 40 * s, 3 * s, 40 * s);
  }

  /** Bare twisted tree, optionally with a few blood-red leaves. */
  function deadTree(g, x, base, h, col, rnd, leaf) {
    g.strokeStyle = col; g.lineCap = 'round';
    const branch = (x0, y0, len, ang, w, depth) => {
      const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(ang + 0.3) * len * 0.5, y0 + Math.sin(ang + 0.3) * len * 0.5, x1, y1); g.stroke();
      if (depth <= 0) {
        if (leaf && rnd() < 0.6) { g.fillStyle = leaf; g.beginPath(); g.ellipse(x1, y1, 6 + rnd() * 6, 3 + rnd() * 3, rnd() * 3, 0, TAU); g.fill(); }
        return;
      }
      branch(x1, y1, len * 0.72, ang - 0.35 - rnd() * 0.3, w * 0.68, depth - 1);
      branch(x1, y1, len * 0.7, ang + 0.3 + rnd() * 0.35, w * 0.62, depth - 1);
    };
    branch(x, base + 2, h * 0.42, -Math.PI / 2 + (rnd() - 0.5) * 0.3, h * 0.07, 4);
  }

  function smoke(g, x, base, h, col, a, rnd) {
    for (let i = 0; i < 14; i++) {
      const u = i / 13;
      g.fillStyle = rgba(col, a * (1 - u * 0.7));
      g.beginPath(); g.ellipse(x + Math.sin(u * 4 + rnd()) * 18 * u + u * 40, base - h * u, 16 + u * 50, 12 + u * 30, 0, 0, TAU); g.fill();
    }
  }

  /** Broken wall segment with a breach and crenellations. */
  function wall(g, x, base, w, h, col, rnd) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x, base + 4); g.lineTo(x, base - h);
    for (let cx = x; cx < x + w; cx += 14) { g.lineTo(cx, base - h); g.lineTo(cx, base - h - 8); g.lineTo(cx + 7, base - h - 8); g.lineTo(cx + 7, base - h); }
    g.lineTo(x + w, base - h); g.lineTo(x + w, base + 4); g.closePath(); g.fill();
    // breach
    g.save(); g.globalCompositeOperation = 'destination-out';
    const bx = x + w * (0.3 + rnd() * 0.4);
    g.beginPath(); g.moveTo(bx - 20, base - h - 10); g.lineTo(bx - 8, base - h * 0.35); g.lineTo(bx + 4, base - h * 0.45); g.lineTo(bx + 26, base - h - 10); g.closePath(); g.fill();
    g.restore();
  }

  /** Spears and broken polearms planted in the ground. */
  function spears(g, x, base, n, col, rnd, len) {
    g.strokeStyle = col; g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (rnd() - 0.5) * 0.9, L = (len || 70) * (0.6 + rnd() * 0.6);
      const sx = x + i * (12 + rnd() * 14), ex = sx + Math.cos(a) * L, ey = base + Math.sin(a) * L;
      g.lineWidth = 2.2; g.beginPath(); g.moveTo(sx, base + 2); g.lineTo(ex, ey); g.stroke();
      if (rnd() < 0.7) { g.beginPath(); g.moveTo(ex + Math.cos(a) * 10, ey + Math.sin(a) * 10); g.lineTo(ex - Math.sin(a) * 3, ey + Math.cos(a) * 3); g.lineTo(ex + Math.sin(a) * 3, ey - Math.cos(a) * 3); g.closePath(); g.fill(); }
    }
  }

  function rubble(g, x, base, w, h, col, rnd) {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x, base + 4);
    for (let i = 0; i <= 8; i++) g.lineTo(x + w * i / 8, base - h * Math.sin(Math.PI * i / 8) * (0.5 + rnd() * 0.6));
    g.lineTo(x + w, base + 4); g.closePath(); g.fill();
    for (let i = 0; i < 4; i++) { const bx = x + rnd() * w, bs = 4 + rnd() * 10; g.fillRect(bx, base - bs * 0.8, bs * 1.4, bs); }
  }

  /** Steep tiled roofs of a medieval town. */
  function rooftops(g, w, base, hMin, hMax, col, rnd, win) {
    let x = -30;
    while (x < w + 30) {
      const bw = 50 + rnd() * 70, bh = hMin + rnd() * (hMax - hMin), rh = 20 + rnd() * 34;
      g.fillStyle = col;
      g.fillRect(x, base - bh, bw, bh + 6);
      g.beginPath(); g.moveTo(x - 6, base - bh); g.lineTo(x + bw * (0.3 + rnd() * 0.4), base - bh - rh); g.lineTo(x + bw + 6, base - bh); g.closePath(); g.fill();
      if (rnd() < 0.45) g.fillRect(x + bw * 0.7, base - bh - rh * 0.8, 7, rh * 0.8);
      if (rnd() < 0.18) tower(g, x + bw / 2, base - bh, 14, 40 + rnd() * 50, col, rnd, { win });
      if (win) {
        g.fillStyle = win;
        for (let wy = base - bh + 10; wy < base - 12; wy += 15) for (let wx = x + 7; wx < x + bw - 9; wx += 13) if (rnd() < 0.07) g.fillRect(wx, wy, 4, 6);
      }
      x += bw + rnd() * 10;
    }
  }

  /** Floating trophy weapon (vault). */
  function trophy(g, x, y, k, col, glow, rnd) {
    if (glow) {
      const gr = g.createRadialGradient(x, y, 2, x, y, 40);
      gr.addColorStop(0, rgba(glow, 0.35)); gr.addColorStop(1, rgba(glow, 0));
      g.fillStyle = gr; g.fillRect(x - 40, y - 40, 80, 80);
    }
    g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 0.6);
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 3;
    if (k === 0) { g.fillRect(-1.5, -34, 3, 60); g.fillRect(-9, 14, 18, 3); g.beginPath(); g.moveTo(-3, -34); g.lineTo(0, -44); g.lineTo(3, -34); g.fill(); }
    else if (k === 1) { g.fillRect(-1.5, -30, 3, 64); g.beginPath(); g.moveTo(1, -28); g.quadraticCurveTo(22, -26, 18, -6); g.quadraticCurveTo(14, -18, 1, -16); g.fill(); }
    else { g.beginPath(); g.arc(0, -4, 16, Math.PI * 0.15, Math.PI * 1.7); g.stroke(); g.fillRect(-1.5, 10, 3, 26); }
    g.restore();
  }

  /** Chain hanging from the top of the frame. */
  function chainDown(g, x, len, col) {
    g.strokeStyle = col; g.lineWidth = 2;
    for (let y = -4; y < len; y += 9) { g.beginPath(); g.ellipse(x, y, 2.6, 4.6, 0, 0, TAU); g.stroke(); }
  }

  /** Bake atmospheric haze into whatever was drawn on this layer. */
  function haze(g, w, h, col, a) {
    if (!a) return;
    g.save(); g.globalCompositeOperation = 'source-atop';
    g.fillStyle = rgba(col, a); g.fillRect(0, 0, w, h);
    g.restore();
  }

  /* ------------------------------------------------------------------
   * The arenas
   * Each: name, palette, floor, ambient, music, and layer painters.
   *   sky(g, w, h, rnd)                 opaque backdrop
   *   far/mid/near(g, w, h, rnd)        transparent layers (parallax)
   *   fgItems                            [{x (world), kind}] foreground debris
   * haze: [far, mid, near] alpha of the haze colour baked into each layer.
   * ------------------------------------------------------------------ */
  const ARENAS = {
    hall: {
      id: 'hall', name: 'The Crimson Citadel', story: 'Where the champions are summoned. A blood moon over a gutted castle.',
      sky: ['#1a0b10', '#4a1d27', '#8a5560'], hazeCol: '#7a5560', haze: [0.5, 0.3, 0.12],
      floor: { top: '#5a4247', bottom: '#120b0d', seam: 'rgba(20,8,10,0.5)', glint: 'rgba(255,120,120,0.05)' },
      fogBand: ['#b08a92', 0.42], ambient: 'embers', music: 'hall',
      skyPaint(g, w, h, rnd) {
        moon(g, w * 0.5, 120, 74, '#c22a35', '#ff5a5a', 260);
        g.fillStyle = 'rgba(80,10,18,0.35)'; g.beginPath(); g.arc(w * 0.5 + 22, 108, 64, 0, TAU); g.fill();
        clouds(g, w, 170, 10, '#2a0d14', 0.55, rnd, 10);
        clouds(g, w, 90, 6, '#3a1520', 0.35, rnd, 8);
      },
      far(g, w, h, rnd) {
        ridge(g, w, FB - 60, 90, 60, rnd, '#3a2329', 0.3);
        citadel(g, w * 0.5, FB - 40, 1.25, '#2a171c', rnd, 'rgba(255,90,90,0.55)');
      },
      mid(g, w, h, rnd) {
        for (let x = 30; x < w; x += 170 + rnd() * 70) {
          if (rnd() < 0.5) arch(g, x, FB - 2, 70, 140 + rnd() * 40, 14, '#1d1014');
          else column(g, x, FB - 2, 120 + rnd() * 110, 26, '#1d1014', rnd);
          if (rnd() < 0.55) banner(g, x + 22, 70 + rnd() * 50, 30, 120 + rnd() * 50, '#5c0d18', rnd, 'rgba(232,194,106,0.35)');
        }
      },
      near(g, w, h, rnd) {
        for (let x = -20; x < w; x += 360 + rnd() * 200) {
          column(g, x, FB + 6, 260 + rnd() * 80, 46, '#0d0709', rnd, 'rgba(255,80,90,0.18)');
          rubble(g, x + 40, FB + 6, 90, 26, '#0d0709', rnd);
        }
      },
      fg: 'rubble'
    },

    rooftop: {
      id: 'rooftop', name: 'Bloodline Rooftops', story: 'A rain-black town of steep roofs, high above the alleys.',
      sky: ['#0d1118', '#2b3442', '#5d6774'], hazeCol: '#5a6472', haze: [0.55, 0.32, 0.12],
      floor: { top: '#4b4f57', bottom: '#0d0e11', seam: 'rgba(10,10,14,0.55)', glint: 'rgba(180,200,230,0.07)', tiles: true },
      fogBand: ['#8d97a5', 0.38], ambient: 'rain', music: 'rooftop',
      skyPaint(g, w, h, rnd) {
        moon(g, w * 0.72, 96, 40, '#dfe4ea', '#b9c7da', 180);
        clouds(g, w, 120, 14, '#1b222c', 0.7, rnd, 12);
        clouds(g, w, 200, 8, '#3c4654', 0.35, rnd, 10);
      },
      far(g, w, h, rnd) {
        rooftops(g, w, FB - 30, 60, 150, '#263039', rnd, 'rgba(255,190,110,0.5)');
        for (let i = 0; i < 4; i++) tower(g, rnd() * w, FB - 80, 18, 120 + rnd() * 80, '#263039', rnd, { win: 'rgba(255,190,110,0.5)' });
      },
      mid(g, w, h, rnd) {
        rooftops(g, w, FB - 4, 30, 90, '#151a20', rnd, 'rgba(255,170,90,0.6)');
      },
      near(g, w, h, rnd) {
        for (let x = 0; x < w; x += 420 + rnd() * 180) {
          // a chimney stack and a crouching gargoyle on the ridge
          g.fillStyle = '#07090b';
          g.fillRect(x, FB - 150, 34, 156); g.fillRect(x - 6, FB - 158, 46, 10);
          g.beginPath(); g.moveTo(x + 60, FB + 6); g.lineTo(x + 60, FB - 40); g.lineTo(x + 70, FB - 62); g.lineTo(x + 84, FB - 58); g.lineTo(x + 92, FB - 74); g.lineTo(x + 96, FB - 50); g.lineTo(x + 104, FB - 40); g.lineTo(x + 104, FB + 6); g.closePath(); g.fill();
        }
      },
      fg: 'tiles'
    },

    shrine: {
      id: 'shrine', name: 'Ashen Shrine', story: 'A mountain shrine above the clouds, its gates scorched grey.',
      sky: ['#2d2a2c', '#77706c', '#b4aba2'], hazeCol: '#a39a92', haze: [0.6, 0.36, 0.12],
      floor: { top: '#7b736c', bottom: '#1b1816', seam: 'rgba(30,26,24,0.4)', glint: 'rgba(255,240,220,0.04)' },
      fogBand: ['#cfc6bc', 0.45], ambient: 'petals', music: 'shrine',
      skyPaint(g, w, h, rnd) {
        moon(g, w * 0.28, 96, 34, '#f1e9de', '#fff1df', 150);
        clouds(g, w, 230, 12, '#d8cec4', 0.5, rnd, 16);
      },
      far(g, w, h, rnd) {
        ridge(g, w, FB - 110, 170, 70, rnd, '#5d5652', 0.45);
        fog(g, w, FB - 140, FB - 90, FB, '#d1c8be', 0.55);
        ridge(g, w, FB - 50, 110, 50, rnd, '#4a4441', 0.4);
      },
      mid(g, w, h, rnd) {
        for (let x = 60; x < w; x += 300 + rnd() * 160) {
          if (rnd() < 0.5) pagoda(g, x, FB - 2, 0.9 + rnd() * 0.3, 3 + (rnd() * 2 | 0), '#25201e', rnd, 'rgba(255,160,90,0.55)');
          else torii(g, x, FB - 2, 1.05, '#4a1416');
        }
      },
      near(g, w, h, rnd) {
        for (let x = 0; x < w; x += 380 + rnd() * 220) {
          deadTree(g, x, FB + 6, 240 + rnd() * 80, '#100d0c', rnd, 'rgba(150,24,32,0.85)');
          // stone lantern
          g.fillStyle = '#100d0c'; const lx = x + 120;
          g.fillRect(lx - 6, FB - 48, 12, 54); g.fillRect(lx - 16, FB - 62, 32, 14);
          g.beginPath(); g.moveTo(lx - 22, FB - 62); g.lineTo(lx, FB - 80); g.lineTo(lx + 22, FB - 62); g.closePath(); g.fill();
          g.fillStyle = 'rgba(255,170,90,0.6)'; g.fillRect(lx - 5, FB - 59, 10, 8);
        }
      },
      fg: 'stones'
    },

    pass: {
      id: 'pass', name: 'Temple of the Broken Pass', story: 'A ruined temple guarding the only road through the peaks.',
      sky: ['#3b3e46', '#8a8c90', '#c9c2b4'], hazeCol: '#b3ada3', haze: [0.62, 0.38, 0.12],
      floor: { top: '#857d71', bottom: '#1d1a17', seam: 'rgba(35,30,26,0.45)', glint: 'rgba(255,245,230,0.04)' },
      fogBand: ['#d8d1c4', 0.46], ambient: 'ash', music: 'pass',
      skyPaint(g, w, h, rnd) {
        // a low winter sun through the haze
        moon(g, w * 0.62, 150, 28, '#f6efe0', '#fff6e2', 220);
        clouds(g, w, 120, 10, '#6c6e74', 0.45, rnd, 14);
        clouds(g, w, 250, 10, '#e3dccf', 0.4, rnd, 14);
      },
      far(g, w, h, rnd) {
        ridge(g, w, FB - 140, 210, 80, rnd, '#6b6c70', 0.55);
        fog(g, w, FB - 170, FB - 110, FB, '#d6d0c6', 0.6);
        ridge(g, w, FB - 60, 120, 55, rnd, '#545350', 0.45);
      },
      mid(g, w, h, rnd) {
        // the temple: a stepped plinth, a broken colonnade and a split pediment
        const cx = w * 0.5;
        g.fillStyle = '#2e2c29';
        for (let i = 0; i < 4; i++) g.fillRect(cx - 230 + i * 18, FB - 10 - i * 10, 460 - i * 36, 12);
        for (let i = 0; i < 7; i++) column(g, cx - 160 + i * 53, FB - 48, 150 - (i === 2 || i === 5 ? 70 + rnd() * 40 : rnd() * 15), 22, '#2e2c29', rnd);
        g.beginPath(); g.moveTo(cx - 200, FB - 200); g.lineTo(cx - 40, FB - 258); g.lineTo(cx - 10, FB - 230); g.lineTo(cx - 30, FB - 200); g.closePath(); g.fill();
        g.fillRect(cx - 200, FB - 206, 170, 10);
        for (let x = 40; x < w; x += 260 + rnd() * 200) if (Math.abs(x - cx) > 280) column(g, x, FB - 2, 80 + rnd() * 90, 20, '#2e2c29', rnd);
      },
      near(g, w, h, rnd) {
        for (let x = 0; x < w; x += 420 + rnd() * 200) {
          // a fallen statue's head and its shoulder
          g.fillStyle = '#121110';
          g.beginPath(); g.ellipse(x + 40, FB - 30, 52, 40, -0.2, 0, TAU); g.fill();
          g.beginPath(); g.moveTo(x - 30, FB + 6); g.lineTo(x - 10, FB - 40); g.lineTo(x + 20, FB - 10); g.lineTo(x + 90, FB + 6); g.closePath(); g.fill();
          g.fillStyle = 'rgba(200,190,175,0.25)'; g.fillRect(x + 54, FB - 44, 14, 3); // a carved eye
          rubble(g, x + 120, FB + 6, 110, 30, '#121110', rnd);
        }
      },
      fg: 'stones'
    },

    fortress: {
      id: 'fortress', name: 'The Fallen Bastion', story: 'The siege is over. Smoke still rises from the breach.',
      sky: ['#1c1514', '#5a3a2c', '#a8704a'], hazeCol: '#8a6550', haze: [0.55, 0.32, 0.12],
      floor: { top: '#6a5546', bottom: '#150f0c', seam: 'rgba(30,20,14,0.5)', glint: 'rgba(255,160,90,0.05)' },
      fogBand: ['#b98d70', 0.4], ambient: 'embersAsh', music: 'fortress',
      skyPaint(g, w, h, rnd) {
        const gr = g.createRadialGradient(w * 0.4, FB, 20, w * 0.4, FB, 520);
        gr.addColorStop(0, 'rgba(255,140,60,0.4)'); gr.addColorStop(1, 'rgba(255,140,60,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        clouds(g, w, 110, 14, '#2a1d18', 0.65, rnd, 14);
      },
      far(g, w, h, rnd) {
        ridge(g, w, FB - 50, 80, 70, rnd, '#45322a', 0.3);
        for (let x = 0; x < w; x += 300) wall(g, x, FB - 40, 260, 90 + rnd() * 30, '#3a2a23', rnd);
        for (let i = 0; i < 5; i++) tower(g, 80 + i * (w - 160) / 4, FB - 60, 30, 140 + rnd() * 60, '#3a2a23', rnd, { spire: false, broken: rnd() < 0.6 });
        for (let i = 0; i < 4; i++) smoke(g, rnd() * w, FB - 100, 260, '#241a16', 0.35, rnd);
      },
      mid(g, w, h, rnd) {
        for (let x = 0; x < w; x += 340 + rnd() * 160) {
          wall(g, x, FB - 2, 180, 70 + rnd() * 40, '#1f1612', rnd);
          if (rnd() < 0.6) banner(g, x + 60, FB - 160, 26, 90, '#6a2014', rnd, 'rgba(232,194,106,0.3)');
          if (rnd() < 0.5) {
            // a siege tower, half burned
            g.fillStyle = '#1f1612'; g.fillRect(x + 220, FB - 190, 50, 192);
            g.strokeStyle = '#1f1612'; g.lineWidth = 4;
            for (let y = FB - 180; y < FB; y += 30) { g.beginPath(); g.moveTo(x + 210, y); g.lineTo(x + 280, y + 24); g.stroke(); }
          }
        }
      },
      near(g, w, h, rnd) {
        for (let x = 0; x < w; x += 300 + rnd() * 200) {
          spears(g, x, FB + 6, 5 + (rnd() * 4 | 0), '#0c0807', rnd, 80);
          rubble(g, x + 110, FB + 6, 100, 24, '#0c0807', rnd);
          // an abandoned shield
          g.fillStyle = '#0c0807'; g.beginPath(); g.ellipse(x + 200, FB - 8, 18, 22, 0.5, 0, TAU); g.fill();
        }
      },
      fg: 'spears'
    },

    vault: {
      id: 'vault', name: 'The Collector\'s Vault', story: 'Vharzun\'s reliquary: every weapon he has ever taken, hanging in the dark.',
      sky: ['#07050a', '#1d1224', '#3d2846'], hazeCol: '#4a3356', haze: [0.5, 0.3, 0.1],
      floor: { top: '#3a2e40', bottom: '#07060a', seam: 'rgba(5,3,8,0.55)', glint: 'rgba(200,120,255,0.06)', runes: true },
      fogBand: ['#7a5a8a', 0.4], ambient: 'motes', music: 'vault', boss: true,
      skyPaint(g, w, h, rnd) {
        // a sickly eclipse at the heart of the vault
        moon(g, w * 0.5, 130, 60, '#0b060d', '#b0306a', 280);
        g.strokeStyle = 'rgba(255,60,110,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(w * 0.5, 130, 61, 0, TAU); g.stroke();
      },
      far(g, w, h, rnd) {
        // receding vaulted arches
        for (let i = 0; i < 3; i++) {
          const sc = 0.55 + i * 0.25, col = ['#2a1d31', '#22172a', '#1b1222'][i];
          for (let x = -40; x < w + 60; x += 150 * sc) arch(g, x, FB - 30 + i * 12, 90 * sc, 160 * sc, 18 * sc, col);
        }
      },
      mid(g, w, h, rnd) {
        for (let x = 60; x < w; x += 150 + rnd() * 60) {
          // a pedestal and the trophy floating above it
          g.fillStyle = '#140e18'; g.fillRect(x - 14, FB - 50, 28, 54); g.fillRect(x - 20, FB - 56, 40, 8);
          trophy(g, x, FB - 120 - rnd() * 40, (rnd() * 3) | 0, '#1a1220', rnd() < 0.6 ? '#9a3cff' : '#ff2a55', rnd);
        }
      },
      near(g, w, h, rnd) {
        for (let x = 0; x < w; x += 340 + rnd() * 160) {
          column(g, x, FB + 6, 330, 52, '#050307', rnd, 'rgba(160,80,255,0.15)');
          chainDown(g, x + 120, 90 + rnd() * 120, 'rgba(20,12,26,0.95)');
          chainDown(g, x + 170, 60 + rnd() * 80, 'rgba(20,12,26,0.95)');
        }
      },
      fg: 'chains'
    }
  };

  /* ------------------------------------------------------------------
   * Layer cache
   * ------------------------------------------------------------------ */
  const PAR = { sky: 0.03, far: 0.1, mid: 0.28, near: 0.55 };
  const RES = { sky: 0.5, far: 0.6, mid: 0.85, near: 1 }; // far layers are soft anyway
  const LAYERS = ['sky', 'far', 'mid', 'near'];

  /**
   * Build (or reuse) the layer canvases for an arena at a device scale k.
   * viewW: logical view width; travel: how far the camera can move.
   */
  function build(a, viewW, travel, k, cache) {
    const key = a.id + '|' + Math.round(viewW) + '|' + k.toFixed(3);
    if (cache.key === key) return cache;
    cache.key = key;
    cache.layers = cache.layers || {};
    const H = FB + 24;
    for (let li = 0; li < LAYERS.length; li++) {
      const name = LAYERS[li], par = PAR[name], rk = k * RES[name];
      const lw = viewW + travel * par + 60;
      const c = cache.layers[name] || (cache.layers[name] = { c: document.createElement('canvas') });
      c.par = par; c.rk = rk; c.lw = lw;
      c.c.width = Math.ceil(lw * rk); c.c.height = Math.ceil(H * rk);
      const g = c.c.getContext('2d');
      g.setTransform(rk, 0, 0, rk, 0, 0);
      g.clearRect(0, 0, lw, H);
      const rnd = rngOf(seedOf(a.id, li));
      paintLayer(g, a, name, lw, H, rnd);
    }
    // The sky and far layers barely move, so the sky is composited under
    // the far layer once and the pair draws as a single image each frame.
    const far = cache.layers.far, sky = cache.layers.sky;
    const fg = far.c.getContext('2d');
    fg.setTransform(1, 0, 0, 1, 0, 0);
    fg.globalCompositeOperation = 'destination-over';
    fg.drawImage(sky.c, 0, 0, far.c.width, far.c.height); // a slight stretch to the far layer's width
    fg.globalCompositeOperation = 'source-over';
    sky.c.width = sky.c.height = 1; // free it
    return cache;
  }

  function paintLayer(g, a, name, w, H, rnd) {
    if (name === 'sky') {
      g.fillStyle = vgrad(g, 0, FB, [[0, a.sky[0]], [0.62, a.sky[1]], [1, a.sky[2]]]);
      g.fillRect(0, 0, w, H);
      if (a.skyPaint) a.skyPaint(g, w, H, rnd);
      return;
    }
    a[name](g, w, H, rnd);
    haze(g, w, H, a.hazeCol, a.haze[LAYERS.indexOf(name) - 1]);
    if (name === 'far' || name === 'mid') {
      // mist pooling at the foot of each layer (lighter behind the fighters)
      fog(g, w, FB - 120, FB - 10, FB + 20, a.fogBand[0], name === 'far' ? a.fogBand[1] : a.fogBand[1] * 0.75);
    }
  }

  /** Thumbnail / preview of an arena (menus): all layers at rest. */
  function paintPreview(g, a, w, h) {
    const H = FB + 24;
    const sc = h / 470;
    g.save(); g.scale(sc, sc);
    const lw = w / sc;
    for (const name of LAYERS) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(lw * 0.6); c.height = Math.ceil(H * 0.6);
      const cg = c.getContext('2d'); cg.setTransform(0.6, 0, 0, 0.6, 0, 0);
      paintLayer(cg, a, name, lw, H, rngOf(seedOf(a.id, LAYERS.indexOf(name))));
      g.drawImage(c, 0, 0, lw, H);
    }
    g.fillStyle = vgrad(g, FB, 470, [[0, a.floor.top], [1, a.floor.bottom]]);
    g.fillRect(0, FB, lw, 470 - FB);
    g.restore();
  }

  // the painting toolkit, shared with the Story mode arenas (arenas-world.js)
  const T = { rgba, vgrad, ridge, fog, moon, clouds, tower, citadel, column, arch, banner, torii, pagoda, deadTree, smoke, wall, spears, rubble, rooftops, trophy, chainDown, haze };
  REP.Stages = { ARENAS, LAYERS, DRAW_LAYERS: ['far', 'mid', 'near'], PAR, build, paintPreview, FB, rgba, T, CLASSIC: Object.keys(ARENAS) };
})();
