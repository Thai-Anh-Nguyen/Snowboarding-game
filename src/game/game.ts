// ── game.ts — owns renderer, scene graph, and the whole simulation ──
// React (App.tsx) mounts this once and renders only DOM overlays on top.

import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { CONFIG } from './config'
import { buildWorld, upgradeRider, type World } from './scene'
import { terrainHeight, terrainSlope } from './terrain'
import type { InputState } from '../engine/input'
import { audio } from '../engine/audio'
import { buzz } from '../engine/platform'
import { ASSETS } from '../assets'

export type Phase = 'title' | 'riding' | 'crashed'

export type UiSnapshot = {
  phase: Phase
  distance: number
  best: number
  paused: boolean
}

export type GameHandle = {
  dispose(): void
  togglePause(): void
  restart(): void
  setJoystick(x: number): void   // normalized -1..1 from the mobile joystick
}

const BEST_KEY = 'powder-run.best'

function applySceneLook(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  scene.background = new THREE.Color(CONFIG.sky)
  scene.fog = new THREE.Fog(CONFIG.fogColor, 60, 560)

  scene.add(new THREE.HemisphereLight('#dceafc', '#9db8d8', 0.85))
  const key = new THREE.DirectionalLight('#fff6e0', 2.4)
  key.position.set(30, 55, 25)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.far = 160
  key.shadow.camera.left = -50
  key.shadow.camera.right = 50
  key.shadow.camera.top = 60
  key.shadow.camera.bottom = -60
  scene.add(key)

  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment()).texture
  pmrem.dispose()
}

