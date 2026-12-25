"""Qui porte quoi. Longueurs en centimètres du corps (`cm`), hauteurs prises sur les os."""
import numpy as np

from cloth import Grid, skirt_weights
from folds import crumple, gathers, rings, strokes, wrapped
from geo import smoothstep, unit
from outfits import Outfit, Y, Z, arm_bones, hem_in, leg_bones


def mesh_uv(g):
    return np.meshgrid(g.u[0], g.v[:, 0])


def sway_from(g, start=0.12):
    """Balancement permis : nul en haut, plein à l'ourlet."""
    _, V = mesh_uv(g)
    return (smoothstep(start, 1.0, V) ** 1.4).reshape(-1)


def arms(o, start, end, rows, cols, ease, folds, budget, size, paint, tail=(0.6, 1.6), name='sleeve', bones=arm_bones):
    """Deux manches jumelles : mêmes plis en miroir, une seule image."""
    for s in 'lr':
        g, length = o.sleeve(s, start, end, rows, cols, ease)
        U, V = mesh_uv(g)
        g.push(folds(U, V) * o.cm)
        g = hem_in(g, tail[0] * o.cm, tail[1] * o.cm)
        o.add(f'{name}.{s}', g, o.near(g, bones(s)), budget, size, paint, share=f'{name}.l' if s == 'r' else None)


def boots(o, height, budget, paint, size, ease=0.7):
    for s in 'lr':
        g = o.boot(s, height * o.cm, 40, 40, ease * o.cm)
        U, V = mesh_uv(g)
        ankle = rings(np.random.default_rng(4), 9, 0.36, 0.07, 1.1, width=(0.02, 0.04), height=(0.3, 0.7), around=(0.5, 0.16))
        g.push(strokes(U, V, ankle) * 0.55 * o.cm * smoothstep(0.0, 0.1, V))
        o.add(f'boot.{s}', g, o.near(g, leg_bones(s)), budget, size, paint, share='boot.l' if s == 'r' else None)


def toggles(o, vest, places):
    """Brandebourgs : un bâtonnet de bois et sa ganse, posés en travers de l'ouverture."""
    cm = o.cm
    for k, f in enumerate(places):
        row = f * (vest.shape[0] - 1)
        i = int(row)
        left, right = vest.p[i, 1], vest.p[i, -2]
        mid = (left + right) / 2
        side = unit(left - right)
        up = Y
        out = unit(np.cross(side, up))
        out = out if out[2] > 0 else -out
        n, m = 7, 6
        t = np.linspace(-1, 1, n)
        a = np.linspace(0, 2 * np.pi, m + 1)
        r = np.array([0.30, 0.62, 0.74, 0.70, 0.74, 0.62, 0.30]) * cm
        p = mid + out * 0.75 * cm + t[:, None, None] * side * 2.7 * cm + r[:, None, None] * (np.cos(a)[None, :, None] * out + np.sin(a)[None, :, None] * up)
        g = Grid(p, np.linspace(0, 1, m + 1), np.linspace(0, 1, n))
        g.closed = True
        o.add(f'toggle{k}', g, o.near(Grid(np.repeat(np.repeat(mid[None, None], n, 0), m + 1, 1), g.u[0], g.v[:, 0]), blur=0), 40, (0.03, 0.055), 'toggle', density=1.2, share='toggle0' if k else None)


