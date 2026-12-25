"""Étoffes, cuirs, bois et métal de l'image `Corps`. Chaque peintre reçoit (U, V) et la taille réelle, et rend couleur, relief en cm, rugosité, métal."""
import numpy as np

from folds import wrapped
from geo import mix, noise, smoothstep
from wardrobe import bib_mask

THREAD = np.array([0.74, 0.68, 0.56])


class Swatch:
    """Une pièce à peindre : coordonnées en part (U, V) et en centimètres (x, y)."""

    def __init__(self, w, h, meters, seed):
        self.U, self.V = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
        self.x, self.y = self.U * meters[0] * 100, self.V * meters[1] * 100
        self.wide, self.tall = meters[0] * 100, meters[1] * 100
        self.seed = seed
        self.px = self.wide / w  # centimètres par pixel
        self.color = np.zeros((h, w, 3))
        self.height = np.zeros((h, w))
        self.rough = np.full((h, w), 0.92)
        self.metal = np.zeros((h, w))

    def n(self, scale, seed=0, octaves=4, sx=1.0, sy=1.0):
        return noise(np.stack([self.x * scale * sx, self.y * scale * sy, np.zeros_like(self.x)], -1), self.seed * 13 + seed, octaves)

    def weave(self, color, period=0.55, contrast=0.16, slub=0.25, depth=0.018, twill=False):
        """Toile : fils croisés, irréguliers, avec quelques gros fils."""
        c = np.asarray(color)
        p = max(period, self.px * 2.6)
        bend = self.n(0.35, 1, 2) * 0.35
        a = np.sin(2 * np.pi * (self.x / p + bend + (self.y / p * 0.5 if twill else 0)))
        b = np.sin(2 * np.pi * (self.y / p + bend))
        cross = a * b if not twill else a
        long_ = self.n(3.0, 2, 3, 0.16, 1.6) + self.n(3.0, 3, 3, 1.6, 0.16)
        soft = self.n(0.09, 4, 4)
        tone = 1 + contrast * 0.42 * cross + slub * 0.17 * long_ + 0.12 * soft + 0.08 * self.n(1.6, 5, 3)
        self.color = c * tone[..., None]
        self.height = self.height + depth * (0.6 * cross + 0.9 * long_)
        return self

    def worn(self, k=0.5, scale=0.12, tint=(1.35, 1.3, 1.22)):
        """Usure : le tissu blanchit par plaques et le long des bords."""
        patch = smoothstep(0.12, 0.62, self.n(scale, 11, 4))
        self.color = mix(self.color, self.color * np.array(tint), patch * k)
        return self

    def dirt(self, where, k=0.5, tint=(0.16, 0.12, 0.09)):
        m = np.clip(where * (0.75 + 0.8 * self.n(0.22, 12, 4)), 0, 1)
        self.color = mix(self.color, np.array(tint), m * k)
        return self

    def seam(self, d, stitch_along, tone=None, gap=0.9, depth=0.07, wide=0.16, offset=0.45):
        """Couture : un creux, et une ligne de points à côté. `d` : distance en cm, `stitch_along` : abscisse en cm."""
        cut = np.exp(-(d / wide) ** 2)
        self.height = self.height - cut * depth
        self.color = self.color * (1 - 0.45 * cut[..., None])
        if tone is not None:
            on = smoothstep(0.25, 0.4, np.abs(((stitch_along / gap) % 1) - 0.5) * 2)
            t = np.exp(-((np.abs(d) - offset) / 0.10) ** 2) * (1 - on)
            self.color = mix(self.color, np.array(tone), t * 0.75)
            self.height = self.height + t * 0.03
        return self

    def mark(self, u, v, size=2.6):
        """La marque de la famille : trois points clairs, barrés à chaque bout."""
        dx, dy = (self.U - u) * self.wide, (self.V - v) * self.tall
        if abs(u) < 0.2 or abs(u) > 0.8:
            dx = wrapped(self.U - u) * self.wide
        wob = self.n(1.2, 21, 2) * 0.10
        line = np.zeros_like(dx)
        r = max(0.13, self.px * 0.62)
        for i, y in enumerate((-0.42, 0.0, 0.42)):
            tilt = (0.05, -0.04, 0.03)[i] * dx
            bar = np.exp(-((dy - y * size * 0.82 + tilt + wob) / r) ** 2) * smoothstep(size * 0.62, size * 0.54, np.abs(dx + (0.1, -0.12, 0.06)[i]))
            line = np.maximum(line, bar)
            for s in (-1, 1):
                knot = np.exp(-((dx - s * size * 0.42 + 0.06 * i) / r) ** 2) * smoothstep(0.42, 0.3, np.abs(dy - y * size * 0.82))
                line = np.maximum(line, knot)
        shade = np.exp(-(((dx / (size * 0.75)) ** 2 + (dy / (size * 0.62)) ** 2)) ** 2)
        self.color = self.color * (1 - 0.22 * shade[..., None])
        self.color = mix(self.color, THREAD * (1 + 0.15 * self.n(3, 22, 2))[..., None], np.clip(line * 1.15, 0, 1))
        self.height = self.height + line * 0.10
        return self

    def wax(self, drops, tone=(0.70, 0.61, 0.43)):
        """Coulures de cire : (u, v de départ, longueur en cm, largeur en cm)."""
        m = np.zeros_like(self.x)
        for u, v, length, wide in drops:
            dx = (self.U - u) * self.wide + 0.18 * np.sin(self.y * 0.9 + u * 40)
            dy = self.y - v * self.tall
            t = np.clip(dy / length, 0, 1)
            w = wide * (0.62 - 0.25 * t + 0.55 * np.exp(-((t - 0.95) / 0.10) ** 2) + 0.5 * np.exp(-(t / 0.12) ** 2))
            m = np.maximum(m, smoothstep(1.0, 0.62, np.hypot(dx, dy - t * length) / np.maximum(w, 0.05)))
        self.color = mix(self.color, np.array(tone) * (1 + 0.10 * self.n(0.9, 31, 3))[..., None], m * 0.95)
        self.height = self.height * (1 - 0.8 * m) + m * 0.16
        self.rough = mix(self.rough, 0.48, m)
        return self

    def leather(self, color, period=0.5):
        c = np.asarray(color)
        big, mid, fine = self.n(0.10, 1, 4), self.n(0.55, 2, 4), self.n(2.6, 3, 2)
        crack = 1 - np.abs(self.n(0.75, 4, 3)) * 2.2
        crack = smoothstep(0.72, 1.0, crack)
        self.color = c * (1 + 0.42 * big + 0.22 * mid + 0.10 * fine)[..., None]
        self.color = mix(self.color, c * (1.7, 1.55, 1.35), smoothstep(0.15, 0.7, mid + 0.5 * big) * 0.35)
        self.color = self.color * (1 - 0.30 * crack[..., None])
        self.height = 0.022 * fine + 0.03 * mid - 0.035 * crack
        self.rough = 0.66 + 0.14 * mid
        return self


