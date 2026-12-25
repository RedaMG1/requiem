"""Fabrique les trois humains : `python build.py <makehuman/data> <mpfb/data> <sortie> [brother sister mother] [--vite]`.

Écrit pour chacun un `.glb` brut, sans geste ni compression : `pack.mjs` termine."""
import io
import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage

import fabrics
import props
from body import Body
from geo import Chart, bleed, bumped, catmull, linear, mix, normals, simplify, smoothstep, tangent_normals, triangles, unit
from glb import Glb
from hair import Hair, hairline, paint_hair
from hands import palm_axes
from head import Head, expression_moves
from mh import Base
from skeleton import BONES, ORDER
from skin import LOOK, draw_brows, mask_file, paint_eye, paint_face, paint_teeth
from strands import strand
from wardrobe import dress

HEAD_BUDGET = {'brother': 3200, 'sister': 2560, 'mother': 2620}
HAND_BUDGET = {'brother': 520, 'sister': 380, 'mother': 380}
SIZE = 1024


def png(array):
    a = np.clip(np.asarray(array) * 255 + 0.5, 0, 255).astype(np.uint8)
    out = io.BytesIO()
    Image.fromarray(a).save(out, 'PNG')
    return out.getvalue()


def four(weights):
    """Les quatre os les plus lourds, en octets dont la somme fait 255."""
    top = np.argsort(-weights, axis=1)[:, :4]
    w = np.take_along_axis(weights, top, axis=1)
    w = w / w.sum(axis=1, keepdims=True)
    b = np.floor(w * 255).astype(int)
    b[:, 0] += 255 - b.sum(axis=1)
    top = np.where(b == 0, 0, top)
    return top.astype(np.uint8), b.astype(np.uint8)


# --- Tête ---

def mouth_line(body):
    b = body.base
    j = lambda n: b.joint(body.v, b.bones[n]['tail'])
    return ((j('oris06') + j('oris01'))[1] / 2 - body.eye_mid[1]) / body.cm


class HeadSheet:
    """Le maillage de la tête, sa version fine pour peindre, et sa version légère pour le jeu."""

    def __init__(self, body, hair_line, moves):
        base, self.body = body.base, body
        self.head = Head(body, (15 if body.who == 'brother' else 7) * body.cm, None)
        skin = [p for p in self.head.parts if 'raw' in p and not p['name'].startswith('lash') and 'teeth' not in p['name']]
        # Une seule surface, cousue : visage, buste, bouche, paupières.
        quads = np.concatenate([p['ids'][p['quads']] for p in skin])
        shift = np.cumsum([0] + [len(p['uv']) for p in skin])
        uvq = np.concatenate([p['quads'] + s for p, s in zip(skin, shift)])
        uv = np.concatenate([p['uv'] for p in skin])
        raw = np.concatenate([p['raw'] for p in skin])
        ids, q = np.unique(quads, return_inverse=True)
        q = q.reshape(-1, 4)
        self.ids = ids
        S, fine = catmull(q, len(ids))
        T, fine_uv = linear(uvq, len(uv))
        # La subdivision arrondit, et écarterait les lèvres et les paupières : là, on repart des points d'origine.
        near = (body.v[ids] - body.eye_mid) / body.cm
        k = body.eyes['l'][0] / body.cm / 2.95
        tight = np.exp(-((near[:, 0] / (3.4 * k)) ** 2 + ((near[:, 1] - mouth_line(body)) / (1.1 * k)) ** 2) ** 2) + np.exp(-(((np.abs(near[:, 0]) - 2.95 * k) / (2.1 * k)) ** 2 + (near[:, 1] / (1.0 * k)) ** 2) ** 2)
        given = body.v[ids] + (body.v[ids] - S[:len(ids)] @ body.v[ids]) * np.clip(tight, 0, 1)[:, None] * 0.9
        self.v0 = S[:len(ids)] @ given
        self.moves0 = {k: S[:len(ids)] @ m[ids] for k, m in moves.items()}
        self.fine_v = S @ given
        self.fine_q = fine
        self.fine_n = normals(self.fine_v, triangles(fine))
        pairs, corner = np.unique(np.stack([fine.reshape(-1), fine_uv.reshape(-1)], 1), axis=0, return_inverse=True)
        self.map_v, self.map_uv = pairs[:, 0], (T @ uv)[pairs[:, 1]]
        self.map_raw = (T @ raw)[pairs[:, 1]]
        self.map_t = triangles(corner.reshape(-1, 4))
        # Version légère, avant simplification.
        pairs0, corner0 = np.unique(np.stack([q.reshape(-1), uvq.reshape(-1)], 1), axis=0, return_inverse=True)
        self.q0, self.at0, self.uv0 = corner0.reshape(-1, 4), pairs0[:, 0], uv[pairs0[:, 1]]
        n0 = normals(self.v0, triangles(q))
        self.n0 = n0
        face = len(skin[0]['quads'])
        depth = hair_line((self.v0 - body.eye_mid) / body.cm)
        hidden = (depth[q].min(axis=1) > 2.2) & (np.arange(len(q)) < face)
        self.low_quads = self.q0[~hidden]
        self.scalp = (self.fine_v, fine[np.tile(np.arange(len(q)) < face, 4)])
        self.weights = body.weights[ids]

    def reduce(self, budget):
        b = self.body
        v, n = self.v0[self.at0], self.n0[self.at0]
        q = (v - b.eye_mid) / b.cm
        size = np.ptp(v, axis=0).max()
        # Autour des yeux et de la bouche, chaque sommet compte.
        care = np.exp(-(((np.abs(q[:, 0]) - 3.0) / 2.2) ** 2 + (q[:, 1] / 1.6) ** 2)) + np.exp(-((q[:, 0] / 3.2) ** 2 + ((q[:, 1] + 6.2) / 1.9) ** 2)) + 0.8 * np.exp(-((q[:, 0] / 2.0) ** 2 + ((q[:, 1] + 3.2) / 1.6) ** 2))
        care = np.clip(care, 0, 1) * smoothstep(-2, 0.5, q[:, 2])
        move = np.concatenate([self.moves0[k][self.at0] for k in ('blink', 'talk', 'smile', 'anger')], axis=1) / size
        attributes = np.concatenate([n, v / size * care[:, None], move], axis=1)
        weights = [0.022] * 3 + [2.2] * 3 + [0.8] * 12
        t = simplify(v, triangles(self.low_quads), budget, attributes, weights, error=0.2)
        used, tris = np.unique(t, return_inverse=True)
        self.low = used
        return used, tris.reshape(-1, 3)


