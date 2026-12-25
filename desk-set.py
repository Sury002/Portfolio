"""Models the desk set and bakes the desk surface.

Run:  blender -b --factory-startup -P desk-set.py            (models only)
      blender -b --factory-startup -P desk-set.py -- bake    (models + desk textures)
      blender -b --factory-startup -P desk-set.py -- ao      (models + soft shading of every object, build/ao.png)

Axes: X right, Y up, Z towards the viewer. The desk top is y = 0.
Writes build/studio.glb, build/keys.json and, with `bake`, build/desk.png + build/desk-rough.png.
"""
import bpy, json, math, sys
import numpy as np
from math import sin, cos, pi, radians
from mathutils import Matrix, Vector, Euler
from pathlib import Path

root = Path(__file__).parent
out = root / 'build'
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------------------------------------------------------------- materials
# name: (hex colour, metalness, roughness)
PAINTS = dict(
    alloy=('8e939c', 1, .34), alloyDark=('5d626c', 1, .3), titanium=('8c8a86', 1, .3),
    glass=('050608', .1, .06), backglass=('23262e', .35, .3), rubber=('101114', 0, .85),
    key=('121317', .05, .52), well=('07080b', 0, .8), shell=('1b1d23', .1, .46),
    accent=('2f5bff', .1, .35), lens=('0a1026', .6, .05), glaze=('1d2230', .05, .2),
    coffee=('1c0b04', 0, .08), stick=('14151a', 0, .7), paper=('d9d4c8', 0, .9),
    cover=('17233f', 0, .62), dark=('030304', 0, .6),
    satin=('24272f', .25, .36), leaf=('2f6b3c', 0, .5), leafEdge=('9fae5a', 0, .5), soil=('120b07', 0, .95),
    bulb=('ffd9a8', 0, .5), cork=('6b4a2c', 0, .9),
)
MATS = {}
for name, (color, metal, rough) in PAINTS.items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = tuple((v / 255) ** 2.2 for v in bytes.fromhex(color)) + (1,)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    MATS[name] = m


def T(x=0, y=0, z=0, rx=0, ry=0, rz=0):
    return Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4()


FLAT = T(rx=-pi / 2)  # a slab's front (+z) becomes its top (+y)


def rounded(w, h, r, steps=8):
    """Outline points with outward normals, counter-clockwise."""
    pts = []
    for k, (a, c) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for j in range(steps + 1):
            t = (k + j / steps) * pi / 2
            pts.append((a * (w / 2 - r) + cos(t) * r, c * (h / 2 - r) + sin(t) * r, cos(t), sin(t)))
    return pts


