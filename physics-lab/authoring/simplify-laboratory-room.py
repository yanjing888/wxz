"""Small, reversible room-only pass for both original V4 scenes. Run in background."""
import bpy, os, json, math, datetime, hashlib
from mathutils import Vector
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
sc=bpy.context.scene
kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
assert not sc.get('simple_room_revision'), 'Room pass already applied'
original=bpy.data.filepath
backup=os.path.join(BASE,'authoring','backups',kind+'-before-simple-room-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup,copy=True)
sc.frame_set(1)
# Snapshot every interactive transform/mesh, so room work cannot move apparatus.
def apparatus():
 result={}
 for o in sc.objects:
  if o.get('interaction') or o.get('web_part') or (o.get('web_role') and o.get('web_role') not in ['environment','room_wall_front','room_wall_back','room_wall_left','room_wall_right']):
   verts=[tuple(v.co) for v in o.data.vertices] if o.type=='MESH' else []
   result[o.name]=hashlib.sha256(repr(([list(r) for r in o.matrix_world],verts)).encode()).hexdigest()
 return result
before=apparatus()
def mat(name,color,rough=.85):
 m=bpy.data.materials.new('ROOM3_'+name);m.use_nodes=True;m.diffuse_color=(*color,1)
 bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Specular IOR Level'].default_value=.15
 return m
wall=mat('WarmWhiteWall',(.79,.81,.80));floor=mat('SoftGreyFloor',(.57,.61,.63));joint=mat('SubtleFloorJoint',(.48,.53,.56))
blue=mat('BlueCabinetFront',(.18,.31,.45));body=mat('OffWhiteCabinet',(.70,.75,.78));steel=mat('GraphiteFrame',(.19,.23,.27));trim=mat('WindowFrame',(.60,.67,.72));sky=mat('WindowDaylight',(.62,.77,.86));plinth=mat('Skirting',(.38,.45,.50))
def assign(o,m):
 if not hasattr(o.data,'materials'):return
 o.data=o.data.copy();o.data.materials.clear();o.data.materials.append(m)
 for p in getattr(o.data,'polygons',[]):p.material_index=0
def box(name,loc,size,m,role='environment',bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='ROOM3_'+name;o.dimensions=size
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 o.data.materials.append(m);o['web_role']=role
 if bevel:
  mod=o.modifiers.new('Soft manufactured edges','BEVEL');mod.width=bevel;mod.segments=2
 return o
changed=[]
for o in list(sc.objects):
 if o.name.startswith('R2_'):
  if o.get('web_role','').startswith('room_wall_') and not o.hide_render:assign(o,wall);changed.append(o.name)
  elif o.name=='R2_完整地面':assign(o,floor);changed.append(o.name)
  elif o.name=='R2_统一地砖接缝':o.hide_render=True;o.hide_set(True)
 if o.get('web_role')!='environment' or o.hide_render:continue
 n=o.name
 if n.startswith('上墙柜'):o.hide_render=True;o.hide_set(True);changed.append(n);continue
 if n.startswith(('柜门.','抽屉面板','实验凳座')):assign(o,blue);changed.append(n)
 elif n.startswith(('后排储物柜','实验桌储物柜')):assign(o,body);changed.append(n)
 elif n.startswith(('窗横框','窗竖框','窗台')):assign(o,trim);changed.append(n)
 elif n.startswith('窗洞底色'):assign(o,sky);changed.append(n)
 elif n.startswith(('柜门拉手','抽屉拉手','实验桌钢架腿','桌侧横梁','桌前横梁','桌后横梁','实验凳腿')):assign(o,steel);changed.append(n)
# Larger, quieter floor modules: no dense dark checkerboard around the apparatus.
xl,xr,yf,yb,z=-3.8,3.8,-3.2,2.2,-.8195
verts=[];faces=[]
def strip(a,b,c,d):
 i=len(verts);verts.extend([a,b,c,d]);faces.append((i,i+1,i+2,i+3))
for i in range(1,10):
 x=xl+i*.8
 if x<xr:strip((x-.0007,yf,z),(x+.0007,yf,z),(x+.0007,yb,z),(x-.0007,yb,z))
for i in range(1,7):
 y=yf+i*.8
 if y<yb:strip((xl,y-.0007,z),(xr,y-.0007,z),(xr,y+.0007,z),(xl,y+.0007,z))
me=bpy.data.meshes.new('ROOM3_FloorJoints');me.from_pydata(verts,[],faces);me.materials.append(joint);o=bpy.data.objects.new(me.name,me);sc.collection.objects.link(o);o['web_role']='environment'
# Three continuous skirting runs and restrained blue wall trim; front stays open.
box('BackSkirting',(0,2.181,-.765),(7.6,.025,.11),plinth)
box('LeftSkirting',(-3.782,-.5,-.765),(.025,5.4,.11),plinth)
box('RightSkirting',(3.782,-.5,-.765),(.025,5.4,.11),plinth)
box('LeftBlueTrim',(-3.779,-.5,.18),(.02,5.4,.035),blue)
box('RightBlueTrim',(3.779,-.5,.18),(.02,5.4,.035),blue)
# A single simple laboratory door gives the side wall a purpose, without new interactions.
box('DoorFrame',(-3.759,-1.05,.27),(.045,1.01,2.18),steel)
box('DoorPanel',(-3.730,-1.05,.25),(.025,.91,2.07),body)
box('DoorVisionPanel',(-3.710,-1.05,.75),(.012,.48,.64),sky)
box('DoorHandle',(-3.691,-.71,.15),(.045,.035,.15),steel,bevel=.008)
# Modest native lighting; web uses corresponding shared lights in scene.js.
for name,loc,energy,size in [('ROOM3_WindowSoftbox',(-2.0,.8,2.1),140,4),('ROOM3_FillSoftbox',(2,-.7,1.7),70,3)]:
 data=bpy.data.lights.new(name,'AREA');data.energy=energy;data.shape='DISK';data.size=size;o=bpy.data.objects.new(name,data);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
assert before==apparatus(),'An instrument transform or mesh changed'
proof={'revision':'simple-room-r3','kind':kind,'source':original,'backup':backup,'frontOpen':True,'walls':3,'changes':changed,'apparatusUnchanged':True,'addedDecor':'skirting, two narrow blue trims and one plain door; no new instrument controls','reference':'BV1N34y1t7Z7: partial preview only; simplified pale laboratory direction, not a replica'}
sc['simple_room_revision']=json.dumps(proof,ensure_ascii=False)
version=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=original)
finally:bpy.context.preferences.filepaths.save_version=version
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
dest=os.path.join(BASE,'assets','models',kind+'.json');meta=json.load(open(dest,encoding='utf-8'));meta['roomEnvironment']={'revision':'simple-room-r3','frontOpen':True,'walls':3,'instrumentGeometryUnchanged':True};json.dump(meta,open(dest,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
json.dump(proof,open(os.path.join(BASE,'verification',kind+'-simple-room.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('SIMPLE_ROOM_COMPLETE',kind,'changed',len(changed),'instrument geometry unchanged')