def edge_dark(s, d, reach=1.2, k=0.45):
    s.color = s.color * (1 - k * np.exp(-(d / reach) ** 1.3))[..., None]


def vest(s):
    s.weave((0.217, 0.212, 0.226), 0.75, 0.24, 0.55, 0.035)
    s.worn(0.55, 0.10, (1.7, 1.62, 1.5))
    for d in (s.x - 1.5, s.wide - s.x - 1.5):
        s.seam(d, s.y, (0.20, 0.18, 0.16), 0.8)
    edge = np.minimum(s.x, s.wide - s.x)
    s.color = mix(s.color, s.color * 1.5, np.exp(-(edge / 0.5) ** 2) * 0.6)
    s.seam((s.V - 0.905) * s.tall, s.x, (0.20, 0.18, 0.16), 0.8)
    # Coutures des côtés et des épaules.
    for u in (0.27, 0.73):
        s.seam(wrapped(s.U - u) * s.wide, s.y, None)
    s.dirt(smoothstep(0.35, 0.0, s.V), 0.35, (0.05, 0.045, 0.04))
    s.mark(0.135, 0.545, 3.1)


def shirt(s):
    s.weave((0.180, 0.205, 0.260), 0.55, 0.16, 0.4, 0.02)
    s.worn(0.35, 0.13, (1.4, 1.35, 1.25))
    s.dirt(smoothstep(0.78, 0.95, s.V), 0.3, (0.05, 0.05, 0.055))


