"""Peau, lèvres, sourcils, yeux et dents, peints dans l'image `Tête`. Tout est repéré en centimètres depuis le milieu des yeux."""
import os

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

from geo import bleed, mix, noise, smoothstep
from strands import strand

LOOK = {
    'brother': dict(base=(0.600, 0.452, 0.372), red=(0.585, 0.318, 0.268), brow=(0.095, 0.075, 0.07), brow_full=1.0, lips=(0.490, 0.300, 0.265), iris=(0.20, 0.14, 0.095), stubble=0.55, freckles=0.05, age=0.12, dark_eyes=0.55, pores=1.0, hair=(0.07, 0.06, 0.06)),
    'sister': dict(base=(0.640, 0.498, 0.418), red=(0.650, 0.348, 0.292), brow=(0.13, 0.095, 0.08), brow_full=0.72, lips=(0.565, 0.325, 0.290), iris=(0.24, 0.155, 0.09), stubble=0.0, freckles=1.0, age=0.0, dark_eyes=0.22, pores=0.45, hair=(0.075, 0.06, 0.055)),
    'mother': dict(base=(0.600, 0.462, 0.388), red=(0.590, 0.335, 0.288), brow=(0.17, 0.14, 0.13), brow_full=0.6, lips=(0.485, 0.310, 0.280), iris=(0.22, 0.19, 0.15), stubble=0.0, freckles=0.12, age=1.0, dark_eyes=0.7, pores=0.9, hair=(0.16, 0.145, 0.14)),
}


def blob(q, x, y, sx, sy, both=True):
    d = np.abs(q[..., 0]) if both else q[..., 0]
    return np.exp(-((d - x) / sx) ** 2 - ((q[..., 1] - y) / sy) ** 2)


def mask_file(mpfb, name, raw, inside):
    """Masque livré avec MPFB (CC0), lu aux coordonnées d'origine."""
    image = np.asarray(Image.open(os.path.join(mpfb, 'textures', f'mpfb_{name}.jpg')).convert('L'), np.float32) / 255
    h, w = image.shape
    out = np.zeros(raw.shape[:2], np.float32)
    out[inside] = ndimage.map_coordinates(image, [(1 - raw[inside][:, 1]) * h - 0.5, raw[inside][:, 0] * w - 0.5], order=1)
    return out


class Marks:
    """Places du visage, en centimètres depuis le milieu des yeux."""

    def __init__(self, body):
        b, v, cm = body.base, body.v, body.cm
        j = lambda n, end='head': (b.joint(v, b.bones[n][end]) - body.eye_mid) / cm
        self.eye = (body.eyes['l'] - body.eye_mid) / cm
        self.mouth = (j('oris06', 'tail') + j('oris01', 'tail')) / 2
        self.chin = j('oris02')
        k = self.eye[0] / 2.95
        # Ligne du sourcil, sur l'os : la racine un peu basse, l'arche aux deux tiers.
        low, arch, tail = {'brother': (-0.75, -0.05, 0.40), 'sister': (-0.80, -0.20, 0.42), 'mother': (-0.62, -0.18, 0.40)}[body.who]
        self.brow = np.array([j('oculi01.L', 'tail'), j('oculi01.L'), j('oculi02.L')]) + np.array([[-0.05, low, 0], [0.35, arch, 0], [-0.1, tail, 0]]) * k
        skin = (v[:13380] - body.eye_mid) / cm
        mid = (np.abs(skin[:, 0]) < 0.8) & (skin[:, 1] < -1) & (skin[:, 1] > self.mouth[1] + 1)
        self.nose = skin[np.nonzero(mid)[0][np.argmax(skin[mid][:, 2])]]
        self.k = self.eye[0] / 2.95


