// Douglas-Peucker for [lon, lat] rings, shared by the outline and globe builders.
/** Douglas-Peucker on a closed ring: split at the point farthest from the start, simplify each half. */
export function simplify(ring, tol) {
  if (ring.length < 5) return ring
  const [x0, y0] = ring[0]
  let far = 1
  for (let i = 1; i < ring.length; i++) if (Math.hypot(ring[i][0] - x0, ring[i][1] - y0) > Math.hypot(ring[far][0] - x0, ring[far][1] - y0)) far = i
  return [...line(ring.slice(0, far + 1), tol), ...line(ring.slice(far), tol).slice(1)]
}

/** Douglas-Peucker on an open line, tolerance in degrees. */
function line(ring, tol) {
  if (ring.length < 5) return ring
  const keep = new Uint8Array(ring.length)
  keep[0] = keep[ring.length - 1] = 1
  const stack = [[0, ring.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [x1, y1] = ring[a], [x2, y2] = ring[b]
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1e-12
    let best = -1, far = 0
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * ring[i][0] - dx * ring[i][1] + x2 * y1 - y2 * x1) / len
      if (d > far) (far = d), (best = i)
    }
    if (far > tol && best > 0) {
      keep[best] = 1
      stack.push([a, best], [best, b])
    }
  }
  return ring.filter((_, i) => keep[i])
}
export const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2)

