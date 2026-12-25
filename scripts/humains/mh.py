"""MakeHuman (données CC0) : maillage de base, cibles de forme et squelette, lus sans le logiciel."""
import json
import os
from functools import lru_cache

import numpy as np


class Base:
    """Maillage de base : sommets, faces à quatre côtés par groupe, coordonnées de texture."""

    def __init__(self, data):
        self.data = data
        verts, uvs, self.faces, self.face_uvs = [], [], {}, {}
        group = None
        with open(os.path.join(data, '3dobjs/base.obj')) as f:
            for line in f:
                if line.startswith('v '):
                    verts.append([float(x) for x in line.split()[1:4]])
                elif line.startswith('vt '):
                    uvs.append([float(x) for x in line.split()[1:3]])
                elif line.startswith('g '):
                    group = line.split()[1]
                elif line.startswith('f '):
                    corners = [part.split('/') for part in line.split()[1:]]
                    self.faces.setdefault(group, []).append([int(c[0]) - 1 for c in corners])
                    self.face_uvs.setdefault(group, []).append([int(c[1]) - 1 for c in corners])
        self.verts = np.array(verts)
        self.uvs = np.array(uvs)
        self.faces = {k: np.array(v) for k, v in self.faces.items()}
        self.face_uvs = {k: np.array(v) for k, v in self.face_uvs.items()}
        rig = json.load(open(os.path.join(data, 'rigs/default.mhskel')))
        self.joint_ids = rig['joints']
        self.bones = rig['bones']
        self.weights = {}
        for name, pairs in json.load(open(os.path.join(data, 'rigs/default_weights.mhw')))['weights'].items():
            w = np.zeros(len(self.verts))
            for i, value in pairs:
                w[int(i)] = value
            self.weights[name] = w

    @lru_cache(maxsize=None)
    def target(self, path):
        """Déplacement de chaque sommet pour une cible de forme."""
        move = np.zeros_like(self.verts)
        with open(os.path.join(self.data, 'targets', path + '.target')) as f:
            for line in f:
                if line.startswith('#') or not line.strip():
                    continue
                i, x, y, z = line.split()
                move[int(i)] = float(x), float(y), float(z)
        return move

    def shape(self, sex, ages, muscle=0.5, weight=0.5, height=0.0, ideal=0.0, race=None, details=None):
        """Un corps : mélange d'âges, de corpulences, puis les traits propres à la personne."""
        v = self.verts.copy()

        def split(value, names):
            low, mid, high = max(0.0, 1 - 2 * value), 1 - abs(2 * value - 1), max(0.0, 2 * value - 1)
            return [(n, w) for n, w in zip(names, (low, mid, high)) if w > 0]

        muscles = split(muscle, ('minmuscle', 'averagemuscle', 'maxmuscle'))
        weights = split(weight, ('minweight', 'averageweight', 'maxweight'))
        for age, a in ages.items():
            for r, k in (race or {'caucasian': 1}).items():
                v += a * k * self.target(f'macrodetails/{r}-{sex}-{age}')
            for m, mw in muscles:
                for g, gw in weights:
                    v += a * mw * gw * self.target(f'macrodetails/universal-{sex}-{age}-{m}-{g}')
                    if height:
                        side = 'maxheight' if height > 0 else 'minheight'
                        v += a * mw * gw * abs(height) * self.target(f'macrodetails/height/{sex}-{age}-{m}-{g}-{side}')
                    if ideal:
                        side = 'idealproportions' if ideal > 0 else 'uncommonproportions'
                        v += a * mw * gw * abs(ideal) * self.target(f'macrodetails/proportions/{sex}-{age}-{m}-{g}-{side}')
        for path, k in (details or {}).items():
            for full in ([path.replace('*', side) for side in 'lr'] if '*' in path else [path]):
                v += k * self.target(full)
        return v

    def joint(self, v, name):
        return v[self.joint_ids[name]].mean(axis=0)

    def head_of(self, v, bone):
        return self.joint(v, self.bones[bone]['head'])

    def tail_of(self, v, bone):
        return self.joint(v, self.bones[bone]['tail'])
