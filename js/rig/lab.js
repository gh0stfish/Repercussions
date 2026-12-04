/* REPERCUSSION — Rig Lab (hidden test page: rig-lab.html)
 *
 * Boots the real game loop on its own page so a sprite rig can be tried with
 * every mechanic, without touching index.html or the player's save:
 *   - unlocks, stats and campaign writes are swallowed while the lab runs;
 *   - lab settings live under their own localStorage key.
 */
(function () {
  'use strict';
  const REP = window.REP;
  const Rig = REP.SpriteRig;
  const LAB_KEY = 'repercussion.riglab.v1';
  const $ = (id) => document.getElementById(id);

  /* ---- sandbox: the lab never writes progress ---- */
  ['saveUnlocks', 'saveStats', 'saveCampaign', 'wipeAll'].forEach((k) => { if (REP.Storage[k]) REP.Storage[k] = function () {}; });
  if (REP.Campaign) ['save', 'clear', 'reset'].forEach((k) => { if (typeof REP.Campaign[k] === 'function') REP.Campaign[k] = function () {}; });

  function readLab() { try { return JSON.parse(localStorage.getItem(LAB_KEY)) || {}; } catch (e) { return {}; } }
  function writeLab(v) { try { localStorage.setItem(LAB_KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  let lab = readLab();
  lab.tune = lab.tune || {};

  /* ---- rig ---- */
  const def = REP.DuelistRig;
  Rig.install();
  const ready = Rig.register('duelist', def).catch((e) => { console.error(e); alert('Could not load the Duelist rig images. ' + e.message); });
  const slotList = () => def.slots.filter((s) => typeof s !== 'string');
  function applyTune() {
    for (const sl of slotList()) Object.assign(sl, lab.tune[sl.name] || {});
  }
  applyTune();
  // look: 'mesh' (silhouette), 'sprite' (painted parts), 'off' (original drawing)
  const LOOKS = ['mesh', 'sprite', 'off'];
  const LOOK_LABEL = { mesh: 'Silhouette', sprite: 'Painted', off: 'Original' };
  let look = LOOKS.includes(lab.look) ? lab.look : 'mesh';
  function applyLook() { Rig.enabled = look !== 'off'; if (look !== 'off') Rig.mode = look; }
  applyLook();
  ['accents', 'eye', 'sway'].forEach((k) => { if (typeof lab[k] === 'boolean') Rig[k] = lab[k]; });
  if (lab.bones) Rig.showBones = true;
  if (lab.rim === false) Rig.rim = false;

  /* ---- speed control: 1×, ½×, ¼×, frozen ---- */
  const SPEEDS = [1, 0.5, 0.25, 0];
  let speedIx = 0, stepAcc = 0;
  const G = REP.Game;
  const step = G.step;
  G.step = function () {
    const sp = SPEEDS[speedIx];
    stepAcc += sp;
    while (stepAcc >= 1) {
      stepAcc -= 1;
      endless(this);
      step.call(this);
    }
  };
  const render = REP.Renderer.render;
  REP.Renderer.render = function (game) {
    if (SPEEDS[speedIx] !== 1) game.alpha = 1; // no in-between blending while slowed or frozen
    return render.call(this, game);
  };

  function endless(game) {
    if (!game.opts || !game.opts.labEndless || game.phase !== 'fight') return;
    game.fighters.forEach((f, i) => {
      if (game.boss && i === 1) return; // the boss must still be able to change form
      if (f.hp < f.maxHp * 0.5) { f.hp = f.maxHp; f.hpGhost = f.maxHp; }
    });
  }

  /* ---- navigation stub (the game calls REP.UI.go when you quit) ---- */
  REP.UI = {
    current: 'game',
    go() { if (G.running) G.stop(); showSetup(true); }
  };

  /* ---- setup panel ---- */
  const C = REP.Characters;
  function fillSelect(sel, items, value) {
    sel.innerHTML = '';
    for (const [v, label] of items) {
      const o = document.createElement('option');
      o.value = v; o.textContent = label;
      sel.append(o);
    }
    if (value && items.some(([v]) => v === value)) sel.value = value;
  }
  const charItems = Object.keys(C.all).map((id) => [id, (C.all[id].name || id) + (REP.SpriteRig.RIGS[id] ? '  ★ rigged' : '')]);
  fillSelect($('lab-p1'), charItems, lab.p1 || 'duelist');
  fillSelect($('lab-p2'), charItems, lab.p2 || 'duelist');
  fillSelect($('lab-arena'), Object.keys(REP.Stages.ARENAS).map((id) => [id, REP.Stages.ARENAS[id].name || id]), lab.arena || 'hall');
  if (lab.mode) $('lab-mode').value = lab.mode;
  if (lab.rounds) $('lab-rounds').value = String(lab.rounds);
  if (lab.endless === false) $('lab-endless').checked = false;

  function showSetup(on) {
    $('lab-setup').hidden = !on;
    $('lab-bar').hidden = on;
    if (on) $('lab-tune').hidden = true;
  }

  function start() {
    const mode = $('lab-mode').value;
    lab.p1 = $('lab-p1').value; lab.p2 = $('lab-p2').value; lab.arena = $('lab-arena').value;
    lab.mode = mode; lab.rounds = +$('lab-rounds').value; lab.endless = $('lab-endless').checked;
    writeLab(lab);
    const boss = mode === 'boss';
    const opts = {
      p1: lab.p1,
      p2: boss ? C.bossId : lab.p2,
      arena: lab.arena,
      mode: 'quick',
      rounds: lab.rounds,
      difficulty: (mode === 'dummy' || boss) ? 'normal' : mode,
      dummy: mode === 'dummy',
      boss,
      infiniteTime: lab.endless,
      labEndless: lab.endless,
      title: 'Rig Lab'
    };
    showSetup(false);
    ready.then(() => {
      if (G.running) G.stop();
      G.start(opts);
      syncBar();
    });
  }
  $('lab-go').addEventListener('click', start);

  /* ---- toolbar ---- */
  function syncBar() {
    const bar = $('lab-bar');
    const rb = bar.querySelector('[data-act=rig]');
    rb.textContent = LOOK_LABEL[look];
    rb.classList.toggle('on', look !== 'off');
    bar.querySelector('[data-act=bones]').classList.toggle('on', Rig.showBones);
    bar.querySelector('[data-act=tune]').classList.toggle('on', !$('lab-tune').hidden);
    const sp = SPEEDS[speedIx];
    const sb = bar.querySelector('[data-act=speed]');
    sb.textContent = sp === 0 ? 'Frozen' : (sp === 1 ? '1×' : (sp === 0.5 ? '½×' : '¼×'));
    sb.classList.toggle('on', sp !== 1);
    Rig.highlight = $('lab-tune').hidden ? null : $('tune-slot').value;
  }
  const actions = {
    rig() { look = LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length]; applyLook(); lab.look = look; writeLab(lab); },
    bones() { Rig.showBones = !Rig.showBones; lab.bones = Rig.showBones; writeLab(lab); },
    speed() { speedIx = (speedIx + 1) % SPEEDS.length; stepAcc = 0; },
    tune() { $('lab-tune').hidden = !$('lab-tune').hidden; if (!$('lab-tune').hidden) buildFields(); },
    setup() { if (G.running) G.stop(); showSetup(true); }
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !actions[b.dataset.act]) return;
    actions[b.dataset.act]();
    b.blur();
    syncBar();
  });
  // keep toolbar taps from reaching the touch controls / canvas
  ['pointerdown', 'touchstart'].forEach((t) => {
    $('lab-bar').addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    $('lab-tune').addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  });
  const KEYS = { KeyR: 'rig', KeyB: 'bones', KeyG: 'speed', KeyT: 'tune', KeyM: 'setup' };
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
    const a = KEYS[e.code];
    if (!a || !$('lab-setup').hidden) return;
    actions[a](); syncBar();
  });

  /* ---- part tuning ---- */
  const FIELDS = [
    ['lenK', 'Length × bone', 0.3, 2.5, 0.01],
    ['len', 'Length (fixed)', 2, 40, 0.5],
    ['widthK', 'Width', 0.3, 2.5, 0.01],
    ['shift', 'Slide along bone', -25, 25, 0.5],
    ['nshift', 'Slide across bone', -25, 25, 0.5],
    ['rot', 'Rotate°', -180, 180, 1],
    ['at', 'Pin point (0 = start joint, 1 = end)', 0, 1, 0.05],
    ['level', 'Keep upright (0 = follow bone)', 0, 1, 0.05]
  ];
  fillSelect($('tune-slot'), slotList().map((s) => [s.name, s.name + (s.back ? ' (far side)' : '')]), lab.tuneSlot);
  $('tune-slot').addEventListener('change', () => { lab.tuneSlot = $('tune-slot').value; writeLab(lab); buildFields(); syncBar(); });

  function current() { return slotList().find((s) => s.name === $('tune-slot').value); }
  function save(sl) {
    const d = def.defaults.find((x) => x.name === sl.name) || {};
    const diff = {};
    for (const k of ['lenK', 'len', 'widthK', 'shift', 'nshift', 'rot', 'at', 'level', 'hidden']) if (sl[k] !== d[k] && sl[k] !== undefined) diff[k] = sl[k];
    if (Object.keys(diff).length) lab.tune[sl.name] = diff; else delete lab.tune[sl.name];
    writeLab(lab);
  }
  function buildFields() {
    const sl = current(), box = $('tune-fields');
    box.innerHTML = '';
    if (!sl) return;
    for (const [k, label, min, max, stepV] of FIELDS) {
      if (k === 'lenK' && sl.len) continue;
      if (k === 'len' && !sl.len) continue;
      const fallback = k === 'lenK' || k === 'widthK' ? 1 : 0;
      const v = sl[k] !== undefined ? sl[k] : fallback;
      const row = document.createElement('label');
      row.className = 'tune-row';
      row.innerHTML = '<span>' + label + '</span><input type="range" min="' + min + '" max="' + max + '" step="' + stepV + '"><output></output>';
      const inp = row.querySelector('input'), out = row.querySelector('output');
      inp.value = v; out.textContent = (+v).toFixed(stepV < 0.1 ? 2 : (stepV < 1 ? 1 : 0));
      inp.addEventListener('input', () => {
        sl[k] = +inp.value;
        out.textContent = (+inp.value).toFixed(stepV < 0.1 ? 2 : (stepV < 1 ? 1 : 0));
        save(sl);
      });
      box.append(row);
    }
    const hid = document.createElement('label');
    hid.className = 'chk';
    hid.innerHTML = '<input type="checkbox"> Hide this part';
    hid.querySelector('input').checked = !!sl.hidden;
    hid.querySelector('input').addEventListener('change', (e) => { sl.hidden = e.target.checked || undefined; save(sl); });
    box.append(hid);
  }
  $('tune-reset').addEventListener('click', () => {
    const sl = current(), d = def.defaults.find((x) => x.name === sl.name);
    for (const k of ['lenK', 'len', 'widthK', 'shift', 'nshift', 'rot', 'at', 'level', 'hidden']) sl[k] = d[k];
    delete lab.tune[sl.name]; writeLab(lab); buildFields();
  });
  $('tune-reset-all').addEventListener('click', () => {
    for (const sl of slotList()) {
      const d = def.defaults.find((x) => x.name === sl.name);
      for (const k of ['lenK', 'len', 'widthK', 'shift', 'nshift', 'rot', 'at', 'level', 'hidden']) sl[k] = d[k];
    }
    lab.tune = {}; writeLab(lab); buildFields();
  });
  $('tune-rim').checked = Rig.rim;
  $('tune-rim').addEventListener('change', (e) => { Rig.rim = e.target.checked; lab.rim = Rig.rim; writeLab(lab); });
  ['accents', 'eye', 'sway'].forEach((k) => {
    const el = $('tune-' + k);
    el.checked = !!Rig[k];
    el.addEventListener('change', (e) => { Rig[k] = e.target.checked; lab[k] = Rig[k]; writeLab(lab); });
  });
  $('tune-sprites').addEventListener('change', (e) => { Rig.showSprites = e.target.checked; });
  $('tune-copy').addEventListener('click', () => {
    const out = def.slots.map((s) => {
      if (typeof s === 'string') return s;
      const o = {};
      for (const k in s) if (s[k] !== undefined) o[k] = s[k];
      return o;
    });
    const txt = JSON.stringify(out, null, 1);
    const ta = $('tune-json');
    ta.hidden = false; ta.value = txt; ta.select();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
  });

  /* ---- boot ---- */
  REP.Input.init();
  G.init();
  showSetup(true);
  syncBar();
  REP.Lab = { start, actions, get speed() { return SPEEDS[speedIx]; } };
})();
