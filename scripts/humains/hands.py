"""Mains : les doigts se plient ici, une fois pour toutes. Le poing droit se ferme autour d'un manche, la gauche reste souple."""
import numpy as np

from geo import turn, unit

D = np.pi / 180
# Par doigt : flexion des trois phalanges, puis écart sur le côté. En degrés. Le pouce est réglé à part.
FIST = {2: (66, 98, 52, 1), 3: (72, 100, 54, 0), 4: (76, 100, 54, -1), 5: (80, 96, 52, -2)}
SOFT = {2: (12, 20, 10, 1), 3: (20, 26, 14, 0), 4: (25, 30, 16, -1), 5: (28, 32, 18, -3)}
# Pouce : ramené devant la paume, rapproché de l'index, puis flexion des deux dernières phalanges.
THUMB = {'fist': (52, 22, 34, 50), 'soft': (8, 8, 12, 14)}


def palm_axes(base, v, S):
    """Repère de la paume : vers l'index, vers les doigts, et vers le dos de la main."""
    j = lambda n: base.head_of(v, f'{n}.{S}')
    first, last, wrist = j('finger2-1'), j('finger5-1'), j('wrist')
    along = unit((first + last) / 2 - wrist)
    across = unit(first - last)
    across = unit(across - along * (across @ along))
    back = np.cross(across, along)
    return across, along, back if S == 'R' else -back


def pose_hand(base, v, side, kind):
    """Plie les doigts d'un côté. Renvoie les sommets, le centre du poing et l'axe du manche."""
    S = side.upper()
    across, along, back = palm_axes(base, v, S)
    out = v.copy()
    joints = {}

    def toward(bone, goal, degrees):
        """Rotation qui penche `bone` vers `goal`."""
        return turn(np.cross(bone, goal), degrees * D)

    for finger in (1, 2, 3, 4, 5):
        names = [f'finger{finger}-{k}.{S}' for k in (1, 2, 3)]
        heads = [base.head_of(v, n) for n in names] + [base.tail_of(v, names[2])]
        bones = [unit(heads[k + 1] - heads[k]) for k in range(3)]
        if finger == 1:
            oppose, near, second, third = THUMB[kind]
            first = toward(bones[0], along, near) @ toward(bones[0], -back, oppose)
            inward = unit(-across * 0.85 - back * 0.35)
            turns = [first, toward(bones[1], inward, second), toward(bones[2], inward, third)]
        else:
            a, b, c, spread = (FIST if kind == 'fist' else SOFT)[finger]
            # Au repos MakeHuman écarte les doigts : on les ramène côte à côte.
            aside = np.degrees(np.arctan2(bones[0] @ across, bones[0] @ along))
            spread = spread - aside * (0.8 if kind == 'fist' else 0.62)
            turns = [toward(along, across, spread) @ toward(along, -back, a), toward(along, -back, b), toward(along, -back, c)]
        total = np.eye(4)
        placed = [heads[0]]
        for k in range(3):
            m = np.eye(4)
            m[:3, :3] = turns[k]
            m[:3, 3] = heads[k] - turns[k] @ heads[k]
            total = total @ m
            moved = v @ total[:3, :3].T + total[:3, 3]
            out += base.weights[names[k]][:, None] * (moved - v)
            placed.append(total[:3, :3] @ heads[k + 1] + total[:3, 3])
        joints[finger] = np.array(placed)
    centres = {f: joints[f].mean(axis=0) for f in (2, 3, 4, 5)}
    return out, sum(centres.values()) / 4, unit(centres[2] - centres[5]), joints
