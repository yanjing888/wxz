"""Execute through Blender MCP. Export evaluated photo models without editing source files."""
import bpy, json, os
from mathutils import Vector
BASE = r'D:\yanjing\06 兰州大学 物理学院\仿真交付\照片还原V3'
OUT = r'D:\yanjing\97 projects\物小智-landa\physics-lab\assets\models'
os.makedirs(OUT, exist_ok=True)

def export_model(source, kind):
    original = bpy.context.window.scene
    bpy.context.window.scene = source
    dg = bpy.context.evaluated_depsgraph_get()
    target = bpy.data.scenes.new('WEB_EXPORT_'+kind)
    groups, mats, report = {}, {}, []
    direct_rigs=globals().get('DIRECT_RIGS',{})
    def material(old):
        key = old.name if old else 'default'
        if key in mats: return mats[key]
        m = bpy.data.materials.new('WEB_'+key); m.use_nodes = True
        bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        col = tuple(old.diffuse_color) if old else (.5,.5,.5,1)
        if old and old.use_nodes:
            ob = next((n for n in old.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if ob: col = tuple(ob.inputs['Base Color'].default_value)
        alpha = 1.
        if '亚克力' in key or '透明' in key:
            alpha = .09 if '厚边' not in key else .55
            col = (.73,.85,.88,alpha)
        bs.inputs['Base Color'].default_value = (*col[:3],alpha)
        bs.inputs['Alpha'].default_value = alpha
        bs.inputs['Roughness'].default_value = .82
        bs.inputs['Metallic'].default_value = 0
        bs.inputs['Specular IOR Level'].default_value = .05
        if '手套R3' in key and old and old.use_nodes:
            glove_bs=next((n for n in old.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if glove_bs:
                for socket in ['Roughness','Metallic','Specular IOR Level']:
                    bs.inputs[socket].default_value=glove_bs.inputs[socket].default_value
        if key.startswith('ROOM5_') and old and old.use_nodes:
            door_bs=next((n for n in old.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if door_bs:
                col=tuple(door_bs.inputs['Base Color'].default_value);alpha=door_bs.inputs['Alpha'].default_value
                bs.inputs['Base Color'].default_value=(*col[:3],alpha);bs.inputs['Alpha'].default_value=alpha
                for socket in ['Roughness','Metallic','Specular IOR Level']:bs.inputs[socket].default_value=door_bs.inputs[socket].default_value
        if alpha < 1:
            try: m.surface_render_method='BLENDED'
            except: pass
        m.diffuse_color = (*col[:3],alpha)
        mats[key]=m
        return m
    try:
        for o in source.objects:
            if o.get('web_exclude'): continue
            if o.type not in {'MESH','CURVE','FONT'}: continue
            if kind=='gamma' and o.name.startswith(('吸收片参数记录表','记录表标题','表格横线','表格竖线')) and not o.get('web_preserve_texture'): continue
            if o.get('web_preserve_texture'): continue
            if o.hide_render and not o.name.startswith('库存片_'): continue
            if o.name.startswith(('V2吸收片','V3理论径迹','V3探头活动电缆','V2能谱','V3能谱')): continue
            role = o.get('v_role','')
            if role=='wheel': role='probe'
            if role=='scope': role='scope' if 'ThinkVision屏幕' in o.name else 'keyboard'
            if role=='pump' and '红色开关' not in o.name: role=''
            if o.parent and o.parent.name=='探测器滑台': role='probe'
            if o.parent and o.parent.name=='V3防护罩总成': role='cover'
            if '毫米刻度' in o.name or '标尺' in o.name and role!='probe': role='scale'
            if o.name.startswith('库存片_'): role=o.name
            if '镊子' in o.name: role='tweezers'
            if '透明圆托盘' in o.name: role='tray'
            if '丝杆' in o.name and '轴承' not in o.name: role='screw'
            if direct_rigs:role=o.get('web_part') or o.get('web_role') or role
            role=role or 'static'
            eo=o.evaluated_get(dg)
            mesh=eo.to_mesh()
            if not mesh: continue
            mesh.calc_loop_triangles()
            for tri in mesh.loop_triangles:
                old=mesh.materials[tri.material_index] if tri.material_index<len(mesh.materials) else None
                mat=material(old); key=(role,mat.name)
                if key not in groups: groups[key]={'v':[],'f':[],'smooth':[],'mat':mat}
                g=groups[key]; start=len(g['v'])
                matrix=o.matrix_world
                if role in direct_rigs:matrix=direct_rigs[role].matrix_world.inverted() @ matrix
                g['v'].extend([tuple(matrix @ mesh.vertices[i].co) for i in tri.vertices])
                g['f'].append((start,start+1,start+2));g['smooth'].append(mesh.polygons[tri.polygon_index].use_smooth)
            eo.to_mesh_clear()
        parents={}
        for name,rig in direct_rigs.items():
            parent=bpy.data.objects.new('PART_'+name,None);target.collection.objects.link(parent);parent.matrix_world=rig.matrix_world.copy()
            parent['interaction']=name;parent['gesture']=rig.get('gesture','');parents[name]=parent
        for name,rig in direct_rigs.items():
            if rig.parent in direct_rigs.values():
                parent_name=next(k for k,v in direct_rigs.items() if v==rig.parent)
                mw=parents[name].matrix_world.copy();parents[name].parent=parents[parent_name];parents[name].matrix_world=mw
        for (role,matname),g in groups.items():
            me=bpy.data.meshes.new(role);me.from_pydata(g['v'],[],g['f']);me.materials.append(g['mat'])
            for p,sm in zip(me.polygons,g['smooth']): p.use_smooth=sm
            if role=='gloves':
                # The exporter builds triangle corners separately; weld the glove surface
                # so smooth shading survives instead of drawing every triangle edge.
                import bmesh
                bm=bmesh.new();bm.from_mesh(me)
                bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-7)
                bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
                bm.to_mesh(me);bm.free()
                for polygon in me.polygons:polygon.use_smooth=True
            obj=bpy.data.objects.new(role+'_'+matname,me);target.collection.objects.link(obj)
            if role in parents:obj.parent=parents[role]
            obj['interaction']=role
            report.append({'role':role,'triangles':len(g['f'])})
        # Keep reference-paper UVs and the original photographed writing intact.
        for o in source.objects:
            if not o.get('web_preserve_texture') or o.hide_render: continue
            obj=o.copy();obj.data=o.data.copy();target.collection.objects.link(obj)
            obj.parent=None;obj.matrix_world=o.matrix_world.copy();obj['interaction']=o.get('web_role') or o.get('v_role') or 'static'
            report.append({'role':obj['interaction'],'triangles':sum(len(p.vertices)-2 for p in obj.data.polygons)})
        screen=next(o for o in source.objects if 'ThinkVision屏幕' in o.name)
        corners=[screen.matrix_world@Vector(v) for v in screen.bound_box]
        screen_box=[[min(v[i] for v in corners) for i in range(3)],[max(v[i] for v in corners) for i in range(3)]]
        meta={'kind':kind,'source':os.path.join(BASE,'相对论效应_照片形状还原.blend' if kind=='relativity' else 'γ射线吸收_照片形状还原.blend'),'screen':screen_box,'roles':sorted(set(r['role'] for r in report)),
              'probeX':22,'initialProbeWorld':list(next(o for o in source.objects if o.name.startswith('探测器滑台')).matrix_world.translation) if kind=='relativity' else None,
              'plateCenter':list(source.get('plate_center',[])), 'objects':len(report),'triangles':sum(r['triangles'] for r in report),
              'rigs':globals().get('DIRECT_DESCRIPTIONS',{})}
        bpy.context.window.scene=target
        bpy.context.view_layer.update()
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,kind+'.glb'),export_format='GLB',use_active_scene=True,export_extras=True,export_cameras=False,export_lights=False,export_yup=True,
            export_draco_mesh_compression_enable=True,export_draco_position_quantization=20,export_draco_normal_quantization=12)
        with open(os.path.join(OUT,kind+'.json'),'w',encoding='utf-8') as f:json.dump(meta,f,ensure_ascii=False,indent=2)
        print(json.dumps(meta,ensure_ascii=False))
    finally:
        bpy.context.window.scene=original
        objs=list(target.objects)
        bpy.data.scenes.remove(target)
        for o in objs:
            me=o.data;bpy.data.objects.remove(o,do_unlink=True)
            if me and me.users==0:bpy.data.meshes.remove(me)
        for m in mats.values():
            if m.users==0:bpy.data.materials.remove(m)

export_model(bpy.context.scene,'relativity')
with bpy.data.libraries.load(os.path.join(BASE,'γ射线吸收_照片形状还原.blend'),link=False) as (src,dst):
    dst.scenes=src.scenes
gamma=dst.scenes[0]
try: export_model(gamma,'gamma')
finally: bpy.data.scenes.remove(gamma)
