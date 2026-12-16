"""Run in Blender background with the relativity V6 file loaded.
Only the two pointer meshes are re-exported. Preserve the compressed room,
the grouped chrome fasteners, the slide pivot, and the original camera poses.
"""
from pathlib import Path
import bmesh
import bpy
import hashlib
import json
import shutil
import struct
import sys
import tempfile
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from merge_preparation import read_glb, write_glb

scene = bpy.context.scene
source = Path(bpy.data.filepath)
assert source.name == '相对论效应_部件交互V6.blend' and scene.get('preparation_v6')
assert not scene.get('ruler_index_v6'), 'Pointer already registered'
web = HERE.parent / 'relativity' / 'assets' / 'models'
glb, meta = web / 'relativity.glb', web / 'relativity.json'
doc, blob = read_glb(glb)
manifest = json.loads(meta.read_text(encoding='utf8'))
assert hashlib.sha256(glb.read_bytes()).hexdigest()[:16] == manifest['assetRevision']
slide = next(o for o in scene.objects if o.type == 'EMPTY' and o.get('interaction') == 'probe')
metal = next(o for o in slide.children if o.name.startswith('探测器标尺指针'))
paint = next(o for o in slide.children if o.name == 'V5_游标红色基准线')
assert len(metal.data.vertices) == 20 and len(paint.data.vertices) == 7
rail = manifest['ruler']
axis = rail['zeroWorldX'] + rail['reference'] * rail['worldPerCM']
assert abs(slide.matrix_world.translation.x - axis) < 1e-6


def local(obj, point):
    x, y, z = slide.matrix_world.inverted() @ (obj.matrix_world @ point)
    return (x, z, -y)


def surface(obj, y, z, offset=0):
    return obj.matrix_world.inverted() @ Vector((axis + offset, y, z))


# Fold the upper and lower metal faces along their matching shoulders.
# The moulded arrow and thin stripe share an axis just clear of the sloped ticks.
original = [Vector(local(metal, v.co)) for v in metal.data.vertices]
bm = bmesh.new()
bm.from_mesh(metal.data)
bm.verts.ensure_lookup_table()
for a, b in [(2, 4), (7, 9)]:
    bmesh.ops.connect_verts(bm, verts=[bm.verts[a], bm.verts[b]])
bm.verts[3].co = surface(metal, .08470, .20550)
bm.verts[8].co = surface(metal, .08400, .20480)
bm.to_mesh(metal.data)
bm.clear()
bm.from_mesh(paint.data)
bm.verts.ensure_lookup_table()
bm.verts[4].co = surface(paint, .08465, .20582)
bm.faces.new([bm.verts.new(surface(paint, y, z, x)) for x, y, z in [
    (-.00032, .08465, .20582), (.00032, .08465, .20582),
    (.00032, .09130, .21366), (-.00032, .09130, .21366)]])
bm.to_mesh(paint.data)
bm.free()
scene['ruler_index_v6'] = '贴尺读数线与滑台中心同轴'
bpy.context.view_layer.update()

# The two pointer primitives in this GLB use independent, uncompressed buffers.
# Replace only faces matching the old Blender part, preserving the other hardware.
updates = {}


def export_part(obj, name):
    node = next(n for n in doc['nodes'] if n['name'] == name)
    prim = doc['meshes'][node['mesh']]['primitives'][0]
    assert 'extensions' not in prim and set(prim['attributes']) == {'POSITION', 'NORMAL'}
    ids = [prim['attributes']['POSITION'], prim['attributes']['NORMAL'], prim['indices']]
    accessors = [doc['accessors'][i] for i in ids]
    views = [doc['bufferViews'][a['bufferView']] for a in accessors]
    assert all(not a.get('byteOffset') and not v.get('byteStride') for a, v in zip(accessors, views))
    formats = ('<fff', '<fff', '<HHH')
    pos, normals, faces = [list(struct.iter_unpack(fmt, blob[v['byteOffset']:v['byteOffset']+v['byteLength']]))
                           for fmt, v in zip(formats, views)]
    if obj == metal:
        old = {i for i, p in enumerate(pos) if any((Vector(p)-v).length < 2e-6 for v in original)}
        kept = [f for f in faces if not old.intersection(f)]
        assert len(faces)-len(kept) == 40 and all(not old.intersection(f) or old.issuperset(f) for f in faces)
        ids = [i for i in range(len(pos)) if i not in old]
        remap = {i: j for j, i in enumerate(ids)}
        pos, normals = [pos[i] for i in ids], [normals[i] for i in ids]
        faces = [tuple(remap[i] for i in f) for f in kept]
    else:
        assert len(faces) == 5
        pos, normals, faces = [], [], []
    obj.data.update()
    obj.data.calc_loop_triangles()
    for triangle in obj.data.loop_triangles:
        points = [Vector(local(obj, obj.data.vertices[i].co)) for i in triangle.vertices]
        a, b, c = points
        normal = (b-a).cross(c-a).normalized()
        faces.append(tuple(range(len(pos), len(pos)+3)))
        pos.extend(points)
        normals.extend([normal]*3)
    for i, (a, v, fmt, rows) in enumerate(zip(accessors, views, formats, [pos, normals, faces])):
        assert a['componentType'] == (5123 if i == 2 else 5126)
        a['count'] = len(rows) * (3 if i == 2 else 1)
        for key, reduce in [('min', min), ('max', max)]:
            if key in a:
                a[key] = [reduce(map(reduce, rows))] if i == 2 else list(map(reduce, zip(*rows)))
        updates[a['bufferView']] = b''.join(struct.pack(fmt, *row) for row in rows)


export_part(metal, 'probe_V5_镀铬指针')
export_part(paint, 'probe_V5_指示红')
out = bytearray()
for i, view in enumerate(doc['bufferViews']):
    start = view.get('byteOffset', 0)
    data = updates.get(i, blob[start:start+view['byteLength']])
    view.update(byteOffset=len(out), byteLength=len(data))
    out.extend(data)
    out.extend(bytes(-len(data) % 4))
binary = write_glb(doc, bytes(out))
manifest['assetRevision'] = hashlib.sha256(binary).hexdigest()[:16]
manifest['probeX'] = rail['reference']
manifest['coverPolicy'] = 'Open lid required to install or remove a source and adjust the slide. Lid motion alone does not alter acquisition.'
manifest['triangles'] = sum(doc['accessors'][p['indices']]['count']//3 for n in doc['nodes']
                            if 'mesh' in n for p in doc['meshes'][n['mesh']]['primitives'])
with tempfile.TemporaryDirectory(prefix='lab-v6-ruler-') as td:
    stage = Path(td)
    (stage/glb.name).write_bytes(binary)
    (stage/meta.name).write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    assert read_glb(stage/glb.name)[0] == doc
    bpy.ops.wm.save_as_mainfile(filepath=str(stage/source.name), copy=True, relative_remap=False)
    if '--apply' in sys.argv:
        backup = HERE / 'backups' / ('relativity-v6-before-ruler-' + manifest['assetRevision'])
        backup.mkdir(exist_ok=False)
        for file in (source, glb, meta):
            shutil.copy2(file, backup/file.name)
        for file in (source, glb, meta):
            shutil.copyfile(stage/file.name, file)
        print('Saved', source, manifest['assetRevision'])
    else:
        print('Validated', manifest['assetRevision'])
