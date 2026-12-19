/**
 * GLB scene assembly for Sculta part exports.
 *
 * The Sculta WASM/CLI scene GLB export (v0.4.7) links every node to mesh 0, so
 * only the first part survives. Per-part exports (`exportBytes('glb', {part})`)
 * are correct and carry world-space geometry, so the workbench assembles the
 * scene itself: one node + mesh per part, sharing the JSON chunk's materials.
 *
 * Pure Uint8Array/DataView so the Host route and the browser bundle share it.
 * No Node.js or DOM imports.
 */

const GLB_MAGIC = 0x46546c67 // "glTF"
const CHUNK_JSON = 0x4e4f534a // "JSON"
const CHUNK_BIN = 0x004e4942 // "BIN\0"

const textDecoder = new TextDecoder('utf-8')
const textEncoder = new TextEncoder()

/**
 * @param {Uint8Array|ArrayBuffer} input
 * @returns {{version:number, json:any, bin:Uint8Array}}
 */
export function parseGlb(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.byteLength < 12 || view.getUint32(0, true) !== GLB_MAGIC) {
    throw new Error('not a GLB file (bad magic)')
  }
  const version = view.getUint32(4, true)
  let offset = 12
  let json = null
  let bin = null
  while (offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true)
    const type = view.getUint32(offset + 4, true)
    const start = offset + 8
    const chunk = bytes.subarray(start, start + length)
    if (type === CHUNK_JSON) json = JSON.parse(textDecoder.decode(chunk))
    else if (type === CHUNK_BIN) bin = chunk
    offset = start + length
  }
  if (json === null) throw new Error('GLB has no JSON chunk')
  if (bin === null) bin = new Uint8Array(0)
  return { version, json, bin }
}

/**
 * Merge per-part GLBs into one scene.
 * @param {{name:string, glb:Uint8Array|ArrayBuffer}[]} parts - in the order parts should be listed
 * @returns {Uint8Array} the merged scene GLB
 */
