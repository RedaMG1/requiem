"""Cheveux : une calotte opaque qui suit le crâne, puis des rubans de mèches découpés par-dessus."""
import numpy as np
from scipy.spatial import cKDTree

from cloth import Grid
from geo import mix, noise, normals, smoothstep, triangles, turn, unit
from skeleton import ORDER
from strands import strand

STYLE = {
    'brother': dict(line=[(0, 5.7), (22, 5.9), (40, 5.0), (56, 3.7), (70, 1.2), (80, -1.2), (90, 0.6), (103, 1.2), (118, -2.5), (135, -6.0), (180, -7.5)], thick=1.1),
    'sister': dict(line=[(0, 6.5), (12, 6.2), (26, 5.9), (42, 4.7), (56, 3.2), (70, 1.0), (80, -0.4), (90, 0.9), (103, 0.8), (118, -2.2), (135, -4.8), (180, -5.6)], thick=0.9),
    'mother': dict(line=[(0, 5.6), (22, 5.7), (40, 4.9), (56, 3.7), (70, 1.3), (80, -0.4), (90, 0.8), (103, 0.9), (118, -2.4), (135, -5.0), (180, -6.0)], thick=1.0),
}
COLOR = {'brother': (0.215, 0.180, 0.165), 'sister': (0.235, 0.185, 0.160), 'mother': (0.255, 0.225, 0.212)}
# Image des cheveux : cinq rubans de mèches à gauche, une nappe pleine à droite.
STRIPS = 5
SPLIT = 0.60
# La nappe garde une marge : vue de loin, l'image réduite y mêlerait le vide des mèches voisines, et ferait des trous.
SOLID = (SPLIT + 0.045, 0.985)


def hairline(body):
    """Distance signée (cm) à la naissance des cheveux : positive dans les cheveux."""
    line = np.array(STYLE[body.who]['line'], float)
    k = body.eyes['l'][0] / body.cm / 2.95
    head = body.v[:13380][body.weights[:13380, ORDER.index('head')] > 0.95]
    zmid = ((head[:, 2].max() + head[:, 2].min()) / 2 - body.eye_mid[2]) / body.cm

    def at(q):
        a = np.degrees(np.abs(np.arctan2(q[..., 0], q[..., 2] - zmid)))
        return q[..., 1] - np.interp(a, line[:, 0], line[:, 1]) * k
    at.zmid = zmid
    return at


def strip_uv(k):
    x0 = (k + 0.04) / STRIPS * SPLIT
    x1 = (k + 0.96) / STRIPS * SPLIT
    return x0, x1