def wraps(s):
    s.weave((0.250, 0.230, 0.213), 0.6, 0.3, 0.7, 0.035)
    s.worn(0.6, 0.2, (1.5, 1.42, 1.3))
    s.dirt(smoothstep(0.75, 1.05, s.V), 0.35)


def pants(s):
    s.weave((0.179, 0.182, 0.204), 0.6, 0.18, 0.45, 0.025)
    s.worn(0.45, 0.09, (1.5, 1.45, 1.35))
    s.dirt(smoothstep(0.72, 1.0, s.V), 0.45, (0.10, 0.085, 0.07))


def leather_apron(s):
    s.leather((0.275, 0.185, 0.125))
    edge = np.minimum(np.minimum(s.x, s.wide - s.x), s.tall * 0.95 - s.y)
    s.color = mix(s.color, np.array([0.075, 0.045, 0.028]), np.exp(-(np.clip(edge, 0, 9) / 1.1) ** 1.5) * 0.6)
    s.dirt(smoothstep(0.1, 0.75, s.n(0.07, 41, 4)), 0.55, (0.055, 0.035, 0.024))
    s.seam(edge - 1.2, s.y + s.x, (0.30, 0.22, 0.14), 1.0, depth=0.03)
    s.wax([(0.885, 0.10, 14, 1.0), (0.905, 0.09, 20, 1.15), (0.922, 0.11, 9, 0.8), (0.955, 0.52, 0.5, 0.9), (0.86, 0.62, 0.6, 0.6), (0.93, 0.70, 0.4, 0.5), (0.10, 0.45, 0.6, 0.7)])


def belt(s):
    s.leather((0.240, 0.155, 0.105))
    s.seam((s.V - 0.5) * s.tall, s.x, (0.28, 0.20, 0.13), 0.9, depth=0.05)
    edge_dark(s, np.minimum(s.y, s.tall - s.y), 0.9, 0.5)


def boot(s, color=(0.244, 0.169, 0.122), laces=True, wrap_top=0.0):
    s.leather(color)
    front = np.abs(wrapped(s.U - 0.5)) * s.wide
    if laces:
        run = smoothstep(0.03, 0.06, s.V) * smoothstep(0.66, 0.60, s.V)
        tongue = smoothstep(2.1, 1.7, front) * run
        s.color = mix(s.color, s.color * 0.55, tongue)
        s.height -= tongue * 0.10
        step = 1.7
        k = (s.y / step) % 1
        slope = (wrapped(s.U - 0.5) * s.wide) / 2.4
        for sign in (1, -1):
            d = np.abs(((k + sign * slope * 0.5) % 1) - 0.5) * step
            lace = np.exp(-(d / 0.17) ** 2) * smoothstep(2.3, 2.0, front) * run
            s.color = mix(s.color, np.array([0.21, 0.165, 0.12]), lace * 0.85)
            s.height += lace * 0.13
    s.seam((s.V - 0.70) * s.tall, s.x, (0.24, 0.18, 0.12), 0.7, depth=0.06)
    s.dirt(smoothstep(0.45, 1.0, s.V) * 0.8, 0.42, (0.13, 0.105, 0.08))
    s.rough = np.clip(s.rough + 0.05, 0, 1)


def toggle(s):
    c = np.array([0.30, 0.175, 0.095])
    grain = s.n(2.0, 1, 3, 2.5, 0.35)
    s.color = c * (1 + 0.4 * grain)[..., None]
    mid = np.exp(-((s.V - 0.5) / 0.12) ** 2)
    s.color = mix(s.color, np.array([0.06, 0.045, 0.035]), mid)
    s.height = 0.03 * grain - 0.05 * mid
    s.rough[:] = 0.62


LINEN = (0.585, 0.535, 0.450)
WOOL = (0.335, 0.138, 0.108)


def linen(s, u=None):
    s.weave(LINEN, 0.55, 0.20, 0.55, 0.028)
    s.worn(0.3, 0.12, (1.12, 1.12, 1.12))
    s.dirt(smoothstep(0.2, 0.9, s.n(0.06, 51, 4)), 0.28, (0.27, 0.225, 0.17))
    s.seam((s.V - 0.937) * s.tall, s.x, (0.38, 0.33, 0.26), 0.7)


