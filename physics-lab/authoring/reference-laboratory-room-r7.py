"""Architectural room pass based on the user's supplied video, no new operations."""
import bpy,os,json,math,random,datetime,hashlib
from mathutils import Vector,Matrix
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;original=bpy.data.filepath;kind='gamma' if 'γ射线' in original else 'relativity'
assert not sc.get('reference_room_r7')
backup=os.path.join(BASE,'authoring','backups',kind+'-before-reference-room-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup,copy=True);sc.frame_set(1)
def sig(o):return hashlib.sha256(repr(([list(r) for r in o.matrix_world],[tuple(v.co) for v in o.data.vertices] if o.type=='MESH' else [],[m.name if m else None for m in o.data.materials] if hasattr(o.data,'materials') else [])).encode()).hexdigest()
table=('实验桌钢架腿','桌侧横梁','桌前横梁','桌后横梁','实验桌储物柜','抽屉面板','抽屉拉手')
protected={o.name:sig(o) for o in sc.objects if (o.get('interaction') or o.get('web_part') or o.name.startswith(table)) and not o.get('web_exclude')}
retired=[]
for o in list(sc.objects):
 role=o.get('web_role','')
 if (role in ['environment','lecture_board'] and not o.name.startswith(table)) or role.startswith('room_wall_'):
  if not o.hide_render:retired.append(o.name)
  o.hide_render=True;o.hide_set(True);o['web_exclude']=True
def mat(name,c):
 m=bpy.data.materials.new('ROOM7_'+name);m.use_nodes=True;m.diffuse_color=(*c,1);bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=.86;return m
white=mat('PaintWhite',(.79,.81,.81));band=mat('SoffitGrey',(.55,.59,.60));tile=mat('PorcelainFloor',(.64,.67,.67));grout=mat('FineGrout',(.38,.42,.43));trim=mat('CharcoalTrim',(.055,.07,.075));frame=mat('WindowFrame',(.15,.19,.21));sky=mat('DaylightGlass',(.55,.67,.73));ceiling=mat('CeilingTile',(.77,.79,.78));light=mat('LightPanel',(.94,.95,.91));boardmat=mat('WornBlackboard',(.048,.063,.06));chalk=[mat('Chalk'+str(i),(.38+i*.055,.40+i*.055,.38+i*.055))for i in range(5)];ghost=[mat('ErasedChalk'+str(i),(.060+i*.005,.075+i*.005,.070+i*.005))for i in range(4)]
def box(name,loc,dims,m,role='environment'):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='ROOM7_'+name;o.dimensions=dims;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);o['web_role']=role;return o
def plane(name,pts,m,role):
 me=bpy.data.meshes.new(name);me.from_pydata(pts,[],[(0,1,2,3)]);me.materials.append(m);o=bpy.data.objects.new('ROOM7_'+name,me);sc.collection.objects.link(o);o['web_role']=role;m.use_backface_culling=True;return o
xl,xr,yf,yb,z0,z1=-3.8,3.8,-3.2,2.2,-.82,2.35
plane('BackWall',[(xl,yb,z0),(xr,yb,z0),(xr,yb,z1),(xl,yb,z1)],white,'room_wall_back')
plane('LeftWall',[(xl,yf,z0),(xl,yb,z0),(xl,yb,z1),(xl,yf,z1)],white,'room_wall_left')
plane('RightWall',[(xr,yb,z0),(xr,yf,z0),(xr,yf,z1),(xr,yb,z1)],white,'room_wall_right')
plane('Ceiling',[(xl,yb,z1),(xr,yb,z1),(xr,yf,z1),(xl,yf,z1)],ceiling,'room_wall_ceiling')
plane('Floor',[(xl,yf,z0),(xr,yf,z0),(xr,yb,z0),(xl,yb,z0)],tile,'environment')
box('BackSkirting',(0,2.185,-.77),(7.6,.025,.10),trim)
for x in [xl+.016,xr-.016]:box('SideSkirting',(x,-.5,-.77),(.03,5.4,.10),trim);box('CeilingPerimeter',(x,-.5,2.22),(.27,5.4,.25),band)
box('RearCeilingPerimeter',(0,2.07,2.22),(7.6,.27,.25),band)
# Large, aligned floor tiles and a lightweight ceiling grid.
for i in range(1,13):
 x=xl+i*.6
 if x<xr:box('FloorJointX',(x,-.5,z0+.0004),(.0018,5.4,.0006),grout)
