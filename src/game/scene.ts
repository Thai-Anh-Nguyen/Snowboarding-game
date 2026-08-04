// ── scene.ts — world construction: terrain, trees, cabins, mountains, rider ──
// Builds every scene object ONCE; game.ts mutates transforms per frame.
// Generated textures load progressively: materials start with palette colors
// and pick up their texture map when it arrives (failure = colored fallback).

import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CONFIG, SLOPE_ANGLE } from './config'
import { TerrainStrip } from './terrain'
import { ASSETS } from '../assets'

// ---------- progressive texture loader ----------
const loader = new THREE.TextureLoader()

function loadTexInto(
  materials: THREE.MeshStandardMaterial[],
  url: string | undefined,
  repeatX: number,
  repeatY: number,
  keep: THREE.Texture[],
): void {
  if (!url) return
  loader.load(url, (tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeatX, repeatY)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    keep.push(tex)
    for (const m of materials) {
      m.map = tex
      m.color.set('#ffffff') // let the texture carry the color
      m.needsUpdate = true
    }
  })
}

// ---------- fallback snow canvas (until/if the generated map loads) ----------
export function makeSnowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = CONFIG.snow
  g.fillRect(0, 0, 256, 256)
  for (let x = 0; x < 256; x += 10) {
    g.fillStyle = 'rgba(150, 182, 220, 0.4)'
    g.fillRect(x, 0, 4, 256)
    g.fillStyle = 'rgba(255, 255, 255, 0.7)'
    g.fillRect(x + 4, 0, 2, 256)
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.55)' : 'rgba(170,200,230,0.35)'
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// ---------- instanced pine tree field ----------
export type TreeData = {
  kind: 'obstacle' | 'edge'
  x: number
  y: number
  z: number
  s: number
  active: boolean
  missed: boolean // near-miss whoosh already fired for this pass
}

export class TreeField {
  readonly trees: TreeData[] = []
  private trunks: THREE.InstancedMesh
  private foliage: THREE.InstancedMesh
  private caps: THREE.InstancedMesh
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private v = new THREE.Vector3()
  private sc = new THREE.Vector3()

  constructor(
    parent: THREE.Object3D,
    count: number,
    mats: { trunk: THREE.MeshStandardMaterial; foliage: THREE.MeshStandardMaterial; cap: THREE.MeshStandardMaterial },
  ) {
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 0.9, 6)
    // layered foliage: single cone geometry per tier keeps 3 draw calls total
    const foliageGeo = new THREE.ConeGeometry(1.15, 2.6, 8)
    const capGeo = new THREE.ConeGeometry(0.78, 1.05, 8)
    this.trunks = new THREE.InstancedMesh(trunkGeo, mats.trunk, count)
    this.foliage = new THREE.InstancedMesh(foliageGeo, mats.foliage, count)
    this.caps = new THREE.InstancedMesh(capGeo, mats.cap, count)
    for (const mesh of [this.trunks, this.foliage, this.caps]) {
      mesh.castShadow = true
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      parent.add(mesh)
    }
    for (let i = 0; i < count; i++) {
      this.trees.push({ kind: 'obstacle', x: 0, y: 0, z: 40, s: 1, active: false, missed: false })
    }
    this.sync()
  }

  sync(): void {
    this.q.identity()
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i]
      const s = t.active ? t.s : 0.0001
      const y = t.active ? t.y - 0.15 : -500 // roots slightly buried in snow
      this.sc.set(s, s, s)
      this.v.set(t.x, y + 0.45 * s, t.z)
      this.m.compose(this.v, this.q, this.sc)
      this.trunks.setMatrixAt(i, this.m)
      this.v.set(t.x, y + 2.0 * s, t.z)
      this.m.compose(this.v, this.q, this.sc)
      this.foliage.setMatrixAt(i, this.m)
      this.v.set(t.x, y + 2.75 * s, t.z)
      this.m.compose(this.v, this.q, this.sc)
      this.caps.setMatrixAt(i, this.m)
    }
    this.trunks.instanceMatrix.needsUpdate = true
    this.foliage.instanceMatrix.needsUpdate = true
    this.caps.instanceMatrix.needsUpdate = true
  }
}

