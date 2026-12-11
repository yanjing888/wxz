import bpy,json,os,datetime
from mathutils import Vector,Matrix
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
sc=bpy.context.scene
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','relativity-before-r7-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
assert json.loads(sc['mount_alignment'])['revision']=='R6','Only migrate R6 once'
def deform(objects,fn):
 for o in objects:
  assert o.type=='MESH'
  mw=o.matrix_world.copy();inv=mw.inverted()
  for v in o.data.vertices:v.co=inv@Vector(fn(mw@v.co))
  o.data.update()
# Fixed blocks are independent of the short channel. Their outer edges meet
# the magnetic enclosure edges; the rail-facing side is nearly flush.
for side,oldx,newx,oldy,oldwidth in [('左',-.642,-.6675,.070,.043),('右',-.265,-.2525,.073,.052)]:
 objs=[o for o in sc.objects if o.name.startswith(('R6_'+side+'独立固定块','R6_'+side+'固定块')) and '定位圆环' not in o.name]
 deform(objs,lambda p,ox=oldx,nx=newx,oy=oldy,w=oldwidth:(nx+(p.x-ox)*(.080/w),.055+(p.y-oy)*(.064/(.055 if side=='左' else .072)),p.z))
 # Equal cap/body widths ensure neither side projects beyond the enclosure.
 for o in objs:
  if o.name in ['R6_'+side+'独立固定块','R6_'+side+'固定块薄盖板','R6_'+side+'固定块底脚']:
   pts=[o.matrix_world@v.co for v in o.data.vertices];a=min(p.x for p in pts);b=max(p.x for p in pts)
   deform([o],lambda p,a=a,b=b,nx=newx:(nx+(p.x-(a+b)/2)*.080/(b-a),p.y,p.z))
# Plate side edges register at 9–13 cm, independently of perspective.
plateobjs=[o for o in sc.objects if o.name.startswith(('R6_左短压板','R6_左压板','R6_短槽形','R6_左短槽'))]
deform(plateobjs,lambda p:(-.585+(p.x+.590)*(.040/.049),p.y,p.z))
# The two cap screws remain on the same ruler coordinate, one behind the other.
rig=next(o for o in sc.objects if o.get('interaction')=='probe')
cable=next(o for o in sc.objects if o.name.startswith('V3探头活动电缆'))
cable.matrix_world=Matrix.Identity(4)
cable.data.animation_data_clear()
cable.data.splines.clear()
s=cable.data.splines.new('BEZIER');s.bezier_points.add(4)
px=rig.matrix_world.translation.x
coords=[(px,-.158,.137),(px,-.190,.112),(px-.012,-.207,.064),(-.404,-.190,.047),(-.414,-.117,.037)]
for p,co,weight in zip(s.bezier_points,coords,[1,1,.8,.3,0]):
 p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 if weight:
  d=p.driver_add('co',0).driver;v=d.variables.new();v.name='probeX';v.type='TRANSFORMS';v.targets[0].id=rig;v.targets[0].transform_type='LOC_X';v.targets[0].transform_space='WORLD_SPACE';d.expression=f'{co[0]}+(probeX-({px}))*{weight}'
cable.data.bevel_depth=.0015;cable.data.resolution_u=24
report={'revision':'R7','basis':'Photo-estimated geometry; not measured dimensions','rulerZeroWorld':-.695,'enclosureOuterX':[-.7075,-.2125],'leftBlockWidthCm':8,'rightBlockWidthCm':8,'leftPlateRangeCm':[9,13],'leftScrewCenterCm':[11,11],'fixedBlockRailGapMm':1.5,'fixedBlockRulerGapMm':28,'cable':{'probeLocal':[0,.137,.158],'fixedWorld':[-.414,.037,.117],'radius':.0015}}
sc['mount_alignment']=json.dumps(report,ensure_ascii=False)
bpy.context.view_layer.update()
version=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=version
json.dump(report,open(os.path.join(base,'verification','relativity-mount-alignment.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print(json.dumps(report,ensure_ascii=False))
