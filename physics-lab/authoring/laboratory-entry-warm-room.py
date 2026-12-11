"""Warm neutral laboratory and a hinged entrance, preserving existing apparatus."""
import bpy,os,json,math,datetime,hashlib
from mathutils import Vector
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity';original=bpy.data.filepath
assert not sc.get('warm_room_revision')
backup=os.path.join(BASE,'authoring','backups',kind+'-before-warm-room-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup,copy=True);sc.frame_set(1)
def signature(o):
 return hashlib.sha256(repr(([list(r) for r in o.matrix_world],[tuple(v.co) for v in o.data.vertices] if o.type=='MESH' else [])).encode()).hexdigest()
protected={o.name:signature(o) for o in sc.objects if o.get('interaction') or o.get('web_part')}
def mat(name,c):
 m=bpy.data.materials.new('ROOM4_'+name);m.use_nodes=True;m.diffuse_color=(*c,1);bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=.75;return m
ivory=mat('WarmIvory',(.76,.73,.67));greige=mat('GreigeCabinet',(.36,.33,.29));oak=mat('SmokedOak',(.22,.15,.09));charcoal=mat('Charcoal',(.08,.09,.095));metal=mat('BrushedMetal',(.37,.39,.39));glass=mat('入口透明玻璃',(.64,.72,.72));white=mat('WarmLight',(.88,.86,.80));board=mat('InformationBoard',(.15,.17,.17));leaf=mat('SageLeaves',(.13,.20,.15))
def assign(o,m):
 o.data=o.data.copy();o.data.materials.clear();o.data.materials.append(m)
 for p in getattr(o.data,'polygons',[]):p.material_index=0
def box(name,loc,size,m,role='environment',parent=None,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='ROOM4_'+name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);o['web_role']=role
 if parent:w=o.matrix_world.copy();o.parent=parent;o.matrix_world=w;o['web_part']=parent['interaction']
 if bevel:mod=o.modifiers.new('EdgeRadius','BEVEL');mod.width=bevel;mod.segments=2
 return o
font=bpy.data.fonts.load(r'C:\Windows\Fonts\msyh.ttc')
def text(name,body,loc,size,m,role='environment',parent=None):
 c=bpy.data.curves.new(name,'FONT');c.body=body;c.font=font;c.size=size;c.align_x='CENTER';c.extrude=.0002;o=bpy.data.objects.new('ROOM4_'+name,c);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(math.pi/2,0,0);c.materials.append(m);o['web_role']=role
 if parent:w=o.matrix_world.copy();o.parent=parent;o.matrix_world=w;o['web_part']=parent['interaction']
 return o
hidden=[]
for o in list(sc.objects):
 if o.get('web_role')=='environment' and not o.hide_render:
  n=o.name
  if n.startswith(('后排实验台面','后排储物柜','柜门.','柜门拉手','ROOM3_LeftBlueTrim','ROOM3_RightBlueTrim','ROOM3_Door')) or (n.startswith(('窗洞底色','窗横框','窗竖框','窗台')) and o.location.x>0):
   o.hide_render=True;o.hide_set(True);hidden.append(n);continue
  if n.startswith(('实验桌储物柜','抽屉面板')):assign(o,greige)
  elif n.startswith('实验凳座'):assign(o,oak)
  elif n.startswith(('实验凳腿','实验桌钢架腿','桌侧横梁','桌前横梁','桌后横梁','抽屉拉手')):assign(o,charcoal)
  elif n.startswith(('窗横框','窗竖框','窗台')):assign(o,metal)
  elif n.startswith('R2_完整地面'):assign(o,ivory)
 if o.get('web_role','').startswith('room_wall_') and not o.hide_render:assign(o,ivory)
# Sparse furnishing: one low credenza and a separate tall document cabinet.
box('LowCredenza',(-2.18,1.84,-.46),(1.55,.48,.66),greige,bevel=.012)
box('CredenzaTop',(-2.18,1.83,-.115),(1.61,.52,.035),oak,bevel=.006)
for x in [-2.57,-1.79]:box('CredenzaFront',(x,1.59,-.46),(.745,.018,.60),ivory,bevel=.004);box('CredenzaPull',(x,1.572,-.29),(.18,.015,.012),metal)
box('TallCabinet',(2.60,1.91,.14),(.85,.43,1.88),greige,bevel=.012)
for z in [-.52,-.25]:box('CabinetDrawer',(2.60,1.682,z),(.78,.02,.24),ivory,bevel=.004);box('DrawerPull',(2.60,1.663,z+.065),(.18,.012,.01),metal)
for z in [.05,.44,.83]:
 box('OpenShelf',(2.60,1.68,z),(.76,.38,.025),oak)
 for i in range(3):box('ArchiveBinder',(2.35+i*.13,1.72,z+.14),(.095,.22,.25),ivory if i%2 else charcoal,bevel=.003)
# A restrained teaching board replaces the second oversized window.
box('BoardFrame',(1.06,2.15,.93),(1.72,.045,1.12),oak,bevel=.01)
box('BoardFace',(1.06,2.12,.93),(1.66,.012,1.06),board)
text('BoardTitle','实验操作区',(1.06,2.107,1.19),.105,white)
text('BoardSubtitle','PHYSICS LABORATORY',(1.06,2.107,.99),.035,ivory)
for i,line in enumerate(['先检查 · 再操作','保持台面整洁','实验后整理仪器']):text('BoardLine',line,(1.06,2.107,.77-i*.12),.048,ivory)
# A small potted plant, intentionally low polygon and away from apparatus.
box('PlantPot',(-2.65,1.83,-.015),(.18,.18,.20),charcoal,bevel=.018)
for i in range(7):
 a=i*2.4;bpy.ops.mesh.primitive_uv_sphere_add(segments=10,ring_count=6,radius=1,location=(-2.65+.10*math.cos(a),1.83+.08*math.sin(a),.15+i*.024));o=bpy.context.object;o.name='ROOM4_PlantLeaf';o.scale=(.045,.025,.14);o.rotation_euler=(.3*math.cos(a),.4*math.sin(a),a);o.data.materials.append(leaf);o['web_role']='environment'
# Slim ceiling luminaires give depth while keeping the roof open for observation.
for y in [-.45,1.12]:
 box('LuminaireFrame',(0,y,2.30),(2.75,.18,.045),metal)
 box('LuminaireDiffuser',(0,y,2.272),(2.66,.13,.012),white)
# Front portal: a single glass leaf on a real pivot. Hidden in web after entry
# so the previously requested open-front observation remains available.
portal='lab_entry_frame';door=bpy.data.objects.new('ROOM4_EntranceDoorPivot',None);sc.collection.objects.link(door);door.location=(-.78,-1.78,-.82);door['interaction']='lab_door';door['gesture']='hinged-door';bpy.context.view_layer.update()
for x in [-.81,.81]:box('EntranceJamb',(x,-1.78,.36),(.06,.08,2.36),metal,portal)
box('EntranceHeader',(0,-1.78,1.56),(1.68,.08,.08),metal,portal)
box('EntranceSign',(0,-1.825,1.76),(1.68,.045,.23),board,portal)
text('EntranceTitle','物理实验室',(0,-1.852,1.73),.105,white,portal)
for x in [-.75,.75]:box('DoorLeafEdge',(x,-1.78,.34),(.035,.035,2.27),metal,parent=door)
for z in [-.78,1.46]:box('DoorLeafRail',(0,-1.78,z),(1.52,.035,.035),metal,parent=door)
box('DoorGlass',(0,-1.78,.34),(1.48,.012,2.20),glass,parent=door)
box('DoorFrostBand',(0,-1.797,.38),(1.47,.015,.31),ivory,parent=door)
text('DoorLabel','点击开门 · 阅读注意事项',(0,-1.81,.36),.065,charcoal,parent=door)
box('DoorPull',(.62,-1.85,.19),(.022,.035,.32),metal,parent=door,bevel=.006)
manifest=json.loads(sc['web_rig_manifest']);manifest['lab_door']={'gesture':'hinged-door','pivot':list(door.location),'openAngleDegrees':-95,'purpose':'read experiment precautions before entering'};sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
for frame,angle in [(1,0),(35,-95),(70,0)]:door.rotation_euler.z=math.radians(angle);door.keyframe_insert(data_path='rotation_euler',frame=frame)
sc.frame_set(1);bpy.context.view_layer.update()
assert all(signature(sc.objects[n])==v for n,v in protected.items()),'Apparatus changed'
proof={'revision':'warm-room-r4','backup':backup,'frontOpenAfterEntry':True,'apparatusUnchanged':True,'hiddenBackgroundObjects':hidden,'palette':['warm ivory','greige','charcoal','smoked oak'],'entryDoor':True}
sc['warm_room_revision']=json.dumps(proof,ensure_ascii=False)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=original)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
dest=os.path.join(BASE,'assets','models',kind+'.json');meta=json.load(open(dest,encoding='utf-8'));meta['roomEnvironment']={'revision':'warm-room-r4','frontOpenAfterEntry':True,'entryDoor':True};json.dump(meta,open(dest,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
json.dump(proof,open(os.path.join(BASE,'verification',kind+'-warm-room.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('WARM_ROOM_COMPLETE',kind)
