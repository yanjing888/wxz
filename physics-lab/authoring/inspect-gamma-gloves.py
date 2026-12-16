import bpy,json
from mathutils import Vector
sc=bpy.context.scene
print('GLOVE_INSPECT',json.dumps({'revision':sc.get('glove_model_revision'),'objects':[(o.name,o.type,list(o.location),list(o.scale),o.parent.name if o.parent else None) for o in sc.objects if o.get('interaction')=='gloves' or o.get('web_part')=='gloves'],'tables':[(o.name,[[round(min((o.matrix_world@Vector(v))[i] for v in o.bound_box),4),round(max((o.matrix_world@Vector(v))[i] for v in o.bound_box),4)] for i in range(3)]) for o in sc.objects if '台面' in o.name and o.type=='MESH']},ensure_ascii=False))
