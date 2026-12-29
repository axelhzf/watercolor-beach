"""Shared picture-space maths. The Blender scene IS the picture: camera at (0,0,EYE) looking along +Y."""
import bpy
EYE = 1.6        # camera height above the wet sand, metres
HORIZON = 0.42   # v of the horizon
ASPECT = 1.5

def at(u, v, d):
    """World point that lands on picture coordinate (u, v) at distance d."""
    return ((u - 0.5) * ASPECT * d, d, EYE + (v - HORIZON) * d)

def ground_depth(v):
    return EYE / (HORIZON - v)

def ensure_camera():
    s = bpy.context.scene
    cam = bpy.data.objects.get("PictureCamera")
    if cam is None:
        data = bpy.data.cameras.new("PictureCamera")
        cam = bpy.data.objects.new("PictureCamera", data)
        s.collection.objects.link(cam)
    d = cam.data
    d.sensor_width, d.lens = 36.0, 24.0
    d.shift_x, d.shift_y = 0.0, (0.5 - HORIZON) / ASPECT
    d.clip_start, d.clip_end = 0.1, 5000
    cam.location = (0, 0, EYE)
    cam.rotation_euler = (1.5707963, 0, 0)
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 1440, 960, 100
    return cam
