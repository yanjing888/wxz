import bpy,json,os
from mathutils import Vector
sc=bpy.context.scene
rows=[]
for o in sc.objects:
 if o.type not in ['MESH','CURVE','FONT']:continue
 if o.hide_render or o.get('web_exclude'):continue
 pts=[o.matrix_world@Vector(p) for p in o.bound_box]
 b=[[round(min(p[i] for p in pts),3),round(max(p[i] for p in pts),3)] for i in range(3)]
 if o.get('interaction') or o.parent and o.parent.get('interaction'):continue
 rows.append({'name':o.name,'bounds':b,'material':[m.name if m else None for m in o.data.materials] if hasattr(o.data,'materials') else [],'role':o.get('web_role'),'hide':o.hide_get()})
kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
json.dump({'kind':kind,'objects':rows,'materials':{m.name:list(m.diffuse_color) for m in bpy.data.materials}},open(r'D:\yanjing\97 projects\物小智-landa\physics-lab\verification\room-inspect-'+kind+'.json','w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('ROOM_INSPECT',kind,len(rows))
