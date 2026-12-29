// Builds the hidden underdrawing: simple volumes as distance fields -> surface nets -> simplified, quantised .glb
//
// Every volume is drawn as an outline in picture coordinates (u, v) at a chosen distance, then given depth: it swells
// away from its outline, breaks into columns and strata, and is blended with its neighbours. Because the outline is
// evaluated in projected space, the silhouette from the painting's camera is exactly the one drawn here.
import { mkdirSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'

const OUT = new URL('../public/', import.meta.url)
export const HORIZON = 0.42, CAM_H = 2, ASPECT = 1.5

// ---------- noise ----------
const hash = (x, y, z = 0) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995)
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
const fade = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const sstep = (a, b, x) => fade(clamp((x - a) / (b - a)))
function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = fade(x - X), fy = fade(y - Y), fz = fade(z - Z)
  const p = (i, j, k) => hash(X + i, Y + j, Z + k)
  return lerp(lerp(lerp(p(0, 0, 0), p(1, 0, 0), fx), lerp(p(0, 1, 0), p(1, 1, 0), fx), fy),
    lerp(lerp(p(0, 0, 1), p(1, 0, 1), fx), lerp(p(0, 1, 1), p(1, 1, 1), fx), fy), fz) * 2 - 1
}
const fbm = (x, y, z = 0, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5 } return s }
// Cells: nearest-cell id and distance to the border between the two nearest
function cells(x, y, seed) {
  const X = Math.floor(x), Y = Math.floor(y)
  let d1 = 9, d2 = 9, a = 0, b = 0, cx = 0, cy = 0
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const px = X + i + 0.15 + 0.7 * hash(X + i, Y + j, seed), py = Y + j + 0.15 + 0.7 * hash(X + i, Y + j, seed + 9)
    const d = Math.hypot(px - x, py - y)
    if (d < d1) { d2 = d1; d1 = d; a = hash(X + i, Y + j, seed + 17); b = hash(X + i, Y + j, seed + 31); cx = x - px; cy = y - py } else if (d < d2) d2 = d
  }
  return { a, b, cx, cy, edge: d2 - d1 }
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4 }
function polygonSD(p, x, y) {
  let d = Infinity, inside = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9)), dx = wx - ex * t, dy = wy - ey * t
    d = Math.min(d, dx * dx + dy * dy)
    if (ay > y !== by > y && x < ex * (y - ay) / (ey || 1e-9) + ax) inside = !inside
  }
  return (inside ? -1 : 1) * Math.sqrt(d)
}

// ---------- outlines, in picture coordinates ----------
const rise = (base, height, pts) => pts.map(([u, h]) => [u, base + h * height])
const H = pts => rise(0.402, 0.318, pts)

const HERO_LEFT = H([
  [.490, -.10], [.499, .0], [.505, .040], [.513, .060], [.517, .115], [.525, .140], [.528, .205], [.534, .240], [.5325, .330], [.5375, .365],
  [.5345, .440], [.5385, .470], [.5300, .535], [.5290, .610], [.5360, .632], [.5345, .700], [.5420, .712], [.5430, .748], [.5520, .742], [.5560, .765], [.5630, .758], [.5650, .705], [.5745, .688],
  [.5790, .655], [.5840, .662], [.5855, .706], [.5925, .722], [.5975, .708], [.5990, .660], [.6030, .650], [.6050, .712], [.6090, .745], [.6165, .742], [.6200, .700],
  [.6190, .640], [.6250, .600], [.6255, .540], [.6310, .505], [.6315, .450], [.6360, .415], [.6385, .375], [.648, .28], [.665, .10], [.665, -.10]])
const HERO_RIGHT = H([
  [.605, -.10], [.612, .16], [.6250, .29], [.6350, .375], [.6390, .425], [.6435, .450], [.6445, .505], [.6500, .525], [.6500, .585], [.6565, .610], [.6575, .680],
  [.6620, .705], [.6620, .765], [.6675, .785], [.6690, .835], [.6735, .848], [.6745, .880], [.6790, .890], [.6800, .922], [.6832, .934], [.6826, .958],
  [.6858, .970], [.6868, 1.0], [.6902, .990], [.6908, .962], [.6940, .950], [.6925, .922], [.6958, .902], [.6965, .865], [.7050, .850], [.7070, .812],
  [.7160, .800], [.7190, .765], [.7285, .752], [.7310, .700], [.7385, .675], [.7370, .600], [.7430, .560], [.7400, .470], [.7455, .430],
  [.7425, .335], [.7465, .280], [.7440, .205], [.7510, .160], [.7540, .100], [.7630, .070], [.772, .005], [.780, -.10]])
