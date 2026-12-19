/**
 * The workbench view: a persistent 3D stage flanked by the parts list and a
 * Props / Source inspector, with the conversation composer overlaying the
 * bottom. Rendered in the `conversation.view` slot, one instance per session.
 *
 * Owns: boot (state + WASM + first compile), source editing and save, external
 * change polling, selection, attachment to the composer, and exports (which
 * are executed by the Host).
 */
import { h, Fragment, R, T, useT } from './runtime.js'
import { WorkbenchScene } from './scene.js'
import { getEngine, resetEngine, compileModel, errorSummary, errorLine } from './engine.js'
import { publishModel, forgetModel, buildRef, attachReference } from './refs.js'
import {
  LampMark, IconFolder, IconSave, IconDownload, IconChevron, IconCube, IconSliders, IconCode,
  IconClose, IconCheck, IconAlert, IconInfo, IconRefresh, IconSparkle, IconRotate, IconEye,
  IconImage, IconBlender,
} from './icons.jsx'

const PLACEHOLDER = 'http://dsh.internal/'
const EXPORT_FORMATS = ['glb', 'blend', 'stl', '3mf', 'obj', 'png']
const POLL_MS = 1800

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(`${navigator.platform || ''} ${navigator.userAgent || ''}`)
const SAVE_KEY = IS_MAC ? '⌘S' : 'Ctrl+S'

// ── URLs / HTTP ────────────────────────────────────────────────────────────

/**
 * Directory base for the page. HTTP routes must ride the page origin: the
 * desktop shell forwards non-static dsh-app:// paths to the Host same-origin,
 * while the injected transport origin has no CORS headers for Host routes.
 */
function directoryBase() {
  const base = typeof document !== 'undefined' && typeof document.baseURI === 'string' ? document.baseURI : ''
  const url = new URL(base === '' ? PLACEHOLDER : base, PLACEHOLDER)
  url.search = ''
  url.hash = ''
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.href
}

function apiUrl(path, params) {
  const url = new URL(`blender-workbench/api/${path}`, directoryBase())
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  return url
}

async function readResponse(response) {
  let data = null
  try {
    data = await response.json()
  } catch {}
  if (!response.ok) {
    const message = (data && (data.error || data.message)) || `HTTP ${response.status}`
    throw new Error(String(message))
  }
  if (data && data.ok === false) throw new Error(String(data.error || 'request failed'))
  return data || {}
}

async function apiGet(path, params) {
  const response = await fetch(apiUrl(path, params).href, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
  })
  return readResponse(response)
}

async function apiPost(path, params, body) {
  const response = await fetch(apiUrl(path, params).href, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body || {}),
    cache: 'no-store',
  })
  return readResponse(response)
}

