# Gladiator models

This is the brief for whoever makes the 3D models. The game runs without any of them: every slot below has a
built-in shape. Add one file, list it in `assets/manifest.json`, and that slot changes. Nothing else has to be
edited, and the slots can come in any order.

## How to add a model

1. Put a `.glb` file into `public/games/gladiator/assets/`.
2. List it in `public/games/gladiator/assets/manifest.json`:

   ```json
   {
     "models": {
       "foe.murmillo": {
         "file": "murmillo.glb",
         "scale": 1,
         "clips": { "slashR": "Sword_Attack_01", "idle": "Idle" },
         "hits": { "slashR": 0.42 }
       },
       "weapon.sword": { "file": "gladius.glb" }
     }
   }
   ```

   - `file` is the path inside `assets/`.
   - `scale` (default 1) makes a model fit if it is not in metres.
   - `clips` gives the name of the clip in your file for each name the game uses. Leave out clips that already have the game's name.
   - `hits` says when the blow lands in an attack clip, from 0 (start) to 1 (end). The default is 0.5.
3. Run `npm run games:assets`. It lists every slot and says what is wrong or missing.
4. Look at it in the viewer: `npm run dev`, then `http://localhost:3000/games/gladiator-viewer.html`. It shows the
   built-in shape and the model side by side, plays each clip against the timing of the rules, and shows where blows
   land. You can also drop a file on the page before you list it.

## Rules for every file

- glTF 2.0 binary (`.glb`), metres, +Y up, the front towards **+Z**.
- Materials: metallic-roughness PBR. Textures inside the file as JPEG, PNG, WebP or AVIF. Side length 2048 at most, 1024 for things that fill little of the screen.
- Meshopt compression and quantised meshes work. **Draco and KTX2/Basis do not.**
- No cameras and no lights in the file. The game lights every floor differently, so do not bake light or strong shadow into the colours.
- Only assets we may use: made for this project, CC0, or with a licence that allows it. Note where each file is from in `assets/CREDITS.md`.
- Sizes: up to 60,000 triangles and 6 MB for a fighter (one opponent is on screen), 15,000 and 3 MB for a weapon, shield, hand or forearm, 400,000 and 25 MB for the arena.

## People

| Slot | Who | Height |
| --- | --- | --- |
| `foe.tiro` | Recruit: loincloth, bare head, sword, small wooden buckler | 1.8 m |
| `foe.murmillo` | Wide-brimmed helmet with a red crest, large curved scutum, sword | 1.8 m |
| `foe.retiarius` | No helmet, shoulder guard on the left, trident, net | 1.8 m |
| `foe.thraex` | Griffin-crested helmet, small square shield, curved sica | 1.8 m |
| `foe.hoplomachus` | Crested helmet, round bronze shield, spear | 1.8 m |
| `foe.sagittarius` | Pointed leather cap, leather chest, bow in the left hand | 1.8 m |
| `foe.dimachaerus` | Iron winged helmet, two swords | 1.8 m |
| `foe.cestus` | Bald boxer, leather and iron fists | 1.8 m |
| `foe.secutor` | Smooth egg-shaped helmet with two eye holes, scutum, sword | 1.8 m |
| `foe.brute` | Taurus: bull-horned mask, fur shoulders, two-handed hammer | 1.8 m, the game draws him 1.28 times larger |
| `foe.warden` | Boss, floor 5: black armour, red cape, hammer, cracked helmet | 1.8 m, drawn 1.22 times larger |
| `foe.scorpion` | Boss, floor 10: dark helmet, purple cloth, trident, net, scarred ribs | 1.8 m, drawn 1.08 times larger |
| `foe.tempest` | Boss, floor 15: golden winged helmet, blue cape, two swords | 1.8 m, drawn 1.08 times larger |
| `foe.champion` | Boss, floor 20: gold armour, purple crest and cape, round golden shield, sword | 1.8 m, drawn 1.14 times larger |
| `player` | You, seen from behind in third person | 1.8 m |
| `king` | White toga with purple, laurel crown. Seen from 25 m away, so shapes matter more than detail | 1.8 m, drawn 1.5 times larger |
| `guard` | Praetorian beside the king: gold helmet and armour, purple cape, spear, round shield | 1.8 m |
| `merchant` | Bearded trader in linen with a red sash. Seen from close by, behind his stall | 1.8 m |
| `gambler` | Smiling man in a purple robe with a gold sash, gold rings, a purse and dice. Takes bets on your next fight. Seen from close by | 1.8 m |
| `lion` | Nubian lion with a dark mane. Shoulder at 0.95 m, about 2 m long without the tail, its middle at the origin | |

Make every fighter at his plain height. The bosses all come back every twenty floors.

The origin is on the ground between the feet. A fighter stands at the origin through every clip: **no root motion**, the rules move him.

### Points

Empty nodes (or bones) that the game looks for by name:

- `grip_r`, `grip_l`: the middle of the closed hand. +Y points along the weapon, out of the thumb side of the fist.
- `tip_r`, `tip_l`: the end of the weapon. The warning sign and the trail of the blade sit between grip and tip.
- `shield_l` (optional): the middle of the shield, +Z out of its face, +Y up. Without it the shield goes to `grip_l`.

There are two ways to give a fighter his weapon:

- **Part of the model.** Name those meshes so that the name contains `weapon`, `blade` or `shield`. They start to glow just before a blow. Add grips and tips.
- **From the weapon slots.** If no mesh has `weapon` or `blade` in its name, the game puts the weapon of that school (`weapon.sword`, …) and the shield (`shield.scutum`, …) into `grip_r` and `grip_l`. So one body with grips works for every school, and `player` needs this way, because you change weapons.

### Clips

