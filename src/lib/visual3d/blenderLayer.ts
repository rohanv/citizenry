/**
 * CIT-6 v2 · Blender-baked Broad Green model inside Mapbox GL JS v3 (three.js custom layer).
 *
 * Geometry: Draco GLB tiles exported from Blender (Z-up, metres east/north of the manifest origin).
 * Textures: baked in Blender (Cycles), so we draw them unlit (MeshBasicMaterial). Ground + roofs
 * share one top-down render per 600 m tile; walls share one baked atlas page.
 * Trees: instanced in three.js from the same positions Blender used for its baked shadows.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import mapboxgl, { type CustomLayerInterface, type Map as GLMap } from 'mapbox-gl'

export const BLENDER_LAYER_ID = 'cg3d-blender'
const BASE = '/lab3d/v2'

export interface BlenderManifest {
  origin: [number, number]
  tiles: string[]
  pages: number
  trees: [number, number, number, number, number][]
  attribution: string
}

export interface BlenderLayerHandle {
  layer: CustomLayerInterface
  setNight: (night: boolean) => void
  /** Resolves when every tile and texture for the current mode has loaded. */
  ready: Promise<void>
  stats: () => { tiles: number; triangles: number; textures: number; trees: number }
}

let manifestPromise: Promise<BlenderManifest> | null = null
export function loadManifest(): Promise<BlenderManifest> {
  manifestPromise ??= fetch(`${BASE}/manifest.json`).then((r) => {
    if (!r.ok) throw new Error(`manifest ${r.status}`)
    return r.json() as Promise<BlenderManifest>
  })
  return manifestPromise
}

function treeGeometry(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const p = g.attributes.position as THREE.BufferAttribute
  let s = seed * 9301 + 49297
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  for (let i = 0; i < p.count; i++) {
    const k = 0.82 + rnd() * 0.36
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k * 0.92)
  }
  g.computeVertexNormals()
  return g
}

