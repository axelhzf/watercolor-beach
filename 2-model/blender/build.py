"""Sculpts every mesh of the picture and saves benijo.blend.
   Blender --background --python build.py -- [--force]
Refuses to overwrite benijo.blend without --force: it may have been edited by hand."""
import bpy, sys, os, math, random
import numpy as np
from mathutils import Vector, noise
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import at, ground_depth, ensure_camera, EYE, HORIZON

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "benijo.blend")
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if os.path.exists(OUT) and "--force" not in args:
    print("REFUSED: benijo.blend exists and may contain hand edits. Pass -- --force to rebuild it.")
    sys.exit(2)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(7)

# ---------------------------------------------------------------- mesh helpers
def new_mesh(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob

def activate(ob):
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob

def join(name, obs):
    activate(obs[0])
    for o in obs: o.select_set(True)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o

def apply_mod(ob, kind, **kw):
    activate(ob)
    m = ob.modifiers.new("m", kind)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)

def remesh(ob, voxel):
    apply_mod(ob, "REMESH", mode="VOXEL", voxel_size=voxel, adaptivity=0.0)

def reduce_to(ob, tris):
    ob.data.calc_loop_triangles()
    n = len(ob.data.loop_triangles)
    if n > tris: apply_mod(ob, "DECIMATE", ratio=tris / n)

def displace(ob, fn, smooth=6):
    """Move every vertex by fn(position, normal) -> offset vector."""
    me = ob.data
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co)
    no = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", no)
    co = co.reshape(-1, 3); no = no.reshape(-1, 3)
    ne = len(me.edges)
    ed = np.empty(ne * 2, np.int32); me.edges.foreach_get("vertices", ed); ed = ed.reshape(-1, 2)
    for _ in range(smooth):
        acc = no.copy()
        np.add.at(acc, ed[:, 0], no[ed[:, 1]]); np.add.at(acc, ed[:, 1], no[ed[:, 0]])
        no = acc / np.maximum(1e-6, np.linalg.norm(acc, axis=1, keepdims=True))
    out = co.copy()
    for i in range(n):
        p = Vector(co[i].tolist()); q = Vector(no[i].tolist())
        out[i] += np.array(fn(p, q), np.float32)
    me.vertices.foreach_set("co", out.ravel())
    me.update()

def lerp_table(tab, x):
    for (a, b) in zip(tab, tab[1:]):
        if x <= b[0]:
            k = 0 if b[0] == a[0] else max(0, (x - a[0]) / (b[0] - a[0]))
            return [p + (q - p) * k for p, q in zip(a[1:], b[1:])]
    return list(tab[-1][1:])

# ------------------------------------------------------------- rock vocabulary
def cell_step(p, sx, sz, warp=0.25, seed=0.0):
    """Blocky offset: each voronoi block of the basalt sits a little in or out and its face is tilted
    its own way, like chisel cuts. Tall blocks = columns. Returns (offset -0.5..0.5, joint 0..1)."""
    w = noise.noise_vector(p * 0.55 + Vector((seed, 0, 0))) * warp
    q = Vector(((p.x + w.x) * sx + seed, (p.y + w.y) * sx, (p.z + w.z) * sz))
    d, pts = noise.voronoi(q)
    c = pts[0]
    k = c * 7.31 + Vector((0.37, 0.11, 0.73))
    h = noise.cell(k) - 0.5
    t = Vector((noise.cell(k + Vector((5, 0, 0))) - .5, noise.cell(k + Vector((0, 5, 0))) - .5, noise.cell(k + Vector((0, 0, 5))) - .5))
    crack = min(1.0, (d[1] - d[0]) * 5.0)
    return max(-.6, min(.6, h * 0.6 + (q - c).dot(t) * 0.95)), crack

def ridged(x, y, z):
    """0 in the gullies, 1 on the ribs."""
    n = noise.noise(Vector((x, y, z)))
    return 1 - min(1, abs(n) * 2.6)