export function startGame(
  canvas: HTMLCanvasElement,
  inputRef: { current: InputState },
  onUi: (ui: UiSnapshot) => void,
): GameHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(CONFIG.fov, 1, 0.1, 700)
  applySceneLook(renderer, scene)

  const world: World = buildWorld(scene, 90)
  world.group.updateMatrixWorld(true)
  const slopeMatrix = world.group.matrixWorld.clone()

  // upgrade the primitive rider to the generated model; primitive stays on failure
  if (ASSETS.rider) {
    void upgradeRider(world.rider, ASSETS.rider).catch(() => {})
  }

  // ---------- mutable simulation state (never in React) ----------
  const state = {
    phase: 'title' as Phase,
    paused: false,
    joyX: 0,              // mobile joystick steer, -1..1
    elapsed: 0,
    distance: 0,          // score (riding only)
    scrolled: 0,          // total terrain scroll — NEVER reset (terrain coord anchor)
    best: Number(localStorage.getItem(BEST_KEY) ?? 0),
    speed: CONFIG.baseSpeed as number,
    heading: 0,           // >0 = carving right (+x)
    riderX: 0,
    riderPitch: 0,        // smoothed terrain pitch
    trauma: 0,
    freeze: 0,
    crashT: 0,            // seconds since crash (drives topple anim)
    spawnT: 0,
    edgeSpawnT: 0,
    cabinT: 0,
    carveSfxT: 0,
    uiT: 0,
    lastUiPhase: '' as string,
    lastUiDist: -1,
    lastUiPaused: false,
    escWasDown: false,
  }

  // ground height in LOCAL slope space for an object at local (x, z)
  const groundAt = (x: number, z: number) => terrainHeight(x, state.scrolled - z)

  const camPos = new THREE.Vector3()
  const camLook = new THREE.Vector3()
  const tmpA = new THREE.Vector3()
  const tmpB = new THREE.Vector3()
  let camInit = false

  // pointer edge detection for tap-to-start/restart
  let pointerWasDown = false

  function localToWorld(out: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 {
    return out.set(x, y, z).applyMatrix4(slopeMatrix)
  }

  function pushUi(force = false) {
    const d = Math.floor(state.distance)
    if (!force && state.lastUiPhase === state.phase && state.lastUiDist === d && state.lastUiPaused === state.paused) return
    state.lastUiPhase = state.phase
    state.lastUiDist = d
    state.lastUiPaused = state.paused
    onUi({ phase: state.phase, distance: d, best: state.best, paused: state.paused })
  }

  function resetTrees(full: boolean) {
    for (const t of world.trees.trees) t.active = false
    if (full) {
      // pre-populate the corridor so the first seconds aren't empty
      for (let z = -30; z > CONFIG.spawnZ; z -= 9) {
        seedEdgeTrees(z + Math.random() * 4)
        if (z < -60 && Math.random() < 0.5) seedObstacle(z)
      }
      world.trees.sync()
    }
  }

  function freeTree() {
    for (const t of world.trees.trees) if (!t.active) return t
    return null
  }

  function seedObstacle(z: number) {
    const t = freeTree()
    if (!t) return
    t.kind = 'obstacle'
    t.active = true
    t.missed = false
    t.z = z
    t.s = 0.9 + Math.random() * 0.9
    t.x = (Math.random() * 2 - 1) * (CONFIG.slopeHalfWidth - 3)
    t.y = groundAt(t.x, t.z)
  }

  function seedEdgeTrees(z: number) {
    for (const side of [-1, 1]) {
      const t = freeTree()
      if (!t) return
      t.kind = 'edge'
      t.active = true
      t.missed = true // edge forest never whooshes
      t.z = z + (Math.random() * 3 - 1.5)
      t.s = 1.1 + Math.random() * 1.3
      t.x = side * (CONFIG.slopeHalfWidth + 3 + Math.random() * 16)
      t.y = groundAt(t.x, t.z)
    }
  }

  function startRun() {
    state.phase = 'riding'
    state.paused = false
    state.elapsed = 0
    state.distance = 0
    state.speed = CONFIG.baseSpeed
    state.heading = 0
    state.riderX = 0
    state.trauma = 0
    state.freeze = 0
    state.crashT = 0
    state.spawnT = 0
    state.edgeSpawnT = 0
    state.cabinT = 2
    world.rider.lean.rotation.set(0, 0, 0)
    for (const c of world.cabins) c.position.y = -500
    for (const t of world.trees.trees) t.missed = false
    resetTrees(true)
    pushUi(true)
  }

  function crash() {
    state.phase = 'crashed'
    state.crashT = 0
    state.trauma = CONFIG.crashShake
    state.freeze = CONFIG.crashFreeze
    state.best = Math.max(state.best, Math.floor(state.distance))
    localStorage.setItem(BEST_KEY, String(state.best))
    audio.playSfx('crash', { volume: 0.9 })
    audio.setLoop('wind', 0)
    buzz([60, 40, 90]) // heavy wipeout haptic (mobile enhancement)
    // snow explosion at the rider
    const gy = groundAt(state.riderX, 0)
    for (let i = 0; i < CONFIG.burstMax; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 3 + Math.random() * 9
      world.spray.spawn(
        state.riderX, gy + 0.4 + Math.random() * 1.2, 0,
        Math.cos(a) * sp, 2 + Math.random() * 7, Math.sin(a) * sp - 4,
        1.4 + Math.random() * 2.2, 0.7 + Math.random() * 0.5,
      )
    }
    pushUi(true)
  }

  // ---------- per-frame update ----------
  function update(dt: number) {
    const input = inputRef.current
    const keys = input.keys

    // ESC pause toggle (edge-triggered, riding only)
    const escDown = keys.has('Escape')
    if (escDown && !state.escWasDown && state.phase === 'riding') {
      state.paused = !state.paused
      pushUi(true)
    }
    state.escWasDown = escDown

    // tap edge
    const tapped = input.pointer.down && !pointerWasDown
    pointerWasDown = input.pointer.down

    if (state.paused) {
      audio.setLoop('wind', 0)
      return // frozen: overlay owns resume
    }

    // phase transitions
    if (state.phase === 'title') {
      if (tapped || keys.has('Space') || keys.has('Enter')) {
        startRun()
        return
      }
    } else if (state.phase === 'crashed') {
      state.crashT += dt
      if (state.crashT > 0.6 && (tapped || keys.has('Space') || keys.has('Enter'))) {
        startRun()
        return
      }
    }

    if (state.freeze > 0) {
      state.freeze -= dt
      return
    }
    state.trauma = Math.max(0, state.trauma - 1.6 * dt)
    state.elapsed += dt

    // steering input: mobile joystick > keys > held pointer half
    let steer = 0
    if (state.phase === 'riding') {
      if (Math.abs(state.joyX) > 0.15) steer = state.joyX // joystick dead zone 0.15
      if (steer === 0) {
        if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1
        if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1
      }
      if (steer === 0 && input.pointer.down) {
        steer = input.pointer.x < canvas.clientWidth / 2 ? -1 : 1
      }
      steer = Math.max(-1, Math.min(1, steer))
    } else if (state.phase === 'title') {
      steer = Math.sin(state.elapsed * 0.9) * 0.65 // idle carving demo
    }

    // heading chases steer target
    const targetHeading = steer * CONFIG.steerMaxAngle
    state.heading += (targetHeading - state.heading) * Math.min(1, dt * CONFIG.steerLerp)

    // downhill grade at the rider modulates speed: dips push, crests bleed
    const grade = terrainSlope(state.riderX, state.scrolled)

    // speed: title idles slow, riding ramps
    let speed: number
    if (state.phase === 'riding') {
      state.speed = Math.min(CONFIG.maxSpeed, state.speed + CONFIG.speedRampPerSec * dt)
      speed = state.speed * (1 - grade * CONFIG.gradeSpeedFactor)
    } else if (state.phase === 'title') {
      speed = CONFIG.baseSpeed * 0.55
    } else {
      speed = Math.max(0, state.speed * (1 - state.crashT * 2.2)) // skid to a stop
    }
    const scroll = speed * Math.cos(state.heading) * dt
    state.scrolled += scroll

    // lateral motion + soft edges
    if (state.phase !== 'crashed') {
      state.riderX += Math.sin(state.heading) * speed * dt
      const over = Math.abs(state.riderX) - CONFIG.slopeHalfWidth
      if (over > 0) {
        state.riderX -= Math.sign(state.riderX) * over * Math.min(1, dt * CONFIG.edgeSoftness)
      }
    }
    if (state.phase === 'riding') state.distance += speed * dt

    // world scroll: terrain, trees + cabins move toward the camera
    world.terrain.update(scroll, state.scrolled)
    for (const t of world.trees.trees) {
      if (!t.active) continue
      t.z += scroll
      if (t.z > CONFIG.killZ) t.active = false
    }
    for (const c of world.cabins) {
      if (c.position.y < -100) continue
      c.position.z += scroll
      if (c.position.z > CONFIG.killZ) c.position.y = -500
    }

    // spawn cadence (ramps with elapsed time)
    if (state.phase === 'riding' || state.phase === 'title') {
      const interval = state.phase === 'title'
        ? CONFIG.treeSpawnBaseInterval * 2
        : Math.max(
            CONFIG.treeSpawnMinInterval,
            CONFIG.treeSpawnBaseInterval * Math.pow(0.94, state.elapsed / 12),
          )
      state.spawnT += dt
      if (state.spawnT >= interval && state.phase === 'riding') {
        state.spawnT = 0
        seedObstacle(CONFIG.spawnZ)
      }
      state.edgeSpawnT += dt
      const edgeEvery = 9 / speed
      if (state.edgeSpawnT >= edgeEvery) {
        state.edgeSpawnT = 0
        seedEdgeTrees(CONFIG.spawnZ)
      }
      state.cabinT += dt
      if (state.cabinT >= CONFIG.cabinSpawnInterval) {
        state.cabinT = 0
        const c = world.cabins.find((k) => k.position.y < -100)
        if (c) {
          const side = Math.random() < 0.5 ? -1 : 1
          const cx = side * (CONFIG.slopeHalfWidth + 10 + Math.random() * 14)
          c.position.set(cx, groundAt(cx, CONFIG.spawnZ) - 0.3, CONFIG.spawnZ)
          c.rotation.y = -side * 0.5 + Math.random() * 0.4
          c.scale.setScalar(1.5 + Math.random() * 0.8)
        }
      }
    }

    // collision + near-miss (riding only)
    if (state.phase === 'riding') {
      for (const t of world.trees.trees) {
        if (!t.active || t.z < -4 || t.z > 4) continue
        const dx = t.x - state.riderX
        const r = CONFIG.treeHitRadius * t.s * 0.7 + CONFIG.riderHitRadius
        if (dx * dx + t.z * t.z < r * r) {
          crash()
          break
        }
        // near-miss: an obstacle tree slides past within grazing range
        if (!t.missed && t.z > 0.5 && Math.abs(dx) < r + CONFIG.nearMissRange) {
          t.missed = true
          audio.playSfx('whoosh', { volume: 0.5, rate: 0.92 + Math.random() * 0.2 })
          buzz(18) // light graze haptic
        }
      }
    }

    // wind rush scales with speed (riding only; silent elsewhere)
    if (state.phase === 'riding') {
      const k = Math.min(1, speed / CONFIG.maxSpeed)
      audio.setLoop('wind', 0.05 + k * k * 0.4)
    } else {
      audio.setLoop('wind', 0)
    }

    // ---------- rider visuals: ride the terrain surface ----------
    const rider = world.rider
    const riderGroundY = groundAt(state.riderX, 0)
    rider.group.position.set(state.riderX, riderGroundY, 0)
    rider.group.rotation.y = -state.heading

    // pitch with the local terrain angle (nose up on rises, down into dips)
    const targetPitch = Math.atan(terrainSlope(state.riderX, state.scrolled))
    state.riderPitch += (targetPitch - state.riderPitch) * Math.min(1, dt * CONFIG.pitchLerp)
    rider.group.rotation.x = state.riderPitch

    if (state.phase === 'crashed') {
      const k = Math.min(1, state.crashT / 0.45)
      const e = 1 - Math.pow(1 - k, 3)
      rider.lean.rotation.x = -e * 1.5           // face-plant forward
      rider.lean.rotation.z = e * 0.4
      rider.group.position.y = riderGroundY - e * 0.25
    } else {
      const carve = state.heading / CONFIG.steerMaxAngle
      rider.lean.rotation.z = -carve * CONFIG.leanMax
      rider.lean.rotation.x = 0
      // crouch bob — always in motion
      rider.body.position.y = Math.sin(state.elapsed * 6) * 0.03 - Math.abs(carve) * 0.12
      rider.body.rotation.x = 0.12 + Math.abs(carve) * 0.1
    }

    // ---------- snow spray from the board ----------
    if (state.phase !== 'crashed' && speed > 4) {
      const carveAbs = Math.abs(state.heading / CONFIG.steerMaxAngle)
      const count = 1 + Math.floor(carveAbs * 4) + (speed > 30 ? 1 : 0)
      for (let i = 0; i < count; i++) {
        const side = Math.sign(state.heading) || (Math.random() < 0.5 ? -1 : 1)
        world.spray.spawn(
          state.riderX - Math.sin(state.heading) * 0.6 + (Math.random() - 0.5) * 0.5,
          riderGroundY + 0.1,
          0.9 + Math.random() * 0.4,
          -side * (1 + carveAbs * 6) * (0.6 + Math.random() * 0.8),
          1.2 + carveAbs * 3.5 + Math.random() * 1.5,
          2 + Math.random() * 2,
          0.5 + carveAbs * 0.9 + Math.random() * 0.4,
          0.35 + Math.random() * 0.3,
        )
      }
      // carve swoosh, throttled, louder with carve
      state.carveSfxT -= dt
      if (carveAbs > 0.55 && state.carveSfxT <= 0) {
        state.carveSfxT = 0.55
        audio.playSfx('carve', { volume: 0.25 + carveAbs * 0.35, rate: 0.9 + Math.random() * 0.25 })
      }
    }
    world.spray.update(dt, scroll, groundAt)
    world.trees.sync()

    // ---------- camera: follows the rider AND the rugged terrain ----------
    // Anchor height on the snow behind the rider; aim at the snow ahead —
    // the camera pitches over crests and into dips with the terrain itself.
    const carve = state.heading / CONFIG.steerMaxAngle
    const camGroundY = groundAt(state.riderX, CONFIG.camBack)
    const aheadGroundY = groundAt(state.riderX, -CONFIG.camLookAhead)
    localToWorld(
      tmpA,
      state.riderX + carve * CONFIG.camPanFactor,
      Math.max(camGroundY, riderGroundY - 0.5) + CONFIG.camUp,
      CONFIG.camBack,
    )
    localToWorld(
      tmpB,
      state.riderX + carve * CONFIG.camPanFactor * 1.4,
      aheadGroundY + 1.4,
      -CONFIG.camLookAhead,
    )
    if (!camInit) {
      camInit = true
      camPos.copy(tmpA)
      camLook.copy(tmpB)
    } else {
      const k = 1 - Math.pow(0.001, dt / (4.2 / CONFIG.camLerp))
      camPos.lerp(tmpA, Math.min(1, k))
      camLook.lerp(tmpB, Math.min(1, k * 1.3))
    }
    camera.position.copy(camPos)
    // trauma shake applied AFTER follow logic, never accumulated
    const shake = state.trauma * state.trauma * 0.9
    camera.position.x += (Math.random() - 0.5) * shake
    camera.position.y += (Math.random() - 0.5) * shake
    camera.lookAt(camLook)

    // throttled HUD sync (~8/s)
    state.uiT += dt
    if (state.uiT > 0.12) {
      state.uiT = 0
      pushUi()
    }
  }

  // ---------- render loop + resize ----------
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (w === 0 || h === 0) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  let last = performance.now()
  renderer.setAnimationLoop((now: number) => {
    const dt = Math.min((now - last) / 1000, 1 / 30)
    last = now
    update(dt)
    renderer.render(scene, camera)
  })

  resetTrees(true)
  pushUi(true)

  return {
    dispose() {
      renderer.setAnimationLoop(null)
      ro.disconnect()
      audio.stopLoop('wind')
      for (const d of world.disposables) d.dispose()
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (mesh.isMesh) {
          mesh.geometry?.dispose()
          const m = mesh.material as THREE.Material | THREE.Material[]
          if (Array.isArray(m)) m.forEach((x) => x.dispose())
          else m?.dispose()
        }
      })
      renderer.dispose()
    },
    togglePause() {
      if (state.phase !== 'riding') return
      state.paused = !state.paused
      pushUi(true)
    },
    restart() {
      startRun()
    },
    setJoystick(x: number) {
      state.joyX = Math.max(-1, Math.min(1, x))
    },
  }
}
