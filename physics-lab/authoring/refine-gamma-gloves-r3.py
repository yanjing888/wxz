import bpy,math,os,json,datetime,shutil,bmesh
from mathutils import Vector,Matrix
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert 'γ射线吸收_部件交互V4.blend' in bpy.data.filepath
assert sc.get('glove_model_revision') in ['R2','R3']
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S');backup=os.path.join(base,'authoring','backups','gamma-before-gloves-r3-'+stamp+'.blend')
bpy.ops.wm.save_as_mainfile(filepath=backup,copy=True)
for f in ['gamma.glb','gamma.json']:shutil.copy2(os.path.join(base,'assets','models',f),os.path.join(base,'authoring','backups','gloves-r3-'+stamp+'-'+f))
rig=next(o for o in sc.objects if o.get('interaction')=='gloves');sc.frame_set(1)
for o in list(rig.children):
 if o.name.startswith('R3_手套'):bpy.data.objects.remove(o,do_unlink=True)
 else:o.hide_render=True;o.hide_set(True)
rig.location=(.11,-.265,.003);bpy.context.view_layer.update()
def material(name,color,rough):
 mat=bpy.data.materials.get(name) or bpy.data.materials.new(name);mat.use_nodes=True
 bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Specular IOR Level'].default_value=.32
 mat.diffuse_color=(*color,1);return mat
blue=material('手套R3_哑光蓝色橡胶',(.045,.19,.34),.59);inner=material('手套R3_袖口内侧',(.027,.115,.21),.76)
def mesh(name,verts,faces,mat=None):
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update();o=bpy.data.objects.new(name,me);sc.collection.objects.link(o)
 if mat:me.materials.append(mat)
 for p in me.polygons:p.use_smooth=True
 return o
# Tubular lofts are flattened soft shells, joined into a continuous palm and fingers.
def loft(name,rings,n=32):
 verts=[];faces=[]
 for x,y,z,rx,rz in rings:
  for j in range(n):
   a=2*math.pi*j/n;verts.append((x+rx*math.cos(a),y,z+rz*math.sin(a)))
 for k in range(len(rings)-1):
  for j in range(n):faces.append((k*n+j,k*n+(j+1)%n,(k+1)*n+(j+1)%n,(k+1)*n+j))
 faces.extend([tuple(range(n-1,-1,-1)),tuple((len(rings)-1)*n+j for j in range(n))]);return mesh(name,verts,faces)