def facet(ob, n_seeds, tall=.4, amount=.92, step=.12, jitter=.10, reach=.6, seed=1, upright=.55, relax=2, slim=None):
    """Breaks the surface into flat slabs. Vertices are grouped around seeds (groups are taller than wide),
    and every group is pressed onto one plane of its own: flat broken faces meeting in edges and ledges."""
    rng = np.random.default_rng(seed)
    me = ob.data; n = len(me.vertices)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    no = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", no); no = no.reshape(-1, 3)
    m = np.array([1, 1, tall], np.float32)
    size = float(np.sqrt(np.ptp(co[:, 0]) * np.ptp(co[:, 2]) / n_seeds))
    feat = np.concatenate([co * m, no * size * .9], 1)
    # spread the seeds: best of a few random candidates
    pick = [int(rng.integers(n))]; dist = ((feat - feat[pick[0]]) ** 2).sum(1)
    for _ in range(n_seeds - 1):
        cand = rng.integers(0, n, 12); i = int(cand[np.argmax(dist[cand])]); pick.append(i)
        dist = np.minimum(dist, ((feat - feat[i]) ** 2).sum(1))
    for it in range(relax + 1):
        cen = feat[pick] if it == 0 else cen
        lab = np.empty(n, np.int32)
        for a in range(0, n, 8000): lab[a:a + 8000] = ((feat[a:a + 8000, None] - cen[None]) ** 2).sum(2).argmin(1)
        if it < relax:
            cnt = np.maximum(1, np.bincount(lab, minlength=n_seeds))
            cen = np.stack([np.bincount(lab, feat[:, k], n_seeds) / cnt for k in range(6)], 1).astype(np.float32)
    cnt = np.maximum(1, np.bincount(lab, minlength=n_seeds))
    c0 = np.stack([np.bincount(lab, co[:, k], n_seeds) / cnt for k in range(3)], 1)
    nn = np.stack([np.bincount(lab, no[:, k], n_seeds) / cnt for k in range(3)], 1)
    nn += rng.normal(0, jitter, nn.shape)
    steep = np.abs(nn[:, 2]) < .75
    nn[steep, 2] *= 1 - upright                                        # faces prefer to stand
    nn /= np.maximum(1e-6, np.linalg.norm(nn, axis=1, keepdims=True))
    off = rng.uniform(-step, step, n_seeds)
    d = ((co - c0[lab]) * nn[lab]).sum(1) - off[lab]
    d = np.clip(d, -reach, reach) * amount
    if slim is not None: d *= np.array([slim(p) for p in co], np.float32)
    co = co - nn[lab] * d[:, None]
    me.vertices.foreach_set("co", co.astype(np.float32).ravel()); me.update()

def block(name, corners):
    """Convex broken block from corner points (u, h above base, metres of depth) at the hero's distance."""
    import bmesh
    bm = bmesh.new()
    for u, h, dy in corners:
        x, y, z = at(u, HORIZON + h - EYE / D, D); bm.verts.new((x, y + dy, z))
    hull = bmesh.ops.convex_hull(bm, input=bm.verts)
    junk = list({e for e in hull["geom_interior"] + hull["geom_unused"] if isinstance(e, bmesh.types.BMVert)})
    if junk: bmesh.ops.delete(bm, geom=junk, context="VERTS")
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    return ob

def cracks(ob, lines):
    """Deep, narrow, nearly vertical clefts: (x at foot, x at top, z foot, z top, half width, depth)."""
    def fn(p, n):
        if n.y > .25: return Vector((0, 0, 0))
        cut = 0
        for x0, x1, z0, z1, w, dep in lines:
            if not z0 < p.z < z1: continue
            k = (p.z - z0) / (z1 - z0)
            jag = .22 * (noise.cell(Vector((x0 * 3, 0, p.z * .55))) - .5) + .10 * noise.noise(Vector((x0, 1, p.z * 1.3)))
            e = abs(p.x - (x0 + (x1 - x0) * k + jag)) / (w * (.35 + .65 * math.sin(math.pi * min(1, k + .15))))
            if e < 1: cut = max(cut, (1 - e) ** .7 * dep)
        return Vector((0, cut, 0))
    displace(ob, fn, smooth=0)

