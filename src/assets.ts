// ── Asset registry — you own and maintain this file ──
//
// Generate or add assets under src/assets/, then register them here, e.g.
// `import hero from './assets/hero.png'` then `ASSETS.hero = hero`. The
// import is what makes Vite bundle the file into the build — assets are
// served from the built dist/ under a relative path, so import-based
// references are the only ones that resolve correctly (never reference
// public/ or an absolute path for your own assets).

import bgmTheme from './assets/bgm_theme.mp3'
import sfxCarve from './assets/sfx_carve.mp3'
import sfxCrash from './assets/sfx_crash.mp3'
import sfxWhoosh from './assets/sfx_whoosh.mp3'
import sfxWind from './assets/sfx_wind.mp3'
import riderGlb from './assets/bunny_rider.glb'
import texRock from './assets/tex_rock.jpg'
import texWood from './assets/tex_wood.jpg'
import texPine from './assets/tex_pine.jpg'
import texSnowcap from './assets/tex_snowcap.jpg'

export const ASSETS: Record<string, string> = {
  bgm_theme: bgmTheme,
  sfx_carve: sfxCarve,
  sfx_crash: sfxCrash,
  sfx_whoosh: sfxWhoosh,
  sfx_wind: sfxWind,
  rider: riderGlb,
  tex_rock: texRock,
  tex_wood: texWood,
  tex_pine: texPine,
  tex_snowcap: texSnowcap,
}
