# REPERCUSSION

*Fight. Survive. Prevail.*

A dark, cinematic 2D silhouette fighting game for the browser. Detailed ink-black
fighters, each marked by one signature accent colour, trade weapon blows and
real-world martial arts across ruined, moonlit arenas. HTML5, CSS3 and vanilla
JavaScript on a Canvas — no engine, no frameworks, no build step. Mobile-first,
played in landscape.

## Run it

Open `index.html` in a browser (it works straight from the file system), or
serve the folder with any static file server and open it on a phone.

## Modes

- **Campaign** — Vharzun, The Collector, sends 10 of his 20 champions at you,
  drawn at random and in shuffled order, then faces you himself. Every champion
  you defeat permanently joins your collection along with their weapon.
  Continue keeps the same roster; a new campaign draws a new one. A seed can be
  entered under *Testing options* for a reproducible roster.
- **Versus** — pick any unlocked fighter, an AI opponent, an arena,
  difficulty and number of rounds.
- **Collection** — all champions (silhouettes until unlocked), their weapons,
  styles, stats and special abilities.
- **Settings** — volumes, default difficulty, screen shake, performance mode,
  touch control size/opacity/position.

## Controls

Touch: direction pad on the left (**UP/DOWN** move in depth, double-tap **UP**
to jump, double-tap **LEFT/RIGHT** to dash), **LIGHT / HEAVY / BLOCK / GRAB**
on the right.

Keyboard (for desktop testing): **WASD** move, **Space** jump, **J** light,
**K** heavy, **L** block, **I** grab, **Esc/P** pause, **H** hitbox overlay.

Raise your guard just before a blow lands to **parry** it: the attacker is
knocked off balance and open to a punish. A guard that is already held only
blocks, and tapping block repeatedly does not parry.

## Martial arts

Every fighter practises a real-world art (`js/arts.js`). The art sets their
stance, footwork, idle rhythm and dash style, such as a capoeira ginga, a
boxer's bounce, or a ninja's backflip. It also weaves unarmed techniques
into the light string: Muay Thai knees and roundhouses, Silat sweeps,
taekwondo axe kicks, the sumo tachiai, savate side kicks. Somersault kicks
replace the aerial for the acrobatic arts.

## The final boss: Vharzun

The campaign ends with one continuous fight against Vharzun in three forms.
Each form has its own health bar. The fight has no rounds and no timer, and it
is won only when the third form falls.

1. **The Human.** Calm, unarmed, built on counters. He summons spectral
   weapons that vanish after use:
   - **Blade Dance:** a sword combo.
   - **Spear Throw:** a thrown spear that can be blocked.
   - **Soul Reaver:** a finisher with a greatsword.
   - **Still Water:** a counter stance. Don't strike into it.
2. **The Monstrous Arm.** Slower, tougher and longer-reaching:
   - heavy jabs, hooks and a sweeping backhand
   - **Hammerfall**, which has armour
   - a stomp **shockwave**
   - **Iron Counter**
   - **Time Lock:** a charged clock orb that you can jump or dodge. If it
     hits, you are frozen for exactly 3 seconds and take no damage.
3. **The True Monster.** Pale, faceless, crowned with red-and-black tendrils,
   with claws and talons:
   - **Absolute Guard** wards any blow from the front while he is in neutral.
     To get past it, punish his recoveries, catch him in the air, cross him up
     or throw him. Four wards within 2.5 s makes the guard **falter**.
   - **Reality Breaker:** a heavy punch that sometimes cracks the arena's
     backdrop.
   - **Aerial Bombardment:** bombs fall on marked red zones, then he dives.
   - **Phantom Step:** a flickering tell, then he teleports behind you and
     attacks.
   - Flight strikes.
   - His wind-ups carry armour.

Transformations zoom the camera in and leave him untouchable while they play.
Aerial attacks pull the camera back. All boss sounds are synthesised, and no
external assets are used.

## Floats ID

Sign in with a Floats ID from the button in the bottom-left corner of the menu (a popup also offers it) or from
Settings. Signed in, your campaign, champions, weapons and record are saved to the cloud and merged with any
other device, so nothing either side earned is lost. Eleven achievements pop up when you earn them and show,
with how to get the rest, in the [Floats launcher](https://gh0stfish.github.io/FLOATS-ID/). Without a Floats ID
(or offline) the game plays exactly as before, saving in this browser.

## Character art

Every fighter is drawn by `js/inkart.js`: graphic-novel ink figures on the game's jointed skeleton. Bodies are
black ink with a pale brush rim, details are white ink, and each fighter carries one signature colour. Each of
the 23 designs is a small set of layer painters (head, torso, garments, cloth, effects) over shared primitives:
tapered limbs, garments that follow the joints, and verlet chains for capes, scarves, hair, ribbons and
tails that swing with movement. Vharzun is a single design driven by his transformation values, so his human,
monstrous-arm and true-monster bodies blend into each other during transformations. Drawing is cosmetic only:
hitboxes, stats and movesets come from the move data as before. Low Quality (Settings) skips the inked weapon
outlines, and the art also thins them automatically if frames slow down.

## Code layout

| file | role |
| --- | --- |
| `js/utils.js`, `js/storage.js` | helpers, seeded RNG, localStorage saves |
| `js/floats-sdk.js`, `js/floats.js` | Floats ID SDK (copy; canonical in FLOATS-ID) and Repercussion's cloud sync + achievements |
| `js/audio.js` | synthesised SFX and arena music (Web Audio) |
| `js/movesets.js`, `js/weapons.js` | attack data and the modular weapon system |
| `js/characters.js` | starters, the 20 champions and Vharzun |
| `js/arts.js` | martial arts: stances, gaits, dashes, kicks and light strings |
| `js/animations.js`, `js/fighter.js` | jointed pose/IK animation and fighter state machine |
| `js/combat.js`, `js/effects.js` | hitboxes, damage, blocking, grabs; particles |
| `js/inkart.js` | the ink character art: all fighter designs, cloth and hair (rendering only) |
| `js/renderer.js` | arenas, portraits, HUD (rendering only) |
| `js/input.js`, `js/ai.js` | player input and the AI opponent (same interface) |
| `js/boss.js`, `js/hazards.js` | Vharzun's forms, abilities, AI and controller; projectiles, bombs, blasts |
| `js/campaign.js`, `js/game.js`, `js/screens.js`, `js/main.js` | campaign rules, match flow, menus |
