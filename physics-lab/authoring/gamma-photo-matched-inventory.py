import bpy,os,json,datetime,shutil
from mathutils import Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert 'γ射线吸收_部件交互V4.blend' in bpy.data.filepath
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','gamma-before-four-materials-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
manifest=json.loads(sc['web_rig_manifest']);rigs={o.get('interaction'):o for o in sc.objects if o.type=='EMPTY' and o.get('interaction')}
for m in ['Al','Pb']:
 for i in range(7,10):
  role=f'plate_{m}_{i:02d}';r=rigs.get(role)
  if r:
   del r['interaction'];r['retired_interaction']=role;r.hide_render=True;r.hide_set(True)
   for child in r.children:child['web_exclude']=True;child.hide_render=True;child.hide_set(True)
  manifest.pop(role,None)
 for i in range(7):
  r=rigs[f'plate_{m}_{i:02d}'];t=.00954 if m=='Al' else .00168;r.location.z=.002+(7-i-.5)*t;manifest[f'plate_{m}_{i:02d}']['pivot']=list(r.location)
fe=[2.455,2.475,2.455,2.48,2.455,2.495,2.495,2.495,2.475,2.49];mat=bpy.data.materials.new('钢片_拉丝灰');mat.use_nodes=True;bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(.30,.32,.33,1);mat.diffuse_color=(.30,.32,.33,1);bs.inputs['Roughness'].default_value=.58
for i,t in enumerate(fe):
 role=f'plate_Fe_{i:02d}';template=rigs['plate_Pb_00'];r=template.copy();r.name='WEB_'+role;sc.collection.objects.link(r);r['interaction']=role;r['gesture']='carry';r.location=(-.71+(.0005 if i%2 else 0),-.145,.002+sum(fe[i+1:])*.001+t*.0005)
 for child in template.children:
  o=child.copy();o.data=child.data.copy();o.name=f'库存片_Fe_{i:02d}';sc.collection.objects.link(o);o.parent=r;o.scale.z*=t/1.68;o['web_part']=role;o['v_role']=role;o['web_role']=role;o.data.materials.clear();o.data.materials.append(mat)
 manifest[role]={'gesture':'carry','pivot':list(r.location),'axis':[0,0,1]}
label=next((o for o in sc.objects if o.type=='FONT' and o.data.body.strip()=='Al' and not o.hide_render),None)
if label:
 o=label.copy();o.data=label.data.copy();sc.collection.objects.link(o);o.name='钢片组标识_Fe';o.data.body='Fe';o.location.x+=-.71-(-.62)
# Reload the clean typeset paper with steel as the first group.
paper=bpy.data.objects['桌面_电子材料参数表'];img=bpy.data.images.load(os.path.join(base,'assets','reference','material-geometry-clean.png'),check_existing=False);img.pack()
for m in paper.data.materials:
 for n in m.node_tree.nodes:
  if n.type=='TEX_IMAGE':n.image=img
sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False);sc['sample_count_revision']='photo-matched-Fe10-Al7-Pb7-Cu10'
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
p=os.path.join(base,'assets','models','gamma.json');meta=json.load(open(p,encoding='utf-8'));meta['sampleThickness'].update(Fe=fe,Al=[9.54]*7,Pb=[1.68]*7);meta['sampleCounts']={'Fe':10,'Al':7,'Pb':7,'Cu':10};meta['materialOrder']=['Fe','Al','Pb','Cu'];meta.pop('sampleExtensionBasis',None);meta['ironReference']='Pure Fe approximation: https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z26.html; steel composition unknown';json.dump(meta,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
