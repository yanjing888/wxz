import bpy,json
from mathutils import Vector
sc=bpy.context.scene
print('INSPECT',json.dumps({'plateCenter':list(sc.get('plate_center',[])),'paper':[(o.name,o.type,dict(o.items()),[(m.name,[(n.image.filepath,n.image.name) for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and n.image]) for m in o.data.materials if m and m.use_nodes]) for o in sc.objects if (o.get('web_part')=='material_sheet' or o.get('web_role')=='material_sheet') and o.type=='MESH'],'plates':[(o.name,list(o.location),[c.name for c in o.children]) for o in sc.objects if o.get('interaction','').startswith('plate_')]},ensure_ascii=False))