def rock_skin(scale, columns=1.0, blocks=1.0, base_z=0.0, height=10.0, seed=0.0):
    def fn(p, n):
        side = 1 - abs(n.z) * 0.6
        h1, c1 = cell_step(p, 0.36 / scale, 0.17 / scale, 0.9 * scale, seed)
        h2, c2 = cell_step(p, 0.85 / scale, 0.42 / scale, 0.3 * scale, seed + 9)
        h3, c3 = cell_step(p, 1.9 / scale, 1.2 / scale, 0.1 * scale, seed + 17)
        fis = noise.noise(Vector((p.x * 0.7 / scale + seed, p.y * 0.7 / scale, p.z * 0.09 / scale)))
        fis = -max(0.0, 0.16 - abs(fis) * 1.8) * 2.0                       # long vertical fissures
        big, small = blocks * h1 * 0.95, blocks * (h2 * 0.62 + h3 * 0.30)
        d = big + small
        d -= ((1 - c1) * 0.10 + (1 - c2) * 0.08) * columns
        d += fis * columns * side + 0.10
        # relief goes mostly into depth; the outline only takes the small blocks, so it stays as drawn
        e = big * .35 + small * 1.0 + fis * columns * side * .5
        return Vector((n.x * e, n.y * d, n.z * e * .8)) * scale
    return fn

def loft(name, table, d, depth_ratio=0.9, y_off=0.0, exponent=2.7, ring=72, rows=110, twist=0.0, seed=0.0, max_depth=99):
    """Stack of super-ellipses. table rows are (h, uLeft, uRight[, yShift]) with h in picture height from base."""
    vs, fs = [], []
    h0, h1 = table[0][0], table[-1][0]
    for r in range(rows + 1):
        h = h0 + (h1 - h0) * r / rows
        row = lerp_table(table, h)
        ul, ur = row[0], row[1]
        ys = row[2] if len(row) > 2 else 0.0
        cx, hw = (ul + ur) / 2, max(0.0004, (ur - ul) / 2)
        hd = min(hw * 1.5 * d * depth_ratio, max_depth)
        for k in range(ring):
            a = 2 * math.pi * k / ring + twist * h
            c, s = math.cos(a), math.sin(a)
            m = (abs(c) ** exponent + abs(s) ** exponent) ** (-1 / exponent)
            x, y, z = at(cx + hw * c * m, HORIZON + h - EYE / d, d)
            vs.append((x, d + y_off + ys + hd * s * m, z))
    for r in range(rows):
        for k in range(ring):
            a, b = r * ring + k, r * ring + (k + 1) % ring
            fs.append((a, b, b + ring, a + ring))
    fs.append(tuple(range(ring - 1, -1, -1)))
    fs.append(tuple(rows * ring + k for k in range(ring)))
    return new_mesh(name, vs, fs)

# ------------------------------------------------------------------- hero rock
D = 46.0                      # its distance; base therefore sits at v = 0.385
FULL = 0.72 - (HORIZON - EYE / D)
def U(px): return 0.50 + (px - 1078) * 0.000394     # outline drafting units -> u

def tab(rows):
    return [(h * FULL, U(a), U(b)) + tuple(rest) for h, a, b, *rest in rows]

def slab(h0, h1, a0, b0, a1, b1, y0, y1, tilt):
    """A standing splinter: footprint a0..b0, top a1..b1 with a slanting break."""
    p = [(a0,h0,y0),(b0,h0,y0),(a0,h0,y1),(b0,h0,y1),(a0+6,h0+(h1-h0)*.62,y0+.1),(b0-3,h0+(h1-h0)*.70,y0+.15),(a0+8,h0+(h1-h0)*.6,y1-.1),
         (a1,h1+min(0,tilt),y0+.3),(b1,h1-max(0,tilt),y0+.4),(a1+4,h1+min(0,tilt)*.8,y1-.4),(b1-3,h1-max(0,tilt)*.9,y1-.5)]
    return block("slab", [(U(a), h * FULL, y) for a, h, y in p])

