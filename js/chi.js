/* REPERCUSSION — chi: the mystical powers of Story mode, chapter three.
 *
 * A fighter with chi fills a meter over time and by trading blows. When it
 * is full the power can be unleashed: the player holds DOWN and presses
 * GRAB (S + I on a keyboard); champions cast it on their own.
 *
 * Powers use the match's hazard system, so every one of them can be seen
 * coming, blocked (blasts) or dodged (anything falling from the sky).
 *   blast     a ball of chi thrown from the palms
 *   gale      a wide wind palm that knocks down
 *   twin      two blasts, high then low
 *   boulders  three rocks torn from the ground and hurled down
 *   meteors   three burning stones from the sky
 *   lotus     a chi blast followed by two boulders (the master's form)
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp } = REP.U;

  const POWERS = {
    blast: { name: 'Chi Blast', desc: 'A ball of chi thrown from both palms.' },
    gale: { name: 'Gale Palm', desc: 'A wide gust that knocks the opponent off their feet.' },
    twin: { name: 'Twin Dragons', desc: 'Two blasts, one high and one low.' },
    boulders: { name: 'Flying Boulders', desc: 'Three rocks torn from the ground and hurled down.' },
    meteors: { name: 'Meteor Rain', desc: 'Three burning stones called down from the sky.' },
    lotus: { name: 'Thousand Petals', desc: 'A chi blast, then two boulders.' }
  };
  const MAX = 100;

  const CAST_POSE = {
    gather: { hFx: 4, hFy: 22, hBx: -2, hBy: 22, w: -1.4, lean: -0.1, hx: -3, hy: 4 },
    push: { hFx: 34, hFy: -2, hBx: 30, hBy: 2, w: -0.2, lean: 0.25, hx: 6, fFx: 20, fBx: -18 },
    raise: { hFx: 10, hFy: -46, hBx: 4, hBy: -44, w: -1.5, lean: -0.15, hx: -2, hy: -4 }
  };

  function mixPose(g, out, a, b, k) {
    for (const key in g) out[key] = g[key];
    for (const key in a) out[key] = (g[key] || 0) + ((a[key] || 0) - (g[key] || 0)) * (1 - k) + ((b[key] !== undefined ? b[key] : a[key]) - (g[key] || 0)) * k;
    for (const key in b) if (!(key in a)) out[key] = (g[key] || 0) + (b[key] - (g[key] || 0)) * k;
    return out;
  }

  const Chi = {
    POWERS, MAX,

    /** Give a fighter a chi power. */
    attach(f, power, opts) {
      if (!power || !POWERS[power]) return;
      f.chi = { power, meter: (opts && opts.start) || 35, gain: (opts && opts.gain) || 1, cooldown: 0, colour: (opts && opts.colour) || f.look.accent };
    },

    ready(f) { return !!(f && f.chi && f.chi.meter >= MAX && f.chi.cooldown <= 0); },

    /** Per step: fill meters, let champions cast when the moment is right. */
    update(game) {
      for (let i = 0; i < game.fighters.length; i++) {
        const f = game.fighters[i], c = f.chi;
        if (!c) continue;
        if (c.cooldown > 0) c.cooldown--;
        if (game.phase === 'fight' && !f.dead) c.meter = Math.min(MAX, c.meter + 0.1 * c.gain);
        if (f.isAI && game.phase === 'fight' && this.ready(f) && f.canAct && f.grounded) {
          const opp = game.fighters[1 - i];
          const dist = Math.abs(opp.x - f.x);
          // casts from range, or to break pressure when cornered
          if (dist > 150 || (dist < 70 && Math.random() < 0.02) || Math.random() < 0.004) this.cast(game, f, opp);
        }
      }
    },

    /** Trading blows feeds the meter: more for landing, some for taking. */
    onHit(att, def) {
      if (att && att.chi) att.chi.meter = Math.min(MAX, att.chi.meter + 7 * att.chi.gain);
      if (def && def.chi) def.chi.meter = Math.min(MAX, def.chi.meter + 4 * def.chi.gain);
    },

    cast(game, f, opp) {
      if (!this.ready(f)) return false;
      const c = f.chi, power = c.power;
      c.meter = 0; c.cooldown = 90;
      f.face && f.face(opp);
      if (opp && f.x !== opp.x) f.facing = opp.x > f.x ? 1 : -1;
      const sky = power === 'boulders' || power === 'meteors';
      const frames = sky ? 44 : 34;
      const fireAt = sky ? 20 : 14;
      f.move = null;
      f.script = {
        frames,
        onFrame(self, t) {
          if (t === 1) {
            if (game.effects) game.effects.text(self.x, self.z, self.y + self.height + 22, POWERS[power].name.toUpperCase(), c.colour, true);
            if (REP.Audio) REP.Audio.play('heavyWindup');
          }
          if (t === fireAt) Chi.fire(game, self, opp, power);
          if (power === 'lotus' && t === fireAt + 10) Chi.fire(game, self, opp, 'boulders2');
          if (power === 'twin' && t === fireAt + 8) Chi.fire(game, self, opp, 'low');
        },
        pose(self, u, g, out) {
          const P = sky ? CAST_POSE.raise : CAST_POSE.push;
          const k = u < 0.4 ? 0 : clamp((u - 0.4) / 0.2, 0, 1);
          const r = u > 0.85 ? (u - 0.85) / 0.15 : 0;
          mixPose(g, out, CAST_POSE.gather, P, k);
          if (r > 0) for (const key in g) out[key] = out[key] + (g[key] - out[key]) * r;
          return out;
        }
      };
      f.setState('scripted');
      return true;
    },

    /** Spawn the hazards for a power. */
    fire(game, f, opp, kind) {
      const H = game.hazards, col = f.chi.colour, dmg = f.dmgMul || 1;
      const hitBolt = (o) => (g2, t, h) => REP.Hazards.hit(g2, f, t, Object.assign({ x: h.x - h.vx * 4, blockable: true }, o));
      const bolt = (h, o, extra) => H.bolt(Object.assign({ look: 'chi', colour: col, owner: f, target: opp, x: f.x + f.facing * 36 * f.scale, z: f.z, h,
        vx: f.facing * 7.2, radius: 12, depth: 16, life: 170, onHit: hitBolt(o) }, extra || {}));
      if (REP.Audio) REP.Audio.play('throw');
      switch (kind) {
        case 'blast': case 'lotus':
          bolt(70, { damage: Math.round(90 * dmg), knockback: 6, stun: 22, guardDamage: 26, heavy: true });
          break;
        case 'twin':
          bolt(92, { damage: Math.round(60 * dmg), knockback: 4, stun: 18, guardDamage: 16 });
          break;
        case 'low':
          bolt(26, { damage: Math.round(60 * dmg), knockback: 5, stun: 18, guardDamage: 16 }, { vx: f.facing * 6.4 });
          break;
        case 'gale':
          bolt(60, { damage: Math.round(75 * dmg), knockback: 9, lift: 5, knockdown: true, guardDamage: 30, heavy: true }, { radius: 20, depth: 24, look: 'gale', vx: f.facing * 8.5 });
          break;
        case 'boulders': case 'meteors': case 'boulders2': {
          const n = kind === 'boulders2' ? 2 : 3;
          for (let i = 0; i < n; i++) {
            const tx = clamp(opp.x + (i - (n - 1) / 2) * 70 + opp.vx * 10, REP.ARENA.minX, REP.ARENA.maxX);
            H.bomb({ look: kind === 'meteors' ? 'meteor' : 'boulder', owner: f, target: opp, x: tx, z: opp.z, x0: f.x + f.facing * 10 - (i - 1) * 30, h0: 260 + i * 30,
              fuse: 56 + i * 10, radius: 40, hitOpts: { damage: Math.round(72 * dmg), knockback: 6, lift: 4.5, knockdown: true, heavy: true, depth: 30, maxH: 80 } });
          }
          break;
        }
      }
    },

    /** Thin chi meter under a fighter's stamina bar. */
    drawMeter(ctx, x, y, w, f, right) {
      const c = f.chi;
      if (!c) return;
      const u = clamp(c.meter / MAX, 0, 1), full = u >= 1;
      const bx = right ? x + w * (1 - u) : x;
      ctx.fillStyle = 'rgba(13,12,14,0.9)'; ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = full ? (Math.floor(performance.now() / 160) % 2 ? '#ffffff' : c.colour) : c.colour;
      ctx.globalAlpha = full ? 1 : 0.75;
      ctx.fillRect(bx, y, w * u, 4);
      ctx.globalAlpha = 1;
      if (full && !f.isAI) {
        ctx.font = '11px serif'; ctx.textBaseline = 'top'; ctx.textAlign = right ? 'right' : 'left';
        ctx.fillStyle = c.colour;
        ctx.fillText('CHI READY · ' + (REP.Input && REP.Input.usingTouch ? 'DOWN + GRAB' : 'S + I'), right ? x + w : x, y + 6);
      }
    }
  };

  REP.Chi = Chi;
})();