def wool(s):
    s.weave(WOOL, 0.65, 0.24, 0.6, 0.035)
    fuzz = s.n(1.1, 14, 3)
    s.color = s.color * (1 + 0.16 * fuzz)[..., None]
    s.worn(0.42, 0.08, (1.35, 1.5, 1.45))
    s.dirt(smoothstep(0.70, 1.0, s.V), 0.55, (0.105, 0.062, 0.045))
    s.dirt(smoothstep(0.35, 0.8, s.n(0.07, 52, 4)) * smoothstep(0.3, 0.7, s.V), 0.4, (0.13, 0.07, 0.05))
    s.seam((s.V - 0.925) * s.tall, s.x, (0.16, 0.05, 0.04), 0.9)


def bodice(s):
    s.weave(LINEN, 0.55, 0.20, 0.55, 0.028)
    s.dirt(smoothstep(0.2, 0.9, s.n(0.06, 51, 4)), 0.25, (0.27, 0.225, 0.17))
    under, uh = s.color, s.height
    s.height = np.zeros_like(uh)
    # `bib_mask` compte la hauteur depuis la taille, comme la nappe.
    m = bib_mask(s.U, s.V)
    s.weave(WOOL, 0.65, 0.24, 0.6, 0.035)
    s.color = s.color * (1 + 0.16 * s.n(1.1, 14, 3))[..., None]
    s.worn(0.42, 0.08, (1.35, 1.5, 1.45))
    from scipy.ndimage import distance_transform_edt
    d = distance_transform_edt(m > 0.5) * s.px
    s.seam(d - 0.95, s.x + s.y, (0.42, 0.17, 0.11), 0.8, depth=0.05)
    s.color = mix(under * (1 - 0.55 * np.exp(-(distance_transform_edt(m < 0.5) * s.px / 0.8) ** 1.2))[..., None], s.color, m)
    s.height = mix(uh, s.height + 0.0, m)
    s.seam((s.V - 0.90) * s.tall, s.x, (0.38, 0.33, 0.26), 0.7)
    s.mark(0.585, 0.55, 2.5)


def patch(s):
    s.weave((0.165, 0.092, 0.058), 0.6, 0.25, 0.6, 0.035)
    s.worn(0.6, 0.18, (1.5, 1.45, 1.35))
    edge = np.minimum(np.minimum(s.x, s.wide - s.x), np.minimum(s.y, s.tall - s.y))
    s.seam(edge - 0.8, s.x + s.y, (0.52, 0.42, 0.30), 1.15, depth=0.05)
    s.dirt(np.exp(-(edge / 1.4) ** 2), 0.4)


def stocking(s):
    s.weave((0.105, 0.105, 0.118), 0.45, 0.25, 0.3, 0.02)
    s.worn(0.4, 0.2, (1.5, 1.45, 1.4))


GREEN = (0.156, 0.222, 0.188)


def sweater(s, hem=True):
    rib = np.sin(2 * np.pi * s.x / max(0.62, s.px * 3))
    s.weave(GREEN, 0.6, 0.22, 0.55, 0.03)
    s.color = s.color * (1 + 0.08 * rib)[..., None]
    s.height += 0.02 * rib
    s.worn(0.42, 0.11, (1.45, 1.38, 1.35))


def torso_mother(s):
    sweater(s)
    s.seam((s.V - 0.905) * s.tall, s.x, (0.13, 0.17, 0.14), 0.7)
    # Patte de boutonnage.
    d = wrapped(s.U - 0.5) * s.wide
    run = smoothstep(0.60, 0.62, s.V)
    placket = np.abs(np.abs(d) - 1.5)
    cut = np.exp(-(placket / 0.15) ** 2) * run
    s.color *= (1 - 0.5 * cut)[..., None]
    s.height -= cut * 0.06
    for v in (0.67, 0.75, 0.83, 0.905):
        r = np.hypot(d, (s.V - v) * s.tall)
        b = smoothstep(0.72, 0.60, r)
        ring = np.exp(-((r - 0.55) / 0.10) ** 2)
        s.color = mix(s.color * (1 - 0.4 * np.exp(-((r - 0.8) / 0.25) ** 2))[..., None], np.array([0.26, 0.15, 0.085]) * (1 + 0.35 * ring - 0.6 * smoothstep(0.24, 0.12, r))[..., None], b)
        s.height += b * 0.16 + ring * 0.04
        s.rough = mix(s.rough, 0.55, b)
    s.mark(0.612, 0.60, 3.0)


