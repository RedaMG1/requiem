"""Mains : elles sont modelées souples, les doigts à peine pliés. Chaque phalange a son os : c'est le jeu qui les ferme (`src/scene/hands.ts`)."""
import numpy as np

from geo import turn, unit

D = np.pi / 180
# Par doigt : flexion des trois phalanges vers la paume, chacune mesurée depuis celle d'avant, puis écart sur le côté. En degrés.
# Le poing ne sert ici qu'à trouver où passe un manche : le milieu des doigts refermés.
FIST = {2: (66, 92, 44, 1), 3: (70, 95, 46, 0), 4: (73, 95, 46, -1), 5: (76, 92, 46, -2)}
SOFT = {2: (20, 22, 10, 1), 3: (26, 28, 12, 0), 4: (31, 31, 14, 0), 5: (35, 32, 14, -1)}
# Le pouce de MakeHuman est déjà bien placé au repos : on plie à peine ses deux dernières phalanges.
THUMB = (8, 12)


def palm_axes(base, v, S):
    """Repère de la paume : vers l'index, vers les doigts, et vers le dos de la main."""
    j = lambda n: base.head_of(v, f'{n}.{S}')
    first, last, wrist = j('finger2-1'), j('finger5-1'), j('wrist')
    along = unit((first + last) / 2 - wrist)
    across = unit(first - last)
    across = unit(across - along * (across @ along))
    # Bras le long du corps ou en croix, l'index devant : le dos de la main est dehors, puis dessus.
    back = np.cross(across, along)
    return across, along, -back if S == 'R' else back


def pose_hand(base, v, side, kind):
    """Plie les doigts d'un côté. Renvoie les sommets, le centre du poing, l'axe du manche, et le repère de chaque phalange :
    y le long du doigt, et x la charnière. Tourner autour de x de façon positive ferme le doigt vers la paume."""
    S = side.upper()
    across, along, back = palm_axes(base, v, S)
    out = v.copy()
    joints, frames = {}, {}

    def toward(bone, goal, degrees):
        """Rotation qui penche `bone` vers `goal`."""
        return turn(np.cross(bone, goal), degrees * D)

    for finger in (1, 2, 3, 4, 5):
        names = [f'finger{finger}-{k}.{S}' for k in (1, 2, 3)]
        heads = [base.head_of(v, n) for n in names] + [base.tail_of(v, names[2])]
        bones = [unit(heads[k + 1] - heads[k]) for k in range(3)]
        if finger == 1:
            inward = unit(-across * 0.85 - back * 0.35)
            turns = [np.eye(3), toward(bones[1], inward, THUMB[0]), toward(bones[2], inward, THUMB[1])]
        else:
            *goal, spread = (FIST if kind == 'fist' else SOFT)[finger]
            # MakeHuman plie déjà un peu les doigts : on ajoute ce qui manque.
            bent = [np.degrees(np.arctan2(d @ -back, d @ along)) for d in bones]
            a, b, c = np.array(goal) - np.diff([0, *bent])
            # Il les écarte aussi : on les ramène côte à côte.
            aside = np.degrees(np.arctan2(bones[0] @ across, bones[0] @ along))
            spread = spread - aside * 0.8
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
            # Le pouce se ferme en travers de la paume, les autres droit vers elle.
            y = unit(placed[k + 1] - placed[k])
            shut = unit(-back * 0.8 - across * 0.6) if finger == 1 else total[:3, :3] @ -back
            z = unit(shut - y * (shut @ y))
            m = np.eye(4)
            m[:3, :3], m[:3, 3] = np.stack([np.cross(y, z), y, z], 1), placed[k]
            frames[f'finger{finger}-{k + 1}.{side}'] = m
        joints[finger] = np.array(placed)
    centres = {f: joints[f].mean(axis=0) for f in (2, 3, 4, 5)}
    return out, sum(centres.values()) / 4, unit(centres[2] - centres[5]), frames