def dress_brother(o):
    b, cm = o.body, o.cm
    hip, waist = b.bone('upperleg.l')[1], b.bone('spine')[1]
    # Gilet de grosse toile, ouvert devant, col droit.
    low = waist - 9 * cm

    def gap(v):
        return np.where(v < 0.70, -0.004, -0.004 + 0.075 * smoothstep(0.70, 1.0, v) ** 0.9)
    vest = o.torso(low, 72, 112, 1.7 * cm, collar=4.2 * cm, gap=gap, armhole=3.2 * cm)
    U, V = mesh_uv(vest)
    rng = np.random.default_rng(11)
    pulls = []
    for side in (0.27, 0.73):
        for _ in range(7):
            v0 = 0.60 + rng.normal(0, 0.03)
            pulls.append((side + rng.normal(0, 0.02), v0, side + rng.uniform(-0.12, 0.12), v0 - rng.uniform(0.14, 0.34), rng.uniform(0.018, 0.032), rng.uniform(0.5, 1), 1.6))
    pulls += rings(rng, 14, 0.13, 0.06, 1.6, length=(0.15, 0.4), width=(0.02, 0.035), slant=0.3)
    for row in (0.22, 0.42, 0.62):
        for sign in (1, -1):
            u0 = 0.01 if sign > 0 else 0.99
            pulls.append((u0, row, u0 + sign * rng.uniform(0.10, 0.17), row + rng.uniform(-0.08, 0.04), 0.02, 0.7, 1.6))
    vest.push((strokes(U, V, pulls, closed=False) * 1.5 + crumple(U, V, 1.6, 3.2, 5) * 0.75) * cm * (1 - smoothstep(0.86, 0.92, V)))
    # Le devant droit passe par-dessus le gauche.
    vest.push(smoothstep(0.05, 0.0, U) * 0.7 * cm)
    vest.p = np.concatenate([vest.p[:1] * 1.0 - vest.normals()[:1] * 0.8 * cm + Y * 2 * cm, vest.p[:1] - vest.normals()[:1] * 0.7 * cm, vest.p])
    vest = Grid(vest.p, U[0], np.concatenate([[0, 0], V[:, 0]]))
    vest.closed = False
    o.vest = vest
    o.add('vest', vest, o.near(vest, ['hips', 'spine', 'chest', 'upperarm.l', 'upperarm.r', 'head'], 4), 1300, (1.08, 0.64), 'vest')
    toggles(o, vest, (0.27, 0.46, 0.65))
    # Chemise : manches larges, retroussées au-dessus du coude.
    rng = np.random.default_rng(3)
    folds = rings(rng, 12, 0.42, 0.16, 1.1, length=(0.25, 0.6), width=(0.03, 0.06), slant=0.8)

    def sleeve(U, V):
        cuff = smoothstep(0.80, 0.83, V)
        roll = 0.5 + 0.5 * np.cos((V - 0.83) / 0.055 * 2 * np.pi)
        return (strokes(U, V, folds) * 1.5 + crumple(U, V, 1.1, 2.6, 8) * 0.8) * (1 - cuff) * smoothstep(-0.05, 0.2, V) + cuff * (1.5 + 0.55 * roll + crumple(U, V, 1.1, 5, 9) * 0.5)
    ease = np.interp(np.linspace(0, 1, 56), [0, 0.35, 0.7, 0.82, 1], [-0.4, 0.2, 1.9, 1.2, 1.1]) * cm
    arms(o, -0.5, 0.93, 56, 56, ease, sleeve, 430, (0.46, 0.36), 'shirt', tail=(1.8, 2.5))
    # Avant-bras nus, puis bandes de tissu jusqu'à la main.
    arms(o, 0.72, 1.98, 24, 28, 0.0, lambda U, V: 0 * U, 90, (0.27, 0.34), 'forearm', tail=(0.1, 0.2), name='forearm')

    def wraps(U, V):
        k = (V * 7.5 + U * 1.0 + 0.10 * np.sin(2 * np.pi * U * 2)) % 1
        return 0.55 * smoothstep(0, 0.12, k) * (1 - 0.35 * k) + crumple(U, V, 1.4, 6, 2) * 0.25
    arms(o, 1.36, 2.12, 48, 36, 0.35 * cm, wraps, 220, (0.27, 0.19), 'wraps', tail=(0.4, 0.8), name='wrap')
    # Pantalon bouffant, pris dans les bandes sous le genou.
    knee, ankle = b.bone('lowerleg.l')[1], b.bone('foot.l')[1]
    end = knee - 13 * cm
    rng = np.random.default_rng(21)
    kneefolds = rings(rng, 11, 0.70, 0.06, 1.1, length=(0.25, 0.6), width=(0.02, 0.045), slant=0.5) + rings(rng, 12, 0.90, 0.035, 1.1, length=(0.2, 0.5), width=(0.016, 0.03), slant=0.3)
    for s in 'lr':
        rows = 72
        t = np.linspace(0, 1, rows)
        ease = np.interp(t, [0, 0.15, 0.5, 0.75, 0.9, 0.97, 1], [0.4, 0.7, 2.2, 3.6, 4.4, 2.6, 0.5]) * cm
        # Il s'arrête sous la ceinture : plus haut, il perçait le dos du gilet.
        g = o.leg(s, waist - 4 * cm, end, rows, 64, ease)
        U, V = mesh_uv(g)
        g.push((strokes(U, V, kneefolds) * 1.7 + gathers(U, V, 9, 5, start=0.05, sharp=1.2) * 0.9 * (1 - smoothstep(0.6, 0.8, V)) + gathers(U, 1 - V, 17, 6) * 1.1 * smoothstep(0.80, 0.93, V) + crumple(U, V, 1.1, 3, 12) * 0.7) * cm * smoothstep(1.0, 0.95, V))
        o.add(f'pants.{s}', g, o.near(g, leg_bones(s), 3), 620, (0.66, 0.66), 'pants', density=0.9, share='pants.l' if s == 'r' else None)

        def legwrap(U, V):
            k = (V * 8.5 + U * 1.0 + 0.08 * np.sin(2 * np.pi * U + 1)) % 1
            return 0.6 * smoothstep(0, 0.12, k) * (1 - 0.35 * k) + crumple(U, V, 1.4, 6, 4) * 0.3
        rows = 52
        g = o.leg(s, end + 1.5 * cm, ankle + 3 * cm, rows, 40, 0.7 * cm)
        U, V = mesh_uv(g)
        g.push(legwrap(U, V) * cm)
        o.add(f'legwrap.{s}', g, o.near(g, leg_bones(s)), 240, (0.38, 0.28), 'wraps', share='legwrap.l' if s == 'r' else None)
    boots(o, 21, 440, 'boot', (0.42, 0.44), ease=0.9)
    # Tablier de cuir fendu devant, tenu par une ceinture nouée.
    top, bottom = waist - 4 * cm, knee + 12 * cm
    g = o.skirt(top, bottom, 40, 112, 2.4 * cm, 6.5 * cm, 9, 31, 2.2 * cm, merge=0.2, curve=0.85)
    U0 = g.u[0]
    a = 0.012 + 0.030 * g.v[:, 0] ** 1.3
    s = np.linspace(0, 1, len(U0))
    p = np.empty_like(g.p)
    for i in range(g.shape[0]):
        want = (0.5 + 0.035 + a[i] + s * (1 - 2 * a[i])) % 1.0
        for k in range(3):
            p[i, :, k] = np.interp(want, U0, g.p[i, :, k])
    g = Grid(p, s, g.v[:, 0])
    g.closed = False
    U, V = mesh_uv(g)
    g.push((crumple(U, V, 2.6, 2.2, 17) * 0.8) * cm * V)
    g = hem_in(g, 0.6 * cm, 1.5 * cm)
    o.add('apron', g, leather_weights(o, g, waist), 620, (1.2, 0.46), 'leather', sway=sway_from(g))
    belt(o, waist - 1.5 * cm, 7.0 * cm, 3.4 * cm, 'belt', 160, folds=3)


