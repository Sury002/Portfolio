"""Cuts the portrait out of its plain grey backdrop for the studio.

Run:  blender -b --factory-startup -P cutout.py
Writes Assets/Surya-cutout.webp. Only the backdrop and the outline are touched, never the face.
"""
import bpy
import numpy as np
from pathlib import Path

root = Path(__file__).parent
img = bpy.data.images.load(str(root / 'Assets/Surya-original.jpg'))
K = 2
w, h = (img.size[0] // K) // 2 * 2, (img.size[1] // K) // 2 * 2
img.scale(w, h)
px = np.empty(w * h * 4, np.float32)
img.pixels.foreach_get(px)
c = px.reshape(h, w, 4)[::-1, :, :3].copy()  # top row first


def blur(a, r):
    r = int(r)
    for axis in (0, 1):
        pad = [(0, 0)] * a.ndim
        pad[axis] = (r + 1, r)
        s = np.cumsum(np.pad(a, pad, 'edge').astype(np.float64), axis)
        n = a.shape[axis]
        a = (np.take(s, range(2 * r + 1, n + 2 * r + 1), axis) - np.take(s, range(n), axis)) / (2 * r + 1)
    return a.astype(np.float32)


# The backdrop is a smooth gradient: fit it to the area that is certainly empty.
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
u, v = xx / w * 2 - 1, yy / h * 2 - 1
basis = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v, u ** 3, u * u * v, u * v * v, v ** 3], -1)
empty = (xx < w * .22) | ((xx > w * .76) & (yy < h * .42))
for _ in range(3):
    A = basis[empty][::37]
    fit = np.linalg.lstsq(A, c[empty][::37], rcond=None)[0]
    back = basis @ fit
    diff = np.abs(c - back).max(-1)
    empty = empty & (diff < .06)

step = lambda lo, hi, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - lo) / (hi - lo), 0, 1))

# build/matte.webp is a soft outline of him, made once on this machine with @imgly/background-removal-node.
# It knows where he ends; the original pixels say how much grey is left in each one.
m = bpy.data.images.load(str(root / 'build/matte.webp'))
m.scale(w, h)
m.pixels.foreach_get(px)
matte = np.clip(px.reshape(h, w, 4)[::-1, :, 3] / .97, 0, 1)

lum = c.mean(-1)
warmth = np.abs((c[..., 0] - c[..., 2]) - (back[..., 0] - back[..., 2]))
solid = step(.93, .995, blur(matte, 3))


def spread(r):
    """The colour of the solid part of him, carried outwards past the edge."""
    n = blur(blur(solid, r), r)[..., None]
    return blur(blur(c * solid[..., None], r), r) / np.maximum(n, 1e-4)


# Hair, and the lens beside it: the grey shows between strands, so read the opacity from the photo itself.
close = spread(5)
around = spread(16)
hair = step(.36, .24, around.mean(-1)) * step(.50, .47, yy / h)
outer = step(.998, .985, blur(blur(matte, 45), 45))  # never inside the face, such as the light in his eyes
hair *= 1 - step(.09, .16, blur((c[..., 0] - c[..., 2]) - (back[..., 0] - back[..., 2]), 2))  # ear and neck are skin
grey = outer * step(.13, .07, diff) * step(.05, .03, warmth) * step(.50, .47, yy / h)
loose = np.maximum(hair, step(.1, .5, blur(grey, 3)))
blum = back.mean(-1)
gold = step(.02, .075, blur((c[..., 0] - c[..., 2]) - (back[..., 0] - back[..., 2]), 1)) * step(.16, .30, lum)
gold *= (xx > w * .285) & (xx < w * .372) & (yy > h * .24) & (yy < h * .36)
gold = blur(gold, 1)
strands = np.clip((blum - lum - .03) / (blum - .15), 0, 1) ** .9
strands = np.maximum(strands, gold) * step(.02, .25, blur(matte, 5))
near = step(.97, .998, blur(blur(matte, 9), 9)) * (1 - hair)
far = step(.96, .998, blur(blur(matte, 26), 26))  # curls need a wider margin than skin
deep = np.maximum(near, far) * (1 - step(0, .3, blur(step(.24, .14, diff) * step(.06, .04, warmth) * outer * step(.50, .47, yy / h), 3)))
strands = np.maximum(strands, deep)
lens = ((xx > w * .322) & (xx < w * .365) & (yy > h * .27) & (yy < h * .345)) * step(.9, 1, blur(matte, 2))
strands = np.maximum(strands, .2 * blur(lens, 3))  # a trace of glass

# Skin and shirt have a clean edge: follow the outline, a hair's breadth inside it.
edge = step(.35, .95, matte)
alpha = edge * (1 - loose) + strands * loose
a = alpha[..., None]

# Colour: take the grey out of the strands, and let skin and cloth run on to their own edge.
strand = np.clip((c - (1 - a) * back) / np.maximum(a, .08), 0, 1)
dark = np.minimum(strand, .125 + (.1 * step(.7, .95, strands) + .775 * deep)[..., None])
glass = gold[..., None]  # the gold rim keeps its own colour
strand = dark * (1 - glass) + strand * glass
s_ = solid[..., None]
plain = c * s_ + close * (1 - s_)
fg = plain * (1 - loose[..., None]) + strand * loose[..., None]
fg = fg * (1 - deep[..., None]) + c * deep[..., None]  # inside the outline the photo is left as it was

# Settle him into the darker room.
fg = np.clip(fg * .95, 0, 1)

x0, x1 = int(w * .235), int(w * .955)
y0 = 0
out = np.concatenate([fg, a], -1)[y0:, x0:x1]
H, W = out.shape[:2]
res = bpy.data.images.new('cut', W, H, alpha=True)
res.pixels.foreach_set(out[::-1].astype(np.float32).ravel())
res.scale(int(W * 1700 / H), 1700)
s = bpy.context.scene.render.image_settings
s.file_format, s.color_mode, s.quality = 'WEBP', 'RGBA', 90
bpy.context.scene.view_settings.view_transform = 'Standard'
res.filepath_raw = str(root / 'Assets/Surya-cutout.webp')
res.file_format = 'WEBP'
res.save(quality=90)
print('CUT', res.size[:])