const HERO_SKIRT = H([
  [.494, -.10], [.501, .02], [.511, .050], [.520, .095], [.533, .080], [.543, .145], [.557, .120], [.567, .185], [.580, .155], [.592, .215], [.604, .195], [.612, .270],
  [.623, .300], [.631, .350], [.640, .325], [.648, .240], [.661, .215], [.672, .145], [.687, .175], [.700, .105], [.714, .135], [.726, .075], [.740, .090], [.753, .040],
  [.771, .015], [.778, -.10]])
const COMPANION = rise(0.401, 0.099, [
  [0.8015, -.3], [0.8085, .0], [0.8155, .16], [0.8205, .24], [0.8235, .45], [0.8295, .52], [0.8305, .74], [0.8365, .82], [0.8385, .97], [0.8445, 1.0], [0.8515, .98], [0.8545, .84], [0.8615, .82],
  [0.8645, .68], [0.8715, .66], [0.8755, .52], [0.8815, .56], [0.8885, .55], [0.8925, .38], [0.8995, .33], [0.9035, .18], [0.9135, .13], [0.9215, .0], [0.9255, -.3]])
const CLIFF = [
  [-.12, .30], [-.12, .80], [-.05, .765], [-.01, .728], [.006, .722], [.014, .700], [.022, .704], [.029, .676], [.040, .665], [.046, .640], [.058, .634], [.064, .606],
  [.075, .588], [.083, .592], [.090, .566], [.100, .548], [.106, .522], [.117, .512], [.124, .488], [.134, .478], [.140, .456], [.150, .451], [.156, .432], [.167, .424],
  [.174, .402], [.186, .394], [.194, .378], [.207, .366], [.215, .30]]
const SPUR_A = [[-.12, .30], [-.12, .60], [-.03, .590], [.0, .575], [.011, .548], [.022, .552], [.033, .512], [.044, .502], [.050, .466], [.063, .455], [.070, .420], [.084, .406], [.092, .380], [.105, .360], [.108, .30]]
const SPUR_B = [[.083, .30], [.090, .400], [.099, .448], [.107, .470], [.114, .461], [.120, .438], [.131, .434], [.138, .408], [.151, .402], [.158, .384], [.172, .373], [.180, .350], [.181, .30]]
const RIDGE_FAR = [ // one pointed tooth, then a steady fall to the sea
  [-.1, .38], [-.1, .52], [0.0200, .535], [0.0700, .528], [0.1000, .540], [0.1160, .530], [0.1370, .545], [0.1430, .539], [0.1600, .545], [0.1730, .552], [0.1840, .555], [0.1895, .566], [0.1945, .585], [0.1980, .586], [0.2013, .570], [0.2059, .561],
  [0.2176, .564], [0.2302, .556], [0.2344, .546], [0.2479, .543], [0.2630, .531], [0.2664, .520], [0.2815, .514], [0.2865, .517], [0.2991, .503], [0.3092, .498], [0.3142, .485], [0.3285, .478], [0.3436, .470],
  [0.3487, .458], [0.3613, .453], [0.3655, .456], [0.3756, .446], [0.3882, .441], [0.3940, .432], [0.4041, .4285], [0.4117, .4195], [0.4201, .418], [0.4201, .38]]
const RIDGE_NEAR = [
  [-.1, .36], [-.1, .56], [.05, .556], [.075, .540], [.088, .545], [.098, .528], [.112, .523], [.121, .507], [.134, .510], [.143, .492], [.158, .486], [.169, .470], [.183, .468],
  [.196, .452], [.212, .447], [.226, .434], [.244, .430], [.262, .420], [.285, .414], [.285, .36]]
const BOULDER = [
  [.132, .055], [.139, .082], [.1405, .104], [.146, .124], [.152, .143], [.162, .150], [.172, .160], [.185, .159], [.196, .153], [.205, .141], [.215, .131], [.221, .114],
  [.231, .101], [.239, .089], [.247, .078], [.25, .055]]

// ---------- building a field from outlines ----------
const world = (z, poly) => poly.map(([u, v]) => [(u - 0.5) * ASPECT * z, (v - HORIZON) * z + CAM_H])

