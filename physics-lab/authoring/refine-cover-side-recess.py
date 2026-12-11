import bpy,os,json,datetime
from mathutils import Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend') and not sc.get('cover_side_recess_revision')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','relativity-before-cover-recess-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
sc.frame_set(1);cover=next(o for o in sc.objects if o.get('interaction')=='cover')
rearY=.255;lipZ=.234
for name in ['R5_防护罩后立面','R5_防护罩平顶']:
 o=bpy.data.objects[name];mw=o.matrix_world.copy();inv=mw.inverted()
 for v in o.data.vertices:
  p=mw@v.co
  if p.y>.29:p.y-=.045
  if name.endswith('后立面') and p.z<.24:p.z=lipZ
  v.co=inv@p
 o.data.update()
# Deep front section shields the slide; the rear part is only a short upper cap.
profile=[(-.255,.018),(-.255,.075),(-.14,.263),(rearY,.263),(rearY,lipZ),(.115,lipZ),(.115,.018)]
for name,x0,x1 in [('R5_防护罩左侧五边板',.023,.028),('R5_防护罩右侧五边板',.612,.617)]:
 o=bpy.data.objects[name];inv=o.matrix_world.inverted();verts=[tuple(inv@Vector((x,y,z))) for x in [x0,x1] for y,z in profile];n=len(profile)
 faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 mat=o.data.materials[0];me=bpy.data.meshes.new(name+'_后部让空');me.from_pydata(verts,[],faces);me.materials.append(mat);o.data=me
for name,x in [('R5_罩体左折边',.028),('R5_罩体右折边',.612)]:
 o=bpy.data.objects[name];inv=o.matrix_world.inverted();o.data.splines.clear();sp=o.data.splines.new('POLY');sp.points.add(len(profile)-1);sp.use_cyclic_u=True
 for p,(y,z) in zip(sp.points,profile):p.co=(*(inv@Vector((x,y,z))),1)
for name,z in [('R5_罩体横接缝.003',.263),('R5_罩体横接缝.004',lipZ)]:
 o=bpy.data.objects[name];inv=o.matrix_world.inverted();o.data.splines.clear();sp=o.data.splines.new('POLY');sp.points.add(1)
 for p,x in zip(sp.points,[.028,.612]):p.co=(*(inv@Vector((x,rearY,z))),1)
bpy.context.view_layer.update()
worlds={o:o.matrix_world.copy() for o in cover.children};mw=cover.matrix_world.copy();mw.translation.y=rearY;mw.translation.z=lipZ;cover.matrix_world=mw;bpy.context.view_layer.update()
for o,w in worlds.items():o.matrix_world=w
bpy.context.view_layer.update()
manifest=json.loads(sc['web_rig_manifest']);manifest['cover'].update(pivot=list(cover.matrix_world.translation),rearPanelBottom=lipZ,rearPanelTop=.263,rearEdgeInsetEstimateMm=30,hingeBasis='inset upper rear lip; geometry inferred from supplied photos, not measured hinge');sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
proof={'rearEdgeWorldY':rearY,'deviceRearWorldY':.285,'rearInsetMm':30,'rearLipWorldZ':[lipZ,.263],'sideProfileWorldYZ':profile,'basis':'estimated from supplied side/rear photos; not measured dimensions'}
sc['cover_side_recess_revision']=json.dumps(proof,ensure_ascii=False)
json.dump(proof,open(os.path.join(base,'verification','relativity-cover-side-recess.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-relativity-current.py'),encoding='utf-8').read())
print(json.dumps(proof,ensure_ascii=False))