export function createBlenderLayer(map: GLMap, initialNight: boolean): BlenderLayerHandle {
  let renderer: THREE.WebGLRenderer | null = null
  const scene = new THREE.Scene()
  const camera = new THREE.Camera()
  const root = new THREE.Group()
  scene.add(root)
  const textures = new Map<string, THREE.Texture>()
  const materials = new Map<string, THREE.MeshBasicMaterial>()
  const texLoader = new THREE.TextureLoader()
  let night = initialNight
  let triangles = 0
  let tileCount = 0
  let treeCount = 0
  let originMerc: mapboxgl.MercatorCoordinate | null = null
  let scale = 1

  const hemi = new THREE.HemisphereLight(0xdfe8f2, 0x4a4a3a, 1.4)
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2)
  // Same direction as the Blender sun lamp (rotation 56°, 0, 125°): R·(0,0,1).
  sun.position.set(0.679, 0.476, 0.559)
  scene.add(hemi, sun)
  const treeMats: THREE.MeshLambertMaterial[] = []

  function tex(name: string): Promise<THREE.Texture> {
    const key = `${name}_${night ? 'night' : 'day'}`
    const hit = textures.get(key)
    if (hit) return Promise.resolve(hit)
    return new Promise((resolve, reject) => {
      texLoader.load(
        `${BASE}/${key}.jpg`,
        (t) => {
          t.flipY = false
          t.colorSpace = THREE.SRGBColorSpace
          t.anisotropy = renderer?.capabilities.getMaxAnisotropy() ?? 4
          t.generateMipmaps = true
          t.minFilter = THREE.LinearMipmapLinearFilter
          textures.set(key, t)
          resolve(t)
        },
        undefined,
        reject,
      )
    })
  }

  async function applyMode() {
    const jobs: Promise<void>[] = []
    for (const [name, mat] of materials) {
      jobs.push(
        tex(name).then((t) => {
          mat.map = t
          mat.needsUpdate = true
        }),
      )
    }
    for (const m of treeMats) m.color.set(night ? 0x24331f : 0x5c7442)
    hemi.intensity = night ? 0.25 : 1.4
    sun.intensity = night ? 0.15 : 2.2
    hemi.color.set(night ? 0x6a7ca0 : 0xdfe8f2)
    await Promise.all(jobs)
    map.triggerRepaint()
  }

  let resolveReady: () => void = () => undefined
  let rejectReady: (e: unknown) => void = () => undefined
  const ready = new Promise<void>((res, rej) => {
    resolveReady = res
    rejectReady = rej
  })

  async function load() {
    const manifest = await loadManifest()
    originMerc = mapboxgl.MercatorCoordinate.fromLngLat(manifest.origin, 0)
    scale = originMerc.meterInMercatorCoordinateUnits()
    const draco = new DRACOLoader().setDecoderPath('/draco/')
    const loader = new GLTFLoader().setDRACOLoader(draco)
    await Promise.all(
      manifest.tiles.map(async (id) => {
        const gltf = await loader.loadAsync(`${BASE}/glb/tile_${id}.glb`)
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh
          if (!mesh.isMesh) return
          const src = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.Material[]
          const next = src.map((m) => {
            const name = m.name // top_<tile> or walls_p<n>
            let mat = materials.get(name)
            if (!mat) {
              mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
              if (name.startsWith('top_')) {
                // Mapbox Standard still draws 2D building footprints at z=0 with 3D objects off; its
                // footprint data is richer than OSM here, so pull our baked ground forward to win the tie.
                mat.polygonOffset = true
                mat.polygonOffsetFactor = -4
                mat.polygonOffsetUnits = -16
              }
              mat.name = name
              materials.set(name, mat)
            }
            return mat
          })
          mesh.material = Array.isArray(mesh.material) ? next : next[0]!
          const idx = mesh.geometry.index
          triangles += (idx ? idx.count : mesh.geometry.attributes.position!.count) / 3
        })
        root.add(gltf.scene)
        tileCount++
        map.triggerRepaint()
      }),
    )
    // Trees: two instanced crown shapes + trunks.
    const crowns = [treeGeometry(1), treeGeometry(7)]
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 5)
    trunkGeo.rotateX(Math.PI / 2)
    trunkGeo.translate(0, 0, 0.5)
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4a3c30 })
    const groups: [number, number, number, number, number][][] = [[], []]
    for (const t of manifest.trees) groups[t[4] % 2]!.push(t)
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const c = new THREE.Color()
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, manifest.trees.length)
    let ti = 0
    groups.forEach((list, gi) => {
      const mat = new THREE.MeshLambertMaterial({ color: 0x5c7442 })
      treeMats.push(mat)
      const inst = new THREE.InstancedMesh(crowns[gi]!, mat, list.length)
      list.forEach(([x, y, h, r], i) => {
        const z0 = h - r * 0.9
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (x * 13.1 + y * 7.7) % (Math.PI * 2))
        m4.compose(new THREE.Vector3(x, y, z0), q, new THREE.Vector3(r, r, r))
        inst.setMatrixAt(i, m4)
        const v = ((x * 31 + y * 17) % 1000) / 1000
        c.setHSL(0.22 + v * 0.06, 0.32 + v * 0.12, 0.72 + v * 0.22)
        inst.setColorAt(i, c)
        m4.compose(new THREE.Vector3(x, y, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, z0))
        trunks.setMatrixAt(ti++, m4)
      })
      root.add(inst)
    })
    root.add(trunks)
    treeCount = manifest.trees.length
    await applyMode()
  }

  const layer: CustomLayerInterface = {
    id: BLENDER_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true })
      renderer.autoClear = false
      renderer.outputColorSpace = THREE.SRGBColorSpace
      load().then(resolveReady, rejectReady)
    },
    render(_gl, matrix) {
      if (!renderer || !originMerc) return
      const proj = new THREE.Matrix4().fromArray(matrix as number[])
      const model = new THREE.Matrix4()
        .makeTranslation(originMerc.x, originMerc.y, originMerc.z ?? 0)
        .scale(new THREE.Vector3(scale, -scale, scale))
      camera.projectionMatrix = proj.multiply(model)
      renderer.resetState()
      renderer.render(scene, camera)
    },
    onRemove() {
      for (const t of textures.values()) t.dispose()
      renderer?.dispose()
      renderer = null
    },
  }
  ;(layer as unknown as { slot: string }).slot = 'middle'

  return {
    layer,
    ready,
    setNight(n: boolean) {
      if (n === night) return
      night = n
      void applyMode()
    },
    stats: () => ({ tiles: tileCount, triangles: Math.round(triangles), textures: textures.size, trees: treeCount }),
  }
}

/** Hide Mapbox's own 3D buildings/trees and flatten terrain so the baked model sits cleanly. */
export function prepareMapForModel(map: GLMap) {
  try {
    map.setConfigProperty('basemap', 'show3dObjects', false)
  } catch {
    /* older style */
  }
  try {
    map.setTerrain(null)
  } catch {
    /* none */
  }
}

export function restoreMapAfterModel(map: GLMap) {
  try {
    if (map.getLayer(BLENDER_LAYER_ID)) map.removeLayer(BLENDER_LAYER_ID)
    map.setConfigProperty('basemap', 'show3dObjects', true)
  } catch {
    /* map gone */
  }
}
