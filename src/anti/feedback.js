// Anti-A 3D Haptics · ESM adapter
export const patterns = {
  strong: { pick: 24, tick: 10, drop: 34, done: [22, 34, 32] },
  normal: { pick: 13, tick: 7, drop: 13, done: [12, 32, 19] },
}

export function webPulse(event, strong) {
  const pattern = patterns[strong ? 'strong' : 'normal'][event]
  return globalThis.navigator?.vibrate?.(pattern)
}

function dispatch(fn, ...args) {
  try {
    Promise.resolve(fn(...args)).catch(() => {})
  } catch {
    // Failure on one channel must not interrupt the other or the host action.
  }
}

// Throttle once, then dispatch both channels without awaiting either one.
export function createFeedback(emit = webPulse, clock = () => globalThis.performance?.now?.() ?? Date.now()) {
  let last = -Infinity
  return function pulse(event, { enabled = true, strong = true, play, chime = false } = {}) {
    if ((!enabled && !play) || !Object.prototype.hasOwnProperty.call(patterns.strong, event)) return
    const now = clock()
    if (event === 'tick' && now >= last && now - last < 55) return
    last = now
    if (enabled) dispatch(emit, event, strong)
    if (play) dispatch(play, chime && event === 'done' ? 'chime' : event)
  }
}

// Use stable primitive slot IDs (e.g. "today/2"), null outside the board.
// Re-check the final pointer position on release. The host owns the actual mutation.
export function createDrag(pulse, threshold = 7) {
  let start = null
  let active = false
  let over = null
  function cancel() {
    start = over = null
    active = false
  }
  return {
    begin(slot, x, y) {
      if (start || slot == null) return false
      start = { slot, x, y }
      over = slot
      return true
    },
    move(x, y, slot) {
      if (!start) return false
      if (!active) {
        if (Math.hypot(x - start.x, y - start.y) < threshold) return false
        active = true
        pulse('pick')
      }
      if (slot !== over) {
        over = slot
        if (over != null) pulse('tick')
      }
      return true
    },
    end(slot) {
      if (!start) return null
      const from = start.slot
      const changed = active && slot != null && slot !== from
      cancel()
      return changed ? { from, to: slot } : null
    },
    cancel,
  }
}
