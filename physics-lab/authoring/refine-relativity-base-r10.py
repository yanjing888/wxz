"""Align the white base with the calibrated 0–47 cm assembly; run in Blender."""
import bpy, json, os, datetime
from mathutils import Vector
sc = bpy.context.scene
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
assert not sc.get('base_alignment_r10'), 'Already applied'
base = r'D:\yanjing\97 projects\物小智-landa\physics-lab'
backup = os.path.join(base, 'authoring', 'backups', 'relativity-before-r10-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup, copy=True)
o = bpy.data.objects['磁谱仪奶油色底板.001']
mw=o.matrix_world.copy(); inv=mw.inverted()
for v in o.data.vertices:
    p=mw@v.co
    p.x=-.46+(p.x+.46)*47/54
    v.co=inv@p
o.data.update()
bpy.context.view_layer.update()
def bounds(o):
    pts=[o.matrix_world@Vector(c) for c in o.bound_box]
    return [[min(p[i] for p in pts),max(p[i] for p in pts)] for i in range(3)]
names=['磁谱仪奶油色底板.001','钢直尺.001','R6_左独立固定块','R6_右独立固定块','R6_左短槽侧边','R6_左短槽侧边.001']
checks={n:bounds(bpy.data.objects[n])[0] for n in names}
assert all(abs(a-b)<1e-6 for a,b in zip(checks[names[0]],[-.695,-.225]))
assert abs(checks[names[2]][0]-checks[names[0]][0])<1e-6
assert abs(checks[names[3]][1]-checks[names[0]][1])<1e-6
assert all(abs(a-b)<1e-6 for a,b in zip(checks[names[1]],checks[names[0]]))
rig=next(o for o in sc.objects if o.get('interaction')=='probe')
moving=[bounds(o) for o in sc.objects if o.type=='MESH' and not o.hide_render and o.get('web_part')=='probe']
fixed=[(o.name,bounds(o)) for o in sc.objects if o.type=='MESH' and not o.hide_render and o.name.startswith(('R6_','丝杆轴承座'))]
def conflicts(cm):
    dx=-.695+cm*.01-rig.matrix_world.translation.x
    return [n for n,b in fixed if any(min(a[1][1],b[1][1])-max(a[1][0],b[1][0])>.0001 and min(a[2][1],b[2][1])-max(a[2][0],b[2][0])>.0001 and a[0][1]+dx+.002>b[0][0] and a[0][0]+dx-.002<b[0][1] for a in moving)]
assert not any(conflicts(16+i*.05) for i in range(391))
report={'revision':'R10','basis':'Photo estimates; physical travel not measured','whiteBaseWorldX':checks[names[0]],'boundsWorldX':checks,'leftBlockRangeCm':[0,7.5],'rightBlockRangeCm':[39.5,47],'plateRangeCm':[9,13],'travelCm':[16,35.5],'scanStepCm':.05,'clearancePaddingMm':2,'wholeRangeChecked':True,'backup':backup}
sc['base_alignment_r10']=json.dumps(report,ensure_ascii=False)
m=json.loads(sc['mount_alignment']);m.update(whiteBaseWorldX=checks[names[0]],alignmentBasis='White base side edges',baseRevision='R10');m.pop('blockWidthRevision',None);sc['mount_alignment']=json.dumps(m,ensure_ascii=False)
json.dump(report,open(os.path.join(base,'verification','relativity-base-r10.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
version=bpy.context.preferences.filepaths.save_version
try:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:
    bpy.context.preferences.filepaths.save_version=version
print(json.dumps(report,ensure_ascii=False))
