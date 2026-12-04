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

Fights are played on a single lane: move left and right, jump, crouch and dodge.

Touch: the pad on the left holds **◀ / ▶** to move, **JUMP** and **CROUCH**
(double-tap ◀/▶ to dash). On the right are **LIGHT / HEAVY / BLOCK / GRAB /
DODGE**. DODGE steps back; hold CROUCH while you tap it to dodge forward.

Keyboard (for desktop testing): **A/D** move, **W** or **Space** jump, **S** crouch,
**J** light, **K** heavy, **L** block, **I** grab, **Q** dodge back, **E** dodge
front, **Esc/P** pause, **H** hitbox overlay.

- **Crouch** ducks high attacks; crouch + BLOCK guards low. Crouching with LIGHT gives a **Low Strike**, and
  with HEAVY a **Low Reap** sweep. Low attacks beat a standing guard that
  isn't crouched.
- **Back + HEAVY** gives the **Rising Strike**, an anti-air.
- **Dodges** are brief invulnerable steps toward or away from the camera.
  The fighter always returns to the lane.
- **Parry**: raise your guard just before a blow lands. The attacker is knocked
  off balance. A guard that is already held only blocks.

### Combo routes

| route | how | effect |
| --- | --- | --- |
| Light → heavy | heavy during a light string | the normal punish |
| Finisher | 2+ chained hits, then HEAVY (crouch = sweep, back = rising) | ×1.25 damage, slow-motion |
| Low chain / high-low | Low Strike into Low Strike, or a standing light into a low | mix-ups the guard must read |
| Jump-in | an aerial that connects lands with no recovery | link into a ground string |
| Dodge strike | LIGHT or HEAVY late in a dodge | ×1.1, or ×1.35 **Dodge Punish** against recovery |
| Riposte | strike within ¾ s of a parry | ×1.3 |
| Counter / anti-air | hit a startup, or Rising Strike an airborne foe | bonus damage, gold counter flash |

Combo counts stay in the HUD corner; only route names pop up above the fighter.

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

Every fighter is drawn by `js/inkart.js` as a detailed near-black silhouette on
the game's jointed skeleton. Limbs are muscled outlines with anatomical bulges,
torsos are broad, and hands are fists, so the bodies avoid chibi or stick
proportions. A pale rim keeps each outline readable. Each fighter's signature
accent colours survive the toning: sashes, plumes, eyes, runes and weapon
trails. Each of the 23 designs is a set of layer painters (head, torso, garments,
cloth, effects) over shared primitives, with verlet chains for capes, scarves,
hair and ribbons. Vharzun is one design driven by his transformation values,
so his human, monstrous-arm and true-monster forms blend into each other.
Drawing is cosmetic only: hitboxes, stats and movesets come from the move data.

## Arenas

`js/stages.js` paints every arena procedurally into parallax layers: sky, far,
mid, near and a foreground strip. Atmospheric haze is baked into each layer,
and a fog band sits behind the fighters so the silhouettes read on any
backdrop. Detail stays at the sides and top so the centre of the stage is calm.

| arena | setting |
| --- | --- |
| The Crimson Citadel | gutted castle under a blood moon, embers |
| Bloodline Rooftops | rain-black town, chimneys and gargoyles |
| Ashen Shrine | mountain shrine, pagodas and torii in grey mist, falling petals |
| Temple of the Broken Pass | ruined temple on a mountain pass, drifting ash |
| The Fallen Bastion | fortress battlefield after a siege, smoke, spears and banners |
| The Collector's Vault | Vharzun's reliquary: an eclipse, floating trophies, chains |

## Combat effects

Hits throw an accent-coloured bloom, a cut in the blow's direction and sparks
in the attacker's colour. Low hits kick up dust, and heavy hits add a shockwave
ring. Feedback for defence is deliberately different from a hit: a **block**
shows a cold-steel guard arc, a **parry** a cyan crossed-blade clash, and a
**counter** a gold double ring.

## Music and sound

Everything is synthesised with Web Audio; there are no audio files and no
licensed music. Each arena has its own theme, built from a drone, a formant
choir, a string ostinato, taiko, brass swells and a horn motif, through a
generated hall reverb. Layers enter on bar lines as the fight escalates with
falling health, later rounds and the deciding round. The boss theme quickens
and darkens with each of Vharzun's forms. Light and heavy hits, blocks, heavy
blocks, parries, dodges, jumps, landings, swings and every boss ability have
their own sounds. Music and SFX each follow their volume setting.

## Interface

The menus, character select, HUD, pause and results screens use a medieval
palette of dark iron, worn stone, parchment and bronze, with red kept for
health and emphasis. The display face is Cinzel (SIL Open Font License,
`assets/fonts/OFL-Cinzel.txt`). Like Anton, it is embedded in
`assets/fonts/fonts.css` so the game still works from `file://`.

## Code layout

| file | role |
| --- | --- |
| `js/utils.js`, `js/storage.js` | helpers, seeded RNG, localStorage saves |
| `js/floats-sdk.js`, `js/floats.js` | Floats ID SDK (copy; canonical in FLOATS-ID) and Repercussion's cloud sync + achievements |
| `js/audio.js` | synthesised SFX and the layered cinematic score (Web Audio) |
| `js/movesets.js`, `js/weapons.js` | attack data and the modular weapon system |
| `js/characters.js` | starters, the 20 champions and Vharzun |
| `js/arts.js` | martial arts: stances, gaits, dashes, kicks and light strings |
| `js/animations.js`, `js/fighter.js` | jointed pose/IK animation and fighter state machine |
| `js/combat.js`, `js/effects.js` | hitboxes, damage, blocking, grabs; particles |
| `js/inkart.js` | the ink character art: all fighter designs, cloth and hair (rendering only) |
| `js/stages.js` | layered procedural arena backdrops (rendering only) |
| `js/renderer.js` | camera, floor, ambient particles, portraits, HUD (rendering only) |
| `js/input.js`, `js/ai.js` | player input and the AI opponent (same interface) |
| `js/boss.js`, `js/hazards.js` | Vharzun's forms, abilities, AI and controller; projectiles, bombs, blasts |
| `js/campaign.js`, `js/game.js`, `js/screens.js`, `js/main.js` | campaign rules, match flow, menus |
