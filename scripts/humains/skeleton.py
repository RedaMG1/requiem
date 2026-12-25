"""Squelette du jeu, taillé aux mesures d'un corps MakeHuman."""
import numpy as np

from geo import between, matrix_quat, quat_matrix, unit

H = 0.70710678
# Repos des modèles de Kay Lousberg (`Rogue_Hooded.glb`) : parent et rotation locale. Les longueurs sont les nôtres.
REST = {
    'root': (None, (0, 0, 0, 1)), 'hips': ('root', (0, 0, 0, 1)), 'spine': ('hips', (0, 0, 0, 1)), 'chest': ('spine', (0, 0, 0, 1)), 'head': ('chest', (0, 0, 0, 1)),
    'upperarm.l': ('chest', (-0.51410, -0.48550, -0.48550, 0.51410)), 'lowerarm.l': ('upperarm.l', (0, 0, -0.0553, 0.99847)),
    'wrist.l': ('lowerarm.l', (0, 0, 0.0267, 0.99964)), 'hand.l': ('wrist.l', (0, 0, 0, 1)), 'handslot.l': ('hand.l', (0, 0, -H, H)),
    'upperarm.r': ('chest', (-0.51410, 0.48550, 0.48550, 0.51410)), 'lowerarm.r': ('upperarm.r', (0, 0, 0.0553, 0.99847)),
    'wrist.r': ('lowerarm.r', (0, 0, -0.0267, 0.99964)), 'hand.r': ('wrist.r', (0, 0, 0, 1)), 'handslot.r': ('hand.r', (0, 0, H, H)),
    'upperleg.l': ('hips', (0.99985, 0, 0, 0.0174)), 'lowerleg.l': ('upperleg.l', (0.1062, 0, 0, 0.99434)),
    'foot.l': ('lowerleg.l', (-0.4552, 0, 0, 0.89039)), 'toes.l': ('foot.l', (0, 0.92035, -0.3911, 0)),
    'upperleg.r': ('hips', (0.99985, 0, 0, 0.0174)), 'lowerleg.r': ('upperleg.r', (0.1062, 0, 0, 0.99434)),
    'foot.r': ('lowerleg.r', (-0.4552, 0, 0, 0.89039)), 'toes.r': ('foot.r', (0, -0.92035, 0.3911, 0)),
}
# Os du logiciel d'animation d'origine : ils ne bougent rien, mais gardent leur nom dans le fichier.
HELPERS = ['kneeIK', 'control-toe-roll', 'control-heel-roll', 'control-foot-roll', 'heelIK', 'IK-foot', 'IK-toe', 'elbowIK', 'handIK']
# Deux os de plus que les autres modèles : les yeux, qui suivent un regard.
EYES = {'eye.l': ('head', (0, 0, 0, 1)), 'eye.r': ('head', (0, 0, 0, 1))}
BONES = {**REST, **EYES}
# Et trois os par doigt, du pouce (1) au petit doigt (5). Leur repos vient de la main modelée.
FINGERS = {f'finger{f}-{k}.{s}': f'finger{f}-{k - 1}.{s}' if k > 1 else f'hand.{s}' for s in 'lr' for f in range(1, 6) for k in (1, 2, 3)}
ORDER = [*BONES, *FINGERS]

# Os MakeHuman vers os du jeu, avec la part de chacun.
def _sided(side):
    s, S = side, side.upper()
    return {
        f'pelvis.{S}': {'hips': 1}, f'breast.{S}': {'chest': 1}, f'clavicle.{S}': {'chest': 1}, f'shoulder01.{S}': {'chest': 0.62, f'upperarm.{s}': 0.38},
        f'upperarm01.{S}': {f'upperarm.{s}': 1}, f'upperarm02.{S}': {f'upperarm.{s}': 1}, f'lowerarm01.{S}': {f'lowerarm.{s}': 1},
        f'lowerarm02.{S}': {f'lowerarm.{s}': 0.55, f'wrist.{s}': 0.45}, f'wrist.{S}': {f'hand.{s}': 1},
        f'upperleg01.{S}': {f'upperleg.{s}': 1}, f'upperleg02.{S}': {f'upperleg.{s}': 1}, f'lowerleg01.{S}': {f'lowerleg.{s}': 1}, f'lowerleg02.{S}': {f'lowerleg.{s}': 1},
        f'foot.{S}': {f'foot.{s}': 1}, f'eye.{S}': {f'eye.{s}': 1},
    }


MAP = {'root': {'hips': 1}, 'spine05': {'hips': 0.75, 'spine': 0.25}, 'spine04': {'spine': 1}, 'spine03': {'spine': 0.55, 'chest': 0.45}, 'spine02': {'chest': 1}, 'spine01': {'chest': 1},
       'neck01': {'chest': 0.75, 'head': 0.25}, 'neck02': {'chest': 0.45, 'head': 0.55}, 'neck03': {'chest': 0.12, 'head': 0.88}, **_sided('l'), **_sided('r')}


