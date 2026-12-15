# Credits

All 3D models and preview images in `public/models/` and `public/previews/` are **CC0 1.0 (public domain)**.
No attribution is required, but the authors deserve it.

| Used for | Files | Author | Original pack |
|---|---|---|---|
| Guns | `q-guns50-*` | **Quaternius** (https://quaternius.com) | Ultimate Guns |
| Rocket launcher, grenade | `k-weapon-*` | **Kenney** (https://kenney.nl) | Weapon Pack |
| Animated soldiers | `q-toonshooter-character-*` | **Quaternius** | Toon Shooter Game Kit |
| Spaceships | `q-ships-*` | **Quaternius** | Spaceships |
| Craft, machines, rocks, hangar | `k-space-*` | **Kenney** | Space Kit |

Source repo: **Touhid-HZ/shooter-asset-library** (https://github.com/Touhid-HZ/shooter-asset-library).
License: https://creativecommons.org/publicdomain/zero/1.0/

## Sound effects (`public/audio/`)

Realistic soldiers and infected: the **Vanguard** character (`public/models/characters/mx-vanguard.glb`) comes from the three.js examples
(https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/Soldier.glb), a Mixamo/Adobe character. Mixamo characters are free to use in
games and apps (including commercial), but may not be redistributed as stand-alone assets. Poses, gun holding (IK), death falls and the zombie blood
textures are generated in code (`src/humans.js`).

Gunshot recordings come from **The Free Firearm Sound Library** by **Ben Jaszczak et al.**
(CC0 1.0, public domain; Kickstarter project "The Firearm Sound Library"), via the mirror
https://github.com/buddingmonkey/FreeFirearmsSFXLibrary. Single shots were cut, level-matched and
encoded to MP3 for the web (near + mid-distance takes). Guns used: AR-15 & Savage 10 .300 Blackout (rifle),
AK-47 (enemy rifle), Carl Gustav M45 & PPSh (SMG), Benelli Nova & Winchester Model 12 (shotgun),
Tikka T3 & Mosin Nagant (sniper), Walther PPQ & M1911 (pistol), Mossberg Model 190 (rocket/explosions).
Player shots get a synthesized sub-bass body + crack layer under the recording for extra punch. Reload recordings, body-hit sounds and the cannon bang
(`reload-*`, `impact-flesh-*`, `boom-1`) are CC0 clips from OpenGameArt (springyspringo, zer0sol, Kenney, qubodup and others), taken from
https://github.com/atlesque/mbp-scrum-city and https://github.com/mrellcrane/smokeem, which list each original author in their sound credits.
Dry-fire and grenade-pin sounds are synthesized in code.

## Zombies (`public/models/zombie/`)

Four rigged zombie characters shipped in the repo: `zombie_basic`, `zombie_arm`,
`zombie_chubby`, `zombie_ribcage` (uploaded by the repo owner; source and license to be
confirmed — replace or remove here once confirmed). Each ships 9–16 clips
(Walk / Run / Idle / Punch / Idle_Attack / HitReact / Death / Crawl / Jump…).
The six Survival enemy classes map onto them with per-type tint, scale, gait and
voice pitch: WALKER & LURCHER on `zombie_basic`, HUSK on `zombie_arm`, RUNNER on
`zombie_ribcage`, HEAVY & BRUTE on `zombie_chubby`.
Draco decoder files in `public/draco/` come from three.js (Apache-2.0).

## City buildings (public/models/buildings/*.glb)
Quaternius "Downtown City MegaKit" (free version), CC0 1.0 — https://quaternius.com. Source mirror used: github.com/tilakpatell/tilakverse-assets.
Converted to .glb with textures resized to 1024 px WebP; vertex-colour "wear" attribute removed (it only works with the pack's engine shaders).

## Tokyo Station map (src/station.js)
Inspired by "Kōenji Station" by norio — https://github.com/norio/tokyo-platform (MIT License, Copyright (c) 2026 norio). No code or assets were copied; the map is an original, lightweight rebuild (procedural textures and boxes) so it runs on phones.

- **Downtown map road/sidewalk tiles** (`public/models/city/street_kit.glb`): Quaternius "Downtown City MegaKit" (Standard, CC0) - https://quaternius.itch.io/downtown-city-megakit . Tiles repacked, textures downsized.

- Burnt car wrecks (Kaduna): overlander, stallion and f40 models from the author's own Kay Super Racing game, charred in code (src/wrecks.js).

- Poly Haven (CC0) props used in the zones: sugar maple, river red gum, quiver tree, concrete road barrier, brick wall, barrel, ammo box, lantern, marble bust, cannon (optimised for phones, see public/models/props/ph_*.glb).
