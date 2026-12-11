"""Photo-based housing correction; run once through Blender MCP on R7 V4."""
import bpy,bmesh,math,json,os,datetime
from mathutils import Vector
sc=bpy.context.scene
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
assert json.loads(sc['mount_alignment'])['revision']=='R7'
assert not sc.get('housing_detail_r8'),'Already applied'
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','relativity-before-housing-r8-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
cream=bpy.data.objects['磁轭上盖.001'].data.materials[0]
metal=bpy.data.materials['R5_压板拉丝金属']
def tag(o,m):o.data.materials.append(m);o['web_part']='static';return o
def box(name,loc,dim,m=cream,bevel=.00045):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='R8_'+name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);tag(o,m)
 if bevel:b=o.modifiers.new('细倒角','BEVEL');b.width=bevel;b.segments=2
 return o
def prism(name,poly,xa,xb):
 n=len(poly);vs=[(x,y,z) for x in [xa,xb] for y,z in poly];fs=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new('R8_'+name,me);sc.collection.objects.link(o);return tag(o,cream)
# Upper housing remains full-width, lower supports step in 70mm at each end.
for name in ['磁轭底层.001','磁轭端壁.002','磁轭端壁.003']:
 o=bpy.data.objects[name];o.hide_render=True;o.hide_set(True);o['superseded_by']='R8 stepped lower housing'
box('内收底层',(-.46,.20,.074),(.355,.170,.012))
for side,x in [('左',-.6985),('右',-.2215)]:box(side+'上端壁',(x,.20,.174),(.018,.170,.103))
for side,x in [('左',-.6285),('右',-.2915)]:box(side+'内收支承',(x,.20,.082),(.018,.170,.083))
# A continuous wedge backs the ruler in its existing 50-degree plane.
# Keep every tick and the moving pointer unchanged in world coordinates.
ruler=bpy.data.objects['钢直尺.001'];T=ruler.matrix_world
lo=T@Vector((0,-.014,-.00051));hi=T@Vector((0,.014,-.00051))
fascia=prism('标尺贴合安装斜面',[(lo.y,lo.z),(hi.y,hi.z),(.115,.2315),(.145,.2315),(.145,.195),(.115,.195)],-.7075,-.2125)
box('尺下连续承托边',(-.46,.112,.1985),(.495,.008,.003),metal,.0002)
# Replace printed/simplified holes with real capsule-shaped openings.
old=bpy.data.objects['前窗金属长孔条.001'];old.hide_render=True;old.hide_set(True)
strip=box('狭窗带孔面板',(-.46,.121,.1815),(.395,.005,.028),cream,0)
hole_cm=[10.5,17.5,20,22.5,25,27.5,30,32.5,35,37.5,40]
for cm in hole_cm:
 cx=-.695+cm*.01;rad=.003;half=.005
 outline=[]
 for i in range(17):
  a=-math.pi/2+i*math.pi/16;outline.append((cx+half+rad*math.cos(a),.1815+rad*math.sin(a)))
 for i in range(17):
  a=math.pi/2+i*math.pi/16;outline.append((cx-half+rad*math.cos(a),.1815+rad*math.sin(a)))
 n=len(outline);vs=[(x,y,z) for y in [.11,.134] for x,z in outline];fs=[tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 me=bpy.data.meshes.new('临时圆头孔刀具');me.from_pydata(vs,[],fs);me.update();bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free();cut=bpy.data.objects.new('临时圆头孔刀具',me);sc.collection.objects.link(cut)
 bpy.context.view_layer.objects.active=strip;mod=strip.modifiers.new('圆头孔','BOOLEAN');mod.operation='DIFFERENCE';mod.object=cut;bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cut,do_unlink=True)
b=strip.modifiers.new('孔口细倒角','BEVEL');b.width=.0002;b.segments=2
for z in [.1668,.1962]:box('带孔面板压边',(-.46,.1198,z),(.395,.006,.0013),metal,.00015)
# Contact backing of the aperture frame, no invented internal magnet structure.
for z in [.138,.207]:box('狭窗框背接薄层',(-.46,.13225,z),(.370,.0035,.015),cream,.0002)
frame=bpy.data.objects['真空盒前狭窗框.001']
cut=box('临时框内退让',(-.46,.124,.1815),(.396,.024,.0285),cream,0)
bpy.context.view_layer.objects.active=frame;mod=frame.modifiers.new('孔排背部退让','BOOLEAN');mod.operation='DIFFERENCE';mod.object=cut;bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cut,do_unlink=True)
recess=bpy.data.materials.new('R8_孔内暗面');recess.use_nodes=True;recess.diffuse_color=(.13,.14,.13,1)
bs=next(n for n in recess.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(.13,.14,.13,1);bs.inputs['Roughness'].default_value=1
box('孔排内侧暗面',(-.46,.133,.1815),(.395,.001,.028),recess,0)
# The nose approaches the aperture, with a 2mm visible working clearance.
for name in ['探头黑色前筒.001','探头前窗.001']:
 o=bpy.data.objects[name];mw=o.matrix_world.copy();inv=mw.inverted()
 for v in o.data.vertices:
  p=mw@v.co
  p.y=.037+(p.y-.037)*(.077/.058) if '黑色前筒' in name else p.y+.019
  p.z=.153+(p.z-.137)*1.7
  v.co=inv@p
 o.data.update()
bpy.context.view_layer.update()
proof={'revision':'R8','basis':'User photos, lower inset requested as approximately 7cm; not measured instrument dimensions','lowerInsetEachSide':.07,'upperHousingX':[-.7075,-.2125],'lowerHousingX':[-.6375,-.2825],'rulerTransformUnchanged':True,'rulerBackingLocalGap':.00001,'holePanelX':[-.6575,-.2625],'capsuleHoleCentersCm':hole_cm,'holeCenterZ':.1815,'holePanelFixed':True,'probeFrontY':.1165,'holePanelFrontY':.1185,'noseGap':.002,'probeNoseTopZ':.1955}
sc['housing_detail_r8']=json.dumps(proof,ensure_ascii=False)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
json.dump(proof,open(os.path.join(base,'verification','relativity-housing-r8.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print(json.dumps(proof,ensure_ascii=False))
