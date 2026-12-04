/* REPERCUSSION — martial arts: what makes each fighter move like themselves.
 *
 * A weapon's moveset says WHAT a fighter swings. Their martial art says HOW
 * they carry themselves: stance, footwork, idle rhythm, how they dash and
 * evade, and the unarmed techniques (kicks, knees, elbows, charges) woven
 * into their light-attack string. Two fighters with the same moveset (the
 * bo staff and the spear, say) therefore look and play differently.
 *
 *   stance   additive offsets to the weapon's guard pose
 *   gait     walk style (see GAITS)
 *   idle     idle rhythm: still | bounce | ginga | flow | heavy | normal
 *   dash     { fwd: run|glide|slide|leap, back: hop|skip|backflip }
 *   string   light chain: 'L0'..'L3' = the weapon's lights, 'K:<id>' = technique
 *   air      optional aerial replacement ('K:flip')
 *
 * Techniques are authored as multi-key choreography (keys by phase:
 * startup / active / recovery, u = 0..1 within the phase) and sampled with
 * a spline, feet moving on arcs around the hip.
 */
(function () {
  'use strict';
  const REP = window.REP = window.REP || {};

  /* ------------------------------------------------------------------
   * Technique library (body units, authored facing right; base = guard).
   * ------------------------------------------------------------------ */
  const T = {
    /** Front snap / push kick (mae-geri, teep, the "Spartan" kick). */
    front: { name: 'Push Kick', startup: 7, active: 3, recovery: 13, damage: 40, knockback: 6.5, stun: 18, guardDamage: 14,
      limb: 'footB', polarFeet: true, hitbox: { x0: 10, x1: 62, y0: 30, y1: 84, depth: 18 },
      keys: [
        { ph: 'startup', u: 0.55, p: { fBx: 8, fBy: -34, lean: -0.06, hx: -2, hy: -49, fFx: 4 } },
        { ph: 'active', u: 0, ease: 'out', p: { fBx: 50, fBy: -46, lean: -0.28, hx: 3, hy: -49, fFx: 2 } },
        { ph: 'active', u: 1, p: { fBx: 52, fBy: -48, lean: -0.3, hx: 3, hy: -49, fFx: 2 } },
        { ph: 'recovery', u: 0.4, p: { fBx: 12, fBy: -30, lean: -0.1, fFx: 6 } }
      ] },
    /** Muay Thai roundhouse: step out, pivot, swing the shin through. */
    roundhouse: { name: 'Roundhouse Kick', startup: 8, active: 3, recovery: 14, damage: 52, knockback: 6.5, stun: 20, guardDamage: 16,
      limb: 'footB', polarFeet: true, hitbox: { x0: 14, x1: 66, y0: 50, y1: 104, depth: 20 },
      keys: [
        { ph: 'startup', u: 0.45, p: { fBx: -24, fBy: -12, lean: 0.12, hy: -46, hBx: 12, hBy: 16 } },
        { ph: 'startup', u: 0.8, p: { fBx: 2, fBy: -60, lean: -0.25, hy: -50, hBx: -10, hBy: 20 } },
        { ph: 'active', u: 0, ease: 'out', p: { fBx: 50, fBy: -68, lean: -0.5, hx: -2, hy: -50, fFx: 4, hBx: -16, hBy: 14 } },
        { ph: 'active', u: 1, p: { fBx: 50, fBy: -62, lean: -0.5, hx: -2, hy: -50, fFx: 4, hBx: -16, hBy: 14 } },
        { ph: 'recovery', u: 0.35, p: { fBx: 28, fBy: -40, lean: -0.3 } },
        { ph: 'recovery', u: 0.7, p: { fBx: -4, fBy: -14, lean: 0 } }
      ] },
    /** Rising knee (Muay Thai khao), hands pulling into the clinch. */
    knee: { name: 'Rising Knee', startup: 6, active: 3, recovery: 11, damage: 42, knockback: 3.5, stun: 20, lunge: 2.5, guardDamage: 12,
      limb: 'knee', hitbox: { x0: 4, x1: 40, y0: 55, y1: 105, depth: 18 },
      keys: [
        { ph: 'startup', u: 0.5, p: { fBx: -6, fBy: -18, hx: 2, lean: 0.05 } },
        { ph: 'active', u: 0, ease: 'out', p: { fBx: 12, fBy: -44, hx: 8, hy: -50, lean: -0.18, hFx: 22, hFy: 22, hBx: 18, hBy: 24 } },
        { ph: 'active', u: 1, p: { fBx: 13, fBy: -45, hx: 8, hy: -50, lean: -0.2, hFx: 22, hFy: 24, hBx: 18, hBy: 26 } },
        { ph: 'recovery', u: 0.5, p: { fBx: 2, fBy: -14, hx: 4 } }
      ] },
    /** Side thrust kick (yoko-geri / savate chassé): lean away, leg like a spear. */
    side: { name: 'Side Kick', startup: 8, active: 3, recovery: 14, damage: 48, knockback: 9, stun: 20, guardDamage: 18,
      limb: 'footB', polarFeet: true, hitbox: { x0: 14, x1: 70, y0: 40, y1: 92, depth: 16 },
      keys: [
        { ph: 'startup', u: 0.55, p: { fBx: 6, fBy: -40, lean: -0.3, hx: -4, hy: -50 } },
        { ph: 'active', u: 0, ease: 'out', p: { fBx: 56, fBy: -56, lean: -0.75, hx: -6, hy: -50, head: 0.3, fFx: -2 } },
        { ph: 'active', u: 1, p: { fBx: 57, fBy: -57, lean: -0.78, hx: -6, hy: -50, head: 0.3, fFx: -2 } },
        { ph: 'recovery', u: 0.45, p: { fBx: 10, fBy: -36, lean: -0.3, hx: -3 } }
      ] },
    /** Taekwondo axe kick: leg rises straight past the head and chops down. */
    axe: { name: 'Axe Kick', startup: 11, active: 3, recovery: 14, damage: 56, knockback: 4, stun: 22, guardDamage: 22,
      limb: 'footB', polarFeet: true, hitbox: { x0: 12, x1: 58, y0: 20, y1: 125, depth: 18 },
      keys: [
        { ph: 'startup', u: 0.5, p: { fBx: -10, fBy: -60, lean: -0.2, hy: -50 } },
        { ph: 'startup', u: 0.85, p: { fBx: 24, fBy: -100, lean: -0.4, hy: -51, hx: -2 } },
        { ph: 'active', u: 0, ease: 'in', p: { fBx: 44, fBy: -34, lean: 0.15, hx: 4, hy: -48 } },
        { ph: 'active', u: 1, p: { fBx: 44, fBy: -24, lean: 0.2, hx: 5 } },
        { ph: 'recovery', u: 0.5, p: { fBx: 20, fBy: 0, fFx: 4 } }
      ] },
    /** Crescent / armada: the leg sweeps a full arc over the top. */
    crescent: { name: 'Crescent Kick', startup: 10, active: 4, recovery: 15, damage: 58, knockback: 7, stun: 22, guardDamage: 18,
      limb: 'footB', polarFeet: true, hitbox: { x0: -6, x1: 68, y0: 50, y1: 116, depth: 22 },
      keys: [
        { ph: 'startup', u: 0.35, p: { fBx: -30, fBy: -10, lean: 0.35, hy: -42, rot: 0.2 } },
        { ph: 'startup', u: 0.8, p: { fBx: -6, fBy: -98, lean: -0.2, hy: -50, rot: -0.3 } },
        { ph: 'active', u: 0, p: { fBx: 46, fBy: -74, lean: -0.45, hy: -50, rot: -0.15 } },
        { ph: 'active', u: 1, p: { fBx: 54, fBy: -48, lean: -0.4, hy: -50, rot: 0 } },
        { ph: 'recovery', u: 0.4, p: { fBx: 26, fBy: -12, lean: -0.1 } }
      ] },
    /** Low sweep (rasteira / sapuan): drop, spin the leg along the floor. */
    sweep: { name: 'Leg Sweep', startup: 9, active: 4, recovery: 17, damage: 44, knockback: 3, lift: 3, knockdown: true, stun: 22, guardDamage: 12,
      limb: 'footB', polarFeet: true, hitbox: { x0: 0, x1: 72, y0: 0, y1: 26, depth: 22 },
      keys: [
        { ph: 'startup', u: 0.5, p: { hy: -24, lean: 0.55, hx: -2, fFx: 14, fBx: -36, fBy: -2, hBx: 8, hBy: 30 } },
        { ph: 'active', u: 0, p: { hy: -22, lean: 0.6, fFx: 14, fBx: 56, fBy: -3, hx: 2 } },
        { ph: 'active', u: 1, p: { hy: -22, lean: 0.6, fFx: 14, fBx: 62, fBy: -2, hx: 2 } },
        { ph: 'recovery', u: 0.5, p: { hy: -30, lean: 0.3, fBx: 10, fBy: 0 } }
      ] },
    /** Shoulder barge. */
    shoulder: { name: 'Shoulder Barge', startup: 9, active: 5, recovery: 14, damage: 46, knockback: 8.5, stun: 22, lunge: 6, guardDamage: 26,
      limb: 'body', hitbox: { x0: 4, x1: 42, y0: 50, y1: 115, depth: 20 },
      keys: [
        { ph: 'startup', u: 0.6, p: { hy: -44, lean: -0.12, hx: -6, fFx: 8, fBx: -20 } },
        { ph: 'active', u: 0, ease: 'out', p: { hy: -44, lean: 0.55, hx: 14, fFx: 30, fBx: -24, head: 0.2 } },
        { ph: 'active', u: 1, p: { hy: -44, lean: 0.55, hx: 16, fFx: 32, fBx: -22, head: 0.2 } },
        { ph: 'recovery', u: 0.5, p: { lean: 0.25, hx: 8, fFx: 22 } }
      ] },
    /** Sumo tachiai: an explosive low charge from a crouch. */
    tachiai: { name: 'Tachiai', startup: 10, active: 5, recovery: 16, damage: 54, knockback: 10, stun: 22, lunge: 7, guardDamage: 30,
      limb: 'body', hitbox: { x0: 4, x1: 44, y0: 30, y1: 105, depth: 22 },
      keys: [
        { ph: 'startup', u: 0.6, p: { hy: -34, lean: 0.4, hx: -8, fFx: 16, fBx: -26, head: -0.2 } },
        { ph: 'active', u: 0, ease: 'out', p: { hy: -38, lean: 0.8, hx: 16, fFx: 34, fBx: -26, head: 0.1 } },
        { ph: 'active', u: 1, p: { hy: -38, lean: 0.8, hx: 18, fFx: 36, fBx: -24, head: 0.1 } },
        { ph: 'recovery', u: 0.5, p: { hy: -42, lean: 0.35, hx: 8, fFx: 24 } }
      ] },
    /** Headbutt: dirty, dizzying. */
    headbutt: { name: 'Headbutt', startup: 8, active: 3, recovery: 15, damage: 48, knockback: 5, stun: 26, guardDamage: 14,
      limb: 'head', hitbox: { x0: 4, x1: 36, y0: 90, y1: 128, depth: 16 },
      keys: [
        { ph: 'startup', u: 0.6, p: { lean: -0.3, head: -0.4, hx: -4 } },
        { ph: 'active', u: 0, ease: 'out', p: { lean: 0.55, head: 0.45, hx: 10, fFx: 22 } },
        { ph: 'active', u: 1, p: { lean: 0.6, head: 0.5, hx: 11, fFx: 22 } },
        { ph: 'recovery', u: 0.5, p: { lean: 0.25, head: 0.2, hx: 5 } }
      ] },
    /** Close elbow (Kali / Muay Thai sok). */
    elbow: { name: 'Elbow', startup: 5, active: 2, recovery: 10, damage: 34, knockback: 2.5, stun: 17, guardDamage: 10,
      limb: 'elbow', hitbox: { x0: 4, x1: 38, y0: 80, y1: 122, depth: 16 },
      keys: [
        { ph: 'startup', u: 0.5, p: { hBx: -6, hBy: -4, lean: -0.1 } },
        { ph: 'active', u: 0, ease: 'out', p: { hBx: 6, hBy: -6, lean: 0.45, hx: 7, head: 0.1, fFx: 18 } },
        { ph: 'active', u: 1, p: { hBx: 7, hBy: -6, lean: 0.48, hx: 7, head: 0.1, fFx: 18 } },
        { ph: 'recovery', u: 0.5, p: { lean: 0.2 } }
      ] },
    /** Somersault kick (aerial): a full backflip with the leg whipping up. */
    flip: { name: 'Somersault Kick', air: true, startup: 5, active: 6, recovery: 12, damage: 50, knockback: 5, lift: 3, stun: 20,
      limb: 'footB', polarFeet: true, hitbox: { x0: -14, x1: 62, y0: -10, y1: 110, depth: 22 },
      endPose: { rot: -Math.PI * 2 },
      keys: [
        { ph: 'startup', u: 0.6, p: { rot: -1.3, fBx: 16, fBy: -84, fFx: 6, fFy: -40 } },
        { ph: 'active', u: 0, p: { rot: -2.6, fBx: 44, fBy: -80 } },
        { ph: 'active', u: 1, p: { rot: -3.8, fBx: 40, fBy: -60 } },
        { ph: 'recovery', u: 0.5, p: { rot: -5.4, fBx: 10, fBy: -30, fFy: -20 } }
      ] }
  };

  /* ------------------------------------------------------------------
   * Footwork.
   * ------------------------------------------------------------------ */
  const GAITS = {
    walk:   { lift: 9, bob: 2.5, stride: 1 },
    glide:  { lift: 2.5, bob: 0.6, stride: 0.85 },                 // suri-ashi / fencing: feet skim the floor
    bounce: { lift: 6, bob: 0.5, stride: 0.9, hop: 3.5 },          // boxer's bounce
    march:  { lift: 12, bob: 3.5, stride: 1.05, lean: -0.02 },     // armoured / drill step
    prowl:  { lift: 6, bob: 1.5, stride: 1.15, lean: 0.12 },       // low, stalking
    stomp:  { lift: 13, bob: 4, stride: 1, lean: 0.1, sway: 0.06 },// heavy, shoulders rolling
    dance:  { lift: 7, bob: 1.2, stride: 1, sway: 0.08, hop: 1.5 },// wushu: light and flowing
    ginga:  { lift: 5, bob: 1, stride: 0.9, sway: 0.15, hxSway: 5 } // capoeira rocking step
  };

  /* ------------------------------------------------------------------
   * The arts.
   * ------------------------------------------------------------------ */
  const ARTS = {
    iaido: { name: 'Iaidō & Kenjutsu', origin: 'Japan',
      desc: 'Stillness, then one cut. Sliding footwork that never leaves the floor.',
      stance: { hy: 3, fFx: 2, fBx: -2 }, gait: 'glide', idle: 'still', dash: { fwd: 'glide', back: 'skip' },
      string: ['L0', 'L1', 'L2'] },
    pollaxe: { name: 'Armoured Combat (Fiore)', origin: 'Italy',
      desc: 'Plate-armoured fighting: heavy marching steps and a boot to open the guard.',
      stance: { hy: 1, fFx: 2, fBx: -3, lean: -0.02 }, gait: 'march', idle: 'heavy', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'L1'] },
    kali: { name: 'Kali / Eskrima', origin: 'Philippines',
      desc: 'Flowing figure-eight blade work, triangle footwork and close-range elbows.',
      stance: { hy: 2, lean: 0.04 }, gait: 'bounce', idle: 'flow', dash: { fwd: 'run', back: 'skip' },
      string: ['L0', 'L1', 'K:elbow', 'L3'] },
    silat: { name: 'Pencak Silat', origin: 'Indonesia',
      desc: 'Low, coiling stances and sweeps that take the legs out from under you.',
      stance: { hy: 6, lean: 0.06, fFx: 3, fBx: -3 }, gait: 'prowl', idle: 'flow', dash: { fwd: 'slide', back: 'hop' },
      string: ['L0', 'L1', 'K:sweep'] },
    zweihander: { name: 'Zweihänder (Landsknecht)', origin: 'Germany',
      desc: 'Momentum swordsmanship: wide arcs carried by the whole body, then a shoulder barge.',
      stance: { hy: 2, fFx: 3, fBx: -4 }, gait: 'march', idle: 'heavy', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'L1', 'K:shoulder'] },
    shaolin: { name: 'Shaolin Staff (Gun)', origin: 'China',
      desc: 'Acrobatic staff fighting: springing footwork, side kicks and somersaults.',
      stance: { hy: 4, fFx: 3, fBx: -4 }, gait: 'dance', idle: 'bounce', bounce: 1.6, dash: { fwd: 'leap', back: 'backflip' },
      string: ['L0', 'K:side', 'L2'], air: 'K:flip' },
    hoplite: { name: 'Hoplite Spear (Doru)', origin: 'Ancient Greece',
      desc: 'Disciplined, upright spear drill: patient thrusts behind a marching advance.',
      stance: { hy: 0, lean: -0.02 }, gait: 'march', idle: 'still', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'L1', 'L2'] },
    fencing: { name: 'Classical Fencing', origin: 'France',
      desc: 'Bladed stance, a light bounce, and lunges that arrive before you see them.',
      stance: { hy: 2, lean: -0.04, fFx: 3, fBx: -3 }, gait: 'glide', idle: 'bounce', bounce: 1.2, dash: { fwd: 'glide', back: 'skip' },
      string: ['L0', 'L1', 'L2'] },
    meteor: { name: 'Meteor Hammer (Liuxingchui)', origin: 'China',
      desc: 'A weight on a cord, kept in orbit by the hips; the legs join the rhythm.',
      stance: { hy: 2 }, gait: 'dance', idle: 'flow', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'K:roundhouse', 'L1'] },
    muaythai: { name: 'Muay Thai', origin: 'Thailand',
      desc: 'The art of eight limbs: fists, knees and the roundhouse kick, on a constant bounce.',
      stance: { hy: 1, lean: -0.04 }, gait: 'bounce', idle: 'bounce', bounce: 2.4, dash: { fwd: 'run', back: 'skip' },
      string: ['L0', 'L1', 'K:knee', 'K:roundhouse'] },
    ninjutsu: { name: 'Ninjutsu', origin: 'Japan',
      desc: 'Low and silent: slides, sweeps and backflips out of reach.',
      stance: { hy: 7, lean: 0.1, fFx: 2, fBx: -3 }, gait: 'prowl', idle: 'flow', dash: { fwd: 'slide', back: 'backflip' },
      string: ['L0', 'L1', 'L2', 'K:sweep'], air: 'K:flip' },
    glima: { name: 'Viking Glíma', origin: 'Scandinavia',
      desc: 'Norse wrestling and axe work: stomping advance, a boot to the chest.',
      stance: { hy: 2, lean: 0.06, fFx: 2, fBx: -3 }, gait: 'stomp', idle: 'heavy', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'L1', 'K:front'] },
    wushu: { name: 'Wushu (Guandao)', origin: 'China',
      desc: 'Performance-born polearm forms: spinning, leaping, crescent kicks.',
      stance: { hy: 4, fFx: 4, fBx: -4 }, gait: 'dance', idle: 'flow', dash: { fwd: 'leap', back: 'backflip' },
      string: ['L0', 'K:crescent', 'L2'], air: 'K:flip' },
    sumo: { name: 'Sumo', origin: 'Japan',
      desc: 'Wide, low and immovable, then an explosive tachiai charge.',
      stance: { hy: 7, fFx: 5, fBx: -5, lean: 0.08 }, gait: 'march', idle: 'heavy', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'K:tachiai', 'L1'] },
    capoeira: { name: 'Capoeira', origin: 'Brazil',
      desc: 'Always moving in the ginga: crescent kicks, sweeps and flips.',
      stance: { hy: 5, lean: 0.06 }, gait: 'ginga', idle: 'ginga', dash: { fwd: 'slide', back: 'backflip' },
      string: ['L0', 'K:crescent', 'K:sweep'], air: 'K:flip' },
    karate: { name: 'Okinawan Karate (Kobudō)', origin: 'Okinawa',
      desc: 'Rooted stances, crisp economical strikes and the front snap kick.',
      stance: { hy: 5, fFx: 3, fBx: -3 }, gait: 'glide', idle: 'still', dash: { fwd: 'glide', back: 'hop' },
      string: ['L0', 'L1', 'K:front'] },
    savate: { name: 'Savate & La Canne', origin: 'France',
      desc: 'French boxing with a gentleman\'s cane: bouncing footwork and chassé kicks.',
      stance: { hy: 1, lean: -0.03 }, gait: 'bounce', idle: 'bounce', bounce: 1.6, dash: { fwd: 'glide', back: 'skip' },
      string: ['L0', 'K:side', 'L2'] },
    swiss: { name: 'Swiss Halberd Drill', origin: 'Switzerland',
      desc: 'Pike-square discipline: measured marching, hook, thrust and cleave.',
      stance: { hy: 1, fFx: 2, fBx: -2 }, gait: 'march', idle: 'still', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'L1', 'L2'] },
    taekwondo: { name: 'Taekwondo & Tessen', origin: 'Korea / Japan',
      desc: 'Iron fans in the hands, but the legs do the talking: axe and crescent kicks.',
      stance: { hy: 2, lean: -0.05 }, gait: 'bounce', idle: 'bounce', bounce: 1.8, dash: { fwd: 'leap', back: 'backflip' },
      string: ['L0', 'L1', 'K:axe', 'K:crescent'] },
    brawler: { name: 'Street Brawling', origin: 'Back alleys',
      desc: 'No form, no rules: lurching steps, wild chops and a headbutt.',
      stance: { hy: 3, lean: 0.12 }, gait: 'stomp', idle: 'normal', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'K:headbutt', 'L2'] },
    liechtenauer: { name: 'German Longsword (HEMA)', origin: 'Holy Roman Empire',
      desc: 'Liechtenauer\'s art: strong upright guards, cuts from the shoulder, a knee in the bind.',
      stance: { hy: 1 }, gait: 'walk', idle: 'still', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'L1', 'K:knee'] },
    kusarigama: { name: 'Kusarigama-jutsu', origin: 'Japan',
      desc: 'Sickle and weighted chain: crouched, patient, a kick when the chain is out.',
      stance: { hy: 6, lean: 0.08, fFx: 2, fBx: -3 }, gait: 'prowl', idle: 'flow', dash: { fwd: 'slide', back: 'skip' },
      string: ['L0', 'K:front', 'L1'] },
    collector: { name: 'The Collection', origin: 'Every art Vharzun has taken',
      desc: 'A gliding, unhurried mastery stolen from every champion he has claimed.',
      stance: { hy: 2 }, gait: 'glide', idle: 'still', dash: { fwd: 'glide', back: 'skip' },
      string: ['L0', 'K:crescent', 'L1'] }
  };

  /* ------------------------------------------------------------------
   * Styles learned at the Dojo (Story mode). Custom fighters pick from
   * every art whose weapons and body types fit them (see FITS).
   * ------------------------------------------------------------------ */
  Object.assign(ARTS, {
    boxing: { name: 'Bare-Knuckle Boxing', origin: 'England',
      desc: 'Chin down, hands up: a bouncing jab, a cross and a hook from the hip.',
      stance: { hy: 2, lean: -0.02 }, gait: 'bounce', idle: 'bounce', bounce: 2.2, dash: { fwd: 'run', back: 'skip' },
      string: ['L0', 'L1', 'L2'], throwStyle: 'headbutt' },
    krav: { name: 'Krav Maga', origin: 'Israel',
      desc: 'No wasted motion: elbows, knees and a kick to finish the problem.',
      stance: { hy: 3, lean: 0.06 }, gait: 'walk', idle: 'normal', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'K:elbow', 'K:knee', 'K:front'], throwStyle: 'knees' },
    jkd: { name: 'Jeet Kune Do', origin: 'Hong Kong',
      desc: 'The way of the intercepting fist: side kicks from a light, shifting stance.',
      stance: { hy: 2, lean: -0.04 }, gait: 'bounce', idle: 'bounce', bounce: 1.6, dash: { fwd: 'glide', back: 'skip' },
      string: ['L0', 'K:side', 'L1', 'K:crescent'], air: 'K:flip', throwStyle: 'flipkick' },
    kalari: { name: 'Kalaripayattu', origin: 'India',
      desc: 'Animal stances, leaping kicks and spinning weapon forms from the oldest school.',
      stance: { hy: 6, lean: 0.06, fFx: 4, fBx: -4 }, gait: 'dance', idle: 'flow', dash: { fwd: 'leap', back: 'backflip' },
      string: ['L0', 'K:roundhouse', 'L1'], air: 'K:flip', throwStyle: 'spin' },
    pankration: { name: 'Pankration', origin: 'Ancient Greece',
      desc: 'Olympic all-in fighting: knees in the clinch and a shoulder through the chest.',
      stance: { hy: 4, lean: 0.1, fFx: 3, fBx: -3 }, gait: 'stomp', idle: 'heavy', dash: { fwd: 'run', back: 'hop' },
      string: ['L0', 'K:knee', 'K:shoulder'], throwStyle: 'suplex' },
    systema: { name: 'Systema', origin: 'Russia',
      desc: 'Loose, breathing, never tense: strikes flow from the relaxed shoulders.',
      stance: { hy: 2, lean: 0.04 }, gait: 'glide', idle: 'flow', dash: { fwd: 'glide', back: 'hop' },
      string: ['L0', 'K:elbow', 'L1'], throwStyle: 'sweep' },
    hapkido: { name: 'Hapkido', origin: 'Korea',
      desc: 'Circular joint-locks and redirection, with snapping kicks to keep you honest.',
      stance: { hy: 3, lean: -0.02 }, gait: 'bounce', idle: 'bounce', bounce: 1.4, dash: { fwd: 'glide', back: 'backflip' },
      string: ['L0', 'K:front', 'K:sweep'], throwStyle: 'hip' },
    lucha: { name: 'Lucha Libre', origin: 'Mexico',
      desc: 'High-flying wrestling: shoulder tackles, somersaults and big slams.',
      stance: { hy: 3, lean: 0.06 }, gait: 'bounce', idle: 'bounce', bounce: 2.0, dash: { fwd: 'leap', back: 'backflip' },
      string: ['L0', 'K:shoulder', 'L1'], air: 'K:flip', throwStyle: 'overhead' }
  });

  /** Weapon families, used to decide which styles suit a weapon. */
  const WEAPON_CLASS = {
    katana: 'blade', nodachi: 'blade', longsword: 'blade', dao: 'blade', greatsword: 'great',
    rapier: 'fencing', cane_sword: 'fencing', jian: 'fencing',
    twin_daggers: 'short', sickles: 'short', sai: 'short', war_fans: 'short', tonfa: 'short', cleaver: 'short',
    warhammer: 'great', mace: 'great', axe: 'great', war_club: 'great',
    scythe: 'pole', spear: 'pole', bo_staff: 'pole', glaive: 'pole', halberd: 'pole', trident: 'pole', reliquary: 'pole',
    flail: 'chain', whip: 'chain', kusarigama: 'chain',
    gauntlets: 'fist', bare_hands: 'fist',
    meteor_hammer: 'chain', khopesh: 'short', tekko_claws: 'fist', naginata: 'pole', zweihander: 'great', claymore: 'great',
    executioner: 'great', guandao: 'pole', twin_katanas: 'blade',
    ryujin: 'blade', stormcaller: 'pole', soulreaver: 'pole', thunder_maul: 'great', dawnblade: 'great', oblivion: 'short', godslayer: 'blade'
  };
  /** Which weapon families and body types (s, m, l) each art suits. */
  const FITS = {
    iaido: ['blade', 'sm'], pollaxe: ['great pole', 'ml'], kali: ['short blade fist', 'sm'], silat: ['short fist blade', 'sm'],
    zweihander: ['great blade', 'ml'], shaolin: ['pole fist', 'sm'], hoplite: ['pole', 'ml'], fencing: ['fencing blade', 'sm'],
    meteor: ['chain', 'sm'], muaythai: ['fist short', 'sml'], ninjutsu: ['short blade chain', 's'], glima: ['great short fist', 'ml'],
    wushu: ['pole blade', 'sm'], sumo: ['fist great', 'l'], capoeira: ['fist short', 'sm'], karate: ['fist short pole', 'sml'],
    savate: ['fencing fist', 'sm'], swiss: ['pole', 'ml'], taekwondo: ['short fist', 'sm'], brawler: ['*', 'ml'],
    liechtenauer: ['blade great', 'ml'], kusarigama: ['chain', 'sm'],
    boxing: ['fist', 'sml'], krav: ['fist short blade', 'sml'], jkd: ['fist short chain', 'sm'], kalari: ['blade short pole chain', 'sm'],
    pankration: ['fist great short', 'ml'], systema: ['blade short fist great pole fencing', 'ml'], hapkido: ['fist short pole fencing', 'sm'],
    lucha: ['fist', 'sml']
  };
  /** Styles every custom fighter knows from the start; the rest are taught at the Dojo. */
  const BASIC_STYLES = ['brawler', 'karate', 'boxing', 'swiss', 'iaido', 'kali'];

  /** Which art each fighter practises. */
  const CHAR_ART = {
    duelist: 'iaido', warden: 'pollaxe', seraph: 'kali', grimm: 'silat', bertha: 'zweihander',
    lotus: 'shaolin', rook: 'hoplite', corvin: 'fencing', magda: 'meteor', brutus: 'muaythai',
    nyx: 'ninjutsu', jack: 'glima', tessaly: 'wushu', ox: 'sumo', vesper: 'capoeira',
    ember: 'karate', silas: 'savate', juno: 'swiss', mara: 'taekwondo', dregg: 'brawler',
    aldric: 'liechtenauer', wick: 'kusarigama', vharzun: 'collector'
  };

  /* ------------------------------------------------------------------
   * Universal stance moves (every fighter, any weapon). The crouch and the
   * back-step rising strike give each fighter a low route and an anti-air,
   * scaled by their weapon's reach, speed and damage.
   *   low     crouch + LIGHT: a quick low strike (chains into itself, into
   *           the low sweep, or back up into the standing string)
   *   sweep   crouch + HEAVY: a wide low reap that takes the legs (knockdown)
   *   rising  back + HEAVY: a rising strike that meets jumpers in the air
   * Lows must be jumped (or blocked); the crouch ducks high strikes.
   * ------------------------------------------------------------------ */
  const CROUCH = { hy: -29, lean: 0.3, fFx: 19, fBx: -21, head: 0.08 };
  const C = (p) => Object.assign({}, CROUCH, p);
  const STANCE = {
    low: { name: 'Low Strike', low: true, crouch: true, startup: 5, active: 3, recovery: 11, damage: 34, knockback: 2.2, stun: 15,
      blockstun: 9, guardDamage: 9, hitbox: { x0: 6, x1: 58, y0: 0, y1: 44, depth: 20 },
      ready: C({}), endPose: C({}),
      keys: [
        { ph: 'startup', u: 0.55, p: C({ hFx: 2, hFy: 16, w: -0.7, lean: 0.18, hx: -3 }) },
        { ph: 'active', u: 0, ease: 'out', p: C({ hFx: 33, hFy: 30, w: 0.5, lean: 0.52, hx: 6, fFx: 24 }) },
        { ph: 'active', u: 1, p: C({ hFx: 35, hFy: 31, w: 0.6, lean: 0.55, hx: 7, fFx: 24 }) },
        { ph: 'recovery', u: 0.5, p: C({ hFx: 20, hFy: 22, w: 0.15, lean: 0.38, hx: 3 }) }
      ] },
    sweep: { name: 'Low Reap', low: true, crouch: true, startup: 11, active: 4, recovery: 21, damage: 92, knockback: 4, lift: 3.5,
      knockdown: true, stun: 26, blockstun: 16, guardDamage: 30, cooldown: 26, hitstop: 9, shake: 6,
      hitbox: { x0: -4, x1: 76, y0: 0, y1: 30, depth: 24 },
      ready: C({}), endPose: C({}),
      keys: [
        { ph: 'startup', u: 0.5, p: C({ hFx: -12, hFy: 22, w: 2.5, lean: 0.12, hx: -6, fBx: -26 }) },
        { ph: 'active', u: 0, ease: 'out', p: C({ hy: -24, hFx: 36, hFy: 36, w: 0.3, lean: 0.66, hx: 8, fFx: 26, fBx: -34 }) },
        { ph: 'active', u: 1, p: C({ hy: -24, hFx: 34, hFy: 38, w: -0.2, lean: 0.66, hx: 8, fFx: 26, fBx: -34 }) },
        { ph: 'recovery', u: 0.45, p: C({ hFx: 24, hFy: 26, w: -0.6, lean: 0.45, hx: 4 }) }
      ] },
    rising: { name: 'Rising Strike', antiAir: true, startup: 8, active: 5, recovery: 20, damage: 88, knockback: 4, lift: 7.5,
      knockdown: true, stun: 24, blockstun: 14, guardDamage: 24, cooldown: 24, hitstop: 9, shake: 6,
      hitbox: { x0: -6, x1: 54, y0: 70, y1: 178, depth: 22 },
      keys: [
        { ph: 'startup', u: 0.55, p: { hy: -32, lean: 0.25, hFx: 8, hFy: 30, w: 2.2, fFx: 16, fBx: -20, head: 0.1 } },
        { ph: 'active', u: 0, ease: 'out', p: { hy: -54, lean: -0.18, hFx: 16, hFy: -42, w: -1.35, hx: 4, fFx: 14, fBx: -12, fBy: -6, head: -0.25 } },
        { ph: 'active', u: 1, p: { hy: -55, lean: -0.2, hFx: 12, hFy: -44, w: -1.6, hx: 4, fFx: 14, fBx: -12, fBy: -6, head: -0.25 } },
        { ph: 'recovery', u: 0.5, p: { hy: -48, lean: -0.05, hFx: 14, hFy: -12, w: -1.0 } }
      ] }
  };

  /* ------------------------------------------------------------------
   * Compile a fighter's moves: weapon moves + the art's string.
   * ------------------------------------------------------------------ */
  const cache = new Map();

  function technique(id, wp, def) {
    const raw = T[id];
    if (!raw) throw new Error('Unknown technique ' + id);
    // unarmed strikes scale with the fighter's power, not the weapon
    const pw = def.stats.power || 3;
    const r = Object.assign({}, raw, { unarmed: true, damage: Math.round(raw.damage * (0.8 + pw * 0.07)), trail: false, technique: id });
    return REP.compileMove(r, wp, 'light');
  }

  const Arts = {
    ARTS, CHAR_ART, GAITS, TECHNIQUES: T, WEAPON_CLASS, FITS, BASIC_STYLES,

    /** The art id a fighter practises (custom fighters choose theirs). */
    idOf(charOrDef) {
      const def = typeof charOrDef === 'string' ? (REP.Characters ? REP.Characters.get(charOrDef) : null) : charOrDef;
      if (def && def.art && ARTS[def.art]) return def.art;
      const id = typeof charOrDef === 'string' ? charOrDef : def && def.id;
      return CHAR_ART[id] || 'iaido';
    },
    of(charOrDef) { return ARTS[Arts.idOf(charOrDef)] || ARTS.iaido; },

    /** Does an art suit this weapon and body (s, m, l)? */
    fits(artId, weaponId, body) {
      const f = FITS[artId];
      if (!f) return false;
      const cls = WEAPON_CLASS[weaponId] || 'blade';
      return (f[0] === '*' || f[0].split(' ').includes(cls)) && f[1].includes(body || 'm');
    },
    stylesFor(weaponId, body) { return Object.keys(FITS).filter((id) => Arts.fits(id, weaponId, body)); },

    /** The crouch and rising moves for a weapon (shared by every fighter and the boss). */
    stanceMoves(wp, dmg) {
      const k = dmg || 1;
      const mk = (raw, kind, extra) => {
        const m = REP.compileMove(Object.assign({}, raw, extra), wp, kind);
        m.damage = Math.round(m.damage * k);
        return m;
      };
      return {
        low: [0, 1].map((i) => Object.assign(mk(STANCE.low, 'light', { name: i ? 'Low Strike II' : 'Low Strike' }), { comboIndex: i })),
        sweep: mk(STANCE.sweep, 'heavy'),
        rising: mk(STANCE.rising, 'heavy')
      };
    },

    /** High strikes (everything that starts above the waist) pass over a crouch. */
    markHeights(moves) {
      for (const m of [...moves.light, moves.heavy, moves.rising]) if (m) m.high = m.hitbox.y0 >= 50;
      return moves;
    },

    /** { light[], heavy, air } for a character (weapon moves + art string). */
    movesFor(def, wp) {
      const key = def.id + '|' + wp.id + '|' + Arts.idOf(def) + '|' + (def.stats.power || 3);
      if (cache.has(key)) return cache.get(key);
      const art = Arts.of(def);
      const wm = wp.moves;
      const light = [];
      for (const entry of art.string || ['L0', 'L1', 'L2']) {
        let mv = null;
        if (entry[0] === 'L') mv = wm.light[Math.min(wm.light.length - 1, +entry.slice(1))];
        else mv = technique(entry.slice(2), wp, def);
        light.push(Object.assign({}, mv, { comboIndex: light.length }));
      }
      // Flurry promises a four-hit chain: keep at least four.
      while (wp.specials.includes('flurry') && light.length < 4) light.push(Object.assign({}, wm.light[light.length % wm.light.length], { comboIndex: light.length }));
      const air = art.air ? technique(art.air.slice(2), wp, def) : wm.air;
      air.air = true;
      const moves = Object.assign({ light, heavy: wm.heavy, air }, Arts.stanceMoves(wp));
      Arts.markHeights(moves);
      cache.set(key, moves);
      return moves;
    }
  };

  REP.Arts = Arts;
})();
