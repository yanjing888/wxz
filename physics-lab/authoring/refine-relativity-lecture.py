"""Run through Blender MCP against the relativity V4 source. Photo-based visible detail only."""
import bpy, bmesh, math, json, os
from mathutils import Matrix,Vector
s=bpy.context.scene
assert 'REL' in s.name and s.get('web_rig_manifest')
assert not s.get('web_rail_config'), 'This source is already refined; do not rebuild or move its probe again.'
root=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
probe=next(o for o in s.objects if o.name.startswith('探测器滑台'))
old_ruler=next(o for o in s.objects if o.name.startswith('钢直尺'))
center=old_ruler.matrix_world.translation.copy();rotation=old_ruler.matrix_world.to_quaternion().to_matrix().to_4x4()
T=Matrix.Translation(center)@rotation
zero=float(s['rel_zero_world'][0]);ref=35.0
def mat(name,color):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
 bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=1;bs.inputs['Metallic'].default_value=0;return m
steel=mat('照片标尺哑光钢',(.50,.53,.54));ink=mat('照片刻度深灰',(.035,.04,.045));red=mat('整十厘米暗红',(.42,.045,.035))
old_names=[o.name for o in s.objects if o.name.startswith(('钢直尺','毫米刻度','厘米读数','探测器标尺指针','指针锁紧螺钉'))]
for name in old_names:bpy.data.objects.remove(bpy.data.objects[name],do_unlink=True)
def tag(o,role='static',moving=False):
 o['web_role']=role;o['v_role']=role
 if moving:
  world=o.matrix_world.copy();o.parent=probe;o.matrix_world=world;o['web_part']='probe'
 return o
def mesh(name,verts,faces,material,transform=None,role='static',moving=False):
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free();me.materials.append(material);o=bpy.data.objects.new(name,me);s.collection.objects.link(o)
 if transform:o.matrix_world=transform
 return tag(o,role,moving)
def cube(name,size,matrix,material,role='static',moving=False):
 x,y,z=[v/2 for v in size];verts=[(-x,-y,-z),(-x,-y,z),(-x,y,-z),(-x,y,z),(x,-y,-z),(x,-y,z),(x,y,-z),(x,y,z)]
 return mesh(name,verts,[(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3),(0,2,3,1),(4,5,7,6)],material,matrix,role,moving)
cube('钢直尺_双边刻度',( .470,.026,.001),T,steel,'scale')
verts=[];faces=[]
for divisions,upper in [(940,True),(470,False)]:
 for i in range(divisions+1):
  cm=i*(.05 if upper else .1);x=zero+cm*.01-center.x
  major=abs(cm-round(cm))<1e-8;mid=abs(cm*2-round(cm*2))<1e-8
  length=.0052 if major else .0035 if mid else .002
  edge=.013 if upper else -.013;end=edge-length if upper else edge+length;n=len(verts)
  verts.extend([(x-.00004,edge,.00065),(x+.00004,edge,.00065),(x+.00004,end,.00065),(x-.00004,end,.00065)]);faces.append((n,n+1,n+2,n+3))
mesh('毫米刻度_上半毫米下毫米',verts,faces,ink,T,'scale')
for i in range(1,48):
 cu=bpy.data.curves.new('厘米读数','FONT');cu.body=str(i);cu.size=.0053;cu.align_x='CENTER';cu.align_y='CENTER';cu.materials.append(red if i%10==0 else ink)
 ob=bpy.data.objects.new('厘米读数_'+str(i),cu);s.collection.objects.link(ob);ob.matrix_world=T@Matrix.Translation((zero+i*.01-center.x,-.0004,.00072));tag(ob,'scale')