def hero():
    parts = [
        # left tower: leaning block, body then the set-back right half that carries the last tooth
        loft("LT", tab([(-.05,1108,1405),(0,1118,1400),(.10,1130,1392),(.22,1143,1375),(.34,1148,1352),(.42,1150,1338),(.50,1147,1330),(.545,1150,1325),(.60,1158,1320),(.655,1168,1312),(.685,1184,1302),(.70,1198,1285)]), D, .82, -0.6),
        loft("LTr", tab([(-.05,1280,1430),(.2,1285,1418),(.36,1290,1398),(.43,1296,1390),(.52,1300,1383),(.60,1303,1380),(.655,1312,1378),(.675,1322,1374)]), D, 1.5, 1.6),
        loft("LTb", tab([(-.05,1085,1215),(.10,1100,1212),(.22,1130,1208),(.33,1146,1202),(.44,1160,1195)]), D, 1.7, -2.6, 2.3),
        # saddle under the notch
        loft("saddle", tab([(-.05,1330,1480),(.2,1340,1470),(.36,1360,1450),(.405,1385,1425)]), D, 1.2, 1.2),
        # right tower
        loft("RT", tab([(-.05,1400,1716),(0,1402,1708),(.12,1405,1694),(.25,1408,1682),(.36,1412,1674),(.45,1428,1674),(.53,1462,1676),(.60,1480,1676),(.665,1486,1672),(.70,1488,1666),(.715,1490,1650),(.755,1493,1642),(.77,1495,1618),(.80,1497,1612),(.815,1500,1590),(.845,1505,1582),(.86,1508,1566),(.905,1515,1556)]), D, .8, 0.0, 3.0),
        loft("RTshoulder", tab([(-.05,1392,1520),(.15,1396,1520),(.32,1402,1515),(.43,1408,1508),(.50,1420,1500),(.545,1440,1492),(.56,1460,1486)]), D, 1.5, -1.8),
        loft("RTrib", tab([(-.05,1535,1660),(.12,1540,1650),(.30,1552,1640),(.46,1566,1636),(.60,1580,1630),(.68,1590,1622)]), D, 1.3, -.7, 2.2),
        # rubble skirts and the reef shelf in front
        loft("skirtL", tab([(-.05,1050,1230),(0,1078,1228),(.03,1096,1222),(.075,1114,1212),(.13,1130,1200),(.19,1146,1185)]), D, 1.3, -1.2, 2.2, rows=50),
        loft("skirtR", tab([(-.05,1620,1800),(0,1630,1764),(.02,1640,1738),(.05,1650,1716),(.10,1655,1700)]), D, .9, -1.0, 2.2, rows=50),
        loft("reef", tab([(-.05,1190,1720),(0,1215,1690),(.022,1260,1640),(.045,1330,1600),(.06,1400,1560)]), D, .26, -4.2, 2.2, rows=40),
    ]
    ob = join("Hero", parts)
    remesh(ob, 0.13)
    H = FULL * D
    X = lambda px: at(U(px), 0, D)[0]
    facet(ob, 105, tall=.34, amount=.95, step=.30, jitter=.16, reach=1.1, seed=5)
    remesh(ob, 0.11)
    cracks(ob, [(X(1262),X(1282),H*.06,H*.62,.30,1.5),(X(1196),X(1212),H*.10,H*.50,.20,.9),(X(1338),X(1322),H*.05,H*.60,.42,2.0),
                (X(1512),X(1520),H*.08,H*.66,.32,1.6),(X(1600),X(1574),H*.12,H*.74,.24,1.2),(X(1450),X(1474),H*.06,H*.40,.22,1.0),(X(1652),X(1640),H*.05,H*.55,.20,.8)])
    remesh(ob, 0.10)
    facet(ob, 620, tall=.42, amount=.92, step=.17, jitter=.15, reach=.45, seed=9, relax=1)
    # splinters, neck and knob join late so that no pass rounds them off
    ob = join("Hero", [ob,
        slab(.56,.742, 1186,1262, 1204,1246, -1.0, 1.0, -.030),
        slab(.54,.800, 1258,1326, 1274,1302, -.7, 1.3, .024),
        slab(.50,.782, 1324,1388, 1346,1376, .4, 2.0, -.034),
        # neck and knob, the chess piece
        loft("neck", tab([(.84,1502,1568),(.89,1512,1558),(.915,1518,1553),(.955,1521,1551)]), D, 1.0, 0.1, 4.0, rows=30),
        block("knob", [(U(a), h * FULL, y) for a, h, y in [(1516,.936,.05),(1551,.922,-.60),(1518,.936,.6),(1552,.922,.5),(1507,.982,.0),(1510,.984,.6),(1542,1.003,-.50),(1545,1.0,.4),(1559,.957,-.62),(1560,.958,.35)]]),
    ])
    remesh(ob, 0.075)
    facet(ob, 1500, tall=.6, amount=.88, step=.085, jitter=.16, reach=.22, seed=12, relax=0,
          slim=lambda p: .12 if p[2] > H * .925 else 1.0)              # the knob keeps its clean breaks
    remesh(ob, 0.07)
    reduce_to(ob, 130000)
    return ob

