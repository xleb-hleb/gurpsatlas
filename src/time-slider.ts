// Touch WebViews and Obsidian's own swipe handling can cancel native range
// dragging. Capture touch pointers ourselves; keep native desktop and keyboard input.
export function bindTimeSlider(
  slider: HTMLInputElement,
  preview: (seconds: number) => void,
  commit: (seconds: number) => void,
  cancel: () => void
) {
  let pointer: number | undefined
  function move(event: PointerEvent) {
    const rect = slider.getBoundingClientRect()
    const inset = Math.min(10, rect.width / 4)
    const fraction = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left - inset) / Math.max(1, rect.width - 2 * inset))
    )
    const min = Number(slider.min)
    const max = Number(slider.max)
    slider.value = String(Math.round(min + (max - min) * fraction))
    preview(Number(slider.value))
  }
  slider.oninput = () => {
    if (pointer === undefined) preview(Number(slider.value))
  }
  slider.onchange = () => {
    if (pointer === undefined) commit(Number(slider.value))
  }
  slider.onpointerdown = (event) => {
    if (event.pointerType !== "touch" || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (pointer !== undefined) return
    pointer = event.pointerId
    slider.setPointerCapture(pointer)
    move(event)
  }
  slider.onpointermove = (event) => {
    if (event.pointerId !== pointer) return
    event.preventDefault()
    event.stopPropagation()
    move(event)
  }
  slider.onpointerup = (event) => {
    if (event.pointerId !== pointer) return
    event.preventDefault()
    event.stopPropagation()
    move(event)
    pointer = undefined
    commit(Number(slider.value))
  }
  const reset = () => {
    pointer = undefined
    cancel()
  }
  slider.onpointercancel = (event) => {
    if (pointer === undefined || event.pointerId === pointer) reset()
  }
  slider.onlostpointercapture = () => {
    if (pointer !== undefined) reset()
  }
  for (const name of ["touchstart", "touchmove", "touchend"] as const)
    slider.addEventListener(name, (event) => event.stopPropagation(), { passive: true })
  return reset
}