def leather_weights(o, g, waist):
    """Devant, le cuir épouse la cuisse et se lève avec elle ; derrière, il tombe droit."""
    b, cm = o.body, o.cm
    p = g.p.reshape(-1, 3)
    snug = o.near(g, ['hips', 'upperleg.l', 'upperleg.r'], 1)
    loose = skirt_weights(b, p, waist - 3 * cm, 12 * cm, behind=0.25)
    # Le bord de la fente suit franchement sa jambe.
    front = smoothstep(-3 * cm, 4 * cm, p[:, 2] - b.bone('hips')[2])[:, None]
    w = snug * front + loose * (1 - front)
    return w / w.sum(axis=1, keepdims=True)


def belt(o, top, height, ease, paint, budget, folds=2, name='belt'):
    b, cm = o.body, o.cm
    g = o.skirt(top, top - height, 14, 72, ease, 0.4 * cm, 3, 5, 0.0)
    U, V = mesh_uv(g)
    k = (V * folds + 0.18 * np.sin(2 * np.pi * U) + 0.1 * np.sin(4 * np.pi * U + 1)) % 1
    g.push((0.35 * smoothstep(0, 0.18, k) * (1 - 0.4 * k) + 0.55 * np.sin(np.pi * np.clip(V, 0, 1)) ** 0.5) * cm)
    p = g.p
    n = g.normals()
    g = Grid(np.concatenate([p[:1] - n[:1] * 1.6 * cm, p, p[-1:] - n[-1:] * 1.6 * cm]), U[0], np.concatenate([[0], V[:, 0], [1]]))
    g.closed = True
    o.add(name, g, o.near(g, ['hips', 'spine'], 3), budget, (1.0, 0.09), paint)
    return g


