/* REPERCUSSION — hazards: projectiles, falling bombs, ground markers and
 * area blasts. Owned by the match (Game.hazards), updated once per
 * simulation step and drawn by the renderer.
 *
 * Every hazard has a visible life: a projectile travels, a bomb shows its
 * landing marker before it explodes. Nothing hits on the frame it appears.
 * The list is capped and cleared between rounds and boss forms, so hazards
 * never accumulate.
 *
 * Kinds:
 *   bolt     a travelling projectile (thrown spear, Time Lock orb)
 *   bomb     falls from (x0,h0) to a ground target, marker shown throughout
 *   blast    an instant area hit at a point (used by bombs and dive strikes)
 *   marker   a ground warning with no damage of its own
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp, rand } = REP.U;

  const MAX = 24;
  const HURT_HALF_W = 14;

  class Hazards {
    constructor() { this.list = []; }

    clear() { this.list.length = 0; }

    add(h) {
      if (this.list.length >= MAX) return null;
      h.age = 0; h.done = false;
      this.list.push(h);
      return h;
    }

    count(kind) { let n = 0; for (const h of this.list) if (!kind || h.kind === kind) n++; return n; }

    /** Projectile: { x, z, h, vx, owner, target, life, radius, onHit(target), hitOpts, look } */
    bolt(o) { return this.add(Object.assign({ kind: 'bolt', life: 120, radius: 10, depth: 14 }, o)); }

    /**
     * Bomb: dropped from (x0, h0) onto (x, z). It lands and explodes after
     * `fuse` frames; the ground marker is visible from the moment it drops.
     */
    bomb(o) { return this.add(Object.assign({ kind: 'bomb', fuse: 62, radius: 46 }, o)); }

    marker(o) { return this.add(Object.assign({ kind: 'marker', life: 30, radius: 50 }, o)); }

    /** Instant area damage around (x, z) for everything except the owner. */
    blast(game, owner, target, x, z, radius, o) {
      if (!target || target.dead) return false;
      const dx = Math.abs(target.x - x), dz = Math.abs(target.z - z);
      if (dx > radius + HURT_HALF_W * target.scale || dz > (o.depth || 28) || target.y > (o.maxH || 70)) return false;
      return Hazards.hit(game, owner, target, Object.assign({ x }, o));
    }

    update(game) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const h = this.list[i];
        h.age++;
        switch (h.kind) {
          case 'bolt': {
            h.x += h.vx;
            const t = h.target;
            if (t && !t.dead && !t.invulnerable) {
              const s = t.scale;
              const hit = Math.abs(t.x - h.x) < HURT_HALF_W * s + h.radius &&
                Math.abs(t.z - h.z) < h.depth + 10 &&
                h.h + h.radius > t.y && h.h - h.radius < t.y + t.height;
              if (hit) { h.onHit(game, t, h); h.done = true; }
            }
            if (h.age > h.life || h.x < REP.ARENA.minX - 120 || h.x > REP.ARENA.maxX + 120) h.done = true;
            break;
          }
          case 'bomb': {
            if (h.age === h.fuse) {
              if (game.effects) {
                game.effects.explosion(h.x, h.z, h.radius);
              }
              if (REP.Renderer) REP.Renderer.addShake(6);
              if (REP.Audio) REP.Audio.play('bombExplode');
              this.blast(game, h.owner, h.target, h.x, h.z, h.radius, h.hitOpts);
            }
            if (h.age >= h.fuse + 2) h.done = true;
            break;
          }
          case 'marker':
            if (h.age >= h.life) h.done = true;
            break;
          default: h.done = true;
        }
        if (h.done) this.list.splice(i, 1);
      }
    }

    /* ---------------- drawing ---------------- */
    /** Ground markers sit on the floor, behind the fighters. */
    drawFloor(ctx, R) {
      for (const h of this.list) {
        if (h.kind !== 'bomb' && h.kind !== 'marker') continue;
        const ds = R.depthScale(h.z), x = R.sx(h.x), y = R.groundY(h.z);
        const total = h.kind === 'bomb' ? h.fuse : h.life;
        const u = clamp(h.age / total, 0, 1);
        const rx = h.radius * ds, ry = h.radius * 0.26 * ds;
        const pulse = 0.55 + 0.45 * Math.sin(h.age * (0.25 + u * 0.6));
        ctx.save();
        // danger zone
        ctx.globalAlpha = 0.18 + 0.22 * u;
        ctx.fillStyle = '#ff2a44';
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        // closing ring: when it meets the edge, it goes off
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y, rx * (1 - u) + 4, ry * (1 - u) + 1, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ff2a44'; ctx.lineWidth = 2.5 + pulse * 1.5;
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        // cross-hair ticks
        ctx.lineWidth = 2;
        for (const sgn of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(x + sgn * (rx + 4), y); ctx.lineTo(x + sgn * (rx + 12), y); ctx.stroke();
        }
        ctx.restore();
      }
    }

    draw(ctx, R) {
      for (const h of this.list) {
        if (h.kind === 'bolt') {
          const ds = R.depthScale(h.z), x = R.sx(h.x), y = R.groundY(h.z) - h.h * ds;
          if (h.look === 'orb') drawOrb(ctx, x, y, h.radius * ds, h.age, h.vx);
          else if (h.look === 'chi' || h.look === 'gale') drawChi(ctx, x, y, h.radius * ds, h.age, h.vx, h.colour || '#8fe3ff', h.look === 'gale');
          else if (h.look === 'spear') drawSpear(ctx, x, y, ds, h.vx, h.age);
        } else if (h.kind === 'bomb') {
          // falling shell: from the drop point to the target over the fuse
          const u = clamp(h.age / (h.fuse - 4), 0, 1);
          const e = u * u;
          const ds = R.depthScale(h.z);
          const x = R.sx(h.x0 + (h.x - h.x0) * u), hh = h.h0 * (1 - e);
          const y = R.groundY(h.z) - hh * ds;
          if (h.look === 'boulder' || h.look === 'meteor') { drawRock(ctx, x, y, ds, h.age, h.look === 'meteor', h.x - h.x0); continue; }
          ctx.save();
          ctx.fillStyle = '#0a0607'; ctx.strokeStyle = '#ff2a44'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, 7 * ds, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = (h.age >> 2) & 1 ? '#ffd27a' : '#ff2a44';
          ctx.beginPath(); ctx.arc(x, y, 3 * ds, 0, Math.PI * 2); ctx.fill();
          // smoke trail
          ctx.globalAlpha = 0.35; ctx.strokeStyle = '#2a0a10'; ctx.lineWidth = 4 * ds;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (h.x - h.x0) * 0.06, y - 18 * ds); ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function drawOrb(ctx, x, y, r, age, vx) {
    ctx.save();
    // motion streak
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#8fe3ff';
    ctx.beginPath(); ctx.ellipse(x - Math.sign(vx) * r * 1.6, y, r * 2.2, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r * 1.8);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#8fe3ff'); g.addColorStop(1, 'rgba(60,120,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, Math.PI * 2); ctx.fill();
    // clock face: ticking hand and a ring of marks
    ctx.strokeStyle = '#0b1830'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    const a = age * 0.35;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const b = i * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(b) * r * 0.7, y + Math.sin(b) * r * 0.7); ctx.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); ctx.stroke();
    }
    ctx.restore();
  }

  /** Chi blast: a glowing ball of the caster's colour with a flickering tail (or a wide gust). */
  function drawChi(ctx, x, y, r, age, vx, col, gale) {
    const d = Math.sign(vx) || 1;
    ctx.save();
    if (gale) {
      ctx.globalAlpha = 0.55; ctx.strokeStyle = col; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const o = (age * 3 + i * 9) % 24;
        ctx.beginPath(); ctx.ellipse(x - d * o, y, r * 0.5, r * (1.2 + i * 0.25), 0, -Math.PI / 2, Math.PI / 2, d < 0); ctx.stroke();
      }
      ctx.restore();
      return;
    }
    ctx.globalAlpha = 0.35; ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(x - d * r * 1.8, y, r * 2.4, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.arc(x, y, r * (1.5 + 0.15 * Math.sin(age * 0.6)), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r * 0.65, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** A hurled boulder (or a burning meteor) falling onto its marker. */
  function drawRock(ctx, x, y, ds, age, fire, dx) {
    const r = 13 * ds;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(age * 0.12 * (Math.sign(dx) || 1));
    if (fire) {
      ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff7a2a';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = fire ? '#3a120a' : '#2c2824'; ctx.strokeStyle = fire ? '#ffb04a' : '#8a8378'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, rr = r * (0.8 + ((i * 37) % 5) * 0.06); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawSpear(ctx, x, y, ds, vx, age) {
    const d = Math.sign(vx) || 1, L = 70 * ds;
    ctx.save();
    ctx.shadowColor = '#8fe3ff'; ctx.shadowBlur = 10;
    ctx.strokeStyle = 'rgba(190,240,255,0.95)'; ctx.lineWidth = 3 * ds;
    ctx.beginPath(); ctx.moveTo(x - d * L * 0.6, y); ctx.lineTo(x + d * L * 0.4, y); ctx.stroke();
    ctx.fillStyle = '#e8fbff';
    ctx.beginPath(); ctx.moveTo(x + d * L * 0.4, y - 5 * ds); ctx.lineTo(x + d * L * 0.62, y); ctx.lineTo(x + d * L * 0.4, y + 5 * ds); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.4; ctx.strokeStyle = '#8fe3ff'; ctx.lineWidth = 6 * ds;
    ctx.beginPath(); ctx.moveTo(x - d * L * 0.6, y); ctx.lineTo(x - d * L * (1.2 + (age % 3) * 0.1), y); ctx.stroke();
    ctx.restore();
  }

  /**
   * Apply a hazard's damage to a fighter, following the same rules as
   * melee: invulnerability, guarding (if the hazard is blockable and the
   * fighter faces it), combo scaling, knockdowns and KO.
   * o: { x, damage, knockback, stun, knockdown, lift, blockable, heavy, guardDamage }
   */
  Hazards.hit = function (game, owner, t, o) {
    if (!t || t.dead || t.invulnerable) return false;
    const fx = game.effects;
    const push = Math.sign(t.x - o.x) || (owner ? owner.facing : 1);
    const h = t.y + t.height * 0.55;
    const blocking = o.blockable && (t.state === 'block' || t.state === 'blockstun') && t.facing === -push;
    if (blocking) {
      t.stamina = Math.max(0, t.stamina - (o.guardDamage || 14));
      t.staminaDelay = 45;
      t.hp = Math.max(1, t.hp - Math.round(o.damage * 0.12));
      t.takeBlock(12, push * (o.knockback || 4) * 0.5, !!o.heavy);
      game.hitstop = Math.max(game.hitstop, 4);
      if (fx) fx.blockSpark(t.x - push * 8, t.z, h, -push);
      if (REP.Audio) REP.Audio.play('block');
      return 'block';
    }
    const scaling = Math.max(0.5, 1 - t.comboTaken * 0.1);
    const dmg = Math.max(1, Math.round(o.damage * scaling));
    t.hp = Math.max(0, t.hp - dmg);
    t.comboTaken++;
    if (owner) game.registerHit(owner, t, dmg);
    if (t.hp <= 0) {
      if (!(t.bossCtl && t.bossCtl.interceptKO(owner, t))) {
        t.dead = true;
        t.knockDown(push * 7, 6.5);
        game.onKO(owner, t);
      }
    } else if (o.knockdown || !t.grounded) t.knockDown(push * (o.knockback || 5), o.lift || 4);
    else t.takeHit(o.stun || 18, push * (o.knockback || 3), !!o.heavy, false);
    game.hitstop = Math.max(game.hitstop, o.heavy ? 9 : 5);
    t.hitShake = 6;
    if (fx) fx.impact(t.x - push * 6, t.z, h, push, !!o.heavy, '#ff2a44');
    if (REP.Renderer) REP.Renderer.addShake(o.heavy ? 6 : 2);
    if (REP.Audio) REP.Audio.play(o.heavy ? 'hitHeavy' : 'hit');
    return 'hit';
  };

  REP.Hazards = Hazards;
  void rand;
})();
