import bpy,json,os,math
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity';sc.frame_set(1)
for o in sc.objects:
 if o.name.startswith('ROOM6_Board_') and o.type=='FONT':o.data.body=o.data.body.replace('₀','0')
if kind=='relativity':
 o=sc.objects.get('ROOM6_TypesetFormula_0');o.hide_render=True;o.hide_set(True);o['web_exclude']=True
 row=json.load(open(os.path.join(BASE,'authoring','board-formula-outlines.json'),encoding='utf-8'))[kind][0]
 m=next(m for m in bpy.data.materials if m.name.startswith('ROOM6_Chalk') and 'Accent' not in m.name)
 for name,indices in [('RootExpression',[i for i in range(len(row['polygons'])) if i not in [4,26]]),('RadicalGlyph',[4]),('RadicalOverbar',[26])]:
  cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='2D';cu.fill_mode='BOTH'
  for i in indices:
   poly=row['polygons'][i]
   if poly[0]==poly[-1]:poly=poly[:-1]
   sp=cu.splines.new('POLY');sp.points.add(len(poly)-1)
   for p,(x,y) in zip(sp.points,poly):p.co=(x,y,0,1)
   sp.use_cyclic_u=True
  cu.materials.append(m);o=bpy.data.objects.new('ROOM6_'+name,cu);sc.collection.objects.link(o);o.location=(.29,2.104,row['z']);o.rotation_euler=(math.pi/2,0,0);o['web_role']='lecture_board'
 font=bpy.data.fonts.load(r'C:\Windows\Fonts\msyh.ttc')
 for label,z in [('相对论',1.24),('经典',.98)]:
  cu=bpy.data.curves.new(label,'FONT');cu.font=font;cu.size=.055;cu.body=label;cu.materials.append(m);o=bpy.data.objects.new('ROOM6_TheoryLabel_'+label,cu);sc.collection.objects.link(o);o.location=(2.20,2.105,z);o.rotation_euler=(math.pi/2,0,0);o['web_role']='lecture_board'
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