def dress_sister(o):
    b, cm = o.body, o.cm
    waist = b.bone('spine')[1] + 3 * cm
    # Buste : la chemise et, par-dessus, le haut de la robe. Une seule nappe, avec une marche au bord de la robe.
    g = o.torso(waist - 4 * cm, 64, 112, 1.3 * cm, collar=1.6 * cm)
    U, V = mesh_uv(g)
    dress = bib_mask(U, V)
    rng = np.random.default_rng(2)
    yoke = gathers(U, 1 - V, 40, 3, sharp=1.2) * smoothstep(0.70, 0.93, V)
    lines = rings(rng, 10, 0.12, 0.05, 1.7, length=(0.12, 0.3), width=(0.015, 0.03))
    g.push((dress * 0.55 + (1 - dress) * (yoke * 0.75 + crumple(U, V, 1.7, 4, 3) * 0.5) + dress * strokes(U, V, lines) * 0.5) * cm)
    o.add('bodice', g, o.near(g, ['hips', 'spine', 'chest', 'upperarm.l', 'upperarm.r', 'head'], 4), 800, (0.80, 0.40), 'bodice')
    # Manches bouffantes, froncées dans un poignet.
    rng = np.random.default_rng(9)
    lines = rings(rng, 9, 0.52, 0.10, 0.8, length=(0.25, 0.55), width=(0.03, 0.05), slant=0.9) + rings(rng, 9, 0.86, 0.03, 0.8, length=(0.2, 0.5), width=(0.02, 0.035), slant=0.4)

    def puff(U, V):
        band = smoothstep(0.935, 0.945, V)
        return ((gathers(U, 1 - V, 20, 14, sharp=1.25) * 1.5 * smoothstep(0.55, 0.92, V) + gathers(U, V, 16, 15) * 0.9 * (1 - smoothstep(0.2, 0.5, V)) + strokes(U, V, lines) * 1.6 + crumple(U, V, 0.9, 3, 4) * 0.8) * (1 - band) + band * 0.4) * smoothstep(-0.02, 0.1, V)
    ease = np.interp(np.linspace(0, 1, 72), [0, 0.18, 0.4, 0.62, 0.82, 0.92, 0.945, 1], [0.8, 2.4, 2.9, 3.6, 4.2, 2.2, 0.5, 0.6]) * cm
    arms(o, -0.45, 1.93, 72, 64, ease, puff, 480, (0.42, 0.44), 'linen', tail=(0.5, 1.2))
    # Jupe froncée, jusqu'au mollet.
    knee = b.bone('lowerleg.l')[1]
    bottom = knee - 13 * cm
    g = o.skirt(waist, bottom, 64, 176, 1.5 * cm, 15 * cm, 26, 8, 5.4 * cm, curve=0.8, merge=0.5)
    U, V = mesh_uv(g)
    g.push(crumple(U, V, 2.5, 2.4, 19, 2.0) * 0.7 * cm * V)
    g = hem_in(g, 0.6 * cm, 2 * cm)
    o.add('skirt', g, skirt_weights(b, g.p.reshape(-1, 3), waist - 2 * cm, 9 * cm, shin=0.45), 1095, (1.9, 0.56), 'wool', sway=sway_from(g), density=0.85)
    # Un jupon sombre ferme la jupe par-dessous : assise ou couchée, on ne voit que du tissu.
    ring = Grid(g.p[:-2], g.u[0], g.v[:-2, 0])
    ring.closed = True
    ring = ring.smooth(6).p[int(g.shape[0] * 0.80)][::11]
    centre = ring.mean(axis=0)
    under = Grid(np.stack([ring * (0.985, 1, 0.985) + centre * (0.015, 0, 0.015), centre + (ring - centre) * (0.5, 1, 0.5) + Y * 5 * cm, centre + (ring - centre) * 0.02 + Y * 7 * cm]), np.linspace(0, 1, len(ring)), [0.985, 0.99, 0.995])
    under.closed = True
    o.add('petticoat', under, skirt_weights(b, under.p.reshape(-1, 3), waist - 2 * cm, 9 * cm, shin=0.45), 80, (1.9, 0.56), 'wool', share='skirt')
    belt(o, waist + 1.2 * cm, 3.4 * cm, 2.9 * cm, 'waist', 90, folds=1)
    pocket(o, 'skirt', 0.415, 0.40, 13, 12, 'pocket')
    # Collants et bottines.
    ankle = b.bone('foot.l')[1]
    for s in 'lr':
        g = o.leg(s, knee + 6 * cm, ankle + 5 * cm, 28, 28, 0.35 * cm)
        U, V = mesh_uv(g)
        g.push(strokes(U, V, rings(np.random.default_rng(6), 8, 0.85, 0.07, 1.0, width=(0.015, 0.03))) * 0.5 * cm)
        o.add(f'stocking.{s}', g, o.near(g, leg_bones(s)), 70, (0.27, 0.27), 'stocking', share='stocking.l' if s == 'r' else None)
    boots(o, 15, 360, 'smallboot', (0.33, 0.34), ease=1.0)


