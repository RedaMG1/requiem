"""Un corps prêt à habiller : proportions, mains posées, squelette et poids, en unités du jeu."""
import numpy as np
from scipy.spatial import cKDTree

from geo import turn, unit
from hands import palm_axes, pose_hand
from people import PEOPLE
from skeleton import ORDER, Skeleton, game_weights

UNIT = 1.45  # une unité du jeu vaut un peu moins qu'un mètre
SOLE = 0.022  # épaisseur des semelles, en mètres


class Body:
    def __init__(self, base, who):
        self.who, self.base = who, base
        spec = dict(PEOPLE[who])
        for key in ('look', 'hair', 'held'):
            spec.pop(key, None)
        meters = spec.pop('meters')
        v = base.shape(**spec)
        skin = v[:13380, 1]
        # Les semelles comptent dans la taille.
        self.scale = (meters - SOLE) * UNIT / (skin.max() - skin.min())
        v[:, 1] -= skin.min()
        v *= self.scale
        v[:, 1] += SOLE * UNIT
        self.cm = UNIT / 100
        self.flat = v.copy()
        grip = {s: pose_hand(base, v, s, 'fist')[1] for s in 'lr'}
        fingers = {}
        for s in 'lr':
            v, _, _, frames = pose_hand(base, v, s, 'soft')
            fingers |= frames
        self.v = v
        self.skeleton = Skeleton(base, self.flat, grip, fingers)
        # L'os de la main s'aligne sur la vraie paume : le manche passe alors dans l'axe du poing.
        for s in 'lr':
            across, along, _ = palm_axes(base, self.flat, s.upper())
            sign = 1 if s == 'l' else -1
            for name, share in ((f'lowerarm.{s}', 0.3), (f'wrist.{s}', 0.75), (f'hand.{s}', 1.0)):
                m = self.skeleton.bind[name]
                x, y = m[:3, 0] * sign, m[:3, 1]
                goal = across - y * (across @ y)
                angle = np.arctan2(np.cross(x, unit(goal)) @ y, x @ unit(goal))
                m[:3, :3] = turn(y, angle * share) @ m[:3, :3]
            from geo import quat_matrix
            from skeleton import BONES
            slot = self.skeleton.bind[f'handslot.{s}']
            slot[:3, :3] = self.skeleton.bind[f'hand.{s}'][:3, :3] @ quat_matrix(BONES[f'handslot.{s}'][1])
        self.weights = game_weights(base)
        self.hand_weights = game_weights(base, fingers=True)
        self.tree = cKDTree(v[:13380])
        j = lambda n: base.joint(v, base.bones[n]['head'])
        self.eyes = {s: j(f'eye.{s.upper()}') for s in 'lr'}
        self.eye_mid = (self.eyes['l'] + self.eyes['r']) / 2
        self.top = v[:13380, 1].max()

    def moved(self, path, amount=1.0):
        """Déplacement d'une cible d'expression, à l'échelle de ce corps."""
        return self.base.target(path) * self.scale * amount

    def bone(self, name):
        return self.skeleton.at[name]

    def weights_near(self, points, keep=None, k=6):
        """Poids recopiés de la peau la plus proche. `keep` limite les os permis."""
        w = self.weights[:13380]
        if keep is not None:
            allowed = np.isin(np.arange(len(ORDER)), [ORDER.index(b) for b in keep])
            ok = w[:, allowed].sum(axis=1) > 0.6
            ids = np.nonzero(ok)[0]
            tree = cKDTree(self.v[ids])
            w = w[ids] * allowed
        else:
            tree = self.tree
        d, i = tree.query(points, k=k)
        share = 1 / np.maximum(d, 1e-4) ** 2
        out = (w[i] * share[..., None]).sum(axis=1)
        return out / out.sum(axis=1, keepdims=True)
