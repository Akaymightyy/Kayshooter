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

Animated zombie models from **[FREE] 3D Zombies Pack** by **Polyy.AI**
(https://polyyai.itch.io/3d-zombies-pack — **CC0 1.0**, public domain; 16 rigged zombies with
PBR textures). Selected: `zombie_cop` (Walker), `zombie_ragged` (Husk), `zombie_runner` (Runner),
`zombie_rotten_suit` (Lurcher), `zombie_butcher` (Heavy), `zombie_bloater` (Brute).
Ships 5 clips per model (Zombie Attack / Reach / Idle / Shamble / Drag); deaths and hit reactions
are procedural. Optimized with glTF-Transform (Draco mesh compression + WebP textures, 1K).
Draco decoder files in `public/draco/` come from three.js (Apache-2.0).
