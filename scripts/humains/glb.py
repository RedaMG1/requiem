"""Écrit un fichier .glb brut. La compression vient après, dans `pack.mjs`."""
import json
import struct

import numpy as np

KIND = {np.dtype('float32'): 5126, np.dtype('uint8'): 5121, np.dtype('uint16'): 5123, np.dtype('uint32'): 5125}
TYPES = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}


class Glb:
    def __init__(self):
        self.doc = dict(asset=dict(version='2.0', generator='requiem/humains'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}], images=[], textures=[], skins=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)])
        self.blob = bytearray()

    def view(self, data):
        while len(self.blob) % 4:
            self.blob.append(0)
        self.doc['bufferViews'].append(dict(buffer=0, byteOffset=len(self.blob), byteLength=len(data)))
        self.blob += data
        return len(self.doc['bufferViews']) - 1

    def accessor(self, array, normalized=False, bounds=False):
        a = np.ascontiguousarray(array)
        width = 1 if a.ndim == 1 else a.shape[1]
        entry = dict(bufferView=self.view(a.tobytes()), componentType=KIND[a.dtype], count=len(a), type=TYPES[width])
        if normalized:
            entry['normalized'] = True
        if bounds:
            entry['min'], entry['max'] = a.min(axis=0).tolist(), a.max(axis=0).tolist()
        self.doc['accessors'].append(entry)
        return len(self.doc['accessors']) - 1

    def node(self, **fields):
        self.doc['nodes'].append(fields)
        return len(self.doc['nodes']) - 1

    def texture(self, data, name):
        self.doc['images'].append(dict(bufferView=self.view(data), mimeType='image/png', name=name))
        self.doc['textures'].append(dict(source=len(self.doc['images']) - 1, sampler=0))
        return len(self.doc['textures']) - 1

    def save(self, path):
        while len(self.blob) % 4:
            self.blob.append(0)
        self.doc['buffers'][0]['byteLength'] = len(self.blob)
        doc = {k: v for k, v in self.doc.items() if v != []}
        text = json.dumps(doc, ensure_ascii=False).encode()
        text += b' ' * (-len(text) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(self.blob)))
            f.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
            f.write(struct.pack('<II', len(self.blob), 0x004E4942) + bytes(self.blob))