def bib_mask(U, V):
    """Le devant de la robe : un plastron, deux bretelles larges, et le dos plus haut."""
    side = np.abs(wrapped(U - 0.5))
    front = smoothstep(0.128, 0.120, side)
    back = smoothstep(0.372, 0.380, side)
    low = smoothstep(0.445, 0.435, V)
    # Les bretelles : du bord du plastron, par-dessus l'épaule, jusqu'au dos.
    inner = np.where(side < 0.25, 0.066, 0.434)
    outer = np.where(side < 0.25, 0.124, 0.376)
    straps = smoothstep(0, 0.006, np.where(side < 0.25, side - inner, inner - side)) * smoothstep(0, 0.006, np.where(side < 0.25, outer - side, side - outer))
    over = smoothstep(0.80, 0.84, V) * smoothstep(0.90, 0.89, V) * 0
    bib = np.maximum(front, back) * smoothstep(0.665, 0.655, V)
    return np.clip(np.maximum(np.maximum(low, bib), np.maximum(straps, over)), 0, 1)


def pocket(o, onto, u0, v0, wide, tall, paint):
    """Poche rapportée : une pièce de tissu qui suit la nappe dessous."""
    cm = o.cm
    host = next(p for p in o.pieces if p['name'] == onto)
    g = host['grid']
    from scipy.ndimage import map_coordinates
    rows, cols = g.shape
    vs = g.v[:, 0]
    n, m = 14, 14
    # Repère de départ, puis on marche sur le tissu lissé en gardant les vraies longueurs.
    base = Grid(g.p[:-2], g.u[0], vs[:-2])
    base.closed = g.closed
    base.smooth(14)
    centre_row = np.interp(v0, vs[:-2], np.arange(rows - 2))
    ring = map_coordinates(base.p[..., 0], [[centre_row], [u0 * (cols - 1)]], order=1)
    step_u = np.linalg.norm(base.p[int(centre_row), int(u0 * (cols - 1)) + 1] - base.p[int(centre_row), int(u0 * (cols - 1))])
    step_v = np.linalg.norm(base.p[int(centre_row) + 1, int(u0 * (cols - 1))] - base.p[int(centre_row), int(u0 * (cols - 1))])
    x = np.linspace(-0.5, 0.5, m) * wide * cm / step_u + u0 * (cols - 1)
    y = np.linspace(0, 1, n) * tall * cm / step_v + centre_row
    Y_, X_ = np.meshgrid(y, x, indexing='ij')
    pts = np.stack([map_coordinates(base.p[..., k], [Y_, X_], order=1) for k in range(3)], -1)
    host_w = host['weights'].reshape(rows, cols, -1)
    w = np.stack([map_coordinates(host_w[..., k], [Y_, X_], order=1) for k in range(host_w.shape[-1])], -1)
    sway = host['sway'].reshape(rows, cols) if host['sway'] is not None else np.zeros((rows, cols))
    sw = map_coordinates(sway, [Y_, X_], order=1)
    q = Grid(pts, np.linspace(0, 1, m), np.linspace(0, 1, n))
    q.closed = False
    U, V = mesh_uv(q)
    edge = np.minimum(np.minimum(U, 1 - U), np.minimum(V * 3 + 0.3, 1 - V))
    q.push((1.5 + 1.0 * smoothstep(0, 0.12, edge) + 0.8 * np.exp(-((V - 0.0) / 0.2) ** 2) * np.sin(np.pi * U)) * cm)
    q.push(np.where((U < 0.001) | (U > 0.999) | (V > 0.999), -2.2 * cm, 0))
    o.add('pocket', q, w.reshape(-1, w.shape[-1]), 80, (wide / 100, tall / 100), paint, sway=sw.reshape(-1))


