/**
 * Client half of the Blender Workbench plugin.
 *
 * Registers:
 *  - the "建模 / Model" conversation view tab (the full workbench),
 *  - the sidebar footer shortcut that jumps to that tab,
 *  - the `@blender` input-trigger source that owns attached part chips,
 *  - the chip click handler (open the workbench + select the part).
 *
 * Every surface registers through a guarded step: a missing surface must never
 * take the whole plugin (or the host page) down.
 */
import * as ReactNS from 'react'
import { h, Fragment, installReact, installLocale, T, useT, service } from './runtime.js'
import { NS, zh, en } from './locales.js'
import { injectStyles } from './styles.js'
import { LampMark } from './icons.jsx'
import { setOpenReferenceHandler, createBlenderSource } from './refs.js'
import { WorkbenchView, getBoundary } from './view.jsx'

const React = ReactNS && ReactNS.createElement ? ReactNS : ReactNS?.default || ReactNS
installReact(React)

export const inject = ['slots', 'locale']
export const name = 'blender-workbench-client'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ── tab / session navigation ───────────────────────────────────────────────

function wantedLabels() {
  const wanted = []
  try {
    const label = T('view.label')
    if (label) wanted.push(label)
  } catch {}
  for (const label of ['建模', 'Model']) if (!wanted.includes(label)) wanted.push(label)
  return wanted
}

function tabStrip() {
  try {
    return document.querySelector('[data-conversation-tabs]')
  } catch {
    return null
  }
}

function visibleTabButton() {
  const strip = tabStrip()
  if (!strip) return null
  const wanted = wantedLabels()
  for (const button of strip.querySelectorAll('button[role="tab"]')) {
    const text = (button.textContent || '').trim()
    if (wanted.includes(text)) return button
  }
  return null
}

function moreButton() {
  const strip = tabStrip()
  const row = strip?.parentElement
  if (!row) return null
  return row.querySelector('button[aria-haspopup="menu"]')
}

function clickVisibleTab() {
  const button = visibleTabButton()
  if (!button) return false
  button.click()
  return true
}

/** The tab strip folds extras into a More menu on narrow rows; click ours there. */
async function clickTabViaMore() {
  const more = moreButton()
  if (!more) return false
  more.click()
  for (let attempt = 0; attempt < 16; attempt++) {
    await sleep(40)
    const wanted = wantedLabels()
    const items = Array.from(document.querySelectorAll('[role="menuitem"]'))
    for (const item of items) {
      const text = (item.textContent || '').trim()
      if (!text) continue
      if (wanted.some((label) => text === label || text.startsWith(label))) {
        item.click()
        return true
      }
    }
  }
  try {
    more.click()
  } catch {}
  return false
}

/** The session shown in the main view (root ancestor for subagent/side rows). */
function findMainSession(ctx) {
  try {
    const sessions = service(ctx, 'sessions')
    const snapshot = sessions?.list?.getSnapshot?.()
    const byId = snapshot?.byId || {}
    let row = Object.values(byId).find((candidate) => (candidate?.retainedBy?.mainView ?? 0) > 0)
    const seen = new Set()
    while (
      row
      && (row.origin === 'subagent' || row.origin === 'side')
      && row.parentId !== undefined
      && !seen.has(row.id)
    ) {
      seen.add(row.id)
      row = byId[row.parentId]
    }
    if (!row) return null
    return { id: row.id, blank: row.blank === true }
  } catch {
    return null
  }
}

/** Select a part once the workbench view is on screen. */
async function focusPart(part) {
  if (typeof part !== 'string' || part === '') return
  for (let attempt = 0; attempt < 90; attempt++) {
    await sleep(70)
    if (!document.querySelector('.bw-root')) continue
    let handled = false
    const detail = { part, handled: false }
    try {
      const event = new CustomEvent('bw-select-part', { detail })
      window.dispatchEvent(event)
      handled = detail.handled === true || event.detail?.handled === true
    } catch {}
    if (handled) return
  }
}

/**
 * Show the workbench tab for the current session, navigating to the main
 * session first when necessary. Never sends a message.
 * @param {any} ctx - client root context.
 * @param {string|null} [selectPart]
 * @returns {Promise<{ok:boolean, why?:string}>}
 */
async function openWorkbench(ctx, selectPart) {
  if (clickVisibleTab()) {
    await focusPart(selectPart)
    return { ok: true }
  }
  if (await clickTabViaMore()) {
    await focusPart(selectPart)
    return { ok: true }
  }
  const target = findMainSession(ctx)
  if (!target) return { ok: false, why: 'none' }
  if (target.blank) return { ok: false, why: 'blank' }
  try {
    service(ctx, 'uiWorkspace')?.openSession?.(target.id)
  } catch {
    return { ok: false, why: 'noTab' }
  }
  let triedMore = false
  for (let attempt = 0; attempt < 40; attempt++) {
    await sleep(70)
    if (clickVisibleTab()) {
      await focusPart(selectPart)
      return { ok: true }
    }
    if (!triedMore && attempt >= 8) {
      triedMore = true
      if (await clickTabViaMore()) {
        await focusPart(selectPart)
        return { ok: true }
      }
    }
  }
  return { ok: false, why: 'noTab' }
}

function partFromRef(ref) {
  try {
    const data = JSON.parse(ref)
    return typeof data?.p === 'string' ? data.p : null
  } catch {
    return null
  }
}

// ── components ─────────────────────────────────────────────────────────────

