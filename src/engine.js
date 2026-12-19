/**
 * Browser-side Sculta evaluation: load the WASM engine once, evaluate a
 * source string, and assemble the per-part GLBs into one scene.
 */
import { loadSculta } from 'sculta-3d/edge'
import { mergePartGlbs, parseGlb, materialSummary } from '../lib/glb.js'

const DEFINE_RE = /^([A-Za-z_][\w]*)\s*=/gm

let enginePromise = null
let engineWasmUrl = ''

/**
 * Load (or reuse) the Sculta engine from the Host-served WASM.
 * @param {string} wasmUrl - same-origin URL to /api/wasm.
 * @param {(bytes:number)=>void} [onProgress]
 * @returns {Promise<any>}
 */
export async function getEngine(wasmUrl, onProgress) {
  if (enginePromise && engineWasmUrl === wasmUrl) return enginePromise
  engineWasmUrl = wasmUrl
  const promise = (async () => {
    const response = await fetch(wasmUrl, { cache: 'force-cache' })
    if (!response.ok) throw new Error(`WASM request failed: HTTP ${response.status}`)
    const total = Number(response.headers.get('content-length') || 0)
    let bytes
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader()
      const chunks = []
      let received = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        received += value.byteLength
        if (onProgress && total > 0) onProgress(Math.min(1, received / total))
      }
      bytes = new Uint8Array(received)
      let offset = 0
      for (const chunk of chunks) {
        bytes.set(chunk, offset)
        offset += chunk.byteLength
      }
    } else {
      bytes = new Uint8Array(await response.arrayBuffer())
      if (onProgress) onProgress(1)
    }
    return loadSculta(bytes)
  })()
  enginePromise = promise
  promise.catch(() => {
    if (enginePromise === promise) {
      enginePromise = null
      engineWasmUrl = ''
    }
  })
  return promise
}

/** Drop the cached engine (after a load failure or on explicit retry). */
export function resetEngine() {
  enginePromise = null
  engineWasmUrl = ''
}

/**
 * Extract model-level metadata from source text without evaluating it: which
 * names are parts (order of first definition) and each part's material swatch,
 * parsed from the `mat("name", color=(r,g,b))` calls in its slice.
 */
export function parseModel(source) {
  const names = []
  const ranges = []
  const matches = [...String(source || '').matchAll(DEFINE_RE)]
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]
    const name = match[1]
    const start = match.index
    const end = i + 1 < matches.length ? matches[i + 1].index : source.length
    if (!names.includes(name)) {
      names.push(name)
      ranges.push({ name, start, end })
    } else {
      const existing = ranges.find((item) => item.name === name)
      if (existing) existing.end = end
    }
  }
  const parts = {}
  const colors = {}
  for (const range of ranges) {
    const slice = source.slice(range.start, range.end)
    const material = /mat\(\s*"([^"]+)"[^)]*?color\s*=\s*\(([^)]*)\)/.exec(slice)
    if (material) {
      const [r, g, b] = material[2].split(',').map((value) => Number(value.trim()))
      if ([r, g, b].every((value) => Number.isFinite(value))) {
        parts[range.name] = { material: material[1] }
        colors[range.name] = `rgb(${Math.round(Math.min(1, Math.max(0, r)) * 255)}, ${Math.round(Math.min(1, Math.max(0, g)) * 255)}, ${Math.round(Math.min(1, Math.max(0, b)) * 255)})`
      }
    }
  }
  return { order: names, ranges, parts, colors }
}

/**
 * Evaluate source and build the renderable scene.
 * @param {any} engine - ScultaEngine.
 * @param {string} source - Sculta source text.
 * @returns {Promise<{order:string[], parts:Record<string, any>, colors:Record<string,string>, glb:Uint8Array, summary:Record<string, any>, warnings:string[], ms:number}>}
 */
export async function compileModel(engine, source) {
  const started = performance.now()
  const parsed = parseModel(source)
  const session = engine.createSession()
  try {
    const observation = session.eval(source, { strict: true, unit: 'cm' })
    if (!observation?.ok) throw new Error('Sculta rejected the model')
    const order = []
    const seen = new Set()
    for (const name of parsed.order) {
      if (!seen.has(name) && observation.parts && observation.parts[name]) {
        seen.add(name)
        order.push(name)
      }
    }
    for (const name of Object.keys(observation.parts || {})) {
      if (!seen.has(name)) {
        seen.add(name)
        order.push(name)
      }
    }
    if (order.length === 0) {
      throw new Error('model has no named parts (define parts like `shade = cone(...)`)')
    }
    const glbs = []
    for (const name of order) {
      try {
        const bytes = session.exportBytes('glb', { part: name })
        if (bytes && bytes.byteLength > 0) glbs.push({ name, glb: bytes })
      } catch (error) {
        // Group/helper definitions that are not directly exportable are skipped.
        if (!/part|mesh|unknown|export/i.test(String(error?.message || error))) throw error
      }
    }
    if (glbs.length === 0) throw new Error('no exportable parts found in this model')
    const merged = mergePartGlbs(glbs)
    let summary = {}
    try {
      summary = materialSummary(parseGlb(merged).json)
    } catch {}
    // Merge per-part invariant stats with material/colour info.
    const parts = {}
    for (const name of order) {
      const info = observation.parts[name] || {}
      const materialInfo = summary[name] || {}
      parts[name] = {
        material: materialInfo.name || parsed.parts[name]?.material || '',
        color: parsed.colors[name] || '#c9ccd3',
        size: info.size || [0, 0, 0],
        volume: info.volume,
        surfaceArea: info.surface_area,
        tris: info.tris,
        verts: info.verts,
        faces: info.faces,
        watertight: info.watertight === true,
        components: info.components,
        nonManifoldEdges: info.non_manifold_edges,
        boundaryEdges: info.boundary_edges,
        bboxMin: info.bbox_min,
        bboxMax: info.bbox_max,
        tags: info.tags || {},
      }
    }
    // Keep only parts that actually made it into the merged scene.
    const present = new Set(parseGlb(merged).json.nodes.map((node) => node.name))
    const order2 = order.filter((name) => present.has(name))
    return {
      order: order2,
      parts,
      colors: parsed.colors,
      glb: merged,
      summary,
      warnings: observation.warnings || [],
      ms: Math.round(performance.now() - started),
    }
  } finally {
    try {
      session.free()
    } catch {}
  }
}

/** Extract a human-friendly line from a Sculta/engine error message. */
export function errorSummary(error) {
  const raw = String(error?.message || error || 'Unknown error')
  return raw.replace(/^Error:\s*/i, '').trim()
}

/** Locate the first `line N` token in an engine error, if present. */
export function errorLine(error) {
  const raw = String(error?.message || error || '')
  const match = /\bline\s+(\d+)\b/i.exec(raw)
  return match ? Number(match[1]) : null
}
