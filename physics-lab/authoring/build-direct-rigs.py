"""Run through Blender MCP: preserve photographs' shapes, create pivots and export separate rigs."""
import bpy, os, json, math
from mathutils import Vector
BASE=r'D:\yanjing\06 兰州大学 物理学院\仿真交付\照片还原V3'
DEST=r'D:\yanjing\06 兰州大学 物理学院\仿真交付\部件交互V4'
OUT=r'D:\yanjing\97 projects\物小智-landa\physics-lab\assets\models'
os.makedirs(DEST,exist_ok=True);os.makedirs(OUT,exist_ok=True)
original=bpy.context.window.scene

def make(kind,filename):
    filepath=os.path.join(BASE,filename)
    if os.path.normcase(bpy.data.filepath)==os.path.normcase(filepath):
        source=bpy.context.scene;scene=bpy.data.scenes.new('设备直接交互_'+kind);mapping={}
        for o in source.objects:
            clone=o.copy();scene.collection.objects.link(clone);mapping[o]=clone
        for o,clone in mapping.items():
            mw=o.matrix_world.copy();clone.parent=mapping.get(o.parent);clone.matrix_world=mw
        for k,v in source.items():
            try:scene[k]=v
            except:pass
        scene.world=source.world;scene.camera=mapping.get(source.camera)
    else:
        with bpy.data.libraries.load(filepath,link=False) as (src,dst):dst.scenes=src.scenes
        scene=dst.scenes[0]
    bpy.context.window.scene=scene;bpy.context.view_layer.update()
    if kind=='gamma':
        for o in list(scene.objects):
            if o.name.startswith(('吸收片参数记录表','记录表标题','表格横线','表格竖线')):bpy.data.objects.remove(o,do_unlink=True)
    env={};exec(open(r'D:\yanjing\97 projects\物小智-landa\physics-lab\authoring\laboratory-environment.py',encoding='utf-8').read(),env);env['build_environment'](scene)
    dg=bpy.context.evaluated_depsgraph_get()
    def bounds(objects):
        pts=[]
        for o in objects:
            eo=o.evaluated_get(dg);me=eo.to_mesh()
            if me:
                pts.extend(o.matrix_world@v.co for v in me.vertices);eo.to_mesh_clear()
        lo=Vector(tuple(min(p[i] for p in pts) for i in range(3)));hi=Vector(tuple(max(p[i] for p in pts) for i in range(3)))
        return lo,hi
    rigs={};descriptions={}
    def pivot(name,objects,axis=(0,1,0),gesture='rotate',parent=None,location=None):
        if not objects:return None
        lo,hi=bounds(objects);center=Vector(location) if location is not None else (lo+hi)/2
        e=bpy.data.objects.new('WEB_'+name,None);scene.collection.objects.link(e);e.empty_display_type='PLAIN_AXES';e.empty_display_size=.025;e.location=center
        bpy.context.view_layer.update()
        if parent:
            mw=e.matrix_world.copy();e.parent=parent;e.matrix_world=mw
            bpy.context.view_layer.update()
        e['interaction']=name;e['gesture']=gesture;e['axis_web']=[axis[0],axis[2],-axis[1]]
        for o in objects:
            mw=o.matrix_world.copy();o.parent=e;o.matrix_world=mw;o['web_part']=name
        rigs[name]=e;descriptions[name]={'gesture':gesture,'axis':[axis[0],axis[2],-axis[1]],'pivot':[center.x,center.z,-center.y]}
        return e
    objs=list(scene.objects)
    if kind=='gamma':
        # Old native demo scripts rotated these world-coordinate meshes about origin.
        # Restore their authored local basis before installing independent pivots.
        for o in objs:
            if o.get('v_role') in ['hv','gain','upper','lower']:o.rotation_euler=(0,0,0)
        bpy.context.view_layer.update()
        for role in ['hv','gain','upper','lower','power']:
            objects=[o for o in objs if o.get('v_role')==role]
            p=pivot(role,objects,axis=(1,0,0) if role=='power' else (0,-1,0),gesture='rocker' if role=='power' else 'rotate')
            if p and role!='power':
                c=p.constraints.new('LIMIT_ROTATION');c.owner_space='LOCAL';c.use_limit_y=True;c.min_y=-math.tau*10;c.max_y=math.tau*10
                p['mapping_note']='Teaching response; not a certified instrument dial calibration'
        arms=sorted([o for o in objs if o.name.startswith('镊子臂')],key=lambda o:bounds([o])[0].x)
        # Group by the actual tail positions, retaining each of the three photographed tools.
        pins=sorted([o for o in objs if o.name.startswith('镊子尾端铆点')],key=lambda o:o.matrix_world.translation.x)
        for i,pin in enumerate(pins):
            near=[a for a in arms if abs(((sum(bounds([a]),Vector())/2).x)-pin.matrix_world.translation.x)<.008]
            tool=pivot('tweezers_'+str(i),[pin],axis=(0,0,1),gesture='tool',location=pin.matrix_world.translation)
            for j,arm in enumerate(sorted(near,key=lambda o:bounds([o])[0].x)):
                pivot('tweezer_'+str(i)+'_arm_'+str(j),[arm],axis=(0,0,1),gesture='spring',parent=tool,location=pin.matrix_world.translation)
        for o in objs:
            if o.name.startswith('库存片_'):
                import re
                match=re.match(r'库存片_(Al|Cu|Pb)_(\d+)',o.name);pivot('plate_'+match[1]+'_'+match[2],[o],gesture='carry')
            elif o.name.startswith('电压显示窗'):o['web_role']='hv_display'
        # The first selectable plate must be on top of the physical stock stack.
        for material,count,thickness in [('Al',7,.00954),('Cu',10,.002875),('Pb',7,.00168)]:
            for i in range(count):
                name='plate_'+material+'_'+str(i).zfill(2);rig=rigs[name]
                rig.location.z=.002+(count-i-.5)*thickness
                descriptions[name]['pivot'][1]=rig.location.z
    else:
        probe=next((o for o in scene.objects if o.name.startswith('探测器滑台')),None)
        if probe:
            probe['interaction']='probe';probe['gesture']='rail';rigs['probe']=probe
            descriptions['probe']={'gesture':'rail','axis':[1,0,0],'pivot':[probe.matrix_world.translation.x,probe.matrix_world.translation.z,-probe.matrix_world.translation.y]}
            for o in probe.children:o['web_part']='probe'
        cover=next((o for o in scene.objects if o.name.startswith('V3防护罩总成')),None)
        if cover:
            cover['interaction']='cover';cover['gesture']='lift';rigs['cover']=cover
            descriptions['cover']={'gesture':'lift','axis':[0,1,0],'pivot':[cover.location.x,cover.location.z,-cover.location.y]}
            for o in cover.children:o['web_part']='cover'
        pivot('pump',[o for o in objs if '泵电源红色开关' in o.name],axis=(1,0,0),gesture='rocker')
    bpy.context.view_layer.update()
    scene['web_interaction_version']=4
    scene['web_rig_manifest']=json.dumps(descriptions,ensure_ascii=False)
    rigfile=os.path.join(DEST,'γ射线吸收_部件交互V4.blend' if kind=='gamma' else '相对论效应_部件交互V4.blend')
    bpy.data.libraries.write(rigfile,{scene},fake_user=True,compress=True)
    # Reuse the tested evaluated geometry exporter, adding part parents rather than flattening them.
    source=open(r'D:\yanjing\97 projects\物小智-landa\physics-lab\authoring\export-modern-blender.py',encoding='utf-8').read()
    source=source[:source.index("export_model(bpy.context.scene,'relativity')")]
    namespace={};exec(source,namespace);namespace['OUT']=OUT
    namespace['DIRECT_RIGS']=rigs;namespace['DIRECT_DESCRIPTIONS']=descriptions
    namespace['export_model'](scene,kind)
    bpy.context.window.scene=original;bpy.data.scenes.remove(scene)
    print(json.dumps({'kind':kind,'rigs':list(rigs),'file':rigfile},ensure_ascii=False))

try:
    make('relativity','相对论效应_照片形状还原.blend')
    make('gamma','γ射线吸收_照片形状还原.blend')
finally:bpy.context.window.scene=original
