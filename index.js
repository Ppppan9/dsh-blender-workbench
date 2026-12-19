/**
 * Blender Workbench · DeepSeek Harness plugin — Host half.
 *
 * Serves the workbench's same-origin routes under /blender-workbench:
 *   GET  /api/state?sessionId=      resolve the session workspace, seed + read model.sculta
 *   GET  /api/file?sessionId=       current model.sculta text + version (polled by the view)
 *   POST /api/file                  atomically save model.sculta
 *   POST /api/export                export GLB / .blend / STL / 3MF / OBJ / PNG into out/
 *   POST /api/reveal                reveal the last export in Finder
 *   POST /api/open-blender          open the exported .blend in Blender
 *   GET  /api/wasm                  the Sculta WASM engine for the browser
 *   GET  /api/export-file?name=     preview an exported PNG
 *
 * The browser does the live preview itself with the Sculta WASM engine; the
 * Host owns the on-disk source of truth, the default seed, and the heavy
 * native exports. No DSH core changes.
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { mergePartGlbs } from './lib/glb.js'

export const name = 'blender-workbench'
export const inject = ['webServer']

const BASE = '/blender-workbench'
const ROOT = fileURLToPath(new URL('.', import.meta.url))
const DEFAULT_MODEL = join(ROOT, 'default-model.sculta')
const WASM_FILE = join(ROOT, 'vendor', 'sculta.wasm')
const MODEL_DIR = 'blender-workbench'
const MODEL_FILE = 'model.sculta'
const OUT_DIR = 'out'
const MAX_SOURCE = 2 * 1024 * 1024
const MAX_GLB = 24 * 1024 * 1024
const EXPORT_FORMATS = ['glb', 'blend', 'stl', '3mf', 'obj', 'png']
const execFileAsync = promisify(execFile)

// ---------------------------------------------------------------------------
// Small HTTP helpers

function sendJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function notFound(res) {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
  res.end('not found')
}

/** Only same-origin JSON writes. The desktop shell strips Origin/Host, so a missing Origin is normal and accepted. */
function readJson(req, max = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (req.method !== 'POST') return reject(Object.assign(new Error('method not allowed'), { status: 405 }))
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
      return reject(Object.assign(new Error('expected application/json'), { status: 415 }))
    }
    const origin = req.headers.origin
    if (origin && /^https?:\/\//i.test(origin) && origin.replace(/^https?:\/\//i, '') !== req.headers.host) {
      return reject(Object.assign(new Error('cross-origin request refused'), { status: 403 }))
    }
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > max) {
        req.destroy()
        reject(Object.assign(new Error('payload too large'), { status: 413 }))
      } else {
        chunks.push(chunk)
      }
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch {
        reject(Object.assign(new Error('invalid JSON body'), { status: 400 }))
      }
    })
    req.on('error', reject)
  })
}

// ---------------------------------------------------------------------------
// Workspace / binaries

function binPaths() {
  const home = homedir()
  const sculta = process.env.SCULTA_BIN || join(home, '.local', 'bin', 'sculta')
  const scultaCandidates = [
    sculta,
    '/opt/homebrew/bin/sculta',
    '/usr/local/bin/sculta',
  ]
  const blenderCandidates = [
    process.env.BLENDER_BIN || '',
    '/Applications/Blender.app/Contents/MacOS/Blender',
    '/Applications/Blender.app/Contents/MacOS/blender',
    '/usr/bin/blender',
    '/opt/homebrew/bin/blender',
  ].filter(Boolean)
  return {
    sculta: scultaCandidates.find((candidate) => existsSync(candidate)) ?? null,
    blender: blenderCandidates.find((candidate) => existsSync(candidate)) ?? null,
  }
}

/**
 * Resolve the workspace root for a session: the sandbox workspace (same root
 * the file explorer uses), else the working directory service, else the stored
 * session header, else the default directory.
 */
async function resolveWorkspace(ctx, sessionId) {
  if (typeof sessionId === 'string' && sessionId !== '') {
    try {
      const scope = await ctx.get('workspaceFiles')?.scopeOf?.(sessionId)
      if (scope?.workspaceRoot) return scope.workspaceRoot
    } catch {}
    try {
      const live = ctx.get('sessions')?.get?.(sessionId)
      if (live !== undefined) {
        const cwd = ctx.get('workingDirectory')?.get?.(live) ?? live.header?.cwd
        if (typeof cwd === 'string' && cwd !== '') return cwd
      }
    } catch {}
    try {
      const stored = await ctx.get('sessionPersistence')?.stat?.(sessionId)
      const cwd = stored?.header?.cwd
      if (typeof cwd === 'string' && cwd !== '') return cwd
    } catch {}
  }
  try {
    const fallback = ctx.get('workingDirectory')?.defaultDirectory
    if (typeof fallback === 'string' && fallback !== '') return fallback
  } catch {}
  return process.cwd()
}

function modelPaths(workspaceRoot) {
  const dir = join(workspaceRoot, MODEL_DIR)
  return {
    dir,
    model: join(dir, MODEL_FILE),
    out: join(dir, OUT_DIR),
  }
}

