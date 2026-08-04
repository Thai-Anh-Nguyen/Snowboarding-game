// ── terrain.ts — rugged scrolling heightfield ──
// The slope is no longer flat: an analytic height function defines rolling
// crests and moguls, and three recycling mesh tiles carry it. Everything that
// sits on the snow (rider, trees, cabins, spray, camera) samples the SAME
// function, so nothing floats or sinks.
//
// Terrain coordinate `s` increases downhill (ahead of the rider). An object
// at local z (negative = ahead) when total scrolled distance is D sits at
// s = D - z. Tiles drift toward +z with the scroll, so a tile generated at
// spawn keeps its vertex heights valid for its whole life.

import * as THREE from 'three'
import { CONFIG } from './config'

// Layered sine noise — smooth rollers + moguls + a soft valley that cradles
// the piste (edges rise gently so the run reads as a groomed corridor).
export function terrainHeight(x: number, s: number): number {
  const v = Math.min(Math.abs(x), 30)
  return (
    2.6 * Math.sin(s * 0.045 + Math.sin(x * 0.028) * 1.3) +
    1.3 * Math.sin(s * 0.1 + x * 0.045 + 1.7) +
    0.55 * Math.sin(s * 0.21 - x * 0.085 + 0.6) +
    0.4 * Math.sin(x * 0.14 + s * 0.065) +
    v * v * 0.014
  )
}

// Downhill gradient dh/ds at (x, s) — drives rider/camera pitch.
export function terrainSlope(x: number, s: number): number {
  return (terrainHeight(x, s + 1.2) - terrainHeight(x, s - 1.2)) / 2.4
}

type Tile = {
  mesh: THREE.Mesh
  geo: THREE.PlaneGeometry
  sOrigin: number // terrain coord at the tile's local z = 0
}

export class TerrainStrip {
  private tiles: Tile[] = []
  private readonly len = CONFIG.tileLength
  private material: THREE.MeshStandardMaterial

  constructor(parent: THREE.Object3D, material: THREE.MeshStandardMaterial) {
    this.material = material
    // 3 tiles: centers at +20, -140, -300 → coverage z ≈ +100 … -380
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.PlaneGeometry(CONFIG.tileWidth, this.len, CONFIG.tileSegX, CONFIG.tileSegZ)
      geo.rotateX(-Math.PI / 2) // xz plane, +y up; length runs along z
      const mesh = new THREE.Mesh(geo, material)
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.position.z = 20 - i * this.len
      parent.add(mesh)
      const tile: Tile = { mesh, geo, sOrigin: 0 }
      this.tiles.push(tile)
      this.regenerate(tile, -mesh.position.z) // initial D = 0 → sOrigin = -zTile
    }
  }

  private regenerate(tile: Tile, sOrigin: number): void {
    tile.sOrigin = sOrigin
    const pos = tile.geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, terrainHeight(x, sOrigin - z))
    }
    pos.needsUpdate = true
    tile.geo.computeVertexNormals()
  }

  // Advance the strip by `scroll` units; recycle tiles that passed the camera.
  update(scroll: number, distance: number): void {
    for (const t of this.tiles) {
      t.mesh.position.z += scroll
      if (t.mesh.position.z - this.len / 2 > CONFIG.killZ + 60) {
        t.mesh.position.z -= this.tiles.length * this.len
        this.regenerate(t, distance - t.mesh.position.z)
      }
    }
  }

  dispose(): void {
    for (const t of this.tiles) t.geo.dispose()
  }
}
