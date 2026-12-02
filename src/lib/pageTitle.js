// Page-title override store. RouteEffects (the only writer of document.title) combines this with the route default,
// so title order never depends on which effect happens to run last.
let override = null
const listeners = new Set()

export const getTitleOverride = () => override
export function setTitleOverride(next) {
  if (next === override) return
  override = next
  listeners.forEach((l) => l())
}
export function subscribeTitle(l) {
  listeners.add(l)
  return () => listeners.delete(l)
}
