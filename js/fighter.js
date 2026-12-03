/* REPERCUSSION — Fighter: physical state, state machine and pose generation.
 * Rendering lives in renderer.js; hit resolution lives in combat.js. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { clamp } = REP.U;
  const { Pose, Anim } = REP;

  /** Global figure size (world units per body unit). */
  const FIGURE_SCALE = 1.32;
  const ARENA = { minX: 60, maxX: 1340, minZ: 0, maxZ: 130, width: 1400, depth: 130 };

  class Fighter {
    constructor(charId, side, opts = {}) {
      this.def = REP.Characters.get(charId);
      this.weapon = REP.Weapons[this.def.weapon];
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

      this.maxHp = 1000; this.hp = this.maxHp;
      this.maxStamina = 100; this.stamina = this.maxStamina;

      this.state = 'idle';
      this.stateTime = 0;
      this.staminaDelay = 0;
      this.dashDir = 0;
      this.time = Math.random() * 10;
      this.seed = Math.random() * 6;
      this.walkPhase = 0;

      this.guard = Pose.make(this.weapon.guard_pose);
      this.pose = Pose.make(this.weapon.guard_pose);
      this._target = Pose.make();
      this._prevPose = Pose.make();
      this.joints = {};
      this.solve();
    }

    setState(s) {
      if (this.state === s) return;
      Pose.copy(this.pose, this._prevPose); // blend out of the previous pose
      this.blendIn = 1;
      this.state = s;
      this.stateTime = 0;
    }

    get grounded() { return this.y <= 0.001; }

    get walkSpeed() { return 2.5 * (0.78 + (this.def.stats.mobility || 3) * 0.07); }

    /** Movement intent: {mx: -1..1, mz: -1..1, jump: bool, dash: -1|0|1}. */
    applyMovement(intent, opponent) {
      const st = this.state;
      const canMove = st === 'idle' || st === 'walk';
      const speed = this.walkSpeed;
      if (canMove) {
        if (intent.dash && this.grounded && this.stamina >= 8) {
          this.startDash(intent.dash);
          return;
        }
        let mx = intent.mx, mz = intent.mz;
        if (mx && mz) { mx *= 0.8; mz *= 0.8; }
        this.vx = mx * speed;
        this.vz = mz * speed * 0.7;
        if (mx || mz) this.setState('walk'); else this.setState('idle');
        if (intent.jump && this.grounded) {
          this.vy = 8.4;
          this.vx = intent.mx * speed * 1.25;
          this.vz = intent.mz * speed * 0.5;
          this.setState('jump');
          if (REP.Audio) REP.Audio.play('jump');
        }
      }
      if (opponent && (st === 'idle' || st === 'walk' || st === 'block')) {
        const dx = opponent.x - this.x;
        if (Math.abs(dx) > 4) this.facing = dx > 0 ? 1 : -1;
      }
    }

    /** Quick dash/step. Direction is screen-relative (-1 left, +1 right). */
    startDash(dir) {
      this.setState('dash');
      this.dashDir = dir;
      this.vx = dir * this.walkSpeed * 3.1;
      this.vz = 0;
      this.stamina = Math.max(0, this.stamina - 8);
      this.staminaDelay = 30;
      if (REP.Audio) REP.Audio.play('dash');
    }

    physics() {
      if (this.state === 'dash') {
        this.vx *= 0.86;
        if (this.stateTime >= 14) { this.vx = 0; this.setState('idle'); }
      }
      this.x += this.vx;
      this.z += this.vz;
      if (this.y > 0 || this.vy > 0) {
        this.y += this.vy;
        this.vy -= 0.42;
        if (this.y <= 0) {
          this.y = 0; this.vy = 0;
          if (this.state === 'jump') this.setState('idle');
        }
      }
      this.x = clamp(this.x, ARENA.minX, ARENA.maxX);
      this.z = clamp(this.z, ARENA.minZ, ARENA.maxZ);
    }

    update() {
      this.time += 1 / 60;
      this.stateTime++;
      if (this.staminaDelay > 0) this.staminaDelay--;
      else if (this.state !== 'block') this.stamina = Math.min(this.maxStamina, this.stamina + 0.35);
      this.physics();
      this.buildPose();
      this.solve();
    }

    buildPose() {
      const t = this.time, g = this.guard, out = this._target;
      switch (this.state) {
        case 'walk': {
          const sp = Math.min(1, Math.hypot(this.vx, this.vz) / this.walkSpeed);
          const dir = Math.sign(this.vx * this.facing) || 0;
          this.walkPhase += 0.2 * sp + 0.02;
          Anim.walk(g, this.walkPhase, Math.max(0.55, sp), dir, out);
          break;
        }
        case 'dash': Anim.dash(g, Math.sign(this.dashDir * this.facing), out); break;
        case 'jump': Anim.jump(g, this.vy, out); break;
        default: Anim.idle(g, t, this.seed, out);
      }
      // Smoothly blend out of the previous state's pose.
      if (this.blendIn > 0) {
        this.blendIn = Math.max(0, this.blendIn - 0.25);
        Pose.blend(out, this._prevPose, this.blendIn, this.pose);
      } else {
        Pose.copy(out, this.pose);
      }
    }

    solve() {
      REP.solvePose(this.pose, this.facing, this.scale, this.weapon.grip, this.weapon.gripSep || 10, this.joints);
    }
  }

  REP.Fighter = Fighter;
  REP.ARENA = ARENA;
  REP.FIGURE_SCALE = FIGURE_SCALE;
})();
