// Obsidian's floating navbar can overlap custom views. Measure the overlap so
// fixed and in-flow navigation bars both work without changing the app's UI.
export function avoidMobileNavigation(
  root: HTMLElement,
  spacer: HTMLElement,
  headerSpace: HTMLElement,
  phone: boolean
) {
  const doc = root.ownerDocument
  const view = doc.defaultView!
  let bars: HTMLElement[] = []
  const header = root.closest(".workspace-leaf-content")?.querySelector<HTMLElement>(":scope > .view-header")
  let frame = 0

  const update = () => {
    frame = 0
    const bounds = root.getBoundingClientRect()
    const headerRect = header?.getBoundingClientRect()
    const top =
      headerRect && headerRect.height && headerRect.top < bounds.top + 80 && headerRect.bottom > bounds.top
        ? Math.ceil(headerRect.bottom - bounds.top + 4)
        : 0
    const headerInset = top + "px"
    if (headerSpace.style.getPropertyValue("--ga-header-inset") !== headerInset)
      headerSpace.style.setProperty("--ga-header-inset", headerInset)
    const viewportBottom = view.visualViewport
      ? view.visualViewport.offsetTop + view.visualViewport.height
      : view.innerHeight
    const clipped = Math.max(0, Math.ceil(bounds.bottom - viewportBottom))
    let inset = clipped
    let knownNavigation = false
    for (const bar of bars) {
      const style = view.getComputedStyle(bar)
      const rect = bar.getBoundingClientRect()
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        Number(style.opacity) === 0 ||
        !rect.height ||
        rect.right <= bounds.left ||
        rect.left >= bounds.right ||
        (bar.hasClass("mobile-navbar") && doc.body.hasClass("is-hidden-nav"))
      )
        continue
      knownNavigation = knownNavigation || rect.top < viewportBottom
      if (rect.top < bounds.bottom && rect.bottom > bounds.top)
        inset = Math.max(inset, Math.ceil(bounds.bottom - rect.top + 8))
    }
    // Some mobile builds render navigation outside the view or report no usable
    // rectangle during layout. Keep a safe reserve until navigation is known.
    const fallback = phone && !knownNavigation && !doc.body.hasClass("is-hidden-nav")
    const value = fallback ? `max(${inset}px,calc(96px + env(safe-area-inset-bottom,0px)))` : inset + "px"
    if (spacer.style.getPropertyValue("--ga-navigation-inset") !== value)
      spacer.style.setProperty("--ga-navigation-inset", value)
  }
  const schedule = () => {
    if (!frame) frame = view.requestAnimationFrame(update)
  }
  const sizes = new ResizeObserver(schedule)
  const attributes = new MutationObserver(schedule)
  const findBars = () => {
    const next = Array.from(doc.querySelectorAll<HTMLElement>(".mobile-navbar,.mobile-toolbar"))
    if (next.length !== bars.length || next.some((bar, i) => bar !== bars[i])) {
      sizes.disconnect()
      attributes.disconnect()
      bars = next
      sizes.observe(root)
      if (header) sizes.observe(header)
      attributes.observe(doc.body, { attributes: true, attributeFilter: ["class", "style"] })
      for (const bar of bars) {
        sizes.observe(bar)
        attributes.observe(bar, { attributes: true, attributeFilter: ["class", "style", "hidden"] })
      }
    }
    schedule()
  }
  // Navigation can appear in different host containers. Ignore the atlas's
  // frequently updated descendants and rediscover bars only on host changes.
  const navigation = new MutationObserver((records) => {
    if (records.some((record) => !root.contains(record.target))) findBars()
  })
  navigation.observe(doc.body, { childList: true, subtree: true })
  sizes.observe(root)
  if (header) sizes.observe(header)
  attributes.observe(doc.body, { attributes: true, attributeFilter: ["class", "style"] })
  findBars()
  doc.addEventListener("transitionend", schedule, true)
  view.addEventListener("resize", findBars)
  view.visualViewport?.addEventListener("resize", schedule)
  view.visualViewport?.addEventListener("scroll", schedule)

  return () => {
    sizes.disconnect()
    attributes.disconnect()
    navigation.disconnect()
    doc.removeEventListener("transitionend", schedule, true)
    view.removeEventListener("resize", findBars)
    view.visualViewport?.removeEventListener("resize", schedule)
    view.visualViewport?.removeEventListener("scroll", schedule)
    if (frame) view.cancelAnimationFrame(frame)
    spacer.style.removeProperty("--ga-navigation-inset")
    headerSpace.style.removeProperty("--ga-header-inset")
  }
}
