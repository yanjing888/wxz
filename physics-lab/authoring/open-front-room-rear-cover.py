import bpy,os,json,datetime
from mathutils import Vector
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
assert not sc.get('room_front_open_revision')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups',kind+'-before-front-open-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
sc.frame_set(1)
front=next(o for o in sc.objects if o.get('web_role')=='room_wall_front');front.hide_render=True;front.hide_set(True)
room=json.loads(sc['room_revision_r2']);room.update(walls=3,frontOpen=True);sc['room_revision_r2']=json.dumps(room,ensure_ascii=False);sc['room_front_open_revision']='R1'
if kind=='relativity':
 cover=next(o for o in sc.objects if o.get('interaction')=='cover');rear=bpy.data.objects['R5_防护罩后立面']
 mw=rear.matrix_world.copy();inv=mw.inverted();top=.263;bottom=.228
 for v in rear.data.vertices:
  p=mw@v.co
  if p.z<.14:p.z=bottom
  v.co=inv@p
 rear.data.update()
 seam=bpy.data.objects.get('R5_罩体横接缝.004')
 if seam:
  mw=seam.matrix_world.copy();inv=mw.inverted()
  for sp in seam.data.splines:
   for p in sp.points:
    w=mw@Vector(p.co[:3]);w.z=bottom;p.co=(*(inv@w),1)
   for p in sp.bezier_points:
    for attr in ['co','handle_left','handle_right']:
     w=mw@getattr(p,attr);w.z=bottom;setattr(p,attr,inv@w)
 bpy.context.view_layer.update()
 # Keep the closed cover in place while moving its teaching hinge to the short rear lip.
 worlds={o:o.matrix_world.copy() for o in cover.children};mw=cover.matrix_world.copy();mw.translation.z=bottom;cover.matrix_world=mw;bpy.context.view_layer.update()
 for o,w in worlds.items():o.matrix_world=w
 bpy.context.view_layer.update()
 manifest=json.loads(sc['web_rig_manifest']);manifest['cover'].update(pivot=list(cover.matrix_world.translation),hingeBasis='short upper rear lip; teaching animation, not measured hardware hinge',rearPanelBottom=bottom,rearPanelTop=top);sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
 pts=[rear.matrix_world@v.co for v in rear.data.vertices];assert abs(min(p.z for p in pts)-bottom)<1e-5
 proof={'rearLipWorldZ':[bottom,top],'rearOpenBelow':bottom,'roomWalls':3,'frontOpen':True};sc['rear_cover_photo_revision']=json.dumps(proof,ensure_ascii=False)
 json.dump(proof,open(os.path.join(base,'verification','relativity-rear-cover-short.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
print('FRONT_OPEN_REAR_SHORT_COMPLETE',kind)
