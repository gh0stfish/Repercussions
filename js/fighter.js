/* REPERCUSSION — Fighter: physical state, state machine and pose generation.
 * Rendering lives in renderer.js; hit resolution lives in combat.js.
 *
 * States
 *   idle, walk, crouch, jump, dash  free movement (one combat lane: no free depth)
 *   dodge                           front/back evasion out of the lane and back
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
  /** Fighters stand on one combat lane. Depth is only used by the front/back
   *  dodge, which steps out of the lane (towards or away from the camera)
   *  and returns: the background is never a movement surface. */
  const LANE_Z = 65;
  const DODGE = {
    frames: 26,     // whole evasion
    out: 7,         // frames to reach the dodge depth
    back: 15,       // frame the fighter starts returning to the lane
    dz: 54,         // depth travelled (out of reach of every attack)
    invuln: [2, 14],// frames that evade (readable, fair window)
    cancel: 13,     // a strike can be thrown from here (dodge follow-up)
    cost: 10,       // stamina
    cooldown: 12    // frames after a dodge before the next
  };
  const CROUCH_H = 72; // body units (standing: 118)
  const GRAVITY = 0.42;

  /* Movement feel (per 60 Hz step). Speeds stay as they were; only how
   * quickly fighters reach and leave them changes. */
  const MOVE = {
    accel: 0.3,        // share of walk speed gained per frame (full speed in ~4 frames)
    decel: 0.4,        // share of walk speed shed per frame when releasing (stop in ~3 frames)
    turn: 0.55,        // per-frame change when reversing direction (quick skid)
    airAccel: 0.045,   // limited air steering (committed, not floaty)
    airMax: 1.15,      // max air drift relative to walk speed
    jumpSquat: 3,      // take-off frames (crouch before leaving the ground)
    apexBand: 1.0,     // |vy| below this = apex: lighter gravity for a little hang time
    apexGravity: 0.7,
    fallGravity: 1.3,  // falls slightly faster than it rises (weight)
    maxFall: 13,
    landDip: 10,       // frames of landing compression (visual)
    dashFrames: 16,
    dashCancel: 10     // dash can be cancelled into an action from this frame
  };

  /* Blend-in time (frames) when entering a state; the previous pose fades
   * out with an ease-out curve so transitions never snap. */
  const BLEND = { idle: 6, walk: 5, jump: 4, dash: 3, block: 3, blockstun: 2, hitstun: 2, stunned: 3, grab: 3, throw: 3, thrown: 4, knockdown: 4, down: 4, getup: 4, victory: 8, defeat: 4, scripted: 4 };

  const TAU = Math.PI * 2;
  const wrapAngle = (a) => { a = (a || 0) % TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
  const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

  /** Universal grab, shared by every fighter. */
  const GRAB = { name: 'Grab', startup: 7, active: 4, recovery: 28, range: 34, damage: 120, throwFrames: 46, impactFrame: 33 };

  const INVULNERABLE = { knockdown: 1, down: 1, getup: 1, thrown: 1, defeat: 1, victory: 1 };
  const FREE = { idle: 1, walk: 1, crouch: 1 };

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
      this.z = LANE_Z;
      this.y = 0;                  // height above ground (positive = up)
      this.vx = 0; this.vz = 0; this.vy = 0;
      this.facing = side === 0 ? 1 : -1;

      const st = this.def.stats;
      this.maxHp = Math.round(1000 * (opts.hpMul || 1) * (this.def.hpMul || 1) * (0.9 + (st.defense || 3) * 0.035));
      // custom fighters (and Story mode boosts) scale damage, speed and stamina use
      this.dmgMul = (this.def.dmgMul || 1) * (opts.dmgMul || 1);
      this.speedMul = this.def.speedMul || 1;
      this.staMul = this.def.staMul || 1;
      this.throwMul = (this.def.throwMul || 1) * this.dmgMul;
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
      this.spamHeat = {};          // recent uses per move (anti-spam), cools over ~2s
      this.spamP = 0;              // penalty level of the current attack (0 = none)
      this.spamRec = 0;            // extra recovery frames from that penalty
      this.flash = 0;
      this.dead = false;
      this.victim = null;
      this.grabbedBy = null;
      this.lastHitHeavy = false;
      this.bodyRot = 0;
      this.bleed = 0; this.burn = 0;
      this.swift = this.weapon.specials.includes('swift');
      this.phantom = this.weapon.specials.includes('phantom');

      this.time = Math.random() * 10;
      this.seed = Math.random() * 6;
      this.walkPhase = 0;

      // Martial art: stance, footwork, idle rhythm, dash style and the
      // light string (weapon strikes woven with kicks, knees, sweeps...).
      this.artId = REP.Arts.idOf(this.def);
      this.art = REP.Arts.of(this.def);
      this.moves = REP.Arts.movesFor(this.def, this.weapon);
      this.gait = REP.Arts.GAITS[this.art.gait] || REP.Arts.GAITS.walk;
      this.guard = Pose.make(this.weapon.guard_pose);
      Pose.add(this.guard, this.art.stance || {});
      this.pose = Pose.copy(this.guard, {});
      this.dashStyle = 'run';
      this.dashFrames = MOVE.dashFrames;
      this._target = Pose.make();
      this._prevPose = Pose.make();
      this.blendIn = 0;
      this.joints = {};
      this.blendDur = 1;
      this.jumpSquat = 0;       // take-off frames remaining
      this.jumpVx = 0; this.jumpVz = 0;
      this.landT = 0;           // landing dip timer (visual)
      this.landLag = 0;         // frames of landing recovery (no actions)
      this.queued = null;       // attack pressed early during an attack (combo buffer)
      this.queuedT = 0;
      this.heldMx = 0; this.heldBlock = false;
      this.hitHigh = false;     // last hit landed high (head snaps) vs body (folds)
      this.blockHeavy = false;
      this.bounced = false;     // knockdown ground bounce used
      this.rollDir = 0;         // getup roll direction (world x)
      this.downTime = 38;
      this.hitShake = 0;        // victim shudder during hit-stop (visual)
      this._tmpPose = Pose.make();
      // Motion afterimages: a small ring of recent poses, recorded only
      // during fast motion (swings, kicks, dashes). Preallocated.
      this.ghosts = [];
      for (let i = 0; i < 4; i++) this.ghosts.push({ x: 0, y: 0, z: 0, age: 99, pose: Pose.make() });
      this.ghostHead = 0;
      // Secondary motion: head and torso lag behind the body slightly and
      // settle with a damped spring, so movement flows instead of locking.
      this.sec = { lean: 0, lv: 0, head: 0, hv: 0, hy: 0, yv: 0 };
      this.parryT = 0;          // frames since block was pressed (parry window)
      this.dodgeDir = 0;        // +1 towards the camera, -1 into the scene
      this.dodgeCool = 0;
      this.crouchBlock = false; // guarding low
      this.riposteT = 0;        // window after a parry: the next strike is a riposte
      this.fromDodge = false;   // the current attack was thrown out of a dodge
      this.solve();
      // Previous-step snapshot for render interpolation.
      this.prev = { x: this.x, y: this.y, z: this.z, bodyRot: 0, pose: Pose.copy(this.pose, {}) };
    }

    /** Called at the start of every simulation step (render interpolation). */
    snapshot() {
      const p = this.prev;
      p.x = this.x; p.y = this.y; p.z = this.z; p.bodyRot = this.bodyRot;
      Pose.copy(this.pose, p.pose);
    }

    setState(s) {
      if (this.state === s && s !== 'attack' && s !== 'scripted') return;
      Pose.copy(this.pose, this._prevPose); // blend out of the previous pose
      this._prevPose.rot = wrapAngle(this._prevPose.rot); // a finished flip is upright again
      this.blendIn = 1;
      this.blendDur = BLEND[s] || 4;
      if (s !== 'attack') { this.queued = null; this.queuedT = 0; }
      this.state = s;
      this.stateTime = 0;
      if (s !== 'dash') this.dashStrike = null;
    }

    get grounded() { return this.y <= 0.001; }
    get invulnerable() {
      if (this.untouchable) return true;
      if (this.state === 'scripted' && this.script && this.script.invuln && this.script.invuln(this.stateTime)) return true;
      if (this.state === 'dodge') return this.stateTime >= DODGE.invuln[0] && this.stateTime <= DODGE.invuln[1];
      if (this.state === 'dash' && this.dashStrike) return true;
      return !!INVULNERABLE[this.state] || (this.state === 'dash' && this.stateTime < (this.dashFrames > MOVE.dashFrames ? 13 : 9));
    }
    get canAct() { return !!FREE[this.state] || this.state === 'block'; }
    get walkSpeed() { return 2.5 * (0.78 + (this.def.stats.mobility || 3) * 0.07) * (this.speedMul || 1); }
    get height() { return (this.state === 'down' || this.state === 'knockdown' ? 30 : this.crouched ? CROUCH_H : 118) * this.scale; }
    /** Low profile: crouching, guarding low, or in a crouching strike. */
    get crouched() {
      const s = this.state;
      return s === 'crouch' || ((s === 'block' || s === 'blockstun') && this.crouchBlock) || (s === 'attack' && !!(this.move && this.move.crouch));
    }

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
      // Time Lock: frozen in place; no movement, attacks, guard or evasion.
      // The world keeps running and the lock always expires (game.js).
      if (this.timeLock > 0) { this.heldMx = 0; this.heldBlock = false; return; }
      const it = src.intent();
      const st = this.state;
      this.heldMx = it.mx; this.heldBlock = !!it.block;
      const crouchHeld = !!it.crouch;
      const backHeld = !!it.mx && Math.sign(it.mx) === -this.facing;

      // Face the opponent while free.
      if ((FREE[st] || st === 'block' || st === 'blockstun') && opp) {
        const dx = opp.x - this.x;
        if (Math.abs(dx) > 4) this.facing = dx > 0 ? 1 : -1;
      }

      // ---- inside an attack: combo routes, buffered presses, late cancels ----
      if (st === 'attack') {
        const m = this.move;
        const t = this.stateTime;
        const total = m.startup + m.active + m.recovery;
        const chainOpen = t >= m.startup + m.active - 1 && t <= m.startup + m.active + m.recovery * 0.75;
        const ground = m.kind === 'light' && !m.air;
        // Presses made early in a swing are held until the chain window opens,
        // so fast inputs are never silently dropped (rules are unchanged).
        if (!chainOpen && ground && t >= 2 && !this.queued) {
          if (src.consume('light')) { this.queued = 'light'; this.queuedT = 18; }
          else if (src.consume('heavy')) { this.queued = 'heavy'; this.queuedT = 18; }
        }
        if (chainOpen && ground) {
          const M = this.moves;
          // only take a press when it can be used; otherwise it stays buffered
          let next = null, nextI = 0, route = this.route;
          if (m.low) {
            // low route: low → low, or rise back into the standing string
            if (crouchHeld && m.comboIndex < M.low.length - 1) { next = M.low[m.comboIndex + 1]; nextI = m.comboIndex + 1; route = 'low'; }
            else if (!crouchHeld) { nextI = Math.min(1, M.light.length - 1); next = M.light[nextI]; route = 'mix'; }
          } else if (crouchHeld) { next = M.low[0]; nextI = 0; route = 'mix'; } // high → low
          else if (this.comboIndex < M.light.length - 1) { nextI = this.comboIndex + 1; next = M.light[nextI]; }
          if (next && (this.queued === 'light' || src.consume('light'))) {
            this.startAttack(next, nextI);
            this.route = route;
            return;
          }
          if (this.moveHit && this.heavyCooldown <= 0 && (this.queued === 'heavy' || src.consume('heavy'))) {
            // the finisher depends on the direction held: low reap, rising strike, or the heavy
            const fin = crouchHeld ? M.sweep : backHeld ? M.rising : M.heavy;
            this.startAttack(fin, 0, { finisher: true });
            return;
          }
        }
        // Light attacks can be guarded out of in the last third of recovery.
        // Heavy attacks stay fully committed.
        if (ground && it.block && t >= total - Math.ceil(m.recovery * 0.35) && this.guardBroken <= 0 && this.stamina > 0) {
          this.move = null;
          this.parryWindow = 0; // cancelling into guard never parries
          this.crouchBlock = crouchHeld;
          this.setState('block');
          return;
        }
        return;
      }

      // ---- airborne: limited steering + one aerial attack ----
      if (st === 'jump') {
        if (this.jumpSquat > 0) return; // still taking off
        const sp = this.walkSpeed;
        this.vx = approach(this.vx, it.mx * sp * MOVE.airMax, sp * MOVE.airAccel);
        if (src.consume('light') || src.consume('heavy')) this.startAttack(this.moves.air, 0);
        return;
      }

      // ---- dodge: committed evasion; the tail can be cancelled into a strike ----
      if (st === 'dodge') {
        // Strike out of a dodge: a DASH STRIKE that bursts back into the lane
        // and closes the distance, slipping past long-range pokes on the way.
        if (this.stateTime >= DODGE.out - 1) {
          if (src.consume('light')) { this.startDashStrike(this.moves.light[0], opp); return; }
          if (this.heavyCooldown <= 0 && src.consume('heavy')) { this.startDashStrike(this.moves.heavy, opp); return; }
        }
        return;
      }

      // ---- end of a dash can be cancelled into an action ----
      const dashCancel = st === 'dash' && this.stateTime >= MOVE.dashCancel + (this.dashFrames - MOVE.dashFrames) && this.grounded;
      if (!this.canAct && !dashCancel) return;

      // ---- landing recovery ----
      if (this.landLag > 0) {
        this.vx = approach(this.vx, 0, this.walkSpeed * MOVE.decel);
        return;
      }

      // ---- front/back dodge ----
      if (it.dodge && this.grounded && this.dodgeCool <= 0 && this.stamina >= DODGE.cost && this.guardBroken <= 0) {
        this.startDodge(it.dodge);
        if (src.ack) src.ack('dodge');
        return;
      }

      // ---- actions (priority: grab > heavy > light); crouch and back change them ----
      if (this.grounded) {
        if (crouchHeld && REP.Chi && REP.Chi.ready(this) && src.consume('grab')) { REP.Chi.cast(REP.Game, this, opp); return; }
        if (this.grabCooldown <= 0 && !crouchHeld && src.consume('grab')) { this.startGrab(); return; }
        if (this.heavyCooldown <= 0 && src.consume('heavy')) {
          this.startAttack(crouchHeld ? this.moves.sweep : backHeld ? this.moves.rising : this.moves.heavy, 0);
          return;
        }
        if (src.consume('light')) {
          if (crouchHeld) { this.startAttack(this.moves.low[0], 0); this.route = 'low'; }
          else this.startAttack(this.moves.light[0], 0);
          return;
        }
      }

      // ---- blocking (hold DOWN as well to guard low) ----
      if (it.block && this.grounded && this.guardBroken <= 0 && this.stamina > 0) {
        if (st !== 'block') {
          // A fresh guard opens a short parry window. Re-tapping block faster
          // than the lockout gives no window, so mashing cannot parry.
          this.parryWindow = this.frame - (this.lastBlockStart || -999) > 30 ? 6 : 0;
          this.lastBlockStart = this.frame;
          this.setState('block');
        }
        this.crouchBlock = crouchHeld;
        // plant the feet (quick stop)
        this.vx = approach(this.vx, 0, this.walkSpeed * MOVE.decel * 1.5);
        return;
      }
      if (dashCancel) return; // a dash only ends early into an action or guard
      if (st === 'block') this.setState('idle');

      // ---- crouch: duck high strikes, set up lows ----
      if (crouchHeld && this.grounded && !it.jump) {
        this.vx = approach(this.vx, 0, this.walkSpeed * MOVE.decel * 1.3);
        if (st !== 'crouch') this.setState('crouch');
        return;
      }

      // ---- movement: left / right only, accelerating towards the wanted speed ----
      if (it.dash && this.grounded && this.stamina >= 8) { this.startDash(it.dash); if (src.ack) src.ack('dash'); return; }
      const mx = it.mx;
      const speed = this.walkSpeed;
      // walking backwards is slower
      const back = mx && Math.sign(mx) !== this.facing ? 0.82 : 1;
      const tx = mx * speed * back;
      const rateX = !tx ? MOVE.decel : (this.vx && Math.sign(tx) !== Math.sign(this.vx) ? MOVE.turn : MOVE.accel);
      this.vx = approach(this.vx, tx, speed * rateX);
      // keep stepping while still carrying speed, so feet never skate
      const moving = mx || Math.abs(this.vx) > 0.35;
      this.setState(moving ? 'walk' : 'idle');
      if (it.jump && this.grounded) {
        if (src.ack) src.ack('jump');
        this.jumpSquat = MOVE.jumpSquat;
        this.jumpVx = it.mx * speed * 1.25;
        this.setState('jump');
      }
    }

    /* ------------------------------------------------------------ */
    /**
     * Anti-spam: repeating one attack in quick succession becomes predictable.
     * Each use adds heat (a chained follow-up adds half); heat cools over ~2s.
     * Past the free uses (two, or one for long-range pokes) each extra use
     * deals less damage, costs more stamina and recovers slower.
     */
    spamCheck(move, comboIndex) {
      const key = move.name || (move.kind + comboIndex);
      const heat = (this.spamHeat[key] || 0) + (comboIndex > 0 ? 0.5 : 1);
      this.spamHeat[key] = heat;
      const long = move.hitbox && move.hitbox.x1 > 80 && !move.unarmed;
      const free = long ? 1 : 2;
      const p = Math.max(0, Math.min(4, Math.round(heat) - free));
      const was = this.spamP;
      this.spamP = p;
      this.spamRec = p * (long ? 5 : 4);
      if (p > 0) {
        this.stamina = Math.max(0, this.stamina - (move.staminaCost || 6) * 0.6 * p);
        if (was === 0 && REP.Game && REP.Game.running && REP.Game.popText) { REP.Game.popText(this, 'PREDICTABLE', '#9aa3ad'); if (REP.Game.track) REP.Game.track(this.side, 'spam'); }
      }
    }

    startAttack(move, comboIndex, opt) {
      this.spamCheck(move, comboIndex);
      this.attackSerial = (this.attackSerial || 0) + 1;
      this.move = move;
      this.comboIndex = comboIndex;
      this.hitTargets.clear();
      this.moveHit = false;
      this.trail = [];
      this.fromDodge = !!(opt && opt.fromDodge);
      this.finisher = !!(opt && opt.finisher);
      if (comboIndex === 0 && !this.finisher && !move.low) this.route = null; // a fresh string
      this.setState('attack');
      this.queued = null; this.queuedT = 0;
      // carry a little momentum into the swing (a step-in), it decays quickly
      if (this.grounded) this.vx *= 0.5;
      this.stamina = Math.max(0, this.stamina - (move.staminaCost || 0) * this.staMul);
      this.staminaDelay = 24;
      if (move.kind === 'heavy') this.heavyCooldown = move.cooldown || 0;
      this.sfx(move.kind === 'heavy' ? 'heavyWindup' : null);
    }

    startGrab() {
      this.setState('grab');
      this.vx *= 0.3;
      this.grabCooldown = 40;
      this.moveHit = false;
    }

    startDash(dir) {
      this.setState('dash');
      this.dashDir = dir;
      const fwd = dir * this.facing > 0;
      const d = this.art.dash || {};
      this.dashStyle = (fwd ? d.fwd : d.back) || (fwd ? 'run' : 'hop');
      // a somersault or a bound takes longer, covering ground more slowly
      const long = this.dashStyle === 'backflip' || this.dashStyle === 'leap';
      this.dashFrames = long ? 22 : MOVE.dashFrames;
      this.dashV = this.walkSpeed * (2.6 + (this.def.stats.mobility || 3) * 0.16) * (long ? 0.85 : this.dashStyle === 'slide' ? 1.08 : 1);
      this.vx = dir * this.dashV * 0.75;
      this.stamina = Math.max(0, this.stamina - (this.swift ? 4 : 8) * this.staMul);
      this.staminaDelay = 30;
      this.sfx('dash');
    }

    /**
     * Front/back dodge: a short, committed step out of the combat lane,
     * towards the camera (dir +1) or into the scene (dir -1), then back.
     * Evades everything during its window; the return can be cancelled into
     * a strike (a dodge follow-up).
     */
    startDodge(dir) {
      this.setState('dodge');
      this.dodgeDir = dir > 0 ? 1 : -1;
      this.vx *= 0.25;
      if (!this.phantom) {
        this.stamina = Math.max(0, this.stamina - (this.swift ? DODGE.cost * 0.6 : DODGE.cost) * this.staMul);
        this.staminaDelay = 30;
      }
      this.dodgeCool = DODGE.frames + Math.round(DODGE.cooldown * (this.phantom ? 0.5 : 1));
      this.sfx('dodge');
      if (REP.Game.effects) REP.Game.effects.dust(this.x, this.z, 5, 0.7);
    }

    /**
     * Dash strike: out of a dodge, cut straight at the opponent and strike.
     * The dash covers up to ~260 units, stops at striking distance, and is
     * untouchable until the blow comes out, so a fighter poking from range
     * can be punished on reaction.
     */
    startDashStrike(move, opp) {
      if (opp && opp.x !== this.x) this.facing = opp.x > this.x ? 1 : -1;
      this.stamina = Math.max(0, this.stamina - 6 * this.staMul);
      const G = REP.Game;
      const reach = ((move.hitbox && move.hitbox.x1) || 40) * this.scale * 0.72;
      const gap = opp ? Math.abs(opp.x - this.x) - reach : 0;
      if (gap <= 24) { this.startAttack(move, 0, { fromDodge: true }); return; }
      // run in first (untouchable), then strike on arrival
      this.setState('dash');
      this.dashDir = this.facing;
      this.dashStyle = 'run';
      this.dashFrames = 99;
      this.dashStrike = { opp, move, reach, max: 20 };
      this.sfx('dash');
      if (G && G.effects) G.effects.dust(this.x, this.z, 8, 1);
      if (G && G.popText && gap > 90) G.popText(this, 'DASH STRIKE', '#e8c26a');
    }

    /** Kept for older callers: a sidestep is now the front/back dodge. */
    startSidestep(dirZ) { this.startDodge(dirZ); }

    /* ------------------------------------------------------------
     * Reactions (called by combat.js)
     * ------------------------------------------------------------ */
    takeHit(stun, kbx, heavy, high) {
      this.hitHigh = !!high;
      this.setState('hitstun');
      this.stunFrames = stun;
      this.vx = kbx;
      this.vz = 0;
      this.lastHitHeavy = heavy;
      this.flash = 4;
      this.move = null;
    }

    takeBlock(stun, kbx, heavy) {
      this.blockHeavy = !!heavy;
      this.setState('blockstun');
      this.stunFrames = stun;
      this.vx = kbx;
      this.flash = 2;
    }

    /** Attacker whose blow was parried: knocked off balance, open to a punish. */
    parried(heavy) {
      // half a second off balance (a little more for a parried heavy): the
      // defender is free to start their own attack first
      this.hitHigh = true;
      this.setState('stunned');
      this.stunFrames = heavy ? 36 : 30;
      this.vx = -this.facing * 2.2;
      this.dashStrike = null;
      this.lastHitHeavy = false;
      this.move = null;
      this.flash = 3;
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
      this.bounced = false;
      this.rollDir = 0;
      this.jumpSquat = 0;
      if (this.victim) { this.victim = null; }
    }

    /* ------------------------------------------------------------
     * Simulation
     * ------------------------------------------------------------ */
    update() {
      if (this.state !== 'thrown') this.bodyRot = 0;
      this.time += 1 / 60;
      this.frame = (this.frame || 0) + 1;
      this.stateTime++;
      if (this.flash > 0) this.flash--;
      if (this.landT > 0) this.landT--;
      if (this.landLag > 0) this.landLag--;
      if (this.queuedT > 0 && --this.queuedT === 0) this.queued = null;
      if (this.heavyCooldown > 0) this.heavyCooldown--;
      if (this.grabCooldown > 0) this.grabCooldown--;
      if (this.dodgeCool > 0) this.dodgeCool--;
      for (const k in this.spamHeat) { const h = this.spamHeat[k] - 1 / 120; if (h <= 0) delete this.spamHeat[k]; else this.spamHeat[k] = h; }
      if (this.riposteT > 0) this.riposteT--;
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
      // burning (ignite): a little faster than a bleed, also never lethal
      if (this.burn > 0) {
        this.burn--;
        if (this.hp > 1 && this.burn % 3 === 0) this.hp -= 1;
        if (this.burn % 4 === 0 && REP.Game.effects) REP.Game.effects.burn(this);
      }
      // health "ghost" drains slowly behind real damage
      if (this.hpGhost > this.hp) this.hpGhost = Math.max(this.hp, this.hpGhost - this.maxHp * 0.004);
      else this.hpGhost = this.hp;

      // Scripted abilities (boss powers) own the fighter only while running;
      // flight can never outlive them.
      if (this.state !== 'scripted') { this.script = null; this.floating = false; }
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
      this.secondary();
      this.solve();
      this.recordGhost();
    }

    /** Damped-spring follow-through on the torso, head and hips. */
    secondary() {
      const S = this.sec, p = this.pose;
      if (!this._secInit) { S.lean = p.lean; S.head = p.head; S.hy = p.hy; this._secInit = true; }
      // a stiff spring (k) with damping (d): lags a frame or two, then settles
      const k = 0.32, d = 0.62;
      S.lv = (S.lv + (p.lean - S.lean) * k) * d; S.lean += S.lv;
      S.hv = (S.hv + (p.head - S.head) * k * 0.8) * d; S.head += S.hv;
      S.yv = (S.yv + (p.hy - S.hy) * k) * d; S.hy += S.yv;
      // Only the overshoot is applied, and never to the striking limb: hits
      // land exactly where the hitbox says. Body rotation (flips) is exempt.
      const w = (this.state === 'attack' || this.state === 'dash') ? 0.35 : 0.6;
      if (!p.rot) {
        p.head += (S.head - p.head) * w * 0.8 + (S.lean - p.lean) * -0.4 * w;
        p.lean += (S.lean - p.lean) * w * 0.5;
        p.hy += (S.hy - p.hy) * w * 0.5;
      }
    }

    recordGhost() {
      const gs = this.ghosts;
      for (let i = 0; i < gs.length; i++) gs[i].age++;
      let fast = false;
      if (this.state === 'attack' && this.move) {
        const m = this.move, t = this.stateTime;
        fast = t >= m.swingStart && t <= m.startup + m.active;
      } else if (this.state === 'dash') fast = this.stateTime < this.dashFrames * 0.7;
      else if (this.state === 'dodge') fast = this.stateTime < DODGE.out + 2 || this.stateTime > DODGE.back;
      if (fast && (this.stateTime & 1) === 0) {
        const g = gs[this.ghostHead]; this.ghostHead = (this.ghostHead + 1) % gs.length;
        g.x = this.x; g.y = this.y; g.z = this.z; g.age = 0;
        Pose.copy(this.pose, g.pose);
      }
    }

    updateState() {
      const t = this.stateTime;
      switch (this.state) {
        case 'attack': {
          const m = this.move;
          const total = m.startup + m.active + m.recovery;
          if (m.lunge && t >= m.startup - 3 && t <= m.startup + m.active) {
            this.vx = this.facing * m.lunge;
          } else if (this.grounded) this.vx *= 0.75;
          if (m.hop && t === m.startup - 2) this.vy = m.hop;
          if (t === m.startup) this.sfx(m.kind === 'heavy' ? 'swingHeavy' : 'swing');
          if (m.air && this.grounded && t > m.startup + m.active) {
            // landed out of an aerial: short landing recovery
            this.move = null;
            this.setState('idle');
            // a connected aerial lands clean, so a ground string can follow
            this.landLag = this.moveHit ? 0 : 6; this.landT = MOVE.landDip;
          } else if (t >= total + this.spamRec) {
            this.move = null;
            const q = this.queued;
            if (this.grounded) {
              this.setState(Math.abs(this.vx) > 0.35 ? 'walk' : 'idle');
              // a press buffered right at the end of the string starts a new one
              if (q === 'light') this.startAttack(this.moves.light[0], 0);
              else if (q === 'heavy' && this.heavyCooldown <= 0) this.startAttack(this.moves.heavy, 0);
            } else this.setState('jump');
          }
          break;
        }
        case 'jump':
          if (this.jumpSquat > 0) {
            this.vx *= 0.7;
            if (--this.jumpSquat === 0) {
              // leave the ground
              Pose.copy(this.pose, this._prevPose); this.blendIn = 1; this.blendDur = 4; this.stateTime = 0;
              this.vy = 7.4 + (this.def.stats.mobility || 3) * 0.3;
              this.vx = this.jumpVx;
              this.y = 0.01;
              this.sfx('jump');
              if (REP.Game.effects) REP.Game.effects.dust(this.x, this.z, 4, 0.6);
            }
          }
          break;
        case 'dash': {
          // burst, then ease off; the tail hands its momentum to walking
          if (this.dashStrike) {
            const D = this.dashStrike, o = D.opp;
            const gap = o ? Math.abs(o.x - this.x) - D.reach : 0;
            this.vx = this.facing * clamp(gap, 4, D.max);
            if (t % 2 === 0 && REP.Game.effects) REP.Game.effects.dust(this.x - this.facing * 10, this.z, 2, 0.5);
            if (gap <= 10 || t >= 16) { this.vx = this.facing * Math.min(6, Math.max(0, gap)); this.startAttack(D.move, 0, { fromDodge: true }); }
            break;
          }
          const k = Math.min(1, t / this.dashFrames);
          const prof = t < 2 ? 0.85 + 0.15 * t : Math.pow(1 - k, 1.6);
          if (this.dashDir) this.vx = this.dashDir * this.dashV * prof;
          if (t >= this.dashFrames) { this.setState('idle'); this.landT = this.dashFrames > MOVE.dashFrames ? MOVE.landDip : 6; }
          break;
        }
        case 'dodge': {
          // out of the lane, a beat, and back (the lane pull in physics() is off)
          const D = DODGE, dir = this.dodgeDir;
          let k;
          if (t <= D.out) k = easeOutCubic(t / D.out);
          else if (t <= D.back) k = 1;
          else k = 1 - easeInOutSine(Math.min(1, (t - D.back) / (D.frames - D.back)));
          this.z = LANE_Z + dir * D.dz * k;
          this.vx *= 0.8;
          if (t >= D.frames) { this.z = LANE_Z; this.setState('idle'); this.landT = 6; }
          break;
        }
        case 'crouch':
          this.vx *= 0.8;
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
          // each fighter's own throw (REP.Throws): hold the victim along its path,
          // deal its hits on their frames, release on the last
          const th = this.throwDef || REP.Throws.for(this);
          const v = this.victim;
          if (v) {
            const P = REP.Throws.path(th, Math.min(1, t / th.frames), this._throwP || (this._throwP = {}));
            v.bodyRot = this.facing * P.rot;
            v.x = this.x + this.facing * P.ox * this.scale / FIGURE_SCALE;
            v.y = Math.max(0, P.oy);
            v.z = this.z;
            v.facing = -this.facing;
            const h = th.hits[this.throwHitIx || 0];
            if (h && t === REP.Throws.hitFrame(th, h) && REP.Combat) {
              this.throwHitIx = (this.throwHitIx || 0) + 1;
              REP.Combat.throwHit(this, v, th, h);
            }
          }
          if (t >= th.frames) { this.victim = null; this.setState('idle'); }
          break;
        }
        case 'thrown':
          if (!this.grabbedBy || this.grabbedBy.state !== 'throw') this.knockDown(0, 2);
          break;
        case 'knockdown':
          this.vx *= 0.985;
          if (this.grounded && t > 4) {
            // slide along the floor rather than stopping dead
            this.vx *= 0.55;
            this.setState(this.dead ? 'defeat' : 'down');
            this.downTime = 38;
            this.sfx('thud');
            if (REP.Game.effects) REP.Game.effects.dust(this.x, this.z, 10, 1.4);
            if (REP.Renderer) REP.Renderer.addShake(3);
          }
          break;
        case 'down':
          this.vx *= 0.82;
          // recovery options: hold guard to rise quickly, hold a direction to roll
          if (this.heldBlock && t < 8 && this.downTime > 22) this.downTime = 22;
          if (t >= this.downTime) {
            this.rollDir = this.heldMx ? Math.sign(this.heldMx) : 0;
            this.setState('getup');
            if (this.rollDir) this.blendDur = 3;
          }
          break;
        case 'getup': {
          const dur = this.rollDir ? 30 : 26;
          if (this.rollDir) {
            const u = t / dur;
            this.vx = u < 0.75 ? this.rollDir * 4.2 * Math.sin(Math.PI * Math.min(1, u / 0.75)) : 0;
          } else this.vx *= 0.8;
          if (t >= dur) { this.comboTaken = 0; this.rollDir = 0; this.vx = 0; this.setState('idle'); }
          break;
        }
        case 'defeat':
          this.vx *= 0.82;
          break;
        case 'scripted': {
          const sc = this.script;
          if (!sc) { this.setState('idle'); break; }
          if (sc.onFrame) sc.onFrame(this, t);
          if (this.state === 'scripted' && this.script === sc && t >= sc.frames) {
            this.script = null; this.floating = false;
            if (sc.onEnd) sc.onEnd(this);
            if (this.state === 'scripted') this.setState(this.grounded ? 'idle' : 'jump');
          }
          break;
        }
        case 'victory':
          this.vx *= 0.8;
          break;
        default: break;
      }
    }

    physics() {
      this.x += this.vx;
      // One combat lane: outside a dodge, fighters settle back onto it.
      if (this.state !== 'dodge' && this.state !== 'thrown' && this.z !== LANE_Z) {
        const d = LANE_Z - this.z;
        this.z = Math.abs(d) < 0.5 ? LANE_Z : this.z + d * 0.2;
      }
      this.vz = 0;
      if (this.floating) {
        // levitating: the script drives vy; never sinks below the floor
        this.y = Math.max(0, this.y + this.vy);
      } else if (this.y > 0 || this.vy > 0) {
        this.y += this.vy;
        // weight: a brief hang at the apex, a slightly faster fall
        let g = GRAVITY;
        if (this.state === 'jump' && Math.abs(this.vy) < MOVE.apexBand) g *= MOVE.apexGravity;
        else if (this.vy < 0) g *= MOVE.fallGravity;
        this.vy = Math.max(-MOVE.maxFall, this.vy - g);
        if (this.y <= 0) {
          const impact = this.vy;
          this.y = 0; this.vy = 0;
          if (this.state === 'jump') {
            // land: keep some momentum (walking takes it from here), dip the knees
            this.setState(Math.abs(this.vx) > 0.6 ? 'walk' : 'idle');
            this.vx *= 0.45;
            this.landT = MOVE.landDip; this.landLag = 2;
            this.sfx('land');
            if (REP.Game.effects) REP.Game.effects.dust(this.x, this.z, 4, 0.7);
          } else if (this.state === 'knockdown' && !this.bounced && impact < -4.5) {
            // heavy fall: one small bounce off the floor
            this.bounced = true;
            this.y = 0.01; this.vy = -impact * 0.34; this.vx *= 0.7;
            this.sfx('thud');
            if (REP.Game.effects) REP.Game.effects.dust(this.x, this.z, 8, 1.2);
            if (REP.Renderer) REP.Renderer.addShake(3);
          }
        }
      }
      if (this.state === 'idle' && !this.landLag) this.vx *= 0.85;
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
          const v = Math.hypot(this.vx, this.vz);
          const sp = Math.min(1, v / this.walkSpeed);
          const dir = Math.sign(this.vx * this.facing) || 0;
          // Stride length follows speed and the cycle advances with distance
          // travelled, so the planted foot stays planted (no skating).
          const amp = Math.max(0.35, Math.sqrt(sp));
          this.walkPhase += Math.min(0.45, (Math.PI * v) / (2 * 13 * amp * this.scale)) + 0.01;
          Anim.walk(g, this.walkPhase, amp, dir, out, this.gait);
          break;
        }
        case 'dash': {
          const k = Math.min(1, st / this.dashFrames);
          const ddir = this.dashDir ? Math.sign(this.dashDir * this.facing) : 0;
          if (ddir) Anim.dashStyle(g, ddir, k, this.dashStyle, out);
          else Anim.dash(g, 0, out);
          // settle out of the lunge over the tail of the dash
          if (k > 0.6 && this.dashStyle !== 'backflip') Pose.blend(out, g, (k - 0.6) / 0.4 * 0.7, out);
          break;
        }
        case 'jump':
          if (this.jumpSquat > 0) {
            Anim.crouch(g, out);
            Pose.blend(g, out, 1 - this.jumpSquat / (MOVE.jumpSquat + 1), out);
          } else Anim.jump(g, this.vy, out);
          break;
        case 'attack': {
          const m = this.move;
          const total = m.startup + m.active + m.recovery;
          const base = this.grounded || !m.air ? g : Anim.jump(g, this.vy, this._tmpPose);
          Pose.sample(m.track, clamp(st / total, 0, 1), base, out);
          break;
        }
        case 'block': {
          Anim.block(g, out);
          if (this.crouchBlock) Anim.crouchGuard(out);
          out.hy += Math.sin(t * 2.5) * 0.8;
          break;
        }
        case 'crouch':
          Anim.crouch(g, out);
          out.hy += Math.sin(t * 2.2 + this.seed) * 0.7;
          break;
        case 'dodge': {
          const u = clamp(st / DODGE.frames, 0, 1);
          Anim.dodge(g, u, this.dodgeDir, out);
          break;
        }
        case 'blockstun': {
          // guard shoved back: sharp recoil, controlled recovery
          const u = st / Math.max(1, this.stunFrames);
          const k = u < 0.2 ? easeOutCubic(u / 0.2) : 1 - easeInOutSine((u - 0.2) / 0.8);
          const p = this.blockHeavy ? 1.7 : 1;
          Anim.block(g, out);
          if (this.crouchBlock) Anim.crouchGuard(out);
          out.hx -= 4 * k * p; out.lean -= 0.1 * k * p; out.head -= 0.08 * k * p;
          out.hFx -= 5 * k * p; out.hBx -= 4 * k * p; out.hFy += 2 * k * p;
          out.w += 0.18 * k * p; out.fBx -= 3 * k * p; out.hy += 2 * k * p;
          break;
        }
        case 'hitstun': Anim.hit(g, st / Math.max(1, this.stunFrames), this.lastHitHeavy, out, this.hitHigh); break;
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
        case 'throw': {
          const th = this.throwDef || REP.Throws.for(this);
          REP.Throws.pose(th, g, clamp(st / th.frames, 0, 1), out);
          break;
        }
        case 'thrown': Anim.held(g, t, out); break;
        case 'knockdown': Anim.knockdown(g, clamp(st / 18, 0, 1), out); break;
        case 'down': Anim.knockdown(g, 1, out); out.head += Math.sin(t * 2) * 0.05; break;
        case 'defeat': Anim.knockdown(g, 1, out); break;
        case 'getup':
          if (this.rollDir) Anim.getupRoll(g, clamp(st / 30, 0, 1), Math.sign(this.rollDir * this.facing), out);
          else Anim.getup(g, clamp(st / 26, 0, 1), out);
          break;
        case 'scripted':
          if (this.script && this.script.pose) this.script.pose(this, clamp(st / Math.max(1, this.script.frames), 0, 1), g, out);
          else Anim.idle(g, t, this.seed, out);
          break;
        case 'victory': Anim.victory(g, st / 60, this.weapon.victory || 'raise', out); break;
        default:
          Anim.idle(g, t, this.seed, out);
          Anim.idleStyle(out, t, this.seed, this.art.idle, this.art.bounce);
      }
      // Smoothly blend out of the previous state's pose (ease-out). Attacks
      // blend across their wind-up, so a swing grows out of whatever the
      // fighter was doing (walking, a previous strike) instead of snapping
      // back to guard first.
      if (this.blendIn > 0) {
        let dur = this.blendDur;
        if (this.state === 'attack' && this.move) dur = Math.max(2, Math.min(this.move.swingStart + 1, 8));
        const u = Math.min(1, this.stateTime / Math.max(1, dur));
        const w = (1 - u) * (1 - u);
        this.blendIn = w;
        Pose.blend(out, this._prevPose, w, this.pose);
      } else {
        Pose.copy(out, this.pose);
      }
      // landing compression (knees absorb the fall)
      if (this.landT > 0) {
        const u = 1 - this.landT / MOVE.landDip;
        const d = Math.sin(Math.min(1, u * 3) * Math.PI / 2) * (1 - u);
        this.pose.hy += 9 * d; this.pose.lean += 0.08 * d; this.pose.hFy += 3 * d; this.pose.hBy += 3 * d;
      }
    }

    solve() {
      REP.solvePose(this.pose, this.facing, this.scale, this.weapon.grip, this.weapon.gripSep || 10, this.joints, this.armF || 1);
    }

    sfx(name) { if (name && REP.Audio && REP.Audio.play) REP.Audio.play(name); }
  }

  REP.Fighter = Fighter;
  REP.ARENA = ARENA;
  REP.FIGURE_SCALE = FIGURE_SCALE;
  REP.GRAB = GRAB;
  REP.LANE_Z = LANE_Z;
  REP.DODGE = DODGE;
})();
