/* REPERCUSSION — Fighter: physical state, state machine and pose generation.
 * Rendering lives in renderer.js; hit resolution lives in combat.js.
 *
 * States
 *   idle, walk, jump, dash          free movement
 *   attack                          performing this.move (startup → active → recovery)
 *   block, blockstun                guarding
 *   hitstun, stunned                interrupted (stunned = guard broken / dizzy)
 *   grab, throw, thrown             grappling
 *   knockdown, down, getup          launched → lying → standing (invulnerable)
 *   victory, defeat                 end of round
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp, easeOutCubic, easeInOutSine } = REP.U;
  const { Pose, Anim } = REP;

  /** Global figure size (world units per body unit). */
  const FIGURE_SCALE = 1.32;
  const ARENA = { minX: 60, maxX: 1340, minZ: 0, maxZ: 130, width: 1400, depth: 130 };
  const GRAVITY = 0.42;

  /** Universal grab, shared by every fighter. */
  const GRAB = { name: 'Grab', startup: 7, active: 4, recovery: 28, range: 34, damage: 120, throwFrames: 46, impactFrame: 33 };

  const INVULNERABLE = { knockdown: 1, down: 1, getup: 1, thrown: 1, defeat: 1, victory: 1 };
  const FREE = { idle: 1, walk: 1 };

  let nextId = 1;

  class Fighter {
    constructor(charId, side, opts = {}) {
      this.id = nextId++;
      this.def = REP.Characters.get(charId);
      this.charId = this.def.id;
      this.weapon = REP.Weapons[this.def.weapon] || REP.Weapons.katana;
      this.side = side;            // 0 = player one / left, 1 = opponent / right
      this.isAI = !!opts.ai;
      this.name = this.def.name;
      this.look = this.def.look;
      this.scale = (this.look.scale || 1) * FIGURE_SCALE;

      this.x = side === 0 ? 560 : 840;
      this.z = 65;
      this.y = 0;                  // height above ground (positive = up)
      this.vx = 0; this.vz = 0; this.vy = 0;
      this.facing = side === 0 ? 1 : -1;

      const st = this.def.stats;
      this.maxHp = Math.round(1000 * (opts.hpMul || 1) * (0.9 + (st.defense || 3) * 0.035));
      this.hp = this.maxHp;
      this.hpGhost = this.hp;
      this.maxStamina = 100; this.stamina = this.maxStamina;

      this.state = 'idle';
      this.stateTime = 0;
      this.staminaDelay = 0;
      this.dashDir = 0;
      this.move = null;
      this.comboIndex = 0;
      this.hitTargets = new Set();
      this.moveHit = false;        // current move connected (enables cancels)
      this.stunFrames = 0;
      this.guardBroken = 0;
      this.heavyCooldown = 0;
      this.grabCooldown = 0;
      this.comboTaken = 0;         // consecutive hits received
      this.flash = 0;
      this.dead = false;
      this.victim = null;
      this.grabbedBy = null;
      this.lastHitHeavy = false;
      this.bodyRot = 0;
      this.bleed = 0;
      this.swift = this.weapon.specials.includes('swift');

      this.time = Math.random() * 10;
      this.seed = Math.random() * 6;
      this.walkPhase = 0;

      this.guard = Pose.make(this.weapon.guard_pose);
      this.pose = Pose.make(this.weapon.guard_pose);
      this._target = Pose.make();
      this._prevPose = Pose.make();
      this.blendIn = 0;
      this.joints = {};
      this.solve();
    }

    setState(s) {
      if (this.state === s && s !== 'attack') return;
      Pose.copy(this.pose, this._prevPose); // blend out of the previous pose
      this.blendIn = 1;
      this.state = s;
      this.stateTime = 0;
    }

    get grounded() { return this.y <= 0.001; }
    get invulnerable() { return !!INVULNERABLE[this.state] || (this.state === 'dash' && this.stateTime < 9); }
    get canAct() { return !!FREE[this.state] || this.state === 'block'; }
    get walkSpeed() { return 2.5 * (0.78 + (this.def.stats.mobility || 3) * 0.07); }
    get height() { return (this.state === 'down' || this.state === 'knockdown' ? 30 : 118) * this.scale; }

    /** Current attack phase: 'startup' | 'active' | 'recovery' | null. */
    get phase() {
      const m = this.move;
      if (this.state !== 'attack' || !m) return null;
      const t = this.stateTime;
      if (t <= m.startup) return 'startup';
      if (t <= m.startup + m.active) return 'active';
      return 'recovery';
    }

    /* ------------------------------------------------------------
     * Control: called once per step with an input source exposing
     * intent() and consume(action). Player and AI use the same API.
     * ------------------------------------------------------------ */
    control(src, opp) {
      if (this.dead || this.state === 'victory' || this.state === 'defeat') return;
      const it = src.intent();
      const st = this.state;

      // Face the opponent while free.
      if ((FREE[st] || st === 'block' || st === 'blockstun') && opp) {
        const dx = opp.x - this.x;
        if (Math.abs(dx) > 4) this.facing = dx > 0 ? 1 : -1;
      }

      // ---- combo chaining inside an attack ----
      if (st === 'attack') {
        const m = this.move;
        const t = this.stateTime;
        const chainOpen = t >= m.startup + m.active - 1 && t <= m.startup + m.active + m.recovery * 0.75;
        if (chainOpen) {
          const list = this.weapon.moves.light;
          if (m.kind === 'light' && this.comboIndex < list.length - 1 && src.consume('light')) {
            this.startAttack(list[this.comboIndex + 1], this.comboIndex + 1);
            return;
          }
          if (m.kind === 'light' && this.moveHit && this.heavyCooldown <= 0 && src.consume('heavy')) {
            this.startAttack(this.weapon.moves.heavy, 0);
            return;
          }
        }
        return;
      }

      // ---- airborne: one aerial attack ----
      if (st === 'jump') {
        if (src.consume('light') || src.consume('heavy')) this.startAttack(this.weapon.moves.air, 0);
        return;
      }

      if (!this.canAct) return;

      // ---- actions (priority: grab > heavy > light) ----
      if (this.grounded) {
        if (this.grabCooldown <= 0 && src.consume('grab')) { this.startGrab(); return; }
        if (this.heavyCooldown <= 0 && src.consume('heavy')) { this.startAttack(this.weapon.moves.heavy, 0); return; }
        if (src.consume('light')) { this.startAttack(this.weapon.moves.light[0], 0); return; }
      }

      // ---- blocking ----
      if (it.block && this.grounded && this.guardBroken <= 0 && this.stamina > 0) {
        if (st !== 'block') { this.setState('block'); this.vx = 0; this.vz = 0; }
        // slow guarded shuffle in depth only
        this.vz = it.mz * this.walkSpeed * 0.25;
        return;
      }
      if (st === 'block') this.setState('idle');

      // ---- movement ----
      if (it.dash && this.grounded && this.stamina >= 8) { this.startDash(it.dash); return; }
      let mx = it.mx, mz = it.mz;
      if (mx && mz) { mx *= 0.8; mz *= 0.8; }
      const speed = this.walkSpeed;
      // walking backwards is slower
      const back = mx && Math.sign(mx) !== this.facing ? 0.82 : 1;
      this.vx = mx * speed * back;
      this.vz = mz * speed * 0.7;
      if (mx || mz) this.setState('walk'); else this.setState('idle');
      if (it.jump && this.grounded) {
        this.vy = 7.4 + (this.def.stats.mobility || 3) * 0.3;
        this.vx = it.mx * speed * 1.25;
        this.vz = it.mz * speed * 0.5;
        this.setState('jump');
        this.sfx('jump');
      }
    }

    /* ------------------------------------------------------------ */
    startAttack(move, comboIndex) {
      this.attackSerial = (this.attackSerial || 0) + 1;
      this.move = move;
      this.comboIndex = comboIndex;
      this.hitTargets.clear();
      this.moveHit = false;
      this.trail = [];
      this.setState('attack');
      if (this.grounded) { this.vx = 0; this.vz *= 0.3; }
      this.stamina = Math.max(0, this.stamina - (move.staminaCost || 0));
      this.staminaDelay = 24;
      if (move.kind === 'heavy') this.heavyCooldown = move.cooldown || 0;
      this.sfx(move.kind === 'heavy' ? 'heavyWindup' : null);
    }

    startGrab() {
      this.setState('grab');
      this.vx = 0; this.vz = 0;
      this.grabCooldown = 40;
      this.moveHit = false;
    }

    startDash(dir) {
      this.setState('dash');
      this.dashDir = dir;
      this.vx = dir * this.walkSpeed * (2.6 + (this.def.stats.mobility || 3) * 0.16);
      this.vz = 0;
      this.stamina = Math.max(0, this.stamina - (this.swift ? 4 : 8));
      this.staminaDelay = 30;
      this.sfx('dash');
    }

    /** Sidestep in depth (used by the AI's dodge). */
    startSidestep(dirZ) {
      this.setState('dash');
      this.dashDir = 0;
      this.vx = 0;
      this.vz = dirZ * 5.2;
      this.stamina = Math.max(0, this.stamina - 8);
      this.staminaDelay = 30;
      this.sfx('dash');
    }

    /* ------------------------------------------------------------
     * Reactions (called by combat.js)
     * ------------------------------------------------------------ */
    takeHit(stun, kbx, heavy) {
      this.setState('hitstun');
      this.stunFrames = stun;
      this.vx = kbx;
      this.vz = 0;
      this.lastHitHeavy = heavy;
      this.flash = 4;
      this.move = null;
    }

    takeBlock(stun, kbx) {
      this.setState('blockstun');
      this.stunFrames = stun;
      this.vx = kbx;
      this.flash = 2;
    }

    guardBreak() {
      this.setState('stunned');
      this.stunFrames = 70;
      this.guardBroken = 70;
      this.stamina = 0;
      this.staminaDelay = 50;
      this.vx = -this.facing * 3;
    }

    knockDown(kbx, lift) {
      this.setState('knockdown');
      this.vx = kbx;
      this.vy = lift;
      this.vz = 0;
      this.y = Math.max(this.y, 0.01);
      this.flash = 5;
      this.move = null;
      if (this.victim) { this.victim = null; }
    }

    /* ------------------------------------------------------------
     * Simulation
     * ------------------------------------------------------------ */
    update() {
      if (this.state !== 'thrown') this.bodyRot = 0;
      this.time += 1 / 60;
      this.stateTime++;
      if (this.flash > 0) this.flash--;
      if (this.heavyCooldown > 0) this.heavyCooldown--;
      if (this.grabCooldown > 0) this.grabCooldown--;
      if (this.guardBroken > 0) this.guardBroken--;
      if (this.staminaDelay > 0) this.staminaDelay--;
      else if (this.state === 'block') this.stamina = Math.max(0, this.stamina - 0.04);
      else this.stamina = Math.min(this.maxStamina, this.stamina + (this.swift ? 0.56 : 0.4));
      // bleeding wounds drain a little health (never lethal)
      if (this.bleed > 0) {
        this.bleed--;
        if (this.hp > 1 && this.bleed % 4 === 0) this.hp -= 1;
        if (this.bleed % 9 === 0 && REP.Game.effects) REP.Game.effects.drip(this);
      }
      // health "ghost" drains slowly behind real damage
      if (this.hpGhost > this.hp) this.hpGhost = Math.max(this.hp, this.hpGhost - this.maxHp * 0.004);
      else this.hpGhost = this.hp;

      this.updateState();
      // Chain weapons extend while swinging and go slack otherwise.
      let ext = 0;
      if (this.state === 'attack' && this.move) {
        const m = this.move, t = this.stateTime;
        if (t >= m.swingStart && t <= m.startup + m.active + 4) ext = 1;
      }
      this.extend = (this.extend || 0) + (ext - (this.extend || 0)) * (ext ? 0.6 : 0.15);
      if (this.state !== 'thrown') this.physics();
      this.buildPose();
      this.solve();
    }

    updateState() {
      const t = this.stateTime;
      switch (this.state) {
        case 'attack': {
          const m = this.move;
          const total = m.startup + m.active + m.recovery;
          // lunge forward around the strike
          if (m.lunge && t >= m.startup - 3 && t <= m.startup + m.active) {
            this.vx = this.facing * m.lunge;
          } else if (this.grounded) this.vx *= 0.75;
          if (m.hop && t === m.startup - 2) this.vy = m.hop;
          if (t === m.startup) this.sfx(m.kind === 'heavy' ? 'swingHeavy' : 'swing');
          if (t >= total || (m.air && this.grounded && t > m.startup + m.active)) {
            this.move = null;
            this.setState(this.grounded ? 'idle' : 'jump');
          }
          break;
        }
        case 'dash':
          this.vx *= 0.86; this.vz *= 0.84;
          if (t >= 15) { this.vx = 0; this.vz = 0; this.setState('idle'); }
          break;
        case 'hitstun':
        case 'blockstun':
          this.vx *= 0.86;
          if (t >= this.stunFrames) {
            this.comboTaken = 0;
            this.setState('idle');
          }
          break;
        case 'stunned':
          this.vx *= 0.85;
          if (t >= this.stunFrames) { this.comboTaken = 0; this.setState('idle'); }
          break;
        case 'grab':
          if (t > GRAB.startup + GRAB.active + GRAB.recovery) this.setState('idle');
          break;
        case 'throw': {
          const v = this.victim;
          if (v) {
            const k = t / GRAB.throwFrames;
            // carry the victim along an arc over the head and slam them forward
            let ox, oy;
            if (k < 0.45) { const e = easeInOutSine(k / 0.45); ox = 30 - 24 * e; oy = 10 + 80 * e; }
            else { const e = easeOutCubic(clamp((k - 0.45) / 0.27, 0, 1)); ox = 6 + 46 * e; oy = 90 - 90 * e; }
            v.bodyRot = this.facing * Math.PI * 0.85 * clamp(k / 0.7, 0, 1);
            v.x = this.x + this.facing * ox * this.scale / FIGURE_SCALE;
            v.y = Math.max(0, oy);
            v.z = this.z;
            v.facing = -this.facing;
            if (t === GRAB.impactFrame && REP.Combat) REP.Combat.throwImpact(this, v);
          }
          if (t >= GRAB.throwFrames) { this.victim = null; this.setState('idle'); }
          break;
        }
        case 'thrown':
          if (!this.grabbedBy || this.grabbedBy.state !== 'throw') this.knockDown(0, 2);
          break;
        case 'knockdown':
          this.vx *= 0.985;
          if (this.grounded && t > 4) {
            this.vx = 0;
            this.setState(this.dead ? 'defeat' : 'down');
            this.sfx('thud');
            if (REP.Game.effects) REP.Game.effects.dust(this.x, this.z, 10, 1.4);
            if (REP.Renderer) REP.Renderer.addShake(4);
          }
          break;
        case 'down':
          if (t >= 38) this.setState('getup');
          break;
        case 'getup':
          if (t >= 26) { this.comboTaken = 0; this.setState('idle'); }
          break;
        case 'defeat':
        case 'victory':
          this.vx *= 0.8;
          break;
        default: break;
      }
    }

    physics() {
      this.x += this.vx;
      this.z += this.vz;
      if (this.y > 0 || this.vy > 0) {
        this.y += this.vy;
        this.vy -= GRAVITY;
        if (this.y <= 0) {
          this.y = 0; this.vy = 0;
          if (this.state === 'jump') { this.setState('idle'); this.vx = 0; this.vz = 0; this.sfx('land'); }
        }
      }
      if (this.state === 'idle') { this.vx *= 0.6; this.vz *= 0.6; }
      // walls
      if (this.x < ARENA.minX || this.x > ARENA.maxX) {
        this.x = clamp(this.x, ARENA.minX, ARENA.maxX);
        if (this.state === 'knockdown' && Math.abs(this.vx) > 4) {
          // wall splat: bounce back a little
          this.vx = -this.vx * 0.3;
          if (REP.Renderer) REP.Renderer.addShake(5);
        }
      }
      this.z = clamp(this.z, ARENA.minZ, ARENA.maxZ);
    }

    /* ------------------------------------------------------------
     * Pose generation
     * ------------------------------------------------------------ */
    buildPose() {
      const t = this.time, g = this.guard, out = this._target, st = this.stateTime;
      switch (this.state) {
        case 'walk': {
          const sp = Math.min(1, Math.hypot(this.vx, this.vz) / this.walkSpeed);
          const dir = Math.sign(this.vx * this.facing) || 0;
          this.walkPhase += 0.2 * sp + 0.02;
          Anim.walk(g, this.walkPhase, Math.max(0.55, sp), dir, out);
          break;
        }
        case 'dash': Anim.dash(g, this.dashDir ? Math.sign(this.dashDir * this.facing) : 0, out); break;
        case 'jump': Anim.jump(g, this.vy, out); break;
        case 'attack': {
          const m = this.move;
          const total = m.startup + m.active + m.recovery;
          const base = this.grounded || !m.air ? g : Anim.jump(g, this.vy, {});
          Pose.sample(m.track, clamp(st / total, 0, 1), base, out);
          break;
        }
        case 'block': case 'blockstun': {
          Anim.block(g, out);
          if (this.state === 'blockstun') out.hx -= 3;
          out.hy += Math.sin(t * 2.5) * 0.8;
          break;
        }
        case 'hitstun': Anim.hit(g, st / Math.max(1, this.stunFrames), this.lastHitHeavy, out); break;
        case 'stunned': {
          Anim.hit(g, 0.5, true, out);
          out.lean = -0.2 + Math.sin(t * 5) * 0.25;
          out.head = Math.sin(t * 5 + 1) * 0.35;
          out.hx += Math.sin(t * 5) * 4;
          out.w = 1.2;
          out.hFx = 4; out.hFy = 38;
          break;
        }
        case 'grab': Anim.grabbing(g, clamp(st / (GRAB.startup + GRAB.active + 8), 0, 1), out); break;
        case 'throw': Anim.throwing(g, clamp(st / GRAB.throwFrames, 0, 1), out); break;
        case 'thrown': Anim.held(g, t, out); break;
        case 'knockdown': Anim.knockdown(g, clamp(st / 18, 0, 1), out); break;
        case 'down': Anim.knockdown(g, 1, out); out.head += Math.sin(t * 2) * 0.05; break;
        case 'defeat': Anim.knockdown(g, 1, out); break;
        case 'getup': Anim.getup(g, clamp(st / 26, 0, 1), out); break;
        case 'victory': Anim.victory(g, st / 60, this.weapon.victory || 'raise', out); break;
        default: Anim.idle(g, t, this.seed, out);
      }
      // Smoothly blend out of the previous state's pose.
      if (this.blendIn > 0) {
        const rate = this.state === 'attack' || this.state === 'hitstun' ? 0.5 : 0.22;
        this.blendIn = Math.max(0, this.blendIn - rate);
        Pose.blend(out, this._prevPose, this.blendIn, this.pose);
      } else {
        Pose.copy(out, this.pose);
      }
    }

    solve() {
      REP.solvePose(this.pose, this.facing, this.scale, this.weapon.grip, this.weapon.gripSep || 10, this.joints);
    }

    sfx(name) { if (name && REP.Audio && REP.Audio.play) REP.Audio.play(name); }
  }

  REP.Fighter = Fighter;
  REP.ARENA = ARENA;
  REP.FIGURE_SCALE = FIGURE_SCALE;
  REP.GRAB = GRAB;
})();