/** One mass: outline swelling to `depth`, cut into columns `col` wide and strata `strata` tall. */
function mass({ poly, z, depth, swell, col, colDepth, strata = 0, rough = 0.3, seed = 1, lean = 0, front = 0, stretch = 2.6 }) {
  const p = world(z, poly)
  return (x, y, zz) => {
    const s = z / Math.max(zz, 0.1), X = x * s, Y = (y - CAM_H) * s + CAM_H
    let sd = polygonSD(p, X, Y)
    if (sd > col * 1.5) return sd
    const wx = X + fbm(X / col * 0.4, Y / col * 0.25, seed) * col * 0.55, wy = Y + fbm(X / col * 0.3 + 7, Y / col * 0.3, seed) * col
    const big = cells(wx / col, wy / (col * stretch), seed), small = cells(wx / (col * 0.42) + 3, wy / (col * 0.42 * stretch * 0.8), seed + 5)
    sd += (big.a - 0.5) * rough * 0.7 + (small.a - 0.5) * rough * 0.7 + fbm(X / col * 2.2, Y / col * 2.2, seed + 3) * rough * 0.4
    const di = Math.max(-sd, 0)
    let th = depth * (1 - Math.exp(-di / swell)) + front
    // each column is a slab, tilted its own way, split from its neighbour by a fissure
    th += ((big.a - 0.5) * 2 + big.cx * (big.b - 0.5) * 3.6 + big.cy * (big.a - 0.55) * 1.8) * colDepth * sstep(0, swell, di)
    th += ((small.a - 0.5) + small.cx * (small.b - 0.5) * 2.6 + small.cy * (small.a - 0.5)) * colDepth * 0.7 * sstep(0, swell * 0.6, di)
    th -= colDepth * 1.1 * Math.max(0.12, big.b - 0.25) * (1 - sstep(0.0, 0.10, big.edge))
    if (strata) { const q = (Y + X * lean + fbm(X / col * 0.5, Y / col * 0.5, seed + 8) * strata) / strata; th += (q - Math.floor(q) < 0.22 ? -1 : 0.15) * colDepth * 0.15 * sstep(0, swell, di) }
    th += fbm(X / col * 1.5, Y / col * 1.5, seed + 21) * colDepth * 0.28
    return Math.max(sd, (z - th - zz) * 0.55, zz - z - depth * 0.3)
  }
}
const union = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d }

/** Rounded facetted stone: an ellipsoid cut by a few planes. */
function stone(cx, cy, cz, rx, ry, rz, seed, turn = 0) {
  const ct = Math.cos(turn), st = Math.sin(turn)
  const planes = Array.from({ length: 9 }, (_, i) => {
    const a = hash(i, seed, 1) * 6.283, b = hash(i, seed, 2) * 1.5 - 0.35
    return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), 0.40 + 0.38 * hash(i, seed, 3)]
  })
  return (x, y, z) => {
    const ax = (x - cx) / rx, ay = (y - cy) / ry, px = ax * ct + ay * st, py = ay * ct - ax * st, pz = (z - cz) / rz
    let d = Math.hypot(px, py, pz) - 1
    if (d > 1.2) return d * Math.min(rx, ry, rz)
    for (const [nx, ny, nz, o] of planes) d = Math.max(d, px * nx + py * ny + pz * nz - o)
    return (d + fbm(px * 2.4, py * 2.4 + seed, pz * 2.4, 3) * 0.10) * Math.min(rx, ry, rz)
  }
}

// ---------- surface nets ----------
function surfaceNets(f, [x0, y0, z0], [x1, y1, z1], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1
  const v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h)
  const id = new Int32Array(v.length).fill(-1), pos = [], idx = []
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, X = 0, Y = 0, Z = 0
    const c = []
    for (let q = 0; q < 8; q++) c.push(v[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))])
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
      if (c[a] < 0 === c[b] < 0) continue
      const t = c[a] / (c[a] - c[b]); n++
      X += lerp(a & 1, b & 1, t); Y += lerp((a >> 1) & 1, (b >> 1) & 1, t); Z += lerp(a >> 2, b >> 2, t)
    }
    if (n) { id[at(i, j, k)] = pos.length / 3; pos.push(x0 + (i + X / n) * h, y0 + (j + Y / n) * h, z0 + (k + Z / n) * h) }
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s)
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s)
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s)
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) }
}

