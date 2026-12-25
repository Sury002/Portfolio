"""Surface detail and the out-of-focus backdrop for the 3D desk.

Run:  blender -b --factory-startup -P detail.py
Writes to build/: grain, leather (normal maps), smudge (roughness), speckle, pages (colour), wall-near, wall-far.
"""
import bpy
import numpy as np
from pathlib import Path

root = Path(__file__).parent
N = 512
rng = np.random.default_rng(7)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.rfftfreq(N) * N, indexing='ij')


def noise(lo, hi, sx=1.0, sy=1.0):
    """Seamless noise holding only the detail between two frequencies (cycles per tile)."""
    f = np.hypot(fx * sx, fy * sy)
    band = np.exp(-(f / hi) ** 2) * (1 - np.exp(-(f / lo) ** 2))
    n = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N, N))) * band, s=(N, N))
    return n / n.std()


def save(name, rgb, quality=88):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h)
    img.pixels.foreach_set(np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    img.filepath_raw, img.file_format = str(root / 'build' / (name + '.webp')), 'WEBP'
    img.save(quality=quality)
    print('SAVED', name)


def normal(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


grey = lambda v: np.repeat(v[..., None], 3, -1)

save('grain', normal(noise(40, 130) + .4 * noise(8, 40), .22), 92)
# Leather: soft pebbles between fine creases.
creases = np.minimum(np.abs(noise(10, 26)), np.abs(noise(14, 30)))
save('leather', normal(np.minimum(creases, .55) * 2.2 + .12 * noise(60, 120), .55), 90)
# Fingerprints and wiping marks: cloudy patches with a few long, faint scratches.
clouds = .5 + .5 * np.tanh(noise(1, 5) * .8 + .3 * noise(6, 20))
wipes = np.clip(noise(3, 60, sx=.12, sy=1) * .5, 0, 1)
save('smudge', grey(np.clip(.86 + .07 * clouds + .06 * wipes + .008 * noise(60, 160), 0, 1)))
save('speckle', grey(np.clip(.62 + .16 * noise(20, 70) + .1 * noise(4, 14) - .45 * (noise(24, 60) > 1.7), .1, 1)))
rows = np.repeat(rng.random((N // 4, 1)), 4, 0)
save('pages', grey(np.clip(.62 + .34 * rows + .04 * noise(2, 60, sx=.05), 0, 1)))

# The backdrop photograph through a wide lens: every bright point opens into a disc.
photo = bpy.data.images.load(str(root / 'Assets/projects/wall.webp'))
w, h = photo.size
px = np.empty(w * h * 4, np.float32)
photo.pixels.foreach_get(px)
c = px.reshape(h, w, 4)[..., :3]
light = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
light = light * (1 + 7 * np.clip((light.max(-1, keepdims=True) - .42) / .58, 0, 1) ** 1.5)  # recover clipped lamps
yy, xx = np.mgrid[-40:41, -40:41]


def lens(radius):
    d = np.hypot(xx, yy)
    disc = np.clip(radius + .5 - d, 0, 1) * (.82 + .18 * np.clip(d / radius, 0, 1) ** 4)
    pad = 60
    a = np.pad(light, ((pad, pad), (pad, pad), (0, 0)), 'reflect')
    H, W = a.shape[:2]
    k = np.zeros((H, W))
    k[:81, :81] = disc / disc.sum()
    k = np.roll(k, (-40, -40), (0, 1))
    K = np.fft.rfft2(k)
    out = np.stack([np.fft.irfft2(np.fft.rfft2(a[..., i]) * K, s=(H, W)) for i in range(3)], -1)[pad:-pad, pad:-pad]
    out = np.clip(out, 0, None)
    out = np.where(out > .6, .6 + .4 * (1 - np.exp(-(out - .6) / .4)), out)
    out = np.where(out <= .0031308, out * 12.92, 1.055 * out ** (1 / 2.4) - .055)
    return out + (rng.random((h, w, 1)) - .5) / 160  # keeps the dark gradients from banding


save('wall-near', lens(2.2), 90)
save('wall-far', lens(11), 86)

# The shading atlas from desk-set.py, packed small.
if (root / 'build/ao.png').exists():
    ao = bpy.data.images.load(str(root / 'build/ao.png'))
    px = np.empty(ao.size[0] * ao.size[1] * 4, np.float32)
    ao.pixels.foreach_get(px)
    save('ao', px.reshape(ao.size[1], ao.size[0], 4)[..., :3], 82)