class Model:
    """Collects primitives into one mesh with a slot per material."""

    def __init__(self, name):
        self.name, self.v, self.n, self.f, self.m, self.tag, self.slots = name, [], [], [], [], [], []
        self.tint = {}  # vertex index -> linear colour

    def add(self, verts, norms, faces, mat, M=Matrix(), tag=0):
        if mat not in self.slots:
            self.slots.append(mat)
        slot, base, R = self.slots.index(mat), len(self.v), M.to_3x3()
        self.v += [tuple(M @ Vector(p)) for p in verts]
        self.n += [tuple((R @ Vector(p)).normalized()) for p in norms]
        self.f += [tuple(base + i for i in face) for face in faces]
        self.m += [slot] * len(faces)
        self.tag += [tag] * len(verts)

    def slab(self, outline, z0, z1, mat, M=Matrix(), front=.03, back=None, seg=4, hole=None, caps=(True, True), tag=0):
        """Extruded outline with rolled edges. `hole` is an outline cut from the front cap."""
        back = front if back is None else back
        n, verts, norms, faces, rings = len(outline), [], [], [], []
        for j in range(seg + 1):
            t = (seg - j) / seg * pi / 2
            rings.append((back * (1 - cos(t)), z0 + back * (1 - sin(t)), cos(t), -sin(t)))
        for j in range(seg + 1):
            t = j / seg * pi / 2
            rings.append((front * (1 - cos(t)), z1 - front * (1 - sin(t)), cos(t), sin(t)))
        for inset, z, nr, nz in rings:
            for x, y, nx, ny in outline:
                verts.append((x - nx * inset, y - ny * inset, z))
                norms.append((nx * nr, ny * nr, nz))
        for k in range(len(rings) - 1):
            for i in range(n):
                a, c = k * n + i, k * n + (i + 1) % n
                faces.append((a, c, c + n, a + n))
        if caps[0]:
            faces.append(tuple(reversed(range(n))))
        last = (len(rings) - 1) * n
        if hole:
            start = len(verts)
            for x, y, _, _ in hole:
                verts.append((x, y, z1))
                norms.append((0, 0, 1))
            for i in range(n):
                j = (i + 1) % n
                faces.append((last + i, last + j, start + j, start + i))
        elif caps[1]:
            faces.append(tuple(range(last, last + n)))
        self.add(verts, norms, faces, mat, M, tag)

    def recess(self, outline, z, depth, wall, floor, M=Matrix()):
        n = len(outline)
        v = [(x, y, z) for x, y, _, _ in outline] + [(x, y, z - depth) for x, y, _, _ in outline]
        nn = [(-a, -b, 0) for _, _, a, b in outline] * 2
        self.add(v, nn, [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], wall, M)
        self.add(v[n:], [(0, 0, 1)] * n, [tuple(range(n))], floor, M)

    def grid(self, fn, nu, nv, mat, M=Matrix(), wrap=True):
        """Smooth parametric surface; normals by finite difference."""
        cols = nu if wrap else nu + 1
        P = [[Vector(fn(i / nu, j / nv)) for i in range(cols)] for j in range(nv + 1)]
        verts, norms, faces = [], [], []
        for j in range(nv + 1):
            for i in range(cols):
                a = P[j][(i + 1) % cols if wrap else min(i + 1, cols - 1)] - P[j][(i - 1) if wrap else max(i - 1, 0)]
                b = P[min(j + 1, nv)][i] - P[max(j - 1, 0)][i]
                q = a.cross(b)
                if q.length < 1e-9:
                    q = Vector((0, 1 if j else -1, 0))
                verts.append(P[j][i])
                norms.append(q.normalized())
        for j in range(nv):
            for i in range(nu):
                k = (i + 1) % cols if wrap else i + 1
                faces.append((j * cols + i, j * cols + k, (j + 1) * cols + k, (j + 1) * cols + i))
        self.add(verts, norms, faces, mat, M)

    def lathe(self, profile, mat, M=Matrix(), seg=48):
        """Revolves (radius, height) points about Y. Repeat a point to keep an edge crisp."""
        verts, norms, faces, rows = [], [], [], 0
        runs, run = [], [profile[0]]
        for p in profile[1:]:
            if p == run[-1]:
                runs.append(run)
                run = [p]
            else:
                run.append(p)
        runs.append(run)
        for run in runs:
            if len(run) < 2:
                continue
            base = len(verts)
            for j, (r, y) in enumerate(run):
                a, b = run[max(j - 1, 0)], run[min(j + 1, len(run) - 1)]
                dr, dy = b[0] - a[0], b[1] - a[1]
                L = math.hypot(dr, dy) or 1
                for i in range(seg):
                    t = i / seg * 2 * pi
                    verts.append((r * cos(t), y, -r * sin(t)))
                    norms.append((dy / L * cos(t), -dr / L, -dy / L * sin(t)))
            for j in range(len(run) - 1):
                for i in range(seg):
                    k = (i + 1) % seg
                    faces.append((base + j * seg + i, base + j * seg + k, base + (j + 1) * seg + k, base + (j + 1) * seg + i))
        self.add(verts, norms, faces, mat, M)

    def tube(self, path, radius, mat, M=Matrix(), seg=14, squash=1):
        pts = [Vector(p) for p in path]
        def ring(u, v):
            i = min(int(v * (len(pts) - 1)), len(pts) - 2)
            f = v * (len(pts) - 1) - i
            p = pts[i].lerp(pts[i + 1], f)
            d = (pts[min(i + 1 + (f > .5), len(pts) - 1)] - pts[max(i - (f < .5), 0)]).normalized()
            side = Vector((0, 0, 1))
            up = side.cross(d).normalized()
            t = -u * 2 * pi
            return p + up * cos(t) * radius + side * sin(t) * radius * squash
        self.grid(ring, seg, (len(pts) - 1) * 2, mat, M)

    def wire(self, points, radius, mat, M=Matrix(), seg=12, sub=8, squash=1):
        """A smooth round (or, with squash, flat) line through points in any direction."""
        P = [Vector(p) for p in points]
        P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
        path = []
        for i in range(1, len(P) - 2):
            a, b, c, d = P[i - 1:i + 3]
            for j in range(sub):
                t = j / sub
                path.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        path.append(P[-2])
        frames, side = [], None
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            side = side or (Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0)))
            side = (side - d * side.dot(d)).normalized()
            frames.append((p, side, d.cross(side)))
        def ring(u, v):
            p, a, b = frames[round(v * (len(path) - 1))]
            t = u * 2 * pi
            return p + a * cos(t) * radius * squash + b * sin(t) * radius
        self.grid(ring, seg, len(path) - 1, mat, M)

    def finish(self, M=Matrix(), parent=None):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v, [], self.f)
        for s in self.slots:
            mesh.materials.append(MATS[s])
        for poly, slot in zip(mesh.polygons, self.m):
            poly.material_index = slot
            poly.use_smooth = True
        uv = mesh.uv_layers.new(name='uv')
        if any(self.tag):  # keycaps carry their number here
            for loop in mesh.loops:
                uv.data[loop.index].uv = (self.tag[loop.vertex_index], 0)
        else:  # everything else is box-projected, in its own units, for grain and wear
            for poly in mesh.polygons:
                k = max(range(3), key=lambda i: abs(poly.normal[i]))
                a, b = ((2, 1), (0, 2), (0, 1))[k]
                for i in poly.loop_indices:
                    p = self.v[mesh.loops[i].vertex_index]
                    uv.data[i].uv = (p[a], p[b])
        if self.tint:
            col = mesh.color_attributes.new(name='tint', type='FLOAT_COLOR', domain='POINT')
            for i in range(len(self.v)):
                col.data[i].color = (*self.tint.get(i, (1, 1, 1)), 1)
        mesh.normals_split_custom_set_from_vertices(self.n)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        obj.matrix_local = M
        return obj


