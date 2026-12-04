/* REPERCUSSION — Story mode screens: the world map, the fighter creator
 * (with a live preview of the chosen style), the Dojo, the Blacksmith and
 * the dialogue close-ups shown before and after champion fights. */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};
  const { el, escapeHTML } = REP.U;
  const P = () => REP.Profile;
  const coinTag = (n) => `${n} ◈`;

  /* =================================================================
   * Map art: the Middle Kingdom is a painted map; the other chapters
   * are drawn once in the same parchment style and cached.
   * ================================================================= */
  const MAP_W = 1672, MAP_H = 941;
  const COASTS = {
    europe: [[0.18, 1.02], [0.2, 0.78], [0.11, 0.64], [0.2, 0.5], [0.13, 0.38], [0.27, 0.3], [0.34, 0.36], [0.4, 0.24], [0.44, 0.07], [0.6, 0.03], [0.66, 0.22], [0.73, 0.17], [1.02, 0.12], [1.02, 1.02], [0.82, 0.86], [0.73, 0.97], [0.63, 0.82], [0.56, 0.96], [0.46, 0.83], [0.36, 0.9], [0.28, 0.8]],
    africa: [[0.12, 0.3], [0.24, 0.12], [0.45, 0.07], [0.62, 0.1], [0.7, 0.2], [0.88, 0.27], [0.93, 0.4], [0.81, 0.55], [0.72, 0.7], [0.63, 0.9], [0.52, 0.98], [0.45, 0.86], [0.41, 0.63], [0.3, 0.56], [0.14, 0.5]]
  };
  const THEMES = {
    europe: { paper: '#d6b583', paper2: '#b98f58', land: '#cfa66e', sea: '#5f7478', ink: '#3b2414', title: 'MAPPA MUNDI · THE IRON WEST', seed: 7 },
    africa: { paper: '#dcb378', paper2: '#b8853e', land: '#d6a55a', sea: '#55747a', ink: '#3b2010', title: 'THE SUN KINGDOMS', seed: 19 },
    hell: { paper: '#1c0b0c', paper2: '#0b0505', land: '#2a0e10', sea: '#ff4a1a', ink: '#e8c26a', title: 'THE COLLECTOR\'S HELL', seed: 31, hell: true }
  };
  const mapCache = {};
  function mapURL(id) {
    if (id === 'asia') return 'assets/maps/asia.jpg';
    if (mapCache[id]) return mapCache[id];
    const c = document.createElement('canvas');
    c.width = MAP_W / 2; c.height = MAP_H / 2;
    const g = c.getContext('2d');
    g.scale(0.5, 0.5);
    paintMap(g, THEMES[id], id);
    mapCache[id] = c.toDataURL('image/jpeg', 0.86);
    return mapCache[id];
  }
  function paintMap(g, T, id) {
    let s = T.seed;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const W = MAP_W, H = MAP_H;
    // parchment
    const bg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
    bg.addColorStop(0, T.paper); bg.addColorStop(1, T.paper2);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2200; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,240,210,0.05)'; g.fillRect(r() * W, r() * H, 2 + r() * 6, 2 + r() * 6); }
    // land / sea
    const land = new Path2D();
    if (T.hell) {
      land.rect(0, 0, W, H);
    } else {
      const pts = COASTS[id];
      const sub = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        for (let k = 0; k < 6; k++) {
          const u = k / 6;
          sub.push([(a[0] + (b[0] - a[0]) * u) * W + (r() - 0.5) * 26, (a[1] + (b[1] - a[1]) * u) * H + (r() - 0.5) * 26]);
        }
      }
      sub.forEach((p, i) => (i ? land.lineTo(p[0], p[1]) : land.moveTo(p[0], p[1])));
      land.closePath();
      // sea with wave strokes
      g.fillStyle = T.sea; g.globalAlpha = 0.55; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
      g.strokeStyle = 'rgba(20,30,35,0.35)'; g.lineWidth = 2;
      for (let i = 0; i < 420; i++) {
        const x = r() * W, y = r() * H;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 5, x + 16, y); g.quadraticCurveTo(x + 24, y + 5, x + 32, y); g.stroke();
      }
    }
    g.save();
    g.clip(land);
    const lg = g.createRadialGradient(W * 0.5, H * 0.5, 50, W * 0.5, H * 0.5, W * 0.6);
    lg.addColorStop(0, T.land); lg.addColorStop(1, T.paper2);
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,230,180,0.06)'; g.fillRect(r() * W, r() * H, 3 + r() * 8, 3 + r() * 8); }
    if (T.hell) {
      // lava rivers and chasms
      for (let k = 0; k < 5; k++) {
        let x = r() * W, y = 0;
        g.strokeStyle = 'rgba(255,90,30,0.85)'; g.lineWidth = 5 + r() * 5; g.shadowColor = '#ff5a1a'; g.shadowBlur = 18;
        g.beginPath(); g.moveTo(x, y);
        while (y < H) { x += (r() - 0.5) * 120; y += 40 + r() * 40; g.lineTo(x, y); }
        g.stroke();
      }
      g.shadowBlur = 0;
      // spires
      for (let i = 0; i < 70; i++) {
        const x = r() * W, y = r() * H, h = 30 + r() * 60;
        g.fillStyle = '#0a0405'; g.strokeStyle = 'rgba(232,194,106,0.35)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x, y - h); g.lineTo(x + 10, y); g.closePath(); g.fill(); g.stroke();
      }
      // skulls
      g.fillStyle = 'rgba(232,223,201,0.5)';
      for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.fillRect(x - 3, y + 3, 6, 4); }
    } else {
      // rivers
      g.strokeStyle = 'rgba(70,100,110,0.75)'; g.lineWidth = 3;
      for (let k = 0; k < 4; k++) {
        let x = W * (0.25 + r() * 0.5), y = H * (0.15 + r() * 0.2);
        g.beginPath(); g.moveTo(x, y);
        for (let j = 0; j < 12; j++) { x += (r() - 0.45) * 70; y += 30 + r() * 25; g.lineTo(x, y); }
        g.stroke();
      }
      // mountains
      for (let i = 0; i < 90; i++) {
        const x = r() * W, y = r() * H, w = 22 + r() * 30, h = 18 + r() * 30;
        g.fillStyle = id === 'africa' ? 'rgba(150,100,50,0.9)' : 'rgba(140,110,80,0.9)';
        g.strokeStyle = T.ink; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x, y - h); g.lineTo(x + w / 2, y); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + w * 0.12, y); g.stroke();
      }
      // forests / scrub
      for (let i = 0; i < 260; i++) {
        const x = r() * W, y = r() * H;
        g.fillStyle = id === 'africa' ? 'rgba(90,100,40,0.75)' : 'rgba(40,70,40,0.8)';
        g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x, y - 14); g.lineTo(x + 6, y); g.closePath(); g.fill();
      }
      if (id === 'africa') {
        // dunes in the north
        g.strokeStyle = 'rgba(120,80,30,0.45)'; g.lineWidth = 2;
        for (let i = 0; i < 60; i++) { const x = r() * W, y = H * (0.08 + r() * 0.22); g.beginPath(); g.arc(x, y + 20, 22, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
      }
    }
    g.restore();
    if (!T.hell) { g.strokeStyle = T.ink; g.lineWidth = 3; g.stroke(land); }
    // frame, title cartouche, compass
    g.strokeStyle = T.ink; g.lineWidth = 10; g.strokeRect(12, 12, W - 24, H - 24);
    g.lineWidth = 2; g.strokeRect(28, 28, W - 56, H - 56);
    g.fillStyle = T.hell ? 'rgba(20,6,8,0.85)' : 'rgba(230,205,160,0.85)'; g.fillRect(48, 48, 380, 90);
    g.strokeRect(48, 48, 380, 90);
    g.fillStyle = T.ink; g.font = 'bold 30px Georgia, serif'; g.textBaseline = 'middle';
    g.fillText(T.title, 66, 93, 344);
    const cx = W - 120, cy = 120;
    g.strokeStyle = T.ink; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 46, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - 0.2) * 16, cy + Math.sin(a - 0.2) * 16); g.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62); g.closePath();
      g.fillStyle = i % 2 ? T.ink : (T.hell ? '#8a1020' : '#7a3a20'); g.fill();
    }
    g.fillStyle = T.ink; g.font = 'bold 22px Georgia, serif'; g.textAlign = 'center'; g.fillText('N', cx, cy - 76);
  }

  /* =================================================================
   * Dialogue: face close-ups with the text underneath.
   * ================================================================= */
  const Dialogue = {
    play(key, onDone) {
      const lines = REP.Story.SCENES[key];
      if (!lines || !lines.length) { if (onDone) onDone(); return; }
      const story = REP.Story.get();
      const you = story ? story.fighter : (REP.Profile.createdIds()[0] || 'duelist');
      const youName = REP.Characters.get(you).name;
      const other = (lines.find((l) => l.who !== 'you') || {}).who || 'duelist';
      const wrap = el('div', { class: 'dlg-wrap', role: 'dialog', 'aria-label': 'Story' });
      const faceL = el('canvas', { class: 'dlg-face left', width: 360, height: 360, 'aria-hidden': 'true' });
      const faceR = el('canvas', { class: 'dlg-face right', width: 360, height: 360, 'aria-hidden': 'true' });
      const name = el('div', { class: 'dlg-name' });
      const text = el('p', { class: 'dlg-text' });
      const hint = el('div', { class: 'dlg-hint', text: 'Tap to continue' });
      const skip = el('button', { class: 'btn subtle dlg-skip', text: 'Skip' });
      wrap.append(el('div', { class: 'dlg-stage' }, [faceL, faceR]), el('div', { class: 'dlg-box' }, [name, text, hint]), skip);
      document.getElementById('app').append(wrap);
      let i = -1, typing = 0, timer = 0, raf = 0, t0 = performance.now();
      const speakerId = (w) => (w === 'you' ? you : w);
      const draw = () => {
        const t = (performance.now() - t0) / 1000;
        try {
          REP.Renderer.drawPortrait(faceL, you, { face: true, time: t });
          REP.Renderer.drawPortrait(faceR, speakerId(lines[Math.max(0, i)].who === 'you' ? other : lines[Math.max(0, i)].who), { face: true, flip: true, time: t });
        } catch (e) { /* a portrait failing must never block the story */ }
        raf = requestAnimationFrame(draw);
      };
      const finish = () => {
        cancelAnimationFrame(raf); clearInterval(timer);
        document.removeEventListener('keydown', onKey);
        wrap.remove();
        REP.Story.markSeen(key);
        if (onDone) onDone();
      };
      const next = () => {
        if (typing) { clearInterval(timer); typing = 0; text.textContent = lines[i].text.replace(/\{you\}/g, youName); return; }
        i++;
        if (i >= lines.length) { finish(); return; }
        const L = lines[i];
        const sid = speakerId(L.who);
        const youSpeak = L.who === 'you';
        faceL.classList.toggle('speaking', youSpeak); faceR.classList.toggle('speaking', !youSpeak);
        name.textContent = REP.Characters.get(sid).name;
        name.classList.toggle('right', !youSpeak);
        const full = L.text.replace(/\{you\}/g, youName);
        let n = 0; typing = 1; text.textContent = '';
        clearInterval(timer);
        timer = setInterval(() => { n += 2; text.textContent = full.slice(0, n); if (n >= full.length) { clearInterval(timer); typing = 0; } }, 22);
        if (REP.Audio && REP.Audio.play) REP.Audio.play('ui');
      };
      const onKey = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); next(); } else if (e.code === 'Escape') finish(); };
      wrap.addEventListener('click', (e) => { if (e.target === skip) return; next(); });
      skip.addEventListener('click', (e) => { e.stopPropagation(); finish(); });
      document.addEventListener('keydown', onKey);
      draw();
      next();
    }
  };

  /* =================================================================
   * Live preview: a fighter running through its style on a loop
   * (footwork, the light string, heavy, low reap, rising strike,
   * a jumping attack, a dash).
   * ================================================================= */
  class Preview {
    constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.raf = 0; this.f = null; this.label = ''; }
    setSpec(spec) {
      REP.Profile.previewSpec = Object.assign({}, spec, { id: 'preview', created: true });
      this.f = new REP.Fighter('preview', 0, {});
      this.opp = { x: this.f.x + 260, z: this.f.z, y: 0, dead: false };
      this.x0 = this.f.x;
      this.t = 0;
    }
    start() {
      if (this.raf) return;
      let last = performance.now(), acc = 0;
      const loop = (now) => {
        this.raf = requestAnimationFrame(loop);
        if (!this.canvas.isConnected) { this.stop(); return; }
        acc += Math.min(100, now - last); last = now;
        while (acc >= 16.67) { this.step(); acc -= 16.67; }
        this.draw();
      };
      this.raf = requestAnimationFrame(loop);
    }
    stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
    step() {
      const f = this.f;
      if (!f) return;
      const t = this.t++ % 600;
      const it = { mx: 0, mz: 0, crouch: false, jump: false, dash: 0, dodge: 0, block: false };
      const q = {};
      const m = f.moves;
      if (t < 40) this.label = 'Stance';
      else if (t < 100) { it.mx = 1; this.label = 'Footwork'; }
      else if (t < 130) { it.mx = -1; this.label = 'Footwork'; }
      else if (t < 230) { if (t % 11 === 0) q.light = 1; this.label = 'String: ' + m.light.map((x) => x.name).join(' → '); }
      else if (t < 300) { if (t === 236) q.heavy = 1; this.label = 'Heavy: ' + m.heavy.name; }
      else if (t < 360) { it.crouch = true; if (t === 306) q.heavy = 1; this.label = 'Crouch + heavy: ' + m.sweep.name; }
      else if (t < 420) { if (t < 372) it.mx = -1; if (t === 366) q.heavy = 1; this.label = 'Back + heavy: ' + m.rising.name; }
      else if (t < 480) { if (t === 426) it.jump = true; if (t === 440) q.light = 1; this.label = 'Jump attack: ' + m.air.name; }
      else if (t < 540) { if (t === 486) it.dash = 1; this.label = 'Dash: ' + (f.art.dash ? f.art.dash.fwd : 'run'); }
      else { this.label = 'Throw: ' + REP.Throws.for(f).name; }
      if (t === 0) { f.x = this.x0; f.vx = 0; f.setState('idle'); }
      // keep the training post at a fixed distance so the fighter faces it
      this.opp.x = f.x + 260;
      const src = { intent: () => it, consume: (a) => { if (q[a]) { q[a] = 0; return true; } return false; }, peek: (a) => !!q[a] };
      f.stamina = f.maxStamina;
      f.spamHeat = {};
      f.control(src, this.opp);
      f.update();
      // never wander off the stage
      if (Math.abs(f.x - this.x0) > 160) f.x = this.x0 + Math.sign(f.x - this.x0) * 160;
    }
    draw() {
      const c = this.canvas, g = this.ctx, f = this.f;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      if (!f) return;
      const k = c.height / (190 * f.scale);
      // a soft camera that follows the fighter, with floor marks so steps read as movement
      const dx = f.x - this.x0;
      this.cam = (this.cam || 0) + (dx - (this.cam || 0)) * 0.12;
      const sx = c.width * 0.5 + (dx - this.cam) * k - f.facing * 10 * k;
      g.strokeStyle = 'rgba(232,220,196,0.12)'; g.lineWidth = 1;
      for (let i = -6; i <= 6; i++) {
        const gx = c.width * 0.5 + (i * 60 - this.cam) * k;
        g.beginPath(); g.moveTo(gx - 6 * k, c.height * 0.9); g.lineTo(gx + 6 * k, c.height * 0.9); g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.beginPath(); g.ellipse(sx, c.height * 0.9, 34 * f.scale * k, 7 * k, 0, 0, Math.PI * 2); g.fill();
      g.setTransform(k, 0, 0, k, sx, c.height * 0.9 - f.y * k);
      g.lineCap = 'round'; g.lineJoin = 'round';
      if (f.bodyRot) { const pv = 55 * f.scale; g.translate(0, -pv); g.rotate(f.bodyRot); g.translate(0, pv); }
      REP.InkArt.draw(g, f, REP.Renderer);
    }
  }

  /* =================================================================
   * Shared bits
   * ================================================================= */
  function modsLine(spec) {
    const m = P().mods(spec);
    const pct = (v) => (v >= 1 ? '+' : '') + Math.round((v - 1) * 100) + '%';
    return `Health <b>${pct(m.hp)}</b> · Damage <b>${pct(m.dmg)}</b> · Speed <b>${pct(m.speed)}</b> · Stamina use <b>${pct(m.sta)}</b>`;
  }
  function fighterSelect(selected, onPick) {
    return el('div', { class: 'slot-row' }, P().CUSTOM_IDS.map((id) => {
      const made = P().created(id);
      const d = made ? REP.Characters.get(id) : null;
      const b = el('button', { class: 'slot-chip' + (id === selected ? ' selected' : '') + (made ? '' : ' empty') }, [
        made ? REP.Screens.portrait(id, 'chip-portrait') : el('span', { class: 'slot-plus', text: '+' }),
        el('span', { text: made ? d.name : 'Empty slot' })
      ]);
      b.addEventListener('click', () => onPick(id));
      return b;
    }));
  }

  /* =================================================================
   * STORY — the world map
   * ================================================================= */
  const story = {
    view: null, pending: null,
    enter(opts) {
      REP.Screens.Portraits.clear();
      const body = document.getElementById('story-body');
      body.innerHTML = '';
      if (opts && opts.scene) this.pending = opts.scene;
      const s = REP.Story.get();
      const made = P().createdIds();
      if (!made.length) { this.renderWelcome(body); return; }
      if (!s) { this.renderBegin(body, made); return; }
      if (!P().created(s.fighter)) REP.Story.setFighter(made[0]);
      this.renderMap(body, REP.Story.get());
      // scenes waiting from the last fight
      if (this.pending) { const k = this.pending; this.pending = null; setTimeout(() => Dialogue.play(k, () => this.enter()), 250); }
    },

    renderWelcome(body) {
      body.append(el('div', { class: 'story-welcome panel' }, [
        el('div', { class: 'kicker', text: 'STORY MODE' }),
        el('h3', { text: 'What will become of the world' }),
        el('p', { class: 'lead', html: 'Vharzun, <b>The Collector</b>, has bound the world\'s twenty champions to his will. Cross four lands (the <b>Middle Kingdom</b>, the <b>Iron West</b>, the <b>Sun Kingdoms</b> and the <b>Collector\'s Hell</b>) and break every chain.' }),
        el('p', { class: 'lead dim', html: 'Story mode is fought with a fighter <b>you create</b>. They start weak: train at the <b>Dojo</b>, arm them at the <b>Blacksmith</b>, and win coins in every fight.' }),
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn primary big', text: 'Create your fighter', onclick: () => REP.UI.go('forge', { slot: 'custom1' }) })])
      ]));
    },

    renderBegin(body, made) {
      let pick = made[0];
      const sel = el('div');
      const draw = () => { sel.innerHTML = ''; sel.append(fighterSelect(pick, (id) => { if (P().created(id)) { pick = id; draw(); } else REP.UI.go('forge', { slot: id }); })); };
      draw();
      body.append(el('div', { class: 'story-welcome panel' }, [
        el('div', { class: 'kicker', text: 'STORY MODE' }),
        el('h3', { text: 'Begin the journey' }),
        el('p', { class: 'lead', html: '21 stages across four chapters. Every stage is <b>eight fights</b>, ending with a champion, and every stage is a <b>checkpoint</b>: lose any fight and that stage starts again from its first fight.' }),
        el('div', { class: 'section-label', text: 'Who walks the road?' }),
        sel,
        el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn primary big', text: 'Begin', onclick: () => { REP.Story.start(pick); Dialogue.play('intro', () => this.enter()); } })])
      ]));
    },

    renderMap(body, s) {
      const S = REP.Story;
      const curStage = S.stage(s.stage);
      const view = this.view === null || this.view > curStage.chapter ? curStage.chapter : this.view;
      this.view = view;
      const ch = S.CHAPTERS[view];
      const spec = P().spec(s.fighter), def = REP.Characters.get(s.fighter);

      // top: profile (left) · chapter (centre) · coins (right)
      const profile = el('button', { class: 'story-profile', title: 'Your fighters', onclick: () => REP.UI.go('forge', { slot: s.fighter }) }, [
        REP.Screens.portrait(s.fighter, 'sp-portrait', { face: true }),
        el('div', { class: 'sp-info' }, [el('b', { text: def.name }), el('span', { text: `Level ${P().level(spec)} · ${def.title}` })])
      ]);
      const coins = el('div', { class: 'coin-pill big', 'data-coins': '', html: coinTag(P().coins()) });
      const head = el('div', { class: 'story-top' }, [
        el('button', { class: 'back-btn', 'aria-label': 'Back', html: '&#8592;', onclick: () => REP.UI.go('menu') }),
        profile,
        el('div', { class: 'story-chapter' }, [
          el('button', { class: 'ch-arrow', 'aria-label': 'Previous chapter', html: '&#9664;', disabled: view <= 0 ? true : null, onclick: () => { this.view = view - 1; this.enter(); } }),
          el('div', { class: 'ch-title' }, [el('small', { text: `CHAPTER ${ch.num}` }), el('b', { text: ch.name })]),
          el('button', { class: 'ch-arrow', 'aria-label': 'Next chapter', html: '&#9654;', disabled: view >= curStage.chapter ? true : null, onclick: () => { this.view = view + 1; this.enter(); } })
        ]),
        coins
      ]);

      // the map with its stages
      const frame = el('div', { class: 'map-frame' + (ch.id === 'hell' ? ' hell' : '') });
      frame.style.backgroundImage = `url("${mapURL(ch.map)}")`;
      const stages = S.STAGES.filter((st) => st.chapter === view);
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'map-path');
      const poly = document.createElementNS(svgNS, 'polyline');
      poly.setAttribute('points', stages.map((st) => `${st.at[0] * 100},${st.at[1] * 100}`).join(' '));
      svg.append(poly);
      frame.append(svg);
      let selected = s.done ? null : (curStage.chapter === view ? curStage.index : null);
      const panel = el('div', { class: 'stage-panel' });
      const showPanel = (idx) => { panel.innerHTML = ''; panel.append(this.stageCard(s, idx)); frame.querySelectorAll('.stage-node').forEach((n) => n.classList.toggle('picked', +n.dataset.i === idx)); };
      stages.forEach((st) => {
        const state = s.done || st.index < s.stage ? 'cleared' : st.index === s.stage ? 'current' : 'locked';
        const node = el('button', { class: 'stage-node ' + state + (st.boss ? ' boss' : ''), 'data-i': st.index, style: { left: st.at[0] * 100 + '%', top: st.at[1] * 100 + '%' }, 'aria-label': st.name }, [
          el('span', { class: 'sn-num', text: st.boss ? '☠' : String(st.index + 1) }),
          el('span', { class: 'sn-name', text: st.name })
        ]);
        node.addEventListener('click', () => showPanel(st.index));
        frame.append(node);
      });
      if (selected === null) selected = stages[stages.length - 1].index;
      showPanel(selected);

      // corners: Dojo (bottom-left) and Blacksmith (bottom-right)
      const dojo = el('button', { class: 'corner-btn dojo-btn', onclick: () => REP.UI.go('dojo') }, [el('i', { class: 'cb-icon', text: '⛩' }), el('span', { text: 'Dojo' })]);
      const smith = el('button', { class: 'corner-btn smith-btn', onclick: () => REP.UI.go('smith') }, [el('i', { class: 'cb-icon', text: '⚒' }), el('span', { text: 'Blacksmith' })]);
      body.append(head, el('div', { class: 'map-area' }, [frame, panel]), dojo, smith);
    },

    stageCard(s, idx) {
      const S = REP.Story, st = S.stage(idx);
      const champ = REP.Characters.get(st.champion);
      if (s.done || idx < s.stage) {
        return el('div', { class: 'stage-card cleared' }, [
          el('div', { class: 'kicker', text: 'CLEARED' }),
          el('h3', { text: st.name }),
          el('p', { class: 'lead dim', html: st.boss ? 'Vharzun has fallen. The world is free.' : `<b>${escapeHTML(champ.name)}</b> is free of the Collector.` }),
          s.done && idx === S.LAST ? el('div', { class: 'btn-row' }, [el('button', { class: 'btn subtle', text: 'New journey', onclick: () => REP.Screens.confirmBox('Start a new journey?', 'Your fighters, coins and gear stay. The map starts again from the first stage.', 'Start again', () => { REP.Story.reset(); this.view = null; this.enter(); }) })]) : null
        ]);
      }
      if (idx > s.stage) {
        return el('div', { class: 'stage-card locked' }, [el('div', { class: 'kicker', text: 'LOCKED' }), el('h3', { text: st.name }), el('p', { class: 'lead dim', text: 'Clear the stages before it to travel here.' })]);
      }
      const pips = el('div', { class: 'fight-pips' });
      const n = st.boss ? 1 : S.FIGHTS_PER_STAGE;
      for (let i = 0; i < n; i++) pips.append(el('i', { class: (i < s.fight ? 'won' : i === s.fight ? 'next' : '') + (!st.boss && i === n - 1 ? ' champ' : '') }));
      const oppId = S.opponent(s.stage, s.fight);
      const opp = REP.Characters.get(oppId);
      const champFight = S.isChampionFight(s);
      return el('div', { class: 'stage-card current' + (st.boss ? ' boss' : '') }, [
        el('div', { class: 'sc-left' }, [
          el('div', { class: 'kicker', text: st.boss ? 'FINAL STAGE' : `STAGE ${idx + 1} · CHECKPOINT` }),
          el('h3', { text: st.name }),
          pips,
          el('p', { class: 'lead dim', html: st.boss ? 'Vharzun on his own throne: far stronger than the Vharzun of the Campaign.' : `Fight <b>${s.fight + 1}</b> of ${n}. Lose and this stage starts again from fight 1. ${champFight ? '' : `Champion: <b>${escapeHTML(champ.name)}</b>.`}` })
        ]),
        el('div', { class: 'sc-opp' }, [
          REP.Screens.portrait(oppId, 'sc-portrait', { flip: true, animate: champFight }),
          el('div', { class: 'sc-info' }, [
            el('b', { text: opp.name }),
            el('span', { text: `${REP.Weapons[opp.weapon].name} · ${REP.Arts.of(opp).name}` }),
            el('span', { class: 'sc-arena', text: '⛰ ' + ((REP.Stages.ARENAS[S.arenaFor(s.stage, s.fight)] || {}).name || '') }),
            S.CHAMPION_CHI[oppId] && champFight ? el('span', { class: 'chi-tag', text: 'Chi: ' + REP.Chi.POWERS[S.CHAMPION_CHI[oppId]].name }) : null
          ])
        ]),
        el('div', { class: 'sc-actions' }, [el('button', { class: 'btn primary big', text: st.boss ? 'Face Vharzun' : champFight ? 'Face the champion' : 'Fight', onclick: () => this.launch() })])
      ]);
    },

    launch() {
      const s = REP.Story.get();
      const scene = REP.Story.sceneBefore(s);
      if (scene) { Dialogue.play(scene, () => this.launch()); return; }
      REP.UI.go('game', REP.Story.fightOptions((res) => this.onFightEnd(res)));
    },

    onFightEnd(res) {
      const S = REP.Story;
      const s = S.get();
      const champ = S.isChampionFight(s);
      const g = s.stage;
      const rw = P().reward(res, res.stats, { mode: 'story', difficulty: res.opts.difficulty, mul: champ && !res.opts.boss ? 2 : 1, bonus: res.opts.boss ? 40 : 0, bonusLabel: 'The Collector falls' });
      const coins = P().award(rw);
      const spec = P().spec(s.fighter);
      if (res.playerWon) {
        spec.wins = (spec.wins || 0) + 1; P().saveSpec(spec);
        const r = S.recordWin();
        if (r.finished) return { title: 'The Collector falls', message: 'The world is free.' + coins, next: () => { this.pending = r.scene; REP.UI.go('story'); }, nextLabel: 'Continue', noRematch: true, quitLabel: 'Map' };
        if (r.stageCleared) {
          return { title: `${REP.Characters.get(r.champion).name} is free`, message: `Stage cleared. Checkpoint saved.${coins}`,
            next: () => { this.pending = r.scene; this.view = null; REP.UI.go('story'); }, nextLabel: 'Continue', noRematch: true, quitLabel: 'Map' };
        }
        const s2 = S.get();
        const nextScene = S.sceneBefore(s2);
        const nextId = S.opponent(s2.stage, s2.fight);
        return {
          title: 'Victory', message: `Fight ${s2.fight} of ${S.FIGHTS_PER_STAGE} won. Next: <b>${escapeHTML(REP.Characters.get(nextId).name)}</b>.${coins}`,
          next: nextScene ? () => REP.UI.go('story') : () => { REP.Game.stop(); REP.Game.start(S.fightOptions((r2) => this.onFightEnd(r2))); },
          nextLabel: S.isChampionFight(s2) ? 'Face the champion' : 'Next fight', noRematch: true, quitLabel: 'Map'
        };
      }
      const lost = S.recordLoss();
      return {
        title: 'Defeated', message: `You fell at fight ${lost.reached + 1}. The stage starts again from fight 1. Train at the Dojo or visit the Blacksmith if you need an edge.${coins}`,
        next: () => { REP.Game.stop(); REP.Game.start(S.fightOptions((r2) => this.onFightEnd(r2))); }, nextLabel: 'Retry stage', noRematch: true, quitLabel: 'Map'
      };
    }
  };

  /* =================================================================
   * FORGE — create and edit your two fighters
   * ================================================================= */
  const forge = {
    slot: 'custom1', spec: null, preview: null, group: 'fighter',
    enter(opts) {
      REP.Screens.Portraits.clear();
      if (opts && opts.slot) { this.slot = opts.slot; this.spec = null; }
      if (!this.spec || this.spec.id !== this.slot) this.spec = P().spec(this.slot);
      this.render();
    },
    render() {
      const body = document.getElementById('forge-body');
      body.innerHTML = '';
      const spec = this.spec;
      const Pr = P();
      // keep the style legal for the body and weapon
      const legal = REP.Arts.stylesFor(spec.weapon, spec.body);
      if (!legal.includes(spec.art)) spec.art = legal.find((a) => Pr.ownsStyle(a)) || legal[0] || 'brawler';

      const canvas = el('canvas', { class: 'forge-preview', width: 420, height: 420, 'aria-label': 'Animated preview of your fighter' });
      const label = el('div', { class: 'preview-label' });
      if (this.preview) this.preview.stop();
      this.preview = new Preview(canvas);
      this.preview.setSpec(spec);
      this.preview.start();
      const lbl = () => { if (!canvas.isConnected) return; label.textContent = this.preview.label; requestAnimationFrame(lbl); };
      requestAnimationFrame(lbl);
      const art = REP.Arts.ARTS[spec.art];
      const def = Pr.build(spec, 'preview');

      const left = el('div', { class: 'forge-left panel' }, [
        canvas, label,
        el('div', { class: 'forge-style' }, [
          el('b', { text: art.name }), el('span', { class: 'dim', text: ' · ' + art.origin }),
          el('p', { text: art.desc }),
          el('div', { class: 'mods', html: modsLine(spec) }),
          REP.Screens.statBars(def.stats)
        ])
      ]);

      const row = (title, items) => el('div', { class: 'forge-row' }, [el('div', { class: 'section-label', text: title }), el('div', { class: 'opt-row' }, items)]);
      const opt = (label, on, locked, onClick, extra) => {
        const b = el('button', { class: 'opt' + (on ? ' on' : '') + (locked ? ' locked' : ''), title: locked ? locked : label }, [el('span', { text: label }), locked ? el('small', { text: locked }) : (extra ? el('small', { text: extra }) : null)]);
        b.addEventListener('click', onClick);
        return b;
      };
      const set = (k, v) => { spec[k] = v; this.render(); };
      const nameIn = el('input', { class: 'text-input', type: 'text', maxlength: '18', value: spec.name, 'aria-label': 'Fighter name' });
      nameIn.addEventListener('input', () => { spec.name = nameIn.value.trim() || 'Wanderer'; });

      const gearRow = (slot) => row(Pr.SLOT_NAMES[slot], Pr.shopGear(slot).map((g) => {
        const own = Pr.ownsGear(slot, g.id);
        const perk = [g.hp ? `+${Math.round(g.hp * 100)}% hp` : '', g.spd ? `${g.spd > 0 ? '+' : ''}${Math.round(g.spd * 100)}% spd` : ''].filter(Boolean).join(' ');
        const b = opt(g.name, spec[slot] === g.id, own ? null : `Blacksmith · ${coinTag(g.price)}`, () => (own ? set(slot, g.id) : REP.UI.go('smith', { tab: slot, focus: g.id })), perk || null);
        b.classList.add('rar-' + Pr.rarity(g.price).toLowerCase());
        return b;
      }));
      const swatches = (title, key, list) => row(title, list.map((c) => { const b = opt('', (spec[key] || (key === 'trim' ? spec.accent : null)) === c, null, () => set(key, c)); b.classList.add('swatch'); b.style.setProperty('--sw', c); b.title = title; return b; }));
      const GROUPS = {
        fighter: ['Fighter', () => [
          el('div', { class: 'forge-row' }, [el('div', { class: 'section-label', text: 'Name' }), nameIn]),
          row('Body type', Object.keys(Pr.BODIES).map((k) => opt(Pr.BODIES[k].name, spec.body === k, null, () => set('body', k), Pr.BODIES[k].desc.split('.')[0]))),
          row('Weapon (most expensive first)', Pr.shopWeapons().map((id) => {
            const own = Pr.ownsWeapon(id), price = Pr.WEAPON_PRICE[id] || 0;
            const b = opt(REP.Weapons[id].name, spec.weapon === id, own ? null : `Blacksmith · ${coinTag(Pr.weaponPrice(id))}`, () => (own ? set('weapon', id) : REP.UI.go('smith', { tab: 'weapons', focus: id })));
            b.classList.add('rar-' + Pr.rarity(price).toLowerCase());
            return b;
          })),
          row('Fighting style (suits your body and weapon)', legal.map((id) => {
            const own = Pr.ownsStyle(id);
            return opt(REP.Arts.ARTS[id].name, spec.art === id, own ? null : `Dojo · ${coinTag(Pr.STYLE_PRICE)}`, () => (own ? set('art', id) : REP.UI.go('dojo', { focus: id })), REP.Arts.ARTS[id].origin);
          }))
        ]],
        head: ['Head', () => [gearRow('hair'), swatches('Hair colour', 'hairColor', Pr.HAIR_COLORS), gearRow('head'), gearRow('face'), swatches('Eyes', 'eyes', Pr.EYE_COLORS)]],
        body: ['Body', () => [gearRow('torso'), gearRow('shoulders'), gearRow('arms'), gearRow('belt')]],
        legs: ['Legs', () => [gearRow('lower'), gearRow('feet')]],
        back: ['Back & aura', () => [gearRow('back'), gearRow('aura')]],
        colours: ['Colours', () => [
          swatches('Signature colour', 'accent', Pr.ACCENTS), swatches('Trim (sashes, capes, banners)', 'trim', Pr.ACCENTS),
          swatches('Cloth', 'cloth', Pr.CLOTHS), swatches('Skin', 'skin', Pr.SKINS), gearRow('finish')
        ]]
      };
      if (!GROUPS[this.group]) this.group = 'fighter';
      const random = () => {
        // a random look from what this fighter already owns
        const r = (list) => list[Math.floor(Math.random() * list.length)];
        for (const slot of Pr.SLOTS) { const own = Pr.GEAR[slot].filter((g) => Pr.ownsGear(slot, g.id)); if (own.length) spec[slot] = r(own).id; }
        spec.accent = r(Pr.ACCENTS); spec.trim = r(Pr.ACCENTS); spec.cloth = r(Pr.CLOTHS);
        spec.hairColor = r(Pr.HAIR_COLORS); spec.eyes = r(Pr.EYE_COLORS); spec.skin = r(Pr.SKINS);
        this.render();
      };

      const right = el('div', { class: 'forge-right' }, [
        el('div', { class: 'forge-slots' }, [fighterSelect(this.slot, (id) => { this.slot = id; this.spec = P().spec(id); this.render(); })]),
        el('div', { class: 'tab-row forge-tabs' }, [
          ...Object.keys(GROUPS).map((g) => el('button', { class: 'tab' + (g === this.group ? ' on' : ''), text: GROUPS[g][0], onclick: () => { this.group = g; this.render(); } })),
          el('button', { class: 'tab subtle', text: '⚄ Random look', title: 'Mix the pieces you own at random', onclick: random })
        ]),
        ...GROUPS[this.group][1](),
        el('div', { class: 'btn-row forge-save' }, [
          el('button', { class: 'btn primary big', text: Pr.created(this.slot) ? 'Save fighter' : 'Create fighter', onclick: () => {
            Pr.saveSpec(spec);
            const s = REP.Story.get();
            if (s && !Pr.created(s.fighter)) REP.Story.setFighter(this.slot);
            REP.UI.go('story');
          } }),
          REP.Story.get() && Pr.createdIds().length > 1 && REP.Story.get().fighter !== this.slot && Pr.created(this.slot)
            ? el('button', { class: 'btn', text: 'Take on the journey', onclick: () => { Pr.saveSpec(spec); REP.Story.setFighter(this.slot); REP.UI.go('story'); } }) : null
        ])
      ]);
      body.append(el('div', { class: 'forge' }, [left, right]));
    }
  };

  /* =================================================================
   * DOJO — training, styles, chi, and the two masters
   * ================================================================= */
  const dojo = {
    who: null, focus: null,
    enter(opts) {
      REP.Screens.Portraits.clear();
      this.focus = opts && opts.focus;
      const made = P().createdIds();
      if (!this.who || !P().created(this.who)) this.who = REP.Story.fighterId() || made[0] || null;
      this.render();
    },
    render() {
      const body = document.getElementById('dojo-body');
      body.innerHTML = '';
      const Pr = P();
      if (!this.who) { body.append(el('div', { class: 'panel story-welcome' }, [el('h3', { text: 'No fighter yet' }), el('p', { class: 'lead', text: 'Create a fighter before you train.' }), el('button', { class: 'btn primary', text: 'Create', onclick: () => REP.UI.go('forge', { slot: 'custom1' }) })])); return; }
      const spec = Pr.spec(this.who);
      const s = REP.Story.get();

      const masters = el('div', { class: 'masters' }, ['duelist', 'warden'].map((m) => {
        const d = REP.Characters.get(m);
        const beaten = s && s.masters && s.masters[m];
        return el('div', { class: 'master panel' }, [
          REP.Screens.portrait(m, 'master-portrait', { animate: true }),
          el('div', { class: 'master-info' }, [
            el('div', { class: 'kicker', text: 'MASTER' }), el('h3', { text: d.name }),
            el('p', { class: 'lead dim', text: m === 'duelist' ? 'Teaches speed, precision and the sword.' : 'Teaches patience, armour and the hammer.' }),
            el('div', { class: 'btn-row' }, [
              el('button', { class: 'btn', text: 'Spar', title: 'A gentle bout. A win pays 1 coin.', onclick: () => this.fight(m, false) }),
              el('button', { class: 'btn primary', text: beaten ? 'Fight for real again' : 'Fight for real', title: 'Full strength. Very dangerous.', onclick: () => {
                const key = 'master:' + m;
                Dialogue.play(key, () => this.fight(m, true));
              } })
            ]),
            el('small', { class: 'dim', text: beaten ? 'Defeated for real. Rematches pay 5 ◈.' : 'Beat them for real: 40 ◈.' })
          ])
        ]);
      }));

      const train = el('div', { class: 'panel train' }, [
        el('h3', { text: 'Training' }),
        el('div', { class: 'dim', html: modsLine(spec) }),
        ...Object.keys(Pr.ATTRS).map((k) => {
          const lv = spec.attrs[k], max = lv >= Pr.ATTR_MAX, cost = Pr.trainCost(lv);
          const pips = el('span', { class: 'attr-pips' }, Array.from({ length: Pr.ATTR_MAX }, (_, i) => el('i', { class: i < lv ? 'on' : '' })));
          return el('div', { class: 'attr-row' }, [
            el('div', { class: 'attr-name' }, [el('b', { text: Pr.ATTRS[k].name }), el('small', { text: Pr.ATTRS[k].desc })]),
            pips,
            el('button', { class: 'btn', disabled: max || Pr.coins() < cost ? true : null, text: max ? 'Mastered' : `Train · ${coinTag(cost)}`, onclick: () => { if (Pr.train(this.who, k)) { this.render(); } } })
          ]);
        })
      ]);

      const styles = Object.keys(REP.Arts.FITS).filter((id) => !REP.Arts.BASIC_STYLES.includes(id));
      const stylePanel = el('div', { class: 'panel styles' }, [
        el('h3', { text: 'Fighting styles' }),
        el('p', { class: 'dim', text: 'Each style suits certain weapons and body types. Learn one here, then choose it in the fighter creator.' }),
        el('div', { class: 'style-grid' }, styles.map((id) => {
          const a = REP.Arts.ARTS[id], f = REP.Arts.FITS[id], own = Pr.ownsStyle(id);
          const bodies = f[1].split('').map((b) => Pr.BODIES[b].name).join(' / ');
          const card = el('div', { class: 'style-card' + (own ? ' owned' : '') + (this.focus === id ? ' focus' : '') }, [
            el('b', { text: a.name }), el('small', { text: a.origin }),
            el('p', { text: a.desc }),
            el('small', { class: 'dim', text: `Weapons: ${f[0] === '*' ? 'any' : f[0].split(' ').join(', ')} · Bodies: ${bodies}` }),
            own ? el('span', { class: 'owned-tag', text: 'Learned' }) : el('button', { class: 'btn', disabled: Pr.coins() < Pr.STYLE_PRICE ? true : null, text: `Learn · ${coinTag(Pr.STYLE_PRICE)}`, onclick: () => { if (Pr.buy('style', id, Pr.STYLE_PRICE)) this.render(); } })
          ]);
          return card;
        }))
      ]);

      let chiPanel = null;
      if (s && s.chi) {
        chiPanel = el('div', { class: 'panel chi' }, [
          el('h3', { text: 'Chi forms' }),
          el('p', { class: 'dim', text: 'Fill the chi meter by fighting, then hold DOWN and press GRAB. Your fighter uses the form equipped here.' }),
          el('div', { class: 'style-grid' }, Object.keys(REP.Chi.POWERS).map((id) => {
            const pw = REP.Chi.POWERS[id], own = id === 'blast' || Pr.get().owned.styles.includes('chi:' + id), on = (spec.chi || 'blast') === id;
            return el('div', { class: 'style-card' + (on ? ' owned focus' : '') }, [
              el('b', { text: pw.name }), el('p', { text: pw.desc }),
              own ? el('button', { class: 'btn' + (on ? ' primary' : ''), text: on ? 'Equipped' : 'Equip', onclick: () => { const sp = Pr.spec(this.who); sp.chi = id; Pr.saveSpec(sp); this.render(); } })
                : el('button', { class: 'btn', disabled: Pr.coins() < Pr.CHI_PRICE ? true : null, text: `Learn · ${coinTag(Pr.CHI_PRICE)}`, onclick: () => { if (Pr.buy('style', 'chi:' + id, Pr.CHI_PRICE)) this.render(); } })
            ]);
          }))
        ]);
      }

      body.append(el('div', { class: 'dojo' }, [
        el('div', { class: 'dojo-who' }, [el('div', { class: 'section-label', text: 'Training' }), fighterSelect(this.who, (id) => { if (P().created(id)) { this.who = id; this.render(); } else REP.UI.go('forge', { slot: id }); })]),
        masters, train, chiPanel, stylePanel
      ]));
      if (this.focus) requestAnimationFrame(() => { const f = body.querySelector('.style-card.focus'); if (f) f.scrollIntoView({ block: 'center' }); });
    },
    fight(master, real) {
      if (!REP.Story.get()) REP.Story.start(this.who);
      else REP.Story.setFighter(this.who);
      REP.UI.go('game', REP.Story.masterOptions(master, real, (res) => this.onEnd(res, master, real)));
    },
    onEnd(res, master, real) {
      const s = REP.Story.get();
      let rw;
      let scene = null;
      if (res.playerWon && real) {
        const first = !(s.masters && s.masters[master]);
        rw = { total: first ? 40 : 5, lines: [[first ? 'The master falls' : 'Master rematch', first ? 40 : 5]] };
        s.masters = s.masters || {}; s.masters[master] = true; REP.Story.save(s);
        if (first) scene = 'beat:' + master;
      } else if (res.playerWon) {
        rw = { total: 1, lines: [['Sparring', 1]] };
      } else rw = { total: 0, lines: [], note: 'Lessons are free. Coins are not.' };
      const coins = P().award(rw);
      return {
        title: res.playerWon ? (real ? 'The master falls' : 'Good spar') : 'Back to training',
        message: (res.playerWon ? (real ? 'You beat a master at full strength.' : 'Keep it up.') : 'The masters are patient. Train and try again.') + coins,
        next: () => { if (scene) Dialogue.play(scene, () => REP.UI.go('dojo')); else REP.UI.go('dojo'); }, nextLabel: 'Back to the Dojo', retryLabel: 'Again', quitLabel: 'Dojo'
      };
    }
  };

  /* =================================================================
   * BLACKSMITH — weapons, armour and clothing
   * ================================================================= */
  const smith = {
    tab: 'weapons', try: null, who: null,
    enter(opts) {
      REP.Screens.Portraits.clear();
      if (opts && opts.tab) this.tab = opts.tab;
      this.try = opts && opts.focus ? { tab: this.tab, id: opts.focus } : null;
      this.who = REP.Story.fighterId() || P().createdIds()[0] || null;
      this.render();
    },
    render() {
      const body = document.getElementById('smith-body');
      body.innerHTML = '';
      const Pr = P();
      const tabs = ['weapons', ...Pr.SLOTS];
      const spec = this.who ? Object.assign({}, Pr.spec(this.who)) : Object.assign(Pr.spec('custom1'), { name: 'Mannequin' });
      if (this.try) { if (this.try.tab === 'weapons') spec.weapon = this.try.id; else spec[this.try.tab] = this.try.id; }
      if (!REP.Arts.fits(spec.art, spec.weapon, spec.body)) spec.art = REP.Arts.stylesFor(spec.weapon, spec.body)[0] || 'brawler';
      Pr.previewSpec = Object.assign({}, spec, { id: 'preview', created: true });
      const canvas = el('canvas', { class: 'forge-preview', width: 360, height: 360 });
      const pv = new Preview(canvas); pv.setSpec(spec); pv.start();
      const lbl = el('div', { class: 'preview-label' });
      const tick = () => { if (!canvas.isConnected) return; lbl.textContent = pv.label; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);

      const list = el('div', { class: 'shop-grid' });
      if (this.tab === 'weapons') {
        Pr.shopWeapons().forEach((id) => {
          const w = REP.Weapons[id], own = Pr.ownsWeapon(id), price = Pr.weaponPrice(id);
          const sp = (w.specials || []).map((k) => (REP.SPECIALS[k] ? REP.SPECIALS[k].name : k)).join(', ');
          list.append(this.card(w.name, w.desc, `Range ${w.stats.range} · Speed ${w.stats.speed} · Damage ${w.stats.damage}${sp ? ' · ' + sp : ''}`, own, price, id, () => Pr.buy('weapon', id, price), Pr.rarity(Pr.WEAPON_PRICE[id] || 0)));
        });
      } else {
        const slot = this.tab;
        Pr.shopGear(slot).forEach((g) => {
          const own = Pr.ownsGear(slot, g.id);
          const perk = [g.hp ? `+${Math.round(g.hp * 100)}% health` : '', g.spd ? `${g.spd > 0 ? '+' : ''}${Math.round(g.spd * 100)}% speed` : ''].filter(Boolean).join(' · ') || 'Looks only';
          list.append(this.card(g.name, '', perk, own, g.price, g.id, () => Pr.buy('gear', slot + ':' + g.id, g.price), Pr.rarity(g.price)));
        });
      }
      body.append(el('div', { class: 'smith' }, [
        el('div', { class: 'forge-left panel' }, [canvas, lbl, el('p', { class: 'dim', text: this.who ? 'Click an item to try it on.' : 'Create a fighter to equip what you buy.' })]),
        el('div', { class: 'smith-right' }, [
          el('div', { class: 'tab-row' }, tabs.map((t) => el('button', { class: 'tab' + (t === this.tab ? ' on' : ''), text: t === 'weapons' ? 'Weapons' : Pr.SLOT_NAMES[t], onclick: () => { this.tab = t; this.try = null; this.render(); } }))),
          list
        ])
      ]));
    },
    card(name, desc, stats, own, price, id, buy, rar) {
      const Pr = P();
      const on = this.try && this.try.id === id;
      const equip = () => {
        if (!this.who) return;
        const sp = Pr.spec(this.who);
        if (this.tab === 'weapons') sp.weapon = id; else sp[this.tab] = id;
        const legal = REP.Arts.stylesFor(sp.weapon, sp.body);
        if (!legal.includes(sp.art)) sp.art = legal.find((a) => Pr.ownsStyle(a)) || legal[0] || 'brawler';
        Pr.saveSpec(sp); this.try = null; this.render();
      };
      const c = el('div', { class: 'shop-card' + (own ? ' owned' : '') + (on ? ' focus' : '') + (rar ? ' rar-' + rar.toLowerCase() : '') }, [
        el('div', { class: 'card-head' }, [el('b', { text: name }), rar ? el('span', { class: 'rarity', text: rar }) : null]),
        desc ? el('p', { text: desc }) : null,
        el('small', { class: 'dim', text: stats }),
        el('div', { class: 'btn-row' }, [
          own ? el('button', { class: 'btn', text: this.who ? 'Equip' : 'Owned', disabled: this.who ? null : true, onclick: (e) => { e.stopPropagation(); equip(); } })
            : el('button', { class: 'btn primary', disabled: Pr.coins() < price ? true : null, text: `Buy · ${coinTag(price)}`, onclick: (e) => { e.stopPropagation(); if (buy()) { if (REP.Audio && REP.Audio.play) REP.Audio.play('unlock'); equip(); } } })
        ])
      ]);
      c.addEventListener('click', () => { this.try = { tab: this.tab, id }; this.render(); });
      return c;
    }
  };

  /* Every coin counter on screen follows the profile. */
  const syncCoins = () => document.querySelectorAll('[data-coins]').forEach((n) => { n.innerHTML = coinTag(P().coins()); });
  document.addEventListener('rep:profile', syncCoins);
  syncCoins();

  REP.Dialogue = Dialogue;
  REP.StoryUI = { Preview, mapURL };
  Object.assign(REP.Screens, { story, forge, dojo, smith });
})();
