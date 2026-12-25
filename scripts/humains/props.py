"""Ce qu'on tient dans la main : modelé autour du poing, la lame ou le bois vers le haut (+y), le tranchant dans l'axe des doigts (x)."""
import numpy as np

from cloth import Grid
from geo import triangles


def lathe(points, cols, twist=0.0):
    """Tour de section elliptique : points (y, rayon en x, rayon en z, décalage en x)."""
    a = np.linspace(0, 2 * np.pi, cols + 1)
    p = np.array([[(rx * np.cos(t + twist) + dx, y, rz * np.sin(t + twist)) for t in a] for y, rx, rz, dx in points])
    g = Grid(p, np.linspace(0, 1, cols + 1), np.linspace(0, 1, len(points)))
    g.closed = True
    return g


def blade(length, wide, thick, cut=None):
    """Lame plate à deux tranchants : section en losange. `cut` : cassée en biais, à cette hauteur."""
    rows = 15
    ys = np.linspace(0, length, rows)
    points = []
    for y in ys:
        f = y / length
        w = wide * (1 - 0.30 * f) * (1 if f < 0.9 else max(0.02, 1 - ((f - 0.9) / 0.1) ** 1.6))
        d = thick * (1 - 0.45 * f) * (1 if f < 0.9 else max(0.1, 1 - (f - 0.9) / 0.1))
        points.append([(w * np.cos(t), y, d * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 5)])
    p = np.array(points)
    v = ys / length
    if cut:
        keep = int(np.ceil(cut * (rows - 1))) + 1
        p, v = p[:keep].copy(), v[:keep].copy()
        # Cassure en biais, avec une dent.
        base = p[-1].copy()
        base[:, 1] = length * cut + np.array([0.075, -0.012, -0.055, 0.020, 0.075]) * length
        p[-1] = base
        tip = p[-1].copy()
        tip[:] = tip[:-1].mean(axis=0)
        p, v = np.concatenate([p, tip[None]]), np.concatenate([v, v[-1:]])
    g = Grid(p, np.linspace(0, 1, 5), v)
    g.closed = True
    return g


def flat(g):
    """Faces indépendantes, arêtes vives."""
    q = g.outward_quads()
    v = g.p.reshape(-1, 3)
    uv = np.stack([g.u, g.v], -1).reshape(-1, 2)
    t = triangles(q)
    keep = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) > 1e-9
    t = t[keep]
    idx = t.reshape(-1)
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n = np.repeat(n / np.linalg.norm(n, axis=1, keepdims=True), 3, axis=0)
    return v[idx], n, uv[idx], np.arange(len(idx)).reshape(-1, 3)


def smooth(g):
    v = g.p.reshape(-1, 3)
    uv = np.stack([g.u, g.v], -1).reshape(-1, 2)
    t = triangles(g.outward_quads())
    keep = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) > 1e-9
    return v, g.normals().reshape(-1, 3), uv, t[keep]


# Taille de chaque image, en mètres, et peinture.
SHEETS = {'steel': (0.11, 0.95), 'brass': (0.10, 0.22), 'grip': (0.09, 0.14), 'wood': (0.10, 1.0)}


def sword(cm, cut=None):
    """Épée droite de 0,95 m : lame, garde de laiton courbe, poignée de cuir, pommeau."""
    parts = []
    g = blade(95 * cm, 2.3 * cm, 0.42 * cm, cut)
    g.p[..., 1] += 6.6 * cm
    parts.append(('steel', *flat(g)))
    g = lathe([(-7.0 * cm, 1.35 * cm, 1.1 * cm, 0), (0, 1.55 * cm, 1.25 * cm, 0), (6.2 * cm, 1.35 * cm, 1.1 * cm, 0)], 8)
    parts.append(('grip', *smooth(g)))
    # Garde : une barre qui remonte aux deux bouts.
    rows = []
    for f in np.linspace(-1, 1, 9):
        r = (0.95 - 0.35 * abs(f) + 0.45 * (abs(f) > 0.95)) * cm
        c = np.array([f * 9.0 * cm, 6.4 * cm + 1.6 * cm * f * f, 0])
        rows.append([c + r * np.array([0, np.cos(t), np.sin(t) * 0.9]) for t in np.linspace(0, 2 * np.pi, 7)])
    g = Grid(np.array(rows), np.linspace(0, 1, 7), np.linspace(0, 0.75, 9))
    g.closed = True
    v, n, uv, t = smooth(g)
    parts.append(('brass', v, n, uv, t))
    g = lathe([(-10.2 * cm, 0.1 * cm, 0.1 * cm, 0), (-9.8 * cm, 1.3 * cm, 1.1 * cm, 0), (-8.4 * cm, 1.8 * cm, 1.5 * cm, 0), (-6.9 * cm, 1.2 * cm, 1.0 * cm, 0)], 8)
    g.v = 0.78 + g.v * 0.2
    parts.append(('brass', *smooth(g)))
    return parts


def stick(cm, length, radius):
    """Bâton un peu tordu, poignée enroulée. Le poing le tient au milieu de la poignée."""
    rows = 14
    f = np.linspace(0, 1, rows)
    pts = [(-0.20 * length + length * t, radius * (0.92 + 0.10 * np.sin(t * 9) + 0.08 * np.sin(t * 23)), radius * (0.92 + 0.08 * np.sin(t * 11 + 1)), 0.45 * radius * np.sin(t * 5.2) * min(1, abs(t - 0.2) * 6)) for t in f]
    pts = [(pts[0][0] - 0.3 * cm, radius * 0.05, radius * 0.05, 0)] + pts + [(pts[-1][0] + 0.4 * cm, radius * 0.05, radius * 0.05, pts[-1][3])]
    g = lathe(pts, 8)
    g.v = np.broadcast_to(np.concatenate([[0], f * 0.98 + 0.01, [1]])[:, None], g.v.shape)
    return [('wood', *smooth(g))]


def held(who, cm):
    if who == 'brother':
        return {'Épée': sword(cm), 'Épée brisée': sword(cm, 0.40), 'Bâton': stick(cm, 100 * cm, 1.55 * cm)}
    if who == 'sister':
        return {'Bâton': stick(cm, 78 * cm, 1.4 * cm)}
    return {}
