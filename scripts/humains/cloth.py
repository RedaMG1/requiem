"""Habits : des nappes régulières tendues autour du corps. Chaque nappe garde ses coordonnées (tour, hauteur), qui servent aux plis et à la peinture."""
import numba as nb
import numpy as np
from scipy import ndimage
from scipy.spatial import ConvexHull

from geo import triangles, unit
from skeleton import ORDER


@nb.njit(cache=True)
def _cast(origins, dirs, a, e1, e2, reach):
    """Point de peau le plus lointain le long de chaque rayon, en deçà de `reach`."""
    out = np.full(len(origins), -1.0)
    for i in range(len(origins)):
        ox, oy, oz = origins[i]
        dx, dy, dz = dirs[i]
        for t in range(len(a)):
            px, py, pz = dy * e2[t, 2] - dz * e2[t, 1], dz * e2[t, 0] - dx * e2[t, 2], dx * e2[t, 1] - dy * e2[t, 0]
            det = e1[t, 0] * px + e1[t, 1] * py + e1[t, 2] * pz
            if abs(det) < 1e-14:
                continue
            inv = 1 / det
            sx, sy, sz = ox - a[t, 0], oy - a[t, 1], oz - a[t, 2]
            u = (sx * px + sy * py + sz * pz) * inv
            if u < 0 or u > 1:
                continue
            qx, qy, qz = sy * e1[t, 2] - sz * e1[t, 1], sz * e1[t, 0] - sx * e1[t, 2], sx * e1[t, 1] - sy * e1[t, 0]
            w = (dx * qx + dy * qy + dz * qz) * inv
            if w < 0 or u + w > 1:
                continue
            d = (e2[t, 0] * qx + e2[t, 1] * qy + e2[t, 2] * qz) * inv
            if 0 < d < reach[i] and d > out[i]:
                out[i] = d
    return out


def fill_ring(r):
    """Comble les rayons perdus d'un tour par ses voisins."""
    ok = r > 0
    if ok.all() or not ok.any():
        return r
    n = len(r)
    i = np.arange(n)
    return np.interp(i, np.concatenate([i[ok] - n, i[ok], i[ok] + n]), np.tile(r[ok], 3))


def hull_ring(r, theta):
    """Rayon de l'enveloppe tendue autour d'un tour : le tissu passe droit au-dessus des creux."""
    p = np.stack([r * np.cos(theta), r * np.sin(theta)], axis=1)
    h = p[ConvexHull(p).vertices]
    q = np.roll(h, -1, axis=0)
    d = np.stack([np.cos(theta), np.sin(theta)], axis=1)
    e = q - h
    det = d[:, None, 0] * -e[None, :, 1] + d[:, None, 1] * e[None, :, 0]
    det = np.where(np.abs(det) < 1e-12, 1e-12, det)
    t = (h[None, :, 0] * -e[None, :, 1] + h[None, :, 1] * e[None, :, 0]) / det
    s = (d[:, None, 0] * h[None, :, 1] - d[:, None, 1] * h[None, :, 0]) / det
    good = (t > 0) & (s >= -1e-6) & (s <= 1 + 1e-6)
    return np.where(good, t, 0).max(axis=1)