def knit(s):
    sweater(s)
    s.seam((s.V - 0.93) * s.tall, s.x, None, depth=0.06)


def long_skirt(s):
    s.weave((0.138, 0.198, 0.170), 0.75, 0.20, 0.5, 0.03)
    s.worn(0.35, 0.06, (1.45, 1.38, 1.32))
    s.dirt(smoothstep(0.80, 1.0, s.V), 0.55, (0.085, 0.072, 0.056))
    s.seam((s.V - 0.94) * s.tall, s.x, None)


FLAX = (0.430, 0.395, 0.335)


def flax(s):
    s.weave(FLAX, 0.65, 0.30, 0.75, 0.035)
    s.worn(0.45, 0.09, (1.18, 1.18, 1.16))
    s.dirt(smoothstep(0.15, 0.75, s.n(0.05, 61, 4)), 0.42, (0.155, 0.125, 0.092))
    s.dirt(smoothstep(0.72, 1.02, s.V), 0.45, (0.12, 0.10, 0.075))


def flax_apron(s):
    flax(s)
    edge = np.minimum(s.x, s.wide - s.x)
    s.seam(edge - 1.3, s.y, (0.24, 0.21, 0.17), 0.8)
    s.wax([(0.30, 0.44, 1.2, 0.5), (0.62, 0.55, 0.4, 0.6), (0.44, 0.71, 0.5, 0.5)])


def flax_pocket(s):
    flax(s)
    edge = np.minimum(np.minimum(s.x, s.wide - s.x), np.minimum(s.y, s.tall - s.y))
    s.seam(edge - 0.9, s.x + s.y, (0.20, 0.17, 0.135), 0.9, depth=0.05)
    s.wax([(0.36, 0.42, 2.6, 0.55), (0.62, 0.55, 3.0, 0.6)])


def flax_band(s):
    flax(s)
    s.color *= 0.88
    edge_dark(s, np.minimum(s.y, s.tall - s.y), 0.8, 0.4)


def waist(s):
    s.weave(WOOL, 0.65, 0.24, 0.6, 0.035)
    s.color *= 0.9
    edge_dark(s, np.minimum(s.y, s.tall - s.y), 0.7, 0.45)


def steel(s):
    """Lame : V court de la garde à la pointe ; U fait le tour, les tranchants à 0,25 et 0,75."""
    c = np.array([0.50, 0.51, 0.53])
    streak = s.n(1.6, 1, 4, 5.0, 0.10)
    stain = smoothstep(0.05, 0.65, s.n(0.16, 2, 4))
    s.color = c * (1 + 0.16 * streak)[..., None]
    s.color = mix(s.color, np.array([0.19, 0.165, 0.145]), stain * 0.55)
    rust = smoothstep(0.35, 0.8, s.n(0.5, 3, 4)) * smoothstep(0.35, 0.0, s.V)
    s.color = mix(s.color, np.array([0.24, 0.115, 0.055]), rust * 0.6)
    edge = np.abs(((s.U * 2 + 0.5) % 1) - 0.5) * 2
    s.color = mix(s.color, np.array([0.72, 0.73, 0.75]), smoothstep(0.20, 0.02, edge) * 0.7)
    nick = s.n(1.2, 5, 2, 1, 1.0)
    s.height = 0.012 * streak - 0.03 * smoothstep(0.45, 0.7, nick) * smoothstep(0.25, 0.0, edge)
    s.rough = np.clip(0.36 + 0.10 * streak + 0.30 * stain, 0.2, 0.9)
    s.metal = 0.92 - 0.5 * np.maximum(stain * 0.5, rust)


