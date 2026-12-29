"""Workbench previews from the picture camera: preview.py -- <outPrefix>. Opens benijo.blend read-only."""
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ensure_camera
out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.open_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), "benijo.blend"))
s = bpy.context.scene
ensure_camera()
s.render.engine = "BLENDER_WORKBENCH"
s.render.film_transparent = False
if s.world is None: s.world = bpy.data.worlds.new("World")
s.world.color = (1, 1, 1)
sh = s.display.shading
sh.background_type = "WORLD"
for mode in ("flat", "clay"):
    if mode == "flat":
        sh.light, sh.color_type, sh.single_color = "FLAT", "SINGLE", (0, 0, 0)
    else:
        sh.light, sh.color_type, sh.single_color, sh.show_cavity = "STUDIO", "SINGLE", (.6, .6, .6), True
    s.render.filepath = f"{out}-{mode}.png"
    s.view_settings.view_transform = "Standard"
    bpy.ops.render.render(write_still=True)