class Grid:
    """Nappe de `rows` × `cols` points. `u` fait le tour (0 et 1 : la couture), `v` descend ou monte le long de l'axe."""

    def __init__(self, points, u, v):
        self.p = points
        self.u, self.v = np.broadcast_arrays(np.asarray(u)[None, :], np.asarray(v)[:, None])
        self.closed = np.allclose(points[:, 0], points[:, -1])

    @property
    def shape(self):
        return self.p.shape[:2]

    def normals(self):
        p = self.p
        if self.closed:
            ring = np.concatenate([p[:, -2:-1], p, p[:, 1:2]], axis=1)
            du = np.gradient(ring, axis=1)[:, 1:-1]
        else:
            du = np.gradient(p, axis=1)
        dv = np.gradient(p, axis=0)
        # Là où des tours se touchent, la pente n'est plus définie : elle vient alors des voisins.
        raw = np.cross(du, dv)
        n = unit(raw + ndimage.gaussian_filter1d(raw, 1.2, axis=0, mode='nearest') * 0.15)
        centre = p.mean(axis=1, keepdims=True)
        return n if ((p - centre) * n).sum() > 0 else -n

    def push(self, height):
        """Soulève la nappe le long de ses normales."""
        self.p = self.p + self.normals() * np.asarray(height)[..., None]
        if self.closed:
            self.p[:, -1] = self.p[:, 0]
        return self

    def smooth(self, times=1, along=True, around=True):
        for _ in range(times):
            p = self.p
            if around:
                ring = np.concatenate([p[:, -2:-1], p, p[:, 1:2]], axis=1) if self.closed else np.concatenate([p[:, :1], p, p[:, -1:]], axis=1)
                p = p * 0.5 + (ring[:, :-2] + ring[:, 2:]) * 0.25
            if along:
                q = p.copy()
                q[1:-1] = p[1:-1] * 0.5 + (p[:-2] + p[2:]) * 0.25
                p = q
            self.p = p
        return self

    def quads(self):
        h, w = self.shape
        i = np.arange(h * w).reshape(h, w)
        q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], axis=-1).reshape(-1, 4)
        return q

    def outward_quads(self):
        """Faces tournées vers l'extérieur."""
        q = self.quads()
        flat = self.p.reshape(-1, 3)
        n = np.cross(flat[q[:, 1]] - flat[q[:, 0]], flat[q[:, 3]] - flat[q[:, 0]])
        return q if (n * self.normals().reshape(-1, 3)[q[:, 0]]).sum() > 0 else q[:, ::-1]


class Tailor:
    """Mesure le corps et tend les nappes autour."""

    def __init__(self, body):
        self.body = body
        quads = body.base.faces['body']
        tris = triangles(quads)
        w = body.weights[:13380]
        share = lambda names: sum(w[:, ORDER.index(n)] for n in names)[tris].mean(axis=1)
        self.tris = {'torso': tris[share(['upperarm.l', 'upperarm.r', 'lowerarm.l', 'lowerarm.r', 'wrist.l', 'wrist.r', 'hand.l', 'hand.r']) < 0.62]}
        self.tris['trunk'] = self.tris['torso'][share(['head'])[np.nonzero(share(['upperarm.l', 'upperarm.r', 'lowerarm.l', 'lowerarm.r', 'wrist.l', 'wrist.r', 'hand.l', 'hand.r']) < 0.62)[0]] < 0.3]
        self.tris['neck'] = tris[share(['head']) > 0.1]
        for s in 'lr':
            self.tris[f'arm.{s}'] = tris[share([f'upperarm.{s}', f'lowerarm.{s}', f'wrist.{s}', f'hand.{s}']) > 0.25]
            self.tris[f'leg.{s}'] = tris[share([f'upperleg.{s}', f'lowerleg.{s}', f'foot.{s}', f'toes.{s}']) > 0.3]
            self.tris[f'foot.{s}'] = tris[share([f'lowerleg.{s}', f'foot.{s}', f'toes.{s}']) > 0.5]

    def rays(self, where, origins, dirs, reach):
        t = self.tris[where]
        v = self.body.v
        a = v[t[:, 0]]
        shape = dirs.shape[:-1]
        origins = np.broadcast_to(origins, dirs.shape).reshape(-1, 3)
        r = _cast(origins.astype(float), dirs.reshape(-1, 3).astype(float), a, v[t[:, 1]] - a, v[t[:, 2]] - a, np.broadcast_to(reach, shape).reshape(-1).astype(float))
        return r.reshape(shape)

    def tube(self, where, centres, axes, front, cols, ease, reach, hull=1.0, soft=1.5, lift=None, v=None, cap=None):
        """Tours autour d'un axe. `lift` change la direction des rayons, pour passer par-dessus une épaule. `cap` : tours où un rayon qui ne touche rien s'arrête à `reach`."""
        rows = len(centres)
        theta = np.linspace(-np.pi, np.pi, cols + 1)
        axes = unit(np.asarray(axes, float))
        front = np.broadcast_to(front, axes.shape)
        e1 = unit(front - axes * (front * axes).sum(-1, keepdims=True))
        e2 = np.cross(axes, e1)
        d = np.cos(theta)[None, :, None] * e1[:, None] + np.sin(theta)[None, :, None] * e2[:, None]
        if lift is not None:
            d = lift(d)
        r = self.rays(where, np.asarray(centres)[:, None], d[:, :-1], np.asarray(reach) if np.ndim(reach) else reach)
        if cap is not None:
            r = np.where((r <= 0) & np.asarray(cap)[:, None], np.asarray(reach), r)
        r = np.stack([fill_ring(row) for row in r])
        # Un tour qui ne croise rien reprend le plus proche qui touche le corps.
        met = np.nonzero((r > 0).all(axis=1))[0]
        for i in np.nonzero(~(r > 0).all(axis=1))[0]:
            r[i] = r[met[np.argmin(np.abs(met - i))]]
        if hull:
            r = np.stack([row * (1 - hull) + hull_ring(row, theta[:-1]) * hull for row in r])
        r = ndimage.gaussian_filter1d(r, soft * cols / 64, axis=1, mode='wrap')
        r = ndimage.gaussian_filter1d(r, soft * 0.7, axis=0, mode='nearest')
        ease = np.asarray(ease)
        r = r + (ease[:, None] if ease.ndim == 1 else ease[:, :-1] if ease.ndim == 2 else ease)
        r = np.concatenate([r, r[:, :1]], axis=1)
        points = np.asarray(centres)[:, None] + d * r[..., None]
        return Grid(points, theta / (2 * np.pi) + 0.5, np.linspace(0, 1, rows) if v is None else v)