# ---------------------------------------------------------------- laptop
# The hinge line is the origin; the deck runs towards +z.
W, D = 4.6, 3.16
LAPTOP = T(0, 0, -1.15)
deck = Model('deck')
body = rounded(W, D, .17, 10)
well = rounded(4.02, 1.62, .06, 10)
KEYS_Z = .98  # centre of the keyboard, from the hinge
shift = D / 2 - KEYS_Z
top = T(0, .2, D / 2) @ FLAT
hole = [(x, y + shift, a, b) for x, y, a, b in well]
deck.slab(body, -.165, 0, 'alloy', top, front=.022, back=.085, seg=5, hole=hole)
deck.recess(hole, 0, .04, 'alloyDark', 'well', top)
# Trackpad: a hairline groove around a slightly raised pane.
pad = T(0, .2, 2.42) @ FLAT
deck.slab(rounded(1.83, 1.13, .09, 8), -.01, .0012, 'dark', pad, front=.001, seg=1)
deck.slab(rounded(1.812, 1.112, .082, 8), -.01, .004, 'alloy', pad, front=.004, seg=2)
# Finger scoop, feet, ports.
deck.slab(rounded(.78, .034, .016, 5), 0, .003, 'alloyDark', T(0, .183, D + .0005), front=.002, seg=1)
for sx in (-1, 1):
    for z in (.32, D - .32):
        deck.lathe([(0, 0), (.13, 0), (.14, .01), (.14, .045)], 'rubber', T(sx * 1.95, -.004, z))
    # Speaker perforations beside the keys.
    dots_v, dots_n, dots_f = [], [], []
    for a in range(4):
        for b in range(40):
            x, z, base = sx * (2.09 + a * .033) , KEYS_Z - .78 + b * .04, len(dots_v)
            for k in range(6):
                dots_v.append((x + .0085 * cos(k * pi / 3), .2012, z - .0085 * sin(k * pi / 3)))
                dots_n.append((0, 1, 0))
            dots_f.append(tuple(range(base, base + 6)))
    deck.add(dots_v, dots_n, dots_f, 'dark')
for side, z, w in [(-1, .42, .3), (-1, .84, .17), (-1, 1.14, .17), (1, .5, .17), (1, .9, .28)]:
    M = T(side * (W / 2 + .0006), .118, z, ry=side * pi / 2)
    deck.slab(rounded(w + .022, .068, .033, 5), 0, .0015, 'alloyDark', M, front=.001, seg=1)
    deck.slab(rounded(w, .046, .022, 5), 0, .0022, 'dark', M, front=.001, seg=1)
deck.tube([(-1.95, .165, .035), (1.95, .165, .035)], .062, 'rubber')

# Keyboard: the same rows as a real 14-inch notebook. Widths are in key units.
UNIT, GAP = .272, .034
ROWS = [
    ([('esc', 1.5)] + [(f'F{i}', 1) for i in range(1, 13)] + [('⏻', 1)], .62),
    ([(c, 1) for c in '`1234567890-='] + [('delete', 1.5)], 1),
    ([('tab', 1.5)] + [(c, 1) for c in 'QWERTYUIOP[]\\'], 1),
    ([('caps', 1.78)] + [(c, 1) for c in "ASDFGHJKL;'"] + [('return', 1.72)], 1),
    ([('shift', 2.28)] + [(c, 1) for c in 'ZXCVBNM,./'] + [('shift', 2.22)], 1),
    ([('fn', 1), ('ctrl', 1), ('opt', 1), ('cmd', 1.25), (' ', 5), ('cmd', 1.25), ('opt', 1)], 1),
]
keys, layout = Model('keys'), []
z = -.735


def key(label, x, z, w, h):
    layout.append(dict(k=label, x=round(x, 4), z=round(z + KEYS_Z, 4), w=round(w, 4), h=round(h, 4)))
    keys.slab(rounded(w, h, .03, 3), 0, .046, 'key', T(x, .166, z + KEYS_Z) @ FLAT, front=.012, back=.002, seg=2,
              caps=(False, True), tag=len(layout))


for row, height in ROWS:
    h = UNIT * height - GAP
    z += h / 2
    x = -14.5 * UNIT / 2
    for label, units in row:
        key(label, x + units * UNIT / 2, z, units * UNIT - GAP, h)
        x += units * UNIT
    if row[0][0] == 'fn':
        half = (h - .012) / 2
        for label, dx, dz in [('←', .5, 1), ('↑', 1.5, -1), ('↓', 1.5, 1), ('→', 2.5, 1)]:
            key(label, x + dx * UNIT, z + dz * (half + .012) / 2, UNIT - GAP, half)
    z += h / 2 + GAP
(out / 'keys.json').write_text(json.dumps(layout, ensure_ascii=False), encoding='utf8')

lid = Model('lid')
LH = 2.98
panel = T(0, LH / 2 + .05, 0)
lid.slab(rounded(W, LH, .17, 10), -.05, .03, 'alloy', panel, front=.012, back=.03)
lid.slab(rounded(W - .03, LH - .03, .155, 10), .025, .036, 'glass', panel, front=.005, seg=2)
lid.lathe([(0, 0), (.02, 0), (.022, .002)], 'lens', T(0, LH - .015, .037, rx=pi / 2), 20)
laptop = bpy.data.objects.new('laptop', None)
bpy.context.collection.objects.link(laptop)
laptop.matrix_local = LAPTOP
deck.finish(parent=laptop)
keys.finish(parent=laptop)
lid_obj = lid.finish(T(0, .19, .02, rx=radians(-14)), laptop)

# ---------------------------------------------------------------- phone and its stand
phone = Model('phone')
PW, PH = 1.96, 4.1
phone.slab(rounded(PW, PH, .33, 14), -.1, .1, 'titanium', front=.034, back=.034, seg=5)
phone.slab(rounded(PW - .05, PH - .05, .307, 14), .09, .112, 'glass', front=.014, seg=4)
phone.slab(rounded(PW - .05, PH - .05, .307, 14), -.112, -.09, 'backglass', front=.002, back=.014, seg=4)
for x, y, h in [(-1, 1.22, .17), (-1, .78, .34), (-1, .34, .34), (1, .66, .56)]:
    phone.slab(rounded(.075, h, .036, 5), 0, .022, 'titanium', T(x * PW / 2, y, 0, ry=x * pi / 2), front=.012)
for y in (-1.45, 1.45):
    phone.slab(rounded(PW + .003, .022, .001, 1), -.066, .066, 'alloyDark', T(0, y, 0), front=.001, seg=1)
