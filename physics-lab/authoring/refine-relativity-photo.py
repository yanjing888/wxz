import bpy, math, os, json, datetime
from mathutils import Vector, Matrix
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
sc=bpy.context.scene
backup=r'D:\yanjing\97 projects\物小智-landa\physics-lab\authoring\backups'
os.makedirs(backup,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(backup,'relativity-before-photo-details-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
# Retain the original simplified pieces in the file, outside the visible/exported model.
for o in list(sc.objects):
 if o.name.startswith(('罩壳','亚克力外罩厚边','源支架底块','源支架竖板')):
  o.hide_render=True;o.hide_set(True);o['superseded_by']='R5 photo-shaped cover/supports'
cream=next(m for m in bpy.data.materials if m.name.startswith('烤漆_暖白'))
def mat(name,col):
 m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.use_nodes=True
 n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 n.inputs['Base Color'].default_value=(*col,1);n.inputs['Roughness'].default_value=.8;n.inputs['Metallic'].default_value=.15;n.inputs['Specular IOR Level'].default_value=.1
 m.diffuse_color=(*col,1);return m
steel=mat('R5_压板拉丝金属',(.43,.46,.46));dark=mat('R5_螺钉内六角',(.08,.09,.09));washer=mat('R5_垫圈金属',(.57,.59,.59));amber=mat('R5_定位圆环',(.57,.39,.16))
glass=next(m for m in bpy.data.materials if m.name.startswith('透明亚克力_顶板')).copy();glass.name='R5_透明亚克力5mm'
node=next(n for n in glass.node_tree.nodes if n.type=='BSDF_PRINCIPLED');node.inputs['Alpha'].default_value=.075;node.inputs['Roughness'].default_value=.85;node.inputs['Specular IOR Level'].default_value=.03;glass.diffuse_color=(.8,.88,.91,.075)
edge=mat('R5_透明亚克力厚边',(.62,.75,.79));en=next(n for n in edge.node_tree.nodes if n.type=='BSDF_PRINCIPLED');en.inputs['Alpha'].default_value=.45;edge.diffuse_color=(.62,.75,.79,.45)
cover=next(o for o in sc.objects if o.type=='EMPTY' and o.get('interaction')=='cover');cover['gesture']='locked'
def assign(o,m,role='static'):
 o.data.materials.append(m);o['web_part']=role
 if role=='cover':
  mw=o.matrix_world.copy();o.parent=cover;o.matrix_world=mw
 return o
def box(name,loc,dim,m=cream,bevel=.001):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='R5_'+name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  mod=o.modifiers.new('小倒角','BEVEL');mod.width=bevel;mod.segments=2
 return assign(o,m)
def prism(name,polygon,xa,xb,m=cream):
 verts=[(x,y,z) for x in [xa,xb] for y,z in polygon];n=len(polygon);faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 mesh=bpy.data.meshes.new('R5_'+name);mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('R5_'+name,mesh);sc.collection.objects.link(o);return assign(o,m)
def cyl(name,x,y,z,radius,depth,m,vertices=32):
 bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=(x,y,z));o=bpy.context.object;o.name='R5_'+name;return assign(o,m)
def screw(name,x,y,z,r=.0035):
 cyl(name+'_垫圈',x,y,z,r*1.45,.001,washer)
 cyl(name+'_圆头',x,y,z+.0008,r,.0018,steel)
 cyl(name+'_内六角槽',x,y,z+.00175,r*.46,.0002,dark,6)
# Left support: floor plate, load-bearing webs, and U-shaped retaining channel.
box('左支座底板',(-.615,.055,.046),(.079,.137,.009),bevel=.0015)
for x in [-.647,-.583]:
 for y in [-.005,.115]:screw('左底板固定',x,y,.051,r=.0022)
box('左支座后立板',(-.615,.116,.087),(.065,.012,.075))
for xa in [-.644,-.592]:prism('左支座三角筋',[(.005,.051),(.111,.051),(.111,.122),(.076,.122)],xa,xa+.006)
# The long channel is open at the top and carries two recessed fasteners.
poly=[(.009,.117),(.015,.112),(.112,.112),(.122,.119),(.122,.124),(.009,.124)]
prism('左支座槽底',poly,-.64,-.59,steel)
box('左槽侧边',(-.641,.066,.131),(.004,.114,.016),steel,bevel=.0008)
box('左槽侧边',(-.589,.066,.131),(.004,.114,.016),steel,bevel=.0008)
for y in [.041,.086]:screw('左槽双固定螺钉',-.615,y,.125,r=.0048)
# Right stationary support, distinct from the moving detector carriage.
box('右支座底板',(-.225,.075,.047),(.062,.116,.009))
box('右支座立块',(-.225,.093,.074),(.048,.076,.045))
box('右支座上盖板',(-.225,.064,.099),(.055,.077,.006),bevel=.0008)
for x in [-.247,-.203]:
 for y in [.034,.094]:screw('右盖板固定',x,y,.103,r=.0018)
cyl('右支座定位圆环',-.246,.119,.106,.012,.003,amber)
cyl('右支座圆环内芯',-.246,.119,.108,.0085,.002,cream)
# Open-bottom hood following the photograph: short vertical foot, sloping upper front and flat top.
xa,xb=-.752,-.168
front,knee,topfront,back=-.255,-.255,-.14,.30
bottom,kneez,top=.018,.075,.263
outline=[(front,bottom),(knee,kneez),(topfront,top),(back,top),(back,bottom)]
left=[(xa,y,z) for y,z in outline];right=[(xb,y,z) for y,z in outline]
def panel(name,verts):
 mesh=bpy.data.meshes.new('R5_'+name);mesh.from_pydata(verts,[],[tuple(range(len(verts)))]);mesh.update();o=bpy.data.objects.new('R5_'+name,mesh);sc.collection.objects.link(o);assign(o,glass,'cover')
 mod=o.modifiers.new('5mm亚克力板','SOLIDIFY');mod.thickness=.005;mod.offset=-1
 return o
panel('防护罩左侧五边板',left[::-1]);panel('防护罩右侧五边板',right)
for i,name in [(0,'前下直面'),(1,'前上斜面'),(2,'平顶'),(3,'后立面')]:panel('防护罩'+name,[left[i],right[i],right[(i+1)%5],left[(i+1)%5]])
def line(name,points):
 curve=bpy.data.curves.new('R5_'+name,'CURVE');curve.dimensions='3D';curve.bevel_depth=.00055;curve.bevel_resolution=2
 spl=curve.splines.new('POLY');spl.points.add(len(points)-1)
 for p,co in zip(spl.points,points):p.co=(*co,1)
 o=bpy.data.objects.new('R5_'+name,curve);sc.collection.objects.link(o);assign(o,edge,'cover')
line('罩体左折边',left+[left[0]]);line('罩体右折边',right+[right[0]])
for i in range(5):line('罩体横接缝', [left[i],right[i]])
sc['photo_revision']=json.dumps({'version':'R5','basis':'2026-12-09 user photos; visible shapes, no measured dimensional claim','details':['left U channel and two recessed screws','right stationary capped bracket and circular ring','five-sided hood with sloping upper front and short vertical front foot'],'coverThickness':.005},ensure_ascii=False)
rigs=json.loads(sc['web_rig_manifest']);rigs['cover']['gesture']='locked';sc['web_rig_manifest']=json.dumps(rigs)
# The helper camera remains usable for rendering but has no opaque viewport glyph.
for o in sc.objects:
 if o.type=='CAMERA':o.hide_viewport=True
bpy.context.view_layer.update()
versions=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=versions
print(json.dumps({'file':bpy.data.filepath,'newObjects':len([o for o in sc.objects if o.name.startswith('R5_')]),'coverPanels':6,'revision':json.loads(sc['photo_revision'])},ensure_ascii=False))
