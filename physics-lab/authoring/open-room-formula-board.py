"""Remove admission architecture; cooler neutral room with lecture formula board."""
import bpy,os,json,math,datetime,hashlib
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;original=bpy.data.filepath;kind='gamma' if 'γ射线' in original else 'relativity'
assert not sc.get('formula_room_revision')
backup=os.path.join(BASE,'authoring','backups',kind+'-before-open-formula-room-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup,copy=True);sc.frame_set(1)
def sig(o):return hashlib.sha256(repr(([list(r) for r in o.matrix_world],[tuple(v.co) for v in o.data.vertices] if o.type=='MESH' else [])).encode()).hexdigest()
protected={o.name:sig(o) for o in sc.objects if (o.get('interaction') or o.get('web_part')) and not str(o.get('interaction') or o.get('web_part')).startswith('lab_door')}
retired=[]
for o in list(sc.objects):
 if o.name.startswith(('ROOM4_','ROOM5_')) or o.get('web_role')=='lab_entry_frame':
  o.hide_render=True;o.hide_set(True);o['web_exclude']=True;retired.append(o.name)
  if o.get('interaction') in ['lab_door','lab_door_right']:del o['interaction']
manifest=json.loads(sc['web_rig_manifest']);manifest.pop('lab_door',None);manifest.pop('lab_door_right',None);sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
def mat(name,col):
 m=bpy.data.materials.new('ROOM6_'+name);m.use_nodes=True;m.diffuse_color=(*col,1);bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*col,1);bs.inputs['Roughness'].default_value=.82;return m
wall=mat('SoftChalkWall',(.79,.80,.77));floor=mat('LimestoneFloor',(.52,.55,.56));graphite=mat('Graphite',(.10,.13,.14));pewter=mat('Pewter',(.34,.39,.39));walnut=mat('Walnut',(.16,.105,.065));silver=mat('SilverGrey',(.46,.50,.49));ivory=mat('ArchiveIvory',(.72,.74,.69));olive=mat('ArchiveOlive',(.28,.34,.26));chalk=mat('Chalk',(.84,.88,.84));mint=mat('ChalkAccent',(.48,.65,.60));blackboard=mat('Blackboard',(.065,.105,.105))
def assign(o,m):
 o.data=o.data.copy();o.data.materials.clear();o.data.materials.append(m)
 for p in getattr(o.data,'polygons',[]):p.material_index=0
def box(name,loc,dims,m,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='ROOM6_'+name;o.dimensions=dims;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);o['web_role']='environment'
 if bevel:q=o.modifiers.new('SoftEdges','BEVEL');q.width=bevel;q.segments=2
 return o
for o in list(sc.objects):
 if o.hide_render or o.get('web_exclude'):continue
 if o.get('web_role','').startswith('room_wall_'):assign(o,wall)
 if o.get('web_role')!='environment':continue
 n=o.name
 if n=='R2_完整地面':assign(o,floor)
 elif n.startswith(('实验桌储物柜','抽屉面板')):assign(o,pewter)
 elif n.startswith(('实验凳座','实验凳腿','实验桌钢架腿','桌侧横梁','桌前横梁','桌后横梁')):assign(o,graphite)
 elif n.startswith(('窗横框','窗竖框','窗台')):assign(o,silver)
# Left: a mobile cabinet perpendicular to the window, with small casters.
box('MobileCabinet',(-2.50,.93,-.41),(.46,1.02,.65),pewter,.012)
box('MobileTop',(-2.50,.93,-.065),(.51,1.07,.035),walnut,.005)
box('MobileFront',(-2.258,.93,-.41),(.015,.94,.57),ivory,.004)
box('MobilePull',(-2.239,.93,-.21),(.018,.22,.012),silver)
for x in [-2.66,-2.34]:
 for y in [.56,1.30]:
  bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.04,depth=.028,location=(x,y,-.775));o=bpy.context.object;o.name='ROOM6_Caster';o.rotation_euler.y=math.pi/2;o.data.materials.append(graphite);o['web_role']='environment'
# Right: open wall-mounted document shelves, rather than a tall floor cabinet.
box('ShelfBack',(3.73,.83,.14),(.035,1.15,1.18),pewter,.006)
for z in [-.40,.01,.42]:
 box('WallShelf',(3.55,.83,z),(.36,1.15,.025),walnut,.003)
 for i in range(3):box('ArchiveFolder',(3.55,.51+i*.16,z+.15),(.24,.105,.28),[ivory,olive,graphite][i],.002)
