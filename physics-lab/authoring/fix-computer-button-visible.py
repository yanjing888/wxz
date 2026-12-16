import bpy,os,json,datetime,math
from mathutils import Matrix,Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
sc=bpy.context.scene
kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
assert sc.get('computer_desktop_revision')=='R1'
backup=os.path.join(base,'authoring','backups','computer-position-'+kind+'-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup,copy=True)
sc.frame_set(1)
rig=next(o for o in sc.objects if o.get('interaction')=='computer')
button=next(o for o in sc.objects if o.name.startswith('电脑电源按钮'))
button.matrix_parent_inverse=Matrix.Identity(4);button.location=(0,0,0)
bpy.context.view_layer.update();button.dimensions=(.026,.006,.026)
def material(name,color):
 m=bpy.data.materials.new(name);m.use_nodes=True
 bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=.45;m.diffuse_color=(*color,1);return m
silver=material('电脑电源键_浅银',(.65,.73,.76));ink=material('电脑电源键_深蓝标识',(.025,.16,.20))
button.data=button.data.copy();button.data.materials.clear();button.data.materials.append(silver)
def parent(o,loc):
 o.parent=rig;o.matrix_parent_inverse=Matrix.Identity(4);o.location=loc;o['web_part']='computer'
def line(name,coords):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=.0008;cu.bevel_resolution=3
 sp=cu.splines.new('POLY');sp.points.add(len(coords)-1)
 for p,co in zip(sp.points,coords):p.co=(*co,1)
 o=bpy.data.objects.new(name,cu);sc.collection.objects.link(o);parent(o,(0,0,0));cu.materials.append(ink)
line('电脑电源符号_圆弧',[(.008*math.sin(t),-.0038,.008*math.cos(t)) for t in [math.radians(42+i*276/48) for i in range(49)]])
line('电脑电源符号_竖线',[(0,-.0038,.011),(0,-.0038,.001)])
cu=bpy.data.curves.new('电脑电源标识','FONT');cu.body='POWER';cu.size=.008;cu.align_x='CENTER';o=bpy.data.objects.new('电脑电源标识',cu);sc.collection.objects.link(o);parent(o,(0,-.004,-.024));o.rotation_euler=(math.pi/2,0,0);cu.materials.append(silver)
bpy.context.view_layer.update()
pts=[button.matrix_world@Vector(c) for c in button.bound_box];center=sum(pts,Vector())/8
assert (center-rig.matrix_world.translation).length<1e-5
front=next(o for o in sc.objects if o.name.startswith('主机前脸'));fp=[front.matrix_world@Vector(c) for c in front.bound_box]
assert min(p.x for p in fp)<center.x<max(p.x for p in fp)
assert min(p.z for p in fp)<center.z<max(p.z for p in fp)
assert center.y-.003<min(p.y for p in fp)
sc['computer_desktop_revision']='R2';sc['computer_button_position_verified']=True
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
print('BUTTON_POSITION_VERIFIED',kind,list(center))
