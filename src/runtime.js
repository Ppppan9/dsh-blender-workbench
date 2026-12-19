/**
 * Live bindings shared by the client modules.
 *
 * The module-loader factory in client.jsx injects React (the host owns the
 * single React copy) and the locale face. JSX modules import the live `h`
 * binding, and elements are only created inside components — after
 * installReact() has run in apply(). Nothing here creates an element at
 * module-evaluation time.
 */
export let R = null
export let h = null
export let Fragment = null
export let localeFace = null
export let T = (key) => key

export function installReact(react) {
  R = react
  h = react.createElement
  Fragment = react.Fragment
}

export function installLocale(face, translate) {
  localeFace = face
  T = translate
}

/**
 * Read a client service without tripping cordis's inject guard: `ctx.get()`
 * has no inject requirement, while `ctx.<service>` throws unless the plugin
 * declared it in `inject`. Falls back to the property for non-cordis hosts.
 * @param {any} ctx - a client context (root or scoped).
 * @param {string} name - service name, e.g. 'sessions'.
 * @returns {any} the service or undefined.
 */
export function service(ctx, name) {
  try {
    if (typeof ctx?.get === 'function') {
      const value = ctx.get(name)
      if (value !== undefined) return value
    }
  } catch {}
  try {
    return ctx?.[name]
  } catch {
    return undefined
  }
}

export function currentLocale() {
  try {
    return localeFace?.getLocale?.()?.active || 'zh'
  } catch {
    return 'zh'
  }
}

/**
 * Subscribe to locale revision changes and return the live dictionary
 * binding, so language switches re-render the workbench without a reload.
 * @returns {{t: (key: string, params?: Record<string, unknown>) => string, locale: string}}
 */
export function useT() {
  const [tick, setTick] = R.useState(0)
  R.useEffect(() => {
    if (!localeFace?.subscribe) return undefined
    return localeFace.subscribe(() => setTick((n) => n + 1))
  }, [])
  return { t: T, locale: currentLocale(), tick }
}
