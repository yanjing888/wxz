"""Blender 5.3 background pass for γ射线吸收_部件交互V6.blend.

Dry run by default. Pass -- --web to update the standalone GLB and JSON,
and --save-source to back up and update the editable model once.
"""
import hashlib
import json
import shutil
import sys
import tempfile
from math import radians
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from merge_preparation import read_glb, write_glb

scene = bpy.context.scene
source = Path(bpy.data.filepath)
assert source.name == 'γ射线吸收_部件交互V6.blend' and scene.get('preparation_v6')
folder = HERE.parent / 'gamma/assets/models'
glb, meta = folder / 'gamma.glb', folder / 'gamma.json'
doc, blob = read_glb(glb)
manifest = json.loads(meta.read_text(encoding='utf8'))
assert hashlib.sha256(glb.read_bytes()).hexdigest()[:16] == manifest['assetRevision']


def turn(origin, angle):
    return (Matrix.Translation(origin) @ Matrix.Rotation(radians(angle), 4, 'Z')
            @ Matrix.Translation(-origin))


def orient_stand():
    # Blender front is -Y. Keep the tube, cables, tray and source on their
    # original axis. Slide the post 12 mm along the arms for rear cable clearance.
    axis = Vector((-.615, .095, 0))
    front = turn(axis, -90)
    post = Matrix.Translation((0, -.012, 0)) @ front
    right = turn(Vector((axis.x, .178, 0)), 180) @ post
    base = Matrix.Translation((.012, .016, 0))
    moves = [
        (base, ('探头支架底座', '底座脚垫')),
        (post, ('立柱脚法兰', '单根镀铬立柱', '立柱顶帽', '球形升降夹座',
                '托盘黑色升降座', '托盘锁紧螺杆', '托盘锁紧旋钮')),
        (right, ('锁紧螺杆', '黑色锁紧旋钮')),
        (front, ('水平转轴壳', '夹座分缝', '探头夹爪', '夹爪螺钉', '双叉托臂')),
        (turn(axis, -60), ('抱箍耳轴', '抱箍紧固旋钮')),
        (Matrix.Translation((.013, 0, 0)), ('探头铭牌',)),
    ]
    changed = set()
    for matrix, prefixes in moves:
        for obj in scene.objects:
            if obj.name.startswith(prefixes) and not obj.hide_render:
                changed.add(obj)
                if not scene.get('gamma_forward_v6'):
                    obj.matrix_world = matrix @ obj.matrix_world
    bpy.context.view_layer.update()
    assert len(changed) == 29
    column = scene.objects['单根镀铬立柱.002'].matrix_world.translation
    assert (column.xy - Vector((axis.x, .178))).length < 1e-6
    return changed


def group_name(obj):
    role = obj.get('web_part') or obj.get('web_role') or obj.get('v_role') or 'static'
    return role + '_WEB_' + obj.active_material.name


def export_groups(changed, path):
    # V5 combined objects by role and material, including unrelated parts of
    # the console. Recreate the affected batches using the original triangles.
    batches = {group_name(obj): ([], []) for obj in changed}
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in scene.objects:
        if (obj.type not in {'MESH', 'FONT', 'CURVE'} or not obj.active_material
                or obj.hide_render or obj.get('web_exclude') or obj.get('web_preserve_texture')
                or obj.name.startswith(('V2吸收片', 'V2能谱', 'V3能谱'))):
            continue
        key = group_name(obj)
        if key not in batches:
            continue
        vertices, smooth = batches[key]
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        world = obj.matrix_world
        for tri in mesh.loop_triangles:
            vertices.extend(tuple(world @ mesh.vertices[i].co) for i in tri.vertices)
            smooth.append(mesh.polygons[tri.polygon_index].use_smooth)
        evaluated.to_mesh_clear()

    bpy.ops.object.select_all(action='DESELECT')
    for name, (vertices, smooth) in sorted(batches.items()):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], [(i, i+1, i+2) for i in range(0, len(vertices), 3)])
        mesh.polygons.foreach_set('use_smooth', smooth)
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_draco_mesh_compression_enable=True,
                              export_draco_position_quantization=20, export_draco_normal_quantization=12)
    stage, data = read_glb(path)
    assert {n['name'] for n in stage['nodes']} == set(batches)
    return stage, data


def accessor(model, prim, key):
    index = prim['indices'] if key == 'indices' else prim['attributes'][key]
    return model['accessors'][index]


def replace_groups(stage, data):
    nodes = {n['name']: n for n in doc['nodes']}
    replacements = {}
    for node in stage['nodes']:
        original = nodes[node['name']]
        old = doc['meshes'][original['mesh']]['primitives'][0]
        new = stage['meshes'][node['mesh']]['primitives'][0]
        old_ext, new_ext = (p['extensions']['KHR_draco_mesh_compression'] for p in (old, new))
        assert old_ext['attributes'] == new_ext['attributes']
        # Some accessors are shared. Only the position bounds may change.
        for key in ('POSITION', 'NORMAL', 'indices'):
            before, after = accessor(doc, old, key), accessor(stage, new, key)
            if key == 'POSITION':
                before.update(min=after['min'], max=after['max'])
            assert before == after, (node['name'], key, before, after)
        view = stage['bufferViews'][new_ext['bufferView']]
        start = view.get('byteOffset', 0)
        replacements[old_ext['bufferView']] = data[start:start+view['byteLength']]
    out = bytearray()
    for i, view in enumerate(doc['bufferViews']):
        start = view.get('byteOffset', 0)
        payload = replacements.get(i, blob[start:start+view['byteLength']])
        view.update(byteOffset=len(out), byteLength=len(payload))
        out.extend(payload)
        out.extend(bytes(-len(out) % 4))
    return write_glb(doc, bytes(out))


with tempfile.TemporaryDirectory(prefix='gamma-stand-') as tmp:
    stage = Path(tmp)
    changed = orient_stand()
    save = '--save-source' in sys.argv and not scene.get('gamma_forward_v6')
    if save:
        scene['gamma_forward_v6'] = True
        bpy.ops.wm.save_as_mainfile(filepath=str(stage/source.name), copy=True, relative_remap=False)
    binary = replace_groups(*export_groups(changed, stage/'stand.glb'))
    manifest['assetRevision'] = hashlib.sha256(binary).hexdigest()[:16]
    if save:
        backup = source.parent / 'backups' / ('before-forward-' + source.name)
        backup.parent.mkdir(exist_ok=True)
        if backup.exists():
            raise FileExistsError(backup)
        shutil.copy2(source, backup)
        shutil.copyfile(stage/source.name, source)
    if '--web' in sys.argv:
        glb.write_bytes(binary)
        meta.write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    print('Forward gamma stand:', manifest['assetRevision'])
