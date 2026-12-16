"""Generic teaching laboratory; not a surveyed replica of a particular university room."""
import bpy
def build_environment(scene):
    def mat(name,color):
        m=bpy.data.materials.new(name);m.use_nodes=True;n=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');n.inputs['Base Color'].default_value=(*color,1);n.inputs['Roughness'].default_value=.85;n.inputs['Specular IOR Level'].default_value=.05;return m
    wall=mat('实验室浅灰墙',(.73,.77,.76));floor=mat('实验室灰色地砖',(.35,.40,.41));seam=mat('地砖缝',(.25,.29,.30));frame=mat('桌架深灰钢',(.13,.17,.18));cabinet=mat('实验台灰蓝柜',(.29,.40,.43));white=mat('窗框乳白',(.84,.87,.85));window=mat('窗外柔光',(.72,.83,.85))
    def box(name,loc,size,material,bevel=0):
        bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(material);o['web_role']='environment'
        if bevel:mod=o.modifiers.new('圆角','BEVEL');mod.width=bevel;mod.segments=2
        return o
    box('实验室地面',(0,0,-.86),(7.6,6.4,.08),floor)
    for i in range(-6,7):box('地砖纵缝',(i*.6,0,-.818),(.003,6.4,.001),seam)
    for i in range(-5,6):box('地砖横缝',(0,i*.6,-.818),(7.6,.003,.001),seam)
    box('后墙',(0,2.2,.8),(7.6,.12,3.3),wall);box('左侧墙',(-3.6,.5,.8),(.12,3.5,3.3),wall)
    for x in [-.94,.94]:
        for y in [-.40,.43]:box('实验桌钢架腿',(x,y,-.44),(.055,.055,.76),frame,.006)
        box('桌侧横梁',(x,.02,-.69),(.045,.85,.045),frame,.003)
    box('桌前横梁',(0,-.40,-.12),(1.9,.045,.09),frame,.003);box('桌后横梁',(0,.43,-.12),(1.9,.045,.09),frame,.003)
    for x in [-.75,.75]:
        box('实验桌储物柜',(x,.13,-.46),(.38,.58,.61),cabinet,.008)
        for z in [-.27,-.48,-.67]:
            box('抽屉面板',(x,-.172,z),(.345,.018,.175),cabinet,.003);box('抽屉拉手',(x,-.194,z+.035),(.12,.018,.012),frame,.003)
    box('后排实验台面',(0,1.70,-.035),(5.8,.62,.06),frame,.007)
    for x in [-2.2,-1.1,0,1.1,2.2]:
        box('后排储物柜',(x,1.72,-.44),(.96,.54,.73),cabinet,.008)
        for side in [-1,1]:
            box('柜门',(x+side*.235,1.438,-.43),(.45,.018,.65),cabinet,.002);box('柜门拉手',(x+side*.07,1.415,-.30),(.012,.018,.10),frame,.002)
    for x in [-1.5,1.5]:
        box('窗洞底色',(x,2.126,1.15),(2.05,.015,1.35),window)
        for dx in [-1.04,0,1.04]:box('窗竖框',(x+dx,2.09,1.15),(.035,.05,1.42),white,.002)
        for z in [.44,1.15,1.86]:box('窗横框',(x,2.09,z),(2.12,.05,.035),white,.002)
        box('窗台',(x,2.04,.41),(2.18,.20,.045),white,.004)
    for x in [-2.4,0,2.4]:box('上墙柜',(x,2.02,2.1),(.70,.22,.35),white,.006)
    for x in [-1.65,1.65]:
        box('实验凳座',(x,-.15,-.40),(.34,.32,.05),frame,.035)
        for dx in [-.12,.12]:
            for y in [-.25,-.05]:box('实验凳腿',(x+dx,y,-.61),(.022,.022,.41),frame,.003)