// ---------- cabin (cozy chalet, textured log walls + snow roof) ----------
export function buildCabin(mats: {
  wood: THREE.MeshStandardMaterial
  woodDark: THREE.MeshStandardMaterial
  roofSnow: THREE.MeshStandardMaterial
  glow: THREE.MeshStandardMaterial
}): THREE.Group {
  const g = new THREE.Group()

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.1, 3.0), mats.wood)
  base.position.y = 1.05
  base.castShadow = true
  g.add(base)

  // gabled roof: two angled slabs + snow blanket on top
  const slabGeo = new THREE.BoxGeometry(4.4, 0.16, 1.95)
  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(slabGeo, mats.woodDark)
    slab.position.set(0, 2.62, side * 0.78)
    slab.rotation.x = -side * 0.62
    slab.castShadow = true
    g.add(slab)
    const snow = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.22, 2.0), mats.roofSnow)
    snow.position.set(0, 2.78, side * 0.82)
    snow.rotation.x = -side * 0.62
    snow.castShadow = true
    g.add(snow)
  }
  // gable infill
  const gable = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 3.6, 3, 1), mats.wood)
  gable.rotation.z = Math.PI / 2
  gable.rotation.y = Math.PI / 2
  gable.scale.set(0.62, 1, 1)
  gable.position.y = 2.35
  g.add(gable)

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.42), mats.woodDark)
  chimney.position.set(1.1, 3.0, 0.4)
  g.add(chimney)
  const chimneySnow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.5), mats.roofSnow)
  chimneySnow.position.set(1.1, 3.58, 0.4)
  g.add(chimneySnow)

  // warm windows on the uphill face (toward the camera)
  for (const wx of [-1.0, 1.0]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.08), mats.glow)
    win.position.set(wx, 1.25, 1.53)
    g.add(win)
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.25, 0.08), mats.woodDark)
  door.position.set(0, 0.62, 1.53)
  g.add(door)
  return g
}

// ---------- distant mountain: displaced cone with rock + snow textures ----------
function hashNoise(a: number, b: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return s - Math.floor(s) // 0..1
}

function displace(geo: THREE.ConeGeometry, amount: number, seed: number): void {
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const r = Math.sqrt(x * x + z * z)
    if (r < 0.001) continue // keep the summit sharp
    const a = Math.atan2(z, x)
    const n =
      (hashNoise(Math.round(a * 4) + seed, Math.round(y * 0.15)) - 0.5) * 0.5 +
      Math.sin(a * 5 + seed) * 0.22 +
      Math.sin(a * 11 + y * 0.09 + seed * 2) * 0.12
    const k = 1 + n * amount
    pos.setX(i, x * k)
    pos.setZ(i, z * k)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
}

function buildMountain(
  h: number,
  r: number,
  seed: number,
  rockMat: THREE.MeshStandardMaterial,
  snowMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group()
  const rockGeo = new THREE.ConeGeometry(r, h, 26, 6)
  displace(rockGeo, 0.42, seed)
  const rock = new THREE.Mesh(rockGeo, rockMat)
  rock.position.y = h / 2
  g.add(rock)

  const capGeo = new THREE.ConeGeometry(r * 0.46, h * 0.46, 26, 4)
  displace(capGeo, 0.34, seed)
  const cap = new THREE.Mesh(capGeo, snowMat)
  cap.position.y = h - (h * 0.46) / 2 + 0.4
  cap.scale.setScalar(1.03) // shell just over the rock so it never z-fights
  g.add(cap)
  return g
}

// ---------- rider (primitive chibi-bunny fallback rig; GLB mounts into `body`) ----------
export type Rider = {
  group: THREE.Group   // position + yaw + terrain pitch
  lean: THREE.Group    // carve roll / crash topple
  body: THREE.Group    // crouch bob
  board: THREE.Mesh
}

