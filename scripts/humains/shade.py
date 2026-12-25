"""Ombres nichées dans les creux, calculées par Blender (Cycles, processeur seul)."""
import numpy as np


def occlusion(targets, others, size, samples=24, reach=0.4):
    """`targets` : (sommets, triangles, uv) à cuire dans une image. `others` : ce qui leur fait de l'ombre. Rend l'image et rien d'autre."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = reach
    image = bpy.data.images.new('ao', size, size, float_buffer=True)

    def add(v, t, uv=None):
        me = bpy.data.meshes.new('m')
        me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], np.asarray(t).tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        ob = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(ob)
        if uv is not None:
            layer = me.uv_layers.new(name='uv')
            loops = np.empty(len(me.loops), np.int64)
            me.loops.foreach_get('vertex_index', loops)
            c = uv[loops].copy()
            c[:, 1] = 1 - c[:, 1]
            layer.data.foreach_set('uv', c.reshape(-1).astype(np.float32))
            mat = bpy.data.materials.new('k')
            mat.use_nodes = True
            node = mat.node_tree.nodes.new('ShaderNodeTexImage')
            node.image = image
            mat.node_tree.nodes.active = node
            me.materials.append(mat)
        return ob
    for v, t in others:
        add(v, t)
    base, all_v, all_t, all_uv = 0, [], [], []
    for v, t, uv in targets:
        all_v.append(v)
        all_t.append(np.asarray(t) + base)
        all_uv.append(uv)
        base += len(v)
    ob = add(np.concatenate(all_v), np.concatenate(all_t), np.concatenate(all_uv))
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    scene.render.bake.margin = 4
    scene.render.bake.use_clear = True
    bpy.ops.object.bake(type='AO')
    out = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(out)
    return out.reshape(size, size, 4)[::-1, :, 0].copy()
