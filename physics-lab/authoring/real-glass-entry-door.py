import bpy,os,math,json,datetime
from mathutils import Matrix
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;original=bpy.data.filepath;kind='gamma' if 'γ射线' in original else 'relativity'
assert not sc.get('glass_door_revision')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BASE,'authoring','backups',kind+'-before-glass-door-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True);sc.frame_set(1)
left=next(o for o in sc.objects if o.get('interaction')=='lab_door')
for o in list(left.children_recursive):o.hide_render=True;o.hide_set(True);o['web_exclude']=True
def mat(name,c,alpha=1,rough=.3,metal=0):
 m=bpy.data.materials.new('ROOM5_'+name);m.use_nodes=True;m.diffuse_color=(*c,alpha);bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*c,alpha);bs.inputs['Alpha'].default_value=alpha;bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal;bs.inputs['Specular IOR Level'].default_value=.45;return m
steel=mat('BrushedDoorSteel',(.34,.37,.39),rough=.25,metal=.65);glass=mat('透明门玻璃',(.58,.73,.75),alpha=.19,rough=.12);frost=mat('FrostedSafetyBand',(.77,.82,.81),alpha=.48,rough=.6);ink=mat('DoorLettering',(.12,.17,.17),rough=.75)
right=bpy.data.objects.new('ROOM5_RightDoorPivot',None);sc.collection.objects.link(right);right.location=(.78,-1.78,-.82);right['interaction']='lab_door_right';right['gesture']='hinged-door';bpy.context.view_layer.update()
def attach(o,parent,m):
 bpy.context.view_layer.update();w=o.matrix_world.copy();o.parent=parent;o.matrix_world=w;o.data.materials.append(m);o['web_part']=parent['interaction'];return o
def box(name,loc,dims,m,parent):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='ROOM5_'+name;o.dimensions=dims;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return attach(o,parent,m)
def tube(name,loc,radius,depth,m,parent,axis='Z'):
 bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=radius,depth=depth,location=loc);o=bpy.context.object;o.name='ROOM5_'+name
 if axis=='Y':o.rotation_euler.x=math.pi/2
 for p in o.data.polygons:p.use_smooth=True
 return attach(o,parent,m)
font=bpy.data.fonts.load(r'C:\Windows\Fonts\msyh.ttc')
for parent,cx,side in [(left,-.39,-1),(right,.39,1)]:
 box('TemperedGlass',(cx,-1.78,.34),(.746,.012,2.20),glass,parent)
 for x in [cx-.376,cx+.376]:box('SlimUpright',(x,-1.78,.34),(.023,.03,2.24),steel,parent)
 for z in [-.775,1.455]:box('SlimRail',(cx,-1.78,z),(.77,.033,.025 if z>0 else .04),steel,parent)
 # Glass edge and two narrow privacy/safety strips, keeping the view through.
 for z in [.30,.52]:box('FrostBand',(cx,-1.789,z),(.74,.002,.055),frost,parent)
 hx=side*.075
 for z in [.02,.40]:tube('HandleStandoff',(hx,-1.815,z),.010,.065,steel,parent,'Y')
 tube('PullHandle',(hx,-1.851,.21),.012,.42,steel,parent)
 for z in [-.50,.95]:box('DoorHinge',(side*.768,-1.775,z),(.032,.055,.09),steel,parent)
 c=bpy.data.curves.new('DoorLettering','FONT');c.font=font;c.body='物理实验室' if side<0 else '推  PUSH';c.align_x='CENTER';c.size=.061;c.extrude=.0001;o=bpy.data.objects.new('ROOM5_DoorLettering',c);sc.collection.objects.link(o);o.location=(cx,-1.793,.395);o.rotation_euler=(math.pi/2,0,0);attach(o,parent,ink)
 for frame,angle in [(1,0),(35,-95*side),(70,0)]:parent.rotation_euler.z=math.radians(angle);parent.keyframe_insert(data_path='rotation_euler',frame=frame)
manifest=json.loads(sc['web_rig_manifest']);manifest['lab_door']['openAngleDegrees']=95;manifest['lab_door_right']={'gesture':'hinged-door','pivot':list(right.location),'openAngleDegrees':-95};sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False);sc['glass_door_revision']='double-leaf-r1';sc.frame_set(1)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=original)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
print('DOUBLE_GLASS_DOOR_COMPLETE',kind)
