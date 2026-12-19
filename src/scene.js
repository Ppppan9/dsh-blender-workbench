/**
 * Three.js viewport for the workbench.
 *
 * Owns one WebGLRenderer + orbit camera + studio lighting and swaps the model
 * group when the source is re-evaluated. Picking is raycast-based; the caller
 * gets `onSelect(partName | null)` for clicks on the canvas and drives the
 * highlight back through `select(partName)`.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const DEG = Math.PI / 180
const FOV = 32
const OUTLINE_COLOR = 0xff5a00
const HULL_MATERIAL_NAME = 'bw-selection-outline'

/**
 * Inverted-hull outline material: inflate each vertex along its normal and
 * draw back faces only, so the part gets a clean accent rim around its whole
 * silhouette regardless of the material colour behind it.
 */
function makeHullMaterial(inflate) {
  const material = new THREE.MeshBasicMaterial({
    color: OUTLINE_COLOR,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    toneMapped: false,
  })
  material.name = HULL_MATERIAL_NAME
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uInflate = { value: inflate }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uInflate;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position + normalize(normal) * uInflate;`,
      )
  }
  material.customProgramCacheKey = () => `bw-hull-${inflate}`
  return material
}

const VIEWS = {
  iso: new THREE.Vector3(1, 0.72, 1).normalize(),
  front: new THREE.Vector3(0, 0.14, 1).normalize(),
  top: new THREE.Vector3(0, 1, 0.001).normalize(),
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3)
}

function disposeObject(root) {
  if (!root) return
  root.traverse((node) => {
    if (node.geometry && typeof node.geometry.dispose === 'function') node.geometry.dispose()
    const material = node.material
    if (!material) return
    if (Array.isArray(material)) material.forEach((item) => item.dispose())
    else if (typeof material.dispose === 'function') material.dispose()
  })
}

export class WorkbenchScene {
  /**
   * @param {HTMLElement} container - fills the canvas; must be laid out when constructed.
   * @param {{onSelect?: (part: string | null) => void}} [options]
   */
  constructor(container, options = {}) {
    this.container = container
    this.onSelect = options.onSelect || (() => {})
    this.parts = new Map()
    this.pickables = []
    this.selected = null
    this.viewMode = 'iso'
    this.disposed = false
    this.hasModel = false
    this.clock = { last: 0 }
    this.viewAnim = null
    this.hoverPoint = null
    this.pointer = { x: 0, y: 0, downX: 0, downY: 0, downT: 0, buttons: 0 }

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    // PCFSoftShadowMap was removed in three 0.187; PCFShadowMap keeps the soft
    // contact shadow without the runtime deprecation warning.
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.dom = this.renderer.domElement
    this.dom.className = 'bw-canvas'
    this.dom.setAttribute('aria-label', '3D model viewport')
    this.dom.style.display = 'block'
    this.dom.style.width = '100%'
    this.dom.style.height = '100%'
    this.dom.style.touchAction = 'none'
    this.dom.style.outline = 'none'
    container.appendChild(this.dom)

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 4000)
    this.camera.position.set(40, 34, 40)

    // Studio IBL: RoomEnvironment baked through PMREM, plus explicit key/rim
    // lights so the form reads on both light and dark UI themes.
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    this.pmrem.compileEquirectangularShader()
    const room = new RoomEnvironment()
    this.envMap = this.pmrem.fromScene(room, 0.04).texture
    room.traverse((node) => {
      if (node.geometry) node.geometry.dispose()
      if (node.material) node.material.dispose()
    })
    this.scene.environment = this.envMap
    this.scene.environmentIntensity = 0.85

    this.hemi = new THREE.HemisphereLight(0xfff6ea, 0x24262e, 0.55)
    this.scene.add(this.hemi)

    this.key = new THREE.DirectionalLight(0xfff1dd, 2.4)
    this.key.position.set(38, 52, 34)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    this.key.shadow.bias = -0.0008
    this.key.shadow.normalBias = 0.04
    this.key.shadow.radius = 3
    this.scene.add(this.key)
    this.scene.add(this.key.target)

    this.rim = new THREE.DirectionalLight(0xa9c2ff, 0.9)
    this.rim.position.set(-34, 22, -30)
    this.scene.add(this.rim)

    this.fill = new THREE.DirectionalLight(0xffe2c4, 0.5)
    this.fill.position.set(-12, 8, 44)
    this.scene.add(this.fill)

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShadowMaterial({ opacity: 0.22, color: 0x000000 }),
    )
    this.ground.rotation.x = -Math.PI / 2
    this.ground.receiveShadow = true
    this.scene.add(this.ground)

    this.root = new THREE.Group()
    this.scene.add(this.root)

    this.controls = new OrbitControls(this.camera, this.dom)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.085
    this.controls.rotateSpeed = 0.82
    this.controls.zoomSpeed = 0.9
    this.controls.panSpeed = 0.8
    this.controls.screenSpacePanning = true
    this.controls.minDistance = 0.4
    this.controls.maxDistance = 2000
    this.controls.maxPolarAngle = Math.PI * 0.497
    this.controls.target.set(0, 0, 0)
    this.controls.addEventListener('start', () => {
      this.viewAnim = null
      this.dom.style.cursor = 'grabbing'
    })
    this.controls.addEventListener('end', () => {
      if (!this.disposed) this.dom.style.cursor = 'grab'
    })

    this.raycaster = new THREE.Raycaster()
    this.box = new THREE.Box3()
    this.sphere = new THREE.Sphere()
    this._tmp = new THREE.Vector3()

    this.onPointerDown = this.onPointerDown.bind(this)
    this.onPointerMove = this.onPointerMove.bind(this)
    this.onPointerUp = this.onPointerUp.bind(this)
    this.onPointerLeave = this.onPointerLeave.bind(this)
    this.dom.addEventListener('pointerdown', this.onPointerDown)
    this.dom.addEventListener('pointermove', this.onPointerMove)
    this.dom.addEventListener('pointerup', this.onPointerUp)
    this.dom.addEventListener('pointercancel', this.onPointerUp)
    this.dom.addEventListener('pointerleave', this.onPointerLeave)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
    this.dom.style.cursor = 'grab'

    this.running = true
    this.tick = this.tick.bind(this)
    this.raf = requestAnimationFrame(this.tick)
  }

  resize() {
    if (this.disposed) return
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  // ── model ────────────────────────────────────────────────────────────────

  /**
   * Replace the visible model with a merged GLB. Keeps the user's orbit
   * relative to the model when `keepView` is true (source edits rarely change
   * the bounding box much); otherwise refits the camera.
   * @param {Uint8Array} bytes - merged scene GLB.
   * @param {{keepView?: boolean, selected?: string | null, view?: string}} [options]
   * @returns {Promise<void>}
   */
  async setModel(bytes, options = {}) {
    const glb = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    const gltf = await new Promise((resolve, reject) => {
      new GLTFLoader().parse(glb, '', resolve, (error) => reject(error instanceof Error ? error : new Error(String(error?.message || error))))
    })
    if (this.disposed) {
      disposeObject(gltf.scene)
      return
    }

    const oldBox = this.hasModel ? this.box.clone() : null
    const oldOffset = this.camera.position.clone().sub(this.controls.target)

    // Clear the previous group. Dispose before clearing: traverse() can only
    // reach the children while they are still attached.
    this.select(null)
    for (const entry of this.parts.values()) this.disposeHull(entry)
    this.parts.clear()
    this.pickables = []
    disposeObject(this.root)
    this.root.clear()

    const partNames = new Set()
    gltf.scene.updateMatrixWorld(true)
    // Collect first: the loop below adds an outline mesh under every part, and
    // mutating the tree while traverse() walks it would recurse forever.
    const meshes = []
    gltf.scene.traverse((node) => {
      if (node.isMesh && !node.userData.outlineHull) meshes.push(node)
    })
    for (const node of meshes) {
      const part = node.name || node.userData?.name || 'part'
      node.userData.part = part
      node.castShadow = true
      node.receiveShadow = true
      node.frustumCulled = false
      // Clone so selection can tint one part without touching siblings that
      // share a material (the merged scene dedupes materials by name).
      const source = node.material
      const material = Array.isArray(source) ? source.map((item) => item.clone()) : source.clone()
      node.material = material
      const materials = Array.isArray(material) ? material : [material]
      for (const item of materials) {
        if (item.envMapIntensity !== undefined) item.envMapIntensity = 0.9
        item.userData = {
          ...(item.userData || {}),
          baseEmissive: item.emissive ? item.emissive.getHex() : 0x000000,
          baseEmissiveIntensity: item.emissiveIntensity ?? 1,
        }
      }
      // Selection outline: inverted hull sized from the part's own extent so
      // thick and thin parts get a comparable rim.
      let hull = null
      try {
        node.geometry.computeBoundingBox()
        const size = node.geometry.boundingBox.getSize(new THREE.Vector3())
        const extent = Math.max(size.x, size.y, size.z, 0.2)
        hull = new THREE.Mesh(node.geometry, makeHullMaterial(extent * 0.028))
        hull.visible = false
        hull.renderOrder = 8
        hull.frustumCulled = false
        hull.userData.outlineHull = true
        node.add(hull)
      } catch {
        hull = null
      }
      this.parts.set(part, { mesh: node, materials, hull })
      this.pickables.push(node)
      partNames.add(part)
    }

    this.root.add(gltf.scene)
    this.root.updateMatrixWorld(true)
    this.box.setFromObject(gltf.scene)
    this.hasModel = !this.box.isEmpty() && partNames.size > 0
    if (!this.hasModel) {
      this.ground.visible = false
      this.select(options.selected || null)
      return
    }

    this.sphere.setFromPoints([
      new THREE.Vector3(this.box.min.x, this.box.min.y, this.box.min.z),
      new THREE.Vector3(this.box.max.x, this.box.max.y, this.box.max.z),
    ])
    const center = this.box.getCenter(new THREE.Vector3())
    const radius = Math.max(this.sphere.radius, 0.5)

    // Ground plane + shadows track the model footprint.
    const span = Math.max(radius * 8, 20)
    this.ground.geometry.dispose()
    this.ground.geometry = new THREE.PlaneGeometry(span, span)
    this.ground.position.set(center.x, this.box.min.y - radius * 0.004 - 0.01, center.z)
    this.ground.visible = true

    // Shadows: frame the shadow camera on the model's bounding sphere.
    const lightDir = new THREE.Vector3(0.72, 1.05, 0.62).normalize()
    this.key.position.copy(center).addScaledVector(lightDir, radius * 4.2)
    this.key.target.position.copy(center)
    this.key.target.updateMatrixWorld()
    const shadowCam = this.key.shadow.camera
    shadowCam.left = -radius * 1.9
    shadowCam.right = radius * 1.9
    shadowCam.top = radius * 1.9
    shadowCam.bottom = -radius * 1.9
    shadowCam.near = Math.max(radius * 0.4, 0.1)
    shadowCam.far = radius * 12 + 10
    shadowCam.updateProjectionMatrix()
    this.rim.position.copy(center).add(new THREE.Vector3(-radius * 2.6, radius * 1.2, -radius * 2.4))
    this.fill.position.copy(center).add(new THREE.Vector3(-radius * 0.8, radius * 0.7, radius * 2.6))
    this.hemi.position.copy(center).add(new THREE.Vector3(0, radius * 2, 0))
    this.controls.minDistance = radius * 0.55
    this.controls.maxDistance = radius * 14

    const keep = options.keepView === true && oldBox !== null
    if (keep) {
      const oldRadius = Math.max(oldBox.getBoundingSphere(new THREE.Sphere()).radius, 0.5)
      const scale = Math.min(2.2, Math.max(0.45, radius / oldRadius))
      this.camera.position.copy(center).addScaledVector(oldOffset, scale)
      this.controls.target.copy(center)
      this.controls.update()
    } else {
      this.viewMode = options.view || 'iso'
      this.fitView(this.viewMode, { animate: false, center, radius })
    }
    if (this.selected) this.select(this.selected)
    else this.select(options.selected || null)
  }

  /**
   * Frame the model from a named direction.
   * @param {'iso'|'front'|'top'} mode
   * @param {{animate?: boolean, center?: THREE.Vector3, radius?: number}} [options]
   */
  fitView(mode, options = {}) {
    const dir = VIEWS[mode] || VIEWS.iso
    const center = options.center || this.box.getCenter(new THREE.Vector3())
    const radius = options.radius || Math.max(this.box.getBoundingSphere(new THREE.Sphere()).radius, 0.5)
    const distance = (radius / Math.sin((FOV * DEG) / 2)) * 1.12
    const target = new THREE.Vector3(center.x, center.y + radius * 0.02, center.z)
    const position = target.clone().addScaledVector(dir, distance)
    if (options.animate === false) {
      this.viewAnim = null
      this.camera.position.copy(position)
      this.controls.target.copy(target)
      this.camera.lookAt(target)
      this.controls.update()
      return
    }
    this.viewAnim = {
      fromPos: this.camera.position.clone(),
      toPos: position,
      fromTarget: this.controls.target.clone(),
      toTarget: target,
      start: performance.now(),
      duration: 420,
    }
  }

  setView(mode) {
    if (!this.hasModel) return
    this.viewMode = mode
    this.fitView(mode, { animate: true })
  }

  resetView() {
    if (!this.hasModel) return
    this.viewMode = 'iso'
    this.fitView('iso', { animate: true })
  }

  // ── selection ────────────────────────────────────────────────────────────

  /** Release the selection outline material; the mesh geometry is shared. */
  disposeHull(entry) {
    if (!entry?.hull) return
    try {
      entry.hull.parent?.remove(entry.hull)
      entry.hull.material?.dispose()
    } catch {}
    entry.hull = null
  }

  select(part) {
    const next = typeof part === 'string' && this.parts.has(part) ? part : null
    if (this.selected === next) {
      this.applySelection(next)
      return
    }
    this.selected = next
    this.applySelection(next)
  }

  applySelection(selected) {
    for (const [name, entry] of this.parts) {
      const active = name === selected
      if (entry.hull) entry.hull.visible = active
      for (const material of entry.materials) {
        if (!material.emissive) continue
        const base = material.userData || {}
        if (active) {
          // The outline carries the selection; leave the material untouched so
          // a graphite base stays graphite rather than turning lavender.
          material.emissive.setHex(base.baseEmissive ?? 0x000000)
          material.emissiveIntensity = base.baseEmissiveIntensity ?? 1
        } else {
          material.emissive.setHex(base.baseEmissive ?? 0x000000)
          material.emissiveIntensity = base.baseEmissiveIntensity ?? 1
        }
        material.needsUpdate = true
      }
    }
  }

  // ── pointer ──────────────────────────────────────────────────────────────

  partAt(clientX, clientY) {
    const rect = this.dom.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    const x = ((clientX - rect.left) / rect.width) * 2 - 1
    const y = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera)
    const hits = this.raycaster.intersectObjects(this.pickables, false)
    for (const hit of hits) {
      const part = hit.object?.userData?.part
      if (part && this.parts.has(part) && hit.object.visible) return part
    }
    return null
  }

  onPointerDown(event) {
    this.pointer = {
      x: event.clientX,
      y: event.clientY,
      downX: event.clientX,
      downY: event.clientY,
      downT: performance.now(),
      buttons: event.buttons,
    }
  }

  onPointerMove(event) {
    if (this.disposed || event.buttons !== 0) return
    const part = this.partAt(event.clientX, event.clientY)
    this.dom.style.cursor = part ? 'pointer' : 'grab'
  }

  onPointerUp(event) {
    if (this.disposed) return
    const { downX, downY, downT } = this.pointer
    this.pointer.buttons = 0
    const moved = Math.hypot(event.clientX - downX, event.clientY - downY)
    if (event.button !== 0 || moved > 6 || performance.now() - downT > 600) return
    const part = this.partAt(event.clientX, event.clientY)
    this.onSelect(part)
  }

  onPointerLeave() {
    if (this.disposed) return
    this.dom.style.cursor = 'grab'
  }

  // ── loop ─────────────────────────────────────────────────────────────────

  tick() {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.tick)
    const now = performance.now()
    if (this.viewAnim) {
      const anim = this.viewAnim
      const t = Math.min(1, (now - anim.start) / anim.duration)
      const k = easeOutCubic(t)
      this.camera.position.lerpVectors(anim.fromPos, anim.toPos, k)
      this.controls.target.lerpVectors(anim.fromTarget, anim.toTarget, k)
      this.camera.lookAt(this.controls.target)
      if (t >= 1) this.viewAnim = null
    }
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resizeObserver?.disconnect()
    this.dom.removeEventListener('pointerdown', this.onPointerDown)
    this.dom.removeEventListener('pointermove', this.onPointerMove)
    this.dom.removeEventListener('pointerup', this.onPointerUp)
    this.dom.removeEventListener('pointercancel', this.onPointerUp)
    this.dom.removeEventListener('pointerleave', this.onPointerLeave)
    try {
      this.controls.dispose()
    } catch {}
    try {
      this.select(null)
      for (const entry of this.parts.values()) this.disposeHull(entry)
      this.parts.clear()
      disposeObject(this.root)
      this.root.clear()
    } catch {}
    try {
      this.ground.geometry.dispose()
      this.ground.material.dispose()
    } catch {}
    try {
      this.envMap?.dispose?.()
      this.pmrem?.dispose?.()
    } catch {}
    try {
      this.renderer.dispose()
    } catch {}
    try {
      this.dom.remove()
    } catch {}
  }
}