function versionOf(path) {
  try {
    const stat = statSync(path)
    return `${stat.mtimeMs}:${stat.size}`
  } catch {
    return ''
  }
}

/** Read the workspace model; seed the bundled lamp on first visit. */
async function readModel(workspaceRoot) {
  const paths = modelPaths(workspaceRoot)
  mkdirSync(paths.dir, { recursive: true })
  mkdirSync(paths.out, { recursive: true })
  if (!existsSync(paths.model)) {
    const seed = readFileSync(DEFAULT_MODEL, 'utf8')
    writeFileSync(paths.model, seed, 'utf8')
  }
  const source = readFileSync(paths.model, 'utf8')
  return { paths, source, version: versionOf(paths.model) }
}

// ---------------------------------------------------------------------------
// Exports

function run(file, args, timeout = 180000) {
  return execFileAsync(file, args, { timeout, maxBuffer: 16 * 1024 * 1024 })
}

async function exportGlb(ctx, source, outPath) {
  // Correct scene GLB: per-part export + merge (the CLI's scene GLB links every
  // node to mesh 0). Uses the bundled WASM through the Host's sculta-3d dependency.
  const { loadSculta } = await import('sculta-3d/edge')
  const wasm = readFileSync(WASM_FILE)
  const engine = await loadSculta(wasm)
  const session = engine.createSession()
  try {
    session.eval(source, { strict: true })
    const order = [...source.matchAll(/^([A-Za-z_][\w]*)\s*=/gm)].map((match) => match[1])
    const seen = new Set()
    const glbs = []
    for (const part of order) {
      if (seen.has(part)) continue
      seen.add(part)
      try {
        glbs.push({ name: part, glb: session.exportBytes('glb', { part }) })
      } catch (error) {
        // Groups or non-mesh definitions are not directly exportable parts.
        if (!/part|mesh|unknown/i.test(String(error?.message ?? error))) throw error
      }
    }
    if (glbs.length === 0) throw new Error('no exportable parts found in model.sculta')
    writeFileSync(outPath, mergePartGlbs(glbs))
    return { bytes: statSync(outPath).size }
  } finally {
    session.free()
  }
}

async function exportFile(ctx, workspaceRoot, source, format) {
  const bins = binPaths()
  const paths = modelPaths(workspaceRoot)
  mkdirSync(paths.out, { recursive: true })
  const outPath = join(paths.out, format === 'blend' ? 'model.blend' : `model.${format}`)
  const started = Date.now()
  let extra = {}

  if (format === 'glb') {
    const result = await exportGlb(ctx, source, outPath)
    extra = { bytes: result.bytes }
  } else {
    if (!bins.sculta) {
      throw Object.assign(new Error('sculta CLI not found (install sculta-3d or set SCULTA_BIN)'), { status: 503 })
    }
    if (format === 'png') {
      await run(bins.sculta, ['render', '--scene', '--view', 'iso', '--size', '1400', '--out', outPath, paths.model])
    } else {
      await run(bins.sculta, ['eval', '--scene', '--out', outPath, paths.model])
    }
    extra = { bytes: statSync(outPath).size }
  }
  return { format, path: outPath, rel: `${MODEL_DIR}/${OUT_DIR}/${basename(outPath)}`, bytes: extra.bytes, ms: Date.now() - started }
}

function revealPath(workspaceRoot, file) {
  const paths = modelPaths(workspaceRoot)
  // Fixed mapping: the client can only reveal files this plugin exported.
  const allowed = new Set(EXPORT_FORMATS.map((format) => join(paths.out, `model.${format}`)))
  const target = join(paths.out, String(file))
  if (!allowed.has(target)) return null
  return existsSync(target) ? target : null
}

// ---------------------------------------------------------------------------
// Plugin body

