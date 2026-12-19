/**
 * Composer references: the `@blender` input-trigger source, the chip payload
 * codec, and the attach helper.
 *
 * A chip's `ref` is self-contained JSON: the part name, model path, the part's
 * source and its measured stats. That makes an attached chip serializable even
 * after a page reload (the in-memory model cache is empty then) and keeps the
 * snippet the user attached stable while the agent edits the file.
 */
import { currentLocale, service } from './runtime.js'

export const REF_SOURCE = 'blender'
export const REF_TRIGGER = '@'
export const REF_APPEARANCE = 'file'

const MAX_PART_SOURCE = 12000
const MAX_REF = 24000

/** Latest view snapshot per model path, plus the most recently attached model. */
const modelCache = new Map()
let latestPath = ''

/**
 * Publish the model a workbench view currently shows.
 * @param {{path:string, source:string, order:string[], parts:Record<string, any>, colors:Record<string,string>}} model
 */
export function publishModel(model) {
  if (!model?.path) return
  latestPath = model.path
  modelCache.set(model.path, model)
}

/** Drop one model path (view unmounted); chip payloads stay self-contained. */
export function forgetModel(path) {
  if (path) modelCache.delete(path)
  if (latestPath === path) latestPath = ''
}

function slicePartSource(source, part) {
  if (typeof source !== 'string' || !part) return ''
  const match = new RegExp(`^${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=`, 'm').exec(source)
  if (!match) return ''
  const start = match.index
  const rest = source.slice(start)
  const next = /\n([A-Za-z_][\w]*)\s*=/g
  next.lastIndex = match[0].length
  const following = next.exec(rest)
  const end = following ? following.index : rest.length
  return rest.slice(0, end).trim()
}

/**
 * Build the self-contained chip payload for one part.
 * @param {any} model - published view model.
 * @param {string} part - part name.
 * @returns {string} JSON string stored as the reference `ref`.
 */
export function buildRef(model, part) {
  const info = model?.parts?.[part] || {}
  const partSource = slicePartSource(model?.source, part)
  const payload = {
    v: 1,
    p: part,
    f: model?.path || '',
    s: partSource.length > MAX_PART_SOURCE ? `${partSource.slice(0, MAX_PART_SOURCE)}\n# …（源码过长已截断，请直接读文件）` : partSource,
    m: {
      c: info.material || '',
      sz: (info.size || []).map((n) => Number(n).toFixed(2)).join(' × '),
      v: info.volume === undefined ? '' : Number(info.volume).toFixed(2),
      t: info.tris ?? '',
      w: info.watertight === true,
    },
    o: model?.order || [],
  }
  const text = JSON.stringify(payload)
  return text.length > MAX_REF ? JSON.stringify({ v: 1, p: part, f: model?.path || '', o: model?.order || [] }) : text
}

function parseRef(ref) {
  try {
    const parsed = JSON.parse(ref)
    if (parsed && typeof parsed.p === 'string') return parsed
  } catch {}
  return null
}

