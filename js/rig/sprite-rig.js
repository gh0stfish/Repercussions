/* REPERCUSSION — sprite rig (experimental, rig lab only)
 *
 * Draws a fighter from painted body-part images instead of the inked figure.
 * Each part is pinned to the same skeleton the game already animates
 * (REP.solvePose), so every move, dodge, crouch, knockdown and hit reaction
 * drives the art with no extra animation work.
 *
 * A part image carries two pivots in its own pixels:
 *   a: the point that sits on the parent joint (shoulder, hip, knee...)
 *   b: the point that aims at the child joint (elbow, knee, ankle...)
 * A slot says which bone the part rides on and how to fit it. The part is
 * rotated so a→b lies along the bone and scaled so it spans the bone length
 * (lenK) or a fixed length in body units (len). widthK fattens or slims it.
 *
 * Nothing here runs in the main game: only rig-lab.html loads this file. It
 * wraps REP.InkArt.draw at runtime and falls back to the original drawing for
 * characters without a rig, locked silhouettes, and when the rig is off.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const RIGS = {};
  const J = {};
  const FLASH = 'rgba(236,230,222,0.62)';

  /** Fill every opaque pixel of an image with one colour (no pixel reads, so file:// is fine). */
  function tinted(img, colour, pad) {
    pad = pad || 0;
    const c = document.createElement('canvas');
    c.width = img.width + pad * 2; c.height = img.height + pad * 2;
    const x = c.getContext('2d');
    if (pad) {
      // stamp the shape around a ring to grow it by `pad` pixels
      const n = 12;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        x.drawImage(img, pad + Math.cos(a) * pad, pad + Math.sin(a) * pad);
      }
    } else x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = colour;
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  /** Image with a colour wash on top, keeping the painted detail underneath. */
  function washed(img, colour) {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = colour;
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function prepPart(p) {
    const img = p.img;
    p.ab = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1;
    p.angle = Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
    p.v = {
      front: img,
      back: washed(img, 'rgba(0,0,0,0.42)'),
      flash: washed(img, FLASH),
      flashBack: washed(washed(img, FLASH), 'rgba(0,0,0,0.3)')
    };
    p.rimPad = p.rimPad || 7;
    p.rimCache = {};
  }

  function rimOf(p, colour) {
    let c = p.rimCache[colour];
    if (!c) c = p.rimCache[colour] = tinted(p.img, colour, p.rimPad);
    return c;
  }

  const SpriteRig = {
    RIGS,
    enabled: true,
    /** 'mesh': bending silhouette (js/rig/mesh-rig.js) · 'sprite': painted parts */
    mode: 'mesh',
    showBones: false,
    showSprites: true,
    rim: true,
    rimColour: 'rgba(120,112,124,0.55)',
    /** slot name → true: the lab highlights the slot being tuned */
    highlight: null,

    /**
     * def: { base: 'assets/rigs/x/', parts: { name: {file, a:[x,y], b:[x,y]} },
     *        slots: [ {name, part, from, to, at?, lenK?|len?, widthK?, shift?, nshift?, rot?, level?, back?, flip?} | 'weaponB' | 'weaponF' ] }
     * Returns a promise that resolves once every image has loaded.
     */
    register(id, def) {
      def.id = id;
      def.ready = false;
      RIGS[id] = def;
      const loads = Object.keys(def.parts).map((name) => new Promise((res, rej) => {
        const p = def.parts[name];
        const img = new Image();
        img.onload = () => { p.img = img; prepPart(p); res(); };
        img.onerror = () => rej(new Error('rig image failed: ' + (def.base + p.file)));
        img.src = def.base + p.file;
      }));
      def.defaults = JSON.parse(JSON.stringify(def.slots));
      return Promise.all(loads).then(() => { def.ready = true; return def; });
    },

    /** Copy the fighter's joints into frame space (un-mirrored), shared with the mesh renderer. */
    loadJoints(f) {
      const j = f.joints, fc = f.facing;
      for (const k in j) {
        if (k === '_tmp') continue;
        const c = k.charCodeAt(k.length - 1);
        J[k] = (c === 88 || c === 120) ? j[k] * fc : j[k];
      }
      return J;
    },
    J,

    rigFor(f) {
      if (!this.enabled || !f || f.silhouette) return null;
      const r = RIGS[f.charId];
      return r && r.ready ? r : null;
    },

    install() {
      if (!REP.InkArt || REP.InkArt._rigged) return;
      const ink = REP.InkArt.draw;
      REP.InkArt._inkDraw = ink;
      REP.InkArt.draw = (ctx, f, R) => {
        const rig = this.rigFor(f);
        if (!rig) { ink(ctx, f, R); if (this.showBones) this.drawBones(ctx, f, null); return; }
        if (this.mode === 'mesh' && rig.shapes && this.drawMesh) this.drawMesh(ctx, f, R, rig);
        else this.draw(ctx, f, R, rig);
      };
      REP.InkArt._rigged = true;
    },

    /* ------------------------------------------------------------------ */

    place(slot, s, out) {
      const ax = J[slot.from + 'X'] !== undefined ? J[slot.from + 'X'] : J[slot.from + 'x'];
      const ay = J[slot.from + 'Y'] !== undefined ? J[slot.from + 'Y'] : J[slot.from + 'y'];
      const bx = J[slot.to + 'X'] !== undefined ? J[slot.to + 'X'] : J[slot.to + 'x'];
      const by = J[slot.to + 'Y'] !== undefined ? J[slot.to + 'Y'] : J[slot.to + 'y'];
      let dx = bx - ax, dy = by - ay;
      const bone = Math.hypot(dx, dy);
      if (bone < 0.0001) { dx = 0; dy = -1; } else { dx /= bone; dy /= bone; }
      const at = slot.at || 0;
      let x = ax + (bx - ax) * at, y = ay + (by - ay) * at;
      // shift along the bone, nshift across it (toward the figure's front when upright)
      const sh = (slot.shift || 0) * s, nsh = (slot.nshift || 0) * s;
      x += dx * sh - dy * nsh;
      y += dy * sh + dx * nsh;
      if (slot.level) {
        // ease the part toward the body's own "up" (feet stay flatter than the shin)
        const ux = J.shX - J.hipX, uy = J.shY - J.hipY, ul = Math.hypot(ux, uy) || 1;
        const a0 = Math.atan2(dy, dx), a1 = Math.atan2(uy / ul, ux / ul);
        let da = a1 - a0;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const a = a0 + da * slot.level;
        dx = Math.cos(a); dy = Math.sin(a);
      }
      out.x = x; out.y = y; out.dx = dx; out.dy = dy;
      out.len = slot.len ? slot.len * s : bone * (slot.lenK || 1);
      return out;
    },

    drawPart(ctx, part, slot, s, src, pad) {
      const P = this._p || (this._p = {});
      this.place(slot, s, P);
      const k = P.len / part.ab;
      ctx.save();
      ctx.translate(P.x, P.y);
      ctx.rotate(Math.atan2(P.dy, P.dx));
      ctx.scale(k, k * (slot.widthK || 1));
      ctx.rotate(-part.angle + (slot.rot || 0) * Math.PI / 180);
      if (slot.flip) ctx.scale(-1, 1);
      ctx.drawImage(src, -part.a[0] - pad, -part.a[1] - pad);
      ctx.restore();
    },

    weapon(ctx, f, s, back) {
      const L = f.look, wp = f.weapon;
      const C = f._rigColors || (f._rigColors = {});
      C.metal = L.metal; C.metalDark = L.metalDark; C.handle = L.handle; C.glint = L.glint;
      C.accent = L.accent; C.facing = 1; C.ext = f.extend || 0; C.time = f.time;
      const x = back ? J.hBx : J.hFx, y = back ? J.hBy : J.hFy;
      const dx = back ? J.wBdx : J.wdx, dy = back ? J.wBdy : J.wdy;
      if (wp.draw !== 'none' && wp.draw !== 'fist') {
        // ink the blade so it reads against any arena
        const ink = this._ink || (this._ink = { metal: '#0b0b0d', metalDark: '#0b0b0d', handle: '#0b0b0d', glint: '#0b0b0d', accent: '#0b0b0d', facing: 1 });
        ink.ext = C.ext; ink.time = C.time;
        const o = 1.1 * s;
        REP.drawWeapon(ctx, wp, x + o, y, dx, dy, s, ink);
        REP.drawWeapon(ctx, wp, x - o, y, dx, dy, s, ink);
        REP.drawWeapon(ctx, wp, x, y + o, dx, dy, s, ink);
        REP.drawWeapon(ctx, wp, x, y - o, dx, dy, s, ink);
      }
      return REP.drawWeapon(ctx, wp, x, y, dx, dy, s, C);
    },

    draw(ctx, f, R, rig) {
      const j = f.joints, fc = f.facing, s = f.scale;
      for (const k in j) {
        if (k === '_tmp') continue;
        const c = k.charCodeAt(k.length - 1);
        J[k] = (c === 88 || c === 120) ? j[k] * fc : j[k];
      }
      const flash = f.flash > 0;
      const slots = rig.slots, parts = rig.parts;
      ctx.save();
      if (f.alpha !== undefined && f.alpha < 1) ctx.globalAlpha *= f.alpha;
      ctx.scale(fc, 1);

      if (this.showSprites) {
        // one light outline around the whole figure so it reads on dark arenas
        if (this.rim) {
          for (let i = 0; i < slots.length; i++) {
            const sl = slots[i];
            if (typeof sl === 'string' || sl.hidden || sl.noRim) continue;
            const p = parts[sl.part];
            this.drawPart(ctx, p, sl, s, rimOf(p, this.rimColour), p.rimPad);
          }
        }
        for (let i = 0; i < slots.length; i++) {
          const sl = slots[i];
          if (sl === 'weaponB') { if (f.weapon.grip === 'dual') this.weapon(ctx, f, s, true); continue; }
          if (sl === 'weaponF') {
            const tip = this.weapon(ctx, f, s, false);
            if (tip) { f.tipX = tip.x * fc; f.tipY = tip.y; }
            continue;
          }
          if (sl.hidden) continue;
          if (sl.grip && f.weapon.grip === 'two' && sl.back) continue;
          const p = parts[sl.part];
          const src = flash ? (sl.back ? p.v.flashBack : p.v.flash) : (sl.back ? p.v.back : p.v.front);
          this.drawPart(ctx, p, sl, s, src, 0);
          if (this.highlight === sl.name) {
            ctx.save();
            ctx.globalAlpha = 0.35;
            this.drawPart(ctx, p, sl, s, rimOf(p, '#ffd24a'), 0);
            ctx.restore();
          }
        }
      } else {
        const tip = this.weapon(ctx, f, s, false);
        if (tip) { f.tipX = tip.x * fc; f.tipY = tip.y; }
      }

      if (f.state === 'stunned') {
        for (let i = 0; i < 3; i++) {
          const a = f.time * 5 + i * 2.1;
          ctx.fillStyle = i % 2 ? '#e8c26a' : '#f2efe9';
          star(ctx, J.headX + Math.cos(a) * 14 * s, J.headY - J.headR - 10 * s + Math.sin(a) * 4 * s, 3.2 * s);
        }
      }
      ctx.restore();
      if (this.showBones) this.drawBones(ctx, f, rig);
    },

    /** Skeleton overlay: bones, joints, and each slot's anchor point. */
    drawBones(ctx, f, rig) {
      const j = f.joints, fc = f.facing, s = f.scale;
      for (const k in j) {
        if (k === '_tmp') continue;
        const c = k.charCodeAt(k.length - 1);
        J[k] = (c === 88 || c === 120) ? j[k] * fc : j[k];
      }
      ctx.save();
      ctx.scale(fc, 1);
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      const seg = (a, b, col) => {
        ctx.strokeStyle = col;
        ctx.beginPath(); ctx.moveTo(J[a + 'X'], J[a + 'Y']); ctx.lineTo(J[b + 'X'], J[b + 'Y']); ctx.stroke();
      };
      const back = 'rgba(80,200,255,0.9)', front = 'rgba(120,255,140,0.95)';
      // the game names front/back limb joints kF/ftF/eF/hF with lowercase x/y
      const alias = { kF: 'kF', kB: 'kB', ftF: 'ftF', ftB: 'ftB', eF: 'eF', eB: 'eB', hF: 'hF', hB: 'hB' };
      for (const k in alias) { J[k + 'X'] = J[k + 'x']; J[k + 'Y'] = J[k + 'y']; }
      seg('hip', 'kB', back); seg('kB', 'ftB', back);
      seg('sh', 'eB', back); seg('eB', 'hB', back);
      seg('hip', 'sh', front); seg('sh', 'neck', front); seg('neck', 'head', front);
      seg('hip', 'kF', front); seg('kF', 'ftF', front);
      seg('sh', 'eF', front); seg('eF', 'hF', front);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath(); ctx.arc(J.headX, J.headY, J.headR, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const k of ['hip', 'sh', 'neck', 'head', 'kF', 'kB', 'ftF', 'ftB', 'eF', 'eB', 'hF', 'hB']) {
        ctx.beginPath(); ctx.arc(J[k + 'X'], J[k + 'Y'], 2.2, 0, Math.PI * 2); ctx.fill();
      }
      if (rig) {
        const P = {};
        for (const sl of rig.slots) {
          if (typeof sl === 'string' || sl.hidden) continue;
          this.place(sl, s, P);
          ctx.fillStyle = this.highlight === sl.name ? '#ffd24a' : '#ff4d6d';
          ctx.beginPath(); ctx.arc(P.x, P.y, this.highlight === sl.name ? 3.4 : 2, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,77,109,0.7)';
          ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(P.x + P.dx * P.len, P.y + P.dy * P.len); ctx.stroke();
        }
      }
      ctx.restore();
    }
  };

  function star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }

  REP.SpriteRig = SpriteRig;
})();