function fmtBytes(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${Math.round(n)} B`
}

function formatLabel(t, format) {
  const key = `export.${format}`
  const label = t(key)
  return label === key ? String(format).toUpperCase() : label
}

/** Copy of refs.js' part slice, so the inspector shows the same snippet the chip carries. */
function slicePartSource(source, part) {
  if (typeof source !== 'string' || !part) return ''
  const escaped = String(part).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`^${escaped}\\s*=`, 'm').exec(source)
  if (!match) return ''
  const rest = source.slice(match.index)
  const next = /\n([A-Za-z_][\w]*)\s*=/g
  next.lastIndex = match[0].length
  const following = next.exec(rest)
  const end = following ? following.index : rest.length
  return rest.slice(0, end).trim()
}

// ── error boundary ─────────────────────────────────────────────────────────

let BoundaryClass = null

/** Lazily built so React is installed before the class extends R.Component. */
export function getBoundary() {
  if (BoundaryClass) return BoundaryClass
  if (!R || !R.Component) throw new Error('React is not installed')
  class WorkbenchBoundary extends R.Component {
    constructor(props) {
      super(props)
      this.state = { error: null }
    }
    static getDerivedStateFromError(error) {
      return { error }
    }
    componentDidCatch(error, info) {
      try {
        console.error('[blender-workbench] view crashed', error, info)
      } catch {}
    }
    render() {
      if (!this.state.error) return this.props.children
      return (
        <div className="bw-root" data-conversation-composer-overlay="">
          <div className="bw-fatal">
            <div className="bw-state-card">
              <div className="bw-state-icon"><IconAlert size={20} /></div>
              <div className="bw-state-title">{T('error.crashTitle')}</div>
              <p className="bw-state-body">{T('error.crashBody')}</p>
              <div className="bw-state-actions">
                <button type="button" className="bw-btn bw-btn-sm" onClick={() => this.setState({ error: null })}>
                  <IconRefresh size={12} />
                  <span>{T('canvas.retry')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    }
  }
  BoundaryClass = WorkbenchBoundary
  return BoundaryClass
}

// ── view ───────────────────────────────────────────────────────────────────

export function WorkbenchView({ sessionId, ctx }) {
  const { t, locale } = useT()
  const sid = typeof sessionId === 'string' ? sessionId : ''

  // boot / engine
  const [bootNonce, setBootNonce] = useStateSafe(0)
  const [sceneNonce, setSceneNonce] = useStateSafe(0)
  const [booting, setBooting] = useStateSafe(true)
  const [wasmProgress, setWasmProgress] = useStateSafe(0)
  const [stateLoaded, setStateLoaded] = useStateSafe(false)
  const [engine, setEngine] = useStateSafe(null)
  const [sceneReady, setSceneReady] = useStateSafe(false)
  const [webglError, setWebglError] = useStateSafe(null)
  const [error, setError] = useStateSafe(null)

  // model / source
  const [source, setSource] = useStateSafe('')
  const [savedSource, setSavedSource] = useStateSafe('')
  const [version, setVersion] = useStateSafe('')
  const [meta, setMeta] = useStateSafe(null)
  const [metaSource, setMetaSource] = useStateSafe('')
  const [selected, setSelected] = useStateSafe(null)
  const [tab, setTab] = useStateSafe('props')
  const [applying, setApplying] = useStateSafe(false)
  const [parseError, setParseError] = useStateSafe(null)
  const [viewMode, setViewMode] = useStateSafe('iso')
  const [modelNonce, setModelNonce] = useStateSafe(0)

  // workspace
  const [workspaceName, setWorkspaceName] = useStateSafe('')
  const [modelPath, setModelPath] = useStateSafe('')
  const [modelRel, setModelRel] = useStateSafe('model.sculta')
  const [bins, setBins] = useStateSafe({ sculta: false, blender: false })

  // external changes
  const [banner, setBanner] = useStateSafe(null)
  const [bannerLoading, setBannerLoading] = useStateSafe(false)

  // attach
  const [attached, setAttached] = useStateSafe(false)
  const [attaching, setAttaching] = useStateSafe(false)
  const [attachError, setAttachError] = useStateSafe(null)

  // export
  const [exportMenuOpen, setExportMenuOpen] = useStateSafe(false)
  const [exporting, setExporting] = useStateSafe(null)
  const [exportResult, setExportResult] = useStateSafe(null)
  const [acting, setActing] = useStateSafe(null)
  const [previewOpen, setPreviewOpen] = useStateSafe(false)

  // toast
  const [toast, setToast] = useStateSafe(null)

  // refs
  const mountedRef = useRefSafe(true)
  const sourceRef = useRefSafe('')
  const savedSourceRef = useRefSafe('')
  const dirtyRef = useRefSafe(false)
  const bootingRef = useRefSafe(true)
  const applyingRef = useRefSafe(false)
  const stateLoadedRef = useRefSafe(false)
  const errorRef = useRefSafe(null)
  const metaRef = useRefSafe(null)
  const metaSourceRef = useRefSafe('')
  const selectedRef = useRefSafe(null)
  const modelPathRef = useRefSafe('')
  const modelRelRef = useRefSafe('model.sculta')
  const engineRef = useRefSafe(null)
  const glbRef = useRefSafe(null)
  const keepViewRef = useRefSafe(false)
  const knownVersionRef = useRefSafe('')
  const bannerLoadingRef = useRefSafe(false)
  const sceneRef = useRefSafe(null)
  const hostRef = useRefSafe(null)
  const gutterRef = useRefSafe(null)
  const textareaRef = useRefSafe(null)
  const previewDialogRef = useRefSafe(null)
  const exportAnchorRef = useRefSafe(null)
  const toastTimerRef = useRefSafe(null)
  const attachedTimerRef = useRefSafe(null)
  const chooseRef = useRefSafe(null)
  const applySaveRef = useRefSafe(null)
  const previewOpenRef = useRefSafe(false)
  const exportMenuOpenRef = useRefSafe(false)

  previewOpenRef.current = previewOpen
  exportMenuOpenRef.current = exportMenuOpen

  const dirty = source !== savedSource
  const externalBroken = parseError?.external === true
  const selectedInfo = selected && meta?.parts?.[selected] ? meta.parts[selected] : null
  const totalTris = meta
    ? meta.order.reduce((sum, name) => sum + (Number(meta.parts?.[name]?.tris) || 0), 0)
    : 0
  const partSnippet = selected ? slicePartSource(metaSource, selected) : ''
  const errLine = parseError?.line || null
  const lineCount = Math.max(1, source.split('\n').length)

  // ── small helpers ────────────────────────────────────────────────────────

  const showToast = (text, tone = 'info') => {
    clearTimeout(toastTimerRef.current)
    setToast({ text, tone })
    toastTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setToast(null)
    }, 3200)
  }

  const resetAttached = () => {
    clearTimeout(attachedTimerRef.current)
    setAttached(false)
    setAttachError(null)
  }

  const choose = (part) => {
    let next = typeof part === 'string' ? part : null
    const currentMeta = metaRef.current
    if (next && !(currentMeta?.order || []).includes(next)) next = null
    selectedRef.current = next
    setSelected(next)
    sceneRef.current?.select(next)
    resetAttached()
    if (next) setTab('props')
  }
  chooseRef.current = choose

  /** Swap the canvas model. `keepView` preserves the user's orbit. */
  const adoptMeta = (result, nextSource, keepView) => {
    metaRef.current = result
    setMeta(result)
    metaSourceRef.current = nextSource
    setMetaSource(nextSource)
    glbRef.current = result.glb
    keepViewRef.current = keepView === true
    const order = result.order || []
    const nextSelected = selectedRef.current && order.includes(selectedRef.current) ? selectedRef.current : null
    selectedRef.current = nextSelected
    setSelected(nextSelected)
    setModelNonce((n) => n + 1)
    try {
      publishModel({
        path: modelPathRef.current,
        source: nextSource,
        order,
        parts: result.parts,
        colors: result.colors,
      })
    } catch {}
  }

  /**
   * Replace the source after adopting an external version (or the banner's
   * version): both the editor text and the saved baseline move together.
   */
  const setBothSources = (next, versionValue) => {
    sourceRef.current = next
    setSource(next)
    savedSourceRef.current = next
    setSavedSource(next)
    dirtyRef.current = false
    knownVersionRef.current = versionValue
    setVersion(versionValue)
  }

  const noteEdit = (next) => {
    sourceRef.current = next
    dirtyRef.current = next !== savedSourceRef.current
    setSource(next)
    setParseError((prev) => (prev && !prev.external && prev.title !== 'source.saveErrorTitle' ? null : prev))
    resetAttached()
  }

  // ── attach ───────────────────────────────────────────────────────────────

  const attachSelected = () => {
    if (dirty || externalBroken || applying || attaching || attached || booting || !meta || !selected) return
    const info = meta.parts?.[selected]
    if (!info) return
    setAttachError(null)
    setAttaching(true)
    let result
    try {
      const model = {
        path: modelPathRef.current,
        source: metaSourceRef.current,
        order: meta.order,
        parts: meta.parts,
        colors: meta.colors,
      }
      const ref = buildRef(model, selected)
      result = attachReference(ctx, sid, ref, selected)
    } catch (error) {
      result = { ok: false }
    }
    if (!mountedRef.current) return
    setAttaching(false)
    if (result?.ok) {
      setAttached(true)
      clearTimeout(attachedTimerRef.current)
      attachedTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setAttached(false)
      }, 2200)
      showToast(T('toast.attached'), 'ok')
    } else {
      setAttachError(T('props.attachFailed'))
      showToast(T('toast.attachFailed'), 'err')
    }
  }

  // ── apply & save ─────────────────────────────────────────────────────────

  const applySave = async (explicitSource) => {
    if (applyingRef.current || bootingRef.current) return false
    const engineNow = engineRef.current
    if (!engineNow) return false
    const next = typeof explicitSource === 'string' ? explicitSource : sourceRef.current
    applyingRef.current = true
    setApplying(true)
    setAttachError(null)
    try {
      let result
      try {
        result = await compileModel(engineNow, next)
      } catch (error) {
        if (!mountedRef.current) return false
        const message = errorSummary(error)
        const line = errorLine(error)
        setParseError({ message, line })
        setTab('source')
        if (errorRef.current?.kind === 'model') {
          const nextError = { kind: 'model', message, line }
          errorRef.current = nextError
          setError(nextError)
        }
        return false
      }
      if (!mountedRef.current) return false

      // Adopt the compiled model immediately; the save is a separate step so
      // a disk failure still leaves the canvas on the new, unsaved version.
      setParseError(null)
      if (errorRef.current) {
        errorRef.current = null
        setError(null)
      }
      setExportResult(null)
      adoptMeta(result, next, true)
      resetAttached()
      sourceRef.current = next
      setSource(next)
      dirtyRef.current = next !== savedSourceRef.current

      try {
        const saved = await apiPost('file', { sessionId: sid }, { source: next })
        if (!mountedRef.current) return false
        savedSourceRef.current = next
        setSavedSource(next)
        dirtyRef.current = next !== sourceRef.current
        setVersion(saved.version || knownVersionRef.current)
        knownVersionRef.current = saved.version || knownVersionRef.current
        setBanner(null)
        showToast(T('toast.saved'), 'ok')
        return true
      } catch (error) {
        if (!mountedRef.current) return false
        const message = errorSummary(error)
        setParseError({ message, title: 'source.saveErrorTitle' })
        setTab('source')
        showToast(T('source.saveErrorTitle'), 'err')
        return false
      }
    } finally {
      applyingRef.current = false
      if (mountedRef.current) setApplying(false)
    }
  }
  applySaveRef.current = applySave

  // ── external changes: banner / reload ────────────────────────────────────

  const loadBanner = async () => {
    if (!banner || bannerLoadingRef.current || applyingRef.current || bootingRef.current) return
    const engineNow = engineRef.current
    if (!engineNow) return
    const incoming = banner
    bannerLoadingRef.current = true
    setBannerLoading(true)
    try {
      let result = null
      let failure = null
      try {
        result = await compileModel(engineNow, incoming.source)
      } catch (error) {
        failure = error
      }
      if (!mountedRef.current) return
      setBothSources(incoming.source, incoming.version)
      setBanner(null)
      setExportResult(null)
      if (!failure) {
        setParseError(null)
        if (errorRef.current) {
          errorRef.current = null
          setError(null)
        }
        adoptMeta(result, incoming.source, true)
        resetAttached()
        showToast(T('toast.reloaded'), 'ok')
      } else {
        const message = errorSummary(failure)
        const line = errorLine(failure)
        setParseError({ message, line, title: 'source.externalBroken', external: true })
        resetAttached()
      }
    } finally {
      bannerLoadingRef.current = false
      if (mountedRef.current) setBannerLoading(false)
    }
  }

  const ignoreBanner = () => {
    if (!banner) return
    knownVersionRef.current = banner.version
    setBanner(null)
  }

  // ── exports ──────────────────────────────────────────────────────────────

  const startExport = async (format) => {
    if (exporting !== null || applying || dirty || externalBroken || booting || !meta) return
    if (format !== 'glb' && !bins.sculta) return
    setExportMenuOpen(false)
    setExporting(format)
    setExportResult(null)
    try {
      const result = await apiPost('export', { sessionId: sid }, { format })
      if (!mountedRef.current) return
      const rel = result.rel || `blender-workbench/out/model.${format}`
      setExportResult({
        ok: true,
        format,
        rel,
        path: result.path || '',
        bytes: result.bytes || 0,
        ms: result.ms || 0,
        stamp: Date.now(),
      })
      showToast(T('toast.exported', { path: rel }), 'ok')
    } catch (error) {
      if (!mountedRef.current) return
      const message = errorSummary(error)
      setExportResult({ ok: false, format, message })
      showToast(T('export.failed', { message }), 'err')
    } finally {
      if (mountedRef.current) setExporting(null)
    }
  }

  const exportAction = async (kind, format) => {
    if (acting !== null || exporting !== null) return
    setActing(kind)
    try {
      if (kind === 'reveal') {
        await apiPost('reveal', { sessionId: sid }, { file: `model.${format}` })
      } else if (kind === 'open') {
        await apiPost('open-blender', { sessionId: sid }, {})
        showToast(T('toast.openedBlender'), 'ok')
      }
    } catch (error) {
      showToast(T('export.failed', { message: errorSummary(error) }), 'err')
    } finally {
      if (mountedRef.current) setActing(null)
    }
  }

  // ── effects ──────────────────────────────────────────────────────────────

  // Mount lifetime + timers + model cache cleanup.
  useEffectSafe(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearTimeout(toastTimerRef.current)
      clearTimeout(attachedTimerRef.current)
      forgetModel(modelPathRef.current)
    }
  }, [])

  // Boot: session state -> WASM -> first compile.
  useEffectSafe(() => {
    let cancelled = false
    bootingRef.current = true
    stateLoadedRef.current = false
    setBooting(true)
    setWasmProgress(0)
    setStateLoaded(false)
    setError(null)
    setParseError(null)
    setBanner(null)
    setBannerLoading(false)
    bannerLoadingRef.current = false
    setAttachError(null)
    setAttached(false)
    setAttaching(false)
    setExportResult(null)
    setExportMenuOpen(false)
    setPreviewOpen(false)
    setActing(null)
    setSelected(null)
    selectedRef.current = null
    metaRef.current = null
    setMeta(null)
    metaSourceRef.current = ''
    setMetaSource('')
    glbRef.current = null
    keepViewRef.current = false
    setTab('props')
    setViewMode('iso')

    const also = (async () => {
      // 1. Session workspace + current source.
      let state
      try {
        state = await apiGet('state', { sessionId: sid })
      } catch (error) {
        if (cancelled || !mountedRef.current) return
        const nextError = { kind: 'state', message: errorSummary(error) }
        errorRef.current = nextError
        setError(nextError)
        bootingRef.current = false
        setBooting(false)
        return
      }
      if (cancelled || !mountedRef.current) return
      const initialSource = typeof state.source === 'string' ? state.source : ''
      sourceRef.current = initialSource
      savedSourceRef.current = initialSource
      dirtyRef.current = false
      setSource(initialSource)
      setSavedSource(initialSource)
      knownVersionRef.current = state.version || ''
      setVersion(state.version || '')
      setWorkspaceName(state.workspaceName || '')
      const path = state.modelPath || ''
      modelPathRef.current = path
      setModelPath(path)
      const rel = state.modelRel || 'model.sculta'
      modelRelRef.current = rel
      setModelRel(rel)
      setBins({ sculta: Boolean(state.bins?.sculta), blender: Boolean(state.bins?.blender) })
      stateLoadedRef.current = true
      setStateLoaded(true)

      // 2. WASM engine.
      let engineNow
      try {
        engineNow = await getEngine(apiUrl('wasm').href, (value) => {
          if (!cancelled && mountedRef.current) setWasmProgress(value)
        })
      } catch (error) {
        if (cancelled || !mountedRef.current) return
        const nextError = { kind: 'wasm', message: errorSummary(error) }
        errorRef.current = nextError
        setError(nextError)
        bootingRef.current = false
        setBooting(false)
        return
      }
      if (cancelled || !mountedRef.current) return
      engineRef.current = engineNow
      setEngine(engineNow)
      setWasmProgress(1)

      // 3. First compile.
      try {
        const result = await compileModel(engineNow, sourceRef.current)
        if (cancelled || !mountedRef.current) return
        setParseError(null)
        errorRef.current = null
        setError(null)
        adoptMeta(result, sourceRef.current, false)
        setViewMode('iso')
      } catch (error) {
        if (cancelled || !mountedRef.current) return
        const message = errorSummary(error)
        const line = errorLine(error)
        setParseError({ message, line })
        const nextError = { kind: 'model', message, line }
        errorRef.current = nextError
        setError(nextError)
      }
      bootingRef.current = false
      if (!cancelled && mountedRef.current) setBooting(false)
    })()
    void also

    return () => {
      cancelled = true
    }
  }, [sid, bootNonce])

  // Poll the file for external edits. Clean file -> adopt; dirty -> banner.
  useEffectSafe(() => {
    if (!stateLoaded) return undefined
    let cancelled = false
    let busy = false

    const tick = async () => {
      if (cancelled || busy || !mountedRef.current) return
      if (typeof document !== 'undefined' && document.hidden) return
      if (applyingRef.current || bootingRef.current || !engineRef.current || !stateLoadedRef.current) return
      busy = true
      try {
        let file
        try {
          file = await apiGet('file', { sessionId: sid })
        } catch {
          return
        }
        if (cancelled || !mountedRef.current) return
        const nextVersion = file.version || ''
        if (!nextVersion || nextVersion === knownVersionRef.current) return
        if (dirtyRef.current) {
          setBanner((prev) => (prev && prev.version === nextVersion ? prev : { version: nextVersion, source: file.source || '' }))
          return
        }
        if (applyingRef.current || bootingRef.current) return
        const engineNow = engineRef.current
        if (!engineNow) return
        const nextSource = typeof file.source === 'string' ? file.source : ''

        let result = null
        let failure = null
        try {
          result = await compileModel(engineNow, nextSource)
        } catch (error) {
          failure = error
        }
        if (cancelled || !mountedRef.current) return
        // The user may have started editing or saving while we compiled; let
        // the next tick see the fresh state instead of clobbering their work.
        if (applyingRef.current || dirtyRef.current) return
        // Another path may have adopted this version while we compiled.
        if (knownVersionRef.current === nextVersion) return

        setBothSources(nextSource, nextVersion)
        setBanner(null)
        setExportResult(null)
        if (!failure) {
          setParseError(null)
          if (errorRef.current) {
            errorRef.current = null
            setError(null)
          }
          adoptMeta(result, nextSource, true)
          resetAttached()
          showToast(T('toast.reloaded'), 'ok')
        } else {
          // Keep the last good canvas and metadata; the source text holds the
          // broken external version so the user can fix it in place.
          const message = errorSummary(failure)
          const line = errorLine(failure)
          setParseError({ message, line, title: 'source.externalBroken', external: true })
          resetAttached()
        }
      } finally {
        busy = false
      }
    }

    const timer = setInterval(() => {
      tick().catch(() => {})
    }, POLL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [sid, stateLoaded])

  // Scene lifetime.
  useEffectSafe(() => {
    const host = hostRef.current
    if (!host) return undefined
    setSceneReady(false)
    setWebglError(null)
    let scene = null
    try {
      scene = new WorkbenchScene(host, {
        onSelect: (part) => {
          chooseRef.current?.(part)
        },
      })
      sceneRef.current = scene
      setSceneReady(true)
    } catch (error) {
      sceneRef.current = null
      try {
        host.innerHTML = ''
      } catch {}
      setWebglError(errorSummary(error))
    }
    return () => {
      const current = sceneRef.current
      sceneRef.current = null
      try {
        current?.dispose()
      } catch {}
      try {
        host.innerHTML = ''
      } catch {}
    }
  }, [sceneNonce])

  // Load the latest compiled GLB into the scene.
  useEffectSafe(() => {
    if (!sceneReady || !sceneRef.current || !glbRef.current) return undefined
    const scene = sceneRef.current
    const keepView = keepViewRef.current === true
    keepViewRef.current = false
    const selectedNow = selectedRef.current
    let cancelled = false
    const glb = glbRef.current
    Promise.resolve()
      .then(() => scene.setModel(glb, { keepView, selected: selectedNow }))
      .catch((error) => {
        try { console.warn('[blender-workbench] scene model failed:', error?.message || error) } catch {}
        if (cancelled || !mountedRef.current) return
        const nextError = { kind: 'model', message: errorSummary(error), line: null }
        errorRef.current = nextError
        setError(nextError)
      })
    return () => {
      cancelled = true
    }
  }, [modelNonce, sceneReady, sceneNonce])

  // Save shortcut; Escape closes the export menu (the lightbox handles its own
  // cancel so the native dialog and our state stay in sync).
  useEffectSafe(() => {
    const onKeyDown = (event) => {
      const key = String(event.key || '').toLowerCase()
      if ((event.metaKey || event.ctrlKey) && !event.altKey && key === 's') {
        if (previewOpenRef.current) return
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        applySaveRef.current?.()
        return
      }
      if (key === 'escape' && exportMenuOpenRef.current && !previewOpenRef.current) {
        event.preventDefault()
        event.stopPropagation()
        setExportMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  // Close the export menu on an outside pointer press.
  useEffectSafe(() => {
    if (!exportMenuOpen) return undefined
    const onPointerDown = (event) => {
      if (!exportAnchorRef.current?.contains(event.target)) setExportMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [exportMenuOpen])

  // Keep the lightbox in sync with the native modal dialog.
  useEffectSafe(() => {
    if (!previewOpen) return undefined
    const dialog = previewDialogRef.current
    if (!dialog) return undefined
    try {
      if (!dialog.open) dialog.showModal()
    } catch {}
    return () => {
      try {
        if (dialog.open) dialog.close()
      } catch {}
    }
  }, [previewOpen])

  // Scroll the editor to the reported error line when an error appears.
  useEffectSafe(() => {
    if (tab !== 'source' || !parseError?.line) return
    const el = textareaRef.current
    if (!el) return
    const top = Math.max(0, (parseError.line - 4) * 20)
    el.scrollTop = top
    if (gutterRef.current) gutterRef.current.scrollTop = top
  }, [tab, parseError])

  // A chip click asks the view to focus its part (see client.jsx).
  useEffectSafe(() => {
    const onSelectPart = (event) => {
      const part = event?.detail?.part
      if (typeof part !== 'string') return
      if (!(metaRef.current?.order || []).includes(part)) return
      if (event.detail && typeof event.detail === 'object') event.detail.handled = true
      chooseRef.current?.(part)
    }
    window.addEventListener('bw-select-part', onSelectPart)
    return () => window.removeEventListener('bw-select-part', onSelectPart)
  }, [])

  // ── editor handlers ──────────────────────────────────────────────────────

  const handleSourceChange = (event) => {
    noteEdit(event.target.value)
  }

  const handleEditorKeyDown = (event) => {
    if (event.key !== 'Tab' || event.metaKey || event.ctrlKey || event.altKey) return
    if (applyingRef.current || bootingRef.current) return
    event.preventDefault()
    const el = event.currentTarget
    const start = typeof el.selectionStart === 'number' ? el.selectionStart : sourceRef.current.length
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start
    const value = sourceRef.current
    const next = `${value.slice(0, start)}  ${value.slice(end)}`
    noteEdit(next)
    requestAnimationFrame(() => {
      try {
        el.selectionStart = el.selectionEnd = start + 2
      } catch {}
    })
  }

  const handleEditorScroll = (event) => {
    if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop
  }

  const retryWasm = () => {
    resetEngine()
    engineRef.current = null
    setEngine(null)
    setBootNonce((n) => n + 1)
  }

  // ── derived render values ────────────────────────────────────────────────

  const kbd = SAVE_KEY
  const canApply = dirty && !applying && !booting && !!engine
  const exportDisabled = exporting !== null || booting || applying
  const retryBlocked = dirty || externalBroken || booting || applying

  let status
  if (booting) status = { tone: 'busy', spinner: true, text: t('toolbar.loading') }
  else if (applying) status = { tone: 'busy', spinner: true, text: t('toolbar.saving') }
  else if (externalBroken) status = { tone: 'warn', text: t('toolbar.external') }
  else if (parseError || error || webglError) status = { tone: 'err', text: t('toolbar.failed') }
  else if (dirty) status = { tone: 'warn', text: t('toolbar.dirty') }
  else status = { tone: 'ok', text: t('toolbar.saved') }

  const stateCard = ({ icon, tone, title, body, detail, actions }) => (
    <div className="bw-stage-center">
      <div className="bw-state-card" role={tone === 'err' ? 'alert' : undefined}>
        <div className="bw-state-icon" data-tone={tone || 'err'}>{icon}</div>
        <div className="bw-state-title">{title}</div>
        {body ? <p className="bw-state-body">{body}</p> : null}
        {detail ? <pre className="bw-state-error">{detail}</pre> : null}
        {actions ? <div className="bw-state-actions">{actions}</div> : null}
      </div>
    </div>
  )

  let stageOverlay = null
  if (webglError) {
    stageOverlay = stateCard({
      icon: <IconAlert size={20} />,
      title: t('canvas.webglErrorTitle'),
      body: t('canvas.webglErrorHint'),
      detail: webglError,
      actions: (
        <button type="button" className="bw-btn bw-btn-sm" onClick={() => setSceneNonce((n) => n + 1)}>
          <IconRefresh size={12} />
          <span>{t('canvas.retry')}</span>
        </button>
      ),
    })
  } else if (error?.kind === 'wasm') {
    stageOverlay = stateCard({
      icon: <IconAlert size={20} />,
      title: t('canvas.wasmErrorTitle'),
      body: t('canvas.wasmErrorHint'),
      detail: error.message,
      actions: (
        <button type="button" className="bw-btn bw-btn-sm" onClick={retryWasm}>
          <IconRefresh size={12} />
          <span>{t('canvas.retry')}</span>
        </button>
      ),
    })
  } else if (error?.kind === 'state') {
    stageOverlay = stateCard({
      icon: <IconAlert size={20} />,
      title: t('error.crashTitle'),
      body: t('error.crashBody'),
      detail: error.message || t('error.unknown'),
      actions: (
        <button type="button" className="bw-btn bw-btn-sm" onClick={() => setBootNonce((n) => n + 1)}>
          <IconRefresh size={12} />
          <span>{t('canvas.retry')}</span>
        </button>
      ),
    })
  } else if (error?.kind === 'model') {
    const detailParts = []
    if (error.message) detailParts.push(error.message)
    if (error.line) detailParts.push(t('source.line', { line: error.line }))
    stageOverlay = stateCard({
      icon: <IconAlert size={20} />,
      title: t('canvas.modelErrorTitle'),
      body: t('canvas.modelErrorHint'),
      detail: detailParts.join('\n'),
      actions: (
        <>
          <button type="button" className="bw-btn bw-btn-sm" onClick={() => setBootNonce((n) => n + 1)}>
            <IconRefresh size={12} />
            <span>{t('canvas.retry')}</span>
          </button>
          <button type="button" className="bw-btn bw-btn-sm" onClick={() => setTab('source')}>
            <IconCode size={12} />
            <span>{t('canvas.fixSource')}</span>
          </button>
        </>
      ),
    })
  } else if (booting) {
    const percent = Math.round(Math.max(6, Math.min(100, wasmProgress * 100)))
    stageOverlay = (
      <div className="bw-stage-center">
        <div className="bw-state-card" aria-busy="true">
          <div className="bw-state-icon" data-tone="accent"><IconCube size={20} /></div>
          <div className="bw-state-title">{t('canvas.loadingTitle')}</div>
          <p className="bw-state-body">{t('canvas.loadingHint')}</p>
          <div className="bw-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <div className="bw-progress-bar" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>
    )
  } else if (applying) {
    stageOverlay = (
      <div className="bw-stage-busy">
        <div className="bw-busy-card" aria-busy="true">
          <span className="bw-spinner bw-spinner-lg" />
          <div className="bw-busy-title">{t('source.applying')}</div>
          <div className="bw-busy-hint">{t('source.hint')}</div>
        </div>
      </div>
    )
  } else if (meta && meta.order.length === 0) {
    stageOverlay = stateCard({
      icon: <IconCube size={20} />,
      title: t('canvas.emptyTitle'),
      body: t('canvas.emptyHint'),
    })
  }

  const showNormal = !webglError && !error && !booting && !applying
  const showResult = showNormal && exportResult !== null
  const showHint = showNormal && exportResult === null && !!meta && meta.order.length > 0 && sceneReady
  const previewSrc = apiUrl('export-file', { sessionId: sid, name: 'model.png', v: exportResult?.stamp || 0 }).href

  let attachHint = t('props.attachHint')
  if (dirty) attachHint = t('props.dirtyWarn')
  else if (externalBroken) attachHint = t('source.externalBroken')
  else if (attached) attachHint = t('props.attachFocus')
  let attachTitle = t('props.attach')
  if (dirty) attachTitle = t('props.dirtyWarn')
  else if (externalBroken) attachTitle = t('source.externalBroken')
  else if (attached) attachTitle = t('props.attached')
  else if (booting) attachTitle = t('canvas.preparing')

  const attachDisabled = dirty || externalBroken || applying || attaching || attached || !selectedInfo || booting
  const menuBlocked = dirty || externalBroken || booting || applying || !meta
  const menuHint = dirty
    ? t('toolbar.unsavedHint')
    : externalBroken
      ? t('source.externalBroken')
      : !meta
        ? t('toolbar.failed')
        : ''
  const dismissResult = () => setExportResult(null)

  // ── render ───────────────────────────────────────────────────────────────

  return (
    <div className="bw-root" data-conversation-composer-overlay="">
      <div className="bw-toolbar">
        <div className="bw-brand">
          <span className="bw-brand-mark"><LampMark size={20} /></span>
          <span className="bw-brand-text">
            <span className="bw-brand-title">{t('brand.title')}</span>
            <span className="bw-brand-file">{modelRel || t('toolbar.file')}</span>
          </span>
        </div>
        <span className="bw-chip" title={modelPath || undefined}>
          <IconFolder size={12} />
          <span>{workspaceName || t('toolbar.workspace')}</span>
        </span>
        <div className="bw-toolbar-right">
          <span className="bw-status" data-tone={status.tone} role="status">
            {status.spinner ? <span className="bw-spinner bw-spinner-sm" /> : <span className="bw-status-dot" />}
            <span>{status.text}</span>
          </span>
          <button
            type="button"
            className="bw-btn bw-btn-sm bw-save"
            data-dirty={dirty ? 'true' : 'false'}
            disabled={!canApply}
            title={t('toolbar.saveHint')}
            onClick={() => applySaveRef.current?.()}
          >
            {applying ? <span className="bw-spinner bw-spinner-sm" /> : <IconSave size={13} />}
            <span>{applying ? t('toolbar.saving') : t('toolbar.save')}</span>
          </button>
          <div className="bw-menu-anchor" ref={exportAnchorRef}>
            <button
              type="button"
              className="bw-btn bw-btn-sm"
              disabled={exportDisabled}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              title={t('export.title')}
              onClick={() => setExportMenuOpen((open) => !open)}
            >
              {exporting ? <span className="bw-spinner bw-spinner-sm" /> : <IconDownload size={13} />}
              <span>{exporting ? t('toolbar.exporting') : t('toolbar.export')}</span>
              <span className="bw-caret"><IconChevron size={11} open={exportMenuOpen} /></span>
            </button>
            {exportMenuOpen ? (
              <div className="bw-menu" role="menu" aria-label={t('export.title')}>
                <div className="bw-menu-head">
                  <div className="bw-menu-title">{t('export.title')}</div>
                  <div className="bw-menu-hint">{modelRel}</div>
                </div>
                {EXPORT_FORMATS.map((format) => {
                  const needsCli = format !== 'glb' && !bins.sculta
                  const blocked = menuBlocked || needsCli
                  const desc = menuHint || (needsCli ? t('export.needSculta') : t(`export.${format}Desc`))
                  return (
                    <button
                      key={format}
                      type="button"
                      role="menuitem"
                      className="bw-menu-item"
                      data-format={format}
                      data-disabled={blocked ? 'true' : 'false'}
                      disabled={blocked || exporting !== null}
                      title={desc}
                      onClick={() => {
                        if (!blocked && exporting === null) startExport(format)
                      }}
                    >
                      <span className="bw-menu-badge">{format === 'blend' ? 'BLEND' : format.toUpperCase()}</span>
                      <span className="bw-menu-item-text">
                        <span className="bw-menu-item-title">
                          <span>{formatLabel(t, format)}</span>
                          {exporting === format ? <span className="bw-spinner bw-spinner-sm" /> : null}
                        </span>
                        <span className="bw-menu-item-desc">{desc}</span>
                      </span>
                    </button>
                  )
                })}
                <div className="bw-menu-foot">
                  <IconInfo size={12} />
                  <span>{t('export.hint')}</span>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="bw-main">
        {banner ? (
          <div className="bw-banner" role="status">
            <div className="bw-banner-icon"><IconRefresh size={15} /></div>
            <div className="bw-banner-body">
              <span className="bw-banner-title">{t('banner.title')}</span>
              <span className="bw-banner-text">{t('banner.body')}</span>
            </div>
            <div className="bw-banner-actions">
              <button
                type="button"
                className="bw-btn bw-btn-xs"
                disabled={bannerLoading || applying}
                onClick={() => { loadBanner().catch(() => {}) }}
              >
                {bannerLoading ? <span className="bw-spinner bw-spinner-sm" /> : <IconDownload size={12} />}
                <span>{t('banner.load')}</span>
              </button>
              <button
                type="button"
                className="bw-btn bw-btn-xs bw-btn-ghost"
                disabled={bannerLoading || applying}
                onClick={ignoreBanner}
              >
                <span>{t('banner.ignore')}</span>
              </button>
            </div>
          </div>
        ) : null}

        <div className="bw-body">
          <aside className="bw-left">
            <div className="bw-panel">
              <div className="bw-panel-head">
                <span className="bw-panel-title">{t('parts.title')}</span>
                {meta ? <span className="bw-panel-count">{t('parts.count', { count: meta.order.length })}</span> : null}
              </div>
              <div className="bw-list">
                {meta && meta.order.length > 0 ? (
                  meta.order.map((name) => {
                    const info = meta.parts?.[name] || {}
                    const color = meta.colors?.[name] || info.color || '#c9ccd3'
                    return (
                      <button
                        key={name}
                        type="button"
                        className="bw-item"
                        aria-pressed={selected === name}
                        title={name}
                        onClick={() => choose(name)}
                      >
                        <span className="bw-swatch" style={{ background: color }} />
                        <span className="bw-item-name">{name}</span>
                        <span className="bw-item-size">{info.tris ?? ''}</span>
                      </button>
                    )
                  })
                ) : (
                  <div className="bw-item-empty">
                    {booting ? (
                      <>
                        <span className="bw-spinner bw-spinner-sm" />
                        <span>{t('canvas.preparing')}</span>
                      </>
                    ) : parseError ? (
                      <>
                        <IconAlert size={18} />
                        <span>{t('parts.sourceError')}</span>
                      </>
                    ) : (
                      <>
                        <IconCube size={18} />
                        <span>{t('parts.empty')}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="bw-panel-foot">
                <IconInfo size={12} />
                <span>{t('parts.hint')}</span>
              </div>
            </div>
          </aside>

          <section className="bw-stage" aria-label={t('brand.title')}>
            <div className="bw-stage-top">
              <div className="bw-viewbtns" role="group" aria-label={t('canvas.viewIso')}>
                {[
                  ['iso', 'canvas.viewIso'],
                  ['front', 'canvas.viewFront'],
                  ['top', 'canvas.viewTop'],
                ].map(([mode, key]) => (
                  <button
                    key={mode}
                    type="button"
                    className="bw-viewbtn"
                    aria-pressed={viewMode === mode}
                    title={t(key)}
                    disabled={!meta || !sceneReady}
                    onClick={() => {
                      if (!meta || !sceneReady) return
                      sceneRef.current?.setView(mode)
                      setViewMode(mode)
                    }}
                  >
                    {t(key)}
                  </button>
                ))}
                <span className="bw-vr" />
                <button
                  type="button"
                  className="bw-viewbtn"
                  title={t('canvas.viewReset')}
                  aria-label={t('canvas.viewReset')}
                  disabled={!meta || !sceneReady}
                  onClick={() => {
                    if (!meta || !sceneReady) return
                    sceneRef.current?.resetView()
                    setViewMode('iso')
                  }}
                >
                  <IconRotate size={12} />
                </button>
              </div>
              {meta ? (
                <div className="bw-stage-badge">
                  <span>{t('badge.parts', { count: meta.order.length })}</span>
                  <span className="bw-vr" />
                  <span>{t('badge.tris', { count: totalTris.toLocaleString(locale) })}</span>
                </div>
              ) : null}
            </div>

            <div className="bw-canvas-host" ref={hostRef} />

            {stageOverlay}

            {showResult ? (
              <div className="bw-result" data-tone={exportResult.ok ? 'ok' : 'err'} role="status">
                <div className="bw-result-icon">
                  {exportResult.ok ? <IconCheck size={14} /> : <IconAlert size={14} />}
                </div>
                <div className="bw-result-body">
                  <div className="bw-result-title">
                    {exportResult.ok
                      ? t('export.exportedTitle', { format: formatLabel(t, exportResult.format) })
                      : t('export.errorTitle')}
                  </div>
                  <div className="bw-result-path">
                    {exportResult.ok
                      ? `${exportResult.rel}${exportResult.bytes ? ` · ${fmtBytes(exportResult.bytes)}` : ''}`
                      : exportResult.message}
                  </div>
                </div>
                <div className="bw-result-actions">
                  {exportResult.ok ? (
                    <>
                      <button
                        type="button"
                        className="bw-btn bw-btn-xs"
                        disabled={acting !== null}
                        onClick={() => { exportAction('reveal', exportResult.format).catch(() => {}) }}
                      >
                        {acting === 'reveal' ? <span className="bw-spinner bw-spinner-sm" /> : <IconFolder size={12} />}
                        <span>{t('export.reveal')}</span>
                      </button>
                      {exportResult.format === 'blend' ? (
                        <button
                          type="button"
                          className="bw-btn bw-btn-xs"
                          disabled={acting !== null || !bins.blender}
                          title={bins.blender ? t('export.openBlender') : t('export.needBlender')}
                          onClick={() => { exportAction('open', 'blend').catch(() => {}) }}
                        >
                          {acting === 'open' ? <span className="bw-spinner bw-spinner-sm" /> : <IconBlender size={12} />}
                          <span>{t('export.openBlender')}</span>
                        </button>
                      ) : null}
                      {exportResult.format === 'png' ? (
                        <button type="button" className="bw-btn bw-btn-xs" onClick={() => setPreviewOpen(true)}>
                          <IconEye size={12} />
                          <span>{t('export.viewPng')}</span>
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <button
                      type="button"
                      className="bw-btn bw-btn-xs"
                      disabled={retryBlocked || exporting !== null}
                      onClick={() => { startExport(exportResult.format).catch(() => {}) }}
                    >
                      {exporting === exportResult.format ? <span className="bw-spinner bw-spinner-sm" /> : <IconRefresh size={12} />}
                      <span>{t('export.retry')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="bw-btn bw-btn-xs bw-btn-ghost bw-btn-icon"
                    aria-label={t('export.dismiss')}
                    title={t('export.dismiss')}
                    onClick={dismissResult}
                  >
                    <IconClose size={12} />
                  </button>
                </div>
              </div>
            ) : null}

            {showHint ? <div className="bw-stage-hint">{t('canvas.hint')}</div> : null}
          </section>

          <aside className="bw-right" data-tab={tab}>
            <div className="bw-panel">
              <div className="bw-tabs" role="tablist" aria-label={t('tabs.props')}>
                <button
                  type="button"
                  role="tab"
                  className="bw-tab"
                  aria-selected={tab === 'props'}
                  onClick={() => setTab('props')}
                >
                  <IconSliders size={13} />
                  <span>{t('tabs.props')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  className="bw-tab"
                  aria-selected={tab === 'source'}
                  onClick={() => setTab('source')}
                >
                  <IconCode size={13} />
                  <span>{t('tabs.source')}</span>
                  {dirty ? <span className="bw-tab-dot" title={t('toolbar.dirty')} /> : null}
                </button>
                <span className="bw-tab-spacer" />
              </div>

              {tab === 'props' ? (
                <div className="bw-tabpane" role="tabpanel" aria-label={t('tabs.props')}>
                  {selectedInfo ? (
                    <div className="bw-props">
                      <div className="bw-part-head">
                        <div className="bw-part-title-row">
                          <span
                            className="bw-swatch bw-swatch-lg"
                            style={{ background: meta.colors?.[selected] || selectedInfo.color || '#c9ccd3' }}
                          />
                          <h3 className="bw-part-name">{selected}</h3>
                        </div>
                        <div className="bw-part-sub">
                          <span className="bw-mat">
                            <span>{t('props.material')}</span>
                            <strong>{selectedInfo.material || '—'}</strong>
                          </span>
                          <span className="bw-tag-muted">{t('props.derive')} · {t('props.deriveValue')}</span>
                        </div>
                      </div>

                      <div className="bw-facts">
                        <div className="bw-fact bw-fact-wide">
                          <span className="bw-fact-label">{t('props.size')}</span>
                          <span className="bw-fact-value">
                            {(selectedInfo.size || []).map((value) => Number(value).toFixed(1)).join(' × ')}
                            <span className="bw-unit">cm</span>
                          </span>
                        </div>
                        <div className="bw-fact">
                          <span className="bw-fact-label">{t('props.volume')}</span>
                          <span className="bw-fact-value">
                            {selectedInfo.volume === undefined ? '—' : Number(selectedInfo.volume).toFixed(1)}
                            <span className="bw-unit">cm³</span>
                          </span>
                        </div>
                        <div className="bw-fact">
                          <span className="bw-fact-label">{t('props.tris')}</span>
                          <span className="bw-fact-value">
                            {selectedInfo.tris === undefined ? '—' : Number(selectedInfo.tris).toLocaleString(locale)}
                          </span>
                        </div>
                        <div className="bw-fact">
                          <span className="bw-fact-label">{t('props.watertight')}</span>
                          <span className="bw-fact-value">
                            <span className={selectedInfo.watertight ? 'bw-ok' : 'bw-bad'}>
                              {t(selectedInfo.watertight ? 'props.yes' : 'props.no')}
                            </span>
                          </span>
                        </div>
                        <div className="bw-fact">
                          <span className="bw-fact-label">{t('props.components')}</span>
                          <span className="bw-fact-value">
                            {selectedInfo.components === undefined ? '—' : selectedInfo.components}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="bw-btn bw-btn-primary bw-attach"
                        data-attached={attached ? 'true' : 'false'}
                        disabled={attachDisabled}
                        title={attachTitle}
                        onClick={attachSelected}
                      >
                        {attaching ? (
                          <span className="bw-spinner bw-spinner-sm bw-spinner-light" />
                        ) : attached ? (
                          <IconCheck size={14} />
                        ) : (
                          <IconSparkle size={14} />
                        )}
                        <span>{attached ? t('props.attached') : attaching ? t('props.attaching') : t('props.attach')}</span>
                      </button>
                      <div className="bw-hint">{attachHint}</div>
                      {attachError ? (
                        <div className="bw-attach-error" role="alert">
                          <IconAlert size={12} />
                          <span>{attachError}</span>
                        </div>
                      ) : null}

                      <div className="bw-hr" />

                      <div className="bw-snippet">
                        <div className="bw-snippet-head">
                          <span className="bw-snippet-label">{t('props.partSource')}</span>
                        </div>
                        <pre>{partSnippet || t('props.missing')}</pre>
                      </div>
                    </div>
                  ) : (
                    <div className="bw-empty">
                      <div className="bw-empty-art"><IconCube size={26} /></div>
                      <div className="bw-empty-title">{t('props.emptyTitle')}</div>
                      <p className="bw-empty-body">{t('props.emptyBody')}</p>
                      <ol className="bw-steps">
                        {[1, 2, 3].map((step) => (
                          <li key={step} className="bw-step">
                            <span className="bw-step-num">{step}</span>
                            <span>{t(`props.step${step}`)}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bw-tabpane" role="tabpanel" aria-label={t('tabs.source')}>
                  <div className="bw-src">
                    <div className="bw-src-head">
                      <div className="bw-src-file">
                        <IconCode size={13} />
                        <span>{modelRel || t('source.file')}</span>
                        {dirty ? <span className="bw-src-dot" title={t('source.unsaved')} /> : null}
                      </div>
                      <div className="bw-src-actions">
                        <button
                          type="button"
                          className="bw-btn bw-btn-xs bw-btn-primary"
                          disabled={!canApply}
                          title={t('toolbar.saveHint')}
                          onClick={() => applySaveRef.current?.()}
                        >
                          {applying ? (
                            <span className="bw-spinner bw-spinner-sm bw-spinner-light" />
                          ) : (
                            <IconCheck size={12} />
                          )}
                          <span>{applying ? t('source.applying') : t('source.apply')}</span>
                        </button>
                      </div>
                    </div>
                    <div className="bw-src-hint">
                      <span>{dirty ? t('source.unsaved') : t('source.hint')}</span>
                      <span className="bw-kbd">{kbd}</span>
                      <span>{t('source.tabHint')}</span>
                    </div>

                    {parseError ? (
                      <div className="bw-errorbar" data-tone={parseError.external ? 'warn' : 'err'} role="alert">
                        <div className="bw-errorbar-icon"><IconAlert size={14} /></div>
                        <div className="bw-errorbar-body">
                          <div className="bw-errorbar-title">
                            {t(
                              parseError.external
                                ? 'source.externalBroken'
                                : parseError.title || 'source.errorTitle',
                            )}
                            {parseError.line ? (
                              <span className="bw-tag-muted"> · {t('source.line', { line: parseError.line })}</span>
                            ) : null}
                          </div>
                          <div className="bw-errorbar-msg">{parseError.message || t('error.unknown')}</div>
                        </div>
                      </div>
                    ) : null}

                    <div className="bw-editor">
                      <div className="bw-gutter" ref={gutterRef} aria-hidden="true">
                        {Array.from({ length: Math.min(lineCount, 4000) }, (_, index) => (
                          <span
                            key={index}
                            className="bw-gutter-line"
                            data-err={errLine === index + 1 ? 'true' : 'false'}
                          >
                            {index + 1}
                          </span>
                        ))}
                      </div>
                      <textarea
                        ref={textareaRef}
                        className="bw-textarea"
                        value={source}
                        onChange={handleSourceChange}
                        onKeyDown={handleEditorKeyDown}
                        onScroll={handleEditorScroll}
                        readOnly={applying || booting}
                        spellCheck={false}
                        autoCapitalize="off"
                        autoCorrect="off"
                        wrap="off"
                        aria-label={t('source.file')}
                        placeholder={t('source.hint')}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {toast ? (
        <div className="bw-toast" data-tone={toast.tone} role={toast.tone === 'err' ? 'alert' : 'status'}>
          {toast.tone === 'ok' ? <IconCheck size={13} /> : toast.tone === 'err' ? <IconAlert size={13} /> : <IconInfo size={13} />}
          <span>{toast.text}</span>
        </div>
      ) : null}

      {previewOpen ? (
        <dialog
          ref={previewDialogRef}
          className="bw-lightbox"
          aria-label={t('export.viewPng')}
          style={{
            width: '100vw',
            height: '100vh',
            maxWidth: 'none',
            maxHeight: 'none',
            margin: 0,
            border: 0,
            color: 'inherit',
          }}
          onCancel={(event) => {
            event.preventDefault()
            setPreviewOpen(false)
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setPreviewOpen(false)
          }}
        >
          <img
            className="bw-lightbox-img"
            src={previewSrc}
            alt={t('export.viewPng')}
            onClick={(event) => event.stopPropagation()}
          />
          <div className="bw-lightbox-bar" onClick={(event) => event.stopPropagation()}>
            <IconImage size={14} />
            <span>{t('export.viewPng')}</span>
            <span>·</span>
            <span>{modelRel.replace(/\.sculta$/i, '.png') || 'model.png'}</span>
          </div>
          <button
            type="button"
            className="bw-lightbox-close"
            aria-label={t('export.dismiss')}
            title={t('export.dismiss')}
            onClick={() => setPreviewOpen(false)}
          >
            <IconClose size={16} />
          </button>
        </dialog>
      ) : null}
    </div>
  )
}

// ── local aliases (kept at the bottom so the imports above stay the only
//    module-level bindings; R is null until apply() installs React) ─────────

function useStateSafe(initial) {
  return R.useState(initial)
}

function useRefSafe(initial) {
  return R.useRef(initial)
}

function useEffectSafe(effect, deps) {
  return R.useEffect(effect, deps)
}