# Long steel pointer with a real rounded slot and two screw heads, as visible in the supplied close-up.
px=probe.matrix_world.translation.x;u=Vector((1,0,0));v=Vector((0,1,.224)).normalized();normal=u.cross(v)
P=Matrix(((u.x,v.x,normal.x,px),(u.y,v.y,normal.y,-.040),(u.z,v.z,normal.z,.184),(0,0,0,1)))
strap=cube('探测器指针_长槽钢片',(.016,.112,.0012),P@Matrix.Translation((0,.056,0)),steel)
def boolean_cut(cutter):
 bpy.context.view_layer.objects.active=strap;mod=strap.modifiers.new('真实长槽开孔','BOOLEAN');mod.operation='DIFFERENCE';mod.object=cutter
 bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cutter,do_unlink=True)
boolean_cut(cube('临时指针槽刀具',(.0032,.046,.008),P@Matrix.Translation((0,.069,0)),ink))
for t in [.046,.092]:
 bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.0016,depth=.008);c=bpy.context.object;c.matrix_world=P@Matrix.Translation((0,t,0));boolean_cut(c)
tag(strap,'probe',True)
tip=T@Vector((px-center.x,.002,.0015));base1=P@Vector((-.011,.108,0));base2=P@Vector((.011,.108,0))
head=mesh('探测器指针_三角读数尖',[tuple(base1),tuple(base2),tuple(tip)],[(0,1,2)],steel,role='probe',moving=True);head.modifiers.new('钢片厚度','SOLIDIFY').thickness=.001
for i,t in enumerate([.012,.029]):
 bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.0024,depth=.0015);o=bpy.context.object;o.name='指针锁紧螺钉_'+str(i);o.matrix_world=P@Matrix.Translation((0,t,.0011));o.data.materials.append(steel);tag(o,'probe',True)
 for axis in [0,1]:cube('指针螺钉十字槽',(.0033,.00035,.00008) if not axis else (.00035,.0033,.00008),P@Matrix.Translation((0,t,.00188)),ink,'probe',True)
# Visible seams and fasteners around the vacuum-window frame; no invented concealed magnet structure.
frame=next(o for o in s.objects if o.name.startswith('真空盒前狭窗框'));ivory=frame.data.materials[0]
for dx in [-.171,-.085,.085,.171]:
 for z in [.140,.188]:
  bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.0016,depth=.0015);o=bpy.context.object;o.name='真空狭窗框固定螺钉';o.location=(center.x+dx,.122,z);o.rotation_euler.x=math.pi/2;o.data.materials.append(steel);tag(o)
cube('真空狭窗框上接缝',(.360,.0005,.00065),Matrix.Translation((center.x,.1225,.194)),ink)
cube('真空狭窗框下接缝',(.360,.0005,.00065),Matrix.Translation((center.x,.1225,.134)),ink)
# Photo 3 shows the pointer near 35 cm. Keep the ruler origin and physical centimeter scale exact.
probe.location.x+=zero+ref*.01-probe.matrix_world.translation.x
bpy.context.view_layer.update()
descriptions=json.loads(s['web_rig_manifest']);p=probe.matrix_world.translation;descriptions['probe']['pivot']=[p.x,p.z,-p.y];s['web_rig_manifest']=json.dumps(descriptions,ensure_ascii=False)
rail={'min':5,'max':42,'rulerMin':0,'rulerMax':47,'reference':35,'step':.05,'zeroWorldX':zero,'worldPerCM':.01,'origin':'照片标尺0–47cm；5–42cm行程由模型轴承座与夹具间隙确定，非实测机械极限'}
s['web_rail_config']=json.dumps(rail,ensure_ascii=False)
s['detail_reference']='2b8beef109eae61a3002dac95e5d3b03_origin(1).jpg and multi-angle photos; visible ruler/pointer/window-frame details only'
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath,compress=True)
print(json.dumps({'removed_old_detail_objects':len(old_names),'reference':ref,'pointer_x':probe.matrix_world.translation.x,'ruler_zero_x':zero,'reading':(probe.matrix_world.translation.x-zero)/.01,'rail':rail},ensure_ascii=False))
