import bpy,os,json,datetime
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab';sc=bpy.context.scene
assert 'γ射线吸收_部件交互V4.blend' in bpy.data.filepath
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base,'authoring','backups','gamma-before-clean-paper-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.blend'),copy=True)
o=bpy.data.objects['桌面_电子材料参数表'];mat=bpy.data.materials.new('新样品几何参数_清晰重排表格');mat.use_nodes=True;bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Roughness'].default_value=.9;tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(os.path.join(base,'assets','reference','material-geometry-clean.png'),check_existing=True);tex.image.pack();mat.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color']);o.data.materials.clear();o.data.materials.append(mat);o['web_preserve_texture']=True;sc['sample_paper_revision']='clean-transcription-20261211'
v=bpy.context.preferences.filepaths.save_version
try:
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
finally:bpy.context.preferences.filepaths.save_version=v
exec(open(os.path.join(base,'authoring','export-computer-current.py'),encoding='utf-8').read())
p=os.path.join(base,'assets','models','gamma.json');meta=json.load(open(p,encoding='utf-8'));meta.pop('materialSheetPhoto',None);meta['materialSheetRevision']='clean-transcription-20261211';json.dump(meta,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
