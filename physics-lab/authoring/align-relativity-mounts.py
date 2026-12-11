import bpy,os,json,datetime
from mathutils import Vector
assert bpy.data.filepath.endswith('相对论效应_部件交互V4.blend')
sc=bpy.context.scene
backup=r'D:\yanjing\97 projects\物小智-landa\physics-lab\authoring\backups'
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(backup,'relativity-before-ruler-mount-alignment-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
for o in list(sc.objects):
 if o.name.startswith(('R5_左支座','R5_左底板固定','R5_左槽','R5_右支座','R5_右盖板','源夹持块','源夹持螺钉')):
  o.hide_render=True;o.hide_set(True);o['superseded_by']='R6 ruler-registered compact mounts'
cream=next(m for m in bpy.data.materials if m.name.startswith('烤漆_暖白'))
steel=bpy.data.materials['R5_压板拉丝金属'];dark=bpy.data.materials['R5_螺钉内六角'];washer=bpy.data.materials['R5_垫圈金属'];amber=bpy.data.materials['R5_定位圆环']
zero=-.695
def X(cm):return zero+.01*cm
def assign(o,m):o.data.materials.append(m);o['web_part']='static';return o
def box(name,loc,dim,m=cream,bevel=.0006):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name='R6_'+name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:mod=o.modifiers.new('细倒角','BEVEL');mod.width=bevel;mod.segments=2
 return assign(o,m)
def prism(name,poly,xa,xb,m=cream):
 vs=[(x,y,z) for x in [xa,xb] for y,z in poly];n=len(poly);fs=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 me=bpy.data.meshes.new('R6_'+name);me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new('R6_'+name,me);sc.collection.objects.link(o);return assign(o,m)
def cyl(name,x,y,z,r,d,m,verts=32):
 bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=d,location=(x,y,z));o=bpy.context.object;o.name='R6_'+name;return assign(o,m)
def screw(name,x,y,z,r=.002):
 cyl(name+'_垫圈',x,y,z,r*1.3,.0007,washer);cyl(name+'_圆头',x,y,z+.00065,r,.0013,steel);cyl(name+'_六角沉孔',x,y,z+.00135,r*.46,.00015,dark,6)
# Separate left fixed block, ending well behind the rear rail (rear rail edge y=.0215).
leftblock=box('左独立固定块',(X(5.3),.070,.063),(.040,.052,.038))
box('左固定块薄盖板',(X(5.3),.070,.0835),(.043,.055,.003))
for cm in [3.6,7.0]:
 for y in [.0475,.0925]:screw('左固定块盖板螺钉',X(cm),y,.0853,r=.0014)
# Compact channel at about 10 cm: not one large base plate extending toward the rail.
c=X(10.5)
box('左短压板后支撑',(c,.118,.083),(.042,.012,.069))
box('左压板小底脚',(c,.097,.046),(.048,.055,.008))
for xa in [c-.022,c+.018]:prism('左压板短支撑筋',[(.059,.05),(.12,.05),(.12,.115),(.102,.115)],xa,xa+.004)
# Chamfered channel floor, 60mm front/back length, open front end.
outline=[(c-.019,.057),(c+.019,.057),(c+.022,.062),(c+.022,.117),(c-.022,.117),(c-.022,.062)]
verts=[(x,y,z) for z in [.114,.118] for x,y in outline];n=len(outline);faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
me=bpy.data.meshes.new('R6_短槽压板');me.from_pydata(verts,[],faces);me.update();plate=bpy.data.objects.new('R6_短槽形压板底',me);sc.collection.objects.link(plate);assign(plate,cream)
for cm in [8.2,12.8]:box('左短槽侧边',(X(cm),.087,.124),(.003,.060,.012),steel)
for y in [.078,.100]:screw('左短压板双螺钉',c,y,.119,r=.0042)
# Right fixed block aligns near 43cm, not beyond the 47cm end of the ruler.
box('右固定块底脚',(X(43),.073,.046),(.052,.072,.008))
rightblock=box('右独立固定块',(X(43),.073,.070),(.042,.054,.040))
box('右固定块薄盖板',(X(43),.072,.092),(.045,.058,.004))
for cm in [41.25,44.75]:
 for y in [.048,.096]:screw('右固定块盖板螺钉',X(cm),y,.0945,r=.0014)
cyl('右固定块定位圆环',X(41.5),.115,.096,.0105,.0025,amber)
cyl('右固定块定位圆环内芯',X(41.5),.115,.0975,.0075,.0015,cream)
bpy.context.view_layer.update()
report={'revision':'R6','basis':'Photographic estimates from 2b8,416,49c images; intervals are approximate, not measured registration','rulerZeroWorld':zero,'leftBlockCenterCm':5.3,'leftBlockRangeCm':[3.3,7.3],'leftPlateCenterCm':10.5,'leftPlateRangeCm':[8.05,12.95],'leftScrewCenterCm':[10.5,10.5],'leftChannelLengthMm':60,'leftScrewSpacingMm':22,'rightBlockCenterCm':43,'rightBlockRangeCm':[40.9,45.1],'rightRingCenterCm':41.5,'rearRailEdgeY':.0215,'leftFixedBlockRailGapMm':21,'rightFixedBlockRailGapMm':15.5,'leftPlateRailGapMm':35.5}
sc['mount_alignment']=json.dumps(report,ensure_ascii=False)
versions=bpy.context.preferences.filepaths.save_version
try:bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=versions
json.dump(report,open(r'D:\yanjing\97 projects\物小智-landa\physics-lab\verification\relativity-mount-alignment.json','w',encoding='utf-8'),ensure_ascii=False,indent=2)
print(json.dumps(report,ensure_ascii=False))
