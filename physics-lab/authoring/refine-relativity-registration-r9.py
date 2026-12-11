import bpy,json,os,datetime,math
from mathutils import Vector
sc=bpy.context.scene
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
assert not sc.get('registration_r9'),'Already applied'
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','relativity-before-r9-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
def deform(o,fn):
 mw=o.matrix_world.copy();inv=mw.inverted()
 for v in o.data.vertices:v.co=inv@Vector(fn(mw@v.co))
 o.data.update()
# The enclosure front and ruler share the same end faces: 0 and 47cm.
for o in sc.objects:
 if o.type!='MESH' or o.hide_render:continue
 if o.name.startswith(('磁轭上盖','磁轭中层','R8_标尺贴合','R8_尺下连续')):
  deform(o,lambda p:(-.46+(p.x+.46)*.470/.495,p.y,p.z))
 if o.name.startswith('R8_左上端壁'):deform(o,lambda p:(p.x+.0125,p.y,p.z))
 if o.name.startswith('R8_右上端壁'):deform(o,lambda p:(p.x-.0125,p.y,p.z))
 if o.name.startswith('R8_内收底层'):deform(o,lambda p:(-.46+(p.x+.46)*.330/.355,p.y,p.z))
 if o.name.startswith('R8_左内收支承'):deform(o,lambda p:(p.x+.0125,p.y,p.z))
 if o.name.startswith('R8_右内收支承'):deform(o,lambda p:(p.x-.0125,p.y,p.z))
# Register whole block assemblies, including cap, foot and screws.
for side,old0,new0 in [('左',-.7075,-.695),('右',-.2825,-.300)]:
 for o in sc.objects:
  if o.type=='MESH' and not o.hide_render and o.name.startswith(('R6_'+side+'独立固定块','R6_'+side+'固定块')) and '定位圆环' not in o.name:
   deform(o,lambda p,a=old0,b=new0:(b+(p.x-a)*.075/.070,p.y,p.z))
bpy.context.view_layer.update()
def bounds(o):
 pts=[o.matrix_world@Vector(c) for c in o.bound_box]
 return [(min(p[i] for p in pts),max(p[i] for p in pts)) for i in range(3)]
rig=next(o for o in sc.objects if o.get('interaction')=='probe')
moving=[bounds(o) for o in sc.objects if o.type=='MESH' and not o.hide_render and o.get('web_part')=='probe']
fixed=[(o.name,bounds(o)) for o in sc.objects if o.type=='MESH' and not o.hide_render and (o.name.startswith(('R6_','丝杆轴承座')))]
def conflicts(cm,padding=.002):
 dx=(-.695+cm*.01)-rig.matrix_world.translation.x;hits=[]
 for name,b in fixed:
  for a in moving:
   # A small lateral clearance beyond actual bounding-box overlap.
   if min(a[1][1],b[1][1])-max(a[1][0],b[1][0])<=.0001 or min(a[2][1],b[2][1])-max(a[2][0],b[2][0])<=.0001:continue
   if a[0][1]+dx+padding>b[0][0] and a[0][0]+dx-padding<b[0][1]:hits.append(name);break
 return hits
safe=[i*.05 for i in range(100,841) if not conflicts(i*.05)]
assert safe
lo=math.ceil((min(safe)-1e-6)*2)/2;hi=math.floor((max(safe)+1e-6)*2)/2
assert lo<35<hi
assert not any(conflicts(lo+i*.05) for i in range(round((hi-lo)/.05)+1))
rail=json.loads(sc['web_rail_config']) if sc.get('web_rail_config') else json.load(open(os.path.join(base,'assets','models','relativity.json'),encoding='utf-8'))['ruler'];rail.update(min=lo,max=hi,origin='按当前模型固定块、压板及滑台外形核对的防穿透教学行程，非实测机械极限');sc['web_rail_config']=json.dumps(rail,ensure_ascii=False)
constraint=rig.constraints.new('LIMIT_LOCATION');constraint.name='R9_滑台防穿透行程';constraint.owner_space='WORLD';constraint.use_min_x=True;constraint.use_max_x=True;constraint.min_x=-.695+lo*.01;constraint.max_x=-.695+hi*.01;constraint.use_transform_limit=True
report=json.loads(sc['mount_alignment']);report.update(revision='R9',enclosureOuterX=[-.695,-.225],leftBlockRangeCm=[0,7.5],rightBlockRangeCm=[39.5,47],leftBlockWidthCm=7.5,rightBlockWidthCm=7.5,leftPlateRangeCm=[9,13],leftScrewCenterCm=[11,11]);sc['mount_alignment']=json.dumps(report,ensure_ascii=False)
checks={}
for name in ['R6_左独立固定块','R6_右独立固定块','R6_左短槽侧边','R6_左短槽侧边.001']:
 b=bounds(bpy.data.objects[name]);checks[name]=[(v+.695)*100 for v in b[0]]
proof={'revision':'R9','basis':'User photo ruler intervals, not measured dimensions','registeredBoundsCm':checks,'rail':rail,'clearanceScanStepCm':.05,'clearancePaddingMm':2,'safeUnroundedRangeCm':[min(safe),max(safe)],'leftBlockingAt5':conflicts(5),'rightBlockingAt42':conflicts(42),'wholeRangeChecked':True}
sc['registration_r9']=json.dumps(proof,ensure_ascii=False)
json.dump(proof,open(os.path.join(base,'verification','relativity-registration-r9.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
json.dump(report,open(os.path.join(base,'verification','relativity-mount-alignment.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
print(json.dumps(proof,ensure_ascii=False))