def lash_strips(body, head, moves, look):
    """Cils : une bande courbe plantée sur le bord de la paupière. Elle suit le clignement."""
    base = body.base
    out = []
    q, u = base.faces['body'], base.uvs[base.face_uvs['body']].mean(axis=1)
    island = (u[:, 0] > 0.64) & (u[:, 1] > 0.148) & (u[:, 1] < 0.82)
    for side, low in (('l', (0.086, 0.151)), ('r', (0.012, 0.077))):
        socket = (u[:, 0] > low[0] - 0.002) & (u[:, 0] < low[1] + 0.002) & (u[:, 1] > 0.546) & (u[:, 1] < 0.634)
        rim = np.intersect1d(q[island], q[socket])
        local = np.searchsorted(head.ids, rim)
        p = head.v0[local]
        centre = body.eyes[side]
        a = np.arctan2(p[:, 1] - p[:, 1].mean(), (p[:, 0] - p[:, 0].mean()) * (1 if side == 'l' else -1))
        for upper in (True, False):
            pick = np.nonzero((a > 0.02) & (a < np.pi - 0.12) if upper else (a < -0.25) & (a > -np.pi + 0.5))[0]
            pick = pick[np.argsort(-a[pick] if upper else a[pick])]
            root = p[pick]
            k = body.eyes['l'][0] / 2.95
            m = len(root)
            t = np.linspace(0, 1, m)
            length = k * (0.72 if upper else 0.36) * (0.45 + 0.75 * t ** 0.8) * {'brother': 0.8, 'sister': 1.05, 'mother': 1.05}[body.who]
            radial = unit((root - centre) * (1, 0.2, 1))
            outer = np.array([1.0 if side == 'l' else -1.0, 0, 0])
            way = lambda up, fan: unit(radial * 0.75 + np.array([0, up, 0]) + outer * (t[:, None] - 0.35) * fan + np.array([0, 0, 0.45]))
            opened = [way(0.05, 0.5), way(0.95, 0.7)] if upper else [way(-0.4, 0.4), way(-0.7, 0.5)]
            closed = [way(-0.45, 0.5), way(-0.10, 0.7)] if upper else opened
            rows, rows_c = [root - radial * 0.02 * k], [root - radial * 0.02 * k]
            for i in range(2):
                rows.append(rows[-1] + opened[i] * (length * 0.5)[:, None])
                rows_c.append(rows_c[-1] + closed[i] * (length * 0.5)[:, None])
            v = np.concatenate(rows)
            shift = np.concatenate(rows_c) - v
            y0, h = (0.968, 0.030) if upper else (0.930, 0.024)
            x0, w = (0.665, 0.33) if upper else (0.495, 0.16)
            uv = np.concatenate([np.stack([x0 + 0.004 + (w - 0.008) * t, np.full(m, y0 + h * (0.04 + 0.92 * f))], 1) for f in (0, 0.5, 1)])
            i = np.arange(m - 1)
            tris = np.concatenate([np.stack([i + r * m, i + 1 + r * m, i + 1 + (r + 1) * m], 1) for r in (0, 1)] + [np.stack([i + r * m, i + 1 + (r + 1) * m, i + (r + 1) * m], 1) for r in (0, 1)])
            if upper:
                tris = np.concatenate([tris, tris[:, ::-1]])
            moved = {}
            for name in moves:
                d = np.tile(head.moves0[name][local][pick], (3, 1))
                moved[name] = d + (shift if name == 'blink' else shift * {'grief': 0.3, 'smile': 0.2, 'anger': 0.25}.get(name, 0))
            n = np.tile(unit(radial + (0, 0.6, 0)), (3, 1))
            out.append(dict(v=v, n=n, uv=uv, tris=tris, moves=moved, bone='head'))
    return out


