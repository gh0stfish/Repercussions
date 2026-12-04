/* REPERCUSSION — input: multi-touch on-screen controls (Pointer Events) and keyboard.
 *
 * Movement pad: LEFT / RIGHT move, UP jumps, DOWN crouches (hold). The pad
 * tracks every pointer independently, so sliding a thumb between directions
 * works and diagonals (UP + RIGHT = a forward jump) are pressed together.
 * Double-tap LEFT/RIGHT = dash.
 * Combat buttons: LIGHT, HEAVY, BLOCK, GRAB, DODGE (into the scene; hold DOWN
 * to dodge towards the camera instead).
 * Keyboard: A/D move, W/Space jump, S crouch, J light, K heavy, L block,
 * I grab, Q dodge back, E dodge front (U dodges back, or front with S held).
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const ACTIONS = ['light', 'heavy', 'block', 'grab'];
  const BUTTONS = ['light', 'heavy', 'block', 'grab', 'dodge'];
  const DIRS = ['up', 'down', 'left', 'right'];
  const DOUBLE_TAP_MS = 260;
  const BUFFER_FRAMES = 8;

  const KEYMAP = {
    KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    KeyJ: 'light', KeyK: 'heavy', KeyL: 'block', KeyI: 'grab',
    Space: 'jump', KeyU: 'dodge', KeyQ: 'dodgeBack', KeyE: 'dodgeFront'
  };

  const Input = {
    held: { up: false, down: false, left: false, right: false, light: false, heavy: false, block: false, grab: false, jump: false, dodge: false, dodgeBack: false, dodgeFront: false },
    // sources keep keyboard and touch from releasing each other's holds
    keyHeld: {},
    touchHeld: {},
    buffer: [],            // [{action, frame}]
    frame: 0,
    lastTap: {},           // dir → time of last press (double-tap detection)
    pendingJump: false,
    pendingDash: 0,
    jumpFrame: -99,        // frame the jump / dash / dodge was requested (buffered like attacks)
    dashFrame: -99,
    pendingDodge: 0,
    dodgeFrame: -99,
    dodgeDir: 0,
    _intent: { mx: 0, mz: 0, crouch: false, jump: false, dash: 0, dodge: 0, block: false },
    padPointers: new Map(),  // pointerId → set of dirs
    btnPointers: new Map(),  // pointerId → action
    touchUI: null,
    enabled: false,
    usingTouch: false,

    init() {
      window.addEventListener('keydown', (e) => this.onKey(e, true));
      window.addEventListener('keyup', (e) => this.onKey(e, false));
      window.addEventListener('blur', () => this.releaseAll());
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
      this.usingTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);
      window.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch' && !this.usingTouch) { this.usingTouch = true; this.refreshVisibility(); }
      }, { capture: true });
    },

    /* ---------------- keyboard ---------------- */
    onKey(e, down) {
      const a = KEYMAP[e.code];
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (down && REP.Game.running) { REP.Game.pause(!REP.Game.paused); e.preventDefault(); }
        return;
      }
      if (e.code === 'KeyH' && down && REP.Game.running) { REP.Game.debugHitboxes = !REP.Game.debugHitboxes; return; }
      if (!a || !this.enabled) return;
      e.preventDefault();
      if (down && e.repeat) return;
      this.set('key', a, down);
    },

    /* ---------------- shared ---------------- */
    set(source, action, down) {
      const map = source === 'key' ? this.keyHeld : this.touchHeld;
      const was = this.held[action];
      map[action] = down;
      this.held[action] = !!(this.keyHeld[action] || this.touchHeld[action]);
      if (down && !was) this.onPress(action);
    },

    onPress(action) {
      if (ACTIONS.includes(action)) {
        this.buffer.push({ action, frame: this.frame });
        if (REP.Audio && REP.Audio.resume) REP.Audio.resume();
      }
      if (action === 'jump' || action === 'up') this.pendingJump = true;
      // DODGE goes into the scene, or towards the camera with DOWN held
      if (action === 'dodge') this.pendingDodge = this.held.down ? 1 : -1;
      if (action === 'dodgeBack') this.pendingDodge = -1;
      if (action === 'dodgeFront') this.pendingDodge = 1;
      if (action === 'dodge' || action === 'dodgeBack' || action === 'dodgeFront') { if (REP.Audio && REP.Audio.resume) REP.Audio.resume(); }
      if (DIRS.includes(action)) {
        const now = performance.now();
        if (now - (this.lastTap[action] || 0) < DOUBLE_TAP_MS) {
          if (action === 'left') this.pendingDash = -1;
          if (action === 'right') this.pendingDash = 1;
          this.lastTap[action] = 0;
        } else this.lastTap[action] = now;
      }
    },

    releaseAll() {
      for (const k in this.held) { this.held[k] = false; this.keyHeld[k] = false; this.touchHeld[k] = false; }
      this.padPointers.clear();
      this.btnPointers.clear();
      if (this.touchUI) this.touchUI.querySelectorAll('.pressed').forEach((n) => n.classList.remove('pressed'));
    },

    /** Called once per simulation step (not during hit-stop, so presses made
     *  during an impact freeze are still waiting when the action resumes). */
    tick() {
      this.frame++;
      const buf = this.buffer;
      let w = 0;
      for (let i = 0; i < buf.length; i++) if (this.frame - buf[i].frame <= BUFFER_FRAMES) buf[w++] = buf[i];
      buf.length = w;
      if (this.pendingJump) { this.jumpFrame = this.frame; this.pendingJump = false; }
      if (this.pendingDash) { this.dashFrame = this.frame; this.dashDir = this.pendingDash; this.pendingDash = 0; }
      if (this.pendingDodge) { this.dodgeFrame = this.frame; this.dodgeDir = this.pendingDodge; this.pendingDodge = 0; }
    },

    /** Consume the oldest buffered press of an action (input buffering). */
    consume(action) {
      const i = this.buffer.findIndex((b) => b.action === action);
      if (i < 0) return false;
      this.buffer.splice(i, 1);
      return true;
    },
    peek(action) { return this.buffer.some((b) => b.action === action); },

    /** Movement intent for the player's fighter. Jump and dash stay requested
     *  for the buffer window until the fighter uses them (ack), so a jump or
     *  dash pressed during an attack's recovery still happens. */
    intent() {
      const h = this.held, it = this._intent;
      it.mx = (h.right ? 1 : 0) - (h.left ? 1 : 0);
      it.mz = 0; // one combat lane: depth is only the dodge
      it.crouch = h.down;
      it.jump = this.pendingJump || this.frame - this.jumpFrame <= BUFFER_FRAMES;
      it.dash = this.pendingDash || (this.frame - this.dashFrame <= BUFFER_FRAMES ? this.dashDir : 0);
      it.dodge = this.pendingDodge || (this.frame - this.dodgeFrame <= BUFFER_FRAMES ? this.dodgeDir : 0);
      it.block = h.block;
      return it;
    },

    /** The fighter used the buffered jump / dash. */
    ack(kind) {
      if (kind === 'jump') { this.jumpFrame = -99; this.pendingJump = false; }
      if (kind === 'dash') { this.dashFrame = -99; this.pendingDash = 0; }
      if (kind === 'dodge') { this.dodgeFrame = -99; this.pendingDodge = 0; }
    },

    clearBuffer() { this.buffer.length = 0; this.pendingJump = false; this.pendingDash = 0; this.pendingDodge = 0; this.jumpFrame = this.dashFrame = this.dodgeFrame = -99; },

    /* ---------------- touch controls ---------------- */
    mount() {
      const root = document.getElementById('touch-controls');
      root.innerHTML = '';
      const s = REP.Storage.getSettings();
      root.style.setProperty('--ctl-scale', s.controlSize);
      root.style.setProperty('--ctl-opacity', s.controlOpacity);
      root.style.setProperty('--ctl-dx', s.controlOffsetX + 'px');
      root.style.setProperty('--ctl-dy', s.controlOffsetY + 'px');

      const pad = document.createElement('div');
      pad.className = 'tc-pad';
      const DIR_LABEL = { up: 'JUMP', down: 'CROUCH', left: '◀', right: '▶' };
      pad.innerHTML = DIRS.map((d) => `<div class="tc-dir tc-${d}" data-dir="${d}"><span>${DIR_LABEL[d]}</span></div>`).join('') + '<div class="tc-pad-hub"></div>';
      const acts = document.createElement('div');
      acts.className = 'tc-actions';
      acts.innerHTML = BUTTONS.map((a) => `<button class="tc-btn tc-${a}" data-action="${a}" aria-label="${a}"><span>${a.toUpperCase()}</span></button>`).join('');
      root.append(pad, acts);
      this.touchUI = root;
      this.bindPad(pad);
      this.bindButtons(acts);
      this.refreshVisibility();
      this.enabled = true;
    },

    unmount() {
      this.releaseAll();
      this.enabled = false;
      const root = document.getElementById('touch-controls');
      if (root) root.innerHTML = '';
      this.touchUI = null;
    },

    refreshVisibility() {
      if (this.touchUI) this.touchUI.classList.toggle('visible', this.usingTouch || !!(REP.Storage.getSettings().forceTouch));
    },

    bindPad(pad) {
      const update = () => {
        const want = { up: false, down: false, left: false, right: false };
        for (const set of this.padPointers.values()) for (const d of set) want[d] = true;
        for (const d of DIRS) {
          if (!!this.touchHeld[d] !== want[d]) this.set('touch', d, want[d]);
          const n = pad.querySelector(`.tc-${d}`);
          if (n) n.classList.toggle('pressed', want[d]);
        }
      };
      const dirsAt = (e) => {
        const r = pad.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = e.clientX - cx, dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        const set = new Set();
        if (dist < r.width * 0.12) return set; // dead zone in the hub
        const ang = Math.atan2(dy, dx); // 8-way: 45° sectors, diagonals press two
        const oct = Math.round(ang / (Math.PI / 4));
        const map = { 0: ['right'], 1: ['right', 'down'], 2: ['down'], 3: ['down', 'left'], 4: ['left'], '-4': ['left'], '-3': ['left', 'up'], '-2': ['up'], '-1': ['up', 'right'] };
        (map[oct] || []).forEach((d) => set.add(d));
        return set;
      };
      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { pad.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        this.padPointers.set(e.pointerId, dirsAt(e));
        update();
      });
      pad.addEventListener('pointermove', (e) => {
        if (!this.padPointers.has(e.pointerId)) return;
        e.preventDefault();
        const next = dirsAt(e), prev = this.padPointers.get(e.pointerId);
        let same = next.size === prev.size;
        if (same) for (const d of next) if (!prev.has(d)) { same = false; break; }
        if (!same) { this.padPointers.set(e.pointerId, next); update(); }
      });
      const end = (e) => {
        if (!this.padPointers.has(e.pointerId)) return;
        this.padPointers.delete(e.pointerId);
        update();
      };
      pad.addEventListener('pointerup', end);
      pad.addEventListener('pointercancel', end);
      pad.addEventListener('lostpointercapture', end);
      pad.addEventListener('contextmenu', (e) => e.preventDefault());
    },

    bindButtons(wrap) {
      wrap.querySelectorAll('.tc-btn').forEach((btn) => {
        const action = btn.dataset.action;
        const release = (e) => {
          if (this.btnPointers.get(e.pointerId) !== action) return;
          this.btnPointers.delete(e.pointerId);
          // keep held if another finger is still on the same button
          const still = [...this.btnPointers.values()].includes(action);
          if (!still) { this.set('touch', action, false); btn.classList.remove('pressed'); }
        };
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          this.btnPointers.set(e.pointerId, action);
          btn.classList.add('pressed');
          this.set('touch', action, true);
          if (navigator.vibrate && REP.Game.settings && REP.Game.settings.vibration !== false) { try { navigator.vibrate(8); } catch (err) { /* ignore */ } }
        });
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('lostpointercapture', release);
        btn.addEventListener('contextmenu', (e) => e.preventDefault());
      });
    }
  };

  REP.Input = Input;
})();