export function buildRider(): Rider {
  const group = new THREE.Group()
  const lean = new THREE.Group()
  const body = new THREE.Group()
  group.add(lean)
  lean.add(body)

  const fur = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 })
  const pink = new THREE.MeshStandardMaterial({ color: '#f6a8b8', roughness: 0.6 })
  const blue = new THREE.MeshStandardMaterial({ color: CONFIG.boardColor, roughness: 0.6 })
  const dark = new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.4 })

  const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 1.9, 4, 8), blue)
  board.rotation.x = Math.PI / 2
  board.scale.set(1, 1, 0.22)
  board.position.y = 0.08
  board.castShadow = true
  lean.add(board)

  // chubby round body
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), fur)
  belly.scale.set(1, 1.15, 0.95)
  belly.position.y = 0.68
  belly.castShadow = true
  body.add(belly)

  // round head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 12), fur)
  head.position.y = 1.42
  head.castShadow = true
  body.add(head)

  // long upright ears with pink inner
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.55, 4, 8), fur)
    ear.position.set(side * 0.18, 2.08, 0)
    ear.rotation.z = side * 0.12
    ear.castShadow = true
    body.add(ear)
    const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.4, 3, 6), pink)
    inner.position.set(side * 0.18, 2.08, -0.07)
    inner.rotation.z = side * 0.12
    body.add(inner)
  }

  // dot eyes + tiny nose (front = -z, facing downhill)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), dark)
    eye.position.set(side * 0.16, 1.48, -0.4)
    body.add(eye)
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), pink)
  nose.position.set(0, 1.38, -0.43)
  body.add(nose)

  // stubby arms out for balance
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 3, 6), fur)
    arm.position.set(side * 0.58, 0.95, 0)
    arm.rotation.z = side * 1.25
    body.add(arm)
  }

  // stubby feet on the board
  for (const lz of [-0.34, 0.34]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), fur)
    foot.scale.set(1, 0.7, 1.3)
    foot.position.set(0, 0.2, lz)
    body.add(foot)
  }

  // fluffy tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), fur)
  tail.position.set(0, 0.62, 0.5)
  body.add(tail)

  return { group, lean, body, board }
}

// Swap the primitive rider for the generated GLB once it loads; the
// primitive stays as the fallback if loading fails (never a blank rider).
export async function upgradeRider(rider: Rider, url: string): Promise<void> {
  const gltf = await new GLTFLoader().loadAsync(url)
  const model = gltf.scene
  const box = new THREE.Box3().setFromObject(model)
  const size = box.getSize(new THREE.Vector3())
  const height = Math.max(size.y, 0.001)
  model.scale.multiplyScalar(2.3 / height)   // bunny ~2.3 units tall (ears included)
  box.setFromObject(model)
  model.position.y -= box.min.y              // board on the snow
  const center = box.getCenter(new THREE.Vector3())
  model.position.x -= center.x
  model.position.z -= center.z
  model.rotation.y = Math.PI                 // face downhill (-z)
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh) {
      mesh.castShadow = true
      mesh.receiveShadow = false
    }
  })
  // hide primitive parts (kept for disposal + fallback); add the model into
  // `body` so it inherits the crouch bob and carve tilt
  for (const child of [...rider.body.children]) child.visible = false
  rider.board.visible = false
  rider.body.add(model)
}

// ---------- snow spray particle pool (InstancedMesh) ----------
type Puff = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; maxLife: number; size: number }

export class SnowSpray {
  private mesh: THREE.InstancedMesh
  private pool: Puff[] = []
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private v = new THREE.Vector3()
  private sc = new THREE.Vector3()
  private cursor = 0

  constructor(parent: THREE.Object3D, max: number) {
    const geo = new THREE.IcosahedronGeometry(0.14, 0)
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
    this.mesh = new THREE.InstancedMesh(geo, mat, max)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    parent.add(this.mesh)
    for (let i = 0; i < max; i++) {
      this.pool.push({ x: 0, y: -500, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 1 })
    }
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): void {
    const p = this.pool[this.cursor]
    this.cursor = (this.cursor + 1) % this.pool.length
    p.x = x; p.y = y; p.z = z
    p.vx = vx; p.vy = vy; p.vz = vz
    p.life = life; p.maxLife = life; p.size = size
  }