export function mergePartGlbs(parts) {
  if (!Array.isArray(parts) || parts.length === 0) throw new Error('mergePartGlbs: no parts')
  const parsed = parts.map(({ name, glb }) => ({ name, ...parseGlb(glb) }))

  /** @type {any} */
  const out = {
    asset: { version: '2.0', generator: 'dsh-blender-workbench (Sculta part merge)' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }],
  }

  // Concatenate binary chunks with alignment and remap every index.
  const chunks = []
  let byteLength = 0
  const appendBin = (source) => {
    const pad = (4 - (byteLength % 4)) % 4
    if (pad > 0) {
      chunks.push(new Uint8Array(pad))
      byteLength += pad
    }
    const start = byteLength
    const copy = new Uint8Array(source.byteLength)
    copy.set(source)
    chunks.push(copy)
    byteLength += copy.byteLength
    return start
  }

  const seenMaterials = new Map()
  for (const part of parsed) {
    const source = part.json
    if (!source || !Array.isArray(source.meshes) || source.meshes.length !== 1) {
      throw new Error(`part "${part.name}": expected exactly one mesh in its GLB`)
    }

    const materialMap = new Map()
    const materials = Array.isArray(source.materials) ? source.materials : []
    materials.forEach((material, index) => {
      const key = JSON.stringify(material)
      let target = seenMaterials.get(key)
      if (target === undefined) {
        target = out.materials.length
        seenMaterials.set(key, target)
        out.materials.push(JSON.parse(JSON.stringify(material)))
      }
      materialMap.set(index, target)
    })

    const bufferViewMap = new Map()
    const bufferViews = Array.isArray(source.bufferViews) ? source.bufferViews : []
    bufferViews.forEach((view, index) => {
      const raw = part.bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)
      const byteOffset = appendBin(raw)
      bufferViewMap.set(index, out.bufferViews.length)
      const copy = JSON.parse(JSON.stringify(view))
      delete copy.byteOffset
      copy.buffer = 0
      copy.byteOffset = byteOffset
      out.bufferViews.push(copy)
    })

    const accessorMap = new Map()
    const accessors = Array.isArray(source.accessors) ? source.accessors : []
    accessors.forEach((accessor, index) => {
      const copy = JSON.parse(JSON.stringify(accessor))
      if (copy.bufferView !== undefined) copy.bufferView = bufferViewMap.get(copy.bufferView)
      accessorMap.set(index, out.accessors.length)
      out.accessors.push(copy)
    })

    const mesh = JSON.parse(JSON.stringify(source.meshes[0]))
    for (const primitive of mesh.primitives ?? []) {
      if (primitive.attributes) {
        for (const semantic of Object.keys(primitive.attributes)) {
          const mapped = accessorMap.get(primitive.attributes[semantic])
          if (mapped !== undefined) primitive.attributes[semantic] = mapped
        }
      }
      if (primitive.indices !== undefined) {
        const mapped = accessorMap.get(primitive.indices)
        if (mapped !== undefined) primitive.indices = mapped
      }
      if (primitive.material !== undefined) {
        const mapped = materialMap.get(primitive.material)
        if (mapped !== undefined) primitive.material = mapped
      }
      // Per-part exports use no morph targets or skins; keep the JSON honest.
      delete primitive.targets
    }
    delete mesh.weights
    delete mesh.extras
    delete mesh.extensions

    const meshIndex = out.meshes.length
    out.meshes.push(mesh)
    const nodeIndex = out.nodes.length
    out.nodes.push({ name: part.name, mesh: meshIndex })
    out.scenes[0].nodes.push(nodeIndex)
  }

  out.buffers[0].byteLength = byteLength

  // Assemble chunks: each must be 4-byte aligned.
  const binPadding = (4 - (byteLength % 4)) % 4
  const binLength = byteLength + binPadding
  const bin = new Uint8Array(binLength)
  let cursor = 0
  for (const chunk of chunks) {
    bin.set(chunk, cursor)
    cursor += chunk.byteLength
  }

  const jsonBytes = textEncoder.encode(JSON.stringify(out))
  const jsonPadding = (4 - (jsonBytes.byteLength % 4)) % 4
  const jsonLength = jsonBytes.byteLength + jsonPadding
  const jsonChunk = new Uint8Array(jsonLength)
  jsonChunk.set(jsonBytes, 0)
  jsonChunk.fill(0x20, jsonBytes.byteLength)

  const total = 12 + 8 + jsonLength + 8 + binLength
  const output = new Uint8Array(total)
  const outView = new DataView(output.buffer)
  outView.setUint32(0, GLB_MAGIC, true)
  outView.setUint32(4, 2, true)
  outView.setUint32(8, total, true)
  outView.setUint32(12, jsonLength, true)
  outView.setUint32(16, CHUNK_JSON, true)
  output.set(jsonChunk, 20)
  outView.setUint32(20 + jsonLength, binLength, true)
  outView.setUint32(24 + jsonLength, CHUNK_BIN, true)
  output.set(bin, 28 + jsonLength)
  return output
}

/**
 * Extract the material colour for each node of a merged GLB, so a part list can
 * show the right swatch even before the 3D scene loads.
 * @param {any} gltf - parsed glTF JSON
 * @returns {Record<string, {name?:string, color:number[], metallic:number, roughness:number}>}
 */
export function materialSummary(gltf) {
  /** @type {Record<string, any>} */
  const summary = {}
  for (const node of gltf.nodes ?? []) {
    if (typeof node.name !== 'string') continue
    const mesh = gltf.meshes?.[node.mesh]
    const material = gltf.materials?.[mesh?.primitives?.[0]?.material]
    if (!material) continue
    summary[node.name] = {
      name: material.name,
      color: material.pbrMetallicRoughness?.baseColorFactor?.slice(0, 3) ?? [0.8, 0.8, 0.8],
      metallic: material.pbrMetallicRoughness?.metallicFactor ?? 1,
      roughness: material.pbrMetallicRoughness?.roughnessFactor ?? 1,
    }
  }
  return summary
}
