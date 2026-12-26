// Obsidian's floating navbar can overlap custom views. Measure the overlap so
// fixed and in-flow navigation bars both work without changing the app's UI.
export function avoidMobileNavigation(root: HTMLElement) {
  const doc = root.ownerDocument
  const view = doc.defaultView!
  let bars: HTMLElement[] = []
  let frame = 0

  const update = () => {
    frame = 0
    const bounds = root.getBoundingClientRect()
    let inset = 0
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
        rect.top >= bounds.bottom ||
        rect.bottom <= bounds.top ||
        (bar.hasClass("mobile-navbar") && doc.body.hasClass("is-hidden-nav"))
      )
        continue
      inset = Math.max(inset, Math.ceil(bounds.bottom - rect.top + 6))
    }
    const value = inset + "px"
    if (root.style.getPropertyValue("--ga-navigation-inset") !== value)
      root.style.setProperty("--ga-navigation-inset", value)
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
  attributes.observe(doc.body, { attributes: true, attributeFilter: ["class", "style"] })
  findBars()
  doc.addEventListener("transitionend", schedule, true)
  view.addEventListener("resize", findBars)
  view.visualViewport?.addEventListener("resize", schedule)

  return () => {
    sizes.disconnect()
    attributes.disconnect()
    navigation.disconnect()
    doc.removeEventListener("transitionend", schedule, true)
    view.removeEventListener("resize", findBars)
    view.visualViewport?.removeEventListener("resize", schedule)
    if (frame) view.cancelAnimationFrame(frame)
    root.style.removeProperty("--ga-navigation-inset")
  }
}
