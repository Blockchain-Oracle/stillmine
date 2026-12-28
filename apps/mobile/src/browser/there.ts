/**
 * On the web a page's code comes when it's opened. On a phone all of it is there already, and still React would show the page
 * that stands in for it, for a moment. This says "it's there" to whoever is ready to wait. Babel puts it in place of
 * the shared screens' own `import()`: see `babel.config.js`.
 */
export const there = <T>(is: T) => ({
  // biome-ignore lint/suspicious/noThenProperty: being waited for is all it's for
  then<U>(then?: (is: T) => U) {
    const next = then ? then(is) : is
    return typeof (next as { then?: unknown } | undefined)?.then === 'function' ? next : there(next)
  },
  /** It can't fail to come. */
  catch: () => there(is),
})
