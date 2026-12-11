import bpy,os,datetime,json,math
from mathutils import Matrix
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert 'γ射线' in bpy.data.filepath and sc.get('glove_model_revision')=='R1'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','gamma-before-gloves-r2-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
rig=next(o for o in sc.objects if o.get('interaction')=='gloves')
for o in list(rig.children):bpy.data.objects.remove(o,do_unlink=True)
rig.location=(.11,-.265,.012);bpy.context.view_layer.update()
mat=bpy.data.materials.get('防护手套_蓝色');bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(.13,.40,.57,1);mat.diffuse_color=(.13,.40,.57,1)
def blob(name,loc,scale,angle=0):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=loc);o=bpy.context.object;o.name=name;o.scale=scale;o.rotation_euler.z=angle;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return o
for side,x,mirror in [('左',-.052,-1),('右',.052,1)]:
 pieces=[blob('掌部',(0,0,.009),(.032,.044,.008)),blob('腕部',(0,-.038,.008),(.024,.025,.006))]
 # Fingers overlap the palm so the silhouette is one continuous glove.
 lengths=[.052,.064,.060,.044]
 for i,length in enumerate(lengths):
  fx=(-.023+i*.015)*mirror
  pieces.append(blob('手指',(fx,.022+length/2,.010),(.0077,length/2+.009,.0055),(-.045+i*.03)*mirror))
 pieces.append(blob('拇指',(.034*mirror,-.008,.009),(.012,.031,.006),-.65*mirror))
 bpy.ops.object.select_all(action='DESELECT')
 for o in pieces:o.select_set(True)
 bpy.context.view_layer.objects.active=pieces[0];bpy.ops.object.join();o=pieces[0];o.name=side+'手套_连续掌指'
 rem=o.modifiers.new('连续橡胶表面','REMESH');rem.mode='VOXEL';rem.voxel_size=.0012;rem.use_smooth_shade=True;bpy.ops.object.modifier_apply(modifier=rem.name)
 sm=o.modifiers.new('柔化掌指过渡','SMOOTH');sm.factor=.9;sm.iterations=4;bpy.ops.object.modifier_apply(modifier=sm.name)
 # Joined mesh origin was at the palm; position explicitly in the glove rig.
 o.parent=rig;o.matrix_parent_inverse=Matrix.Identity(4);o.location=(x,0,.009);o.rotation_euler.z=.07*mirror;o.scale=(1.12,1.12,1.12);o['web_part']='gloves';o.data.materials.clear();o.data.materials.append(mat)
 for p in o.data.polygons:p.use_smooth=True
 # Rolled open cuff with a visible oval opening rather than a separate palm pad.
 verts=[];faces=[];n=48
 for y,rx,rz in [(-.055,.025,.007),(-.060,.026,.0075),(-.060,.0225,.0045),(-.053,.0215,.004)]:
  for j in range(n):
   t=j*2*math.pi/n;verts.append((math.cos(t)*rx,y,math.sin(t)*rz))
 for row in range(3):
  for j in range(n):faces.append((row*n+j,row*n+(j+1)%n,(row+1)*n+(j+1)%n,(row+1)*n+j))
 me=bpy.data.meshes.new(side+'袖口');me.from_pydata(verts,[],faces);me.materials.append(mat);c=bpy.data.objects.new(side+'手套_卷边袖口',me);sc.collection.objects.link(c);c.parent=rig;c.location=(x,0,.009);c.rotation_euler.z=.07*mirror;c.scale=(1.12,1.12,1.12);c['web_part']='gloves'
 for p in me.polygons:p.use_smooth=True
manifest=json.loads(sc['web_rig_manifest']);manifest['gloves']['pivot']=list(rig.location);sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False);sc['glove_model_revision']='R2'
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
