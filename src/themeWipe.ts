import { flushSync } from 'react-dom'

/* Dark-mode wipe: the new theme spreads out from the control that switched it, like ink.
   The View Transitions API snapshots the page in the old theme, applies the new one underneath,
   and we grow a soft-edged circle of the new snapshot from the toggle to the farthest corner.
   Browsers without the API, and people who ask for less motion, get an instant switch. */

let lastPress: { x: number; y: number; t: number } | null = null

if (typeof window !== 'undefined') {
  // Remember where the last press landed: the centre of the button pressed, or the pointer itself.
  addEventListener(
    'pointerdown',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, [role="tab"], a')
      const r = el?.getBoundingClientRect()
      lastPress = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, t: performance.now() } : { x: e.clientX, y: e.clientY, t: performance.now() }
    },
    { capture: true, passive: true },
  )
}

function origin() {
  if (lastPress && performance.now() - lastPress.t < 1500) return lastPress
  // Keyboard: start from the focused control.
  const r = document.activeElement && document.activeElement !== document.body ? document.activeElement.getBoundingClientRect() : null
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 }
}

type VT = { ready: Promise<void>; finished: Promise<void> }
type DocVT = Document & { startViewTransition?: (cb: () => void) => VT }

/** Runs `apply` (which must switch the theme synchronously) inside an ink-wipe transition. */
export function wipeTheme(apply: () => void) {
  const doc = document as DocVT
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    apply()
    return
  }
  const { x, y } = origin()
  // Radius that reaches the farthest corner, plus the soft edge, so the old theme is fully covered.
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.06
  const root = document.documentElement
  root.classList.add('theme-wiping') // freeze colour transitions so the new snapshot is final
  const vt = doc.startViewTransition(() => flushSync(apply))
  vt.ready
    .then(() => {
      const size = (d: number) => `${d}px ${d}px`
      const at = (d: number) => `${x - d / 2}px ${y - d / 2}px`
      root.animate(
        { maskSize: [size(0), size(r * 2)], maskPosition: [at(0), at(r * 2)] },
        // Fast at first, then slowing as it spreads, the way ink soaks out.
        { duration: 760, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)', fill: 'both' },
      )
    })
    .catch(() => {})
  vt.finished.finally(() => root.classList.remove('theme-wiping'))
}