def build_head(body, line, moves, mpfb, rng):
    head = HeadSheet(body, line, moves)
    used, tris = head.reduce(HEAD_BUDGET[body.who])
    look = LOOK[body.who]
    at = head.at0[used]
    meshes = [dict(v=head.v0[at], n=head.n0[at], uv=head.uv0[used], tris=tris, moves={k: m[at] for k, m in head.moves0.items()}, weights=head.weights[at])]
    print(f'  peau de la tête : {len(tris)} triangles')
    shared = {'teeth': [], 'eyes': []}
    for p in head.head.parts:
        if 'teeth' in p['name']:
            v = body.v[p['ids']]
            t = simplify(v, triangles(p['quads']), 40, error=0.3)
            meshes.append(dict(v=v, n=normals(v, triangles(p['quads'])), uv=p['uv'], tris=t, moves={k: m[p['ids']] for k, m in moves.items()}, bone='head'))
        elif p['name'].startswith('eye.'):
            meshes.append(dict(v=p['v'], n=unit(p['v'] - p['centre']), uv=p['uv'], tris=triangles(p['quads']), moves={}, bone=p['bone']))
    meshes += lash_strips(body, head, moves, look)
    # --- Peinture ---
    chart = Chart(head.map_uv, head.map_t, SIZE)
    position = chart.read(head.fine_v[head.map_v])
    normal = unit(chart.read(head.fine_n[head.map_v]))
    raw = chart.read(head.map_raw)
    q = (position - body.eye_mid) / body.cm
    color, height, rough, lips, marks = paint_face(body, q, normal, raw, chart.mask, mpfb, line, rng)
    # Intérieur de la bouche et bord des paupières.
    X, Y = np.meshgrid((np.arange(SIZE) + 0.5) / SIZE, (np.arange(SIZE) + 0.5) / SIZE)
    mouth = (X > 0.342) & (X < 0.488) & (Y > 0.797) & (Y < 0.903)
    color[mouth] = np.array([0.22, 0.075, 0.07])
    lids = (X > 0.342) & (X < 0.493) & (Y > 0.903)
    color[lids] = np.array(look['base']) * (0.86, 0.62, 0.58)
    rough[lids] = 0.42
    brow_chart = chart.mask & (Y < 0.79)
    color, height = draw_brows(body, color, height, q, brow_chart, marks, look, rng)
    # Ligne des cils : le bord de la paupière est sombre.
    rim = np.concatenate([m['v'][:len(m['v']) // 3] for m in meshes[-4:]])
    upper = np.concatenate([m['v'][:len(m['v']) // 3] for m in (meshes[-4], meshes[-2])])
    from scipy.spatial import cKDTree
    du = np.full(chart.mask.shape, 9.0)
    dl = np.full(chart.mask.shape, 9.0)

    def dense(p):
        return np.concatenate([p[:-1] * (1 - f) + p[1:] * f for f in np.linspace(0, 1, 12, endpoint=False)])
    ups = np.concatenate([dense(meshes[i]['v'][:len(meshes[i]['v']) // 3]) for i in (-4, -2)])
    lows = np.concatenate([dense(meshes[i]['v'][:len(meshes[i]['v']) // 3]) for i in (-3, -1)])
    near = chart.mask & (np.abs(q[..., 1]) < 2.5) & (np.abs(q[..., 0]) < 6)
    du[near] = cKDTree(ups).query(position[near])[0] / body.cm
    dl[near] = cKDTree(lows).query(position[near])[0] / body.cm
    lash_dark = {'brother': 0.62, 'sister': 0.72, 'mother': 0.68}[body.who]
    color = mix(color, np.array(look['base']) * (0.80, 0.52, 0.48), np.exp(-(np.minimum(du, dl) / 0.17) ** 2) * 0.6)
    color = mix(color, np.array([0.075, 0.055, 0.05]), np.exp(-(du / 0.085) ** 2) * lash_dark)
    color = mix(color, np.array([0.12, 0.08, 0.075]), np.exp(-(dl / 0.06) ** 2) * lash_dark * 0.45)
    rough = mix(rough, 0.35, np.exp(-(np.minimum(du, dl) / 0.12) ** 2))
    alpha = np.ones((SIZE, SIZE))
    metal = np.zeros((SIZE, SIZE))
    high = np.zeros((SIZE, SIZE, 3), np.float32)
    high[chart.mask] = bumped(position, normal, height * body.cm, chart.mask)[chart.mask]
    return dict(head=head, meshes=meshes, chart=chart, color=color, height=height, rough=rough, metal=metal, high=high, alpha=alpha, look=look, rng=rng)


def finish_head(sheet, body, ao):
    look, rng = sheet['look'], sheet['rng']
    color, rough, alpha = sheet['color'], sheet['rough'], sheet['alpha']
    mask = sheet['chart'].mask
    ao = np.clip(ndimage.gaussian_filter(ao, 1.0), 0, 1)
    X, Y = np.meshgrid((np.arange(SIZE) + 0.5) / SIZE, (np.arange(SIZE) + 0.5) / SIZE)
    # L'ombre des creux rougit : la lumière traverse un peu la peau.
    shade = np.clip(ao * 1.12, 0, 1)
    tint = np.stack([shade ** 0.62, shade ** 0.95, shade ** 1.02], -1)
    color = color * mix(np.ones(3), tint, np.full(mask.shape, 0.72))
    pad = lambda image: bleed(image, mask)
    # Au fond d'un creux, rien ne brille : oreilles, narines, commissures.
    rough = mix(rough, 1.0, smoothstep(0.75, 0.25, ao))
    color, rough, aopad = pad(color), pad(rough), pad(ao)

    def paste(x, y, w, h, pic, r):
        x0, y0 = int(round(x * SIZE)), int(round(y * SIZE))
        hh, ww = pic.shape[:2]
        color[y0:y0 + hh, x0:x0 + ww] = pic
        rough[y0:y0 + hh, x0:x0 + ww] = r
        aopad[y0:y0 + hh, x0:x0 + ww] = 1
    n = int(0.16 * SIZE)
    eye, er = paint_eye(n, look, rng)
    for x in (0.665, 0.83):
        paste(x, 0.805, 0.16, 0.16, eye, er)
    w, h = int(0.165 * SIZE), int(0.06 * SIZE)
    for y in (0.7985, 0.8585):
        paste(0.4925, y, 0, 0, paint_teeth(w, h, rng), 0.55)
    # Cils : des poils fins, réunis par petits paquets, sur un fond vide.
    for x, y, w, h, count, up in ((0.665, 0.968, 0.335, 0.032, 95, True), (0.493, 0.928, 0.165, 0.028, 46, False)):
        x0, y0, ww, hh = int(x * SIZE), int(y * SIZE), int(w * SIZE), int(h * SIZE)
        s = 4
        cover, tone = np.zeros((hh * s, ww * s)), np.zeros((hh * s, ww * s))
        for i in range(count):
            f = (i + rng.uniform(0, 1)) / count
            lean = rng.normal(0, 0.012) + (np.round(f * count / 4) / (count / 4) - f) * 0.6
            length = rng.uniform(0.70, 1.0)
            pts = [((f + lean * t) * ww * s, t * length * hh * s) for t in np.linspace(0, 1, 5)]
            strand(cover, tone, pts, 7.5 if up else 6.0, 1.0, (1, 1), (1.0, 0.35))
        cover[: int(1.2 * s)] = 1
        cover = cover.reshape(hh, s, ww, s).mean(axis=(1, 3))
        color[y0:y0 + hh, x0:x0 + ww] = np.array([0.045, 0.035, 0.032])
        rough[y0:y0 + hh, x0:x0 + ww] = 0.7
        alpha[y0:y0 + hh, x0:x0 + ww] = np.clip(cover, 0, 1)
        aopad[y0:y0 + hh, x0:x0 + ww] = 1
    return color, rough, aopad, alpha


# --- Corps ---

def hand_pieces(body):
    """Mains : le maillage de MakeHuman, déjà posé. Les deux se partagent une image."""
    base = body.base
    q, uvq = base.faces['body'], base.face_uvs['body']
    c = base.uvs[uvq].mean(axis=1)
    out = []
    for s, lo, hi in (('l', 0.5695, 0.7635), ('r', 0.3605, 0.5545)):
        f = (c[:, 1] < 0.198) & (c[:, 0] > lo) & (c[:, 0] < hi) & (np.abs(body.v[q].mean(axis=1)[:, 0]) > np.abs(body.bone(f'wrist.{s}')[0]) - 6 * body.cm)
        pairs, corner = np.unique(np.stack([q[f].reshape(-1), uvq[f].reshape(-1)], 1), axis=0, return_inverse=True)
        corner = corner.reshape(-1, 4)
        ids = pairs[:, 0]
        uv = base.uvs[pairs[:, 1]]
        u = (uv[:, 0] - lo) / (hi - lo)
        u = u if s == 'l' else 1 - u
        local = np.stack([u, 1 - (uv[:, 1] - 0.010) / 0.188], 1)
        v = body.v[ids]
        keep, inv = np.unique(q[f], return_inverse=True)
        n = np.zeros_like(body.v)
        n[keep] = normals(body.v[keep], triangles(inv.reshape(-1, 4)))
        # Version fine, pour peindre.
        S, fine = catmull(inv.reshape(-1, 4), len(keep))
        T, fine_uv = linear(corner, len(local))
        fv = S @ body.v[keep]
        fn = normals(fv, triangles(fine))
        fp, fc = np.unique(np.stack([fine.reshape(-1), fine_uv.reshape(-1)], 1), axis=0, return_inverse=True)
        out.append(dict(name=f'hand.{s}', v=v, n=n[ids], uv=local, tris=triangles(corner), weights=body.hand_weights[ids], budget=HAND_BUDGET[body.who], paint='hand', size=(0.22, 0.21), density=1.15,
                        share='hand.l' if s == 'r' else None, sway=None, fine=(fv[fp[:, 0]], fn[fp[:, 0]], (T @ local)[fp[:, 1]], triangles(fc.reshape(-1, 4)), (T @ base.uvs[pairs[:, 1]])[fp[:, 1]])))
    return out


def grid_piece(p):
    g = p['grid']
    v = g.p.reshape(-1, 3)
    n = g.normals().reshape(-1, 3)
    uv = np.stack([g.u, g.v], -1).reshape(-1, 2)
    t = triangles(g.outward_quads())
    area = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1)
    t = t[area > 1e-10]
    if p.get('hidden') is not None:
        t = t[~p['hidden'][t].all(axis=1)]
    return {**p, 'v': v, 'n': n, 'uv': uv, 'tris': t, 'fine': (v, n, uv, t, None)}


def pack(sheets, size, margin=3):
    """Range les images par étagères, à la plus grande échelle qui tienne."""
    def attempt(scale):
        boxes = sorted(((name, max(8, int(w * d * scale)), max(8, int(h * d * scale))) for name, (w, h, d) in sheets.items()), key=lambda b: -b[2])
        placed, shelves, y = {}, [], 0
        for name, w, h in boxes:
            w, h = w + 2 * margin, h + 2 * margin
            if w > size:
                return None
            # La plus basse étagère où il reste de la place, sinon une colonne libre au-dessus d'une pièce courte.
            for shelf in shelves:
                spot = next((c for c in shelf['cols'] if c[0] + w <= c[2] and c[1] + h <= shelf['y'] + shelf['h']), None)
                if spot:
                    placed[name] = (spot[0] + margin, spot[1] + margin, w - 2 * margin, h - 2 * margin)
                    if spot[1] == shelf['y'] and spot[2] == size:
                        shelf['cols'].append([spot[0], spot[1] + h, spot[0] + w])
                    elif spot[1] + h < shelf['y'] + shelf['h']:
                        shelf['cols'].append([spot[0], spot[1] + h, spot[0] + w])
                    spot[0] += w
                    break
            else:
                if y + h > size:
                    return None
                shelves.append(dict(y=y, h=h, cols=[[w, y, size]]))
                placed[name] = (margin, y + margin, w - 2 * margin, h - 2 * margin)
                y += h
        return placed
    lo, hi = 100.0, 3000.0
    for _ in range(24):
        mid = (lo + hi) / 2
        if attempt(mid):
            lo = mid
        else:
            hi = mid
    return attempt(lo), lo


def build_body(body, outfit, mpfb):
    pieces = hand_pieces(body) + [grid_piece(p) for p in outfit.pieces]
    objects = props.held(body.who, body.cm)
    sheets = {p['name']: (*p['size'], p['density']) for p in pieces if not p['share']}
    used = {kind for parts in objects.values() for kind, *_ in parts}
    for kind in used:
        w, h = props.SHEETS[kind]
        sheets[f'prop-{kind}'] = (w, h, 0.62 if kind in ('steel', 'wood') else 0.8)
    places, scale = pack(sheets, SIZE)
    fill = sum(w * h for _, _, w, h in places.values()) / SIZE ** 2
    print(f'  image du corps : {scale:.0f} pixels par mètre, remplie à {fill:.0%}')
    color, height = np.zeros((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE))
    rough, metal = np.ones((SIZE, SIZE)), np.zeros((SIZE, SIZE))
    high = np.zeros((SIZE, SIZE, 3), np.float32)
    mask = np.zeros((SIZE, SIZE), bool)
    look = LOOK[body.who]
    for i, (name, (x, y, w, h)) in enumerate(places.items()):
        m = 3  # la peinture déborde de la pièce : rien ne bave aux coutures
        if name.startswith('prop-'):
            kind = name[5:]
            s = fabrics.Swatch(w, h, props.SHEETS[kind], i + 1)
            fabrics.PAINT[kind](s)
        else:
            p = next(p for p in pieces if p['name'] == name)
            fv, fn, fuv, ft, raw = p['fine']
            chart = Chart(fuv, ft, w, h)
            position, normal = chart.read(fv), chart.read(fn)
            length = np.linalg.norm(normal, axis=-1, keepdims=True)
            normal = normal / np.maximum(length, 1e-6)
            if p['paint'] in ('hand', 'forearm'):
                q = position / body.cm
                nails = np.zeros((h, w))
                spots = []
                if raw is not None:
                    nails = mask_file(mpfb, 'fingernails', chart.read(raw), chart.mask)
                    b = body.base
                    for f in range(1, 6):
                        for k in (1, 2, 3):
                            spots.append((b.head_of(body.v, f'finger{f}-{k}.L') / body.cm, 0.95 if k == 1 else 0.7))
                        spots.append((b.tail_of(body.v, f'finger{f}-3.L') / body.cm, 0.7))
                s = fabrics.Swatch(w, h, p['size'], i + 1)
                s.color, s.height, s.rough = fabrics.paint_hand(q, nails, spots, look)
            else:
                s = fabrics.Swatch(w, h, p['size'], i + 1)
                fabrics.PAINT[p['paint']](s)
            n = bumped(position, normal, s.height * body.cm, chart.mask)
            s.color = bleed(s.color, chart.mask) if raw is not None else s.color
            s.rough = bleed(s.rough, chart.mask) if raw is not None else s.rough
            high[y:y + h, x:x + w][chart.mask] = n[chart.mask]
            mask[y:y + h, x:x + w] |= chart.mask
        # Creux du tissu : un peu plus sombres, crêtes un peu plus claires.
        cavity = s.height - ndimage.gaussian_filter(s.height, 2.2)
        s.color = s.color * np.clip(1 + cavity * 3.2, 0.62, 1.25)[..., None]
        color[y:y + h, x:x + w], height[y:y + h, x:x + w] = s.color, s.height
        rough[y:y + h, x:x + w], metal[y:y + h, x:x + w] = s.rough, s.metal
    painted = np.zeros((SIZE, SIZE), bool)
    for x, y, w, h in places.values():
        painted[y:y + h, x:x + w] = True
    out, total = [], 0
    place_uv = lambda name, uv: (np.array(places[name][:2]) + np.clip(uv, 0, 1) * np.array(places[name][2:])) / SIZE
    for p in pieces:
        host = p['share'] or p['name']
        attributes = np.concatenate([p['n'], p['weights'][:, [ORDER.index(b) for b in ('upperleg.l', 'upperleg.r', 'upperarm.l', 'upperarm.r')]]], 1)
        t = simplify(p['v'], p['tris'], p['budget'], attributes, [0.05] * 3 + [0.02] * 4, error=0.5)
        ids, tris = np.unique(t, return_inverse=True)
        total += len(t)
        sway = np.zeros(len(ids)) if p['sway'] is None else np.asarray(p['sway'])[ids]
        out.append(dict(name=p['name'], v=p['v'][ids], n=p['n'][ids], uv=place_uv(host, p['uv'][ids]), tris=tris.reshape(-1, 3), weights=p['weights'][ids], sway=sway, share=p['share'], fine=(p['v'], p['tris'], place_uv(host, p['uv']))))
    held = {name: [dict(v=v, n=n, uv=place_uv(f'prop-{kind}', uv), tris=t, kind=kind) for kind, v, n, uv, t in parts] for name, parts in objects.items()}
    print('  ' + ', '.join(f"{p['name']} {len(p['tris'])}" for p in out if not p['share']))
    return dict(pieces=out, held=held, color=color, height=height, rough=rough, metal=metal, high=high, mask=mask, painted=painted, places=places)


def merge(parts, extra=()):
    base, tris = 0, []
    for p in parts:
        tris.append(p['tris'] + base)
        base += len(p['v'])
    joined = {k: np.concatenate([p[k] for p in parts]) for k in ('v', 'n', 'uv', *extra)}
    return {**joined, 'tris': np.concatenate(tris)}


def bone_weights(p):
    if 'weights' in p:
        return p['weights']
    w = np.zeros((len(p['v']), len(ORDER)))
    w[:, ORDER.index(p['bone'])] = 1
    return w


def build(base, mpfb, who, out, save_pictures=False):
    start = time.time()
    print(who)
    rng = np.random.default_rng(2026)
    body = Body(base, who)
    moves = expression_moves(body)
    line = hairline(body)
    outfit = dress(body)
    head = build_head(body, line, moves, mpfb, rng)
    hair = Hair(body, *head['head'].scalp, outfit)
    cloth = build_body(body, outfit, mpfb)
    print(f'  modelé et peint : {time.time() - start:.0f} s')
    # --- Ombres cuites ---
    from shade import occlusion
    hs = head['head']
    fine_cloth = [p['fine'] for p in cloth['pieces']]
    face = (hs.fine_v[hs.map_v], hs.map_t, hs.map_uv)
    solid_hair = [(p['v'], p['tris']) for p in hair.parts if p['name'] != 'ribbon']
    # Les mèches folles bougent d'un regard à l'autre : leur ombre ne se peint pas sur la joue.
    ribbons = [(p['v'], p['tris'][::2]) for p in hair.parts if p['name'] == 'ribbon' and not p['free']]
    ao_head = occlusion([face], solid_hair + ribbons + [(v, t) for v, t, _ in fine_cloth if v[:, 1].max() > body.bone('chest')[1]], SIZE, 20, 0.12)
    # Les bras bougent : leur ombre ne se fige pas sur le buste, ni celle du buste sur eux.
    limb = lambda p: p['name'].split('.')[0] in ('sleeve', 'forearm', 'wrap', 'hand')
    ao_body = np.ones((SIZE, SIZE), np.float32)
    for arms in (False, True):
        group = [p for p in cloth['pieces'] if limb(p) == arms]
        own, twins = [p['fine'] for p in group if not p['share']], [p['fine'][:2] for p in group if p['share']] + ([] if arms else [face[:2]])
        # L'ombre large sous les habits, et celle, serrée, au fond des plis.
        baked = occlusion(own, twins, SIZE, 16, 0.35) * (0.15 + 0.85 * np.clip(occlusion(own, twins, SIZE, 16, 0.07) * 1.05, 0, 1))
        for p in group:
            if not p['share']:
                x, y, w, h = cloth['places'][p['name']]
                ao_body[y:y + h, x:x + w] = baked[y:y + h, x:x + w]
    print(f'  ombres : {time.time() - start:.0f} s')
    head_color, head_rough, head_ao, alpha = finish_head(head, body, ao_head)
    ao = ndimage.gaussian_filter(ao_body, 0.9)
    ao = np.where(cloth['mask'], np.clip(ao * 1.08, 0, 1), 1)
    ao = np.where(cloth['painted'], bleed(ao, cloth['mask']), 1)
    fibre = ao ** 0.85
    body_color = bleed(cloth['color'] * (0.22 + 0.78 * fibre)[..., None], cloth['painted'])
    # --- Assemblage ---
    head_mesh = merge([{**p, 'w': bone_weights(p)} for p in head['meshes']], ('w',))
    head_moves = {k: np.concatenate([p['moves'].get(k, np.zeros_like(p['v'])) for p in head['meshes']]) for k in moves}
    body_mesh = merge([{**p, 'w': p['weights']} for p in cloth['pieces']], ('w', 'sway'))
    hair_parts = []
    for p in hair.parts:
        if p['budget']:
            attributes = np.concatenate([p['n'], p['uv']], 1)
            t = simplify(p['v'], p['tris'], p['budget'], attributes, [0.04] * 3 + [0.02] * 2, error=0.5)
            ids, tris = np.unique(t, return_inverse=True)
            p = {**p, 'v': p['v'][ids], 'n': p['n'][ids], 'uv': p['uv'][ids], 'tone': p['tone'][ids], 'tris': tris.reshape(-1, 3), **({'weights': p['weights'][ids]} if 'weights' in p else {})}
        hair_parts.append({**p, 'bone': 'head'})
    hair_mesh = merge([{**p, 'w': bone_weights(p)} for p in hair_parts], ('w', 'tone'))
    # --- Reliefs ---
    head_normal, inside = tangent_normals(head_mesh['uv'], head_mesh['tris'], head_mesh['v'], head_mesh['n'], SIZE, head['high'])
    keep = head['chart'].mask & inside
    head_normal = np.where(keep[..., None], head_normal, bleed(head_normal, keep, 6))
    head_normal = np.where((ndimage.distance_transform_edt(~keep) > 6)[..., None], (0, 0, 1), head_normal)
    own = merge([p for p in cloth['pieces'] if not p['share']])
    body_normal, inside = tangent_normals(own['uv'], own['tris'], own['v'], own['n'], SIZE, cloth['high'])
    keep = cloth['mask'] & inside
    body_normal = np.where(keep[..., None], body_normal, bleed(body_normal, keep, 6))
    # Objets tenus : leur relief vient de la peinture seule.
    for name, (x, y, w, h) in cloth['places'].items():
        if name.startswith('prop-'):
            tall = cloth['height'][y:y + h, x:x + w]
            meters = props.SHEETS[name[5:]]
            gx, gy = np.gradient(tall, axis=1) / (meters[0] * 100 / w), np.gradient(tall, axis=0) / (meters[1] * 100 / h)
            body_normal[y:y + h, x:x + w] = unit(np.stack([-gx, gy, np.ones_like(gx)], -1))
    write(body, out, head_mesh, head_moves, body_mesh, hair_mesh, cloth['held'],
          dict(head_color=np.concatenate([head_color, alpha[..., None]], -1), head_normal=head_normal * 0.5 + 0.5, head_orm=np.stack([head_ao, head_rough, head['metal']], -1),
               body_color=body_color, body_normal=body_normal * 0.5 + 0.5, body_orm=np.stack([ao, cloth['rough'], cloth['metal']], -1), hair_color=paint_hair(who)), save_pictures)
    held = {k: sum(len(p['tris']) for p in v) for k, v in cloth['held'].items()}
    total = sum(len(m['tris']) for m in (head_mesh, body_mesh, hair_mesh))
    print(f"  triangles : tête {len(head_mesh['tris'])}, corps {len(body_mesh['tris'])}, cheveux {len(hair_mesh['tris'])}, objets {held}, total {total + sum(held.values())}")
    print(f'  {time.time() - start:.0f} s')


def write(body, out, head, moves, cloth, hair, held, pictures, save_pictures):
    g = Glb()
    if save_pictures:
        for name, image in pictures.items():
            Image.open(io.BytesIO(png(image))).save(os.path.join(out, f'{body.who}-{name}.png'))
    tex = {name: g.texture(png(image), name) for name, image in pictures.items()}

    def material(name, color, normal=None, orm=None, **extra):
        pbr = dict(baseColorTexture=dict(index=tex[color]), roughnessFactor=1.0, metallicFactor=1.0 if orm else 0.0)
        m = dict(name=name, pbrMetallicRoughness=pbr, **extra)
        if normal:
            m['normalTexture'] = dict(index=tex[normal])
        if orm:
            pbr['metallicRoughnessTexture'] = dict(index=tex[orm])
            m['occlusionTexture'] = dict(index=tex[orm])
        else:
            pbr['roughnessFactor'] = 0.62
        g.doc['materials'].append(m)
        return len(g.doc['materials']) - 1
    skin = material('Tête', 'head_color', 'head_normal', 'head_orm', alphaMode='MASK', alphaCutoff=0.4)
    fabric = material('Corps', 'body_color', 'body_normal', 'body_orm', doubleSided=True)
    locks = material('Cheveux', 'hair_color', alphaMode='MASK', alphaCutoff=0.42, doubleSided=True)
    # --- Os ---
    rig = g.node(name='Rig', children=[])
    g.doc['scenes'][0]['nodes'].append(rig)
    index = {}
    for name, (parent, t, q) in body.skeleton.local().items():
        q = q / np.linalg.norm(q)
        index[name] = g.node(name=name, translation=[float(x) for x in t], rotation=[float(x) for x in q])
        g.doc['nodes'][index[parent] if parent else rig].setdefault('children', []).append(index[name])
    binds = body.skeleton.inverse_binds()
    matrices = np.stack([binds[name].T.reshape(-1) for name in ORDER]).astype(np.float32)
    g.doc['skins'].append(dict(joints=[index[n] for n in ORDER], skeleton=index['root'], inverseBindMatrices=g.accessor(matrices)))

    def primitive(m, mat, color=None, targets=None, skinned=True):
        attributes = dict(POSITION=g.accessor(m['v'].astype(np.float32), bounds=True), NORMAL=g.accessor(unit(m['n']).astype(np.float32)), TEXCOORD_0=g.accessor(np.clip(m['uv'], 0, 1).astype(np.float32)))
        if skinned:
            joints, weights = four(m['w'])
            attributes['JOINTS_0'], attributes['WEIGHTS_0'] = g.accessor(joints), g.accessor(weights, True)
        if color is not None:
            attributes['COLOR_0'] = g.accessor(np.clip(color * 255 + 0.5, 0, 255).astype(np.uint8), True)
        p = dict(attributes=attributes, indices=g.accessor(m['tris'].reshape(-1).astype(np.uint32)), material=mat)
        if targets:
            p['targets'] = targets
        return p
    targets = []
    for name, d in moves.items():
        shifted = normals(head['v'] + d, head['tris']) - normals(head['v'], head['tris'])
        targets.append(dict(POSITION=g.accessor(d.astype(np.float32), bounds=True), NORMAL=g.accessor(shifted.astype(np.float32))))
    red = np.stack([cloth['sway'], np.zeros(len(cloth['v'])), np.zeros(len(cloth['v'])), np.ones(len(cloth['v']))], 1)
    tone = np.clip(hair['tone'] / 1.6, 0, 1)
    shade = np.stack([tone, tone, tone, np.ones(len(tone))], 1)
    for name, prim, extra in (('Tête', primitive(head, skin, targets=targets), dict(weights=[0.0] * len(moves), extras=dict(targetNames=list(moves)))), ('Corps', primitive(cloth, fabric, red), {}), ('Cheveux', primitive(hair, locks, shade), {})):
        g.doc['meshes'].append(dict(name=name, primitives=[prim], **extra))
        g.doc['nodes'][rig]['children'].append(g.node(name=name, mesh=len(g.doc['meshes']) - 1, skin=0))
    for name, parts in held.items():
        g.doc['meshes'].append(dict(name=name, primitives=[primitive(merge(parts), fabric, skinned=False)]))
        g.doc['nodes'][index['handslot.r']].setdefault('children', []).append(g.node(name=name, mesh=len(g.doc['meshes']) - 1))
    g.save(os.path.join(out, f'{body.who}.glb'))


if __name__ == '__main__':
    names = [a for a in sys.argv[4:] if not a.startswith('--')] or ['brother', 'sister', 'mother']
    data = Base(sys.argv[1])
    os.makedirs(sys.argv[3], exist_ok=True)
    for one in names:
        build(data, sys.argv[2], one, sys.argv[3], '--images' in sys.argv)
