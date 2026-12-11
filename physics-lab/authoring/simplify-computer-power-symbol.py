import bpy,os,datetime
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
sc=bpy.context.scene
kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
assert sc.get('computer_desktop_revision')=='R2'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','computer-symbol-'+kind+'-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
for o in sc.objects:
 if o.name.startswith(('电脑电源按钮','电脑电源标识')):
  o.hide_render=True;o.hide_set(True)
sc['computer_desktop_revision']='R3-symbol-only'
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