def paint_face(body, q, n, raw, inside, mpfb, hairline, rng):
    """Couleur, relief (en centimètres) et rugosité du visage et du cou."""
    look = LOOK[body.who]
    m = Marks(body)
    k = m.k
    shape = q.shape[:2]
    base, red = np.array(look['base']), np.array(look['red'])
    color = np.broadcast_to(base, (*shape, 3)).copy()
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    front = smoothstep(0.0, 0.5, n[..., 2])
    ears = ndimage.gaussian_filter(mask_file(mpfb, 'ears', raw, inside), 1.0)
    lips = ndimage.gaussian_filter(mask_file(mpfb, 'lips', raw, inside), 0.8)
    lids = ndimage.gaussian_filter(mask_file(mpfb, 'eyelids', raw, inside), 1.5)
    # Grandes zones : front plus jaune, milieu rouge, bas plus froid.
    blotch = noise(q * 0.42, 3, 4)
    fine = noise(q * 3.1, 7, 3)
    color = mix(color, base * (1.03, 1.02, 0.95), smoothstep(1.5 * k, 5 * k, y) * front * 0.7)
    nose = blob(q, 0, m.nose[1], 1.15 * k, 1.1 * k, False) * smoothstep(m.nose[2] - 3.0 * k, m.nose[2] - 0.5, z)
    wings = blob(q, 1.45 * k, m.nose[1] - 0.45 * k, 0.55 * k, 0.6 * k)
    cheeks = blob(q, m.eye[0] * 1.18, m.nose[1] + 0.35 * k, 1.75 * k, 1.35 * k) * front
    chin = blob(q, 0, m.chin[1] + 1.3 * k, 1.5 * k, 1.0 * k, False) * front
    child = body.who == 'sister'
    color = mix(color, red, np.clip(nose * (0.50 if not child else 0.42) + wings * 0.42 + cheeks * (0.34 if not child else 0.42) + chin * 0.16 + ears * 0.50, 0, 0.8) * (0.8 + 0.5 * blotch))
    # Autour des yeux : peau fine, plus sombre et violacée.
    ring = np.exp(-(((np.abs(x) - m.eye[0]) / (1.9 * k)) ** 2 + ((y + 0.35 * k) / (1.25 * k)) ** 2) ** 1.4)
    under = np.exp(-(((np.abs(x) - m.eye[0] + 0.35 * k) / (1.5 * k)) ** 2 + ((y + 1.35 * k) / (0.55 * k)) ** 2))
    inner = blob(q, m.eye[0] - 1.65 * k, 0.05 * k, 0.55 * k, 0.8 * k)
    color = mix(color, base * (0.66, 0.54, 0.56), np.clip(ring * 0.45 + under * 0.55 + inner * 0.45, 0, 1) * look['dark_eyes'])
    color = mix(color, red * (0.9, 0.78, 0.80), lids * 0.35)
    # Marbrures : la peau n'est jamais d'une seule couleur.
    color = color * (1 + 0.055 * blotch[..., None] * np.array([0.6, 1.0, 1.1])) * (1 + 0.035 * fine[..., None])
    veins = noise(q * 1.3 + 40, 23, 3)
    color = mix(color, color * (0.93, 0.99, 1.04), smoothstep(0.25, 0.7, veins) * 0.6)
    height = np.zeros(shape, np.float32)
    rough = np.full(shape, 0.62, np.float32)
    rough -= 0.10 * nose + 0.07 * blob(q, 0, 3.6 * k, 2.4 * k, 1.4 * k, False) * front + 0.05 * cheeks
    # Pores : des creux serrés, plus marqués sur le nez et les joues.
    pores = noise(q * 9.5, 31, 2)
    grain = noise(q * 5.2, 37, 2)
    height -= (np.clip(pores, 0, 1) * 0.0075 * (0.5 + nose + 0.8 * cheeks) + grain * 0.0045) * look['pores']
    color *= 1 - 0.07 * np.clip(pores, 0, 1)[..., None] * (0.5 + nose + cheeks)[..., None] * look['pores']
    height, color = wrinkles(body, m, q, front, height, color, look)
    if look['stubble']:
        beard = np.maximum.reduce([
            blob(q, 0, m.chin[1] + 0.9 * k, 2.8 * k, 1.9 * k, False), blob(q, 0, m.mouth[1] + 1.35 * k, 1.9 * k, 0.55 * k, False) * 0.95,
            np.exp(-((np.abs(x) - 5.6 * k) / (1.6 * k)) ** 2) * smoothstep(-2.0 * k, -5.0 * k, y) * smoothstep(m.chin[1] - 2.5 * k, m.chin[1] + 0.5 * k, y) * 0.85,
            smoothstep(m.chin[1] + 1.2 * k, m.chin[1] - 0.4 * k, y) * smoothstep(m.chin[1] - 5.0 * k, m.chin[1] - 1.5 * k, y) * smoothstep(0.5, 2.5, z + 4) * 0.7])
        beard = np.clip(beard, 0, 1) * (1 - lips) * (0.75 + 0.5 * noise(q * 0.9, 77, 2))
        color = mix(color, base * (0.60, 0.63, 0.68), np.clip(beard, 0, 1) * 0.42 * look['stubble'] / 0.55)
        dots = noise(q * 17.0, 51, 1)
        hair = smoothstep(0.42, 0.85, dots) * np.clip(beard * 1.3 - 0.15, 0, 1)
        color = mix(color, np.array([0.13, 0.11, 0.105]), hair * 0.42 * look['stubble'] / 0.55)
        height += hair * 0.006
    # Lèvres : bord doux, plis verticaux, un peu plus lisses.
    ys = (y - m.mouth[1]) / k
    lipc = np.array(look['lips'])
    folds = noise(np.stack([x * 5.5, y * 0.6, z * 0.6], -1), 61, 2)
    lipt = lipc * (1 - 0.10 * np.clip(folds, -1, 1)[..., None]) * (1 + 0.06 * blotch[..., None])
    lipt = mix(lipt, lipc * 0.72, np.exp(-(np.abs(ys) / 0.16) ** 2) * 0.8)
    color = mix(color, lipt, smoothstep(0.15, 0.85, lips) * 0.86)
    height -= np.clip(folds, 0, 1) * lips * 0.012
    rough = mix(rough, 0.46, lips)
    # Rousseur.
    if look['freckles']:
        color = freckles(color, q, n, m, k, look['freckles'], rng)
    # Oreilles : creux plus rouges.
    color = mix(color, color * (0.95, 0.80, 0.78), ears * 0.4)
    # Cuir chevelu : déjà sombre sous les cheveux, avec un bord de petits poils.
    under_hair = hairline(q)
    thread = noise(np.stack([x * 5.0, y * 0.9, z * 1.4], -1), 91, 2)
    edge = smoothstep(-0.7, 0.9, under_hair + thread * 0.9)
    color = mix(color, np.array(look['hair']) * 1.25, np.clip(edge, 0, 1) * 0.93)
    rough = mix(rough, 0.8, edge)
    # Le cou reçoit moins de sang et plus d'ombre.
    low = smoothstep(m.chin[1] - 1 * k, m.chin[1] - 4 * k, y)
    color = color * (1 - 0.07 * low[..., None])
    return color, height, rough, lips, m