  // groundAt(x, z) samples the rugged terrain so puffs settle ON the snow
  update(dt: number, scroll: number, groundAt: (x: number, z: number) => number): void {
    this.q.identity()
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i]
      if (p.life > 0) {
        p.life -= dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt + scroll // snow stays on the slope: scrolls with the world
        p.vy -= 14 * dt
        const gy = groundAt(p.x, p.z) + 0.06
        if (p.y < gy) { p.y = gy; p.vy = 0; p.vx *= 0.9; p.vz *= 0.9 }
      }
      const k = p.life > 0 ? (p.life / p.maxLife) * p.size : 0.0001
      this.sc.set(k, k, k)
      this.v.set(p.x, p.life > 0 ? p.y : -500, p.z)
      this.m.compose(this.v, this.q, this.sc)
      this.mesh.setMatrixAt(i, this.m)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

// ---------- world assembly ----------
export type World = {
  group: THREE.Group
  terrain: TerrainStrip
  trees: TreeField
  cabins: THREE.Group[]      // recycling roadside/village cabins
  rider: Rider
  spray: SnowSpray
  disposables: { dispose(): void }[]
}

export function buildWorld(scene: THREE.Scene, treeCount: number): World {
  const group = new THREE.Group()
  group.rotation.x = -SLOPE_ANGLE
  scene.add(group)

  const keepTex: THREE.Texture[] = []

  // ---- materials (palette fallback → generated texture when loaded) ----
  const fallbackSnow = makeSnowTexture()
  fallbackSnow.repeat.set(34, 22)
  const snowGround = new THREE.MeshStandardMaterial({ map: fallbackSnow, roughness: 0.92 })
  const roofSnow = new THREE.MeshStandardMaterial({ color: CONFIG.cabinRoof, roughness: 0.7 })
  const mountainSnow = new THREE.MeshStandardMaterial({ color: CONFIG.mountainSnow, roughness: 0.75, flatShading: false })
  const treeCap = new THREE.MeshStandardMaterial({ color: CONFIG.pineSnow, roughness: 0.7 })

  const wood = new THREE.MeshStandardMaterial({ color: CONFIG.cabinWall, roughness: 0.85 })
  const woodDark = new THREE.MeshStandardMaterial({ color: CONFIG.cabinDark, roughness: 0.9 })
  const trunk = new THREE.MeshStandardMaterial({ color: CONFIG.trunkBrown, roughness: 0.9 })

  const foliage = new THREE.MeshStandardMaterial({ color: CONFIG.pineGreen, roughness: 0.85 })
  const rock = new THREE.MeshStandardMaterial({ color: CONFIG.mountainRock, roughness: 0.95 })
  const glow = new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffb545', emissiveIntensity: 0.9 })

  // progressive texture upgrades (shared maps, different repeats per family)
  loadTexInto([snowGround], ASSETS.tex_snowcap, 34, 22, keepTex)
  loadTexInto([roofSnow, mountainSnow, treeCap], ASSETS.tex_snowcap, 2, 2, keepTex)
  loadTexInto([wood], ASSETS.tex_wood, 1.6, 1.1, keepTex)
  loadTexInto([woodDark, trunk], ASSETS.tex_wood, 1, 1, keepTex)
  loadTexInto([foliage], ASSETS.tex_pine, 1.5, 1.2, keepTex)
  loadTexInto([rock], ASSETS.tex_rock, 3, 2, keepTex)

  // ---- rugged terrain strip ----
  const terrain = new TerrainStrip(group, snowGround)

  // ---- distant mountain range (beyond the terrain tiles, framed by fog) ----
  const peaks: [number, number, number, number][] = [
    [-160, -430, 130, 95], [-75, -455, 165, 115], [10, -470, 145, 100],
    [100, -450, 175, 120], [185, -430, 125, 90], [-230, -410, 100, 78], [250, -415, 108, 82],
  ]
  let seed = 1
  for (const [x, z, h, r] of peaks) {
    const m = buildMountain(h, r, seed++, rock, mountainSnow)
    m.position.set(x, -8, z)
    group.add(m)
  }

  // ---- recycling cabins (roadside + village passes) ----
  const cabins: THREE.Group[] = []
  for (let i = 0; i < 6; i++) {
    const c = buildCabin({ wood, woodDark, roofSnow, glow })
    c.position.set(0, -500, 0)
    group.add(c)
    cabins.push(c)
  }

  const trees = new TreeField(group, treeCount, { trunk, foliage, cap: treeCap })

  const rider = buildRider()
  group.add(rider.group)

  const spray = new SnowSpray(group, CONFIG.sprayMax)

  const disposables = [
    terrain,
    { dispose: () => fallbackSnow.dispose() },
    { dispose: () => keepTex.forEach((t) => t.dispose()) },
  ]

  return { group, terrain, trees, cabins, rider, spray, disposables }
}
