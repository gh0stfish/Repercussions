/* REPERCUSSION — audio.
 *
 * Everything is synthesised with the Web Audio API: no audio files to load,
 * which keeps the game a single static folder that also runs from file://.
 *
 *   REP.Audio.resume()            unlock the context (call from a user gesture)
 *   REP.Audio.play(name)          combat sound effect
 *   REP.Audio.ui(name)            menu sound ('click', 'back', 'select')
 *   REP.Audio.startMusic(arenaId) start the arena's looping track
 *   REP.Audio.stopMusic()
 *   REP.Audio.setPaused(on)       duck the music while the pause menu is open
 *   REP.Audio.applySettings(s)    pick up musicVolume / sfxVolume
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, sfxBus = null, musicBus = null, musicFilter = null;
  let noiseBuf = null;
  const lastPlayed = {};
  let settings = { musicVolume: 0.5, sfxVolume: 0.8 };

  function init() {
    if (ctx || !AC) return !!ctx;
    try {
      ctx = new AC();
    } catch (e) { ctx = null; return false; }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.003; comp.release.value = 0.18;
    master = ctx.createGain(); master.gain.value = 0.9;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicFilter = ctx.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 18000;
    musicBus = ctx.createGain(); musicBus.connect(musicFilter); musicFilter.connect(master);
    const len = ctx.sampleRate * 1.5;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    applyVolumes();
    return true;
  }

  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    // perceptual curve
    sfxBus.gain.setTargetAtTime(Math.pow(settings.sfxVolume, 1.6) * 0.9, t, 0.02);
    musicBus.gain.setTargetAtTime(Math.pow(settings.musicVolume, 1.6) * 0.55, t, 0.05);
  }

  /* ---------------------------- primitives ---------------------------- */

  function env(g, t, a, peak, dur, curve) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur * (curve || 1));
  }

  /** Oscillator voice. */
  function tone(o) {
    const t = (o.at || ctx.currentTime) + (o.delay || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + (o.slide || o.dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = ctx.createGain();
    env(g, t, o.a || 0.004, o.v || 0.3, o.dur);
    let node = osc;
    if (o.lp || o.hp || o.bp) {
      const f = ctx.createBiquadFilter();
      f.type = o.lp ? 'lowpass' : o.hp ? 'highpass' : 'bandpass';
      f.frequency.setValueAtTime(o.lp || o.hp || o.bp, t);
      if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + o.dur);
      f.Q.value = o.q || 0.8;
      node.connect(f); node = f;
    }
    node.connect(g); g.connect(o.bus || sfxBus);
    osc.start(t); osc.stop(t + (o.a || 0.004) + o.dur + 0.05);
  }

  /** Filtered noise burst. */
  function noise(o) {
    const t = (o.at || ctx.currentTime) + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = o.rate || 1;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1200, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    f.Q.value = o.q || 0.9;
    const g = ctx.createGain();
    env(g, t, o.a || 0.002, o.v || 0.3, o.dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    const off = Math.random() * 0.8;
    src.start(t, off); src.stop(t + (o.a || 0.002) + o.dur + 0.05);
  }

  const vary = (x, amt) => x * (1 + (Math.random() * 2 - 1) * (amt || 0.06));

  /* ------------------------------- SFX -------------------------------- */

  const SFX = {
    swing() {
      noise({ type: 'bandpass', f: vary(900), to: vary(3800), q: 1.4, v: 0.22, a: 0.03, dur: 0.12 });
    },
    swingHeavy() {
      noise({ type: 'bandpass', f: vary(260), to: vary(1300), q: 1.1, v: 0.4, a: 0.05, dur: 0.24 });
      tone({ f: 90, to: 55, type: 'sine', v: 0.18, a: 0.04, dur: 0.22 });
    },
    heavyWindup() {
      tone({ f: 70, to: 140, type: 'sawtooth', lp: 400, v: 0.08, a: 0.08, dur: 0.22 });
    },
    hit() {
      noise({ type: 'lowpass', f: vary(2600), to: 300, v: 0.55, dur: 0.07 });
      tone({ f: vary(190), to: 60, type: 'triangle', v: 0.55, dur: 0.09 });
      noise({ type: 'highpass', f: 5000, v: 0.12, dur: 0.03 });
    },
    hitHeavy() {
      noise({ type: 'lowpass', f: vary(1800), to: 120, v: 0.8, dur: 0.18 });
      tone({ f: vary(120), to: 38, type: 'sine', v: 0.9, dur: 0.22 });
      tone({ f: vary(240), to: 70, type: 'square', lp: 900, v: 0.2, dur: 0.1 });
      noise({ type: 'highpass', f: 4000, v: 0.18, dur: 0.05 });
    },
    block() {
      tone({ f: vary(1450, 0.04), type: 'square', bp: 2200, q: 6, v: 0.16, dur: 0.12 });
      tone({ f: vary(2380, 0.04), type: 'triangle', v: 0.12, dur: 0.18 });
      noise({ type: 'highpass', f: 3500, v: 0.2, dur: 0.04 });
    },
    parry() {
      // bright ringing clash: two detuned bells and a sharp transient
      tone({ f: vary(1900, 0.02), type: 'triangle', v: 0.2, dur: 0.45 });
      tone({ f: vary(2850, 0.02), type: 'sine', v: 0.12, dur: 0.6 });
      tone({ f: 1200, to: 2400, type: 'square', bp: 2600, q: 5, v: 0.1, dur: 0.06 });
      noise({ type: 'highpass', f: 5000, v: 0.28, dur: 0.05 });
    },
    /* ---- Vharzun ---- */
    summon() { // a shimmering rise of glassy partials
      for (let i = 0; i < 4; i++) tone({ f: 520 * (1 + i * 0.5), to: 1040 * (1 + i * 0.5), type: 'sine', v: 0.07, dur: 0.35, delay: i * 0.04 });
      noise({ type: 'highpass', f: 6000, v: 0.08, dur: 0.3 });
    },
    summonBig() {
      tone({ f: 110, to: 220, type: 'sawtooth', lp: 600, lpTo: 2400, v: 0.2, dur: 0.6 });
      for (let i = 0; i < 5; i++) tone({ f: 440 * (1 + i * 0.5), to: 880 * (1 + i * 0.5), type: 'sine', v: 0.06, dur: 0.55, delay: i * 0.05 });
    },
    vanish() { tone({ f: 1800, to: 500, type: 'sine', v: 0.08, dur: 0.25 }); noise({ type: 'highpass', f: 5000, to: 1500, v: 0.12, dur: 0.18 }); },
    throw() { noise({ type: 'bandpass', f: 1200, to: 3800, q: 1.5, v: 0.3, dur: 0.2 }); tone({ f: 600, to: 1400, type: 'triangle', v: 0.08, dur: 0.15 }); },
    stance() { tone({ f: 330, type: 'sine', v: 0.1, dur: 0.5 }); tone({ f: 495, type: 'sine', v: 0.06, dur: 0.5, delay: 0.05 }); },
    lockCharge() { // a ticking clock winding up
      for (let i = 0; i < 6; i++) tone({ f: 1500 + i * 120, type: 'square', bp: 2500, q: 8, v: 0.06, dur: 0.03, delay: i * 0.12 });
      tone({ f: 120, to: 480, type: 'sine', v: 0.14, dur: 0.75 });
    },
    lockFire() { tone({ f: 900, to: 300, type: 'triangle', v: 0.16, dur: 0.3 }); noise({ type: 'bandpass', f: 2000, q: 2, v: 0.15, dur: 0.15 }); },
    lockHit() { // a bell stopped dead
      tone({ f: 1320, type: 'sine', v: 0.18, dur: 0.9 }); tone({ f: 1980, type: 'sine', v: 0.08, dur: 1.2 });
      tone({ f: 60, to: 40, type: 'sine', v: 0.5, dur: 0.4 });
    },
    unlock() { tone({ f: 1980, to: 2640, type: 'sine', v: 0.08, dur: 0.18 }); noise({ type: 'highpass', f: 6000, v: 0.1, dur: 0.12 }); },
    flight() { noise({ type: 'lowpass', f: 300, to: 1200, v: 0.35, dur: 0.6 }); tone({ f: 70, to: 140, type: 'sine', v: 0.3, dur: 0.6 }); },
    bombWarn() { tone({ f: 880, type: 'square', lp: 2000, v: 0.08, dur: 0.07 }); tone({ f: 660, type: 'square', lp: 2000, v: 0.08, dur: 0.07, delay: 0.09 }); },
    bombExplode() {
      noise({ type: 'lowpass', f: 1600, to: 200, v: 0.7, dur: 0.5 });
      tone({ f: 90, to: 30, type: 'sine', v: 0.7, dur: 0.45 });
    },
    teleport() { tone({ f: 200, to: 1600, type: 'sawtooth', lp: 1800, v: 0.1, dur: 0.22 }); noise({ type: 'bandpass', f: 800, to: 3000, q: 2, v: 0.15, dur: 0.22 }); },
    appear() { tone({ f: 1600, to: 200, type: 'sawtooth', lp: 1800, v: 0.1, dur: 0.18 }); noise({ type: 'lowpass', f: 900, v: 0.25, dur: 0.15 }); },
    ward() { tone({ f: vary(220), type: 'square', bp: 700, q: 3, v: 0.16, dur: 0.16 }); tone({ f: vary(1100), type: 'triangle', v: 0.1, dur: 0.25 }); noise({ type: 'highpass', f: 3000, v: 0.15, dur: 0.05 }); },
    reality() { // glass and a reversed swell
      noise({ type: 'highpass', f: 2500, to: 7000, v: 0.4, dur: 0.6 });
      tone({ f: 40, to: 160, type: 'sawtooth', lp: 400, lpTo: 1600, v: 0.35, dur: 0.8 });
      for (let i = 0; i < 5; i++) tone({ f: 2000 + Math.random() * 2500, type: 'sine', v: 0.06, dur: 0.3, delay: i * 0.07 });
    },
    transform1() {
      tone({ f: 55, to: 110, type: 'sawtooth', lp: 300, lpTo: 1400, v: 0.4, dur: 1.6 });
      noise({ type: 'lowpass', f: 200, to: 1800, v: 0.35, dur: 1.6 });
      tone({ f: 80, to: 45, type: 'sine', v: 0.6, dur: 0.5, delay: 1.2 });
    },
    transform2() {
      tone({ f: 40, to: 120, type: 'sawtooth', lp: 200, lpTo: 2000, v: 0.45, dur: 2.4 });
      tone({ f: 43, to: 127, type: 'sawtooth', lp: 200, lpTo: 2000, v: 0.3, dur: 2.4 });
      noise({ type: 'bandpass', f: 300, to: 2500, q: 0.7, v: 0.4, dur: 2.4 });
    },
    roar() {
      noise({ type: 'bandpass', f: 400, to: 160, q: 0.8, v: 0.9, dur: 1.0 });
      tone({ f: 95, to: 50, type: 'sawtooth', lp: 900, v: 0.45, dur: 1.0 });
      tone({ f: 60, to: 30, type: 'sine', v: 0.7, dur: 0.9 });
    },
    bossDefeat() {
      noise({ type: 'lowpass', f: 2500, to: 100, v: 0.6, dur: 2.2 });
      tone({ f: 220, to: 27, type: 'sawtooth', lp: 1800, lpTo: 100, v: 0.35, dur: 2.4 });
      for (let i = 0; i < 6; i++) tone({ f: 1760 - i * 180, type: 'sine', v: 0.05, dur: 0.6, delay: 0.3 + i * 0.18 });
    },
    guardBreak() {
      tone({ f: 900, to: 180, type: 'sawtooth', lp: 3000, lpTo: 400, v: 0.3, dur: 0.35 });
      noise({ type: 'bandpass', f: 3000, to: 600, q: 0.8, v: 0.5, dur: 0.3 });
      tone({ f: 70, to: 40, type: 'sine', v: 0.6, dur: 0.25 });
    },
    armor() {
      tone({ f: 520, type: 'square', bp: 900, q: 4, v: 0.16, dur: 0.08 });
      tone({ f: 90, to: 60, type: 'sine', v: 0.35, dur: 0.12 });
    },
    grab() {
      noise({ type: 'bandpass', f: 600, q: 0.7, v: 0.3, dur: 0.06 });
      tone({ f: 160, to: 110, type: 'triangle', v: 0.25, dur: 0.08 });
    },
    slam() {
      noise({ type: 'lowpass', f: 900, to: 80, v: 0.9, dur: 0.35 });
      tone({ f: 85, to: 30, type: 'sine', v: 1, dur: 0.4 });
    },
    thud() {
      noise({ type: 'lowpass', f: 500, to: 80, v: 0.5, dur: 0.2 });
      tone({ f: 70, to: 35, type: 'sine', v: 0.45, dur: 0.2 });
    },
    land() {
      noise({ type: 'lowpass', f: 400, v: 0.18, dur: 0.07 });
    },
    jump() {
      noise({ type: 'bandpass', f: 500, to: 1400, q: 1, v: 0.12, a: 0.02, dur: 0.1 });
    },
    dodge() {
      noise({ type: 'bandpass', f: 700, to: 2600, q: 1.2, v: 0.16, a: 0.01, dur: 0.14 });
      noise({ type: 'lowpass', f: 380, v: 0.1, dur: 0.06, delay: 0.1 });
    },
    hitBody() {
      noise({ type: 'lowpass', f: vary(900), to: 160, v: 0.6, dur: 0.08 });
      tone({ f: vary(110), to: 50, type: 'sine', v: 0.6, dur: 0.1 });
    },
    finisher() {
      SFX.hitHeavy();
      tone({ f: 65, to: 28, type: 'sine', v: 0.9, dur: 0.6, delay: 0.02 });
      noise({ type: 'bandpass', f: 2400, to: 500, q: 0.7, v: 0.35, dur: 0.5 });
      tone({ f: 523, type: 'sawtooth', lp: 1800, lpTo: 300, v: 0.08, dur: 0.7, delay: 0.05 });
    },
    dash() {
      noise({ type: 'bandpass', f: 1800, to: 500, q: 0.9, v: 0.18, a: 0.01, dur: 0.15 });
    },
    ko() {
      tone({ f: 110, to: 28, type: 'sine', v: 1, dur: 1.1 });
      noise({ type: 'lowpass', f: 2500, to: 60, v: 0.8, dur: 0.9 });
      tone({ f: 55, type: 'sawtooth', lp: 300, v: 0.25, a: 0.01, dur: 1.4 });
      tone({ f: 1760, to: 440, type: 'triangle', v: 0.1, dur: 0.8, delay: 0.02 });
    },
    round() {
      tone({ f: 220, type: 'sawtooth', lp: 1200, v: 0.18, dur: 0.18 });
      tone({ f: 330, type: 'sawtooth', lp: 1200, v: 0.14, dur: 0.22, delay: 0.1 });
    },
    fight() {
      [146.8, 220, 293.7].forEach((f, i) => tone({ f, type: 'sawtooth', lp: 2200, lpTo: 600, v: 0.18, a: 0.01, dur: 0.55, detune: i * 6 }));
      noise({ type: 'bandpass', f: 1200, to: 4000, v: 0.3, a: 0.02, dur: 0.3 });
      tone({ f: 70, to: 40, type: 'sine', v: 0.8, dur: 0.4 });
    },
    win() {
      [[293.7, 0], [349.2, 0.14], [440, 0.28], [587.3, 0.42]].forEach(([f, d]) => {
        tone({ f, type: 'sawtooth', lp: 2400, v: 0.14, a: 0.01, dur: d === 0.42 ? 1.2 : 0.3, delay: d });
        tone({ f: f / 2, type: 'triangle', v: 0.18, dur: d === 0.42 ? 1.2 : 0.3, delay: d });
      });
    },
    lose() {
      [[293.7, 0], [277.2, 0.3], [233.1, 0.6], [146.8, 0.9]].forEach(([f, d]) => {
        tone({ f, type: 'sawtooth', lp: 900, v: 0.13, a: 0.02, dur: d === 0.9 ? 1.6 : 0.4, delay: d });
      });
      tone({ f: 73.4, type: 'sine', v: 0.4, dur: 2, delay: 0.9 });
    }
  };

  const UI_SFX = {
    click() {
      tone({ f: 1200, to: 600, type: 'square', lp: 3000, v: 0.08, dur: 0.05 });
      noise({ type: 'highpass', f: 4000, v: 0.08, dur: 0.03 });
    },
    select() { tone({ f: 660, type: 'triangle', v: 0.12, dur: 0.08 }); tone({ f: 990, type: 'triangle', v: 0.1, dur: 0.1, delay: 0.05 }); },
    back() { tone({ f: 500, to: 300, type: 'triangle', v: 0.12, dur: 0.08 }); }
  };

  /* ------------------------------ MUSIC ------------------------------- */
  // Each arena: tempo, root (MIDI), scale, 16-step patterns.
  //   bass: scale degrees (null = rest), lead: degrees an octave up,
  //   drums: k = kick, s = snare, h = hat, o = open hat.
  const SCALES = {
    minor: [0, 2, 3, 5, 7, 8, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    penta: [0, 3, 5, 7, 10],
    harm: [0, 2, 3, 5, 7, 8, 11]
  };
  const TRACKS = {
    hall: {
      bpm: 134, root: 38, scale: 'harm', pad: [0, 2, 4],
      bars: [0, 0, 5, 4],
      bass: [0, null, 0, 0, null, 0, 7, null, 0, null, 0, 0, 6, null, 4, null],
      lead: [7, null, null, 6, null, null, 4, null, 5, null, 4, null, 2, null, 4, null],
      drums: ['k', 'h', 'h', 'h', 's', 'h', 'k', 'h', 'k', 'h', 'k', 'h', 's', 'h', 'h', 'o'],
      wave: 'sawtooth', leadWave: 'square', cutoff: 1400
    },
    rooftop: {
      bpm: 146, root: 40, scale: 'minor', pad: [0, 2, 4],
      bars: [0, 5, 3, 6],
      bass: [0, 0, 7, 0, 0, 7, 0, 5, 0, 0, 7, 0, 3, null, 2, null],
      lead: [null, null, 4, null, 7, null, 6, 4, null, null, 4, null, 2, 3, 4, null],
      drums: ['k', 'h', 's', 'h', 'k', 'k', 's', 'h', 'k', 'h', 's', 'h', 'k', 'h', 's', 'o'],
      wave: 'sawtooth', leadWave: 'sawtooth', cutoff: 1900
    },
    vault: {
      bpm: 100, root: 36, scale: 'phrygian', pad: [0, 2, 4],
      bars: [0, 1, 0, 6],
      bass: [0, null, null, 0, null, null, 1, null, 0, null, null, 0, null, 6, null, 1],
      lead: [7, null, null, null, 8, null, null, null, 7, null, 5, null, 4, null, null, null],
      drums: ['k', null, 'h', null, 's', null, 'h', 'k', 'k', null, 'h', null, 's', null, 'h', 'h'],
      wave: 'square', leadWave: 'sawtooth', cutoff: 900
    },
    shrine: {
      bpm: 116, root: 45, scale: 'penta', pad: [0, 2, 3],
      bars: [0, 3, 2, 0],
      bass: [0, null, null, 0, null, 2, null, null, 0, null, null, 0, null, 3, 2, null],
      lead: [5, 6, 7, null, 6, null, 5, 3, 4, null, 3, null, 2, null, 0, null],
      drums: ['k', null, 'h', 'h', 's', null, 'h', null, 'k', 'k', 'h', null, 's', null, 'h', 'h'],
      wave: 'triangle', leadWave: 'triangle', cutoff: 1600, pluck: true
    }
  };

  const music = { track: null, step: 0, bar: 0, next: 0, timer: null, id: null, paused: false };

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function degree(tr, d, octave) {
    const sc = SCALES[tr.scale];
    const o = Math.floor(d / sc.length);
    return tr.root + sc[((d % sc.length) + sc.length) % sc.length] + 12 * (o + (octave || 0));
  }

  function scheduleStep(tr, t) {
    const sixteenth = 60 / tr.bpm / 4;
    const step = music.step, barShift = tr.bars[music.bar % tr.bars.length];
    const bus = musicBus;
    // drums
    const dr = tr.drums[step];
    if (dr === 'k') {
      tone({ at: t, f: 150, to: 42, slide: 0.12, type: 'sine', v: 0.75, a: 0.002, dur: 0.22, bus });
    } else if (dr === 's') {
      noise({ at: t, type: 'bandpass', f: 1800, q: 0.6, v: 0.34, dur: 0.14, bus });
      tone({ at: t, f: 220, to: 140, type: 'triangle', v: 0.2, dur: 0.08, bus });
    }
    if (dr === 'h' || dr === 'k' && step % 2) noise({ at: t, type: 'highpass', f: 8000, v: 0.08, dur: 0.03, bus });
    if (dr === 'o') noise({ at: t, type: 'highpass', f: 7000, v: 0.09, dur: 0.16, bus });
    // bass
    const b = tr.bass[step];
    if (b !== null && b !== undefined) {
      const f = midi(degree(tr, b + barShift, 0));
      tone({ at: t, f, type: tr.wave, lp: tr.cutoff, lpTo: tr.cutoff * 0.3, q: 3, v: 0.24, a: 0.004, dur: sixteenth * 1.6, bus });
      tone({ at: t, f: f / 2, type: 'sine', v: 0.22, dur: sixteenth * 1.8, bus });
    }
    // lead (2nd half of the loop only, so the track breathes)
    const l = tr.lead[step];
    if (l !== null && l !== undefined && music.bar % 4 >= 2) {
      const f = midi(degree(tr, l + barShift, 1));
      tone({ at: t, f, type: tr.leadWave, lp: tr.pluck ? 3200 : 2200, lpTo: tr.pluck ? 500 : 1400, v: tr.pluck ? 0.12 : 0.07, a: 0.005, dur: tr.pluck ? sixteenth * 3 : sixteenth * 1.8, bus });
    }
    // pad on bar start
    if (step === 0) {
      tr.pad.forEach((pd, i) => {
        const f = midi(degree(tr, pd + barShift, 0));
        tone({ at: t, f, type: 'sawtooth', lp: 700, v: 0.035, a: 0.3, dur: sixteenth * 15, detune: (i - 1) * 7, bus });
      });
    }
    music.step = (step + 1) % 16;
    if (music.step === 0) music.bar++;
  }

  function pump() {
    if (!ctx || !music.track) return;
    const tr = music.track;
    const sixteenth = 60 / tr.bpm / 4;
    // if we fell behind (tab hidden), skip ahead rather than burst
    if (music.next < ctx.currentTime - 0.2) music.next = ctx.currentTime + 0.05;
    while (music.next < ctx.currentTime + 0.14) {
      scheduleStep(tr, music.next);
      music.next += sixteenth;
    }
  }

  /* ------------------------------- API -------------------------------- */

  const Audio = {
    get ready() { return !!ctx && ctx.state === 'running'; },

    resume() {
      if (!init()) return;
      if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
    },

    applySettings(s) {
      settings = { musicVolume: s.musicVolume, sfxVolume: s.sfxVolume };
      applyVolumes();
    },

    play(name) {
      if (!ctx || ctx.state !== 'running' || settings.sfxVolume <= 0) return;
      const fn = SFX[name];
      if (!fn) return;
      const now = ctx.currentTime;
      if (lastPlayed[name] && now - lastPlayed[name] < 0.03) return; // avoid stacking
      lastPlayed[name] = now;
      try { fn(); } catch (e) { /* never let audio break the game */ }
    },

    ui(name) {
      this.resume();
      if (!ctx || settings.sfxVolume <= 0) return;
      const fn = UI_SFX[name] || UI_SFX.click;
      try { fn(); } catch (e) { /* ignore */ }
    },

    startMusic(id) {
      this.resume();
      if (!ctx) return;
      const tr = TRACKS[id] || TRACKS.hall;
      if (music.track === tr && music.timer) { this.setPaused(false); return; }
      this.stopMusic();
      music.track = tr; music.id = id; music.step = 0; music.bar = 0;
      music.next = ctx.currentTime + 0.1;
      music.timer = setInterval(pump, 30);
      musicFilter.frequency.setTargetAtTime(18000, ctx.currentTime, 0.05);
      pump();
    },

    stopMusic() {
      if (music.timer) clearInterval(music.timer);
      music.timer = null; music.track = null; music.id = null;
    },

    setPaused(on) {
      music.paused = on;
      if (!ctx) return;
      musicFilter.frequency.setTargetAtTime(on ? 500 : 18000, ctx.currentTime, 0.08);
    }
  };

  // Browsers only allow audio after a user gesture: unlock on the first one.
  const unlock = () => Audio.resume();
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  // Suspend when the tab is hidden (saves battery on phones).
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  });

  try {
    if (REP.Storage) Audio.applySettings(REP.Storage.getSettings());
  } catch (e) { /* ignore */ }

  REP.Audio = Audio;
})();