phone.slab(rounded(.27, .075, .036, 5), 0, .001, 'dark', T(0, -PH / 2 - .0005, 0, rx=pi / 2), front=.001, seg=1)
for i in range(6):
    for s in (-1, 1):
        phone.lathe([(0, 0), (.02, 0)], 'dark', T(s * (.3 + i * .062), -PH / 2 - .0012, 0, rx=pi), 10)
BACK = T(0, 0, -.112, ry=pi)
phone.slab(rounded(.98, .98, .26, 10), 0, .05, 'backglass', BACK @ T(.42, 1.44, 0), front=.026, back=.001)
for x, y in [(.2, 1.66), (.2, 1.22), (.64, 1.44)]:
    M = BACK @ T(x, y, .05, rx=pi / 2)
    phone.lathe([(.205, 0), (.205, .038), (.2, .046), (.19, .05), (.172, .05), (.172, .05), (.165, .03)], 'titanium', M)
    phone.lathe([(0, .034), (.166, .034)], 'glass', M)
    phone.lathe([(0, .0375), (.05, .037), (.082, .035)], 'lens', M, 32)
phone.lathe([(0, .008), (.055, .006), (.062, 0)], 'paper', BACK @ T(.7, 1.78, .05, rx=pi / 2), 24)
PHONE = T(-3.13, 1.235, .4, rx=-.2, ry=.4) @ Matrix.Scale(.48, 4)
phone.finish(PHONE)

stand = Model('stand')
stand.slab(rounded(1.05, .98, .2, 10), 0, .07, 'alloy', FLAT, front=.018, back=.004)
stand.slab(rounded(.3, 1.16, .1, 6), 0, .055, 'alloy', T(0, .6, -.3, rx=-.2), front=.018)
stand.lathe([(0, 0), (.3, 0), (.325, .012), (.33, .03), (.33, .075), (.32, .084), (.3, .088), (0, .088)], 'rubber',
            T(0, 1.2, -.36, rx=pi / 2 - .2))
stand.finish(T(-3.13, 0, .4, ry=.4))

# ---------------------------------------------------------------- handheld
console = Model('console')