# --------------------------------------------------------- companion, low rocks
def companion():
    d = 52.0
    F = 0.50 - (HORIZON - EYE / d)
    t = lambda rows: [(h * F, .81 + (u0 - .757) * .957, .81 + (u1 - .757) * .957) for h, u0, u1 in rows]
    k = lambda rows: t([(h, .757 + a * .115, .757 + c * .115) for h, a, c in rows])      # a, c run 0..1 along its base
    ob = join("Companion", [
        loft("base", k([(-.12,-.05,1.10),(0,0,.99),(.14,.05,.90),(.26,.09,.80),(.36,.12,.66)]), d, .55, 0, 3.0),
        loft("peak", k([(0,.03,.60),(.3,.10,.56),(.60,.15,.50),(.80,.185,.44),(.93,.205,.37),(1.0,.23,.33)]), d, .9, 0, 3.4),
        loft("second", k([(0,.30,.70),(.5,.34,.62),(.74,.37,.575),(.86,.40,.53)]), d, .9, .5, 3.4),
        loft("step1", k([(0,.45,.82),(.4,.50,.77),(.57,.53,.73),(.62,.55,.69)]), d, .9, .1, 3.4),
        loft("step2", k([(0,.60,.95),(.24,.68,.92),(.37,.73,.89),(.41,.76,.86)]), d, .9, -.3, 3.4),
        loft("toe", k([(-.12,-.08,1.22),(0,.05,1.07),(.05,.15,.97),(.08,.3,.86)]), d, .3, -1.6, 2.2),
    ])
    remesh(ob, 0.11)
    facet(ob, 46, tall=.6, amount=.95, step=.16, jitter=.16, reach=.7, seed=3)
    remesh(ob, 0.09)
    facet(ob, 230, tall=.6, amount=.9, step=.05, jitter=.10, reach=.25, seed=4, relax=1)
    remesh(ob, 0.08)
    reduce_to(ob, 36000)
    return ob

def low_rock(name, u0, u1, vbase, vtop, seed, lean=0.0, depth=0.9):
    d = ground_depth(vbase)
    h = vtop - vbase
    w = u1 - u0
    c = (u0 + u1) / 2 + lean * w
    ob = loft(name, [(-.25*h,u0-.04*w,u1+.04*w),(0,u0,u1),(.35*h,u0+.07*w,u1-.10*w),(.7*h,c-.32*w,c+.24*w),(.93*h,c-.2*w,c+.12*w),(h,c-.08*w,c+.05*w)], d, depth, rows=40)
    s = w * 1.5 * d / 9.0
    remesh(ob, max(0.05, s * 0.16))
    facet(ob, 34, tall=.8, amount=.95, step=s * .16, jitter=.2, reach=s * .8, seed=seed)
    remesh(ob, max(0.04, s * 0.11))
    reduce_to(ob, 9000)
    return ob

def low_rocks():
    r = [
        low_rock("l1", .292, .334, .3775, .4125, 41, -.05),
        low_rock("l2", .340, .366, .3790, .3960, 42, .1),
        low_rock("l3", .372, .428, .3885, .4040, 43, -.12, .5),
        low_rock("l4", .436, .456, .3900, .4000, 44, .1),
        low_rock("l5", .398, .421, .3660, .3790, 45, .05),
        low_rock("l6", .250, .286, .3800, .3990, 46, .12, .6),
    ]
    return join("LowRocks", r)