// ---------- glb ----------
await MeshoptSimplifier.ready
function writeGlb(name, { pos, idx }, keep, error) {
  // never needed: anything facing away from the fixed camera
  const front = []
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], L = Math.hypot(...n) || 1
    const P = [pos[a], pos[a + 1] - CAM_H, pos[a + 2]], D = Math.hypot(...P)
    if ((n[0] * P[0] + n[1] * P[1] + n[2] * P[2]) / (L * D) < 0.25) front.push(idx[i], idx[i + 1], idx[i + 2])
  }
  const [simple] = MeshoptSimplifier.simplify(new Uint32Array(front), pos, 3, Math.floor(front.length * keep / 3) * 3, error, [])
  const map = new Map(), P = [], I = []
  for (const i of simple) { if (!map.has(i)) { map.set(i, P.length / 3); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) } I.push(map.get(i)) }
  const n = P.length / 3, N = new Float32Array(P.length)
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const m = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    for (const q of [a, b, c]) for (let e = 0; e < 3; e++) N[q + e] += m[e]
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]) }
  const mid = lo.map((l, i) => (l + hi[i]) / 2), scale = Math.max(...lo.map((l, i) => (hi[i] - l) / 2))
  const wide = n > 65535, bin = Buffer.alloc(n * 8 + n * 4 + Math.ceil(I.length * (wide ? 4 : 2) / 4) * 4)
  const qlo = [32767, 32767, 32767], qhi = [-32767, -32767, -32767]
  for (let i = 0; i < n; i++) {
    const L = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1
    for (let e = 0; e < 3; e++) {
      const q = Math.round((P[i * 3 + e] - mid[e]) / scale * 32767); qlo[e] = Math.min(qlo[e], q); qhi[e] = Math.max(qhi[e], q)
      bin.writeInt16LE(q, i * 8 + e * 2); bin.writeInt8(Math.round(N[i * 3 + e] / L * 127), n * 8 + i * 4 + e)
    }
  }
  I.forEach((q, i) => wide ? bin.writeUInt32LE(q, n * 12 + i * 4) : bin.writeUInt16LE(q, n * 12 + i * 2))
  const json = {
    asset: { version: '2.0', generator: 'watercolor-beach' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0, translation: mid, scale: [scale, scale, scale] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2 }] }],
    accessors: [
      { bufferView: 0, componentType: 5122, normalized: true, count: n, type: 'VEC3', min: qlo.map(q => q / 32767), max: qhi.map(q => q / 32767) },
      { bufferView: 1, componentType: 5120, normalized: true, count: n, type: 'VEC3' },
      { bufferView: 2, componentType: wide ? 5125 : 5123, count: I.length, type: 'SCALAR' }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: n * 8, byteStride: 8, target: 34962 }, { buffer: 0, byteOffset: n * 8, byteLength: n * 4, byteStride: 4, target: 34962 },
      { buffer: 0, byteOffset: n * 12, byteLength: I.length * (wide ? 4 : 2), target: 34963 }],
    buffers: [{ byteLength: bin.length }],
  }
  let j = JSON.stringify(json); j += ' '.repeat((4 - j.length % 4) % 4)
  const head = Buffer.alloc(20), mid2 = Buffer.alloc(8)
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + bin.length, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16)
  mid2.writeUInt32LE(bin.length, 0); mid2.write('BIN\0', 4)
  writeFileSync(new URL(`${name}.glb`, OUT), Buffer.concat([head, Buffer.from(j), mid2, bin]))
  console.log(`${name}: ${n} vertices, ${I.length / 3} triangles, ${((28 + j.length + bin.length) / 1024).toFixed(0)} KB`)
}
function build(name, field, z, [u0, u1, v0, v1], [near, far], h, keep = 0.35, error = 0.004) {
  if (process.argv[2] && !process.argv.slice(2).includes(name)) return
  const X = u => (u - 0.5) * ASPECT * z, Y = v => (v - HORIZON) * z + CAM_H
  writeGlb(name, surfaceNets(field, [X(u0), Y(v0), z - near], [X(u1), Y(v1), z + far], h), keep, error)
}

// ---------- the masses ----------
mkdirSync(OUT, { recursive: true })
const Z = 100
build('hero', union(0.5,
  mass({ poly: HERO_LEFT, z: Z, depth: 10, swell: 3.2, col: 2.9, colDepth: 1.7, strata: 3.4, lean: 0.12, rough: 0.55, seed: 4, stretch: 4.6 }),
  mass({ poly: HERO_RIGHT, z: Z + 1.5, depth: 10.5, swell: 3.4, col: 3.1, colDepth: 1.8, strata: 3.1, lean: -0.16, rough: 0.55, seed: 11, stretch: 4.2 }),
  mass({ poly: HERO_SKIRT, z: Z - 7, depth: 6, swell: 2.2, col: 2.1, colDepth: 1.3, rough: 0.7, seed: 23, stretch: 0.9 })),
  Z, [.482, .79, .385, .735], [17, 4], 0.18, 0.4)
