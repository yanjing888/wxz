import bpy,os,datetime,math,json
from mathutils import Matrix,Vector,Euler
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity';original=bpy.data.filepath
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups',kind+'-before-entry-facade-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True);sc.frame_set(1);bpy.context.view_layer.update()
o=sc.objects['ROOM4_DoorLabel'];o.matrix_world=Matrix.Translation(Vector((0,-1.81,.36)))@Euler((math.pi/2,0,0)).to_matrix().to_4x4()
mat=next(m for m in bpy.data.materials if m.name.startswith('ROOM4_WarmIvory'))
for name,loc,dims in [('EntryWallLeft',(-2.32,-1.78,.815),(2.96,.08,3.27)),('EntryWallRight',(2.32,-1.78,.815),(2.96,.08,3.27)),('EntryWallTop',(0,-1.78,2.025),(1.68,.08,.85))]:
 o=bpy.data.objects.get('ROOM4_'+name)
 if not o:bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='ROOM4_'+name
 o.dimensions=dims;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat);o['web_role']='lab_entry_frame'
for m in bpy.data.materials:
 if m.name.startswith('ROOM4_入口透明玻璃'):
  m.diffuse_color=(*m.diffuse_color[:3],.14);bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Alpha'].default_value=.14
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=original)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
