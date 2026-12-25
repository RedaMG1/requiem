"""La tête : maillage, dépliage, expressions, yeux, dents et cils."""
import numpy as np

from geo import catmull, compact, linear, normals, simplify, smoothstep, triangles, unit
from skeleton import ORDER

# Expressions : mélange des mouvements de muscles de MakeHuman.
E = 'expression/units/caucasian/'


def both(name, k):
    return {E + name.replace('*', side): k for side in ('left', 'right')}


EXPRESSIONS = {
    'blink': both('eye-*-closure', 1.0),
    'talk': {E + 'mouth-open': 0.42, E + 'mouth-part-later': 0.25},
    'smile': {E + 'mouth-corner-puller': 0.62, **both('eye-*-slit', 0.3), E + 'mouth-elevation': 0.12},
    'fear': {**both('eyebrows-*-inner-up', 1.15), **both('eyebrows-*-up', 0.25), **both('eye-*-opened-up', 1.0), E + 'mouth-open': 0.13, E + 'mouth-retraction': 0.35, E + 'mouth-depression': 0.55},
    'grief': {**both('eyebrows-*-inner-up', 1.0), **both('eye-*-slit', 0.45), E + 'mouth-depression': 0.65, E + 'mouth-compression': 0.2},
    'anger': {**both('eyebrows-*-down', 1.0), **both('eye-*-slit', 0.3), E + 'mouth-depression': 0.3, E + 'nose-compression': 0.4, E + 'mouth-compression': 0.5, **both('nose-*-elevation', 0.25)},
}


def _axis(x, inner, share):
    """Agrandit le centre d'un axe du dépliage : `inner` y prend la part `share`. Reste toujours croissant."""
    a = np.abs(x)
    k1, k2 = share / inner, (1 - share) / (1 - inner)
    soft = 0.35 * inner
    t = np.clip((a - inner + soft) / (2 * soft), 0, 1)
    # Raccord doux entre les deux pentes.
    ramp = np.where(a < inner - soft, 0, np.where(a > inner + soft, a - inner, soft * t * t))
    return np.sign(x) * (k1 * a + (k2 - k1) * ramp)


