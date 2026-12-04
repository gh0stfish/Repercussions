/* REPERCUSSION — combat resolution: hitboxes vs hurtboxes, blocking, guard
 * breaks, armor, counters, grabs/throws, knockdowns, hit-stop and shake.
 * All values are in world units; boxes are axis-aligned in x / height, with
 * a depth (z) tolerance so fighters can sidestep attacks. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp } = REP.U;

  const HURT_HALF_W = 14;   // body units
  const HURT_DEPTH = 10;
  const MAX_HITSTOP = 20;
  /** Damage multiplier by anti-spam penalty level (see Fighter.spamCheck). */
  const SPAM_DMG = [1, 0.75, 0.55, 0.4, 0.3];

  // Reused boxes: resolution runs every step, so avoid allocating.
  const HB = [{}, {}];
  const HU = [{}, {}];

  /** Weapon specials + character traits of a fighter. */
  function has(f, special) {
    return f.weapon.specials.includes(special) || (f.def.traits && f.def.traits.includes(special));
  }

  const Combat = {
    has,

    /** World-space hitbox of the fighter's current move (or null). */
    hitbox(f, out) {
      const m = f.move;
      if (!m || f.state !== 'attack') return null;
      const hb = m.hitbox, s = f.scale;
      const xa = f.x + f.facing * hb.x0 * s, xb = f.x + f.facing * hb.x1 * s;
      out = out || {};
      out.x0 = Math.min(xa, xb); out.x1 = Math.max(xa, xb);
      out.y0 = f.y + hb.y0 * s; out.y1 = f.y + hb.y1 * s;
      out.z = f.z; out.depth = hb.depth;
      return out;
    },

    hurtbox(f, out) {
      const s = f.scale;
      out = out || {};
      out.x0 = f.x - HURT_HALF_W * s; out.x1 = f.x + HURT_HALF_W * s;
      out.y0 = f.y; out.y1 = f.y + f.height; out.z = f.z; out.depth = HURT_DEPTH;
      return out;
    },

    overlap(a, b) {
      return a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0 && Math.abs(a.z - b.z) <= a.depth + b.depth;
    },

    /**
     * Both fighters' hits are detected first and applied afterwards, so two
     * swings connecting on the same frame trade instead of the first fighter
     * in the list always winning.
     */
    resolve(game) {
      const [a, b] = game.fighters;
      const hitA = this.detect(a, b, 0), hitB = this.detect(b, a, 1);
      const moveA = hitA && a.move, moveB = hitB && b.move;
      if (hitA) this.applyHit(a, b, moveA, game, HB[0]);
      if (hitB) this.applyHit(b, a, moveB, game, HB[1]);
      this.grabCheck(a, b, game);
      this.grabCheck(b, a, game);
      this.separate(a, b);
      if (game.hitstop > MAX_HITSTOP) game.hitstop = MAX_HITSTOP;
    },

    detect(att, def, i) {
      if (att.state !== 'attack' || att.phase !== 'active' || att.hitTargets.has(def.id)) return false;
      // a crouch ducks under high strikes (not marked as hit: rising into it still connects)
      if (att.move.high && def.crouched && def.grounded) return false;
      const hb = this.hitbox(att, HB[i]);
      if (!hb || !this.overlap(hb, this.hurtbox(def, HU[i]))) return false;
      att.hitTargets.add(def.id);  // one hit per target per swing
      return true;
    },

    grabCheck(att, def, game) {
      if (att.state === 'grab' && !att.moveHit) {
        const t = att.stateTime, G = REP.GRAB;
        if (t > G.startup && t <= G.startup + G.active) this.tryGrab(att, def, game);
      }
    },

    /** Kept for compatibility: detect + apply for one attacker. */
    check(att, def, game) {
      if (this.detect(att, def, 0)) this.applyHit(att, def, att.move, game, HB[0]);
      this.grabCheck(att, def, game);
    },

    applyHit(att, def, move, game, hb) {
      if (def.invulnerable || def.dead) return;
      // a counter stance (boss) turns the blow aside and answers it
      if (def.counterArmed && def.counterArmed(att, move, game)) { att.moveHit = true; return; }
      const fx = REP.Game.effects;
      const dirToAtt = Math.sign(att.x - def.x) || -def.facing;
      const fromFront = dirToAtt === def.facing;
      let blocking = (def.state === 'block' || def.state === 'blockstun') && fromFront;
      // Vharzun's Absolute Guard: wards any blow from the front while he is in neutral
      // a low attack slips under a standing guard: guard low (crouch + block) to stop it
      if (blocking && move.low && !def.crouchBlock && def.grounded) {
        blocking = false;
        game.popText(def, 'LOW', '#c9a05e');
      }
      if (!blocking && fromFront && def.bossCtl && def.bossCtl.absoluteGuard(att, move)) blocking = true;
      // contact point for effects
      const cx = clamp(def.x - dirToAtt * 8, Math.min(hb.x0, hb.x1), Math.max(hb.x0, hb.x1));
      const ch = clamp((Math.max(hb.y0, def.y) + Math.min(hb.y1, def.y + def.height)) / 2, def.y + 20, def.y + def.height - 10);
      const cz = (att.z + def.z) / 2 + 1;

      // Parry: guard raised just before the blow lands (not a held guard).
      if (blocking && def.state === 'block' && def.stateTime <= (def.parryWindow || 0) && !move.guardBreak) {
        def.parryWindow = 0;
        def.riposteT = 45; // the next strike within ¾ s is a riposte
        def.stamina = Math.min(def.maxStamina, def.stamina + 12);
        att.parried(move.kind === 'heavy');
        def.vx = -def.facing * 0.8;
        game.hitstop = Math.max(game.hitstop, 10);
        def.hitShake = 0;
        REP.Renderer.addShake(4);
        if (fx) fx.parry(cx, cz, ch, att.facing);
        game.popText(def, 'PARRY', '#7ad8ff');
        if (game.track) game.track(def.side, 'parries');
        this.sfx('parry');
        att.moveHit = true;
        return;
      }
      if (blocking) {
        if (def.bossCtl) def.bossCtl.onBlock(att, move);
        const breaks = move.guardBreak || def.stamina - move.guardDamage <= 0;
        if (breaks) {
          def.hp = Math.max(1, def.hp - Math.round(move.damage * 0.3));
          def.guardBreak();
          game.hitstop = Math.max(game.hitstop, 12);
          def.hitShake = 12;
          REP.Renderer.addShake(10);
          if (fx) { fx.guardBreak(cx, cz, ch, att.facing); }
          game.popText(def, 'GUARD BREAK', '#ff2a44');
          this.sfx('guardBreak');
          att.moveHit = true;
          return;
        }
        const spam = SPAM_DMG[att.spamP || 0];
        def.stamina = Math.max(0, def.stamina - move.guardDamage * spam * (has(def, 'collector') ? 0.7 : 1) * (has(att, 'godslayer') ? 1.5 : 1));
        def.staminaDelay = 45;
        def.hp = Math.max(1, def.hp - Math.round(move.damage * (has(att, 'radiant') ? 0.36 : 0.12) * spam)); // chip damage
        def.takeBlock(move.blockstun, att.facing * move.knockback * 0.55, move.kind === 'heavy');
        att.vx = -att.facing * (1.6 + (att.spamP || 0) * 0.9); // a read guard shoves a spammer away
        game.hitstop = Math.max(game.hitstop, move.kind === 'heavy' ? 6 : 3);
        def.hitShake = move.kind === 'heavy' ? 5 : 2;
        REP.Renderer.addShake(move.kind === 'heavy' ? 3 : 0);
        if (fx) fx.blockSpark(cx, cz, ch, att.facing, move.kind === 'heavy');
        this.sfx(move.kind === 'heavy' ? 'blockHeavy' : 'block');
        return;
      }

      // Super armor: absorbs the blow during a heavy wind-up.
      if (def.state === 'attack' && def.move && def.move.armor && def.stateTime <= def.move.armor && !has(att, 'godslayer')) {
        const dmg = Math.round(move.damage * 0.55);
        def.hp = Math.max(0, def.hp - dmg);
        def.flash = 6;
        game.hitstop = Math.max(game.hitstop, 5);
        if (fx) fx.armorSpark(cx, cz, ch);
        game.popText(def, 'ARMOR', '#e8c26a');
        this.sfx('armor');
        att.moveHit = true;
        if (def.hp <= 0) this.kill(att, def, move, game);
        return;
      }

      const counter = def.state === 'attack' && def.phase === 'startup';
      const scaling = Math.max(0.45, 1 - def.comboTaken * 0.12);
      let mul = 1;
      if (counter) mul *= has(att, 'precision') ? 1.6 : 1.25;
      // Combo routes: each pays off in its own way and is named once on screen.
      let route = null;
      const chained = game.combo && game.combo.by === att.side && game.combo.timer > 0 ? game.combo.hits : 0;
      if (att.riposteT > 0) { route = 'RIPOSTE'; mul *= 1.3; att.riposteT = 0; }
      else if (att.fromDodge) { const whiff = def.state === 'attack' && def.phase === 'recovery'; route = whiff ? 'DASH PUNISH' : 'DASH STRIKE'; mul *= whiff ? 1.35 : 1.1; }
      else if (att.finisher && move.kind === 'heavy' && chained >= 2) { route = 'FINISHER'; mul *= 1.25; }
      else if (move.antiAir && !def.grounded) { route = 'ANTI-AIR'; mul *= 1.2; }
      else if (move.low && att.route === 'low' && move.kind === 'heavy') route = 'LOW CHAIN';
      else if (att.route === 'mix' && chained >= 2 && move.comboIndex >= 1) route = 'HIGH-LOW';
      // Precision: landing with the last 20% of the blade is a clean hit.
      let clean = false;
      if (has(att, 'precision') && !counter) {
        const tipDist = Math.abs(def.x - att.x) / (move.hitbox.x1 * att.scale);
        if (tipDist > 0.72) { clean = true; mul *= 1.15; }
      }
      if (att.fromDodge && has(att, 'phantom')) mul *= 1.35;
      if (has(att, 'reaper') && def.hp < def.maxHp / 3) mul *= 1.5;
      if (has(att, 'godslayer')) mul *= 1.15;
      let shock = 0;
      if (has(att, 'storm')) shock = move.kind === 'heavy' ? 26 : 12;
      mul *= SPAM_DMG[att.spamP || 0]; // spammed attacks hit softer
      mul *= att.dmgMul || 1;
      const dmg = Math.max(1, Math.round(move.damage * scaling * mul + shock * scaling * (att.dmgMul || 1)));
      def.hp = Math.max(0, def.hp - dmg);
      def.comboTaken++;
      att.moveHit = true;
      game.registerHit(att, def, dmg);
      const leech = has(att, 'vampiric') ? 0.33 : has(att, 'lifesteal') || has(att, 'collector') ? 0.2 : has(att, 'radiant') ? 0.08 : 0;
      if (leech) att.hp = Math.min(att.maxHp, att.hp + Math.round(dmg * leech));
      if (has(att, 'ignite')) def.burn = 90;
      if (shock && fx) fx.zap(cx, cz, ch, att.weapon.crackle || '#9fe2ff');
      if (has(att, 'bleed') && (clean || counter || move.kind === 'heavy' || move.comboIndex >= 2)) def.bleed = 70;
      if (game.track) { if (counter) game.track(att.side, 'counters'); if (route) game.track(att.side, 'routes'); }
      if (counter) game.popText(def, has(att, 'precision') ? 'PRECISION COUNTER' : 'COUNTER', '#e8c26a');
      else if (route) game.popText(def, route, att.look.accent);
      else if (clean) game.popText(def, 'CLEAN', '#f2efe9');
      // Heavyweight: shrugs off knockback, recovers sooner from light hits.
      const heavyweight = has(def, 'heavyweight');
      const kb = move.knockback * (heavyweight ? 0.65 : 1);
      const stun = Math.round(move.stun * (heavyweight && move.kind === 'light' ? 0.78 : 1)) + (shock && move.kind === 'heavy' ? 6 : 0);

      if (move.realityBreak && att.bossCtl) att.bossCtl.onRealityHit();
      if (def.hp <= 0) {
        this.kill(att, def, move, game);
      } else if (move.knockdown || !def.grounded || def.comboTaken >= (heavyweight ? 5 : 7)) {
        def.knockDown(att.facing * kb, move.lift || 4);
      } else {
        // struck in the upper fifth of the body = head snaps, otherwise the body folds
        const high = ch > def.y + def.height * 0.78;
        def.takeHit(stun, att.facing * kb, move.kind === 'heavy', high);
      }

      // Hit-stop scales with the blow: lights are a tick, heavies and counters bite.
      const heavy = move.kind === 'heavy';
      const hs = move.hitstop + (counter ? 4 : 0) + (heavy && move.knockdown ? 2 : 0);
      game.hitstop = Math.max(game.hitstop, hs);
      def.hitShake = hs;
      // shake is reserved for strong blows; lights only nudge
      REP.Renderer.addShake(heavy ? move.shake : counter ? 3 : Math.min(1.5, move.shake));
      const finisher = route === 'FINISHER';
      if (finisher) { game.slowmo = Math.max(game.slowmo, 16); game.hitstop = Math.max(game.hitstop, hs + 4); }
      if (fx) {
        const acc = att.look.accent;
        if (counter) fx.counterFlash(cx, cz, ch);
        fx.impact(cx, cz, ch, att.facing, heavy || counter, acc, { low: !!move.low, finisher });
        if (move.shockwave) fx.shockwave(att.x + att.facing * 60 * att.scale, att.z, 1.3, acc);
        else if (heavy) fx.shockwave(cx, def.z, finisher ? 1 : 0.55, acc);
      }
      this.sfx(finisher ? 'finisher' : move.kind === 'heavy' ? 'hitHeavy' : move.unarmed ? 'hitBody' : 'hit');
    },

    kill(att, def, move, game) {
      // the boss's first two forms transform instead of falling
      if (def.bossCtl && def.bossCtl.interceptKO(att, def)) return;
      def.hp = 0;
      def.dead = true;
      def.knockDown(att.facing * Math.max(move.knockback, 7), Math.max(move.lift || 0, 6.5));
      game.onKO(att, def);
    },

    tryGrab(att, def, game) {
      const G = REP.GRAB;
      if (def.invulnerable || def.dead || !def.grounded) return;
      if (def.state === 'hitstun' || def.state === 'grab' && def.stateTime > G.startup) {
        // grab vs. grab: both bounce off (a "tech")
        if (def.state === 'grab') {
          att.vx = -att.facing * 5; def.vx = -def.facing * 5;
          att.setState('idle'); def.setState('idle');
          if (REP.Game.effects) REP.Game.effects.blockSpark((att.x + def.x) / 2, att.z, 70, att.facing);
          game.popText(def, 'TECH', '#f2efe9');
          this.sfx('block');
        }
        return;
      }
      const dx = Math.abs(def.x - att.x), dz = Math.abs(def.z - att.z);
      const reach = (G.range + HURT_HALF_W) * att.scale;
      if (dx > reach || dz > 20 || Math.sign(def.x - att.x) !== att.facing) return;
      // Grabs ignore blocking.
      att.moveHit = true;
      att.victim = def;
      att.throwDef = REP.Throws.for(att);
      att.throwHitIx = 0;
      att.setState('throw');
      game.popText(att, att.throwDef.name.toUpperCase(), att.look.accent);
      if (game.track) game.track(att.side, 'throws');
      def.grabbedBy = att;
      def.move = null;
      def.setState('thrown');
      def.vx = def.vz = def.vy = 0;
      game.hitstop = Math.max(game.hitstop, 5);
      this.sfx('grab');
    },

    /** One hit of a throw (REP.Throws). The last hit releases the victim. */
    throwHit(att, v, th, h) {
      const game = REP.Game;
      const G = REP.GRAB;
      const scaling = Math.max(0.5, 1 - v.comboTaken * 0.12);
      const power = att.def.stats.power ? 0.85 + att.def.stats.power * 0.05 : 1;
      const dmg = Math.max(1, Math.round(G.damage * h.share * scaling * power * (att.throwMul || 1)));
      v.hp = Math.max(0, v.hp - dmg);
      game.registerHit(att, v, dmg);
      const last = h === th.last || v.hp <= 0;
      const fx = game.effects;
      if (!last) {
        // a strike inside the hold: flash, a short stop, the victim stays held
        v.flash = 5; v.hitShake = 5;
        game.hitstop = Math.max(game.hitstop, 4);
        REP.Renderer.addShake(3);
        if (fx) fx.impact(v.x, v.z, 46 * v.scale, att.facing, false, att.look.accent);
        this.sfx(h.fx === 'palm' || h.fx === 'squeeze' ? 'hitBody' : 'hit');
        return;
      }
      att.victim = null;
      v.grabbedBy = null;
      const vx = (h.vx !== undefined ? h.vx : 5) * att.facing, vy = h.vy !== undefined ? h.vy : 3;
      const keep = h.keepHeight ? Math.max(0.01, v.y) : 0.01;
      if (v.hp <= 0 && v.bossCtl && v.bossCtl.interceptKO(att, v)) { /* transforming */ }
      else if (v.hp <= 0) { v.dead = true; v.knockDown(vx * 1.2, vy + 1); game.onKO(att, v); v.y = keep; }
      else { v.knockDown(vx, vy); v.y = keep; }
      const slam = h.fx === 'slam';
      game.hitstop = Math.max(game.hitstop, slam ? 9 : 7);
      REP.Renderer.addShake(slam ? 11 : 7);
      if (fx) {
        if (slam) fx.dust(v.x, v.z, 18, 2);
        fx.impact(v.x, v.z, slam ? 20 : 44 * v.scale, att.facing, true, att.look.accent);
      }
      this.sfx(slam ? 'slam' : 'hitHeavy');
    },

    /** Keep grounded fighters from overlapping. */
    separate(a, b) {
      if (a.state === 'thrown' || b.state === 'thrown' || a.victim || b.victim) return;
      if (!a.grounded || !b.grounded) return;
      if (Math.abs(a.z - b.z) > 22) return;
      const min = 15 * (a.scale + b.scale);
      const dx = b.x - a.x;
      const ov = min - Math.abs(dx);
      if (ov > 0) {
        const dir = dx === 0 ? a.facing : Math.sign(dx);
        a.x -= dir * ov / 2;
        b.x += dir * ov / 2;
        const A = REP.ARENA;
        // if one is pinned against a wall, push the other one
        if (a.x < A.minX) { b.x += A.minX - a.x; a.x = A.minX; }
        if (a.x > A.maxX) { b.x -= a.x - A.maxX; a.x = A.maxX; }
        if (b.x < A.minX) { a.x += A.minX - b.x; b.x = A.minX; }
        if (b.x > A.maxX) { a.x -= b.x - A.maxX; b.x = A.maxX; }
      }
    },

    sfx(name) { if (REP.Audio && REP.Audio.play) REP.Audio.play(name); },

    /** Debug overlay (toggle with H on keyboard or in Settings). */
    drawDebug(ctx, game, R) {
      const box = (b, col) => {
        if (!b) return;
        const ds = R.depthScale(b.z);
        const gy = R.groundY(b.z);
        ctx.strokeStyle = col; ctx.lineWidth = 1.5;
        ctx.strokeRect(R.sx(b.x0), gy - b.y1 * ds, b.x1 - b.x0, (b.y1 - b.y0) * ds);
      };
      for (const f of game.fighters) {
        box(this.hurtbox(f, {}), f.invulnerable ? 'rgba(120,120,255,0.8)' : 'rgba(80,255,120,0.8)');
        if (f.state === 'attack') box(this.hitbox(f, {}), f.phase === 'active' ? 'rgba(255,40,60,1)' : 'rgba(255,200,60,0.5)');
      }
    }
  };

  REP.Combat = Combat;
})();
