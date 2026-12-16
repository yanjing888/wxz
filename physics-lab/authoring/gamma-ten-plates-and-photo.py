import bpy,os,json,datetime,shutil
from mathutils import Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert 'γ射线吸收_部件交互V4.blend' in bpy.data.filepath
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S');bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','gamma-before-ten-plates-'+stamp+'.blend'),copy=True)
for f in ['gamma.glb','gamma.json']:shutil.copy2(os.path.join(base,'assets','models',f),os.path.join(base,'authoring','backups','ten-plates-'+stamp+'-'+f))
manifest=json.loads(sc['web_rig_manifest']);rigs={o.get('interaction'):o for o in sc.objects if o.type=='EMPTY' and o.get('interaction')}
for m,thick in [('Al',.00954),('Pb',.00168)]:
 for i in range(7,10):
  role='plate_'+m+'_'+str(i).zfill(2)
  if role in rigs:continue
  template=rigs['plate_'+m+'_06'];r=template.copy();r.name='WEB_'+role;sc.collection.objects.link(r);r['interaction']=role;r['gesture']='carry';r.location=template.location.copy();rigs[role]=r
  for child in template.children:
   o=child.copy();o.data=child.data.copy();o.name='库存片_'+m+'_'+str(i).zfill(2)+'_新增教学片';sc.collection.objects.link(o);o.parent=r;o['web_part']=role;o['v_role']=role;o['web_role']=role
  manifest[role]=dict(manifest['plate_'+m+'_06']);manifest[role]['teachingExtension']=True
 for i in range(10):
  role='plate_'+m+'_'+str(i).zfill(2);r=rigs[role];r.location.z=.002+(10-i-.5)*thick;manifest[role]['pivot']=list(r.location)
# Replace electronic placeholder with the supplied photographic sheet; retain its mesh interaction.
paper=bpy.data.objects['桌面_电子材料参数表'];
for o in sc.objects:
 if o!=paper and (o.get('web_role')=='material_sheet' or o.get('v_role')=='material_sheet' or o.get('web_part')=='material_sheet'):o.hide_render=True;o.hide_set(True)
mat=bpy.data.materials.new('新样品几何参数_清晰重排表格');mat.use_nodes=True;bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Roughness'].default_value=.88
tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(os.path.join(base,'assets','reference','material-geometry-clean.png'),check_existing=True);tex.image.pack();mat.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color']);paper.data=paper.data.copy();paper.data.materials.clear();paper.data.materials.append(mat)
pts=[v.co for v in paper.data.vertices];lo=Vector(tuple(min(p[i] for p in pts) for i in range(3)));hi=Vector(tuple(max(p[i] for p in pts) for i in range(3)))
uv=paper.data.uv_layers.active or paper.data.uv_layers.new(name='Photo')
for loop in paper.data.loops:
 p=paper.data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=((p.x-lo.x)/(hi.x-lo.x),(p.y-lo.y)/(hi.y-lo.y))
paper['web_preserve_texture']=True;paper.hide_render=False;paper.hide_set(False)
sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False);sc['sample_count_revision']='ten-per-material';sc['sample_paper_revision']='user-photo-20261211'
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
p=os.path.join(base,'assets','models','gamma.json');meta=json.load(open(p,encoding='utf-8'));meta['sampleThickness']['Al']=[9.54]*10;meta['sampleThickness']['Pb']=[1.68]*10;meta['sampleCounts']={'Al':10,'Cu':10,'Pb':10};meta['sampleExtensionBasis']='Al/Pb 8–10 are teaching representatives, absent from original photo';meta['materialSheetRevision']='clean-transcription-20261211';json.dump(meta,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('TEN_PLATES_AND_PHOTO_COMPLETE')