`idle` is the only clip a fighter must have. Every missing clip falls back to it, but a fighter without his attack
clips cannot be read, and then he cannot be parried. `npm run games:assets` lists the clips each slot needs.

| Clip | What | Loops |
| --- | --- | --- |
| `idle` | Fighting stance, weapon up | yes |
| `walk` | Walking in that stance, 1.6 m/s, in place. Played backwards for a step back | yes |
| `guard` | Behind the shield | yes |
| `hop` | A short leap back, 0.3 s | no |
| `reel` | Knocked back, 0.5 s | no |
| `broken` | On his knees, open to an execution | yes |
| `dead` | Falls and stays down, 1.1 s | no |
| `slashR`, `slashL` | Cut from his right, cut from his left | no |
| `overhead` | From above the head straight down | no |
| `thrust` | Straight stab | no |
| `sweep` | Wide level swing with the whole body | no |
| `bash` | Push with the shield | no |
| `cross` | Both blades at once, crossing | no |
| `throw`, `shoot` | Throws net or spear, shoots the bow | no |
| `punchR`, `punchL`, `grab`, `kick` | Boxer | no |
| `slam` | Weapon into the ground, makes a shock wave | no |
| `pounce`, `swipeR`, `swipeL`, `bite` | Lion | no |
| `sit`, `judge` | King: on his throne, and standing with an arm out | yes |

An attack clip has three parts: draw back, strike, recover. **The game sets the time itself.** It stretches the part
before `hits` over the wind-up (0.3 to 1.25 seconds, depending on the move and on the floor) and the part after it over the recovery.
What makes a fight fair:

- The highest point of the draw-back is at about 80% of the way to the hit, and it is a clear, still shape. Each attack should be told apart from its outline alone.
- The blow itself is the last 0.11 seconds.
- At the hit the weapon is stretched out towards +Z, at chest height, about 1 to 1.5 m in front of him.

### Where blows land

The rules use fixed places, not the mesh, so keep the body in the normal place (the viewer can show them): head 1.66 m,
chest 1.38 m, belly 1.05 m, legs 0.65 and 0.28 m, all within 0.3 m of the middle. Each school has a weak spot. Make
it visible: bare skin, a crack, a missing plate.

| Slot | Weak spot (his left and right) |
| --- | --- |
| `foe.tiro` | Head, 1.66 m |
| `foe.murmillo` | Left knee, 0.48 m |
| `foe.retiarius` | Ribs on the left, 1.2 m |
| `foe.thraex` | Right shoulder, 1.46 m |
| `foe.hoplomachus` | Right thigh, 0.78 m |
| `foe.sagittarius` | Forehead, 1.66 m |
| `foe.dimachaerus` | Belly, 1.02 m |
| `foe.cestus` | Jaw, 1.66 m |
| `foe.secutor` | Upper back, 1.25 m |
| `foe.brute` | Right knee, 0.5 m |
| `foe.warden` | Helmet, 1.66 m |
| `foe.scorpion` | Ribs on the left, 1.22 m |
| `foe.tempest` | Belly, 1.05 m |
| `foe.champion` | Visor, then the back, then the left knee |
| `lion` | Hind legs, 0.75 m high and 0.72 m behind the middle |

## Weapons and shields

`weapon.sword`, `weapon.spear`, `weapon.axe`, `weapon.dagger`, `weapon.trident`, `weapon.brand` (a burning sword),
`weapon.falx`, `weapon.hammer` are the player's. In first person they are half a metre from the eye, so they
deserve the most detail. `weapon.sica`, `weapon.bow` and `weapon.net` are only for opponents.

- The origin is where the hand holds it, +Y goes along the blade. The edge (or the face of a hammer) looks to +X. A bow stands along +Y and shoots towards +Z.
- From the hand to the tip in metres: sword 0.64, dagger 0.44, sica 0.58, brand 0.66, spear 1.2, axe 0.62, trident 1.18, falx 0.95, hammer 0.8. Other lengths look as if they hit too early or too late.

`shield.round` (the player's too, 0.72 m wide), `shield.scutum` (0.66 × 1.05 m), `shield.square` (0.5 × 0.52 m),
`shield.buckler` (0.54 m), `shield.royal` (0.72 m). The origin is the grip behind the middle, the face looks to +Z, +Y is up.

## Your own arms in first person

- `hand.right`: a closed fist. The origin is the middle of the grip, +Y is the way the weapon goes, +Z faces your eyes, and the thumb lies on the -X side.
- `forearm.right`: from the elbow at the origin to the wrist at +Y 0.27 m.
- `hand.left`, `forearm.left`: optional. Without them the right ones are mirrored.

They do not bend, and they need no clips. Look at them with every weapon under "first person" in the viewer.

## Arena

One file in the slot `arena` takes the place of walls, seats, gates, sails and the king's box. The sand, the sky, the light, the
flames and the crowd stay. If the file has a node called `crowd`, the built-in crowd is hidden.

- The middle of the sand is the origin, at height 0. Fighters move within 14.5 m of it, and the wall starts at 15.2 m and is 3.5 m high.
- The king's side is **-Z**. His seat is at (0, 5.27, -18.05) and he looks towards +Z. His guards stand 2.1 m to each side at (±2.1, 4.4, -17.6). The player starts on the +Z side.
- The built-in crowd sits on 24 rows, 0.95 m deep and 0.62 m high each. The first is 17.2 m from the middle at a height of 4.26 m. After row 7 there is a gap of 1.3 m and 1.5 m up, after row 16 one of 1.3 m and 2 m up.
- Flames burn on bowls on the wall. Leave its top free, or place your own bowls at the same places: the viewer shows them.
- Use texture tiling and repeated parts. The arena is always completely in view.
