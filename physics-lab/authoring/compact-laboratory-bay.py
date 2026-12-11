"""Reduce only room architecture; keep actual bench/apparatus scale and coordinates."""
import bpy,os,json,datetime,hashlib
from mathutils import Matrix
BASE=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene;kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
assert not sc.get('compact_room_revision')
original=bpy.data.filepath;sc.frame_set(1)
backup=os.path.join(BASE,'authoring','backups',kind+'-before-compact-bay-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup,copy=True)
def sig(o):return hashlib.sha256(repr(([list(r) for r in o.matrix_world],[tuple(v.co) for v in o.data.vertices] if o.type=='MESH' else [],[m.name if m else None for m in o.data.materials] if hasattr(o.data,'materials') else [])).encode()).hexdigest()
protected={o.name:sig(o) for o in sc.objects if not o.name.startswith('ROOM7_') and not o.get('web_exclude') and not o.hide_render}
xy=.66;zs=(2.05+.82)/(2.35+.82)
transform=Matrix(((xy,0,0,0),(0,xy,0,0),(0,0,zs,-.82*(1-zs)),(0,0,0,1)))
changed=[]
for o in sc.objects:
 if o.name.startswith('ROOM7_') and not o.hide_render and not o.get('web_exclude'):o.matrix_world=transform@o.matrix_world;changed.append(o.name)
bpy.context.view_layer.update();assert all(sig(sc.objects[n])==v for n,v in protected.items()),'Bench or apparatus changed'
proof={'revision':'compact-bay-r8','backup':backup,'roomWidthM':7.6*xy,'roomDepthM':5.4*xy,'roomHeightM':2.87,'benchAndApparatusUnchanged':True,'roomObjectsAdjusted':len(changed),'frontOpen':True}
sc['compact_room_revision']=json.dumps(proof,ensure_ascii=False)
v=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=original)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(BASE,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
p=os.path.join(BASE,'assets','models',kind+'.json');meta=json.load(open(p,encoding='utf-8'));meta['roomEnvironment']={**meta.get('roomEnvironment',{}),'revision':'compact-bay-r8','widthM':proof['roomWidthM'],'depthM':proof['roomDepthM']};json.dump(meta,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
json.dump(proof,open(os.path.join(BASE,'verification',kind+'-compact-bay.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('COMPACT_BAY_COMPLETE',kind)
