"""Outils de géométrie : subdivision, normales, simplification, et passage de la surface à l'image."""
import numba as nb
import numpy as np
import scipy.sparse as sp
from scipy import ndimage


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def triangles(quads):
    """Coupe chaque quadrilatère en deux. Un triangle est noté par un dernier sommet répété."""
    q = np.asarray(quads)
    if q.shape[1] == 3:
        return q
    t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def normals(v, tris):
    a, b, c = v[tris[:, 0]], v[tris[:, 1]], v[tris[:, 2]]
    face = np.cross(b - a, c - a)
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, tris[:, k], face)
    return unit(n)


def compact(faces):
    """Ne garde que les sommets cités : renvoie leurs numéros d'origine, et les faces renumérotées."""
    used, inverse = np.unique(faces, return_inverse=True)
    return used, inverse.reshape(np.shape(faces))


def catmull(quads, count):
    """Matrice de subdivision de Catmull-Clark et nouvelles faces. S'applique à toute grandeur portée par les sommets."""
    q = np.asarray(quads)
    nf = len(q)
    edges = np.sort(np.stack([q, np.roll(q, -1, axis=1)], axis=2).reshape(-1, 2), axis=1)
    uniq, inv, uses = np.unique(edges, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    ne = len(uniq)
    fi = np.repeat(np.arange(nf), 4)
    F = sp.csr_matrix((np.full(nf * 4, 0.25), (fi, q.reshape(-1))), (nf, count))
    border = uses != 2
    ei = np.arange(ne)
    mid = sp.csr_matrix((np.full(ne * 2, 0.5), (np.repeat(ei, 2), uniq.reshape(-1))), (ne, count))
    near = sp.csr_matrix((np.full(nf * 4, 0.5), (inv, fi)), (ne, nf)) @ F
    inside = sp.diags((~border).astype(float))
    E = inside @ (mid * 0.5 + near * 0.5) + sp.diags(border.astype(float)) @ mid
    # Sommets : règle lisse à l'intérieur, courbe au bord.
    valence = np.bincount(uniq.reshape(-1), minlength=count).astype(float)
    on_edge = np.zeros(count, bool)
    on_edge[uniq[border].reshape(-1)] = True
    n = np.maximum(valence, 1)
    faces_of = sp.csr_matrix((np.ones(nf * 4), (q.reshape(-1), fi)), (count, nf))
    edges_of = sp.csr_matrix((np.ones(ne * 2), (uniq.reshape(-1), np.repeat(ei, 2))), (count, ne))
    nfaces = np.maximum(np.asarray(faces_of.sum(axis=1)).ravel(), 1)
    smooth = sp.diags(1 / (n * nfaces)) @ faces_of @ F + sp.diags(2 / (n * n)) @ edges_of @ mid + sp.diags((n - 3) / n)
    be = sp.diags(border.astype(float))
    nb_edges = np.maximum(np.asarray((edges_of @ be).sum(axis=1)).ravel(), 1)
    curve = sp.diags(0.5 / nb_edges) @ edges_of @ be @ mid + sp.identity(count) * 0.5
    V = sp.diags((~on_edge).astype(float)) @ smooth + sp.diags(on_edge.astype(float)) @ curve
    M = sp.vstack([V, E, F]).tocsr()
    e = inv.reshape(nf, 4) + count
    f = np.arange(nf) + count + ne
    out = np.concatenate([np.stack([q[:, k], e[:, k], f, e[:, k - 1]], axis=1) for k in range(4)])
    return M, out


def linear(quads, count):
    """Même découpage que `catmull`, sans rien arrondir : pour les coordonnées de texture."""
    q = np.asarray(quads)
    nf = len(q)
    edges = np.sort(np.stack([q, np.roll(q, -1, axis=1)], axis=2).reshape(-1, 2), axis=1)
    uniq, inv = np.unique(edges, axis=0, return_inverse=True)
    ne = len(uniq)
    F = sp.csr_matrix((np.full(nf * 4, 0.25), (np.repeat(np.arange(nf), 4), q.reshape(-1))), (nf, count))
    E = sp.csr_matrix((np.full(ne * 2, 0.5), (np.repeat(np.arange(ne), 2), uniq.reshape(-1))), (ne, count))
    M = sp.vstack([sp.identity(count), E, F]).tocsr()
    e = inv.reshape(nf, 4) + count
    f = np.arange(nf) + count + ne
    out = np.concatenate([np.stack([q[:, k], e[:, k], f, e[:, k - 1]], axis=1) for k in range(4)])
    return M, out


def laplacian(tris, count):
    """Moyenne des voisins, pour lisser."""
    i = np.concatenate([tris[:, a] for a in (0, 1, 2, 1, 2, 0)])
    j = np.concatenate([tris[:, a] for a in (1, 2, 0, 0, 1, 2)])
    A = sp.csr_matrix((np.ones(len(i)), (i, j)), (count, count))
    A.data[:] = 1
    return sp.diags(1 / np.maximum(np.asarray(A.sum(axis=1)).ravel(), 1)) @ A


@nb.njit(cache=True)
def _raster(uv, tris, w, h, owner, bary):
    for t in range(len(tris)):
        a, b, c = tris[t]
        ax, ay = uv[a, 0] * w - 0.5, uv[a, 1] * h - 0.5
        bx, by = uv[b, 0] * w - 0.5, uv[b, 1] * h - 0.5
        cx, cy = uv[c, 0] * w - 0.5, uv[c, 1] * h - 0.5
        area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(area) < 1e-12:
            continue
        x0, x1 = max(0, int(np.ceil(min(ax, bx, cx) - 1e-6))), min(w - 1, int(np.floor(max(ax, bx, cx) + 1e-6)))
        y0, y1 = max(0, int(np.ceil(min(ay, by, cy) - 1e-6))), min(h - 1, int(np.floor(max(ay, by, cy) + 1e-6)))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                wb = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area
                wc = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area
                wa = 1 - wb - wc
                if wa >= -1e-6 and wb >= -1e-6 and wc >= -1e-6:
                    owner[y, x] = t
                    bary[y, x, 0], bary[y, x, 1], bary[y, x, 2] = wa, wb, wc


class Chart:
    """Correspondance entre une image et une surface dépliée : pour chaque pixel, son triangle et sa place dedans."""

    def __init__(self, uv, tris, w, h=None):
        h = h or w
        self.owner = np.full((h, w), -1, np.int32)
        self.bary = np.zeros((h, w, 3), np.float32)
        self.tris = np.asarray(tris, np.int64)
        _raster(np.asarray(uv, np.float64), self.tris, w, h, self.owner, self.bary)
        self.mask = self.owner >= 0

    def read(self, values):
        """Une grandeur des sommets, étalée dans l'image. Zéro en dehors."""
        values = np.asarray(values, np.float32)
        flat = values.reshape(len(values), -1)
        out = np.zeros((*self.owner.shape, flat.shape[1]), np.float32)
        t = self.tris[self.owner[self.mask]]
        b = self.bary[self.mask]
        out[self.mask] = (flat[t[:, 0]] * b[:, :1] + flat[t[:, 1]] * b[:, 1:2] + flat[t[:, 2]] * b[:, 2:])
        return out[..., 0] if values.ndim == 1 else out


def bleed(image, mask, reach=None):
    """Étale les bords au-delà des zones peintes : les images réduites ne bavent pas."""
    if mask.all() or not mask.any():
        return image
    distance, (iy, ix) = ndimage.distance_transform_edt(~mask, return_indices=True)
    out = image[iy, ix]
    if reach:
        far = distance > reach
        out[far] = image[mask].mean(axis=0)
    return out


def tangent_normals(low_uv, low_tris, low_v, low_n, w, high):
    """Relief : la normale détaillée `high` (image, repère du monde), dite dans le repère du maillage simplifié."""
    chart = Chart(low_uv, low_tris, w)
    n = unit(chart.read(low_n))
    a, b, c = (low_tris[:, k] for k in range(3))
    e1, e2 = low_v[b] - low_v[a], low_v[c] - low_v[a]
    d1, d2 = low_uv[b] - low_uv[a], low_uv[c] - low_uv[a]
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
    tu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det
    tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det
    own = np.maximum(chart.owner, 0)
    tu, tv = tu[own], tv[own]
    tu = tu - n * (tu * n).sum(-1, keepdims=True)
    tv = tv - n * (tv * n).sum(-1, keepdims=True)
    # Même construction que le moteur : les deux axes suivent l'image, l'un vers la droite, l'autre vers le haut.
    t, bt = unit(tu), -unit(tv)
    out = np.stack([(high * t).sum(-1), (high * bt).sum(-1), (high * n).sum(-1)], -1)
    out[..., 2] = np.maximum(out[..., 2], 0.15)
    out[~chart.mask] = (0, 0, 1)
    return unit(out), chart.mask


def bumped(position, normal, height, mask):
    """Normales d'une surface dont chaque pixel est soulevé de `height`."""
    lifted = position + normal * height[..., None]
    filled = bleed(lifted, mask)
    du = np.gradient(filled, axis=1)
    dv = np.gradient(filled, axis=0)
    n = unit(np.cross(du, dv))
    return np.where((n * normal).sum(-1, keepdims=True) < 0, -n, n)


def simplify(v, tris, target, attributes=None, weights=None, lock=None, error=0.05):
    """Moins de triangles sans déplacer un seul sommet : poids, expressions et images restent justes."""
    import ctypes as c
    from meshoptimizer.simplifier import lib
    idx = np.ascontiguousarray(np.asarray(tris).reshape(-1), np.uint32)
    pos = np.ascontiguousarray(v, np.float32)
    extra = np.zeros((len(v), 1), np.float32) if attributes is None else np.ascontiguousarray(attributes, np.float32)
    rates = np.asarray([0.0] if attributes is None else weights, np.float32)
    out = np.zeros_like(idx)
    pointer = lambda a, kind: a.ctypes.data_as(c.POINTER(kind))
    # L'enveloppe Python ne déclare pas les types de cette fonction : on l'appelle directement.
    run = lib.meshopt_simplifyWithAttributes
    size, floats, uints = c.c_size_t, c.POINTER(c.c_float), c.POINTER(c.c_uint)
    run.argtypes = [uints, uints, size, floats, size, size, floats, size, floats, size, c.POINTER(c.c_ubyte), size, c.c_float, c.c_uint, floats]
    run.restype = size
    fixed = None if lock is None else np.ascontiguousarray(lock, np.uint8)
    count = run(pointer(out, c.c_uint), pointer(idx, c.c_uint), len(idx), pointer(pos, c.c_float), len(pos), 12, pointer(extra, c.c_float), extra.shape[1] * 4,
                pointer(rates, c.c_float), len(rates), None if fixed is None else pointer(fixed, c.c_ubyte), int(target) * 3, error, 0, None)
    return out[:count].reshape(-1, 3).astype(np.int64)


def noise(points, seed=0, octaves=4, gain=0.5):
    """Bruit continu dans l'espace, entre -1 et 1 environ."""
    p = np.asarray(points, np.float64)
    flat = p.reshape(-1, p.shape[-1])
    if flat.shape[1] < 3:
        flat = np.concatenate([flat, np.zeros((len(flat), 3 - flat.shape[1]))], axis=1)
    total = np.zeros(len(flat))
    amp, norm, scale = 1.0, 0.0, 1.0
    for o in range(octaves):
        total += amp * _noise(flat * scale, seed + o * 101)
        norm += amp
        amp *= gain
        scale *= 2.03
    return (total / norm).reshape(p.shape[:-1]).astype(np.float32)


@nb.njit(cache=True)
def _hash(x, y, z, seed):
    h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 16)) * 2246822519) & 0xFFFFFFFF
    return ((h ^ (h >> 13)) & 0xFFFFFF) / 0xFFFFFF * 2 - 1