export function apply(ctx) {
  const register = (route) => {
    try {
      return ctx.webServer.register(route)
    } catch (error) {
      ctx.logger?.warn?.('blender-workbench: route %s not registered: %s', route.path, error?.message ?? error)
      return () => {}
    }
  }

  ctx.effect(() => register({
    kind: 'prefix',
    path: BASE,
    async handler(req, res) {
      const url = new URL(req.url || '/', 'http://x')
      const rest = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) || '/' : url.pathname
      const sessionId = url.searchParams.get('sessionId') || ''

      try {
        if (rest === '/api/wasm') {
          if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { ok: false, error: 'method not allowed' })
          const wasm = readFileSync(WASM_FILE)
          res.writeHead(200, {
            'content-type': 'application/wasm',
            'content-length': wasm.byteLength,
            'cache-control': 'public, max-age=3600',
          })
          if (req.method === 'HEAD') res.end()
          else res.end(wasm)
          return
        }

        if (rest === '/api/state' && (req.method === 'GET' || req.method === 'HEAD')) {
          const workspaceRoot = await resolveWorkspace(ctx, sessionId)
          const { paths, source, version } = await readModel(workspaceRoot)
          const bins = binPaths()
          return sendJson(res, 200, {
            ok: true,
            workspaceRoot,
            workspaceName: basename(workspaceRoot),
            modelPath: paths.model,
            modelRel: `${MODEL_DIR}/${MODEL_FILE}`,
            outRel: `${MODEL_DIR}/${OUT_DIR}`,
            source,
            version,
            bins: {
              sculta: Boolean(bins.sculta),
              blender: Boolean(bins.blender),
            },
            formats: 'glb blend stl 3mf obj png'.split(' '),
          })
        }

        if (rest === '/api/file' && (req.method === 'GET' || req.method === 'HEAD')) {
          const workspaceRoot = await resolveWorkspace(ctx, sessionId)
          const { paths, source, version } = await readModel(workspaceRoot)
          return sendJson(res, 200, { ok: true, source, version, modelPath: paths.model })
        }

        if (rest === '/api/file' && req.method === 'POST') {
          const body = await readJson(req, MAX_SOURCE + 64 * 1024)
          if (typeof body.source !== 'string') return sendJson(res, 400, { ok: false, error: 'source must be a string' })
          if (body.source.length > MAX_SOURCE) return sendJson(res, 413, { ok: false, error: 'model source is too large (max 2 MB)' })
          if (body.source.trim() === '') return sendJson(res, 400, { ok: false, error: 'model source is empty' })
          const workspaceRoot = await resolveWorkspace(ctx, sessionId)
          const paths = modelPaths(workspaceRoot)
          mkdirSync(paths.dir, { recursive: true })
          mkdirSync(paths.out, { recursive: true })
          const tmp = `${paths.model}.tmp-${process.pid}-${Date.now()}`
          try {
            writeFileSync(tmp, body.source, 'utf8')
            renameSync(tmp, paths.model)
          } catch (error) {
            try { unlinkSync(tmp) } catch {}
            throw error
          }
          return sendJson(res, 200, { ok: true, version: versionOf(paths.model), bytes: Buffer.byteLength(body.source) })
        }

        if (rest === '/api/export' && req.method === 'POST') {
          const body = await readJson(req, MAX_GLB * 2)
          const format = String(body.format || '')
          if (!EXPORT_FORMATS.includes(format)) return sendJson(res, 400, { ok: false, error: `unsupported format "${format}"` })
          const workspaceRoot = await resolveWorkspace(ctx, sessionId)
          // Export the saved file: the view saves before exporting, so an
          // external agent edit and the canvas stay consistent.
          const { source } = await readModel(workspaceRoot)
          try {
            const result = await exportFile(ctx, workspaceRoot, source, format)
            return sendJson(res, 200, { ok: true, ...result, outRel: `${MODEL_DIR}/${OUT_DIR}` })
          } catch (error) {
            const message = error?.stderr?.toString?.().trim() || error?.message || 'export failed'
            return sendJson(res, 500, { ok: false, error: message.slice(0, 2000), format })
          }
        }

        if (rest === '/api/export-file' && (req.method === 'GET' || req.method === 'HEAD')) {
          const name = url.searchParams.get('name') || ''
          if (!/^model\.(png|glb)$/.test(name)) return notFound(res)
          const workspaceRoot = await resolveWorkspace(ctx, sessionId)
          const paths = modelPaths(workspaceRoot)
          const file = join(paths.out, name)
          if (!existsSync(file)) return notFound(res)
          const data = readFileSync(file)
          res.writeHead(200, {
            'content-type': name.endsWith('.png') ? 'image/png' : 'model/gltf-binary',
            'content-length': data.byteLength,
            'cache-control': 'no-store',
          })
          if (req.method === 'HEAD') res.end()
          else res.end(data)
          return
        }

        if (rest === '/api/reveal' && req.method === 'POST') {
          const body = await readJson(req, 16 * 1024)
          const workspaceRoot = await resolveWorkspace(ctx, sessionId)
          const target = revealPath(workspaceRoot, String(body.file || ''))
          if (!target) return sendJson(res, 404, { ok: false, error: 'no such export yet' })
          await run('/usr/bin/open', ['-R', target], 15000)
          return sendJson(res, 200, { ok: true })
        }

        if (rest === '/api/open-blender' && req.method === 'POST') {
          const bins = binPaths()
          const workspaceRoot = await resolveWorkspace(ctx, sessionId)
          const paths = modelPaths(workspaceRoot)
          const blend = join(paths.out, 'model.blend')
          if (!existsSync(blend)) return sendJson(res, 404, { ok: false, error: 'export model.blend first' })
          if (!bins.blender) return sendJson(res, 503, { ok: false, error: 'Blender.app not found' })
          await run('/usr/bin/open', ['-a', bins.blender, blend], 20000)
          return sendJson(res, 200, { ok: true, opened: blend })
        }

        return notFound(res)
      } catch (error) {
        const status = error?.status || 500
        const message = error?.stderr?.toString?.().trim() || error?.message || 'internal error'
        try {
          sendJson(res, status, { ok: false, error: String(message).slice(0, 2000) })
        } catch {}
      }
    },
  }), 'blender-workbench: workbench routes')
}