# One floor plant, not a row of decorative objects on a window bench.
bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.16,depth=.25,location=(-3.10,1.75,-.69));o=bpy.context.object;o.name='ROOM6_Planter';o.data.materials.append(silver);o['web_role']='environment'
for i in range(7):
 a=i*2.4;bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=1,location=(-3.1+.13*math.cos(a),1.75+.10*math.sin(a),-.39+i*.035));o=bpy.context.object;o.name='ROOM6_Leaf';o.scale=(.055,.03,.20);o.rotation_euler=(.35*math.cos(a),.5*math.sin(a),a);o.data.materials.append(olive);o['web_role']='environment'
for y in [-.5,1.10]:box('CeilingLight',(0,y,2.29),(2.6,.13,.035),ivory,.005)
# Board is text geometry, so it remains sharp on zoom and in Blender.
box('BoardFrame',(1.44,2.15,1.12),(2.66,.04,1.53),walnut,.012)
box('BoardSurface',(1.44,2.122,1.12),(2.60,.012,1.47),blackboard)
font=bpy.data.fonts.load(r'C:\Windows\Fonts\msyh.ttc');mathfont=bpy.data.fonts.load(r'C:\Windows\Fonts\cambria.ttc')
lines=[]
def text(body,z,size=.095,color=chalk,maths=False):
 c=bpy.data.curves.new('FormulaText','FONT');c.body=body;c.font=mathfont if maths else font;c.size=size;c.extrude=.00015;o=bpy.data.objects.new('ROOM6_Board_'+str(len(lines)),c);sc.collection.objects.link(o);o.location=(.29,2.108,z);o.rotation_euler=(math.pi/2,0,0);c.materials.append(color);o['web_role']='environment';lines.append(body)
if kind=='gamma':
 text('γ射线吸收',1.62,.14);text('单能窄束 · 良好几何条件',1.45,.052,mint)
 text('I = I₀ exp(−μx)',1.17,.155,maths=True)
 text('ln(I/I₀) = −μx',.91,.145,maths=True)
 text('μ = |k|',.68,.13,mint,True)
 text('x：累计厚度   k：对数吸收曲线的斜率',.51,.047)
 text('I、I₀：同一采集时间下的全能峰面积',.42,.047)
 sources={'manual':'位建强-γ射线吸收.pdf','pages':[22],'formulaBasis':'exponential narrow-beam attenuation; log form derived from the lecture relation'}
else:
 text('相对论效应',1.62,.14);text('电子动能与动量的关系',1.45,.052,mint)
 text('Eₖ = √[(pc)² + (m₀c²)²] − m₀c²',1.20,.093,maths=True)
 text('Eₖ = (pc)² / (2m₀c²)  [经典]',.98,.105,maths=False)
 text('p = eBR    R = |x − x₀| / 2',.76,.104,mint,True)
 text('磁场公式：均匀场近似',.61,.047)
 text('m₀c² = 0.511 MeV；pc、Eₖ 以 MeV 计',.44,.047)
 sources={'manual':'相对论效应实验.pdf','pages':[2,3,9],'formulaBasis':'lecture equations 1.6, 1.7; uniform-field relation with limitation stated'}
bpy.context.view_layer.update();assert all(sig(sc.objects[n])==v for n,v in protected.items()),'Apparatus geometry changed'
proof={'revision':'open-formula-room-r6','backup':backup,'frontOpen':True,'doorRemoved':True,'apparatusUnchanged':True,'boardText':lines,'sources':sources,'furniture':['mobile side cabinet','wall-mounted document shelves'],'palette':['warm chalk','limestone grey','graphite','walnut accents']}
sc['formula_room_revision']=json.dumps(proof,ensure_ascii=False)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=original)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
path=os.path.join(BASE,'assets','models',kind+'.json');meta=json.load(open(path,encoding='utf-8'));meta['roomEnvironment']={'revision':'open-formula-room-r6','frontOpen':True,'entryDoor':False};json.dump(meta,open(path,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
json.dump(proof,open(os.path.join(BASE,'verification',kind+'-formula-room.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('OPEN_FORMULA_ROOM_COMPLETE',kind)