# ----------------------------------------------------------------------- cliff
def interp(pts, x):
    for a, b in zip(pts, pts[1:]):
        if x <= b[0]:
            k = max(0, (x - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * k
    return pts[-1][1]

def cliff():
    crest = [(-.10,.790),(-.03,.745),(0,.722),(.018,.712),(.030,.688),(.050,.672),(.060,.640),(.075,.628),(.092,.600),(.104,.560),(.118,.548),
             (.130,.520),(.142,.507),(.150,.474),(.160,.462),(.166,.471),(.172,.468),(.178,.436),(.186,.420),(.196,.396),(.206,.374),(.216,.360)]
    foot = lambda u: 0.3655 - max(0.0, .216 - u) * 0.17
    nu, ns = 330, 210
    vs, fs = [], []
    for j in range(ns + 1):
        s = j / ns
        for i in range(nu + 1):
            u = -.08 + (.216 + .08) * i / nu
            vc = interp(crest, u) + 0.005 * noise.noise(Vector((u * 90, 0, 3))) + .003 * noise.noise(Vector((u * 260, 1, 3)))
            vf = foot(u) - .006
            df = ground_depth(foot(u))
            dc = df + 14 + 26 * max(0, .216 - u) / .216
            # gullies: ribs running down the face, wandering, spreading to the right as they fall
            x = u - (s - .5) * .050 * (1 + 2 * (.216 - u)) + .011 * noise.noise(Vector((u * 16, s * 2.2, 2)))
            rib0 = ridged(x * 10 + .4, s * .4, 12.0)
            rib = ridged(x * 23, s * .7, 5.0)
            rib2 = ridged(x * 52 + 3, s * 1.7, 8.0)
            fade = min(1, s * 7) ** .7 * min(1, (1 - s) * 9)
            d = dc + (df - dc) * (s ** .85)
            v = vc + (vf - vc) * (s ** 1.08)
            d -= fade * (rib0 * 3.6 + rib * 5.6 + rib2 * 1.7)
            # slanting erosion: fine rills cut across the ribs at a steep angle, no level courses anywhere
            x3 = u - (s - .5) * .16 + .02 * noise.noise(Vector((u * 20, s * 3, 31)))
            slip = ridged(x3 * 34, s * 2.0, 21.0)
            d -= (slip * 2.0 + 3.0 * noise.noise(Vector((u * 26 + s * 5, s * 4.2, 27)))) * min(1, fade * 1.4)
            vs.append(at(u, v, d))
    w = nu + 1
    for j in range(ns):
        for i in range(nu):
            a = j * w + i
            fs.append((a, a + w, a + w + 1, a + 1))
    ob = new_mesh("Cliff", vs, fs)
    reduce_to(ob, 80000)
    return ob

def boulder(d, u, vbase, wu, hv, seed, sub=3, flat=.8, squash=None):
    """Angular block: convex hull of random points, softened and pitted."""
    import bmesh
    rnd = random.Random(seed)
    bm = bmesh.new()
    for _ in range(15):
        a, z = rnd.uniform(0, 6.283), rnd.uniform(-.7, 1)
        r = math.sqrt(max(.05, 1 - (z * .86) ** 2)) * rnd.uniform(.82, 1.0)
        bm.verts.new((r * math.cos(a), r * math.sin(a), z))
    hull = bmesh.ops.convex_hull(bm, input=bm.verts)
    junk = list({e for e in hull["geom_interior"] + hull["geom_unused"] if isinstance(e, bmesh.types.BMVert)})
    if junk: bmesh.ops.delete(bm, geom=junk, context="VERTS")
    me = bpy.data.meshes.new("b"); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("b", me); scene.collection.objects.link(ob)
    x, y, z = at(u, vbase, d)
    sx, sz = wu * .75 * d, hv * d
    for v in me.vertices:
        v.co = Vector((v.co.x * sx, v.co.y * sx * flat, max(-.35, v.co.z) * sz))
        v.co += Vector((x, y, z))
    return ob, sx

def shore_boulders():
    rnd = random.Random(12)
    obs = []
    for i in range(74):
        u = rnd.uniform(-.03, .262) if i > 9 else rnd.uniform(.14, .268)
        vb = 0.3625 - max(0, .216 - u) * .17 - abs(rnd.gauss(0, .006)) + (.003 if u > .2 else 0)
        d = ground_depth(vb)
        w = rnd.choice([.007, .009, .012, .016, .022, .034]) * (1 if u < .215 else .7)
        o, s = boulder(d, u, vb, w, w * rnd.uniform(.55, .95), 100 + i)
        apply_mod(o, "SUBSURF", levels=3, render_levels=3, subdivision_type="SIMPLE")
        apply_mod(o, "SMOOTH", factor=.4, iterations=2)
        facet(o, 16, tall=.9, amount=.9, step=s * .05, jitter=.12, reach=s * .3, seed=i + 1)
        obs.append(o)
    ob = join("ShoreBoulders", obs)
    reduce_to(ob, 42000)
    return ob

def foreground_boulder():
    """A squat block with a flat sloping top and broken corners, like the one that sits on this beach."""
    import bmesh
    d = ground_depth(.090)
    P = [  # u, v, metres toward (-) or away (+) from the eye
        (.140,.080,.05),(.143,.122,.10),(.150,.140,.25),(.158,.146,-.12),(.176,.160,.32),(.171,.154,-.05),(.198,.162,.30),
        (.205,.152,-.16),(.213,.146,.22),(.222,.128,-.10),(.236,.106,.10),(.246,.080,.0),(.149,.080,-.26),(.156,.120,-.27),
        (.188,.080,-.40),(.193,.132,-.33),(.222,.080,-.30),(.216,.112,-.31),(.16,.08,.5),(.22,.08,.45)]
    bm = bmesh.new()
    for u, v, dy in P:
        x, y, z = at(u, v, d); bm.verts.new((x, y + dy, z))
    hull = bmesh.ops.convex_hull(bm, input=bm.verts)
    junk = list({e for e in hull["geom_interior"] + hull["geom_unused"] if isinstance(e, bmesh.types.BMVert)})
    if junk: bmesh.ops.delete(bm, geom=junk, context="VERTS")
    me = bpy.data.meshes.new("Boulder"); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("Boulder", me); scene.collection.objects.link(ob)
    remesh(ob, .014)
    apply_mod(ob, "SMOOTH", factor=.5, iterations=2)
    facet(ob, 30, tall=.8, amount=.92, step=.022, jitter=.10, reach=.09, seed=8)
    remesh(ob, .0125)
    facet(ob, 170, tall=.8, amount=.85, step=.008, jitter=.09, reach=.03, seed=6, relax=1)
    remesh(ob, .0125)
    reduce_to(ob, 24000)
    return ob

# ------------------------------------------------------------------- far ridge
def ridge(name, crest, d, spurs, seed, amp, u0, u1):
    nu, ns = 420, 90
    vs, fs = [], []
    sea = HORIZON - .0035
    for j in range(ns + 1):
        s = j / ns
        for i in range(nu + 1):
            u = u0 + (u1 - u0) * i / nu
            jag = amp * (noise.noise(Vector((u * 60, seed, 0))) * .6 + abs(noise.noise(Vector((u * 130, seed, 4)))) * .55 + noise.noise(Vector((u * 300, seed, 9))) * .25)
            c0 = interp(crest, u)
            tall = min(1, (c0 - sea) / .05)
            vc = max(sea + .0005, c0 + jag * tall * (1 - s) ** 5)
            x = u - s * .050 * tall                                    # spurs lean right towards the sea
            rib = ridged(x * spurs, s * .45, seed)
            rib2 = ridged(x * spurs * 2.7, s * 1.3, seed + 3)
            f = min(1, s * 3) ** .7 * (1 - s * .5) * tall
            v = vc + (sea - vc) * s ** .95
            dd = d * (1 - .20 * s * tall) - d * f * (rib * .10 + rib2 * .035)
            vs.append(at(u, v, dd))
    w = nu + 1
    for j in range(ns):
        for i in range(nu):
            a = j * w + i
            fs.append((a, a + w, a + w + 1, a + 1))
    return new_mesh(name, vs, fs)

hero(); print("hero done", flush=True)
companion(); low_rocks(); print("low rocks done", flush=True)
cliff(); shore_boulders(); foreground_boulder(); print("shore done", flush=True)
ridge("RidgeNear", [(.05,.560),(.085,.556),(.105,.543),(.12,.552),(.135,.546),(.15,.523),(.172,.527),(.19,.519),(.2067,.505),(.2218,.509),(.2369,.494),(.252,.487),(.2712,.476),(.288,.462),(.3089,.452),(.3215,.440),(.3358,.434),(.3508,.426),(.3634,.4165)], 330, 24, 2.0, .013, .05, .3645)
ridge("RidgeFar", [(.1,.530),(.15,.538),(.17,.541),(.184,.548),(.1925,.557),(.1985,.571),(.2017,.573),(.208,.560),(.2184,.552),(.2377,.549),(.252,.543),(.267,.531),(.2813,.520),(.2939,.513),(.3056,.499),(.3215,.489),(.3358,.477),(.3492,.466),(.3609,.460),(.371,.446),(.3844,.439),(.3978,.430),(.4095,.424),(.4196,.4165)], 520, 19, 6.0, .010, .10, .420)

for o in list(scene.objects):
    if o.type == "MESH":
        o.data.polygons.foreach_set("use_smooth", [o.name not in ("x",)] * len(o.data.polygons))
        o.data.update()
        o.data.calc_loop_triangles()
        print(f"{o.name:16s} {len(o.data.vertices):7d} verts {len(o.data.loop_triangles):7d} tris")
ensure_camera()
if bpy.data.worlds.get("World") is None: scene.world = bpy.data.worlds.new("World")
bpy.context.preferences.filepaths.save_version = 0   # no benijo.blend1 backups
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("saved", OUT)
