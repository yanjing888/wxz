"""Run in Blender against one V4 source. Preserve source and web backups."""
import bpy,os,json,datetime,shutil,hashlib,io,contextlib
from mathutils import Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
sc=bpy.context.scene
kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
assert bpy.data.filepath.endswith('_部件交互V4.blend')
assert not sc.get('computer_desktop_revision')
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
backup=os.path.join(base,'authoring','backups','computer-'+kind+'-'+stamp);os.makedirs(backup)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(backup,kind+'.blend'),copy=True)
dest=os.path.join(base,'assets','models')
for f in [kind+'.glb',kind+'.json']:shutil.copy2(os.path.join(dest,f),backup)
button=next(o for o in sc.objects if o.name.startswith('电脑电源按钮'))
rig=bpy.data.objects.new('电脑主机电源交互',None);sc.collection.objects.link(rig);rig.location=button.matrix_world.translation
rig['interaction']='computer';rig['gesture']='momentary-button';bpy.context.view_layer.update()
mw=button.matrix_world.copy();button.parent=rig;button.matrix_world=mw;button['web_part']='computer'
rest=rig.location.copy()
for frame,depth in [(1,0),(3,.002),(6,0)]:
 rig.location=rest+Vector((0,depth,0));rig.keyframe_insert(data_path='location',frame=frame)
sc['computer_on']=0.
for frame,value in [(1,0.),(6,0.),(12,1.)]:
 sc['computer_on']=value;sc.keyframe_insert(data_path='["computer_on"]',frame=frame)
screen=next(o for o in sc.objects if 'ThinkVision屏幕' in o.name)
screen.data=screen.data.copy();mat=bpy.data.materials.new('电脑桌面_'+kind);mat.use_nodes=True
nodes=mat.node_tree.nodes;bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
bs.inputs['Base Color'].default_value=(.002,.003,.004,1);bs.inputs['Roughness'].default_value=.5
tex=nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(os.path.join(dest,kind+'-desktop.png'),check_existing=True);tex.image.pack()
mat.node_tree.links.new(tex.outputs['Color'],bs.inputs['Emission Color'])
driver=bs.inputs['Emission Strength'].driver_add('default_value').driver;v=driver.variables.new();v.name='power';v.type='SINGLE_PROP';v.targets[0].id_type='SCENE';v.targets[0].id=sc;v.targets[0].data_path='["computer_on"]';driver.expression='power'
screen.data.materials.clear();screen.data.materials.append(mat)
pts=[screen.matrix_world@v.co for v in screen.data.vertices];xmin=min(p.x for p in pts);xmax=max(p.x for p in pts);zmin=min(p.z for p in pts);zmax=max(p.z for p in pts)
uv=screen.data.uv_layers.active or screen.data.uv_layers.new(name='Desktop')
for loop in screen.data.loops:
 p=screen.matrix_world@screen.data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=((p.x-xmin)/(xmax-xmin),(p.z-zmin)/(zmax-zmin))
manifest=json.loads(sc.get('web_rig_manifest','{}'));manifest['computer']={'gesture':'momentary-button','axis':[0,0,1],'pivot':list(rig.location),'animationFrames':[1,3,6],'desktopLightFrames':[6,12]};sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
sc['computer_desktop_revision']='R1';sc.frame_set(1)
version=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=version
old=json.load(open(os.path.join(dest,kind+'.json'),encoding='utf-8'))
code=open(os.path.join(base,'authoring','export-modern-blender.py'),encoding='utf-8').read().split("export_model(bpy.context.scene,'relativity')")[0]
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory(prefix='lab-export-') as stage:
    ns={};exec(code,ns);ns['OUT']=stage;ns['DIRECT_RIGS']={o['interaction']:o for o in sc.objects if o.type=='EMPTY' and o.get('interaction')};ns['DIRECT_DESCRIPTIONS']=manifest
    with contextlib.redirect_stdout(io.StringIO()):ns['export_model'](sc,kind)
    metadata=Path(stage, kind+'.json')
    new=json.loads(metadata.read_text(encoding='utf-8'))
    merged={**old,**new,'source':bpy.data.filepath,'probeX':old['probeX'],'computerDesktopRevision':'R1'}
    merged['assetRevision']=hashlib.sha256(Path(stage, kind+'.glb').read_bytes()).hexdigest()[:16]
    metadata.write_text(json.dumps(merged,ensure_ascii=False,indent=2),encoding='utf-8')
    for f in [kind+'.glb',kind+'.json']:shutil.copy2(os.path.join(stage,f),os.path.join(dest,f))
print('COMPUTER_DESKTOP_COMPLETE',kind,merged['assetRevision'],backup)