class Head:
    """Regroupe tout ce qui se dessine avec la matière `Tête`. Rectangles de l'image, en parts de 1 : voir `place`."""

    def __init__(self, body, chest_depth, hair_mask):
        base, v = body.base, body.v
        quads, uvq = base.faces['body'], base.face_uvs['body']
        uv = base.uvs
        centre = uv[uvq].mean(axis=1)
        c3 = v[quads].mean(axis=1)
        island = (centre[:, 0] > 0.64) & (centre[:, 1] > 0.148) & (centre[:, 1] < 0.82) & (c3[:, 1] > body.bone('head')[1] - 0.2 * body.scale * 10) & (centre[:, 0] < 1)
        # Sur l'image de MakeHuman, un bout de doigt touche la bouche : il ne fait pas partie de la tête.
        mouth = (centre[:, 0] > 0.757) & (centre[:, 1] < 0.137) & (c3[:, 1] > body.bone('chest')[1])
        socket = (centre[:, 0] < 0.152) & (centre[:, 1] > 0.546) & (centre[:, 1] < 0.634)
        torso = ~island & ~mouth & ~socket & (centre[:, 1] > 0.2)
        # Le haut du buste, visible dans l'échancrure.
        neck = body.bone('chest')[1]
        collar = torso & (c3[:, 1] > body.base.head_of(v, 'neck01')[1] - chest_depth) & (np.abs(c3[:, 0]) < 0.115 * body.scale * 10)
        self.parts = []
        # Visage et cou.
        face_uv = np.empty_like(uv)
        x = (uv[:, 1] - 0.4835) / 0.335
        y = (uv[:, 0] - 0.862) / 0.222
        sign = 1 if v[quads[island]][..., 0][uv[uvq[island]][..., 1] > 0.6].mean() > 0 else -1
        face_uv[:, 0] = 0.5 + 0.494 * sign * _axis(np.clip(x, -1, 1), 0.33, 0.60)
        face_uv[:, 1] = 0.415 + 0.37 * _axis(np.clip(y, -1.2, 1.2), 0.55, 0.76) + 0.0
        self.face_uv = face_uv
        self.add('face', body, quads[island], uvq[island], face_uv, hair_mask=hair_mask)
        lo, hi = uv[uvq[collar]].reshape(-1, 2).min(axis=0), uv[uvq[collar]].reshape(-1, 2).max(axis=0)
        self.add('collar', body, quads[collar], uvq[collar], self.fit(uv, lo, hi, (0.005, 0.80, 0.33, 0.195)))
        lo, hi = uv[uvq[mouth]].reshape(-1, 2).min(axis=0), uv[uvq[mouth]].reshape(-1, 2).max(axis=0)
        self.add('mouth', body, quads[mouth], uvq[mouth], self.fit(uv, lo, hi, (0.345, 0.80, 0.14, 0.10)))
        for k, s in enumerate((centre[:, 0] < 0.08, centre[:, 0] > 0.08)):
            f = socket & s
            # Seul le bord de la paupière sert : le fond de l'orbite est derrière l'œil.
            front = c3[:, 2] > body.eye_mid[2] + 0.004
            f &= front
            lo, hi = uv[uvq[f]].reshape(-1, 2).min(axis=0), uv[uvq[f]].reshape(-1, 2).max(axis=0)
            self.add(f'lid{k}', body, quads[f], uvq[f], self.fit(uv, lo, hi, (0.345 + 0.075 * k, 0.905, 0.07, 0.09)))
        for name, rect in (('helper-upper-teeth', (0.495, 0.80, 0.16, 0.055)), ('helper-lower-teeth', (0.495, 0.86, 0.16, 0.055))):
            q, u = base.faces[name], base.face_uvs[name]
            lo, hi = uv[u].reshape(-1, 2).min(axis=0), uv[u].reshape(-1, 2).max(axis=0)
            self.add(name[7:], body, q, u, self.fit(uv, lo, hi, rect))
        for s in 'lr':
            self.eye(body, s)
            self.lashes(body, s)

    @staticmethod
    def fit(uv, lo, hi, rect):
        x, y, w, h = rect
        t = (uv - lo) / (hi - lo)
        return np.stack([x + t[:, 0] * w, y + (1 - t[:, 1]) * h], axis=1)

    def add(self, name, body, quads, uvq, uv, hair_mask=None):
        """Dédouble les sommets le long des coutures du dépliage, en gardant expressions et poids."""
        pairs = np.stack([quads.reshape(-1), uvq.reshape(-1)], axis=1)
        uniq, inv = np.unique(pairs, axis=0, return_inverse=True)
        self.parts.append(dict(name=name, ids=uniq[:, 0], uv=uv[uniq[:, 1]], raw=body.base.uvs[uniq[:, 1]], quads=inv.reshape(-1, 4)))

    def eye(self, body, s):
        """Un globe : le devant seulement, avec le bombé de la cornée. Il a son os."""
        ids = np.unique(body.base.faces[f'helper-{s}-eye'])
        points = body.v[ids]
        centre = (points.max(axis=0) + points.min(axis=0)) / 2
        radius = (points.max(axis=0) - points.min(axis=0))[:2].mean() / 2
        rings = np.array([0, 11, 21, 31, 54, 86]) * np.pi / 180
        around = np.linspace(0, 2 * np.pi, 17)[:-1]
        v, uv = [], []
        x0 = {'r': 0.665, 'l': 0.83}[s]
        for k, a in enumerate(rings):
            bump = 1 + 0.045 * smoothstep(30 * np.pi / 180, 6 * np.pi / 180, a) if a < 0.55 else 1
            for t in around if k else around[:1]:
                d = np.array([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a)])
                v.append(centre + radius * bump * d)
                r = a / rings[-1] * 0.5
                uv.append([x0 + 0.16 * (0.5 + r * np.cos(t)), 0.805 + 0.16 * (0.5 - r * np.sin(t))])
        faces = []
        n = len(around)
        for i in range(n):
            faces.append([0, 1 + i, 1 + (i + 1) % n, 1 + (i + 1) % n])
        for k in range(1, len(rings) - 1):
            for i in range(n):
                a, b = 1 + (k - 1) * n + i, 1 + (k - 1) * n + (i + 1) % n
                faces.append([a, a + n, b + n, b])
        self.parts.append(dict(name=f'eye.{s}', v=np.array(v), uv=np.array(uv), quads=np.array(faces), bone=f'eye.{s}', centre=centre, radius=radius))

    def lashes(self, body, s):
        """Cils : une bande de poils peints, découpée, qui suit la paupière du haut ; une plus courte en bas."""
        base, v = body.base, body.v
        for k, lift in ((2, 1.0), (1, 0.0)):
            quads = base.faces[f'helper-{s}-eyelashes-{k}']
            uvq = base.face_uvs[f'helper-{s}-eyelashes-{k}']
            u = base.uvs
            lo, hi = u[uvq].reshape(-1, 2).min(axis=0), u[uvq].reshape(-1, 2).max(axis=0)
            rect = (0.665, 0.970, 0.33, 0.028) if k == 2 else (0.495, 0.93, 0.16, 0.025)
            self.add(f'lash{k}.{s}', body, quads, uvq, self.fit(u, lo, hi, rect))


def expression_moves(body):
    out = {}
    for name, mix in EXPRESSIONS.items():
        out[name] = sum(body.moved(path, k) for path, k in mix.items())
    return out
