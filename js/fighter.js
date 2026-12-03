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

    /** Movement intent: {mx: -1..1, mz: -1..1, jump: bool}. */
    applyMovement(intent, opponent) {
      const st = this.state;
      const canMove = st === 'idle' || st === 'walk';
      const speed = 2.6 * (0.75 + (this.def.stats.mobility || 3) * 0.08);
      if (canMove) {
        this.vx = intent.mx * speed;
        this.vz = intent.mz * speed * 0.62;
        if (intent.mx || intent.mz) this.setState('walk'); else this.setState('idle');
        if (intent.jump && this.grounded) {
          this.vy = 8.2;
          this.vx = intent.mx * speed * 1.15;
          this.setState('jump');
        }
      }
      if (opponent && (st === 'idle' || st === 'walk')) {
        this.facing = opponent.x >= this.x ? 1 : -1;
      }
    }

    physics() {
      this.x += this.vx;
      this.z += this.vz;
      if (!this.grounded || this.vy > 0) {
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
      this.physics();
      this.buildPose();
      this.solve();
    }

    buildPose() {
      const t = this.time, g = this.guard, out = this._target;
      switch (this.state) {
        case 'walk': {
          const sp = Math.min(1, Math.hypot(this.vx, this.vz) / 2.6);
          const dir = Math.sign(this.vx * this.facing) || 0;
          this.walkPhase += 0.2 * sp + 0.02;
          Anim.walk(g, this.walkPhase, Math.max(0.5, sp), dir, out);
          break;
        }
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
