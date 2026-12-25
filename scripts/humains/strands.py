"""Trace des poils et des mèches, d'une finesse bien inférieure au pixel."""
import numba as nb
import numpy as np


@nb.njit(cache=True)
def _splat(cover, value, x0, y0, x1, y1, w0, w1, a0, a1, tone):
    h, w = cover.shape
    r = max(w0, w1) / 2 + 1
    xa, xb = max(0, int(min(x0, x1) - r)), min(w - 1, int(max(x0, x1) + r) + 1)
    ya, yb = max(0, int(min(y0, y1) - r)), min(h - 1, int(max(y0, y1) + r) + 1)
    dx, dy = x1 - x0, y1 - y0
    n = dx * dx + dy * dy + 1e-9
    for y in range(ya, yb + 1):
        for x in range(xa, xb + 1):
            t = ((x - x0) * dx + (y - y0) * dy) / n
            t = min(1.0, max(0.0, t))
            d = ((x - x0 - dx * t) ** 2 + (y - y0 - dy * t) ** 2) ** 0.5
            width = w0 + (w1 - w0) * t
            c = min(1.0, max(0.0, width / 2 + 0.5 - d)) * min(1.0, width) * (a0 + (a1 - a0) * t)
            if c > 0:
                value[y, x] = value[y, x] * (1 - c) + tone * c
                cover[y, x] = 1 - (1 - cover[y, x]) * (1 - c)


def strand(cover, value, points, width, tone, alpha=(1.0, 1.0), taper=(1.0, 0.25)):
    """Un brin : `points` en pixels, du départ à la pointe."""
    n = len(points) - 1
    for i in range(n):
        f0, f1 = i / n, (i + 1) / n
        w = lambda f: width * (taper[0] + (taper[1] - taper[0]) * f)
        a = lambda f: alpha[0] + (alpha[1] - alpha[0]) * f
        _splat(cover, value, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], w(f0), w(f1), a(f0), a(f1), tone)