def wrinkles(body, m, q, front, height, color, look):
    """Rides : des sillons tracés de face. Discrets chez les jeunes, bien là chez la mère."""
    k, age = m.k, look['age']
    x, y = np.abs(q[..., 0]), q[..., 1]
    wob = noise(q * 0.8, 13, 2) * 0.12 * k

    def groove(points, width, depth, dark=0.25):
        nonlocal height, color
        p = np.array(points, float) * k
        best = np.full(x.shape, 1e9)
        along = np.zeros(x.shape)
        for i in range(len(p) - 1):
            a, d = p[i], p[i + 1] - p[i]
            t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1)
            dist = np.hypot(x - a[0] - d[0] * t, y + wob - a[1] - d[1] * t)
            along = np.where(dist < best, (i + t) / (len(p) - 1), along)
            best = np.minimum(best, dist)
        fade = np.sin(np.pi * np.clip(along, 0.02, 0.98)) ** 0.6 * front
        cut = np.exp(-(best / (width * k)) ** 2) * fade
        lip = np.exp(-((best - 2.0 * width * k) / (1.4 * width * k)) ** 2) * fade
        height = height + (lip * 0.35 - cut) * depth * k
        color = color * (1 - dark * cut[..., None] * np.array([0.7, 1.0, 1.0]))

    ex = m.eye[0] / k
    mx, my = 2.45, m.mouth[1] / k
    ny = m.nose[1] / k
    # Sillon du nez à la bouche, pli de la paupière, cerne.
    fold = 0.25 + 0.75 * age if body.who != 'sister' else 0.10
    groove([(1.75, ny + 0.45), (2.35, ny - 0.75), (2.95, my + 0.55), (3.05, my - 0.35)], 0.11, 0.055 * fold, 0.30 * fold)
    groove([(ex - 1.55, -0.55), (ex - 0.7, -1.15), (ex + 0.4, -1.30), (ex + 1.3, -1.0)], 0.10, 0.030 * (0.3 + age), 0.16 * (0.35 + age))
    groove([(ex - 1.35, 0.55), (ex - 0.4, 0.98), (ex + 0.7, 0.92), (ex + 1.65, 0.35)], 0.055, 0.020, 0.30)
    if age > 0.05:
        a = age
        for dy, w in ((0.35, 1.0), (-0.05, 0.9), (-0.45, 0.8), (-0.85, 0.6)):
            groove([(ex + 1.85, dy * 0.45), (ex + 2.4, dy * 0.95 - 0.05), (ex + 3.0, dy * 1.6 - 0.12)], 0.050, 0.030 * a * w, 0.20 * a * w)
        for h, w in ((3.35, 0.8), (4.15, 1.0), (4.95, 0.7)):
            groove([(0.0, h - 0.10), (1.2, h + 0.05), (2.6, h + 0.12), (3.9, h - 0.18)], 0.065, 0.028 * a * w, 0.14 * a * w)
            groove([(-0.3, h - 0.10), (0.0, h - 0.10), (0.3, h - 0.08)], 0.065, 0.016 * a * w, 0.08 * a * w)
        groove([(0.42, 1.55), (0.50, 2.1), (0.40, 2.7)], 0.065, 0.034 * a, 0.18 * a)
        groove([(2.35, my - 0.35), (2.65, my - 1.2), (2.55, my - 2.0)], 0.10, 0.035 * a, 0.16 * a)
        for i in range(6):
            groove([(0.25 + i * 0.32, my + 0.62), (0.22 + i * 0.36, my + 1.05), (0.20 + i * 0.36, my + 1.4)], 0.035, 0.012 * a, 0.08 * a)
        for h in (-13.4, -14.9):
            groove([(0, h), (2.0, h + 0.15), (4.0, h + 0.8)], 0.09, 0.035 * a, 0.12 * a)
        # Peau relâchée : un fin réseau de plis.
        net = noise(np.stack([q[..., 0] * 2.2, q[..., 1] * 4.5, q[..., 2] * 2.2], -1), 71, 3)
        height = height + net * 0.010 * a * k
    return height, color


