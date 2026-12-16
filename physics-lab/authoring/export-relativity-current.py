"""Export the currently open relativity V4 only. Execute via Blender MCP."""
import bpy,json,os,io,contextlib,shutil,datetime,hashlib
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
sc=bpy.context.scene
dest=os.path.join(base,'assets','models')
backup=os.path.join(base,'authoring','backups','rel-web-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S'));os.makedirs(backup)
for f in ['relativity.glb','relativity.json']:shutil.copy2(os.path.join(dest,f),backup)
old=json.load(open(os.path.join(dest,'relativity.json'),encoding='utf-8'))
# The legacy script footer loads an obsolete gamma file. Never execute it.
code=open(os.path.join(base,'authoring','export-modern-blender.py'),encoding='utf-8').read().split("export_model(bpy.context.scene,'relativity')")[0]
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory(prefix='lab-export-') as stage:
    ns={};exec(code,ns);ns['OUT']=stage
    ns['DIRECT_RIGS']={o['interaction']:o for o in sc.objects if o.type=='EMPTY' and o.get('interaction')}
    ns['DIRECT_DESCRIPTIONS']=json.loads(sc['web_rig_manifest'])
    with contextlib.redirect_stdout(io.StringIO()):ns['export_model'](sc,'relativity')
    metadata=Path(stage, 'relativity.json')
    new=json.loads(metadata.read_text(encoding='utf-8'))
    merged={**old,**new};merged['probeX']=old['probeX'];merged['source']=bpy.data.filepath
    for prop,key in [('mount_alignment','mountAlignment'),('housing_detail_r8','housingDetail'),('registration_r9','registration'),('base_alignment_r10','baseAlignment'),('photo_layout_r14','photoLayout')]:
     if sc.get(prop):merged[key]=json.loads(sc[prop])
    if sc.get('web_rail_config'):merged['ruler']=json.loads(sc['web_rail_config'])
    merged['coverPolicy']='interactive safety demonstration; opening stops acquisition, closes virtual source and invalidates spectrum; close and recheck before restart'
    merged['assetRevision']=hashlib.sha256(Path(stage, 'relativity.glb').read_bytes()).hexdigest()[:16]
    metadata.write_text(json.dumps(merged,ensure_ascii=False,indent=2),encoding='utf-8')
    for f in ['relativity.glb','relativity.json']:shutil.copy2(os.path.join(stage,f),os.path.join(dest,f))
print('Relativity exported:',os.path.getsize(os.path.join(dest,'relativity.glb')),'bytes; current scene retained:',bpy.context.scene.name)
