import bpy,os,json,datetime,math
from mathutils import Vector,Matrix
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity'
assert not sc.get('room_revision_r2')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups',kind+'-before-room-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
sc.frame_set(1)
for o in sc.objects:
 if o.name.startswith(('左侧墙','后墙','实验室地面','地砖纵缝','地砖横缝')):o.hide_render=True;o.hide_set(True)
def material(name,col):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*col,1);bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*col,1);bs.inputs['Roughness'].default_value=.9;return m
wall=material('R2_浅灰实验室墙',(.72,.76,.75));wall.use_backface_culling=True
floor=material('R2_实验室地砖',(.47,.54,.55));line=material('R2_地砖接缝',(.31,.37,.38))
def mesh(name,verts,faces,mat,role):
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.materials.append(mat);o=bpy.data.objects.new(name,me);sc.collection.objects.link(o);o['web_role']=role;return o
z0=-.82;z1=2.45;xl=-3.8;xr=3.8;yf=-3.2;yb=2.2
# Inward-facing wall planes: the web viewer culls their outside faces for observation.
mesh('R2_后墙',[ (xl,yb,z0),(xr,yb,z0),(xr,yb,z1),(xl,yb,z1)],[(0,1,2,3)],wall,'room_wall_back')
mesh('R2_前墙',[ (xr,yf,z0),(xl,yf,z0),(xl,yf,z1),(xr,yf,z1)],[(0,1,2,3)],wall,'room_wall_front')
mesh('R2_左整墙',[ (xl,yf,z0),(xl,yb,z0),(xl,yb,z1),(xl,yf,z1)],[(0,1,2,3)],wall,'room_wall_left')
mesh('R2_右整墙',[ (xr,yb,z0),(xr,yf,z0),(xr,yf,z1),(xr,yb,z1)],[(0,1,2,3)],wall,'room_wall_right')
mesh('R2_完整地面',[(xl,yf,z0),(xr,yf,z0),(xr,yb,z0),(xl,yb,z0)],[(0,1,2,3)],floor,'environment')
verts=[];faces=[]
def strip(a,b,c,d):
 i=len(verts);verts.extend([a,b,c,d]);faces.append((i,i+1,i+2,i+3))
for i in range(1,19):
 x=xl+i*.4;strip((x-.001,yf,z0+.0003),(x+.001,yf,z0+.0003),(x+.001,yb,z0+.0003),(x-.001,yb,z0+.0003))
for i in range(1,14):
 y=yf+i*.4;strip((xl,y-.001,z0+.0003),(xr,y-.001,z0+.0003),(xr,y+.001,z0+.0003),(xl,y+.001,z0+.0003))
mesh('R2_统一地砖接缝',verts,faces,line,'environment')
if kind=='relativity':
 cover=next(o for o in sc.objects if o.get('interaction')=='cover');children=list(cover.children);worlds={o:o.matrix_world.copy() for o in children}
 pts=[o.matrix_world@Vector(c) for o in children if o.type=='MESH' for c in o.bound_box]
 hinge=Vector(((min(p.x for p in pts)+max(p.x for p in pts))/2,max(p.y for p in pts),min(p.z for p in pts)))
 mw=cover.matrix_world.copy();mw.translation=hinge;cover.matrix_world=mw;bpy.context.view_layer.update()
 for o in children:o.matrix_world=worlds[o]
 bpy.context.view_layer.update()
 for f,angle in [(1,0),(30,-100),(60,0)]:cover.rotation_euler.x=math.radians(angle);cover.keyframe_insert(data_path='rotation_euler',frame=f)
 sc.frame_set(1)
 manifest=json.loads(sc['web_rig_manifest']);manifest['cover'].update(gesture='hinged-cover',pivot=list(hinge),openAngleDegrees=-100,hingeBasis='rear lower edge; teaching animation, not verified hardware hinge');manifest['cover'].pop('openOffset',None);sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
sc['room_revision_r2']=json.dumps({'walls':4,'floorBounds':[xl,xr,yf,yb],'webExteriorFaces':'culled to allow cutaway observation'},ensure_ascii=False)
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-relativity-current.py' if kind=='relativity' else 'export-computer-current.py'),encoding='utf-8').read())
print('ROOM_AND_COVER_COMPLETE',kind)