build('companion', mass({ poly: COMPANION, z: 92, depth: 7, swell: 2.2, col: 2.2, colDepth: 1.3, strata: 2.2, lean: 0.35, rough: 0.5, seed: 31, stretch: 1.7 }),
  92, [.798, .934, .385, .51], [12, 3], 0.18, 0.4)
build('cliff', union(0.25,
  mass({ poly: CLIFF, z: 46, depth: 9, swell: 3.6, col: 2.7, colDepth: 1.7, strata: 2.9, lean: 0.55, rough: 0.5, seed: 43, stretch: 3 }),
  mass({ poly: SPUR_A, z: 41, depth: 7, swell: 2.2, col: 2.0, colDepth: 1.3, strata: 2.1, lean: 0.4, rough: 0.5, seed: 47, stretch: 2.6 }),
  mass({ poly: SPUR_B, z: 42, depth: 6, swell: 1.8, col: 1.7, colDepth: 1.1, strata: 1.8, lean: 0.5, rough: 0.45, seed: 53, stretch: 2.4 })),
  44, [-.03, .22, .33, .76], [17, 3], 0.14, 0.4)
build('ridge-far', mass({ poly: RIDGE_FAR, z: 600, depth: 90, swell: 15, col: 26, colDepth: 13, rough: 0.35, seed: 52, stretch: 2.6 }),
  600, [-.02, .47, .40, .585], [120, 20], 1.6, 0.4)
build('ridge-near', mass({ poly: RIDGE_NEAR, z: 330, depth: 50, swell: 13, col: 12, colDepth: 7, rough: 1.2, seed: 61, stretch: 2.8 }),
  330, [-.02, .295, .39, .57], [70, 12], 0.9, 0.4)
build('boulder', mass({ poly: BOULDER, z: 6.2, depth: 0.62, swell: 0.17, col: 0.27, colDepth: 0.085, strata: 0.3, lean: -0.3, rough: 0.022, seed: 74, stretch: 1.1 }),
  6.2, [.125, .255, .06, .17], [0.95, 0.25], 0.0105, 0.4)

// loose stones: boulders at the cliff's foot, and the low rocks in the shallows
const place = (u, v, w, h, seed, turn) => { // u centre, v waterline, w width in u, h height in v
  const z = CAM_H / (HORIZON - v)
  return stone((u - 0.5) * ASPECT * z, h * z * 0.15, z, w * ASPECT * z / 2, h * z, w * ASPECT * z / 2, seed, turn)
}
const foot = [ // one great block, a slab leaning on it, an upright splinter, then rubble in clusters with sand between
  [.008, .331, .084, .070, 11, .35], [.066, .333, .030, .017, 8, -.3], [.097, .345, .066, .030, 6, -.38], [.134, .347, .016, .010, 14, .6], [.146, .354, .030, .046, 3, .55],
  [.170, .351, .020, .009, 9, .2], [.187, .363, .050, .021, 1, .28], [.216, .366, .013, .009, 5, -.5], [.226, .370, .022, .014, 2, -.45], [.246, .371, .009, .004, 13, 0],
  [.052, .322, .015, .008, 16, .3], [.118, .334, .012, .006, 17, 0], [.158, .342, .008, .004, 18, .4], [.080, .320, .008, .004, 19, 0], [.202, .356, .008, .004, 20, 0]]
const low = [
  [.296, .379, .046, .038, 21, .42], [.327, .377, .015, .009, 22, 0], [.349, .389, .034, .009, 23, .15], [.366, .386, .012, .011, 24, -.6], [.402, .394, .050, .010, 25, -.12], [.433, .392, .012, .005, 26, .3],
  [.448, .383, .020, .006, 27, .1], [.478, .399, .018, .005, 28, 0], [.272, .386, .014, .010, 29, -.4], [.318, .399, .026, .012, 30, .2]]
for (const [name, list] of [['stones', foot], ['shallows', low]]) {
  if (process.argv[2] && !process.argv.slice(2).includes(name)) continue
  const all = { pos: [], idx: [] }
  for (const [u, v, w, h, seed, turn] of list) {
    const z = CAM_H / (HORIZON - v), r = w * ASPECT * z / 2, m = surfaceNets(place(u, v, w, h, seed, turn), [(u - .5) * ASPECT * z - r * 1.3, -h * z * 0.4, z - r * 1.3], [(u - .5) * ASPECT * z + r * 1.3, h * z * 1.4, z + r * 1.3], r / 22)
    const o = all.pos.length / 3; for (const p of m.pos) all.pos.push(p); for (const i of m.idx) all.idx.push(i + o)
  }
  writeGlb(name, { pos: new Float32Array(all.pos), idx: new Uint32Array(all.idx) }, 0.5, 0.002)
}
