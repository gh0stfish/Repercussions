/* REPERCUSSION — opponent AI.
 *
 * Fair play rules:
 *  - The AI never reads the player's inputs. It only "sees" what is visible on
 *    screen (positions, the opponent's current animation/state) and it sees it
 *    late: every observation is delayed by its reaction time.
 *  - It drives its fighter through the same interface as the player
 *    (intent() + consume()), so it obeys the same frame data and cooldowns.
 *  - It makes mistakes on purpose (late blocks, whiffs, hesitation, greed).
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp, rand, chance } = REP.U;

  const DIFFICULTY = {
    easy:   { label: 'Easy',   reaction: 26, block: 0.25, dodge: 0.05, confirm: 0.25, punish: 0.2, mistake: 0.3, think: [26, 46], aggro: 0.7, hp: 0.85 },
    normal: { label: 'Normal', reaction: 18, block: 0.5,  dodge: 0.12, confirm: 0.55, punish: 0.45, mistake: 0.16, think: [18, 34], aggro: 1, hp: 1 },
    hard:   { label: 'Hard',   reaction: 12, block: 0.7,  dodge: 0.2,  confirm: 0.8, punish: 0.7, mistake: 0.08, think: [12, 24], aggro: 1.15, hp: 1.1 },
    brutal: { label: 'Brutal', reaction: 8,  block: 0.85, dodge: 0.28, confirm: 0.95, punish: 0.9, mistake: 0.03, think: [8, 16], aggro: 1.3, hp: 1.25 }
  };

  const PERSONALITY = {
    aggressive: { label: 'Aggressive', range: 0.75, attack: 1.5, heavy: 1.2, block: 0.7, grab: 1.1, retreat: 0.4, circle: 0.5, patience: 0.6 },
    defensive:  { label: 'Defensive',  range: 1.25, attack: 0.7, heavy: 0.9, block: 1.35, grab: 0.8, retreat: 1.2, circle: 0.9, patience: 1.5 },
    tactical:   { label: 'Tactical',   range: 1.1,  attack: 0.95, heavy: 1, block: 1.1, grab: 1.5, retreat: 1, circle: 1.6, patience: 1.1 },
    balanced:   { label: 'Balanced',   range: 1,    attack: 1, heavy: 1, block: 1, grab: 1, retreat: 1, circle: 1, patience: 1 }
  };

  const ATTACKING = { attack: 1, grab: 1 };
  const HELPLESS = { hitstun: 1, stunned: 1, knockdown: 1, down: 1, getup: 1, thrown: 1, defeat: 1 };

  class AI {
    constructor(self, opp, opts = {}) {
      this.self = self;
      this.opp = opp;
      this.diff = DIFFICULTY[opts.difficulty] || DIFFICULTY.normal;
      this.pers = PERSONALITY[opts.personality] || PERSONALITY.balanced;
      this.difficultyId = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
      this.history = [];
      this.presses = [];          // [{action, ttl}]
      this.out = { mx: 0, mz: 0, crouch: false, jump: false, dash: 0, dodge: 0, block: false };
      this.crouchUntil = 0;     // hold DOWN until this frame (ducking, low guard, low strikes)
      this.antiAirUntil = 0;    // hold BACK for a rising strike
      this.plan = 'approach';
      this.planTime = 0;
      this.nextThink = 30;
      this.blockUntil = 0;
      this.comboWanted = 0;
      this.frame = 0;
      this.lastSelfHp = self.hp;
      this.circleDir = chance(0.5) ? 1 : -1;
      this.seenAttackId = -1;
      this.oppBlockFrames = 0;
    }

    /* ---------------- perception ---------------- */
    observe() {
      const o = this.opp;
      // Notice the start of each new visible attack (combo follow-ups count too).
      const atk = !!ATTACKING[o.state];
      if (atk && (!this.prevAtk || o.stateTime < this.prevStateTime)) this.oppSerial = (this.oppSerial || 0) + 1;
      this.prevAtk = atk;
      this.prevStateTime = o.stateTime;
      // Only what a human could see: position, facing, animation state.
      this.history.push({
        x: o.x, z: o.z, y: o.y, facing: o.facing, state: o.state, stateTime: o.stateTime,
        phase: o.phase, moveKind: o.move ? o.move.kind : null,
        moveHigh: !!(o.move && o.move.high), moveLow: !!(o.move && o.move.low),
        reach: o.move ? o.move.hitbox.x1 * o.scale : 0,
        attackTag: atk ? this.oppSerial : -1,
        spam: atk ? (o.spamP || 0) : 0,
        hp: o.hp, maxHp: o.maxHp
      });
      if (this.history.length > 40) this.history.shift();
    }

    /** What the AI believes is happening (delayed by reaction time). */
    perceived() {
      const i = Math.max(0, this.history.length - 1 - this.diff.reaction);
      return this.history[i];
    }

    /* ---------------- interface used by Fighter.control ---------------- */
    intent() { return this.out; }
    consume(action) {
      const i = this.presses.findIndex((p) => p.action === action);
      if (i < 0) return false;
      this.presses.splice(i, 1);
      return true;
    }
    peek(action) { return this.presses.some((p) => p.action === action); }
    press(action, ttl = 14) { this.presses.push({ action, ttl }); }

    /* ---------------- brain ---------------- */
    think(game) {
      this.frame++;
      this.observe();
      for (let i = this.presses.length - 1; i >= 0; i--) if (--this.presses[i].ttl <= 0) this.presses.splice(i, 1);

      const me = this.self, P = this.perceived();
      const out = this.out;
      out.jump = false; out.dash = 0; out.dodge = 0;
      if (!P || me.dead) { out.mx = out.mz = 0; out.block = false; out.crouch = false; return; }

      // One combat lane: depth only differs while someone is dodging.
      const dx = P.x - me.x, adx = Math.abs(dx), adz = Math.abs(P.z - me.z);
      const toward = Math.sign(dx) || me.facing;
      const W = me.moves;
      const lightReach = W.light[0].hitbox.x1 * me.scale;
      const heavyReach = W.heavy.hitbox.x1 * me.scale + (W.heavy.lunge ? W.heavy.lunge * 6 : 0);
      const grabReach = (REP.GRAB.range + 14) * me.scale;
      const idealRange = clamp(lightReach * 0.78 * this.pers.range, 45, lightReach * 0.95);
      const inDepth = adz < 16;

      // Track how long the opponent has been turtling (visible stance).
      this.oppBlockFrames = P.state === 'block' ? this.oppBlockFrames + 1 : 0;

      // Reacting to taking damage: sometimes back off and guard afterwards.
      if (me.hp < this.lastSelfHp) {
        const big = this.lastSelfHp - me.hp > 100;
        this.lastSelfHp = me.hp;
        if (chance(0.35 * this.pers.retreat) || big && chance(0.4)) this.setPlan(chance(0.5) ? 'retreat' : 'guard', rand(20, 45));
      }

      // ---- defence: react to a visible attack in progress ----
      const threat = ATTACKING[P.state] && (P.phase === 'startup' || P.phase === 'active' || P.state === 'grab') &&
        adx < (P.reach || 70) + 40 && adz < 34;
      if (threat && P.attackTag !== this.seenAttackId && me.canAct) {
        this.seenAttackId = P.attackTag;
        // a repeated attack is easy to read: far more likely to be dodged or blocked
        const r = Math.random() / (1 + P.spam * 0.7);
        const blockP = this.diff.block * this.pers.block * (me.stamina > 25 ? 1 : 0.4);
        if (P.state === 'grab') {
          // Grabs can't be blocked: step away if we noticed in time.
          if (chance(this.diff.dodge * 2.5)) this.dodge(toward);
        } else if (r < this.diff.dodge) {
          this.dodge(toward);
        } else if (P.moveHigh && chance(this.diff.dodge * 1.6)) {
          // duck under a high strike and answer from the crouch
          this.crouchUntil = this.frame + 22;
          if (chance(this.diff.punish * 0.6)) this.press('light', 16);
        } else if (P.moveLow && P.moveKind === 'heavy' && chance(this.diff.dodge * 1.5) && me.grounded) {
          out.jump = true; // hop the reap
        } else if (r < this.diff.dodge + blockP) {
          this.blockUntil = this.frame + (P.moveKind === 'heavy' ? 34 : 20);
          if (P.moveLow) this.crouchUntil = this.blockUntil; // guard low
          this.setPlan('guard', 20);
        } else if (chance(0.15 * this.pers.attack) && adx < lightReach) {
          // Mash a light to try to beat it (a gamble, often a mistake).
          this.press('light', 6);
        }
      }

      // ---- punish: opponent is recovering from a whiffed/blocked attack ----
      const punishable = (P.phase === 'recovery' || (P.state === 'grab' && P.stateTime > REP.GRAB.startup + REP.GRAB.active)) && me.canAct;
      if (punishable && this.blockUntil < this.frame && adx < heavyReach && inDepth && chance(this.diff.punish * 0.25)) {
        this.attack(adx, lightReach, heavyReach, grabReach, true);
      }

      // ---- anti-air: meet a jump-in with the rising strike ----
      if (P.y > 22 && P.state !== 'knockdown' && adx < 110 && me.canAct && me.heavyCooldown <= 0 && this.antiAirSeen !== P.attackTag + ':' + Math.round(P.x / 50) && chance(this.diff.punish * 0.08)) {
        this.antiAirSeen = P.attackTag + ':' + Math.round(P.x / 50);
        this.antiAirUntil = this.frame + 6;
        this.press('heavy', 6);
      }

      // ---- planning ----
      if (--this.nextThink <= 0) this.decide(P, adx, adz, lightReach, heavyReach, grabReach, idealRange);
      this.planTime--;

      // ---- execute plan ----
      out.block = this.blockUntil > this.frame && me.stamina > 0;
      out.mx = 0; out.mz = 0;
      out.crouch = this.crouchUntil > this.frame;
      if (this.antiAirUntil > this.frame) { out.mx = -toward; out.crouch = false; return; }
      if (out.block) {
        // Stop guarding early if nothing is coming any more.
        if (!ATTACKING[P.state] && this.blockUntil - this.frame > 6 && chance(0.08)) this.blockUntil = this.frame;
        return;
      }

      if (out.crouch) return; // ducking: stay put
      switch (this.plan) {
        case 'approach':
          if (adx > idealRange) out.mx = toward;
          if (adx <= idealRange && inDepth) this.planTime = Math.min(this.planTime, 2);
          break;
        case 'engage':
          // close the distance, then strike
          if (adx > lightReach * 0.85 || !inDepth) out.mx = toward;
          else { this.attack(adx, lightReach, heavyReach, grabReach, false); this.setPlan('hold', 14); }
          if (this.planTime <= 0) this.setPlan('hold', 10);
          break;
        case 'retreat':
          if (adx < idealRange * 1.8) out.mx = -toward;
          // cornered: slip out of the lane instead of backing into the wall
          if ((me.x < REP.ARENA.minX + 40 || me.x > REP.ARENA.maxX - 40) && chance(0.04)) this.dodge(toward);
          break;
        case 'circle':
          // footsies: step in and out at the edge of range, testing the guard
          if (this.frame % 40 < 20) out.mx = adx > idealRange * 0.9 ? toward * 0.7 : 0;
          else out.mx = adx < idealRange * 1.4 ? -toward * 0.7 : 0;
          break;
        case 'guard':
          if (this.planTime > 0 && chance(0.5)) out.block = me.stamina > 15;
          break;
        case 'hold':
        default:
          if (adx > idealRange * 1.6) out.mx = toward * 0.5;
          break;
      }

      // ---- finish combos the AI started ----
      if (me.state === 'attack' && me.move && me.move.kind === 'light' && this.comboWanted > 0 && this.pressedFor !== me.attackSerial) {
        const t = me.stateTime, m = me.move;
        if (t >= m.startup + m.active - 1) {
          this.pressedFor = me.attackSerial;
          // On hit, continue; on whiff, usually stop (unless it's a mistake).
          if (me.moveHit ? chance(this.diff.confirm) || this.comboWanted > 1 : chance(this.diff.mistake)) {
            if (me.moveHit && this.comboWanted === 1 && me.heavyCooldown <= 0 && chance(0.4 * this.pers.heavy)) this.press('heavy', 8);
            else this.press('light', 8);
          }
          this.comboWanted--;
        }
      }
    }

    setPlan(plan, frames) { this.plan = plan; this.planTime = frames; }

    dodge(toward) {
      const me = this.self;
      if (me.stamina < 10 || !me.canAct) return;
      if (chance(0.6) && me.dodgeCool <= 0) {
        // front/back dodge, then often strike out of it
        this.out.dodge = chance(0.5) ? 1 : -1;
        if (chance(this.diff.punish * 0.7)) this.press(chance(0.75) ? 'light' : 'heavy', 34);
      } else {
        this.out.dash = -toward;
      }
      this.blockUntil = 0;
    }

    attack(adx, lightReach, heavyReach, grabReach, punish) {
      const me = this.self;
      const P = this.pers, D = this.diff;
      // Grab turtles.
      if (adx < grabReach && me.grabCooldown <= 0 && (this.oppBlockFrames > 12 || chance(0.12 * P.grab))) {
        this.press('grab', 10);
        return;
      }
      const heavyOk = me.heavyCooldown <= 0 && adx < heavyReach;
      if (heavyOk && (chance(0.22 * P.heavy) || (punish && adx > lightReach && chance(0.6)))) {
        this.press('heavy', 10);
        return;
      }
      // a low string now and then (opens up a turtling guard)
      if (adx < me.moves.low[0].hitbox.x1 * me.scale * 1.05 && chance(0.16 + (this.oppBlockFrames > 8 ? 0.25 : 0))) {
        this.crouchUntil = this.frame + 26;
        this.press('light', 10);
        if (chance(D.confirm * 0.6)) this.press('heavy', 30);
        return;
      }
      if (adx < lightReach * (chance(D.mistake) ? 1.5 : 1.05)) {
        this.press('light', 10);
        const max = me.moves.light.length - 1;
        this.comboWanted = Math.min(max, Math.floor(rand(0, max + 1) * (0.6 + D.confirm * 0.5)));
      }
    }

    decide(P, adx, adz, lightReach, heavyReach, grabReach, idealRange) {
      const me = this.self, pers = this.pers, D = this.diff;
      this.nextThink = Math.round(rand(D.think[0], D.think[1]) * pers.patience);
      if (!me.canAct) return;

      // Hesitation: sometimes simply do nothing for a beat (an opening).
      if (chance(D.mistake * 0.6)) { this.setPlan('hold', 20); return; }

      const helpless = HELPLESS[P.state];
      if (helpless && (P.state === 'down' || P.state === 'getup' || P.state === 'knockdown')) {
        // Don't run into an invulnerable opponent: wait at range.
        this.setPlan(adx < idealRange ? 'retreat' : 'hold', 20);
        return;
      }
      if (P.state === 'stunned' && adx < heavyReach && adz < 16) {
        // Guard broken: free hit.
        this.attack(adx, lightReach, heavyReach, grabReach, true);
        return;
      }

      const inRange = adx < lightReach * 1.05 && adz < 16;
      const lowStamina = me.stamina < 25;
      const hpRatio = me.hp / me.maxHp, oppRatio = P.hp / P.maxHp;
      let aggro = D.aggro * pers.attack * (hpRatio < oppRatio - 0.25 ? 1.2 : 1);

      if (inRange && chance(clamp(0.55 * aggro, 0.1, 0.92))) {
        this.attack(adx, lightReach, heavyReach, grabReach, false);
        this.setPlan('hold', 12);
        return;
      }
      const r = Math.random();
      if (!lowStamina && chance(clamp(0.32 * aggro, 0.1, 0.7))) { this.setPlan('engage', rand(40, 80)); return; }
      if (lowStamina && chance(0.5)) this.setPlan('retreat', rand(25, 50));
      else if (adx > idealRange * 1.1 || adz > 16) this.setPlan(r < 0.15 * pers.circle ? 'circle' : 'approach', rand(25, 60));
      else if (r < 0.18 * pers.circle) { this.circleDir = chance(0.5) ? 1 : -1; this.setPlan('circle', rand(20, 45)); }
      else if (r < 0.18 * pers.circle + 0.14 * pers.retreat) this.setPlan('retreat', rand(15, 35));
      else if (r < 0.5) this.setPlan('guard', rand(12, 30));
      else this.setPlan('approach', rand(15, 30));
      // Occasional jump-in for variety.
      if (adx > lightReach * 1.3 && adx < lightReach * 2.6 && chance(0.05 * aggro) && me.grounded) {
        this.out.jump = true;
        this.press('light', 40);
      }
    }
  }

  AI.DIFFICULTY = DIFFICULTY;
  AI.PERSONALITY = PERSONALITY;
  REP.AI = AI;
})();