def freckles(color, q, n, m, k, amount, rng):
    """Taches de rousseur : semées sur le nez et les pommettes, de tailles et de forces inégales."""
    flat = q.reshape(-1, 3)
    dens = (np.exp(-((np.abs(q[..., 0]) - 2.2 * k) / (2.3 * k)) ** 2 - ((q[..., 1] - m.nose[1] - 1.0 * k) / (1.35 * k)) ** 2) + 0.7 * blob(q, 0, m.nose[1] + 1.2 * k, 1.4 * k, 1.2 * k, False) + 0.13 * smoothstep(m.chin[1], m.chin[1] + 2, q[..., 1]) * smoothstep(5 * k, 3 * k, q[..., 1])) * smoothstep(0.1, 0.5, n[..., 2])
    d = dens.reshape(-1)
    count = int(330 * amount)
    if d.sum() <= 0 or count < 1:
        return color
    # Un tirage par surface réelle : les pixels sont plus serrés autour des traits.
    area = np.linalg.norm(np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0)), axis=-1).reshape(-1)
    area = np.minimum(area, np.percentile(area[d > 0.05], 97)) if (d > 0.05).any() else area
    p = d * area
    pick = rng.choice(len(flat), count, replace=False, p=p / p.sum())
    centres = flat[pick]
    size = rng.gamma(3.0, 0.017, count) + 0.022
    force = rng.uniform(0.25, 0.85, count)
    near = np.nonzero(d > 0.01)[0]
    tree = cKDTree(flat[near])
    tone = np.zeros(len(flat))
    for c, s, f in zip(centres, size, force):
        ids = near[tree.query_ball_point(c, s * 2.4)]
        dist = np.linalg.norm(flat[ids] - c, axis=1) * (1 + 0.25 * np.sin(ids * 0.7 % 3))
        tone[ids] = np.maximum(tone[ids], f * np.exp(-(dist / s) ** 2.5))
    return mix(color, color * np.array([0.70, 0.53, 0.43]), tone.reshape(q.shape[:2]) * 0.85)