@nb.njit(cache=True, parallel=False)
def _noise(p, seed):
    out = np.zeros(len(p))
    for i in range(len(p)):
        fx, fy, fz = np.floor(p[i, 0]), np.floor(p[i, 1]), np.floor(p[i, 2])
        x, y, z = p[i, 0] - fx, p[i, 1] - fy, p[i, 2] - fz
        ix, iy, iz = int(fx), int(fy), int(fz)
        u, v, w = x * x * x * (x * (x * 6 - 15) + 10), y * y * y * (y * (y * 6 - 15) + 10), z * z * z * (z * (z * 6 - 15) + 10)
        s = 0.0
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    s += _hash(ix + a, iy + b, iz + c, seed) * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
        out[i] = s
    return out * 1.3


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    k = np.asarray(k)[..., None] if np.ndim(k) and np.ndim(k) < max(np.ndim(a), np.ndim(b)) else k
    return a * (1 - k) + b * k


def turn(axis, angle):
    """Matrice de rotation autour d'un axe."""
    x, y, z = unit(np.asarray(axis, float))
    c, s = np.cos(angle), np.sin(angle)
    k = 1 - c
    return np.array([[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]])


def between(a, b):
    """Plus petite rotation qui amène la direction `a` sur `b`."""
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float))
    axis = np.cross(a, b)
    length = np.linalg.norm(axis)
    return np.eye(3) if length < 1e-9 else turn(axis, np.arctan2(length, a @ b))


def quat_matrix(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def matrix_quat(m):
    """L'inverse de `quat_matrix` : x, y, z, w."""
    k = int(np.argmax([*np.diag(m), np.trace(m)]))
    if k == 3:
        q = np.array([m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], 1 + np.trace(m)])
    else:
        a, b = (k + 1) % 3, (k + 2) % 3
        q = np.zeros(4)
        q[k], q[a], q[b], q[3] = 1 + m[k, k] - m[a, a] - m[b, b], m[a, k] + m[k, a], m[b, k] + m[k, b], m[b, a] - m[a, b]
    return q / np.linalg.norm(q)
