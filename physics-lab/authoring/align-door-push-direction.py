import bpy,json,os,math
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity';manifest=json.loads(sc['web_rig_manifest'])
for role,angle in [('lab_door',95),('lab_door_right',-95)]:
 rig=next(o for o in sc.objects if o.get('interaction')==role)
 for frame,a in [(1,0),(35,angle),(70,0)]:rig.rotation_euler.z=math.radians(a);rig.keyframe_insert(data_path='rotation_euler',frame=frame)
 manifest[role]['openAngleDegrees']=angle
sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False);sc.frame_set(1)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
