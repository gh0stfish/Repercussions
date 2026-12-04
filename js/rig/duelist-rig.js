/* REPERCUSSION — The Duelist, sprite rig definition (rig lab only)
 *
 * Parts were cut from the Duelist asset sheet. Pivots are in each image's
 * own pixels: a sits on the parent joint, b aims at the child joint.
 * Slot lengths: lenK × bone length, or len in body units (× fighter scale).
 * level eases a part toward the body's upright axis (0 = follow the bone).
 * Slots are listed back to front, mirroring the inked figure's draw order.
 */
(function () {
  'use strict';
  const REP = window.REP;

  const parts = {
    head:     { file: 'head.png',     a: [75.0, 88.8],  b: [75.0, 22.8],  rimPad: 5,
      sway: (x, y) => (x < 48 && y > 92 ? (48 - x) / 40 + (y - 92) / 120 : 0) },   // the ribbon tail
    neck:     { file: 'neck.png',     a: [57.0, 26.4],  b: [57.0, -0.6],  rimPad: 5 },
    torso:    { file: 'torso.png',    a: [56.4, 153.0], b: [59.4, 12.0],  rimPad: 5 },
    upperArm: { file: 'upperArm.png', a: [40.8, 10.8],  b: [37.2, 171.0], rimPad: 9 },
    lowerArm: { file: 'lowerArm.png', a: [36.6, 9.0],   b: [32.4, 162.0], rimPad: 9 },
    palm:     { file: 'palm.png',     a: [59.4, 21.0],  b: [42.6, 84.0],  rimPad: 8 },
    upperLeg: { file: 'upperLeg.png', a: [57.0, 18.0],  b: [70.8, 180.0], rimPad: 8,
      sway: (x, y, t) => (t - 0.45) / 0.55 },   // coat tails trail; the hip stays put
    lowerLeg: { file: 'lowerLeg.png', a: [36.0, 9.0],   b: [33.0, 177.0], rimPad: 8 },
    feet:     { file: 'feet.png',     a: [31.2, 135.0], b: [31.2, 3.0],   rimPad: 8 }
  };

  const slots = [
    // ---- far side ----
    { name: 'thighB',    part: 'upperLeg', from: 'hip', to: 'kB',  child: 'shinB', lenK: 1.1,  widthK: 0.8, shift: -4, back: true },
    { name: 'shinB',     part: 'lowerLeg', from: 'kB',  to: 'ftB', parent: 'thighB', lenK: 1.05, widthK: 1.0, shift: -2, back: true },
    { name: 'bootB',     part: 'feet',     from: 'ftB', to: 'kB',  lenK: 0.78, widthK: 1.0, level: 0.6, back: true },
    { name: 'upperArmB', part: 'upperArm', from: 'sh',  to: 'eB',  child: 'foreArmB', lenK: 1.15, widthK: 1.1, shift: -3, back: true },
    { name: 'foreArmB',  part: 'lowerArm', from: 'eB',  to: 'hB',  parent: 'upperArmB', lenK: 1.05, widthK: 1.05, shift: -1, back: true },
    'weaponB',
    { name: 'palmB',     part: 'palm',     from: 'eB',  to: 'hB',  at: 1, len: 12, widthK: 1.0, shift: -3.5, back: true, grip: true },
    // ---- near side ----
    { name: 'thighF',    part: 'upperLeg', from: 'hip', to: 'kF',  child: 'shinF', lenK: 1.1,  widthK: 0.8, shift: -4 },
    { name: 'shinF',     part: 'lowerLeg', from: 'kF',  to: 'ftF', parent: 'thighF', lenK: 1.05, widthK: 1.0, shift: -2 },
    { name: 'bootF',     part: 'feet',     from: 'ftF', to: 'kF',  lenK: 0.78, widthK: 1.0, level: 0.6 },
    { name: 'torso',     part: 'torso',    from: 'hip', to: 'sh',  lenK: 1.22, widthK: 0.76, shift: -3 },
    { name: 'neck',      part: 'neck',     from: 'sh',  to: 'neck', len: 9,   widthK: 0.95, shift: 1 },
    { name: 'head',      part: 'head',     from: 'neck', to: 'head', at: 1, len: 11.5, widthK: 1.0, shift: 0 },
    'weaponF',
    { name: 'upperArmF', part: 'upperArm', from: 'sh',  to: 'eF',  child: 'foreArmF', lenK: 1.15, widthK: 1.1, shift: -3 },
    { name: 'foreArmF',  part: 'lowerArm', from: 'eF',  to: 'hF',  parent: 'upperArmF', lenK: 1.05, widthK: 1.05, shift: -1 },
    { name: 'palmF',     part: 'palm',     from: 'eF',  to: 'hF',  at: 1, len: 12, widthK: 1.0, shift: -3.5 }
  ];

  // Mesh mode: parent/child above blend each outline across elbows and knees.
  REP.DuelistRig = {
    base: 'assets/rigs/duelist/', parts, slots,
    shapes: REP.DuelistShapes,
    eye: { slot: 'head', at: [92, 96] }
  };
})();
