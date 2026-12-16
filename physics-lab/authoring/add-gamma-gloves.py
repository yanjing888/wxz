import bpy,os,datetime,json,math
from mathutils import Matrix
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert 'γ射线' in bpy.data.filepath and not sc.get('glove_model_revision')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','gamma-before-gloves-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
rig=bpy.data.objects.new('防护手套_交互',None);sc.collection.objects.link(rig);rig.location=(-.84,-.12,.012);rig['interaction']='gloves';rig['gesture']='click-to-wear';bpy.context.view_layer.update()
mat=bpy.data.materials.new('防护手套_蓝色');mat.use_nodes=True;bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(.12,.43,.63,1);bs.inputs['Roughness'].default_value=.85;mat.diffuse_color=(.12,.43,.63,1)
def piece(name,loc,scale):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8);o=bpy.context.object;o.name=name;o.parent=rig;o.matrix_parent_inverse=Matrix.Identity(4);o.location=loc;o.scale=scale;o['web_part']='gloves';o.data.materials.append(mat)
 for p in o.data.polygons:p.use_smooth=True
for hand,x in [('左',-.036),('右',.036)]:
 piece(hand+'手套_掌心',(x,0,.006),(.025,.029,.005))
 piece(hand+'手套_腕口',(x,-.030,.005),(.024,.014,.004))
 for i,length in enumerate([.033,.043,.046,.037]):piece(hand+'手套_手指'+str(i),(x-.018+i*.012,.024+length/2,.006),(.0057,length/2+.006,.0045))
 thumbx=x+(-.030 if hand=='左' else .030);piece(hand+'手套_拇指',(thumbx,.005,.006),(.010,.024,.0045))
manifest=json.loads(sc['web_rig_manifest']);manifest['gloves']={'gesture':'click-to-wear','pivot':list(rig.location)};sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False);sc['glove_model_revision']='R1'
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
