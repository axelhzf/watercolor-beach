"""Exports benijo.blend to public/benijo.glb. Never regenerates or saves geometry: hand edits survive.
   Blender --background --python export.py
Every mesh object whose name starts with a known name (Hero, Companion, LowRocks, Cliff, ShoreBoulders,
Boulder, RidgeNear, RidgeFar) is exported. Ray-cast here and stored as vertex colour:
R ambient occlusion, G how much low sun reaches the point, B how much moonlight reaches it.
The two light directions are repeated in src/bakeShaders.ts (y and z swapped); change both together."""
import bpy, sys, os, math, random
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, "benijo.blend"))
REACH = dict(Hero=5, Companion=3, LowRocks=1.6, Cliff=9, ShoreBoulders=1.6, Boulder=.45, RidgeNear=60, RidgeFar=90)
obs = [o for o in bpy.context.scene.objects if o.type == "MESH" and any(o.name.startswith(k) for k in REACH)]
assert obs, "no known meshes in benijo.blend"
dg = bpy.context.evaluated_depsgraph_get()

# cosine-ish hemisphere directions, one fixed set: smooth result, no noise
rnd = random.Random(3)
dirs = []
while len(dirs) < 22:
    v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
    if .2 < v.length < 1: dirs.append(v.normalized())

SUN, MOON = Vector((-.90, -.16, .42)).normalized(), Vector((-.74, -.34, .58)).normalized()
def visibility(tree, p, light, reach):
    hits = 0
    for j in ((0, 0, 0), (.10, .05, 0), (-.05, .10, .06), (.03, -.06, -.09)):
        if tree.ray_cast(p, (light + Vector(j)).normalized(), reach)[0] is not None: hits += 1
    return 1 - hits / 4

for o in bpy.context.selected_objects: o.select_set(False)
for o in obs:
    if o.modifiers:                      # apply on this in-memory copy only
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.convert(target="MESH"); o.select_set(False)
    me = o.data
    me.validate()
    me.calc_loop_triangles()
    mw = o.matrix_world
    co = [mw @ v.co for v in me.vertices]
    tree = BVHTree.FromPolygons(co, [tuple(t.vertices) for t in me.loop_triangles])
    nm = mw.to_3x3().inverted().transposed()
    reach = next(r for k, r in REACH.items() if o.name.startswith(k))
    ao = np.zeros((len(co), 3), np.float32)
    for i, v in enumerate(me.vertices):
        n = (nm @ v.normal).normalized()
        p = co[i] + n * reach * .012
        occ = tot = 0.0
        for d in dirs:
            c = d.dot(n)
            if c < 0: d, c = -d, -c
            tot += c
            hit = tree.ray_cast(p, d, reach)
            if hit[0] is not None: occ += c * (1 - hit[3] / reach * .7)
        ao[i, 0] = 1 - occ / tot if tot > 1e-6 else 1   # isolated vertices have no normal
        ao[i, 1] = visibility(tree, p, SUN, reach * 3)
        ao[i, 2] = visibility(tree, p, MOON, reach * 3)
    # one smoothing step along edges
    ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get("vertices", ed); ed = ed.reshape(-1, 2)
    acc, cnt = ao.copy(), np.ones((len(co), 1), np.float32)
    np.add.at(acc, ed[:, 0], ao[ed[:, 1]]); np.add.at(acc, ed[:, 1], ao[ed[:, 0]])
    np.add.at(cnt, ed[:, 0], 1); np.add.at(cnt, ed[:, 1], 1)
    ao = acc / cnt
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    ca = me.color_attributes.new("AO", "BYTE_COLOR", "POINT")
    ca.data.foreach_set("color", np.concatenate([ao, np.ones_like(ao[:, :1])], 1).ravel())
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0
    print(f"{o.name:14s} ao/sun/moon {ao.mean(0).round(2)}", flush=True)
    o.select_set(True)
out = os.path.join(HERE, "..", "public", "benijo.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
    export_normals=True, export_texcoords=False, export_materials="NONE", export_animations=False,
    export_vertex_color="ACTIVE", export_all_vertex_colors=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14,
    export_draco_normal_quantization=9, export_draco_color_quantization=8)
print("exported", os.path.getsize(out) / 1e6, "MB")
