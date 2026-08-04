// ── config.ts — every tunable in one place ──

export const CONFIG = {
  // Palette (matches the reference clip: bright cool winter day)
  sky: '#7ec3f2',
  skyHorizon: '#cfe9fb',
  fogColor: '#cfe9fb',
  snow: '#f4f8fd',
  snowShadow: '#c9dcf0',
  pineGreen: '#2f7d4f',
  pineDark: '#256641',
  pineSnow: '#ffffff',
  trunkBrown: '#7a5233',
  cabinWall: '#8a5a36',
  cabinDark: '#6e4527',
  cabinRoof: '#f2f6fb',
  riderRed: '#e6402e',
  riderBlue: '#2b5aa8',
  helmetYellow: '#f6c33c',
  helmetOrange: '#ef7d24',
  boardColor: '#2b5aa8',
  mountainRock: '#7f9dc0',
  mountainSnow: '#f7fbff',

  // Slope geometry
  slopeAngleDeg: 14,      // visual tilt of the whole world
  slopeHalfWidth: 14,     // playable half-width in local x
  tileWidth: 240,         // terrain tile width (visual)
  tileLength: 160,        // terrain tile length along z
  tileSegX: 96,           // heightfield resolution across
  tileSegZ: 64,           // heightfield resolution along

  // Movement
  baseSpeed: 26,          // downhill units/s at start
  maxSpeed: 46,           // speed cap after ramping
  speedRampPerSec: 0.35,  // speed gained per second
  steerMaxAngle: 0.62,    // max heading yaw (rad) from downhill
  steerLerp: 5.5,         // heading chase rate
  leanMax: 0.5,           // board/body roll at full carve
  edgeSoftness: 6,        // push-back strength at slope edges
  gradeSpeedFactor: 1.4,  // how much local terrain grade sways speed
  pitchLerp: 7,           // rider pitch chase rate over bumps

  // Camera
  camBack: 11.5,          // distance behind rider (along slope)
  camUp: 5.0,             // height above rider
  camLookAhead: 14,       // look-at point ahead of rider
  camLerp: 4.2,           // camera position chase rate
  camPanFactor: 1.6,      // extra sideways pan with steering
  fov: 62,

  // Obstacles
  treeSpawnBaseInterval: 0.55, // seconds between tree spawns at start
  treeSpawnMinInterval: 0.26,
  spawnZ: -200,           // where obstacles appear (local z, downhill = -z)
  killZ: 26,              // recycled once behind the camera
  treeHitRadius: 1.35,
  riderHitRadius: 0.85,
  nearMissRange: 1.6,     // extra grazing band beyond the hit radius (whoosh)
  cabinSpawnInterval: 4.5,

  // Particles
  sprayMax: 220,
  burstMax: 90,

  // Feel
  crashShake: 0.65,
  crashFreeze: 0.09,
} as const

export const SLOPE_ANGLE = (CONFIG.slopeAngleDeg * Math.PI) / 180
