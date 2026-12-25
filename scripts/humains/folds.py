"""Plis : des vagues de tissu, écrites en coordonnées de nappe. Hauteurs entre 0 et 1 environ."""
import numpy as np

from geo import noise, smoothstep


def wrapped(d):
    """Écart le plus court entre deux places du tour (0 et 1 se touchent)."""
    return (d + 0.5) % 1 - 0.5


def gathers(U, V, count, seed, start=0.0, merge=0.45, wander=0.35, sharp=1.35, closed=True):
    """Fronces : serrées en haut, elles se rejoignent et s'élargissent vers le bas."""
    rng = np.random.default_rng(seed)
    out = np.zeros(np.broadcast(U, V).shape)
    place = (np.arange(count) + rng.uniform(-0.32, 0.32, count)) / count
    for i, c in enumerate(place):
        lives = rng.uniform(0.35, 1.0) if rng.random() < merge else 1.4
        amp = rng.uniform(0.6, 1.15)
        width = rng.uniform(0.75, 1.25) / count * 0.5
        drift = noise(np.stack([V * 2.1, np.full_like(V, i * 3.7), np.zeros_like(V)], -1), seed + 5, 2) * wander / count
        d = U - c - drift
        if closed:
            d = wrapped(d)
        w = width * (1 + 0.5 * V)
        shape = np.exp(-np.abs(d / w) ** sharp * 1.6)
        rise = smoothstep(start - 0.02, start + 0.12, V)
        fade = 1 - smoothstep(lives - 0.25, lives + 0.1, V)
        out += amp * shape * rise * fade
    return out


def strokes(U, V, lines, closed=True):
    """Plis de tension. Chaque trait : (u0, v0, u1, v1, largeur, hauteur). La largeur est en part de la hauteur de la nappe ; `U` y est ramené par `ratio`."""
    out = np.zeros(np.broadcast(U, V).shape)
    for u0, v0, u1, v1, width, height, ratio in lines:
        du = wrapped(U - u0) * ratio if closed else (U - u0) * ratio
        dv = V - v0
        ex, ey = (u1 - u0) * ratio, v1 - v0
        length = max(np.hypot(ex, ey), 1e-6)
        ex, ey = ex / length, ey / length
        t = (du * ex + dv * ey) / length
        across = du * -ey + dv * ex
        # Un pli s'arque et s'affine à ses deux bouts.
        across = across + 0.12 * length * (np.clip(t, 0, 1) - 0.5) ** 2 * 4
        body = np.clip(t, -0.2, 1.2)
        taper = smoothstep(-0.12, 0.3, body) * (1 - smoothstep(0.65, 1.12, body))
        w = width * (0.6 + 0.6 * taper)
        out += height * taper * np.exp(-np.abs(across / w) ** 1.5)
    return out


def rings(rng, count, centre, spread, ratio, length=(0.18, 0.45), width=(0.018, 0.04), height=(0.5, 1.0), slant=0.35, around=None):
    """Plis de compression : en travers du membre, autour d'un coude, d'un genou ou d'un poignet."""
    lines = []
    for _ in range(count):
        v = centre + rng.normal(0, spread)
        u = rng.uniform(0, 1) if around is None else around[0] + rng.normal(0, around[1])
        half = rng.uniform(*length) / 2
        tilt = rng.uniform(-slant, slant) * half * ratio
        lines.append((u - half, v - tilt, u + half, v + tilt, rng.uniform(*width), rng.uniform(*height), ratio))
    return lines


def crumple(U, V, ratio, scale, seed, stretch=1.0):
    """Froissé : crêtes nettes et creux doux, sans direction, ou étirées le long de `v` si `stretch` dépasse 1."""
    a = 2 * np.pi * U
    r = ratio / (2 * np.pi)
    p = np.stack([np.cos(a) * r * scale, np.sin(a) * r * scale, V * scale / stretch], -1)
    warp = noise(p * 0.7 + 9.1, seed + 3, 2)[..., None]
    n = noise(p + warp * 0.6, seed, 3)
    return (1 - np.abs(n) * 1.6) ** 2