lengths=[.067,.081,.074,.057];centers=[-.030,-.010,.011,.030];splays=[-.009,-.003,.005,.013]
for side,offset,mirror,angle,shiftY in [('左',-.064,-1,.12,.003),('右',.064,1,-.065,-.008)]:
 pieces=[loft('掌部',[ (0,y,z,rx,rz) for y,rx,rz,z in [(-.067,.031,.0025,.004),(-.047,.030,.0026,.004),(-.025,.035,.0033,.0045),(0,.040,.0042,.005),(.022,.038,.0035,.0055),(.040,.032,.0029,.005)] ])]
 for i,(x,length,splay) in enumerate(zip(centers,lengths,splays)):
  rings=[]
  for j in range(17):
   t=j/16;y=.031+length*t;rx=(.0092 if i!=3 else .0078)*(1-.23*t)
   if t>.86:rx*=max(.025,math.sqrt(max(0,1-((t-.86)/.14)**2)))
   rz=(.0030-.0008*t)*max(.04,rx/.008)
   z=.005+.0011*math.sin(t*math.pi)+(.0005 if side=='右' else 0)*math.sin(t*5+i)
   rings.append((x+splay*t,y,z,rx,rz))
  pieces.append(loft('手指',rings))
 # Thumb curves outward from the heel of the palm, with a narrow web at its base.
 verts=[];faces=[];n=32
 for j in range(19):
  t=j/18;x=-.026-.037*t;y=-.018+.048*t+.006*math.sin(t*math.pi);z=.0045+.0015*math.sin(t*math.pi)
  tangent=Vector((-.037,.048+.006*math.pi*math.cos(t*math.pi),0)).normalized();cross=Vector((tangent.y,-tangent.x,0));radius=.012*(1-.48*t)
  if t>.84:radius*=max(.03,math.sqrt(max(0,1-((t-.84)/.16)**2)))
  for k in range(n):
   a=2*math.pi*k/n;p=Vector((x,y,z))+cross*(radius*math.cos(a))+Vector((0,0,.0030*math.sin(a)*(radius/.01)));verts.append(tuple(p))
 for j in range(18):
  for k in range(n):faces.append((j*n+k,j*n+(k+1)%n,(j+1)*n+(k+1)%n,(j+1)*n+k))
 faces.extend([tuple(range(n-1,-1,-1)),tuple(18*n+k for k in range(n))]);pieces.append(mesh('拇指',verts,faces))
 bpy.ops.object.select_all(action='DESELECT')
 for o in pieces:o.select_set(True)
 o=pieces[0];bpy.context.view_layer.objects.active=o;bpy.ops.object.join();o.name='R3_手套'+side+'_薄壁掌指'
 rem=o.modifiers.new('掌指连续过渡','REMESH');rem.mode='VOXEL';rem.voxel_size=.00085;rem.use_smooth_shade=True;bpy.ops.object.modifier_apply(modifier=rem.name)
 sm=o.modifiers.new('柔化指缝','SMOOTH');sm.factor=.55;sm.iterations=4;bpy.ops.object.modifier_apply(modifier=sm.name)
 # Open wrist, avoiding a closed pillow underneath the cuff opening.
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.00001,plane_co=(0,-.056,0),plane_no=(0,1,0),clear_inner=True);bm.to_mesh(o.data);bm.free()
 for v in o.data.vertices:
  x,y,z=v.co
  top=max(0,min(1,(z-.005)/.0025));wrinkle=0
  if top>0:
   # Fine depressed creases, with soft raised edges, across relaxed joints and wrist.
   for cy,tilt,width,amp in [(-.043,.10,.0020,.0010),(-.034,-.12,.0018,.00075),(-.019,.22,.0019,.00065),(.005,-.18,.0021,.00065)]:
    d=(y-cy-tilt*x)/width;wrinkle+=amp*(.35*math.exp(-((d-1.8)/.8)**2)-math.exp(-d*d))*math.exp(-(x/.034)**6)
   for i,(cx,L,sp) in enumerate(zip(centers,lengths,splays)):
    t=(y-.031)/L;dx=x-cx-sp*t
    if .1<t<.9 and abs(dx)<.010:
     for joint in [.32,.62]:
      d=(t-joint)*L/.0017;wrinkle-=.00046*math.exp(-d*d)*math.exp(-(dx/.007)**4)
   z+=top*wrinkle
  # Wrinkled latex surface; millimetre-scale variation, not an inflated hand.
  z+=top*.000025*math.sin(x*650+y*180)*math.sin(y*490)*math.exp(-((y+.03)/.085)**4)
  z+=top*.0022*math.exp(-((x+.014)/.023)**2-((y+.006)/.031)**2)
  z+=top*.0014*math.exp(-((x-.016)/.018)**2-((y-.020)/.018)**2)
  v.co=(x*mirror,y,max(.0007,z))
 # Mirroring vertices requires reversing winding so both hands shade identically.
 if mirror<0:
  bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.reverse_faces(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free()
 o.data.materials.clear();o.data.materials.append(blue)
 dec=o.modifiers.new('网页网格优化','DECIMATE');dec.ratio=.34;bpy.ops.object.modifier_apply(modifier=dec.name)
 for p in o.data.polygons:p.use_smooth=True
 o.parent=rig;o.matrix_parent_inverse=Matrix.Identity(4);o.location=(offset,shiftY,0);o.rotation_euler.z=angle;o['web_part']='gloves'
 # Flared, hollow, thin cuff; inner surface and narrow rolled rim are separately shaded.
 verts=[];faces=[];n=80
 cuffRings=[(-.056,.031,.0026,.004),(-.065,.032,.0028,.004),(-.078,.035,.0031,.0045),(-.081,.0352,.0034,.0045),(-.0815,.0345,.0027,.0045),(-.078,.0338,.0024,.0045),(-.065,.0308,.0021,.004),(-.056,.0298,.0019,.004)]
 for k,(y,rx,rz,z) in enumerate(cuffRings):
  for j in range(n):
   a=2*math.pi*j/n;wav=.00032*math.sin(7*a+.4);xx=(rx+wav)*math.cos(a);zz=z+(rz+.0002*math.sin(5*a))*math.sin(a);verts.append((xx*mirror,y+.0005*math.sin(3*a),max(.0006,zz)))
 for k in range(len(cuffRings)-1):
  for j in range(n):faces.append((k*n+j,k*n+(j+1)%n,(k+1)*n+(j+1)%n,(k+1)*n+j))
 cuff=mesh('R3_手套'+side+'_柔软开口袖口',verts,faces,blue);cuff.data.materials.append(inner)
 for p in cuff.data.polygons:
  if p.index>=4*n:p.material_index=1
 if mirror<0:
  bm=bmesh.new();bm.from_mesh(cuff.data);bmesh.ops.reverse_faces(bm,faces=list(bm.faces));bm.to_mesh(cuff.data);bm.free()
 cuff.parent=rig;cuff.matrix_parent_inverse=Matrix.Identity(4);cuff.location=(offset,shiftY,0);cuff.rotation_euler.z=angle;cuff['web_part']='gloves'
sc['glove_model_revision']='R3';manifest=json.loads(sc['web_rig_manifest']);manifest['gloves']['pivot']=list(rig.location);manifest['gloves']['modelRevision']='R3';sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
bpy.context.view_layer.update()
proof={'revision':'R3','description':'thin relaxed nitrile-like gloves; tapered fingers, curved thumb/web, open flared cuff, shallow joint/wrist creases, asymmetric placement','location':list(rig.location),'visibleMeshes':[o.name for o in rig.children if not o.hide_render],'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in rig.children if o.type=='MESH' and not o.hide_render),'backup':backup}
sc['glove_detail_revision']=json.dumps(proof,ensure_ascii=False)
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
json.dump(proof,open(os.path.join(base,'verification','gamma-gloves-r3.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=2);print('GLOVE_R3_COMPLETE',json.dumps(proof,ensure_ascii=False))