def brass(s):
    c = np.array([0.56, 0.40, 0.17])
    tarnish = smoothstep(-0.1, 0.6, s.n(0.6, 1, 4))
    s.color = mix(c * (1 + 0.2 * s.n(1.5, 2, 3))[..., None], np.array([0.17, 0.115, 0.055]), tarnish * 0.6)
    s.height = 0.02 * s.n(1.8, 3, 3)
    s.rough = 0.38 + 0.3 * tarnish
    s.metal = 0.9 - 0.3 * tarnish


def grip(s):
    s.leather((0.085, 0.052, 0.034))
    k = (s.y / 1.1 + s.U) % 1
    s.height += 0.12 * np.sin(np.pi * k) ** 0.7
    s.color *= (0.45 + 0.6 * np.sin(np.pi * k) ** 0.6)[..., None]


def wood(s):
    """Bâton : bois clair, gerçures en long, poignée de fil rouge en bas."""
    c = np.array([0.40, 0.275, 0.165])
    grain = s.n(1.5, 1, 4, 2.2, 0.10)
    s.color = c * (1 + 0.42 * grain + 0.18 * s.n(0.10, 2, 3))[..., None]
    crack = smoothstep(0.80, 1.0, 1 - np.abs(s.n(0.9, 4, 3, 2.0, 0.09)) * 2.4)
    s.color *= (1 - 0.55 * crack)[..., None]
    s.color *= (1 - 0.4 * smoothstep(0.94, 1.0, s.V))[..., None]
    s.height = 0.05 * grain - 0.12 * crack
    s.rough[:] = 0.78
    band = smoothstep(0.030, 0.036, s.V) * smoothstep(0.375, 0.369, s.V)
    k = (s.y / 0.85 + s.U) % 1
    cord = np.sin(np.pi * k) ** 0.7
    red = np.array([0.30, 0.050, 0.038]) * (0.40 + 0.75 * cord * (1 + 0.25 * s.n(2.2, 6, 2)))[..., None]
    s.color = mix(s.color, red, band)
    s.height = mix(s.height, 0.16 * cord, band)
    s.rough = mix(s.rough, 0.92, band)


PAINT = dict(vest=vest, shirt=shirt, wraps=wraps, pants=pants, leather=leather_apron, belt=belt, boot=boot, toggle=toggle, linen=linen, wool=wool, bodice=bodice, pocket=patch, waist=waist,
             stocking=stocking, smallboot=lambda s: boot(s, (0.230, 0.160, 0.115)), sweater=torso_mother, knit=knit, skirt=long_skirt, apron=flax_apron, linenpocket=flax_pocket, apronband=flax_band,
             shoe=lambda s: boot(s, (0.185, 0.120, 0.090), laces=False), steel=steel, brass=brass, grip=grip, wood=wood)


def paint_hand(q, nails, joints, look, rng_seed=3):
    """Peau des mains et des avant-bras. `joints` : jointures, dans le même repère que `q` (cm)."""
    base, red = np.array(look['base']) * 0.965, np.array(look['red'])
    blotch, fine = noise(q * 0.5, rng_seed, 4), noise(q * 3.0, rng_seed + 4, 3)
    color = base * (1 + 0.075 * blotch + 0.05 * fine)[..., None]
    hot = np.zeros(q.shape[:2])
    for p, r in joints:
        hot = np.maximum(hot, np.exp(-(np.linalg.norm(q - p, axis=-1) / r) ** 2))
    color = mix(color, red, np.clip(hot * 0.5 * (1 + 0.6 * blotch), 0, 0.7))
    veins = smoothstep(0.10, 0.0, np.abs(noise(q * 0.55 + 7, 19, 2)))
    color = mix(color, color * (0.88, 0.97, 1.0), veins * 0.35)
    skin = noise(q * 5.5, 33, 3)
    height = 0.010 * skin - 0.012 * np.clip(noise(q * 10.0, 35, 1), 0, 1)
    dirt = smoothstep(0.1, 0.7, noise(q * 0.8, 44, 4))
    color = mix(color, color * (0.72, 0.66, 0.60), dirt * 0.35)
    color = mix(color, np.array([0.70, 0.51, 0.44]), nails * 0.6)
    rough = 0.66 - 0.22 * nails
    return color, height, rough
