"""Append the Blender preparation collection to a single-buffer V5 GLB.
The base GLB contains tuned web poses and compressed meshes. Only node references
change in its original scene. Preserve the original buffer views verbatim.
"""
import json
import struct
import hashlib


def read_glb(file):
    data = file.read_bytes()
    magic, version, length, n, tag = struct.unpack_from('<4sIII4s', data)
    assert (magic, version, length, tag) == (b'glTF', 2, len(data), b'JSON')
    doc = json.loads(data[20:20+n])
    assert len(doc['buffers']) == len(doc['scenes']) == 1
    return doc, data[28+n:]


def write_glb(doc, data):
    doc['buffers'][0]['byteLength'] = len(data)
    payload = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode('utf8')
    payload += b' ' * (-len(payload) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(payload)+len(data), len(payload), b'JSON')
            + payload + struct.pack('<I4s', len(data), b'BIN\0') + data)


def merge(backup, stage, folder, kind, rigs):
    glb, meta = kind+'.glb', kind+'.json'
    base, blob = read_glb(backup/glb)
    extra, more = read_glb(stage/glb)
    manifest = json.loads((backup/meta).read_text(encoding='utf8'))
    assert not set(extra).intersection({'textures','animations','skins','images','cameras'})
    nodes = base['nodes']
    roots = base['scenes'][0]['nodes']
    if kind == 'gamma':
        # Retire the desktop pair. Both models now use the locker meshes.
        keep = {i:n for i,n in enumerate(nodes) if n.get('extras',{}).get('interaction')!='gloves'}
        remap = {i:j for j,i in enumerate(keep)}
        roots[:] = [remap[i] for i in roots if i in remap]
        nodes[:] = keep.values()
        for n in nodes:
            if 'children' in n:
                n['children'] = [remap[i] for i in n['children']]
        manifest['rigs'].pop('gloves', None)
    for v in extra['bufferViews']:
        v['byteOffset'] = v.get('byteOffset', 0) + len(blob)
    for a in extra['accessors']:
        if 'bufferView' in a:
            a['bufferView'] += len(base['bufferViews'])
    for m in extra['meshes']:
        for p in m['primitives']:
            for k in p['attributes']:
                p['attributes'][k] += len(base['accessors'])
            if 'indices' in p:
                p['indices'] += len(base['accessors'])
            p['material'] += len(base['materials'])
            draco = p.get('extensions',{}).get('KHR_draco_mesh_compression')
            if draco:
                draco['bufferView'] += len(base['bufferViews'])
    roles = set()
    for n in extra['nodes']:
        if 'children' in n:
            n['children'] = [i+len(nodes) for i in n['children']]
        if 'mesh' in n:
            n['mesh'] += len(base['meshes'])
            roles.add(n['extras']['interaction'])
    assert set(rigs) <= roles and 'dose-sheet' in roles
    for i in extra['scenes'][0]['nodes']:
        if extra['nodes'][i]['extras']['interaction']=='cover-grip':
            hinge = next(n for n in nodes if n['name']=='PART_cover')
            hinge['children'].append(i+len(nodes))
        else:
            roots.append(i+len(nodes))
    for k in ['nodes','meshes','materials','accessors','bufferViews']:
        base[k].extend(extra[k])
    for k in ['extensionsUsed','extensionsRequired']:
        base[k] = sorted(set(base.get(k, []) + extra.get(k, [])))
    binary = write_glb(base, blob+more)
    manifest['assetRevision'] = hashlib.sha256(binary).hexdigest()[:16]
    manifest['roles'] = sorted((set(manifest['roles'])-{'gloves'}) | roles)
    manifest['rigs'].update(rigs)
    manifest['objects'] = sum('mesh' in n for n in nodes)
    manifest['triangles'] = sum(base['accessors'][p['indices']]['count']//3 for n in nodes
                                if 'mesh' in n for p in base['meshes'][n['mesh']]['primitives'])
    manifest['roomEnvironment']['preparation'] = 'Blender V6'
    (folder/glb).write_bytes(binary)
    (folder/meta).write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n',encoding='utf8')
