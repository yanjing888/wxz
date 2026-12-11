import bpy,os,json,datetime
from mathutils import Matrix,Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend') and not sc.get('photo_layout_r14')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','relativity-before-layout-r14-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
sc.frame_set(1);objs=list(sc.objects)
a=next(i for i,o in enumerate(objs) if o.name.startswith('联想主机外壳'));b=next(i for i,o in enumerate(objs) if o.name.startswith('电脑线缆盘绕.020'))
computer=set(objs[a:b+1]);computer.update(o for o in objs if o.get('interaction')=='computer' or o.get('web_part')=='computer')
equipment=set(o for o in objs[:a] if o.type not in ['CAMERA','LIGHT'] and not o.name.startswith('实验台'))
equipment.update(o for o in objs if o.name.startswith(('R5_','R6_','R8_','透明真空软管','设备黑底板')) or o.get('interaction') in ['cover','probe','pump'])
equipment-=computer
def shift_group(name,objects,dx):
 group=bpy.data.objects.new(name,None);sc.collection.objects.link(group);group.location.x=dx;bpy.context.view_layer.update()
 for o in objects:
  if o.parent in objects:continue
  mw=originals[o].copy();o.parent=group;o.matrix_parent_inverse=Matrix.Identity(4);o.matrix_basis=mw
 return group
originals={o:o.matrix_world.copy() for o in computer|equipment}
dx=.78
# World-space slide limits must move together with the device.
probe=next(o for o in objs if o.get('interaction')=='probe')
for c in probe.constraints:
 if c.type=='LIMIT_LOCATION' and c.owner_space=='WORLD':c.min_x+=dx;c.max_x+=dx
for o in equipment:
 if o.type=='CURVE' and o.data.animation_data:
  for d in o.data.animation_data.drivers:
   for v in d.driver.variables:
    for target in v.targets:
     if target.id==probe and v.type=='TRANSFORMS':target.transform_space='LOCAL_SPACE'
shift_group('R14_左侧电脑总成',computer,-.92)
shift_group('R14_右侧实验装置总成',equipment,dx)
bpy.context.view_layer.update()
rail=json.loads(sc['web_rail_config']);rail['zeroWorldX']+=dx;sc['web_rail_config']=json.dumps(rail,ensure_ascii=False)
m=json.loads(sc['mount_alignment'])
for key in ['rulerZeroWorld']:
 if key in m:m[key]+=dx
for key in ['enclosureOuterX','whiteBaseWorldX']:
 if key in m:m[key]=[x+dx for x in m[key]]
m['cable']['fixedWorld'][0]+=dx;sc['mount_alignment']=json.dumps(m,ensure_ascii=False)
manifest=json.loads(sc['web_rig_manifest'])
for role in manifest:
 rig=next((o for o in sc.objects if o.get('interaction')==role),None)
 if rig:manifest[role]['pivot']=list(rig.matrix_world.translation)
sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
def bounds(o):
 pts=[o.matrix_world@Vector(c) for c in o.bound_box];return [[min(p[i] for p in pts),max(p[i] for p in pts)] for i in range(3)]
tower=bounds(next(o for o in objs if o.name.startswith('联想主机外壳')));pump=bounds(next(o for o in objs if o.name.startswith('真空泵黑底板')));device=bounds(next(o for o in objs if o.name.startswith('磁谱仪奶油色底板')))
screen=bounds(next(o for o in objs if 'ThinkVision屏幕' in o.name));assert screen[0][1]<device[0][0];assert tower[0][1]<device[0][0];assert pump[0][0]>device[0][1]
assert abs((probe.matrix_world.translation.x-rail['zeroWorldX'])/.01-35)<.001
report={'revision':'R14','basis':'Front photos show screen left and pump right; PC tower placement and clearances are layout choices, not measured dimensions','deviceOffsetX':dx,'computerOffsetX':-.92,'towerBounds':tower,'pumpBounds':pump,'deviceBounds':device,'screenBounds':screen,'sourcePhoto':'83b0f8f943a769e12fe7c7f61c4ad74c_origin(1).jpg'}
sc['photo_layout_r14']=json.dumps(report,ensure_ascii=False);json.dump(report,open(os.path.join(base,'verification','relativity-layout-r14.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-relativity-current.py'),encoding='utf-8').read())
print(json.dumps(report,ensure_ascii=False))