def paint_hair(who, size=512):
    """Couleur et découpe. Les rubans vont de la racine (haut) à la pointe (bas)."""
    n = size * 2
    rng = np.random.default_rng(77)
    base = np.array(COLOR[who])
    cover, tone = np.zeros((n, n)), np.zeros((n, n))
    grey = np.zeros((n, n))
    # Cinq mèches, de la plus fournie à quelques cheveux seuls. Chacune est faite de touffes, elles-mêmes faites de brins.
    for k, (locks, hairs, spread) in enumerate(((9, 15, 0.075), (8, 12, 0.070), (6, 11, 0.075), (5, 7, 0.055), (3, 3, 0.040))):
        x0, x1 = (v * n for v in strip_uv(k))
        w = x1 - x0
        for i in rng.permutation(locks):
            c = (i + rng.uniform(0.2, 0.8)) / locks * 0.86 + 0.07
            aim = 0.5 + (c - 0.5) * rng.uniform(0.35, 1.0) + rng.normal(0, 0.07)
            reach = rng.uniform(0.66, 0.99)
            start = rng.uniform(0.0, 0.07)
            bow, wave = rng.normal(0, 0.06), rng.uniform(0, 6.28)
            shade = rng.uniform(0.50, 1.25)
            silver = who == 'mother' and rng.random() < 0.30
            for _ in range(hairs):
                f = c + rng.normal(0, spread)
                tip = aim + rng.normal(0, spread * 0.35)
                length = reach * rng.uniform(0.80, 1.0)
                t = np.linspace(0, 1, 14)
                x = x0 + w * np.clip(f + (tip - f) * t ** 1.2 + bow * np.sin(np.pi * t) + 0.014 * np.sin(wave + t * 8), 0.015, 0.985)
                y = (start + rng.uniform(0, 0.035) + t * (length - start)) * (n - 4) + 1
                thick = rng.uniform(2.0, 4.6) if k < 3 else rng.uniform(2.8, 4.8)
                tint = shade * rng.uniform(0.65, 1.45)
                points = np.stack([x, y], 1)
                strand(cover.copy(), grey, points, thick * 0.9, 1.0 if silver and rng.random() < 0.7 else 0.0, (1, 1), (0.9, 0.4))
                strand(cover, tone, points, thick, tint, (1, 1), (0.9, 0.40))
    # Nappe pleine, plus sombre : c'est le fond, vu entre les mèches.
    a, b = int(SPLIT * n), n
    X, Y = np.meshgrid(np.linspace(0, 2, b - a), np.linspace(0, 1, n))
    ring = np.stack([np.cos(X * 2 * np.pi), np.sin(X * 2 * np.pi)], -1)
    bend = noise(np.concatenate([ring * 0.8, Y[..., None] * 1.4], -1), 2, 2)[..., None] * 0.35
    s1 = noise(np.concatenate([ring * 2.4 + bend, Y[..., None] * 1.6], -1), 3, 2)
    s2 = noise(np.concatenate([ring * 7.5 + bend * 2, Y[..., None] * 2.2], -1), 5, 2)
    s3 = noise(np.concatenate([ring * 20.0 + bend * 4, Y[..., None] * 2.6], -1), 8, 2)
    part = smoothstep(0.16, 0.0, np.abs(s2 + 0.3 * s1))
    tone[:, a:b] = np.clip(0.62 + 0.30 * s1 + 0.42 * s2 + 0.42 * s3 - 0.38 * part, 0.10, 1.5)
    cover[:, a:b] = 1
    grey[:, a:b] = smoothstep(0.35, 0.7, s2 + 0.6 * s3) if who == 'mother' else 0
    inside = cover > 0.35
    from geo import bleed
    tone, grey = bleed(tone, inside, 40), bleed(grey, inside, 40)
    color = base * tone[..., None]
    # Reflet peint : une bande un peu plus claire et froide, étirée le long des brins.
    sheen = np.exp(-((np.linspace(0, 1, n)[:, None] - 0.34 - 0.05 * np.sin(np.arange(n)[None] * 0.05)) / 0.13) ** 2)
    color = color * (1 + 0.55 * sheen * np.clip(tone - 0.45, 0, 1))[..., None]
    color = mix(color, np.array([0.46, 0.44, 0.43]) * (0.55 + 0.45 * tone)[..., None], np.clip(grey, 0, 1) * 0.75)
    image = np.concatenate([color, np.clip(cover, 0, 1)[..., None]], -1)
    image = image.reshape(size, 2, size, 2, 4).mean(axis=(1, 3))
    return np.clip(image, 0, 1)


