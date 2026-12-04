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
    blockHeavy() {
      // a heavy blow on a raised guard: low steel clang with a body thump
      tone({ f: vary(820, 0.04), type: 'square', bp: 1500, q: 7, v: 0.18, dur: 0.22 });
      tone({ f: vary(1230, 0.04), type: 'triangle', v: 0.1, dur: 0.3 });
      tone({ f: 110, to: 60, type: 'sine', v: 0.35, dur: 0.14 });
      noise({ type: 'bandpass', f: 2400, q: 1.5, v: 0.22, dur: 0.06 });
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
  /*
   * A synthesised cinematic score. Each arena has a theme: a chord
   * progression, a string ostinato, a taiko pattern and a horn motif. The
   * layers enter with the fight's intensity (0 calm … 3 climax):
   *   0  low drone and choir pad
   *   1  + string ostinato, frame drum
   *   2  + taiko, brass swells on the downbeat, the horn motif
   *   3  + high choir, double-time taiko, cymbal swells into each phrase
   * The boss arena escalates with Vharzun's forms (tempo, register, dread).
   * Everything routes through the music bus (its own volume) and a
   * generated hall reverb; nothing is sampled.
   */
  const SCALES = {
    minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    harm: [0, 2, 3, 5, 7, 8, 11]
  };
  // chords: scale-degree roots per bar (triads built in the scale)
  // ost: 8th-note ostinato as chord-tone indices (0 root, 1 third, 2 fifth, 3 octave)
  // taiko: 16 steps, 'K' big drum, 'k' small, 'r' rim
  // motif: [degree, length in 8ths] over two bars, played an octave up
  const TRACKS = {
    hall: {
      bpm: 92, root: 38, scale: 'harm', chords: [0, 5, 3, 4],
      ost: [0, 2, 3, 2, 0, 2, 3, 1],
      taiko: ['K', null, null, 'k', null, null, 'K', null, 'K', null, 'k', null, null, 'r', 'k', null],
      motif: [[4, 3], [3, 1], [2, 2], [4, 2], [7, 4], [6, 2], [4, 2]],
      bright: 1
    },
    rooftop: {
      bpm: 104, root: 40, scale: 'minor', chords: [0, 6, 5, 6],
      ost: [0, 2, 3, 2, 1, 2, 3, 2], sixteenths: true,
      taiko: ['K', null, 'k', null, null, 'k', 'K', null, 'K', null, 'k', 'r', null, 'k', 'r', 'k'],
      motif: [[7, 2], [6, 1], [4, 1], [2, 4], [4, 2], [3, 2], [2, 2], [0, 2]],
      bright: 1.2
    },
    shrine: {
      bpm: 78, root: 45, scale: 'dorian', chords: [0, 3, 6, 0],
      ost: [0, null, 2, 3, null, 2, 1, null], pluck: true,
      taiko: ['K', null, null, null, null, null, 'r', null, 'k', null, null, null, 'K', null, null, null],
      motif: [[4, 2], [5, 1], [7, 3], [5, 2], [4, 4], [2, 2], [3, 2]],
      bright: 0.9
    },
    pass: {
      bpm: 72, root: 43, scale: 'dorian', chords: [0, 6, 3, 4],
      ost: [0, 2, 3, 2, 0, 2, 3, 2],
      taiko: ['K', null, null, null, 'k', null, null, null, 'K', null, 'k', null, null, null, 'r', null],
      motif: [[0, 2], [4, 2], [3, 1], [2, 1], [4, 4], [7, 4], [6, 2]],
      bright: 0.85, wide: true
    },
    fortress: {
      bpm: 112, root: 36, scale: 'minor', chords: [0, 5, 6, 4],
      ost: [0, 0, 2, 0, 3, 0, 2, 1], sixteenths: true,
      taiko: ['K', null, 'k', 'k', 'K', null, 'k', null, 'K', 'k', null, 'k', 'K', null, 'r', 'r'],
      motif: [[0, 1], [0, 1], [2, 2], [4, 2], [3, 2], [2, 1], [1, 1], [0, 4], [4, 2]],
      bright: 1.1, brassy: true
    },
    vault: {
      bpm: 70, root: 37, scale: 'phrygian', chords: [0, 1, 0, 6],
      ost: [0, 1, 2, 1, 0, 1, 3, 1],
      taiko: ['K', null, null, null, null, null, 'k', null, 'K', null, null, 'k', null, null, 'r', null],
      motif: [[4, 4], [5, 2], [4, 2], [1, 6], [0, 2]],
      bright: 0.8, boss: true
    },
    // Story mode lands
    steppe: {
      bpm: 86, root: 41, scale: 'dorian', chords: [0, 4, 6, 3],
      ost: [0, 2, 1, 2, 0, 3, 2, 1], pluck: true,
      taiko: ['K', null, null, 'k', null, 'k', null, null, 'K', null, null, 'k', 'r', null, 'k', null],
      motif: [[0, 2], [2, 1], [4, 1], [5, 2], [4, 2], [2, 4], [1, 2], [0, 2]],
      bright: 1
    },
    north: {
      bpm: 84, root: 38, scale: 'minor', chords: [0, 5, 2, 6],
      ost: [0, 2, 3, 2, 0, 2, 3, 2],
      taiko: ['K', null, null, null, 'k', null, null, null, 'K', null, 'K', null, 'k', null, null, null],
      motif: [[4, 2], [3, 2], [2, 2], [0, 2], [2, 4], [4, 4]],
      bright: 0.9, wide: true, brassy: true
    },
    savanna: {
      bpm: 100, root: 42, scale: 'dorian', chords: [0, 3, 0, 4],
      ost: [0, null, 2, 0, 3, null, 2, 1], pluck: true,
      taiko: ['K', null, 'k', 'k', null, 'k', 'K', null, 'k', null, 'K', 'k', null, 'k', 'r', 'k'],
      motif: [[4, 1], [4, 1], [5, 2], [4, 2], [2, 2], [0, 4], [2, 4]],
      bright: 1.15
    },
    inferno: {
      bpm: 108, root: 35, scale: 'harm', chords: [0, 1, 5, 4],
      ost: [0, 1, 2, 1, 3, 1, 2, 1], sixteenths: true,
      taiko: ['K', null, 'k', null, 'K', 'k', null, 'k', 'K', null, 'k', 'k', 'K', null, 'r', 'r'],
      motif: [[7, 2], [6, 2], [5, 1], [4, 1], [1, 4], [0, 6]],
      bright: 0.95, brassy: true
    }
  };

  const music = { track: null, step: 0, bar: 0, next: 0, timer: null, id: null, paused: false, level: 0, target: 0, form: 0, tempo: 1 };

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function degree(tr, d, octave) {
    const sc = SCALES[tr.scale];
    const o = Math.floor(d / sc.length);
    return tr.root + sc[((d % sc.length) + sc.length) % sc.length] + 12 * (o + (octave || 0)) + (music.form >= 2 && tr.boss ? 1 : 0);
  }
  /** Chord tone i (0 root, 1 third, 2 fifth, 3 octave) of the bar's chord. */
  function chordTone(tr, chord, i, octave) {
    return degree(tr, chord + [0, 2, 4, 7][i], octave);
  }

  let reverb = null, revSend = null;
  function musicOut() {
    if (reverb) return revSend;
    // a generated 2.6 s hall: decaying stereo noise
    reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.42;
    reverb.connect(wet); wet.connect(musicBus);
    revSend = ctx.createGain(); revSend.gain.value = 1;
    revSend.connect(musicBus); revSend.connect(reverb);
    return revSend;
  }

  /** Sustained voice with attack / hold / release (pads, choir, brass). */
  function pad(o) {
    const t = o.at, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sawtooth';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.detune) osc.detune.value = o.detune;
    let node = osc;
    if (o.vib) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = o.vib; lg.gain.value = o.vibDepth || 9;
      lfo.connect(lg); lg.connect(osc.detune);
      lfo.start(t); lfo.stop(t + o.dur + o.rel + 0.1);
    }
    if (o.formants) {
      const sum = ctx.createGain();
      for (const [fq, q, gain] of o.formants) {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
        const fg = ctx.createGain(); fg.gain.value = gain;
        osc.connect(bp); bp.connect(fg); fg.connect(sum);
      }
      node = sum;
    } else if (o.lp) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 0.7;
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lpTo) f.frequency.linearRampToValueAtTime(o.lpTo, t + (o.lpAt || o.atk));
      if (o.lpEnd) f.frequency.linearRampToValueAtTime(o.lpEnd, t + o.dur);
      osc.connect(f); node = f;
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.v, t + o.atk);
    g.gain.setValueAtTime(o.v, t + Math.max(o.atk, o.dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(o.atk, o.dur) + o.rel);
    node.connect(g); g.connect(o.bus);
    osc.start(t); osc.stop(t + Math.max(o.atk, o.dur) + o.rel + 0.05);
  }

  function scheduleStep(tr, t) {
    const beat = 60 / (tr.bpm * music.tempo), six = beat / 4;
    const step = music.step, bar = music.bar;
    const chord = tr.chords[bar % tr.chords.length];
    const out = musicOut(), L = music.level, br = tr.bright * (tr.boss ? 0.8 + music.form * 0.2 : 1);
    const barLen = six * 16;

    if (step === 0) {
      // ---- drone + choir (always) ----
      const r = chordTone(tr, chord, 0, -1);
      pad({ at: t, f: midi(r), type: 'sawtooth', lp: 220 * br, v: 0.09, atk: 0.4, dur: barLen, rel: 0.9, bus: out });
      pad({ at: t, f: midi(r) * 0.5, type: 'sine', v: 0.13, atk: 0.3, dur: barLen, rel: 0.6, bus: out });
      const ah = [[700, 6, 1], [1150, 7, 0.6], [2600, 9, 0.25]];
      for (let i = 0; i < 3; i++) {
        pad({ at: t, f: midi(chordTone(tr, chord, i, 0)), type: 'sawtooth', formants: ah, v: 0.05, atk: barLen * 0.4, dur: barLen * 0.9, rel: 0.8, detune: (i - 1) * 6, vib: 4.6 + i * 0.3, vibDepth: 10, bus: out });
      }
      if (L >= 3) {
        // high choir an octave up
        for (let i = 0; i < 2; i++) pad({ at: t, f: midi(chordTone(tr, chord, i * 2, 1)), type: 'sawtooth', formants: [[1000, 8, 1], [2800, 9, 0.4]], v: 0.03, atk: barLen * 0.3, dur: barLen * 0.9, rel: 0.7, vib: 5.2, vibDepth: 14, bus: out });
      }
      // ---- brass swell on the downbeat ----
      if (L >= 2 && (bar % 2 === 0 || tr.brassy)) {
        for (const [i, o] of [[0, 0], [2, 0], [0, 1]]) {
          pad({ at: t, f: midi(chordTone(tr, chord, i, o - (i === 0 && o === 0 ? 1 : 0))), type: 'sawtooth', lp: 300, lpTo: 1500 * br, lpAt: 0.12, lpEnd: 500, q: 1.2, v: 0.06, atk: 0.07, dur: beat * (tr.brassy ? 1.4 : 2.2), rel: 0.35, detune: o * 5, bus: out });
        }
      }
      // ---- cymbal swell into each 4-bar phrase ----
      if (L >= 3 && bar % 4 === 3) {
        const src = ctx.createBufferSource(); src.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + barLen * 0.95); g.gain.exponentialRampToValueAtTime(0.0001, t + barLen + 0.05);
        src.connect(hp); hp.connect(g); g.connect(out);
        src.start(t); src.stop(t + barLen + 0.1);
      }
    }

    // ---- string ostinato ----
    if (L >= 1) {
      const sub = tr.sixteenths && L >= 2 ? 1 : 2;
      if (step % sub === 0) {
        const idx = tr.ost[(step / 2 | 0) % tr.ost.length];
        if (idx !== null && idx !== undefined) {
          const f = midi(chordTone(tr, chord, idx, 0));
          const len = tr.pluck ? six * 3 : six * 1.3;
          tone({ at: t, f, type: tr.pluck ? 'triangle' : 'sawtooth', lp: (tr.pluck ? 2600 : 1700) * br, lpTo: tr.pluck ? 420 : 700, q: 1.4, v: tr.pluck ? 0.11 : 0.06, a: 0.008, dur: len, bus: out });
          if (!tr.pluck) tone({ at: t, f: f * 1.003, type: 'sawtooth', lp: 1400 * br, lpTo: 600, v: 0.04, a: 0.01, dur: len, bus: out });
        }
      }
      // frame drum on the beat
      if (L < 2 && step % 8 === 0) noise({ at: t, type: 'bandpass', f: 220, q: 1.2, v: 0.22, dur: 0.18, bus: out });
    }

    // ---- taiko ----
    if (L >= 2) {
      const hitAt = (kind, at) => {
        if (kind === 'K') {
          tone({ at, f: 82, to: 46, slide: 0.25, type: 'sine', v: 0.85, a: 0.003, dur: 0.55, bus: out });
          noise({ at, type: 'lowpass', f: 600, to: 120, v: 0.45, dur: 0.12, bus: out });
        } else if (kind === 'k') {
          tone({ at, f: 140, to: 80, slide: 0.12, type: 'sine', v: 0.45, a: 0.003, dur: 0.25, bus: out });
          noise({ at, type: 'bandpass', f: 500, q: 1, v: 0.2, dur: 0.06, bus: out });
        } else if (kind === 'r') {
          noise({ at, type: 'bandpass', f: 2600, q: 3, v: 0.18, dur: 0.04, bus: out });
        }
      };
      const k = tr.taiko[step];
      if (k) hitAt(k, t);
      // double-time flams at the climax
      if (L >= 3 && !k && step % 2 === 1) hitAt('k', t);
    }

    // ---- horn motif: the second half of each 4-bar phrase ----
    if (L >= 2 && step % 2 === 0 && bar % 4 >= 2) {
      const pos = ((bar % 4) - 2) * 8 + step / 2; // 8th index within the two-bar motif
      let acc = 0;
      for (const [d, n] of tr.motif) {
        if (acc === pos) {
          const f = midi(degree(tr, d, 1));
          const dur = n * six * 2;
          pad({ at: t, f, type: 'sawtooth', lp: 500, lpTo: 1300 * br, lpAt: 0.08, lpEnd: 700, q: 1.1, v: 0.055, atk: 0.06, dur: dur * 0.85, rel: 0.3, vib: 5, vibDepth: 6, bus: out });
          pad({ at: t, f: f * 0.5, type: 'triangle', v: 0.05, atk: 0.06, dur: dur * 0.85, rel: 0.3, bus: out });
          break;
        }
        acc += n;
        if (acc > pos) break;
      }
    }

    music.step = (step + 1) % 16;
    if (music.step === 0) {
      music.bar++;
      // intensity only changes on bar lines so layers enter musically
      music.level = music.target;
    }
  }

  function pump() {
    if (!ctx || !music.track) return;
    const tr = music.track;
    const sixteenth = 60 / (tr.bpm * music.tempo) / 4;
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
      const ar = REP.Stages && REP.Stages.ARENAS[id];
      const tr = TRACKS[id] || (ar && TRACKS[ar.music]) || TRACKS.hall;
      if (music.track === tr && music.timer) { this.setPaused(false); return; }
      this.stopMusic();
      music.track = tr; music.id = id; music.step = 0; music.bar = 0;
      music.form = 0; music.tempo = 1; music.level = music.target = 0;
      music.next = ctx.currentTime + 0.1;
      music.timer = setInterval(pump, 30);
      musicFilter.frequency.setTargetAtTime(18000, ctx.currentTime, 0.05);
      pump();
    },

    /** 0 calm … 3 climax; takes effect at the next bar line. */
    setIntensity(level) { music.target = Math.max(0, Math.min(3, level | 0)); },

    /** Boss form 0..2: the vault theme quickens and climbs a semitone in the last form. */
    setBossForm(form) {
      music.form = form;
      music.tempo = 1 + form * 0.12;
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
