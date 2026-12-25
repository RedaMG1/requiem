"""Les trois costumes. Chaque pièce : une nappe, ses plis, ses poids, et le nom de sa peinture."""
import numpy as np

from cloth import Grid, Tailor, path, skirt_weights
from folds import crumple, gathers, rings, strokes, wrapped
from geo import noise, smoothstep, triangles, unit
from skeleton import ORDER

Z = np.array([0.0, 0.0, 1.0])
Y = np.array([0.0, 1.0, 0.0])


def arm_bones(s):
    return ['chest', f'upperarm.{s}', f'lowerarm.{s}', f'wrist.{s}', f'hand.{s}']


def leg_bones(s):
    return ['hips', f'upperleg.{s}', f'lowerleg.{s}', f'foot.{s}', f'toes.{s}']


class Outfit:
    def __init__(self, body):
        self.body, self.cm = body, body.cm
        self.t = Tailor(body)
        self.pieces = []

    def add(self, name, grid, weights, budget, size, paint, sway=None, density=1.0, share=None, crease=None):
        """`size` : largeur et hauteur réelles, en mètres. `share` : la pièce jumelle dont on reprend l'image."""
        self.pieces.append(dict(name=name, grid=grid, weights=weights, budget=budget, size=size, paint=paint, sway=sway, density=density, share=share))

    def near(self, grid, bones=None, blur=2):
        """Poids de la peau dessous, adoucis sur la nappe."""
        w = self.body.weights_near(grid.p.reshape(-1, 3), bones)
        g = Grid(w.reshape(*grid.shape, -1), np.zeros(grid.shape[1]), np.zeros(grid.shape[0]))
        g.closed = grid.closed
        g.smooth(blur)
        w = g.p.reshape(-1, w.shape[1])
        return w / w.sum(axis=1, keepdims=True)

    # --- Pièces communes ---

    def torso(self, low, rows, cols, ease, collar=0.0, gap=None, armhole=0.0):
        """Buste, du bas `low` jusqu'au cou. `gap` : demi-ouverture devant, par hauteur. Sans elle, la nappe est fermée dans le dos."""
        b, cm = self.body, self.cm
        shoulder = (b.bone('upperarm.l') + b.bone('upperarm.r')) / 2
        neck = b.base.head_of(b.v, 'neck01')
        pit = shoulder[1] - 7.5 * cm * b.top / 2.61
        zc = b.bone('chest')[2] + 1.0 * cm
        below = max(6, int(rows * 0.52))
        above = max(6, int(rows * 0.38)) if collar else rows - below
        stand = rows - below - above
        ys = np.linspace(low, pit, below)
        centres = np.array([[0, y, zc] for y in ys] + [[0, pit, zc]] * above, float)
        cols_t = np.linspace(-np.pi, np.pi, cols + 1)
        v = np.linspace(0, 1, rows)
        side = np.abs(np.sin(cols_t))[None, :]
        # Tour du cou : là où la nappe doit finir.
        up = unit(b.base.head_of(b.v, 'neck03') - neck)
        root = neck + up * 0.6 * cm
        ring = self.t.tube('neck', np.array([root]), up[None], Z, cols, ease if np.ndim(ease) == 0 else 1.3 * cm, 0.14 * b.top / 2.61, hull=0.9, soft=2)
        ring = ring.p[0]
        goal = unit(ring - centres[-1])
        f = np.concatenate([np.zeros(below), (np.arange(1, above + 1) / above) ** 0.9])[:, None]

        def lift(d):
            total = np.arccos(np.clip((d * goal[None]).sum(-1), -1, 1))
            s0 = np.sin(total * (1 - f)) / np.sin(total)
            s1 = np.sin(total * f) / np.sin(total)
            return unit(d * s0[..., None] + goal[None] * s1[..., None])
        eases = np.full((below + above, cols + 1), float(ease))
        eases = eases + armhole * smoothstep(0.70, 1.0, side) * np.exp(-((f - 0.42) / 0.26) ** 2) * (f > 0)
        reach = np.where(f > 0, 0.40, 0.45) * b.top / 2.61 * np.ones((1, cols))
        g = self.t.tube('trunk', centres, np.tile(Y, (len(centres), 1)), Z, cols, eases, reach, hull=0.85, soft=2.2, lift=lift)
        # Les trois derniers tours rejoignent le cou.
        blend = smoothstep(0.72, 1.0, f)[..., None]
        g.p = g.p * (1 - blend) + (ring[None] + (g.p - ring[None]) * 0.0) * blend
        g.smooth(3)
        if stand:
            last = g.p[-1]
            centre = last.mean(axis=0)
            for k in range(1, stand + 1):
                h = k / stand
                g.p = np.concatenate([g.p, (centre + (last - centre) * (1 - 0.06 * h) + up * collar * h)[None]])
            tail = Grid(g.p[-stand - 4:], np.zeros(cols + 1), np.zeros(stand + 4))
            g.p[-stand - 4:] = tail.smooth(1).p
        g = Grid(g.p, cols_t / (2 * np.pi) + 0.5, v)
        if gap is not None:
            # La nappe s'ouvre devant : ses deux bords suivent l'échancrure.
            a = np.asarray(gap(v))[:, None]
            s = np.linspace(0, 1, cols + 1)[None, :]
            want = (0.5 + (a + s * (1 - 2 * a))) % 1.0
            out = np.empty_like(g.p)
            base_u = np.linspace(0, 1, cols + 1)
            for i in range(rows):
                for k in range(3):
                    out[i, :, k] = np.interp(want[i], base_u, g.p[i, :, k])
            g = Grid(out, s[0], v)
            g.closed = False
        return g

    def sleeve(self, s, start, end, rows, cols, ease, hull=0.4):
        """Manche, de l'épaule (0) au poignet (2) : 1 est le coude."""
        b = self.body
        a, e, w = b.bone(f'upperarm.{s}'), b.bone(f'lowerarm.{s}'), b.bone(f'wrist.{s}')
        inner = a - np.array([np.sign(a[0]) * 14 * self.cm * b.top / 2.61, -1.5 * self.cm, 0])
        way = lambda t: np.where(t < 1, a + (e - a) * t, e + (w - e) * (t - 1)) if t >= 0 else a + (inner - a) * -t
        points = [way(t) for t in np.linspace(start, end, 40)]
        c, d, length = path(points, rows)
        g = self.t.tube(f'arm.{s}', c, -d, Z, cols, ease, 0.2 * b.top / 2.61, hull=hull, soft=2)
        # Vers la droite comme vers la gauche, le tour part du même côté du bras : les deux manches se partagent une image.
        if s == 'r':
            g.p = g.p[:, ::-1]
        return g, length

    def leg(self, s, top, bottom, rows, cols, ease, hull=0.7):
        b = self.body
        h, k, f = b.bone(f'upperleg.{s}'), b.bone(f'lowerleg.{s}'), b.bone(f'foot.{s}')
        line = np.array([h + (h - k) * 0.35, h, k, f, f + (f - k) * 0.2])
        y = np.linspace(top, bottom, rows)
        c = np.stack([np.interp(y, line[::-1, 1], line[::-1, i]) for i in range(3)], axis=1)
        c[:, 1] = y
        g = self.t.tube(f'leg.{s}', c, np.tile(Y, (rows, 1)), Z, cols, ease, 0.24 * b.top / 2.61, hull=hull, soft=2)
        if s == 'r':
            g.p = g.p[:, ::-1]
        return g

    def boot(self, s, height, rows, cols, ease, welt=0.5):
        """Bottine : la tige descend, tourne autour du cou-de-pied, puis avance jusqu'au bout."""
        b, cm = self.body, self.cm
        ankle, toe = b.bone(f'foot.{s}'), b.bone(f'toes.{s}')
        ids = np.unique(self.t.tris[f'foot.{s}'])
        foot = b.v[ids]
        low = foot[foot[:, 1] < ankle[1]]
        ahead = unit((toe - ankle) * (1, 0, 1))
        tip = ((low - ankle) @ ahead).max()
        k = b.top / 2.61
        shaft, fan, front = int(rows * 0.34), int(rows * 0.33), 0
        front = rows - shaft - fan
        centres, axes, stop = [], [], []
        pivot = ankle + ahead * 4.2 * cm * k + Y * 2.0 * cm * k
        for y in np.linspace(height, pivot[1] + 0.5 * cm, shaft):
            centres.append([ankle[0], y, ankle[2] - 0.3 * cm])
            axes.append(Y)
            stop.append(((pivot - ankle) @ ahead + 0.3 * cm) + max(0, y - pivot[1]) * 0.4)
        for a in np.linspace(0, np.pi / 2, fan + 2)[1:-1]:
            out = -ahead * np.cos(a) - Y * np.sin(a)
            centres.append(pivot + out * 4.4 * cm * k)
            axes.append(Y * np.cos(a) - ahead * np.sin(a))
            stop.append(4.6 * cm * k)
        for t in np.linspace(0, 1, front):
            t = 1 - (1 - t) ** 1.5
            reach = (pivot - ankle) @ ahead
            along = reach + (tip * 1.0 - reach) * t
            h = (1 - t) * 2.6 * cm * k + 1.7 * cm * k
            centres.append(ankle * (1, 0, 1) + ahead * along + Y * h)
            axes.append(-ahead)
            stop.append(0.2 * k)
        c, ax = np.array(centres, float), np.array(axes, float)
        frontv = np.array([ahead if a[1] > 0.7 else Y * 0.7 + ahead * a[1] for a in ax])
        theta = np.linspace(-np.pi, np.pi, cols + 1)[:-1]
        reach = np.minimum(0.2 * k, np.array(stop)[:, None] / np.maximum(np.cos(theta)[None], 0.05))
        g = self.t.tube(f'foot.{s}', c, ax, frontv, cols, ease, reach, hull=0.9, soft=2.5, cap=np.arange(rows) < shaft + fan)
        g.smooth(2)
        # Bout arrondi, semelle plate qui dépasse un peu.
        g.p[-1] = g.p[-1].mean(axis=0) * 0.9 + g.p[-1] * 0.1 + ahead * 0.9 * cm
        g.p[-2] = g.p[-2].mean(axis=0) * 0.35 + g.p[-2] * 0.65 + ahead * 0.6 * cm
        sole = 2.4 * cm
        y = g.p[..., 1]
        centre = ankle * (1, 0, 1) + ahead * (((g.p - ankle) @ ahead)[..., None])
        out = unit((g.p - centre) * (1, 0, 1) + 1e-9)
        edge = smoothstep(sole * 1.6, sole * 0.9, y) * smoothstep(-0.5 * cm, 0.3 * cm, y + 1.0 * cm)
        g.p = g.p + out * (edge * welt * cm)[..., None]
        g.p[..., 1] = np.maximum(g.p[..., 1], 0)
        if s == 'r':
            g.p = g.p[:, ::-1]
        return g

    def skirt(self, top, bottom, rows, cols, ease_top, flare, count, seed, depth, closed_gap=None, curve=1.0, hull=1.0, merge=0.45, lean=0.0, back=0.0):
        """Jupe froncée : l'enveloppe des hanches, puis un cône qui s'ouvre. `depth` : profondeur des fronces à l'ourlet."""
        b = self.body
        zc = b.bone('hips')[2] + 0.5 * self.cm
        y = np.linspace(top, bottom, rows)
        c = np.stack([np.zeros(rows), y, np.full(rows, zc)], axis=1)
        limit = np.maximum(y, b.bone('upperleg.l')[1] - 6 * self.cm)
        c2 = c.copy()
        c2[:, 1] = limit
        g = self.t.tube('torso', c2, np.tile(Y, (rows, 1)), Z, cols, 0.0, 0.5, hull=hull, soft=2.5)
        t = np.linspace(0, 1, rows)[:, None]
        r = g.p - c2[:, None]
        length = np.linalg.norm(r, axis=-1)
        d = r / length[..., None]
        length = np.maximum.accumulate(length, axis=0)
        # La jupe s'arrondit en descendant : à l'ourlet, le tour est presque un cercle.
        round_ = length.mean(axis=1, keepdims=True)
        length = length * (1 - 0.55 * t) + round_ * 0.55 * t + ease_top + flare * t ** curve
        length = length + back * t * np.clip(-np.cos(np.linspace(-np.pi, np.pi, cols + 1)), 0, 1)[None]
        U, V = np.meshgrid(np.linspace(0, 1, cols + 1), t[:, 0])
        wave = gathers(U, V, count, seed, merge=merge)
        wave[:, -1] = wave[:, 0]
        wave = wave - wave.mean(axis=1, keepdims=True)
        length = length + wave * depth * (0.12 + 0.88 * V ** 0.8)
        g = Grid(c[:, None] + d * length[..., None], U[0], V[:, 0])
        return g


def hem_in(grid, inside, up):
    """Replie le bas de la nappe vers l'intérieur : le tissu a une épaisseur."""
    p = grid.p
    centre = p[-1].mean(axis=0)
    last = p[-1] + (centre - p[-1]) * 0 - grid.normals()[-1] * inside
    extra = last + unit(p[-4] - p[-1]) * up
    v = np.concatenate([grid.v[:, 0], [1.0, 1.0]])
    g = Grid(np.concatenate([p, last[None], extra[None]]), grid.u[0], v)
    g.closed = grid.closed
    return g
