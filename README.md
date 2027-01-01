<p align="center"><img src="docs/logo.svg" alt="FireBlood logo: a red flame" width="120"></p>

<h1 align="center">FireBlood</h1>

<p align="center">
  <b>A fire, smoke and explosion studio in your browser.</b><br>
  Light it, shape it with sliders, then save it as see-through video, pictures or game sprites.
</p>

<p align="center">
  <a href="https://wantedvikas.github.io/fireblood/"><img alt="Open the studio" src="https://img.shields.io/badge/studio-open-c1121f?style=for-the-badge"></a>
  <img alt="Install: none" src="https://img.shields.io/badge/install-none-17181c?style=for-the-badge">
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-17181c?style=for-the-badge"></a>
</p>
<p align="center">
  <img alt="Physics in Blood" src="https://img.shields.io/badge/physics-Blood-a11d1d">
  <img alt="Physics: 25 KB gzipped" src="https://img.shields.io/badge/physics-25%20KB%20gzipped-654ff0?logo=webassembly&logoColor=white">
  <img alt="Drawn with WebGL 2" src="https://img.shields.io/badge/drawn%20with-WebGL%202-5e5c58">
  <img alt="Libraries: none" src="https://img.shields.io/badge/libraries-none-5e5c58">
  <a href="https://x.com/vikasfrontend"><img alt="Follow @vikasfrontend on X" src="https://img.shields.io/badge/follow-%40vikasfrontend-000000?logo=x&logoColor=white"></a>
</p>

<p align="center"><a href="https://wantedvikas.github.io/fireblood/"><img src="docs/demo.gif" alt="An explosion seen by a turning camera, then a blood red bonfire, then a flamethrower" width="640"></a></p>

## Try it

Open **[wantedvikas.github.io/fireblood](https://wantedvikas.github.io/fireblood/)** in Chrome on a computer. An explosion starts by itself. Drag to look around, scroll to move closer, and press space to pause.

<p align="center"><a href="https://wantedvikas.github.io/fireblood/"><img src="docs/app.png" alt="The studio: effects on the left, the explosion in the middle, sliders on the right, the timeline below" width="860"></a></p>

- **Eight effects to start from.** Explosion, fireball, mushroom cloud, bonfire, torch, flamethrower, smoke column and blood mist.
- **Live sliders.** Size, heat, burn speed, soot, sparks, swirl, wind, light, glow, slow motion and more. Fire can be natural, blood red, blue, green, purple or any colour.
- **Change over time.** Press the diamond beside a slider at two moments and its value glides between them. It works for the camera too.
- **Timeline.** Jump to any moment. Add up to eight blasts and drag them in time. For steady fires, drag where the fuel starts and stops.
- **Your own background.** Drop in a picture and the fire burns in front of it. The picture stays on your device.
- **Share.** "Copy link" puts every setting in the link, except your own picture.
- Undo and redo.

<p align="center"><img src="docs/effects.jpg" alt="The eight effects: explosion, fireball, mushroom cloud, bonfire, torch, flamethrower, smoke column and blood mist" width="860"></p>

## Save

| Format | Good for |
| --- | --- |
| See-through video (WebM) | Websites |
| Video with background (MP4) | Posting |
| See-through pictures (PNG in a zip) | Video editors |
| Sprite sheet (8 × 8 PNG) | Games |
| One see-through picture (PNG) | Everything else |

Fires that burn the whole time can be saved so the end melts into the start, and the clip loops without a jump. What you make is yours to use, also in paid work.

## How it works

1. The physics, written in [Blood](https://blood-lang.org) and compiled to WebAssembly, works out how hot gas moves on a grid of 48 × 64 × 48 cells, 30 times a second. Burning makes heat, heat makes the gas swell and rise, and a pressure step keeps it from leaking.
2. The graphics card carries much finer smoke along that flow, 120 × 160 × 120 cells, and adds small swirls the grid is too coarse to hold.
3. It then walks through the smoke for every pixel, adding sunlight, shadow and the fire's own glow.
4. Snapshots are kept about once a second, so the timeline can jump back without starting over. The same settings give the same fire every time.

| File | What it does |
| --- | --- |
| [`main.blood`](main.blood) | The gas physics |
| [`docs/engine.js`](docs/engine.js) | Fine smoke, light and drawing (WebGL 2) |
| [`docs/studio.js`](docs/studio.js) | Sliders, timeline, undo and links |
| [`docs/save.js`](docs/save.js) | Writes the WebM, MP4, ZIP and PNG files |
| [`docs/effects.js`](docs/effects.js) | The eight effects, as plain numbers |
| [`tests/studio.mjs`](tests/studio.mjs) | Drives the real studio in Chrome |

On an Apple M1 in Chrome it plays at about 55 frames a second.

## Limits

- Tested in Chrome on a Mac. Not yet tested in Safari, in Firefox, on a real phone or on a weak computer.
- The fire lives in an invisible box. Strong wind makes smoke fade out at its sides.
- Clean loops only work for fires that burn the whole time, not for blasts.
- Size, blast shape and colours can't change over time.
- It is made to look good, not to predict real fires. Don't use it for safety work.

## Build it yourself

The built page is already in `docs/`. To rebuild the physics you need [Blood](https://blood-lang.org) 0.0.28 and `brew install llvm lld`.

```sh
blood test fire                                    # tests the physics
./build.sh                                         # writes docs/fire.wasm
python3 -m http.server 8183 --directory docs       # opens at localhost:8183
node tests/studio.mjs use out1                     # tests the studio in Chrome on a Mac
node tests/studio.mjs save out2                    # tests every way of saving, also needs ffmpeg
```

## Licence

[MIT](LICENSE)
