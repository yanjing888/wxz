import bpy,os,json,math
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity';sc.frame_set(1)
for i in [2,3,4]:
 o=sc.objects['ROOM6_Board_'+str(i)];o.hide_render=True;o.hide_set(True);o['web_exclude']=True
for o in sc.objects:
 if o.name.startswith('ROOM6_Board_') and o.type=='FONT':o.data.body=o.data.body.replace('Eₖ','Ek')
 if o.name.startswith('ROOM6_Board'):o['web_role']='lecture_board'
rows=json.load(open(os.path.join(BASE,'authoring','board-formula-outlines.json'),encoding='utf-8'))[kind]
chalk=next(m for m in bpy.data.materials if m.name.startswith('ROOM6_Chalk') and 'Accent' not in m.name)
for i,row in enumerate(rows):
 name='ROOM6_TypesetFormula_'+str(i)
 if name in sc.objects:continue
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='2D';cu.fill_mode='BOTH';cu.resolution_u=2
 for poly in row['polygons']:
  if len(poly)<3:continue
  sp=cu.splines.new('POLY');sp.points.add(len(poly)-1)
  for p,(x,y) in zip(sp.points,poly):p.co=(x,y,0,1)
  sp.use_cyclic_u=True
 cu.materials.append(chalk);o=bpy.data.objects.new(name,cu);sc.collection.objects.link(o);o.location=(.29,2.105,row['z']);o.rotation_euler=(math.pi/2,0,0);o['web_role']='lecture_board'
sc['board_formula_rendering']='typeset vector outlines; lecture equations transcribed, not scanned images'
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
print('TYPESET_FORMULAS_COMPLETE',kind)
