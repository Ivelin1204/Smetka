import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Liquid glass, after Apple's 2025 material: a frosted, tinted surface whose rim bends what is behind it
 * like the edge of a lens.
 *
 * The bend is an SVG displacement map used as a backdrop filter. For every pixel the map stores how far
 * to look for the background, pointing inward near the rim and fading to nothing a "bezel" width in, so
 * the middle stays clear and only the edge refracts. It is drawn for the element's exact size and shape
 * (a rounded rectangle) and redrawn when that changes.
 *
 * Only Chromium can use an SVG filter as a backdrop filter; elsewhere the CSS falls back to plain frost.
 */

const canRefract = (() => {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /Chrome\/\d+/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
})()

interface Lens {
  w: number
  h: number
  radius: number
  url: string
}

/** Displacement map for a rounded rectangle: R = x offset, G = y offset, 128 = none. */
function drawLensMap(w: number, h: number, radius: number, bezel: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const r = Math.min(radius, w / 2, h / 2)
  const hx = w / 2 - r
  const hy = h / 2 - r
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Signed distance to the rounded rectangle and the outward normal at that point.
      const px = x + 0.5 - w / 2
      const py = y + 0.5 - h / 2
      const qx = Math.abs(px) - hx
      const qy = Math.abs(py) - hy
      let nx = 0
      let ny = 0
      let edge: number
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy) || 1
        edge = r - len
        nx = (qx / len) * Math.sign(px)
        ny = (qy / len) * Math.sign(py)
      } else if (qx > qy) {
        edge = r - qx
        nx = Math.sign(px)
      } else {
        edge = r - qy
        ny = Math.sign(py)
      }
      // Strongest at the rim, gone `bezel` px in — a convex lens profile.
      const t = Math.max(0, Math.min(1, 1 - edge / bezel))
      const m = t * t * (3 - 2 * t)
      // Sample from further inside: content near the rim looks pulled outward, as through a lens.
      const i = (y * w + x) * 4
      img.data[i] = 128 - nx * m * 127
      img.data[i + 1] = 128 - ny * m * 127
      img.data[i + 2] = 128
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL()
}

/**
 * Returns a ref for the glass element, style to spread on it, and the SVG filter to render.
 * `strength` is the largest bend in px.
 */
export function useLiquidGlass<T extends HTMLElement>({ bezel = 18, strength = 34 }: { bezel?: number; strength?: number } = {}) {
  const ref = useRef<T>(null)
  const id = 'lg' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [lens, setLens] = useState<Lens | null>(null)

  // The hook owns the `refracts` class and the --lg-filter variable on the element (not React's
  // className), so it can switch refraction off for the frames where the shape is changing.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !canRefract) return
    let timer = 0
    const settle = () => {
      const w = Math.round(el.offsetWidth)
      const h = Math.round(el.offsetHeight)
      if (w < 2 || h < 2) return
      // The shape comes from CSS, so the lens follows the layout (sidebar on desktop, capsule on phones).
      const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
      setLens((cur) => {
        if (cur && cur.w === w && cur.h === h && cur.radius === radius) {
          el.classList.add('refracts')
          return cur
        }
        return { w, h, radius, url: drawLensMap(w, h, radius, bezel) }
      })
    }
    const onResize = () => {
      // Mid-animation (the rail opening, a rotation): plain frost until the size holds still,
      // then a lens drawn for the new shape. Redrawing every frame would be wasted work.
      el.classList.remove('refracts')
      clearTimeout(timer)
      timer = window.setTimeout(settle, 140)
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(el)
    return () => {
      ro.disconnect()
      clearTimeout(timer)
    }
  }, [bezel])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !lens) return
    el.style.setProperty('--lg-filter', `url(#${id})`)
    el.classList.add('refracts')
  }, [lens, id])

  const filter: ReactNode = lens
    ? createPortal(
        <svg className="glass-defs" width="0" height="0" aria-hidden focusable="false">
          <filter id={id} x="0" y="0" width={lens.w} height={lens.h} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={lens.url} x="0" y="0" width={lens.w} height={lens.h} preserveAspectRatio="none" result="lens" />
            <feDisplacementMap in="SourceGraphic" in2="lens" scale={strength} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>,
        document.body,
      )
    : null
  return { ref, filter }
}

/* ───────── Spring easing ───────── */

/**
 * A damped spring sampled into a CSS linear() easing, so a plain Web Animation moves like a spring.
 * damping 1 = no overshoot; lower = bouncier. Returns the easing and the time it needs to settle.
 */
export function springEasing(damping = 0.78, response = 0.42): { easing: string; duration: number } {
  const omega = (2 * Math.PI) / response
  const settle = Math.min(1.4, (4.6 / (damping * omega)) * 1.15)
  const points: string[] = []
  const steps = 48
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * settle
    let v: number
    if (damping < 1) {
      const wd = omega * Math.sqrt(1 - damping * damping)
      v = 1 - Math.exp(-damping * omega * t) * (Math.cos(wd * t) + ((damping * omega) / wd) * Math.sin(wd * t))
    } else v = 1 - Math.exp(-omega * t) * (1 + omega * t)
    points.push(v.toFixed(4))
  }
  points[points.length - 1] = '1'
  return { easing: `linear(${points.join(', ')})`, duration: Math.round(settle * 1000) }
}
