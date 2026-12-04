# REPERCUSSION

A stick-figure weapon fighting game for the browser. HTML5, CSS3 and vanilla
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

## Floats ID

Sign in with a Floats ID from the button in the bottom-left corner of the menu (a popup also offers it) or from
Settings. Signed in, your campaign, champions, weapons and record are saved to the cloud and merged with any
other device, so nothing either side earned is lost. Eleven achievements pop up when you earn them and show,
with how to get the rest, in the [Floats launcher](https://gh0stfish.github.io/FLOATS-ID/). Without a Floats ID
(or offline) the game plays exactly as before, saving in this browser.

## Code layout

| file | role |
| --- | --- |
| `js/utils.js`, `js/storage.js` | helpers, seeded RNG, localStorage saves |
| `js/floats-sdk.js`, `js/floats.js` | Floats ID SDK (copy; canonical in FLOATS-ID) and Repercussion's cloud sync + achievements |
| `js/audio.js` | synthesised SFX and arena music (Web Audio) |
| `js/movesets.js`, `js/weapons.js` | attack data and the modular weapon system |
| `js/characters.js` | starters, the 20 champions and Vharzun |
| `js/animations.js`, `js/fighter.js` | jointed pose/IK animation and fighter state machine |
| `js/combat.js`, `js/effects.js` | hitboxes, damage, blocking, grabs; particles |
| `js/renderer.js` | arenas, fighters, HUD (rendering only) |
| `js/input.js`, `js/ai.js` | player input and the AI opponent (same interface) |
| `js/campaign.js`, `js/game.js`, `js/screens.js`, `js/main.js` | campaign rules, match flow, menus |