class Hair:
    def __init__(self, body, scalp_v, scalp_quads, outfit):
        """`scalp_v`, `scalp_quads` : la peau de la tête, assez fine pour y poser les racines."""
        self.body, self.cm = body, body.cm
        self.k = body.eyes['l'][0] / body.cm / 2.95
        self.rng = np.random.default_rng({'brother': 5, 'sister': 6, 'mother': 7}[body.who])
        self.line = hairline(body)
        self.v = scalp_v
        self.quads = scalp_quads
        self.n = normals(scalp_v, triangles(scalp_quads))
        self.q = (scalp_v - body.eye_mid) / body.cm
        self.depth = self.line(self.q)
        self.tree = cKDTree(scalp_v)
        self.centre = body.eye_mid + np.array([0, 2.0 * self.k, self.line.zmid]) * self.cm
        self.outfit = outfit
        self.parts = []
        getattr(self, body.who)()

    # --- Outils ---

    def skull(self, p):
        """Peau la plus proche : point et normale, adoucis."""
        d, i = self.tree.query(p, k=5)
        w = 1 / np.maximum(d, 1e-4) ** 2
        w /= w.sum(axis=-1, keepdims=True)
        return (self.v[i] * w[..., None]).sum(axis=-2), unit((self.n[i] * w[..., None]).sum(axis=-2))

    def cap(self, pole, tiles, bulge=None):
        """Calotte : la peau du crâne gonflée. Ses mèches filent vers `pole`, ou en partent."""
        used = self.depth[self.quads].min(axis=1) > np.where(self.q[self.quads].mean(axis=1)[:, 2] > self.line.zmid + 3 * self.k, 0.45, 0.0)
        quads = self.quads[used]
        ids, q = np.unique(quads, return_inverse=True)
        q = q.reshape(-1, 4)
        thick = STYLE[self.body.who]['thick'] * self.k * self.cm
        depth = self.depth[ids]
        rise = smoothstep(0.1, 2.4, depth)
        lump = noise(self.q[ids] * 0.55, 4, 3)
        p = self.v[ids] + self.n[ids] * (thick * (0.05 + rise * (0.95 + 0.35 * lump)))[:, None]
        if bulge is not None:
            p = p + self.n[ids] * (bulge(self.q[ids]) * rise * self.cm)[:, None]
        # Les mèches se posent ensuite sur la calotte, pas sur la peau.
        self.v = self.v.copy()
        self.v[ids] = p
        self.n = normals(self.v, triangles(self.quads))
        self.tree = cKDTree(self.v)
        axis = unit(pole - self.centre)
        e1 = unit(np.cross(axis, [0.13, 0.31, 0.94]))
        e2 = np.cross(axis, e1)
        d = unit(p - self.centre)
        along = np.arccos(np.clip(d @ axis, -1, 1)) / np.pi
        around = np.arctan2(d @ e2, d @ e1) / (2 * np.pi) + 0.5
        # Une couture : les faces à cheval prennent des sommets à part.
        ua = around[q]
        wrap = np.ptp(ua, axis=1) > 0.5
        ua = np.where(wrap[:, None] & (ua < 0.5), ua + 1, ua) * tiles
        base = np.floor(ua.min(axis=1, keepdims=True))
        ua = ua - base
        corner_u = SOLID[0] + (SOLID[1] - SOLID[0]) * ua / 2.0
        corner_v = np.clip(along[q] / along.max() * 0.985 + 0.005, 0, 1)
        key = np.stack([q.reshape(-1), np.round(corner_u.reshape(-1) * 4096), np.round(corner_v.reshape(-1) * 4096)], 1).astype(np.int64)
        uniq, inv = np.unique(key, axis=0, return_inverse=True)
        n = normals(p, triangles(q))
        tone = 0.70 + 0.30 * smoothstep(0.0, 3.0, depth)
        self.parts.append(dict(name='cap', v=p[uniq[:, 0]], n=n[uniq[:, 0]], uv=uniq[:, 1:] / 4096.0, tris=triangles(inv.reshape(-1, 4)), tone=tone[uniq[:, 0]], budget=400))

    def ribbon(self, points, out, width, strip=None, tone=1.0, root=0.62, weights=None, flip=None, curl=0.0, free=False):
        """Un ruban de mèches. `out` : vers l'extérieur du crâne, à chaque point."""
        points, out = np.asarray(points), unit(np.asarray(out))
        m = len(points)
        t = np.linspace(0, 1, m)
        way = unit(np.gradient(points, axis=0))
        side = unit(np.cross(way, out))
        lift = unit(np.cross(side, way))
        w = width * self.cm * np.interp(t, [0, 0.25, 0.7, 1], [0.75, 1.0, 0.85, 0.35])
        k = self.rng.integers(0, STRIPS - 1) if strip is None else strip
        x0, x1 = strip_uv(k)
        if self.rng.random() < 0.5 if flip is None else flip:
            x0, x1 = x1, x0
        roll = np.cos(curl * t)[:, None] * side + np.sin(curl * t)[:, None] * lift
        left, right = points - roll * w[:, None] / 2, points + roll * w[:, None] / 2
        # Un ruban un peu bombé en travers prend la lumière comme une vraie mèche.
        v = np.concatenate([left, right])
        soft = unit(points - self.centre) * 0.72 + lift * 0.28
        n = np.concatenate([unit(soft - side * 0.36), unit(soft + side * 0.36)])
        uv = np.concatenate([np.stack([np.full(m, x0), 0.003 + t * 0.99], 1), np.stack([np.full(m, x1), 0.003 + t * 0.99], 1)])
        i = np.arange(m - 1)
        tris = np.concatenate([np.stack([i, i + m, i + m + 1], 1), np.stack([i, i + m + 1, i + 1], 1)])
        shade = tone * (root + (1 - root) * smoothstep(0, 0.45, t))
        part = dict(name='ribbon', v=v, n=n, uv=uv, tris=tris, tone=np.tile(shade, 2), budget=None, free=free)
        if weights is not None:
            part['weights'] = np.tile(weights, (2, 1))
        self.parts.append(part)

    def comb(self, root, heading, length, steps, lift, gravity=0.0, toward=None, wave=0.0, free=None, guard=False):
        """Suit le crâne depuis une racine. `lift` : hauteur au-dessus de la peau, au fil de la mèche. `free` : à partir d'où la mèche quitte le crâne."""
        ds = length * self.cm / (steps * 4)
        p, n = self.skull(root)
        d = unit(heading - n * (heading @ n))
        pts, outs = [], []
        phase = self.rng.uniform(0, 6.28)
        pos = p.copy()
        for i in range(steps * 4 + 1):
            t = i / (steps * 4)
            s, n = self.skull(pos)
            h = np.interp(t, np.linspace(0, 1, len(lift)), lift) * self.cm
            if free is None or t < free:
                pos = s + n * max(h, ((pos - s) @ n) * 0.0 + h)
            else:
                gap = (pos - s) @ n
                if gap < h:
                    pos = pos + n * (h - gap)
            if i % 4 == 0:
                pts.append(pos.copy())
                outs.append(n.copy())
            if toward is not None:
                d = unit(d * 0.86 + unit(toward - pos) * 0.14)
            d = unit(d + np.array([0, -gravity * 0.12, 0]))
            sway = np.cross(d, n) * np.sin(phase + t * 7) * wave
            if free is None or t < free:
                d = unit(d - n * (d @ n))
            pos = pos + unit(d + sway) * ds
            # Une mèche folle encadre le visage : elle ne passe ni sur l'œil ni dans la joue.
            q = (pos - self.body.eye_mid) / self.cm / self.k
            if guard and q[2] > self.line.zmid / self.k + 2 and q[1] < 4.2:
                aside = 5.3 + 0.75 * smoothstep(4.2, 2.6, q[1])
                pos[0] += np.sign(root[0]) * max(0.0, aside - abs(q[0])) * self.k * self.cm * 0.5
        return np.array(pts), np.array(outs)

    def roots(self, count, low, high, where=None, spread=1.0):
        """Racines réparties sur le crâne, entre deux profondeurs de chevelure."""
        ok = (self.depth > low) & (self.depth < high)
        if where is not None:
            ok &= where(self.q)
        ids = np.nonzero(ok)[0]
        if len(ids) == 0:
            return np.zeros((0, 3))
        chosen = [self.rng.choice(ids)]
        dist = np.linalg.norm(self.v[ids] - self.v[chosen[0]], axis=1)
        while len(chosen) < min(count, len(ids)):
            i = np.argmax(dist * self.rng.uniform(0.8, 1.0, len(ids)))
            chosen.append(ids[i])
            dist = np.minimum(dist, np.linalg.norm(self.v[ids] - self.v[ids[i]], axis=1))
        jitter = self.rng.normal(0, 0.15 * spread * self.cm, (len(chosen), 3))
        return self.v[chosen] + jitter

    # --- Coiffures ---

    def brother(self):
        """Court, en bataille : les mèches partent du haut du crâne et retombent sur le front."""
        cm, k, rng = self.cm, self.k, self.rng
        crown = self.centre + np.array([1.5, 8.5, -5.5]) * k * cm
        self.cap(crown, 8, bulge=lambda q: 0.9 * smoothstep(3, 9, q[:, 1]))

        def flow(p, n, wild):
            away = p - crown
            d = unit(away - n * (away @ n))
            side = np.cross(n, d)
            return unit(d + side * rng.normal(0.25, wild))
        for low, high, count, length, width, lift, wild, tone in (
                (0.0, 2.2, 46, (3.0, 4.8), (1.3, 2.0), (0.0, 0.35, 0.5), 0.35, 0.85), (1.6, 30, 74, (4.5, 7.0), (1.5, 2.4), (0.1, 0.7, 1.0), 0.5, 1.05), (4.0, 30, 34, (4.8, 7.5), (1.2, 1.9), (0.3, 1.4, 2.2), 0.8, 1.35)):
            for root in self.roots(count, low, high):
                p, n = self.skull(root)
                q = (p - self.body.eye_mid) / cm
                front = q[2] > self.line.zmid + 3 * k and q[1] > 3.2 * k
                back = q[2] < self.line.zmid
                if front and low < 1:
                    continue
                size = rng.uniform(*length) * k * (0.75 if back and q[1] < 1 else 1)
                pts, out = self.comb(p, flow(p, n, wild), size, 4, np.array(lift) * k * rng.uniform(0.6, 1.4), gravity=0.6 if back else 0.9, wave=0.12)
                self.ribbon(pts, out, rng.uniform(*width) * k, tone=tone * rng.uniform(0.65, 1.35), curl=rng.normal(0, 0.45))
        # Frange inégale, écartée au milieu du front.
        for i, x in enumerate(np.linspace(-5.4, 5.4, 26)):
            root = self.body.eye_mid + np.array([x * 0.92, 7.0 + rng.uniform(-0.9, 1.4), 0.5]) * k * cm
            p, n = self.skull(root)
            lean = (0.6 if x > -1.0 else -0.55) + rng.normal(0, 0.3)
            pts, out = self.comb(p, np.array([lean, -0.3, 1.0]), rng.uniform(4.4, 7.6) * k * (1 - 0.03 * abs(x)), 4, np.array([0.1, 0.9, 0.9, 0.5]) * k * rng.uniform(0.7, 1.3), gravity=1.2, wave=0.16, free=0.5)
            self.ribbon(pts, out, rng.uniform(1.0, 1.9) * k, tone=rng.uniform(0.8, 1.45), strip=int(rng.integers(1, 5)), curl=rng.normal(0, 0.7))
        # Épis : quelques cheveux seuls qui cassent le contour, sur le dessus et la nuque.
        for root in self.roots(18, 1.0, 30, where=lambda q: (q[:, 1] > 6 * k) | (q[:, 2] < self.line.zmid - 5 * k)):
            p, n = self.skull(root)
            low_ = (p - self.body.eye_mid)[1] < 2 * k * cm
            pts, out = self.comb(p, flow(p, n, 0.9), rng.uniform(3.5, 6.0) * k, 3, np.array([0.2, 1.5, 2.6]) * k * rng.uniform(0.7, 1.2) * (0.6 if low_ else 1), gravity=0.2, wave=0.2)
            self.ribbon(pts, np.cross(n, unit(pts[-1] - pts[0])) + n * 0.4, rng.uniform(0.8, 1.4) * k, strip=int(rng.integers(3, 5)), tone=1.3, curl=rng.normal(0, 0.8))

    def loose(self, count, sides, length, drop=1.0):
        """Mèches folles autour du visage."""
        cm, k, rng = self.cm, self.k, self.rng
        for i in range(count):
            s = sides[i % len(sides)]
            root = self.body.eye_mid + np.array([s * rng.uniform(1.0, 6.2), rng.uniform(4.6, 7.2), rng.uniform(-3.5, 0.5)]) * k * cm
            p, n = self.skull(root)
            pts, out = self.comb(p, np.array([s * 1.0, -0.3, 0.45]), rng.uniform(*length) * k, 5, np.array([0.1, 0.7, 0.8, 0.9]) * k * rng.uniform(0.7, 1.6), gravity=1.0 * drop, wave=0.26, free=0.3, guard=True)
            self.ribbon(pts, out, rng.uniform(0.7, 1.5) * k, strip=int(rng.choice([2, 3, 3, 4])), tone=rng.uniform(1.0, 1.6), curl=rng.normal(0, 0.9), free=True)

    def parting(self, x0):
        """La raie : de part et d'autre, des mèches qui partent du front et passent au-dessus de l'oreille."""
        cm, k, rng = self.cm, self.k, self.rng
        for s in (1, -1):
            for f in np.linspace(0, 0.86, 12):
                root = self.body.eye_mid + np.array([x0 + s * (0.15 + 4.6 * f ** 1.2) + rng.normal(0, 0.15), 6.6 - 1.7 * f ** 1.6 + rng.uniform(-0.15, 0.35), 1.0 - 3.0 * f]) * k * cm
                p, n = self.skull(root)
                pts, out = self.comb(p, np.array([s * 1.0, 0.25 - 0.5 * f, -0.35]), rng.uniform(7.5, 11.0) * k, 5, np.array([0.0, 0.35, 0.5, 0.4, 0.2]) * k * rng.uniform(0.6, 1.5), gravity=0.45, wave=0.08, guard=True)
                self.ribbon(pts, out, rng.uniform(1.0, 1.7) * k, strip=int(rng.integers(0, 4)), tone=rng.uniform(0.75, 1.5), root=0.55, curl=rng.normal(0, 0.3))

    def fringe(self, count, x0, length):
        """Petits cheveux du front, inégaux, de part et d'autre de la raie : ils cassent la ligne."""
        cm, k, rng = self.cm, self.k, self.rng
        for x in np.linspace(-4.6, 4.6, count):
            root = self.body.eye_mid + np.array([x + rng.normal(0, 0.25), 6.9 - 0.085 * x * x + rng.uniform(-0.3, 0.7), 1.0]) * k * cm
            p, n = self.skull(root)
            s = 1 if x > x0 else -1
            pts, out = self.comb(p, np.array([s * rng.uniform(0.5, 1.4), -0.7, 0.4]), rng.uniform(*length) * k, 4, np.array([0.0, 0.45, 0.6, 0.5]) * k * rng.uniform(0.6, 1.6), gravity=0.9, wave=0.25, free=0.4)
            self.ribbon(pts, out, rng.uniform(0.7, 1.5) * k, strip=int(rng.integers(2, 5)), tone=rng.uniform(0.8, 1.5), curl=rng.normal(0, 0.8), free=True)

    def wisps(self, count):
        """Cheveux fins qui se dressent sur le dessus et la nuque : le contour n'est jamais lisse."""
        cm, k, rng = self.cm, self.k, self.rng
        for root in self.roots(count, 0.5, 30, where=lambda q: (q[:, 1] > 5 * k) | (q[:, 2] < self.line.zmid - 4 * k)):
            p, n = self.skull(root)
            d = unit(rng.normal(0, 1, 3))
            pts, out = self.comb(p, d, rng.uniform(3.0, 5.5) * k, 3, np.array([0.0, 0.8, 1.4]) * k * rng.uniform(0.7, 1.3), gravity=0.3, wave=0.25)
            self.ribbon(pts, np.cross(n, unit(pts[-1] - pts[0])) + n * 0.4, rng.uniform(0.7, 1.2) * k, strip=4, tone=1.4, curl=rng.normal(0, 0.8))

    def swept(self, goal, layers):
        """Cheveux ramenés vers un point : la natte ou le chignon."""
        cm, k, rng = self.cm, self.k, self.rng
        for low, high, count, lift, width, tone in layers:
            # Au bord du front, des mèches plus fines et plus nombreuses : la naissance des cheveux reste floue.
            for root in self.roots(count, low, high, where=lambda q: (q[:, 1] > 3.4 * k) | (q[:, 2] < self.line.zmid + 0.5 * k)):
                p, n = self.skull(root)
                q = (p - self.body.eye_mid) / cm
                start = np.array([np.sign(q[0] + 0.6 * k) * 0.9, 0.1, -0.35]) if q[2] > self.line.zmid else goal - p
                far = np.linalg.norm(goal - p) / cm
                pts, out = self.comb(p, start, np.clip(far * 1.12, 4 * k, 17 * k), 5, np.array([0.0, *lift, 0.15]) * k * rng.uniform(0.6, 1.5), gravity=0.35 if q[2] > self.line.zmid else 0, toward=goal, wave=0.07)
                self.ribbon(pts, out, rng.uniform(*width) * k, strip=int(rng.integers(0, 4)), tone=tone * rng.uniform(0.62, 1.4), root=0.6, curl=rng.normal(0, 0.3))

    def sister(self):
        cm, k, b = self.cm, self.k, self.body
        ear = b.eye_mid + np.array([-5.6, -5.6, self.line.zmid - 2.4]) * k * cm
        knot, _ = self.skull(ear)
        self.cap(knot, 7, bulge=lambda q: 0.7 * smoothstep(3, 9, q[:, 1]))
        self.swept(knot, [(-0.15, 1.2, 18, (0.15, 0.25), (1.2, 1.9), 0.95), (1.6, 30, 24, (0.35, 0.5), (1.7, 2.5), 1.1)])
        self.parting(-0.9)
        self.fringe(15, -0.9, (2.0, 3.9))
        self.loose(22, (1, -1, 1), (6, 13))
        self.wisps(10)
        # Mèches libres devant l'oreille gauche, là où les cheveux ne vont pas à la natte.
        self.loose(5, (1,), (7, 10), 1.2)
        self.braid(knot)

    def braid(self, knot):
        """Natte à trois brins, de la nuque par-dessus l'épaule, jusque sur la poitrine."""
        cm, k, b, rng = self.cm, self.k, self.body, self.rng
        torso = next(p for p in self.outfit.pieces if p['name'] == 'bodice')['grid']
        cloth = cKDTree(torso.p.reshape(-1, 3))
        nrm = torso.normals().reshape(-1, 3)
        chest = b.bone('chest')[1]
        shoulder = b.bone('upperarm.r')
        path = [knot + np.array([-0.4, -0.5, 0.2]) * cm, knot + np.array([-0.9, -3.4, 2.4]) * k * cm]
        x = np.array([shoulder[0] * 0.44, shoulder[0] * 0.43, shoulder[0] * 0.40, shoulder[0] * 0.38, shoulder[0] * 0.37])
        for xi, y in zip(x, np.linspace(shoulder[1] + 0.5 * cm, chest - 1.0 * cm, 5)):
            front = np.array([xi, y, b.bone('chest')[2] + 20 * cm])
            near = torso.p.reshape(-1, 3)
            ahead = near[(near[:, 2] > b.bone('chest')[2])]
            d = np.hypot(ahead[:, 0] - xi, ahead[:, 1] - y)
            z = ahead[np.argsort(d)[:6], 2].max()
            path.append(np.array([xi, y, z + 1.75 * cm]))
        path = np.array(path)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        from scipy.interpolate import PchipInterpolator
        curve = PchipInterpolator(s, path)
        length = s[-1]
        rows = 34
        t = np.linspace(0, 1, rows)
        c = curve(t * length)
        way = unit(np.gradient(c, axis=0))
        ahead = np.tile([0, 0, 1.0], (rows, 1))
        ahead[:10] = unit(np.linspace(1, 0, 10)[:, None] * np.array([-0.9, 0, 0.3]) + np.linspace(0, 1, 10)[:, None] * np.array([0, 0, 1.0]))
        side = unit(np.cross(way, ahead))
        out = np.cross(side, way)
        size = np.interp(t, [0, 0.12, 0.75, 1], [1.25, 1.25, 1.05, 0.72]) * k * cm
        turns = 5.2
        head, chest_i = ORDER.index('head'), ORDER.index('chest')
        w = np.zeros((rows, len(ORDER)))
        hold = smoothstep(0.10, 0.45, t)
        w[:, head], w[:, chest_i] = 1 - hold, hold
        n = 7
        a = np.linspace(0, 2 * np.pi, n + 1)
        for strand_ in range(3):
            f = t * turns * 2 * np.pi + strand_ * 2 * np.pi / 3
            mid = c + side * (np.sin(f) * size * 0.82)[:, None] + out * (np.sin(2 * f) * size * 0.42)[:, None]
            along = unit(np.gradient(mid, axis=0))
            across = unit(np.cross(along, out))
            up = np.cross(across, along)
            ring = mid[:, None] + (np.cos(a)[None, :, None] * across[:, None] * 0.80 + np.sin(a)[None, :, None] * up[:, None] * 0.62) * size[:, None, None]
            g = Grid(ring, np.linspace(0, 1, n + 1), t)
            g.closed = True
            U, V = np.meshgrid(g.u[0], t)
            uv = np.stack([SOLID[0] + (SOLID[1] - SOLID[0]) * U * 0.5, V * 0.9 + 0.03 * strand_], -1)
            depth = 1.0 + 0.75 * np.clip(((ring - c[:, None]) * out[:, None]).sum(-1) / (1.05 * size[:, None]), -0.6, 1)
            self.parts.append(dict(name=f'braid{strand_}', v=ring.reshape(-1, 3), n=g.normals().reshape(-1, 3), uv=uv.reshape(-1, 2), tris=triangles(g.outward_quads()), tone=depth.reshape(-1), budget=150, weights=np.repeat(w, n + 1, axis=0)))
        # Bout de la natte.
        end, down = c[-1], way[-1]
        for i in range(7):
            d = unit(down + side[-1] * rng.normal(0, 0.3) + out[-1] * rng.normal(0, 0.18))
            pts = np.array([end - down * 0.8 * cm + d * f * rng.uniform(4.2, 5.8) * k * cm for f in np.linspace(0, 1, 4)])
            self.ribbon(pts, np.tile(out[-1] + side[-1] * rng.normal(0, 0.5), (4, 1)), 2.0 * k, strip=int(rng.integers(1, 4)), tone=1.0, root=0.8, weights=np.tile(w[-1], (4, 1)))
        self.ribbon_tie = (c[-2], way[-2], side[-2], out[-2], size[-1], w[-1])

    def mother(self):
        cm, k, b, rng = self.cm, self.k, self.body, self.rng
        bun, n = self.skull(b.eye_mid + np.array([0.5, 12.0, self.line.zmid - 5.0]) * k * cm)
        middle = bun + n * 2.7 * k * cm
        self.cap(bun, 7, bulge=lambda q: 0.9 * smoothstep(1, 7, q[:, 1]) + 0.5 * smoothstep(3, 6, np.abs(q[:, 0])))
        self.swept(bun, [(-0.15, 1.2, 22, (0.2, 0.35), (1.2, 1.9), 0.95), (1.6, 30, 30, (0.45, 0.6), (1.6, 2.5), 1.1)])
        self.parting(0.6)
        self.fringe(8, 0.6, (2.2, 4.0))
        # Deux mèches longues de chaque côté : elles tombent devant l'oreille, jusqu'à la mâchoire.
        for s in (1, -1):
            for i in range(6):
                root = b.eye_mid + np.array([s * rng.uniform(5.0, 6.0), rng.uniform(2.6, 5.2), rng.uniform(-3.6, -1.6)]) * k * cm
                p, normal = self.skull(root)
                pts, out = self.comb(p, np.array([s * 0.35, -1.0, 0.35]), rng.uniform(9.0, 14.5) * k, 5, np.array([0.05, 0.7, 0.8, 0.8, 0.9]) * k * rng.uniform(0.7, 1.5), gravity=1.2, wave=0.24, free=0.25, guard=True)
                self.ribbon(pts, out, rng.uniform(1.0, 1.9) * k, strip=int(rng.integers(1, 4)), tone=rng.uniform(0.9, 1.5), curl=rng.normal(0, 0.8), free=True)
        self.loose(10, (1, -1), (6, 12))
        self.wisps(12)
        # Chignon : une pelote de mèches enroulées.
        rows, cols = 13, 18
        a = np.linspace(0, np.pi, rows)
        t = np.linspace(0, 2 * np.pi, cols + 1)
        e1 = unit(np.cross(n, [0, 1.0, 0.2]))
        e2 = np.cross(n, e1)
        r = 3.7 * k * cm
        twist = 1 + 0.09 * np.sin(3 * t[None] + a[:, None] * 5) + 0.05 * np.sin(7 * t[None] - a[:, None] * 6)
        ring = middle + r * twist[..., None] * (np.cos(a)[:, None, None] * n * 0.85 + np.sin(a)[:, None, None] * (np.cos(t)[None, :, None] * e1 + np.sin(t)[None, :, None] * e2))
        g = Grid(ring, np.linspace(0, 1, cols + 1), np.linspace(0, 1, rows))
        g.closed = True
        U, V = np.meshgrid(g.u[0], g.v[:, 0])
        uv = np.stack([SOLID[0] + (SOLID[1] - SOLID[0]) * ((V * 0.95)), np.clip(U * 0.9 + 0.04, 0, 0.99)], -1)
        self.parts.append(dict(name='bun', v=ring.reshape(-1, 3), n=g.normals().reshape(-1, 3), uv=uv.reshape(-1, 2), tris=triangles(g.outward_quads()), tone=(1.15 + 0.5 * np.sin(3 * t[None] + a[:, None] * 5)).reshape(-1), budget=190))
        for i in range(12):
            f = rng.uniform(0, 6.28)
            radius = r * rng.uniform(1.0, 1.12)
            arc = np.linspace(f, f + rng.uniform(1.2, 2.2), 6)
            tilt = rng.uniform(0.1, 1.0)
            pts = np.array([middle + radius * (np.cos(x) * e1 + np.sin(x) * e2) * np.cos(tilt * 0.8) + n * radius * np.sin(tilt * 0.8) * 0.85 for x in arc])
            self.ribbon(pts, pts - middle, rng.uniform(1.3, 2.2) * k, tone=rng.uniform(0.9, 1.25), root=0.9)