def game_weights(base, fingers=False):
    """Poids du maillage de base, regroupés sur les os du jeu : un tableau sommets × os. Sans `fingers`, les doigts suivent la main d'un bloc : c'est ce qu'il faut aux habits."""
    out = np.zeros((len(base.verts), len(ORDER)))
    for bone, w in base.weights.items():
        share = MAP.get(bone)
        if not share:
            if fingers and bone.startswith('finger'):
                share = {f'{bone[:-1]}{bone[-1].lower()}': 1}
            elif bone.startswith(('finger', 'metacarpal')):
                share = {f'hand.{bone[-1].lower()}': 1}
            elif bone.startswith('toe'):
                share = {f'toes.{bone[-1].lower()}': 1}
            else:
                share = {'head': 1}
        for name, k in share.items():
            out[:, ORDER.index(name)] += w * k
    return out / np.maximum(out.sum(axis=1, keepdims=True), 1e-9)


class Skeleton:
    """`bind` : place des os dans la pose où le corps est modelé. `rest` : les mêmes, bras en croix, comme les gestes l'attendent."""

    def __init__(self, base, v, grip, fingers):
        """`v` : sommets en unités du jeu, pieds au sol. `grip` : centre de chaque poing. `fingers` : repère de chaque phalange."""
        j = lambda name, end='head': base.joint(v, base.bones[name][end])
        at = {}
        hip = (j('upperleg01.L') + j('upperleg01.R')) / 2
        size = v[:13380, 1].max()
        at['root'] = np.zeros(3)
        at['hips'] = hip + (0, -0.02 * size, 0)
        at['spine'] = np.array([0, hip[1] + 0.065 * size, hip[2]])
        neck = j('neck01')
        at['chest'] = np.array([0, at['spine'][1] + (neck[1] - at['spine'][1]) * 0.46, hip[2]])
        at['head'] = np.array([0, j('head')[1] + 0.004 * size, j('head')[2]])
        for s in 'lr':
            S = s.upper()
            at[f'upperarm.{s}'] = j(f'upperarm01.{S}')
            at[f'lowerarm.{s}'] = j(f'lowerarm01.{S}')
            at[f'wrist.{s}'] = j(f'wrist.{S}')
            palm = (j(f'finger3-1.{S}') + j(f'finger4-1.{S}')) / 2
            at[f'hand.{s}'] = at[f'wrist.{s}'] * 0.65 + palm * 0.35
            at[f'handslot.{s}'] = np.asarray(grip[s])
            at[f'upperleg.{s}'] = j(f'upperleg01.{S}')
            at[f'lowerleg.{s}'] = j(f'lowerleg01.{S}')
            at[f'foot.{s}'] = j(f'foot.{S}')
            at[f'toes.{s}'] = j(f'toe2-1.{S}') * (1, 0.6, 1)
            at[f'eye.{s}'] = j(f'eye.{S}')
        self.at = at
        turn_of = {}
        for name, (parent, q) in BONES.items():
            turn_of[name] = (turn_of[parent] if parent else np.eye(3)) @ quat_matrix(q)
        self.t_pose = turn_of
        # Chaque os tourne, au plus court, de la pose en croix vers le membre du modèle.
        aim = {}
        for s in 'lr':
            aim |= {f'upperarm.{s}': f'lowerarm.{s}', f'lowerarm.{s}': f'wrist.{s}', f'wrist.{s}': f'hand.{s}', f'upperleg.{s}': f'lowerleg.{s}', f'lowerleg.{s}': f'foot.{s}', f'foot.{s}': f'toes.{s}'}
        self.bind = {}
        for name, (parent, _) in BONES.items():
            r = turn_of[name]
            if name in aim:
                r = between(r[:, 1], at[aim[name]] - at[name]) @ r
            elif name.startswith('hand.'):
                r = between(turn_of[name][:, 1], at[name] - at['wrist' + name[4:]]) @ turn_of[name]
            elif name.startswith('toes.'):
                r = turn_of[name]
            elif name.startswith('handslot.'):
                r = self.bind[parent][:3, :3] @ quat_matrix(BONES[name][1])
            m = np.eye(4)
            m[:3, :3], m[:3, 3] = r, at[name]
            self.bind[name] = m
        self.bind |= fingers

    def local(self):
        """Repos de chaque os dans son parent : rotation imposée, longueur mesurée sur le corps."""
        out = {}
        for name, (parent, q) in BONES.items():
            t = np.zeros(3) if parent is None else np.linalg.inv(self.bind[parent])[:3, :3] @ (self.at[name] - self.at[parent])
            out[name] = (parent, t, np.array(q))
        for name, parent in FINGERS.items():
            m = np.linalg.inv(self.bind[parent]) @ self.bind[name]
            out[name] = (parent, m[:3, 3], matrix_quat(m[:3, :3]))
        return out

    def inverse_binds(self):
        return {name: np.linalg.inv(m) for name, m in self.bind.items()}