def path(points, count, frame_from=None):
    """Points réguliers le long d'une ligne brisée, avec la direction adoucie."""
    points = np.asarray(points, float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    t = np.linspace(0, s[-1], count)
    p = np.stack([np.interp(t, s, points[:, k]) for k in range(3)], axis=1)
    fine = ndimage.gaussian_filter1d(p, count * 0.05, axis=0, mode='nearest')
    d = unit(np.gradient(fine, axis=0))
    return fine, d, s[-1]


def skirt_weights(body, p, waist, soft_side, shin=0.75, thigh=0.94, behind=None):
    """Jupe : tenue au bassin en haut, puis à chaque cuisse, puis en partie au mollet. Entre les jambes, un mélange."""
    out = np.zeros((len(p), len(ORDER)))
    hip = body.bone('upperleg.l')[1]
    knee = body.bone('lowerleg.l')[1]
    y = p[:, 1]
    left = np.clip(0.5 + p[:, 0] / (2 * soft_side), 0, 1)
    left = left * left * (3 - 2 * left)
    span = hip - knee
    t = np.clip((waist - y) / (waist - (hip - span * 0.42)), 0, 1)
    if behind is not None:
        # Un cuir raide tombe droit derrière, même quand les genoux plient.
        z = np.clip((p[:, 2] - body.bone('hips')[2]) / (9 * body.cm) + 0.45, 0, 1)
        thigh = behind + (thigh - behind) * z * z * (3 - 2 * z)
    leg = thigh * t * t * (3 - 2 * t)
    k = np.clip((knee + span * 0.16 - y) / (span * 0.42), 0, 1)
    low = shin * k * k * (3 - 2 * k)
    # Au-dessus de la taille, la jupe suit un peu le ventre.
    up = np.clip((y - waist) / (0.1 * span) + 0.5, 0, 1) * 0.5
    ids = {n: ORDER.index(n) for n in ('hips', 'spine', 'upperleg.l', 'upperleg.r', 'lowerleg.l', 'lowerleg.r')}
    out[:, ids['hips']] = (1 - leg) * (1 - up)
    out[:, ids['spine']] = (1 - leg) * up
    for s, share in (('l', left), ('r', 1 - left)):
        out[:, ids[f'upperleg.{s}']] = leg * share * (1 - low)
        out[:, ids[f'lowerleg.{s}']] = leg * share * low
    return out / out.sum(axis=1, keepdims=True)
