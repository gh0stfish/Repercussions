/* REPERCUSSION — mesh silhouette rig (experimental, rig lab only)
 *
 * The rig parts' outlines (traced by tools/rig/extract_shapes.py) are
 * skinned to the game's skeleton and filled as one solid silhouette:
 *   - every outline point is weighted between its own bone and the bone
 *     on either side of it, so elbows, wrists and knees bend smoothly
 *     instead of hinging as separate pieces;
 *   - overlapping parts merge into one shape, so no seams show;
 *   - coat tails and the head ribbon trail behind movement.
 * A thin rim light separates the figure from dark arenas and the near
 * limbs from the far ones; red accents and a glowing eye are optional.
 */
(function () {
  'use strict';
  const REP = window.REP;
  const Rig = REP.SpriteRig;
  if (!Rig) return;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

  Object.assign(Rig, {
    accents: false,
    eye: true,
    sway: true,
    BODY: '#070708',
    BACK: '#1a191d',
    FLASH: '#c9c2ba',
    FLASH_BACK: '#9d968f',
    ACCENT: 'rgba(150,18,30,0.92)',
    EYE: '#ff4a3d',

    /** Per part: each outline point as (along, across, t) in the part's own bone frame. */
    meshOf(part, shape) {
      if (part._mesh) return part._mesh;
      const ax = part.a[0], ay = part.a[1];
      const vx = (part.b[0] - ax), vy = (part.b[1] - ay), ab = Math.hypot(vx, vy) || 1;
      const ux = vx / ab, uy = vy / ab, nx = -uy, ny = ux;
      const conv = (poly) => {
        const out = new Float32Array(poly.length * 4);
        for (let i = 0; i < poly.length; i++) {
          const dx = poly[i][0] - ax, dy = poly[i][1] - ay;
          const al = dx * ux + dy * uy, pr = dx * nx + dy * ny;
          out[i * 4] = al; out[i * 4 + 1] = pr; out[i * 4 + 2] = al / ab;
          out[i * 4 + 3] = part.sway ? clamp(part.sway(poly[i][0], poly[i][1], al / ab), 0, 1) : 0;
        }
        return out;
      };
      part._mesh = { outline: shape.outline.map(conv), accent: shape.accent.map(conv), ab };
      return part._mesh;
    },

    /** Bone frame of every slot for this frame. */
    frames(rig, s) {
      const F = rig._frames || (rig._frames = {});
      const P = {};
      for (const sl of rig.slots) {
        if (typeof sl === 'string') continue;
        const part = rig.parts[sl.part];
        this.place(sl, s, P);
        const ab = Math.hypot(part.b[0] - part.a[0], part.b[1] - part.a[1]) || 1;
        const k = P.len / ab;
        const fr = F[sl.name] || (F[sl.name] = {});
        fr.x = P.x; fr.y = P.y; fr.dx = P.dx; fr.dy = P.dy;
        fr.k = k; fr.kw = k * (sl.widthK || 1);
        fr.bx = P.x + P.dx * ab * k; fr.by = P.y + P.dy * ab * k;
        fr.ab = ab;
      }
      return F;
    },

    /** Trace one slot's polygons into the current path, skinned to its neighbours. */
    tracePolys(ctx, polys, sl, F, swayX, swayY) {
      const fr = F[sl.name], par = sl.parent && F[sl.parent], ch = sl.child && F[sl.child];
      const bl = sl.blend || 0.18, flip = sl.flip ? -1 : 1;
      const k = fr.k, kw = fr.kw * flip;
      for (let p = 0; p < polys.length; p++) {
        const m = polys[p], n = m.length / 4;
        for (let i = 0; i < n; i++) {
          const al = m[i * 4], pr = m[i * 4 + 1], t = m[i * 4 + 2], sw = m[i * 4 + 3];
          let x = fr.x + fr.dx * al * k - fr.dy * pr * kw;
          let y = fr.y + fr.dy * al * k + fr.dx * pr * kw;
          if (par) {
            const w = 1 - smooth(-bl, bl, t);
            if (w > 0) {
              const px = fr.x + par.dx * al * k - par.dy * pr * kw;
              const py = fr.y + par.dy * al * k + par.dx * pr * kw;
              x += (px - x) * w; y += (py - y) * w;
            }
          }
          if (ch) {
            const w = smooth(1 - bl, 1 + bl, t);
            if (w > 0) {
              const a2 = al - fr.ab;
              const cx = fr.bx + ch.dx * a2 * k - ch.dy * pr * kw;
              const cy = fr.by + ch.dy * a2 * k + ch.dx * pr * kw;
              x += (cx - x) * w; y += (cy - y) * w;
            }
          }
          if (sw) { x += swayX * sw; y += swayY * sw; }
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
      }
    },

    drawMesh(ctx, f, R, rig) {
      const s = f.scale, fc = f.facing;
      this.loadJoints(f);
      const J = this.J;
      const F = this.frames(rig, s);
      const flash = f.flash > 0;
      const t = f.time || 0;
      // secondary motion: cloth trails against the fighter's velocity, with a slow breath
      let swayX = 0, swayY = 0;
      if (this.sway) {
        const vx = (f.vx || 0) * fc, vy = f.vy || 0;
        swayX = (clamp(-vx * 1.6, -9, 9) + Math.sin(t * 3.1) * 1.4) * s;
        swayY = (clamp(-Math.abs(vx) * 0.5, -4, 0) + clamp(-vy * 0.8, -6, 6) + Math.cos(t * 2.3) * 0.6) * s;
      }

      ctx.save();
      if (f.alpha !== undefined && f.alpha < 1) ctx.globalAlpha *= f.alpha;
      ctx.scale(fc, 1);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';

      // Gather the draw list: weapons, and groups of consecutive same-side slots
      // that fill as one shape.
      const slots = rig.slots, items = [];
      let i = 0;
      while (i < slots.length) {
        const sl = slots[i];
        if (typeof sl === 'string') { items.push({ weapon: sl }); i++; continue; }
        const back = !!sl.back;
        let j = i;
        while (j < slots.length && typeof slots[j] !== 'string' && !!slots[j].back === back) j++;
        const group = [];
        for (let g = i; g < j; g++) {
          const gs = slots[g];
          if (gs.hidden) continue;
          if (gs.grip && f.weapon.grip === 'two' && gs.back) continue;
          group.push(gs);
        }
        i = j;
        if (!group.length || !this.showSprites) continue;
        const path = new Path2D();
        for (const gs of group) this.tracePolys(path, this.meshOf(rig.parts[gs.part], rig.shapes[gs.part]).outline, gs, F, swayX, swayY);
        items.push({ group, back, path });
      }

      // Pass 1: one rim light behind the whole figure (only its outer edge shows).
      if (this.rim) {
        ctx.lineWidth = 3.2 * s;
        ctx.strokeStyle = this.rimColour;
        for (const it of items) if (it.path) ctx.stroke(it.path);
      }

      // Pass 2: solid fills back to front, weapons in between.
      for (const it of items) {
        if (it.weapon) {
          if (it.weapon === 'weaponF' || f.weapon.grip === 'dual') {
            const tip = this.weapon(ctx, f, s, it.weapon === 'weaponB');
            if (it.weapon === 'weaponF' && tip) { f.tipX = tip.x * fc; f.tipY = tip.y; }
          }
          continue;
        }
        const { group, back, path } = it;
        ctx.fillStyle = flash ? (back ? this.FLASH_BACK : this.FLASH) : (back ? this.BACK : this.BODY);
        ctx.fill(path);
        if (this.accents && !flash) {
          const ap = new Path2D();
          for (const gs of group) this.tracePolys(ap, this.meshOf(rig.parts[gs.part], rig.shapes[gs.part]).accent, gs, F, swayX, swayY);
          ctx.fillStyle = back ? 'rgba(95,12,20,0.9)' : this.ACCENT;
          ctx.fill(ap);
        }
        if (this.highlight) {
          const hs = group.find((g) => g.name === this.highlight);
          if (hs) {
            const hp = new Path2D();
            this.tracePolys(hp, this.meshOf(rig.parts[hs.part], rig.shapes[hs.part]).outline, hs, F, swayX, swayY);
            ctx.fillStyle = 'rgba(255,210,74,0.35)';
            ctx.fill(hp);
          }
        }
        // the eye glows from inside the head's silhouette
        const eyeSlot = rig.eye && group.find((g) => g.name === rig.eye.slot);
        if (this.eye && eyeSlot && !flash) {
          const fr = F[eyeSlot.name], part = rig.parts[eyeSlot.part];
          const ax = rig.eye.at[0] - part.a[0], ay = rig.eye.at[1] - part.a[1];
          const ab = fr.ab, ux = (part.b[0] - part.a[0]) / ab, uy = (part.b[1] - part.a[1]) / ab;
          const al = ax * ux + ay * uy, pr = ax * -uy + ay * ux;
          const ex = fr.x + fr.dx * al * fr.k - fr.dy * pr * fr.kw;
          const ey = fr.y + fr.dy * al * fr.k + fr.dx * pr * fr.kw;
          ctx.save();
          ctx.translate(ex, ey); ctx.rotate(Math.atan2(fr.dy, fr.dx) + Math.PI / 2);
          ctx.shadowColor = this.EYE; ctx.shadowBlur = 6 * s;
          ctx.fillStyle = this.EYE;
          ctx.beginPath(); ctx.ellipse(0, 0, 2.3 * s, 0.85 * s, -0.18, 0, Math.PI * 2); ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#ffd9cf';
          ctx.beginPath(); ctx.ellipse(0.3 * s, 0, 0.9 * s, 0.4 * s, -0.18, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      if (f.state === 'stunned') {
        for (let n = 0; n < 3; n++) {
          const a = t * 5 + n * 2.1;
          ctx.fillStyle = n % 2 ? '#e8c26a' : '#f2efe9';
          const x = J.headX + Math.cos(a) * 14 * s, y = J.headY - J.headR - 10 * s + Math.sin(a) * 4 * s, r = 3.2 * s;
          ctx.beginPath();
          for (let q = 0; q < 10; q++) { const b = q * Math.PI / 5 - Math.PI / 2, rr = q % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr); }
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
      if (this.showBones) this.drawBones(ctx, f, rig);
    }
  });
})();
