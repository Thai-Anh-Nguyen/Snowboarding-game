# Powder Run — 滑雪大冒险

An endless downhill snowboarding game: carve down an infinite slope, dodge pine trees and cabins, and chase a high score as your speed ramps up. Built with React, TypeScript, Three.js, and Vite (via `rolldown-vite`), and runs cross-platform with automatic PC/mobile input detection (keyboard/mouse on desktop, drag joystick on touch).

## Getting started

This project uses [Bun](https://bun.sh) as its package manager and runtime.

```bash
bun install
bun run dev       # start the dev server
bun run build     # type-check and build for production
bun run preview   # preview the production build
```

## Controls

- **Desktop**: Arrow keys or A/D to carve, Space to start, Esc to pause.
- **Mobile**: Drag the on-screen joystick to carve, tap to start/restart.

Platform is auto-detected and hot-swaps if you switch input methods mid-session.

## Project structure

```
src/
  engine/       # generic engine bits: input, audio, render loop, canvas2d, platform detection
  game/         # game-specific logic: config, terrain, scene, strings, UI (joystick)
  assets/       # sprites/models/audio (bgm, sfx, textures, rider model)
  assets.ts     # asset registry
  App.tsx       # top-level app/game wiring
  main.tsx      # React entry point
```

Gameplay tuning (speed, slope geometry, camera, obstacle spawn rates, colors) lives in [src/game/config.ts](src/game/config.ts). User-facing strings, split per platform, live in [src/game/strings.ts](src/game/strings.ts).