function fmtBytes(n) {
  if (!Number.isFinite(n)) return ''
  if (n > 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  if (n > 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${Math.round(n)} B`
}

/**
 * Serialize one attached part to the model-facing prompt text. Reads the
 * active locale at send time so a chip attached in Chinese and sent after a
 * language switch still serializes in the UI language the user sees now.
 * @param {string} ref
 * @param {string} locale - active locale id.
 * @returns {string}
 */
export function serializeRef(ref, locale) {
  const data = parseRef(ref)
  if (!data) return ref
  const zh = !String(locale || '').toLowerCase().startsWith('en')
  const meta = data.m || {}
  const parts = Array.isArray(data.o) ? data.o : []
  const lines = []
  if (zh) {
    lines.push(`【建模工作台 · 选中部件 "${data.p}」`)
    lines.push(`模型文件：${data.f || 'model.sculta'}（Sculta 源码，单位 cm；可直接编辑该文件）`)
    const facts = []
    if (meta.c) facts.push(`材质 ${meta.c}`)
    if (meta.sz) facts.push(`尺寸 ${meta.sz} cm`)
    if (meta.v) facts.push(`体积 ${meta.v} cm³`)
    if (meta.t !== '' && meta.t !== undefined) facts.push(`${meta.t} 三角面`)
    if (meta.w) facts.push('水密')
    if (facts.length) lines.push(`当前部件：${data.p}（${facts.join(' · ')}）`)
    if (data.s) {
      lines.push('')
      lines.push('部件源码：')
      lines.push('```sculta')
      lines.push(data.s)
      lines.push('```')
    }
    if (parts.length) {
      lines.push('')
      lines.push(`这个模型共 ${parts.length} 个部件：${parts.join('、')}。`)
    }
    lines.push('')
    lines.push(`请直接编辑上述 ${data.f ? data.f.split('/').pop() : 'model.sculta'} 文件中的 ${data.p} 部件（可以联动其他部件，但保持水密与现有命名）；保存后工作台会自动重新加载并刷新画布。修改完成后告诉我改了什么。`)
  } else {
    lines.push(`[Modeling workbench · selected part "${data.p}"]`)
    lines.push(`Model file: ${data.f || 'model.sculta'} (Sculta source, units cm; edit this file directly)`)
    const facts = []
    if (meta.c) facts.push(`material ${meta.c}`)
    if (meta.sz) facts.push(`size ${meta.sz} cm`)
    if (meta.v) facts.push(`volume ${meta.v} cm³`)
    if (meta.t !== '' && meta.t !== undefined) facts.push(`${meta.t} triangles`)
    if (meta.w) facts.push('watertight')
    if (facts.length) lines.push(`Current part: ${data.p} (${facts.join(' · ')})`)
    if (data.s) {
      lines.push('')
      lines.push('Part source:')
      lines.push('```sculta')
      lines.push(data.s)
      lines.push('```')
    }
    if (parts.length) {
      lines.push('')
      lines.push(`The model has ${parts.length} parts: ${parts.join(', ')}.`)
    }
    lines.push('')
    lines.push(`Edit the ${data.p} part in ${data.f ? data.f.split('/').pop() : 'model.sculta'} directly (you may adjust other parts, but keep it watertight and keep existing names); the workbench reloads the canvas automatically once you save. Tell me what you changed when you are done.`)
  }
  return lines.join('\n')
}

/** Value shown on the chip itself. */
export function clipboardTextOf(ref) {
  const data = parseRef(ref)
  return data ? `@${REF_SOURCE}/${data.p}` : ref
}

function modelText(ref) {
  return serializeRef(ref, currentLocale())
}

/** Open the workbench when a chip is clicked; wired by client.jsx. */
let openHandler = null
export function setOpenReferenceHandler(handler) {
  openHandler = handler
}

/**
 * Build the InputTriggerSource registered under `@blender`. Empty candidates:
 * it does not add an @ menu group, it only owns chips created by "Attach".
 */
export function createBlenderSource() {
  return {
    trigger: REF_TRIGGER,
    name: REF_SOURCE,
    order: 40,
    showGroupTitle: false,
    candidates: () => Promise.resolve([]),
    onPick: () => 'handled',
    openReference: (_session, reference) => {
      try {
        return typeof openHandler === 'function' ? openHandler(reference) === true : false
      } catch {
        return false
      }
    },
    codec: {
      clipboardText: (ref) => clipboardTextOf(ref),
      serialize: (ref) => Promise.resolve(modelText(ref)),
    },
  }
}

/**
 * Attach one part to the session composer as a reference chip.
 * @param {any} ctx - client root context.
 * @param {string} sessionId - current session.
 * @param {string} ref - payload from buildRef().
 * @param {string} label - chip label.
 * @returns {{ok:boolean, reason?:string, message?:string}}
 */
export function attachReference(ctx, sessionId, ref, label) {
  try {
    const sessions = service(ctx, 'sessions')
    const actx = sessions?.scope?.(sessionId)
    if (!actx) return { ok: false, reason: 'scope', message: 'session scope unavailable' }
    const conversation = service(ctx, 'conversation')
    if (!conversation?.input?.for) return { ok: false, reason: 'service', message: 'composer service unavailable' }
    const input = conversation.input.for(actx)
    if (!input) return { ok: false, reason: 'input', message: 'composer unavailable' }
    if (typeof input.canInsertReferences === 'function' && !input.canInsertReferences()) {
      return { ok: false, reason: 'busy', message: 'composer is not accepting insertions right now' }
    }
    const reference = {
      source: REF_SOURCE,
      ref,
      label: label || 'part',
      appearance: REF_APPEARANCE,
      clipboardText: clipboardTextOf(ref),
    }
    const added = input.addReferences?.([reference])
    if (!added) return { ok: false, reason: 'refused', message: 'composer refused the reference' }
    try {
      input.focus?.()
    } catch {}
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: 'error', message: error?.message || String(error) }
  }
}