def dress_mother(o):
    b, cm = o.body, o.cm
    waist = b.bone('spine')[1] + 4 * cm
    g = o.torso(waist - 5 * cm, 64, 112, 1.5 * cm, collar=1.8 * cm)
    U, V = mesh_uv(g)
    rng = np.random.default_rng(12)
    lines = rings(rng, 16, 0.10, 0.06, 1.7, length=(0.15, 0.4), width=(0.02, 0.035))
    for side in (0.27, 0.73):
        for _ in range(7):
            v0 = 0.58 + rng.normal(0, 0.03)
            lines.append((side + rng.normal(0, 0.02), v0, side + rng.uniform(-0.1, 0.1), v0 - rng.uniform(0.12, 0.3), rng.uniform(0.016, 0.03), rng.uniform(0.5, 1), 1.7))
    g.push((strokes(U, V, lines) * 1.5 + crumple(U, V, 1.7, 3, 7) * 0.8) * cm * (1 - smoothstep(0.86, 0.92, V)) + smoothstep(0.93, 0.95, V) * 0.35 * cm)
    o.add('sweater', g, o.near(g, ['hips', 'spine', 'chest', 'upperarm.l', 'upperarm.r', 'head'], 4), 900, (1.0, 0.52), 'sweater')
    rng = np.random.default_rng(29)
    lines = rings(rng, 14, 0.56, 0.08, 0.7, length=(0.25, 0.6), width=(0.018, 0.035), slant=0.8) + rings(rng, 12, 0.86, 0.05, 0.7, length=(0.2, 0.6), width=(0.014, 0.024), slant=0.3)

    def knit(U, V):
        return (strokes(U, V, lines) * 1.3 + crumple(U, V, 0.7, 3.2, 6) * 0.7) * smoothstep(-0.02, 0.15, V)
    ease = np.interp(np.linspace(0, 1, 72), [0, 0.2, 0.55, 0.85, 1], [0.8, 1.6, 1.7, 1.5, 0.7]) * cm
    arms(o, -0.45, 1.96, 72, 56, ease, knit, 460, (0.36, 0.58), 'knit', tail=(0.5, 1.2))
    # Longue jupe, presque jusqu'au sol.
    g = o.skirt(waist, 6.0 * cm, 72, 176, 1.8 * cm, 25 * cm, 24, 18, 7.5 * cm, curve=0.75, merge=0.45, back=3 * cm)
    U, V = mesh_uv(g)
    g.push(crumple(U, V, 2.2, 2.0, 23, 2.5) * 0.8 * cm * V)
    g = hem_in(g, 0.6 * cm, 2 * cm)
    skirt = g
    weights = skirt_weights(b, g.p.reshape(-1, 3), waist - 3 * cm, 11 * cm, shin=0.72)
    under = np.abs(wrapped(g.u - 0.5)) < 0.085
    under &= g.v < 0.70
    o.add('skirt', g, weights, 1000, (2.4, 1.02), 'skirt', sway=sway_from(g), density=0.62)
    # Sous le tablier, la jupe ne se verrait jamais : elle percerait seulement le lin.
    o.pieces[-1]['hidden'] = under.reshape(-1)
    # Tablier de lin, par-dessus : il suit la jupe, lissée.
    rows, cols = g.shape
    base = Grid(skirt.p[:-2].copy(), skirt.u[0], skirt.v[:-2, 0])
    base.closed = True
    base.smooth(5, along=False)
    last = int(rows * 0.80)
    half = np.interp(np.linspace(0, 1, last), [0, 0.3, 1], [0.135, 0.125, 0.112])
    m = 57
    p = np.empty((last, m, 3))
    base_u = skirt.u[0]
    for i in range(last):
        want = 0.5 + np.linspace(-1, 1, m) * half[i]
        for k in range(3):
            p[i, :, k] = np.interp(want, base_u, base.p[i, :, k])
    a = Grid(p, np.linspace(0, 1, m), np.linspace(0, 1, last))
    a.closed = False
    U, V = mesh_uv(a)
    a.push((1.9 + gathers(U, V, 11, 41, sharp=1.2, closed=False, merge=0.7) * 1.9 * (1 - 0.35 * V) + crumple(U, V, 0.8, 2.2, 31, 1.8) * 0.7) * cm)
    a.push(np.where((U < 0.001) | (U > 0.999), -1.6 * cm, 0))
    a = hem_in(a, 0.4 * cm, 1.2 * cm)
    o.add('apron', a, skirt_weights(b, a.p.reshape(-1, 3), waist - 3 * cm, 11 * cm, shin=0.72), 540, (0.72, 0.84), 'apron', sway=(smoothstep(0.1, 1.2, a.v) ** 1.4).reshape(-1), density=0.95)
    belt(o, waist + 1.5 * cm, 5.0 * cm, 4.0 * cm, 'apronband', 110, folds=1)
    pocket(o, 'apron', 0.70, 0.22, 17, 21, 'linenpocket')
    boots(o, 14, 230, 'shoe', (0.36, 0.34), ease=0.8)


DRESS = {'brother': dress_brother, 'sister': dress_sister, 'mother': dress_mother}


def dress(body):
    o = Outfit(body)
    DRESS[body.who](o)
    return o
