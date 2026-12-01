# Captain Marlow and the Curse of the Black Tide

A mobile-first 2D side-scrolling pirate action platformer in the spirit of classic 90s pirate platformers. It is built with **HTML5 + Phaser 3.90** and has no build step, so the whole game is the static folder `public/`.

The hero is **Captain Jace Marlow**, an original roguish Caribbean pirate captain.

## Story
Admiral Vane Mortlock is the undead master of the ghost ship *Black Tide*. He has stolen the **Heart of Tides**, an enchanted compass that commands the sea. To get it back, Marlow has to fight through four levels, each guarded by a villain:

| # | Level | Boss |
|---|-------|------|
| 1 | Port Royal Docks | Lt. Edmund Harrow, Royal Navy Pirate-Hunter (lunging duelist) |
| 2 | Isle of Whispers (jungle) | Mama Zuela, Voodoo Smuggler Queen (hex magic, teleports) |
| 3 | Skull Cove (treasure cave) | Bosun Silas Grimm, the Cursed Bosun (giant anchor, leap and shockwave slam) |
| 4 | The Black Tide (ghost ship) | **Admiral Vane Mortlock**, main villain (spectral orbs, teleports, summons skeletons) |

Every boss has a health bar. At half health a boss becomes ENRAGED and gets faster, with new attacks.

## Play online
The game is a public static site (no build step). Open it in a desktop or mobile browser:

**https://captain-marlow-game.onrender.com**

## Controls
| Action | Touch (phones / tablets) | Keyboard (desktop) |
|---|---|---|
| Move | ◀ ▶ (bottom-left), or an optional floating joystick | ← → or A / D |
| Jump (hold for higher) | ⤒ | ↑ / W / Space / Z |
| Cutlass | ⚔ | J / X |
| Pistol (limited ammo) | ✸ | K / C |
| Pause | II (top-right) | P / Esc |
| Mute | speaker button (top-right) | M |
| Confirm / menus | tap a plaque | Enter (also Space on the title screen) |

On desktop and other no-touch devices, all on-screen touch controls and the joystick stay hidden. If a touch happens later (hybrid laptop, etc.), the touch controls appear. A keyboard-controls hint is shown on the title screen and the pause menu on desktop.

The game letterboxes to fit the window (`Phaser.Scale.FIT`) with sharp (non-pixel-art) rendering. Multi-touch is supported on phones, so you can run, jump and slash at the same time.

In the pause menu on a touch device you can switch movement between **buttons** and a **floating joystick** (the choice is remembered).

Pickups:
- Gold coins, gems and treasure chests add to your score.
- Rum flask (health) restores 30 HP.
- Shot pouch (pistol ammo) gives +4 shots.
- Break barrels to find loot.
- Touch the Jolly Roger flag to set a checkpoint.

Progress is saved in localStorage, so "Continue" on the title screen resumes from the last level you reached.

## Run locally
```bash
npx serve public          # or: python3 -m http.server -d public 8080
```
Debug URL params:
- `?level=1..4` jumps straight to a level.
- `?god=1` makes you invincible.
- `?touch=1` forces the touch controls on a desktop.

## Art
Characters, HUD, touch controls, story screens, **tiles, props, pickups, combat FX, and mid/near parallax** all use the painted source sheets packed under `public/assets/atlas/` and `public/assets/bg/`. Boss animation frames come from `source_art/bosses_sheet_v3.png` (the large left-side figures are also saved as `public/assets/screens/boss_full_*.webp` for reference; intro cards still use the square painted portraits). The old procedural character rig (`public/js/rig.js`) is not loaded. `gfx.js` only draws procedural water and a tiny bullet/spark fallback. Music and SFX are synthesized in the browser (`audio.js`); there are no audio files.

Regular enemy and hero atlas frames face **left**; v3 boss frames face **right**. `entities.js` flips each sprite so movement and facing stay aligned (enemies chase the hero inside aggro range and only patrol when he is far away).

## Project structure
```
public/                  static site (this is what Render publishes)
  index.html             page shell, PWA meta, rotate-to-landscape overlay
  manifest.webmanifest   installable PWA (fullscreen, landscape)
  lib/phaser.min.js      Phaser 3.90
  assets/atlas/          hero, enemy, boss, tiles, items, FX and UI atlases (PNG + Phaser JSON)
  assets/screens/        title, level-complete, game-over, victory, portraits
  js/sprite_meta.js      cell sizes, feet baselines, scales, HUD fill rects
  js/sprites.js          atlas loading, animations, physics bodies
  js/gfx.js              procedural water + tiny bullet/spark fallback
  js/world_meta.js        tile walk lines, item sizes, FX rates, parallax floors
  assets/bg/              mid/near parallax layers (webp)
  js/audio.js            WebAudio-synthesized SFX + music
  js/levels.js           level data (terrain, platforms, enemies, items, boss)
  js/entities.js         Hero, Enemy and Boss AI
  js/scenes.js           Boot, Title, Story, LevelIntro, Game, UI, LevelDone, GameOver, Victory
  js/main.js             Phaser config (FIT letterboxing, 60 fps target)
source_art/              original painted sheets
tools/                   atlas extractor
tests/                   Playwright smoke and playthrough tests (Python)
screenshots/             title, levels, bosses, HUD, touch, desktop, victory
render.yaml              Render static-site Blueprint (publish path: public, branch: main)
```

## Wrap as a native iOS / Android app with Capacitor
```bash
npm install @capacitor/core @capacitor/cli
npx cap init "Captain Marlow" com.example.captainmarlow --web-dir=public
npm install @capacitor/ios @capacitor/android
npx cap add android
npx cap add ios            # macOS + Xcode required
npx cap sync               # re-run after every change in public/
npx cap open android       # build/run in Android Studio
npx cap open ios           # build/run in Xcode
```
Recommended native settings:
- **Landscape only.**
  - Android: in `android/app/src/main/AndroidManifest.xml`, set `android:screenOrientation="sensorLandscape"` on the main `<activity>`.
  - iOS: in Xcode, go to Target → General → Deployment Info and tick only Landscape Left and Right (or edit `UISupportedInterfaceOrientations` in `Info.plist`).
- **Full screen / hide the status bar.** Run `npm i @capacitor/status-bar`, then call `StatusBar.hide()`. On iOS you can also set `UIStatusBarHidden` and `UIViewControllerBasedStatusBarAppearance = NO`.
- **Optional:**
  - Use `@capacitor/splash-screen` for a splash screen.
  - Use `@capacitor/haptics` to add vibration on hits.
- **Icons and splash.** Run `npx @capacitor/assets generate` using `public/assets/icon-512.png`.

## Deploy as a static site
The game is plain static files. On Render, use the included `render.yaml` (type `web`, runtime `static`, publish path `public`). Any static host works too (Netlify, GitHub Pages, S3).

## Credits / IP
All characters, names and story are original. The title art, backgrounds and portraits were AI-generated for this project. Character animation, tiles and sound are generated procedurally in code.

## Limitations
- Tile sets, mid-ground props and most pickups are still procedural (code-drawn), not painted.
- Audio is synthesized, not recorded.
- Some boss animation frames from the painted sheet are small, slightly soft, or show leftover label/edge pixels (notably a few Harrow special, Zuela run/attack/special, and Mortlock death frames). A few enemy attack/death frames were short and padded.
- Target frame rate is 60 fps; heavier scenes may run in the high 40s–50s on modest hardware.
- No native iOS/Android builds are included (Capacitor wrap steps are above). iOS Safari does not support the Fullscreen API.