def draw_brows(body, color, height, q, inside, m, look, rng):
    """Sourcils, poil à poil. Chaque poil part de la peau, dans l'image dépliée."""
    k = m.k
    h, w = inside.shape
    ids = np.nonzero(inside.reshape(-1))[0]
    pts = q.reshape(-1, 3)[ids]
    tree = cKDTree(pts)
    line = m.brow
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    cover = np.zeros((h, w))
    tone = np.zeros((h, w))
    raise_ = {'brother': 0.0, 'sister': -0.12, 'mother': -0.2}[body.who] * k
    thick = {'brother': 0.52, 'sister': 0.36, 'mother': 0.33}[body.who] * k

    def pixel(p):
        d, i = tree.query(p)
        f = ids[i]
        return np.array([f % w, f // w], float)
    for side in (1, -1):
        for _ in range(int(430 * look['brow_full'])):
            t = rng.uniform(0, 1) ** 0.92
            c = np.array([np.interp(t * s[-1], s, line[:, i]) for i in range(3)])
            band = thick * (0.62 + 0.75 * np.sin(np.pi * min(1, t * 0.9 + 0.16))) * (1 - 0.72 * t ** 3)
            off = rng.normal(0, 0.42) * band
            c = c + (0, off + raise_, 0)
            # À la racine du nez les poils montent, puis ils se couchent vers la tempe.
            angle = np.radians(np.interp(t, [0, 0.18, 0.5, 1], [78, 45, 14, -22]) + rng.normal(0, 11) - off / max(band, 1e-3) * 12)
            length = rng.uniform(0.42, 0.78) * k * (1 - 0.25 * t)
            points = []
            for f in np.linspace(0, 1, 4):
                bend = angle - f * 0.35
                p = c + length * f * np.array([np.cos(bend), np.sin(bend), 0])
                p = p * (side, 1, 1)
                p[2] = np.interp(abs(p[0]), line[:, 0], line[:, 2])
                points.append(pixel(p))
            jumps = np.linalg.norm(np.diff(points, axis=0), axis=1)
            if jumps.max() > 0.03 * w:
                continue
            soft = smoothstep(0, 0.10, t) * 0.5 + 0.5
            strand(cover, tone, points, 0.95 * w / 1024, rng.uniform(0.7, 1.45), (0.62 * soft, 0.35 * soft), (1.0, 0.45))
    c = np.array(look['brow'])
    shade = ndimage.gaussian_filter(cover, 3.2 * w / 1024)
    color = mix(color, color * 0.62, np.clip(shade, 0, 1) * 0.55)
    color = mix(color, c * np.maximum(tone, 0.5)[..., None], np.clip(cover, 0, 1) * 0.93)
    return color, height + cover * 0.012


def paint_eye(size, look, rng):
    """Œil vu de face, du centre de l'iris au fond du globe. L'ombre de la paupière est peinte en haut."""
    c = (np.arange(size) + 0.5) / size * 2 - 1
    X, Y = np.meshgrid(c, -c)
    r = np.hypot(X, Y) * 86
    a = np.arctan2(Y, X)
    ring = np.stack([np.cos(a), np.sin(a)], -1)
    white = np.array([0.80, 0.755, 0.72]) * np.ones((size, size, 1))
    veins = np.abs(noise(np.concatenate([ring * 3.2, (r / 60)[..., None]], -1), 5, 4))
    white = mix(white, np.array([0.70, 0.40, 0.36]), smoothstep(0.10, 0.0, veins) * smoothstep(33, 62, r) * 0.45)
    white = mix(white, np.array([0.66, 0.45, 0.41]), smoothstep(40, 80, r) * 0.55)
    edge = 29.0
    fibre = noise(np.concatenate([ring * 7.5, (r / 34)[..., None]], -1), 9, 3)
    fine = noise(np.concatenate([ring * 17, (r / 20)[..., None]], -1), 12, 2)
    iris = np.array(look['iris'])
    f = np.clip(r / edge, 0, 1)
    tint = iris * (0.85 + 0.55 * f[..., None]) * (1 + 0.42 * fibre + 0.25 * fine)[..., None]
    tint = mix(tint, iris * (1.75, 1.40, 1.05), np.exp(-((f - 0.48) / 0.14) ** 2) * 0.55)
    tint = mix(tint, iris * 0.22, smoothstep(0.80, 1.0, f))
    pupil = smoothstep(0.345, 0.30, f + fine * 0.012)
    tint = mix(tint, np.array([0.012, 0.010, 0.010]), pupil)
    color = mix(tint, white, smoothstep(edge - 1.8, edge + 1.8, r))
    # Paupière du haut : ombre portée, plus forte sur les bords.
    lid = smoothstep(2, 30, Y * 86)
    color = color * (1 - 0.66 * lid)[..., None]
    color = color * (1 - 0.25 * smoothstep(-20, -36, Y * 86))[..., None]
    color = color * (1 - 0.40 * smoothstep(30, 62, np.abs(X) * 86))[..., None]
    rough = np.where(r < 75, 0.10, 0.3)
    return color, rough


def paint_teeth(w, h, rng):
    X, Y = np.meshgrid(np.linspace(0, 1, w), np.linspace(0, 1, h))
    tooth = np.abs(((X * 14) % 1) - 0.5) * 2
    color = np.array([0.72, 0.655, 0.55]) * np.ones((h, w, 1))
    color *= (1 - 0.65 * smoothstep(0.84, 1.0, tooth))[..., None]
    color *= (0.55 + 0.45 * np.sin(np.pi * X))[..., None]
    return color * 0.55