for i in range(1,9):box('FloorJointY',(0,yf+i*.6,z0+.0004),(7.6,.0018,.0006),grout)
for i in range(1,10):box('CeilingGridX',(xl+i*.76,-.5,z1-.003),(.009,5.4,.006),band)
for i in range(1,9):box('CeilingGridY',(0,yf+i*.6,z1-.003),(7.6,.009,.006),band)
for x,y in [(-1.14,-.5),(1.14,-.5),(-1.14,1.3),(1.14,1.3)]:box('FlushLight',(x,y,z1-.008),(.69,.53,.009),light)
# One coherent rear window: a dark reveal, two casements, roller shade.
box('WindowReveal',(-.35,2.16,1.02),(2.78,.045,1.55),frame)
box('WindowDaylight',(-.35,2.128,1.02),(2.67,.012,1.43),sky)
for x in [-1.72,-.35,1.02]:box('WindowUpright',(x,2.108,1.02),(.035,.045,1.52),frame)
for z in [.26,1.78]:box('WindowRail',(-.35,2.108,z),(2.78,.045,.035),frame)
box('WindowSill',(-.35,2.07,.24),(2.87,.18,.035),white)
box('RollerShadeCase',(-.35,2.09,1.83),(2.87,.12,.08),band)
box('RollerShade',(-.35,2.105,1.69),(2.70,.018,.23),band)
for x in [-2.1,1.5]:box('RearPilaster',(x,2.14,.72),(.15,.12,2.95),white)
# Black board on the side wall, with chalk tray and worn handwritten content.
box('BoardFrame',(3.765,.15,.92),(.045,3.12,1.46),frame,'lecture_board')
box('Blackboard',(3.733,.15,.92),(.014,3.04,1.38),boardmat,'lecture_board')
box('ChalkTray',(3.69,.15,.19),(.15,3.12,.035),frame,'lecture_board')
basis=Matrix(((0,0,-1),(-1,0,0),(0,1,0))).to_quaternion();rng=random.Random(31 if kind=='gamma' else 37)
def pos(u,v):return (3.722,1.67-u,.23+v)
def stroke(name,points,m,width=.0008):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=width;cu.bevel_resolution=0;sp=cu.splines.new('POLY');sp.points.add(len(points)-1)
 for p,(u,v) in zip(sp.points,points):p.co=(*pos(u,v),1)
 cu.materials.append(m);o=bpy.data.objects.new('ROOM7_'+name,cu);sc.collection.objects.link(o);o['web_role']='lecture_board'
font=bpy.data.fonts.load(r'C:\Windows\Fonts\simkai.ttf')
def writing(text,u,v,size=.055):
 cu=bpy.data.curves.new('ChalkWriting','FONT');cu.body=text;cu.font=font;cu.size=size;cu.extrude=0;cu.materials.append(rng.choice(chalk));o=bpy.data.objects.new('ROOM7_ChalkWriting',cu);sc.collection.objects.link(o);o.location=pos(u,v);o.rotation_mode='QUATERNION';o.rotation_quaternion=basis;o['web_role']='lecture_board'
title='γ 射线吸收' if kind=='gamma' else '相对论效应';writing(title,.13,1.20,.10)
stroke('TitleUnderline',[(.13,1.17),(1.1,1.16),(1.30,1.17)],chalk[2],.001)
notes=['137Cs  全能峰','I = I0 exp(-μx)','ln(I/I0) = -μx','斜率  k = -μ','Al / Cu / Pb','厚度 x  →'] if kind=='gamma' else ['能量 - 动量关系','E² = (pc)² + (m0c²)²','Ek = E - m0c²','p = eBR','均匀场近似','m0c² = 0.511 MeV']
for i,s in enumerate(notes):writing(s,.17+rng.uniform(-.025,.025),1.00-i*.145,.058+rng.uniform(-.006,.006))
# Hand-drawn axes and schematic curves; no fictitious experimental numbers.
u,v=1.68,.30;stroke('Axes',[(u,v+.65),(u,v),(u+.92,v)],chalk[1],.001)
writing('示意',u+.58,v+.70,.043)
if kind=='gamma':
 stroke('AttenuationSketch',[(u+.04+j*.08,v+.57*math.exp(-j*.19)+rng.uniform(-.008,.008))for j in range(11)],chalk[2],.001)
 writing('I',u-.08,v+.62,.055);writing('x',u+.93,v-.02,.055)
else:
 for classical in [False,True]:stroke('TheorySketch',[(u+.03+j*.08,v+(.005*j*j if classical else .60*(math.sqrt(1+(j/6)**2)-1))+rng.uniform(-.004,.004))for j in range(11)],chalk[2 if classical else 1],.001)
 writing('Ek',u-.13,v+.62,.05);writing('pc',u+.90,v-.03,.05)
for i in range(30):
 a=rng.uniform(.1,2.9);b=rng.uniform(.10,1.27);length=rng.uniform(.08,.32);stroke('EraserTrace',[(a,b),(min(2.96,a+length*.4),b+.005),(min(2.96,a+length),b-.004)],rng.choice(ghost),rng.uniform(.001,.0025))
assert all(sig(sc.objects[n])==s for n,s in protected.items()),'Main table or apparatus changed'
proof={'revision':'video-reference-room-r7','backup':backup,'apparatusAndMainTableUnchanged':True,'stoolsRemoved':True,'sideFurnitureRemoved':True,'frontOpen':True,'features':['three white/grey walls','tile ceiling and flush lights','large tiled floor','single dark-framed rear window and roller shade','side-wall blackboard with handwriting and eraser traces'],'chalkNotes':notes,'reference':'user supplied 2026-12-11 17-33-08.mp4; architecture only; no cabinets or radiation monitor interactions'}
sc['reference_room_r7']=json.dumps(proof,ensure_ascii=False)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=original)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
p=os.path.join(BASE,'assets','models',kind+'.json');meta=json.load(open(p,encoding='utf-8'));meta['roomEnvironment']={'revision':'video-reference-room-r7','frontOpen':True,'entryDoor':False,'stools':False};json.dump(meta,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
json.dump(proof,open(os.path.join(BASE,'verification',kind+'-reference-room.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('REFERENCE_ROOM_COMPLETE',kind)