def shell(w, h, r, grip):
    raw = []
    base = rounded(w, h, r, 14)
    for i, a in enumerate(base):
        b = base[(i + 1) % len(base)]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        for s in range(max(1, int(L / .09))):
            t = s / max(1, int(L / .09))
            raw.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    pts = []
    for x, y in raw:
        t = min(1, max(0, (abs(x) - 1.25) / .95))
        t = t * t * (3 - 2 * t)
        low = min(1, max(0, .5 - y / h))
        pts.append((x * (1 + .012 * t), y - grip * t * low))
    res = []
    for i, p in enumerate(pts):
        a, b = pts[i - 1], pts[(i + 1) % len(pts)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        res.append((*p, dy / L, -dx / L))
    return res


console.slab(shell(4.82, 2.02, .46, .36), -.2, .16, 'shell', front=.09, back=.15, seg=7)
console.slab(rounded(3.06, 1.8, .1, 8), .15, .176, 'glass', front=.012)
UP = T(rx=pi / 2)  # lathe axis towards the viewer
for sx, y in [(-1, .42), (1, -.36)]:
    M = T(sx * 1.97, y, .16) @ UP
    console.lathe([(.36, 0), (.36, .014), (.35, .02), (.3, .02), (.3, .02), (.27, -.05), (0, -.05)], 'dark', M)
    console.lathe([(.12, -.05), (.12, .12), (.2, .15), (.232, .165), (.236, .185), (.228, .205), (.2, .212), (.17, .205),
                   (.09, .188), (0, .184)], 'stick', M)
    console.lathe([(.362, .0), (.372, .012), (.384, .012), (.392, 0)], 'accent', M, 64)
for w, h in [(.44, .15), (.15, .44)]:
    console.slab(rounded(w, h, .035, 4), 0, .06, 'stick', T(-1.97, -.42, .155), front=.02)
for i in range(4):
    a = i * pi / 2
    console.lathe([(.105, 0), (.105, .045), (.098, .06), (.08, .069), (0, .073)], 'stick',
                  T(1.97 + .2 * cos(a), .5 + .2 * sin(a), .155) @ UP, 32)
for sx in (-1, 1):
    console.slab(rounded(.86, .3, .1, 6), 0, .07, 'stick', T(sx * 1.86, .98, -.02, rx=-pi / 2), front=.04)
    console.lathe([(.05, 0), (.05, .02), (.04, .028), (0, .03)], 'stick', T(sx * 1.68, .84, .155) @ UP, 24)
    for i in range(5):
        console.slab(rounded(.2, .022, .01, 3), 0, .002, 'dark', T(sx * 1.88, -.86 - i * .05, .16), front=.001, seg=1)
CONSOLE = T(4.96, .63, .82, rx=-.26, ry=-.5) @ Matrix.Scale(.5, 4)
console.finish(CONSOLE)
prop = Model('prop')
prop.slab(rounded(1.1, .5, .12, 6), 0, .06, 'alloy', FLAT, front=.015, back=.004)
prop.slab(rounded(.9, .56, .1, 6), 0, .05, 'alloy', T(0, .28, -.16, rx=-.26), front=.015)
prop.finish(T(4.96, 0, .82, ry=-.5))

# ---------------------------------------------------------------- mug, mouse, notebook
mug = Model('mug')
mug.lathe([(0, .02), (.36, .02), (.37, .012), (.4, .004), (.45, .012), (.486, .05), (.5, .12), (.505, .5), (.508, 1.05),
           (.506, 1.085), (.497, 1.102), (.484, 1.108), (.47, 1.1), (.462, 1.08), (.46, 1.0), (.455, .8)], 'glaze', seg=72)
mug.lathe([(0, .93), (.43, .93), (.452, .936), (.458, .95)], 'coffee', seg=72)
handle = [(-.49 - .36 * sin(t) ** .8 if 0 < t < pi else -.49, .56 + .33 * cos(t), 0) for t in [pi * i / 20 for i in range(21)]]
mug.tube(handle, .062, 'glaze', seg=18, squash=1.25)
mug.finish(T(-4.66, 0, -.48, ry=.5))

# Mouse: separate panels laid over a dark core, so every seam is a real gap.
mouse = Model('mouse')


def span(q):  # half width along the length, q = -1 front .. 1 back
    return .45 * max(0, 1 - abs(q) ** 3.4) ** .42 * (1 - .075 * math.exp(-((q + .05) / .38) ** 2))


def crown(q):  # height along the length
    return .47 * (1 - .74 * ((q - .22) / 1.24) ** 2) * max(0, 1 - abs(q) ** 7) ** .5


def skin(t, q, sink=0.0):
    k = abs(sin(t))
    return Vector((span(q) * sin(t) - sink * sin(t), .055 + crown(q) * max(0, 1 - k ** 2.5) ** .5 - sink * cos(t), q * .78 - sink * q * abs(q) ** 6))


def panel(t0, t1, q0, q1, mat, lift=0.0, nu=26, nv=44, roll=.03):
    def fn(u, v):
        u, v = .5 - .5 * cos(pi * u), .5 - .5 * cos(pi * v)
        q = q1 + (q0 - q1) * v
        a, b = t0(q) if callable(t0) else t0, t1(q) if callable(t1) else t1
        e = min(min(u, 1 - u) * abs(b - a) * .45, min(v, 1 - v) * (q1 - q0) * .78)
        return skin(a + (b - a) * u, q, .016 * max(0, 1 - e / roll) ** 2 - lift)
    mouse.grid(fn, nu, nv, mat, wrap=False)


SIDE = radians(63)
slot = lambda q: .009 + .052 * max(0, 1 - ((q + .52) / .25) ** 6) ** .5 if abs(q + .52) < .25 else .009
inner = lambda q: math.asin(min(.9, slot(q) / max(span(q), .05)))
mouse.grid(lambda u, v: skin(-pi / 2 + pi * u, 1 - 2 * v, .02), 48, 64, 'dark', wrap=False)
panel(inner, SIDE, -.985, -.03, 'satin')
panel(lambda q: -SIDE, lambda q: -inner(q), -.985, -.03, 'satin')
panel(-SIDE, SIDE, .0, .985, 'satin', nu=48)
for sx in (-1, 1):
    lo, hi = (radians(65), radians(88)) if sx > 0 else (radians(-88), radians(-65))
    panel(lo, hi, -.95, .95, 'rubber', nu=14, nv=64)
for q0, q1 in [(-.3, -.02), (.01, .3)]:  # thumb buttons
    panel(radians(-80), radians(-67.5), q0, q1, 'alloyDark', lift=.022, nu=12, nv=20, roll=.018)


def foot(u, v):
    t = 2 * pi * u
    q = -cos(t) * .985
    x = span(q) * (1 if sin(t) >= 0 else -1) * min(1, abs(sin(t)) * 6)
    k = [1.0, 1.0, .985, .95][round(v * 3)]
    return Vector((x * k, [.004, .02, .048, .062][round((1 - v) * 3)] if False else [.062, .048, .02, .004][round(v * 3)], q * .78 * k))


mouse.grid(foot, 96, 3, 'dark')
# Scroll wheel: metal hubs either side of a ribbed tyre.
WHEEL = T(0, .055 + crown(-.52) - .062, -.52 * .78, rz=pi / 2)


def tyre(u, v):
    t = u * 2 * pi
    e = v * 2 - 1
    r = .108 - .016 * abs(e) ** 3 - .006 * (.5 + .5 * cos(t * 34)) ** 3
    return Vector((r * cos(t), e * .034, -r * sin(t)))


mouse.grid(tyre, 272, 8, 'rubber', WHEEL)
for sy in (-1, 1):
    mouse.lathe([(0, sy * .043), (.08, sy * .043), (.098, sy * .04), (.1, sy * .036), (.1, sy * .03)][::sy], 'alloy', WHEEL, 48)
mouse.lathe([(.013, 0), (.013, .004), (0, .005)], 'accent', T(0, .055 + crown(-.16) + .001, -.16 * .78), 20)
mouse.finish(T(3.08, 0, .92, ry=-.16))

# Coaster under the mug, and the laptop's charging cable running off the back of the desk.
coaster = Model('coaster')
coaster.lathe([(0, .001), (.66, .001), (.68, .006), (.685, .016), (.68, .026), (.66, .03), (.66, .03), (0, .03)], 'cork', seg=64)
coaster.finish(T(-4.66, -.012, -.48))
cable = Model('cable')
cable.slab(rounded(.12, .055, .026, 5), 0, .2, 'alloyDark', T(-2.32, .085, -.72, ry=-pi / 2), front=.01)
cable.wire([(-2.5, .085, -.72), (-2.68, .08, -.73), (-2.86, .035, -.9), (-2.95, .03, -1.3), (-2.7, .03, -1.85), (-2.2, .03, -2.4), (-2.05, .03, -3.2), (-2.05, .02, -3.62), (-2.05, -.3, -3.68)], .026, 'rubber', seg=10)
cable.finish()

# Headphones on a stand.
phones = Model('headphones')
phones.slab(rounded(1.15, .95, .4, 12), 0, .07, 'alloy', FLAT, front=.02, back=.004)
phones.lathe([(.05, .06), (.05, 2.66)], 'alloy', seg=24)
phones.wire([(-.3, 2.63, 0), (-.16, 2.7, 0), (0, 2.72, 0), (.16, 2.7, 0), (.3, 2.63, 0)], .05, 'alloy', squash=3)
arc = lambda r, a0, a1, n: [(r * sin(a0 + (a1 - a0) * i / n), 1.86 + r * 1.02 * cos(a0 + (a1 - a0) * i / n), 0) for i in range(n + 1)]
phones.wire(arc(.99, -1.62, 1.62, 16), .034, 'satin', squash=3.6)
phones.wire(arc(.93, -.95, .95, 10), .05, 'rubber', squash=2.5)
for sx in (-1, 1):
    C = T(sx * .93, 1.3, 0, rz=-sx * (pi / 2 - .1)) @ T(ry=pi / 2)
    phones.lathe([(0, .2), (.3, .2), (.42, .185), (.485, .15), (.505, .1), (.505, .02), (.495, -.01), (.47, -.02)], 'satin', C, 56)
    phones.lathe([(.35, .2), (.36, .206), (.372, .206), (.38, .196)], 'alloy', C, 56)
    phones.lathe([(.46, -.012), (.5, -.03), (.515, -.08), (.5, -.14), (.44, -.17), (.36, -.16), (.31, -.12), (.3, -.05), (0, -.05)], 'rubber', C, 56)
    phones.wire([(sx * 1.0, 1.85, 0), (sx * 1.07, 1.72, 0), (sx * 1.1, 1.52, 0), (sx * 1.1, 1.3, 0)], .03, 'alloy', squash=1.8)
phones.finish(T(4.15, 0, -1.95, ry=-.42))

# Desk lamp: weighted base, two arms with visible joints, a slim LED head.
light_ = Model('lamp')
light_.lathe([(0, .0), (.5, 0), (.53, .012), (.535, .05), (.52, .072), (.48, .08), (0, .08)], 'satin', seg=64)
J = [(0, .08, 0), (-.42, 1.72, 0), (.62, 2.92, 0)]
for zz in (-.05, .05):
    light_.wire([(J[0][0], J[0][1], zz), (J[1][0], J[1][1], zz)], .022, 'satin', sub=2)
light_.wire([J[1], J[2]], .036, 'satin', sub=2)
for x, y, _ in J:
    light_.lathe([(0, -.1), (.075, -.1), (.085, -.09), (.085, .09), (.075, .1), (0, .1)], 'alloy', T(x, y + (.05 if y < .2 else 0), 0, rx=pi / 2), 28)
HEAD = T(1.18, 2.87, 0, rz=-.1)
light_.slab(rounded(1.35, .26, .12, 8), 0, .06, 'satin', HEAD @ FLAT, front=.02)
light_.slab(rounded(1.22, .15, .07, 8), 0, .008, 'bulb', HEAD @ T(rx=pi / 2), front=.002)
light_.finish(T(-6.05, 0, -1.75, ry=-.35))

# Snake plant: stiff, slightly twisted blades with pale margins.
plant = Model('plant')
plant.lathe([(0, .0), (.4, 0), (.43, .02), (.5, .72), (.51, .76), (.5, .785), (.475, .785), (.46, .76), (.45, .68)], 'glaze', seg=56)
plant.lathe([(0, .7), (.455, .7)], 'soil', seg=32)
rnd = np.random.default_rng(11)
for i in range(13):
    a, d = i * 2.4 + rnd.uniform(-.2, .2), .05 + .27 * (i / 12) ** .7
    tall, wide = rnd.uniform(1.25, 2.1) * (1.1 - .5 * i / 12), rnd.uniform(.1, .135)
    lean, twist, bend = .1 + .3 * i / 12, rnd.uniform(-.9, .9), rnd.uniform(.02, .16)
    def blade(u, v, grow=1.0, off=0.0):
        t = 2 * pi * u
        w_ = wide * grow * (.62 + 1.1 * v - 1.72 * v ** 3.2) if v < 1 else 0
        x, z = cos(t) * max(w_, 0), (sin(t) * .014 + .34 * wide * (cos(t) ** 2) * (1 - .5 * v)) * (1 if v < 1 else 0) + off
        r = twist * v + a
        out_ = d + lean * v * tall * .45 + bend * v * v
        return Vector((x * cos(r) + z * sin(r) + out_ * sin(a), .66 + tall * v, -x * sin(r) + z * cos(r) + out_ * cos(a)))
    for grow, off, kind in [(1.0, 0.0, 'leaf'), (1.13, -.004, 'leafEdge')]:
        start = len(plant.v)
        plant.grid(lambda u, v: blade(u, v, grow, off), 14, 44, kind)
        # Pale cross-bands with ragged edges, darker towards the base.
        for j in range(45):
            for k in range(14):
                v, n = j / 44, .5 + .5 * sin(j * 1.9 + 2.2 * sin(k * 1.3 + i) + i * 3.1 + 1.4 * sin(j * .63 + i))
                depth = .45 + .55 * min(1, v * 2.2)
                lo, hi = ((.022, .085, .034), (.15, .27, .12)) if kind == 'leaf' else ((.3, .33, .08), (.42, .44, .14))
                plant.tint[start + j * 14 + k] = tuple((a + (b - a) * n ** 2) * depth for a, b in zip(lo, hi))
plant.finish(T(6.25, 0, -2.15))

notebook = Model('notebook')
notebook.slab(rounded(1.5, 2.1, .08, 6), 0, .022, 'cover', FLAT, front=.008)
notebook.slab(rounded(1.44, 2.05, .06, 6), .022, .13, 'paper', T(.02, 0, 0) @ FLAT, front=.003)
notebook.slab(rounded(1.5, 2.1, .08, 6), .13, .155, 'cover', FLAT, front=.01)
notebook.slab(rounded(.045, 2.108, .002, 2), -.002, .16, 'accent', T(.56, 0, 0) @ FLAT, front=.002, seg=1)
notebook.finish(T(-5.5, 0, 1.75, ry=.42))
pen = Model('pen')
pen.lathe([(0, -.86), (.012, -.85), (.02, -.8), (.045, -.68), (.05, -.66), (.05, -.66), (.054, -.6), (.054, .5), (.05, .52),
           (.05, .52), (.046, .54), (.046, .8), (.036, .83), (0, .835)], 'alloyDark', seg=28)
pen.slab(rounded(.026, .5, .012, 3), 0, .012, 'alloy', T(0, .55, .055), front=.004)
pen.finish(T(-5.62, .212, 1.7, rx=pi / 2, rz=.15) )

# A second set of coordinates, one atlas for the whole set, for the shading baked below.
bpy.context.view_layer.update()
for o in bpy.context.scene.objects:
    o.select_set(o.type == 'MESH')
    if o.type == 'MESH':
        o.data.uv_layers.active = o.data.uv_layers.new(name='shade')
        bpy.context.view_layer.objects.active = o
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=radians(66), island_margin=.0012, area_weight=0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')

bpy.ops.export_scene.gltf(filepath=str(out / 'studio.glb'), export_yup=False, export_format='GLB', export_animations=False,
                          export_cameras=False, export_lights=False, export_texcoords=True, export_vertex_color='ACTIVE')
print('EXPORTED', (out / 'studio.glb').stat().st_size)

# ---------------------------------------------------------------- soft shading
if 'ao' in sys.argv:
    # How much of the room each point can see: this is what seats an object on the desk.
    N_ = 2048
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 40
    scene.world = bpy.data.worlds.new('room')
    scene.world.light_settings.distance = 1.6
    ground = bpy.data.meshes.new('ground')
    ground.from_pydata([(-12, 0, 9), (12, 0, 9), (12, 0, -5), (-12, 0, -5)], [], [(0, 1, 2, 3)])
    floor_ = bpy.data.objects.new('ground', ground)
    scene.collection.objects.link(floor_)
    image = bpy.data.images.new('ao', N_, N_, float_buffer=True)
    for m in MATS.values():
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image
        m.node_tree.nodes.active = t
    solids = [o for o in scene.objects if o.type == 'MESH' and o is not floor_]

    def shade_(group, hidden, clear):
        for o in scene.objects:
            o.hide_render = o in hidden
            o.select_set(o in group)
        bpy.context.view_layer.objects.active = group[0]
        bpy.ops.object.bake(type='AO', margin=3, use_clear=clear, uv_layer='shade')

    moving = [bpy.data.objects['phone']]  # leaves its stand, so it is shaded on its own
    shade_([o for o in solids if o not in moving], [], True)
    shade_(moving, [o for o in scene.objects if o not in moving], False)
    px = np.empty(N_ * N_ * 4, np.float32)
    image.pixels.foreach_get(px)
    v = np.clip(px.reshape(N_, N_, 4)[..., 0], 0, 1)
    flat = bpy.data.images.new('ao8', N_, N_)
    flat.pixels.foreach_set(np.stack([v, v, v, np.ones_like(v)], -1).astype(np.float32).ravel())
    flat.filepath_raw, flat.file_format = str(out / 'ao.png'), 'PNG'
    flat.save()
    for o in scene.objects:
        o.hide_render = False
    bpy.data.objects.remove(floor_)
    print('SHADED')

# ---------------------------------------------------------------- desk surface
if 'bake' in sys.argv:
    X0, X1, Z0, Z1 = -10, 10, -3.6, 7.65  # the area the texture covers
    RX, RY = 2048, 1152
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 96
    scene.cycles.use_denoising = False
    mesh = bpy.data.meshes.new('desk')
    mesh.from_pydata([(X0, 0, Z1), (X1, 0, Z1), (X1, 0, Z0), (X0, 0, Z0)], [], [(0, 1, 2, 3)])
    uv = mesh.uv_layers.new(name='uv')
    for i, p in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        uv.data[i].uv = p
    desk = bpy.data.objects.new('desk', mesh)
    scene.collection.objects.link(desk)
    mat = bpy.data.materials.new('wood')
    mat.use_nodes = True
    mesh.materials.append(mat)
    nt = mat.node_tree
    N, Lk = nt.nodes, nt.links
    bsdf = N['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = .9

    def node(kind, **values):
        q = N.new(kind)
        for k, v in values.items():
            q.inputs[k].default_value = v
        return q

    geo = N.new('ShaderNodeNewGeometry')
    # Growth rings: a stretched, warped field cut into contour lines; then fine fibres on top.
    m1 = node('ShaderNodeMapping', Scale=(.16, 1, 1.25))
    broad = node('ShaderNodeTexNoise', Scale=.9, Detail=3, Distortion=.35)
    rings = N.new('ShaderNodeMath'); rings.operation = 'MULTIPLY'; rings.inputs[1].default_value = 7
    wave = N.new('ShaderNodeMath'); wave.operation = 'PINGPONG'; wave.inputs[1].default_value = 1
    m2 = node('ShaderNodeMapping', Scale=(.5, 1, 26))
    fibre = node('ShaderNodeTexNoise', Scale=2.6, Detail=8, Roughness=.68)
    mix = N.new('ShaderNodeMath'); mix.operation = 'MULTIPLY_ADD'; mix.inputs[1].default_value = .2
    fib = N.new('ShaderNodeMath'); fib.operation = 'MULTIPLY'; fib.inputs[1].default_value = .62
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .16, .74
    ramp.color_ramp.elements[0].color = (.017, .0085, .0045, 1)
    ramp.color_ramp.elements[1].color = (.088, .046, .026, 1)
    for a, b in [(geo.outputs['Position'], m1.inputs['Vector']), (m1.outputs[0], broad.inputs['Vector']),
                 (broad.outputs[0], rings.inputs[0]), (rings.outputs[0], wave.inputs[0]),
                 (geo.outputs['Position'], m2.inputs['Vector']), (m2.outputs[0], fibre.inputs['Vector']),
                 (fibre.outputs[0], fib.inputs[0]), (wave.outputs[0], mix.inputs[0]), (fib.outputs[0], mix.inputs[2]),
                 (mix.outputs[0], ramp.inputs[0]), (ramp.outputs[0], bsdf.inputs['Base Color'])]:
        Lk.new(a, b)

    def light(x, y, z, size, power, color, target=(0, 0, 0)):
        lamp = bpy.data.lights.new('area', 'AREA')
        lamp.size, lamp.energy, lamp.color = size, power, color
        o = bpy.data.objects.new('area', lamp)
        scene.collection.objects.link(o)
        o.location = (x, y, z)
        o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()

    light(-6, 5, -1, 1.6, 520, (1, .72, .45))
    light(7, 5.5, -2, 4, 700, (.45, .62, 1))
    light(0, 8, 3, 7, 620, (1, 1, 1))

    tex = N.new('ShaderNodeTexImage')

    def bake(name, w, h, **kw):
        img = bpy.data.images.new(name, w, h, float_buffer=True)
        tex.image = img
        N.active = tex
        bpy.ops.object.select_all(action='DESELECT')
        desk.select_set(True)
        bpy.context.view_layer.objects.active = desk
        bpy.ops.object.bake(type='DIFFUSE', margin=0, **kw)
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        return px.reshape(h, w, 4)[..., :3]

    def blur(a, r):
        for axis in (0, 1):
            pad_w = [(0, 0)] * a.ndim
            pad_w[axis] = (r + 1, r)
            c = np.cumsum(np.pad(a, pad_w, 'edge'), axis)
            n = a.shape[axis]
            a = (np.take(c, range(2 * r + 1, n + 2 * r + 1), axis) - np.take(c, range(n), axis)) / (2 * r + 1)
        return a

    scene.cycles.samples = 4
    wood = bake('wood', RX, RY, pass_filter={'COLOR'})
    scene.cycles.samples = 160
    others = [o for o in scene.objects if o.type == 'MESH' and o is not desk]
    lw, lh = RX // 2, RY // 2
    shaded = bake('shaded', lw, lh, pass_filter={'DIRECT', 'INDIRECT'}).mean(-1)
    for o in others:
        o.hide_render = True
    scene.cycles.samples = 64
    clear = bake('clear', lw, lh, pass_filter={'DIRECT', 'INDIRECT'}).mean(-1)
    ratio = np.clip(blur(blur(shaded, 1), 1) / blur(np.maximum(clear, 1e-4), 6), 0, 1.05)
    # Bilinear upsample to the colour resolution.
    yy, xx = np.linspace(0, lh - 1, RY), np.linspace(0, lw - 1, RX)
    y0, x0 = np.clip(yy.astype(int), 0, lh - 2), np.clip(xx.astype(int), 0, lw - 2)
    fy, fx = (yy - y0)[:, None], (xx - x0)[None]
    g = lambda a, b: ratio[np.ix_(y0 + a, x0 + b)]
    shade = (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy

    # A felt desk mat, painted in place so it shares the baked shadows.
    px = X0 + (np.arange(RX) + .5) / RX * (X1 - X0)
    pz = Z1 - (np.arange(RY) + .5) / RY * (Z1 - Z0)
    qx, qz = np.abs(px)[None] - (4.15 - .24), np.abs(pz - .45)[:, None] - (2.3 - .24)
    sd = np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - .24
    inside = np.clip(.5 - sd / .012, 0, 1)
    rng = np.random.default_rng(3)
    felt = np.array([.0125, .0145, .021])[None, None] * (.8 + .4 * blur(rng.random((RY, RX)), 1))[..., None]
    stitch = np.exp(-((sd + .07) / .009) ** 2) * (np.sin((px[None] + pz[:, None]) * 70) > -.2) * .03
    felt = felt + stitch[..., None] * np.array([.5, .75, 1.6])
    contact = 1 - .55 * np.exp(-np.maximum(sd, 0) / .05) * (sd > 0)
    color = wood * (1 - inside[..., None]) + felt * inside[..., None]
    color = color * (shade * contact)[..., None]
    rough = np.clip(.34 + 1.6 * blur(wood, 1).mean(-1), .3, .6) * (1 - inside) + .93 * inside

    def save(name, rgb, srgb):
        img = bpy.data.images.new(name, RX, RY)
        v = np.clip(rgb, 0, 1)
        if srgb:
            v = np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)
        img.pixels.foreach_set(np.concatenate([v, np.ones((RY, RX, 1))], -1).astype(np.float32).ravel())
        img.filepath_raw = str(out / (name + '.png'))
        img.file_format = 'PNG'
        img.save()

    save('desk', color, True)
    save('desk-rough', np.repeat(rough[..., None], 3, -1), False)
    for o in others:
        o.hide_render = False
    print('BAKED')
bpy.ops.wm.save_as_mainfile(filepath=str(root.parent / 'Surya-studio-v2.blend'))
