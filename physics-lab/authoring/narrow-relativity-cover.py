import bpy,os,json,datetime
from mathutils import Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
assert not sc.get('cover_width_revision')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','relativity-before-narrow-cover-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
sc.frame_set(1);cover=next(o for o in sc.objects if o.get('interaction')=='cover')
# Retain motor under the shield with 4mm lateral clearance. Dimensions are model estimates.
shift=.007;oldLeft=.028;oldRight=.612;newLeft=oldLeft+shift;newRight=oldRight-shift
for o in cover.children:
 if o.hide_render or o.type not in ['MESH','CURVE']:continue
 mw=o.matrix_world.copy();inv=mw.inverted()
 if o.name in ['R5_防护罩左侧五边板','R5_防护罩右侧五边板']:
  # These are already closed 5mm solids; a second Solidify was duplicating the thickness.
  for m in list(o.modifiers):
   if m.type=='SOLIDIFY':o.modifiers.remove(m)
  dx=shift if '左侧' in o.name else -shift
  for v in o.data.vertices:
   p=mw@v.co;p.x+=dx;v.co=inv@p
 elif o.type=='MESH':
  for v in o.data.vertices:
   p=mw@v.co;p.x=newLeft+(p.x-oldLeft)*(newRight-newLeft)/(oldRight-oldLeft);v.co=inv@p
 elif o.type=='CURVE':
  for sp in o.data.splines:
   for pt in sp.points:
    p=mw@Vector(pt.co[:3]);p.x=newLeft+(p.x-oldLeft)*(newRight-newLeft)/(oldRight-oldLeft);pt.co=(*(inv@p),pt.co.w)
 if o.type=='MESH':o.data.update()
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
def bounds(o):
 e=o.evaluated_get(dg);p=[o.matrix_world@v.co for v in e.data.vertices];return [[min(v[i] for v in p),max(v[i] for v in p)] for i in range(3)]
left=bounds(bpy.data.objects['R5_防护罩左侧五边板']);right=bounds(bpy.data.objects['R5_防护罩右侧五边板']);motor=bounds(bpy.data.objects['步进电机黑壳.001'])
assert right[0][0]-motor[0][1]>.0035
assert abs(left[0][1]-left[0][0]-.005)<1e-6
assert abs(right[0][1]-right[0][0]-.005)<1e-6
proof={'sideShiftEachMm':shift*1000,'outerWidthMm':(right[0][1]-left[0][0])*1000,'sideThicknessMm':5,'rightMotorClearanceMm':(right[0][0]-motor[0][1])*1000,'rearRecessPreserved':True,'basis':'model adjustment, not measured equipment dimensions','driveIdentification':'Photo label 57BYGH001A Motor; manufacturer lists hybrid stepping motor. Exact controller remains unconfirmed.'}
sc['cover_width_revision']=json.dumps(proof,ensure_ascii=False)
manifest=json.loads(sc['web_rig_manifest']);manifest['cover']['widthAdjustment']=proof;sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
json.dump(proof,open(os.path.join(base,'verification','relativity-cover-width.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-relativity-current.py'),encoding='utf-8').read())
print(json.dumps(proof,ensure_ascii=False))