function FooterAction({ ctx, wide }) {
  const { t } = useT()
  const [note, setNote] = React.useState(null)
  const aliveRef = React.useRef(true)
  const timerRef = React.useRef(null)
  const busyRef = React.useRef(false)

  React.useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      clearTimeout(timerRef.current)
    }
  }, [])

  const showNote = (text) => {
    clearTimeout(timerRef.current)
    setNote(text)
    timerRef.current = setTimeout(() => {
      if (aliveRef.current) setNote(null)
    }, 3000)
  }

  const onClick = () => {
    if (busyRef.current) return
    busyRef.current = true
    openWorkbench(ctx)
      .then((result) => {
        busyRef.current = false
        if (!aliveRef.current) return
        if (result.ok) {
          setNote(null)
          return
        }
        showNote(
          t(
            result.why === 'none'
              ? 'footer.noSession'
              : result.why === 'blank'
                ? 'footer.blankSession'
                : 'footer.noTab',
          ),
        )
      })
      .catch(() => {
        busyRef.current = false
        if (aliveRef.current) showNote(t('footer.noTab'))
      })
  }

  const label = note || t('footer.action')
  return (
    <>
      <button
        type="button"
        className="bw-foot"
        data-wide={wide ? 'true' : 'false'}
        aria-label={label}
        title={note || t('footer.hint')}
        onClick={onClick}
      >
        <span className="bw-foot-icon"><LampMark size={20} /></span>
        {wide ? <span className="bw-foot-label">{label}</span> : null}
      </button>
      {!wide && note ? (
        <div className="bw-foot-toast" role="status">{note}</div>
      ) : null}
    </>
  )
}

// ── plugin body ────────────────────────────────────────────────────────────

/**
 * @param {any} ctx - client root context.
 */
export function apply(ctx) {
  injectStyles()

  // The plugin declares `locale` in its static inject list, so the service is
  // normally ready here; installing early keeps slot labels readable even
  // before the deferred registration below runs.
  try {
    const immediate = service(ctx, 'locale')
    if (immediate && typeof immediate.bind === 'function') installLocale(immediate, immediate.bind(NS))
  } catch {}

  const failures = []
  const step = (label, register) => {
    try {
      return register()
    } catch (error) {
      failures.push(`${label}: ${error?.message || String(error)}`)
      return undefined
    }
  }

  // Dictionaries + live binding. `installLocale` makes T read the current
  // locale on every call, so the slot label and view copy switch in place.
  step('locale', () => {
    if (typeof ctx.inject !== 'function') throw new Error('ctx.inject is not available')
    return ctx.inject(['locale'], (scoped) => {
      const locale = scoped?.locale || service(scoped, 'locale') || service(ctx, 'locale')
      if (!locale || typeof locale.register !== 'function' || typeof locale.bind !== 'function') return undefined
      installLocale(locale, locale.bind(NS))
      return ctx.effect(() => {
        let dispose = () => {}
        try {
          const result = locale.register(NS, { zh, en })
          if (typeof result === 'function') dispose = result
        } catch (error) {
          // A hot reload can leave a previous dictionary behind; keep the
          // stable binding (it still resolves whatever is registered).
          try {
            console.warn('[blender-workbench] dictionary registration skipped:', error?.message || error)
          } catch {}
        }
        return () => {
          try {
            dispose()
          } catch {}
        }
      }, 'blender-workbench: dictionaries')
    })
  })

  // Conversation view tab.
  step('conversation view', () => {
    const WorkbenchEntry = (props) => {
      const Boundary = getBoundary()
      return h(Boundary, { key: props.sessionId }, h(WorkbenchView, { ...props, ctx }))
    }
    return ctx.effect(
      () => ctx.slots.inject('conversation.view', () => ctx.slots.register(
        {
          name: 'conversation.view',
          id: 'blender',
          order: 30,
          label: () => T('view.label'),
        },
        WorkbenchEntry,
      )),
      'blender-workbench: conversation view',
    )
  })

  // Sidebar footer shortcut.
  step('footer action', () => {
    const FooterEntry = (props) => h(FooterAction, { ctx, wide: props.wide === true })
    return ctx.effect(
      () => ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register(
        {
          name: 'sidebar.footer.action',
          id: 'blender-workbench',
          order: 30,
          label: () => T('footer.action'),
        },
        FooterEntry,
      )),
      'blender-workbench: footer action',
    )
  })

  // `@blender` chip source (attached part references).
  step('@blender source', () => {
    if (typeof ctx.inject !== 'function') throw new Error('ctx.inject is not available')
    return ctx.inject(['inputTriggers'], (scoped) => {
      const triggers = scoped?.inputTriggers || service(scoped, 'inputTriggers') || service(ctx, 'inputTriggers')
      if (!triggers || typeof triggers.registerSource !== 'function') return undefined
      return triggers.registerSource(createBlenderSource())
    })
  })

  // Chip click: jump to the view and select the part it names.
  step('reference opener', () => {
    const handler = (reference) => {
      const part = partFromRef(reference?.ref)
      if (part) {
        // Already on the workbench: ask the mounted view directly, and fall
        // through to navigation only when nothing claimed it.
        if (document.querySelector('.bw-root')) {
          const detail = { part, handled: false }
          try {
            const event = new CustomEvent('bw-select-part', { detail })
            window.dispatchEvent(event)
            if (detail.handled === true) return true
          } catch {}
        }
        openWorkbench(ctx, part).catch(() => {})
        return true
      }
      openWorkbench(ctx).catch(() => {})
      return true
    }
    return ctx.effect(() => {
      setOpenReferenceHandler(handler)
      return () => setOpenReferenceHandler(null)
    }, 'blender-workbench: reference opener')
  })

  if (failures.length) {
    try {
      console.warn(`[blender-workbench] ${failures.length} surface(s) did not register — ${failures.join(' | ')}`)
    } catch {}
  }
}
