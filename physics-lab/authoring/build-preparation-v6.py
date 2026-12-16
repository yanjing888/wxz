"""Blender 5.3 background authoring. Run from physics-lab/authoring.
Update the V6 preparation collection in place and export only the changed collection, keeping the V5
instrument meshes, UVs, pivots and web-specific starting poses byte-for-byte.
"""
import bpy, json, hashlib, shutil, sys, tempfile
from math import sin, cos, pi, tau, radians
from mathutils import Vector, Matrix
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from merge_preparation import merge

DIR = Path(json.loads((HERE / 'model-paths.json').read_text(encoding='utf8'))['modelDirectory'])
STEMS = dict(gamma='γ射线吸收_部件交互', relativity='相对论效应_部件交互')
V5 = {k: DIR / (v+'V5.blend') for k,v in STEMS.items()}
BACKUP = HERE / 'backups' / 'preparation-v5'
WEB = HERE.parent
BASES = {'gamma':'be1dd3ad3e116343','relativity':'572536da5072aba6'}

def material(name, rgb, rough=.48, metal=0, alpha=1):
    m = bpy.data.materials.new('V6_'+name)
    if not m.use_nodes: m.use_nodes=True
    c = tuple(((int(rgb[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))
    m.diffuse_color = (*c,alpha)
    p = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    for key,value in {'Base Color':(*c,1),'Alpha':alpha,'Roughness':rough,'Metallic':metal}.items():
        p.inputs[key].default_value = value
    if alpha<1: m.surface_render_method='BLENDED'
    return m

def obj(name, data, parent, pos, role=None):
    o = bpy.data.objects.new(name,data)
    col.objects.link(o)
    o.parent = parent
    o.location = pos
    o['interaction'] = role or parent['interaction']
    if data is None:
        o.empty_display_size=.025
        if role!='environment':
            o['gesture'] = 'hinge' if role=='cabinet-door' else 'click'
            rigs[role] = o
    else:
        o['web_part']=o['interaction']
    return o

def part(parent,role,pos=(0,0,0)):
    return obj('PART_'+role,None,parent,pos,role)

def mesh(parent,name,mat,pos,verts,faces,smooth=False,role=None):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    me.materials.append(mat)
    me.update()
    if smooth:
        for p in me.polygons:p.use_smooth=True
    return obj(name,me,parent,pos,role)

def box(parent,name,mat,pos,size,r=.003,role=None):
    x,y,z=[t/2 for t in size]
    verts=[(i*x,j*y,k*z) for k in [-1,1] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    o=mesh(parent,name,mat,pos,verts,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],role=role)
    if r:
        b=o.modifiers.new('倒角','BEVEL')
        b.width=min(min(size)*.46,r)
        b.segments=3
        b.harden_normals=True
    return o

def tube(parent,name,mat,pts,r,loop=False):
    cu=bpy.data.curves.new(name,'CURVE')
    cu.dimensions='3D'
    cu.bevel_depth=r
    cu.bevel_resolution=2
    cu.use_fill_caps=True
    spl=cu.splines.new('POLY')
    spl.points.add(len(pts)-1)
    for p,xyz in zip(spl.points,pts):p.co=(*xyz,1)
    spl.use_cyclic_u=loop
    cu.materials.append(mat)
    return obj(name,cu,parent,(0,0,0))

def loft(parent,name,mat,n,fn,count=48,closed=True):
    width=count if closed else count+1
    verts=[fn(i,j/count) for i in range(n) for j in range(width)]
    faces=[]
    for i in range(n-1):
        for j in range(count):
            a=i*width+j
            b=i*width+(j+1)%width
            faces.append((a,b,b+width,a+width))
    return mesh(parent,name,mat,(0,0,0),verts,faces,True)

def cyl(parent,name,mat,pos,r,h,axis='z'):
    d=36
    verts=[(r*cos(tau*i/d),r*sin(tau*i/d),z) for z in (-h/2,h/2) for i in range(d)]
    o=mesh(parent,name,mat,pos,verts,[(i,(i+1)%d,(i+1)%d+d,i+d) for i in range(d)]+[tuple(reversed(range(d))),tuple(range(d,2*d))])
    for p in list(o.data.polygons)[:d]:p.use_smooth=True
    if axis=='x':o.rotation_euler.y=pi/2
    if axis=='y':o.rotation_euler.x=pi/2
    return o

def label(parent,text,pos,size,mat,role=None,back=False):
    cu=bpy.data.curves.new(text,'FONT')
    cu.font=font
    cu.body=text
    cu.align_x='CENTER'
    cu.align_y='CENTER'
    cu.size=size
    cu.resolution_u=4
    cu.materials.append(mat)
    o=obj('标识_'+text,cu,parent,pos,role)
    o.rotation_euler=(pi/2,0,pi if back else 0)
    return o

def coat(p):
    rows=[(.31,.265,.069),(.33,.265,.069),(.61,.245,.071),(.86,.224,.07),(.95,.219,.074),
          (1.18,.242,.08),(1.36,.234,.078),(1.425,.17,.064),(1.465,.092,.055)]
    def cloth(i,u):
        z,x,y=rows[i]
        a=tau*u
        fold=(.009*cos(12*a+z)+.006*sin(7*a-2*z))*(1.52-z)
        return (x*sin(a),-(y+fold)*cos(a),z-.042*max(0,i-5)*max(0,cos(a))**2)
    loft(p,'防护服 · 褶裥',blue,len(rows),cloth,96)
    for i in [0,8]:
        tube(p,'包边',navy,[cloth(i,j/72) for j in range(72)],.007,True)
    tube(p,'前襟',navy,[cloth(i,-.095) for i in range(6)]+[(-.09,-.078,1.26),(0,-.062,1.34)],.007)
    loft(p,'织带',navy,2,lambda i,u:(.235*sin(tau*u),-.089*cos(tau*u),.876+i*.057))
    for x in [-.14,.14]:
        box(p,'衣袋',blue,(x,-.066,.703),(.142,.012,.151)).rotation_euler.z=x*1.34
        box(p,'袋口',navy,(x,-.066,.777),(.144,.016,.012)).rotation_euler.z=x*1.34
    box(p,'腰扣',steel,(-.09,-.084,.904),(.083,.017,.069))
    box(p,'腰扣芯',navy,(-.09,-.093,.904),(.058,.008,.044))
    box(p,'胸牌',white,(.113,-.078,1.249),(.098,.012,.041))
    box(p,'胸牌条',teal,(.113,-.085,1.259),(.087,.002,.008))
    for sign in [-1,1]:
        sleeve=[(.77,.308,.052),(.835,.308,.057),(.95,.305,.065),(1.06,.294,.067),
                (1.1,.298,.078),(1.137,.29,.077),(1.27,.261,.088),(1.362,.22,.085),
                (1.408,.179,.054),(1.449,.115,.004)]
        def arm(i,u):
            z,x,r=sleeve[i]
            a=tau*u
            return sign*x+sin(a)*r,-.87*r*cos(a),z+sign*.29*r*sin(a)
        loft(p,'衣袖',blue,len(sleeve),arm)
        loft(p,'袖口',navy,2,arm)
        tube(p,'袖口反光条',teal,[arm(1,j/40) for j in range(40)],.005,True)

def hood(p):
    glass=material('弧形面罩','91cce4',.19,0,.28)
    edge=material('面罩包边','78a8bb')
    def shield(i,u):
        a=(u-.5)*pi
        r=.173-.017*i
        return (r*sin(a),-r*cos(a),1.393-i*(.35-.066*(2*u-1)**6))
    loft(p,'透明防护帽 · 面屏',glass,2,shield,64,False)
    tube(p,'下缘',edge,[shield(1,j/64) for j in range(65)],.0035)
    for u in (0,1):
        tube(p,'侧边',edge,[shield(0,u),shield(1,u)],.0035)
        cyl(p,'调节轮',steel,((u-.5)*.36,0,1.409),.018,.02,'x')
    for z,r,h,m in [(1.367,.176,.062,blue),(1.427,.177,.01,navy),(1.365,.177,.01,navy)]:
        loft(p,'头箍',m,2,lambda i,u:(r*sin(tau*u),-r*cos(tau*u),z+i*h))
    loft(p,'帽壳',blue,17,lambda i,u:(.169*cos(pi*i/32)*sin(tau*u),-.167*cos(pi*i/32)*cos(tau*u),1.422+.125*sin(pi*i/32)))
    for x in [-.043,.043]:
        tube(p,'帽脊',navy,[(x,-.16*cos(pi*j/28),1.43+.119*sin(pi*j/28)) for j in range(29)],.004)

def gloves(p,kind):
    # Reuse the actual thin glove meshes from the gamma V5 file in both lockers.
    if kind=='gamma':
        items=[o for o in sc.objects if o.name.startswith('R3_手套') and not o.hide_render]
        old=next((o for o in sc.objects if o.get('interaction')=='gloves'),None)
        if old:
            old['web_exclude']=True
            del old['interaction']
    else:
        with bpy.data.libraries.load(str(V5['gamma']),link=False) as (src,dst):
            dst.objects=[name for name in src.objects if name.startswith('R3_手套')]
        items=dst.objects
    assert len(items)==4
    for o in items:
        for c in list(o.users_collection):c.objects.unlink(o)
        col.objects.link(o)
        o.parent=p
        o.matrix_parent_inverse=Matrix.Identity(4)
        o['web_part']=o['interaction']='wear-gloves'
    p.rotation_euler.x=-pi/2
    p.scale=(1.46,1.58,2.4)

def wardrobe(kind):
    # Return wall at the edge of the open entry bay. Leave the central aisle open.
    corner=obj('入口墙垛',None,None,(0,0,0),'environment')
    wall=material('墙面','d4d6d3')
    box(corner,'入口内墙',wall,(2.745,-3.345,.965),(2.91,.09,3.57))
    box(corner,'踢脚线',slate,(2.745,-3.288,-.774),(2.91,.02,.092))
    box(corner,'墙面开关座',white,(3.426,-3.284,.521),(.168,.033,.088))
    for k in (-1,1):
        box(corner,'开关面板',lining,(3.426+k*.04,-3.264,.521),(.069,.013,.066))
    # Keep all three bays visible from the workbench, clear of the monitor.
    x=-.51 if kind=='gamma' else .26
    p=obj('正面 · 防护用品柜',None,None,(x,3.68,-.82),'environment')
    p['station']='ppe'
    left,right=-.31,.407
    box(p,'踢脚',navy,(0,0,.057),(1.391,.444,.114))
    box(p,'背板',lining,(0,.224,.934),(1.474,.028,1.63))
    for x in [-.722,.093,.722]:
        box(p,'立板',white,(x,0,.932),(.033,.474,1.664))
        for z in [.306,.718,1.068,1.554]:
            cyl(p,'固定件',steel,(x,-.238,z),.005,.003,'y')
    for x,z,w in [(0,.163,1.487),(right,.921,.598),(0,1.749,1.487)]:
        box(p,'搁板',white,(x,0,z),(w,.479,.085),.005)
        box(p,'搁板饰边',steel,(x,-.24,z+.038),(w,.003,.007))
    box(p,'柜楣',navy,(0,-.239,1.753),(1.47,.014,.081))
    label(p,'个人防护用品',(0,-.248,1.754),.059,white)
    for x in [-.62,.62]:
        for j in range(6):box(p,'通风口',steel,(x+j*.023-.059,-.248,1.752),(.009,.002,.038))
    cyl(p,'挂杆',steel,(left,0,1.611),.014,.792,'x')
    tube(p,'挂钩',steel,[(left-.027*cos(pi*j/16),0,1.611+.027*sin(pi*j/16)) for j in range(17)]+[(left,0,1.54),(left,0,1.472)],.005)
    tube(p,'衣架',navy,[(left-.223,0,1.357),(left,0,1.473),(left+.223,0,1.357)],.011)
    # Each return bay remains selectable even when its equipment is being worn.
    for name,x,z,w,h,tag in [('suit',left,.954,.775,1.485,.913),
                             ('visor',right,1.331,.573,.714,1.218),
                             ('gloves',right,.543,.573,.646,.537)]:
        bay=part(p,'bay-'+name,(x,.205,z))
        box(bay,'柜格衬板',lining,(0,0,0),(w,.009,h),.004)
        badge=part(p,'worn-'+name,(x,.186,tag))
        box(badge,'归还位置',navy,(0,0,0),(.464,.019,.155),.009)
        box(badge,'状态灯',teal,(-.208,-.01,0),(.011,.003,.112),.001)
        label(badge,'已穿戴',(0,-.011,.032),.06,teal)
        label(badge,'右键或长按放回',(0,-.011,-.036),.039,white)
    coat(part(p,'wear-suit',(left,0,0)))
    box(p,'帽托',steel,(right,.095,1.39),(.046,.23,.029))
    box(p,'帽托衬',navy,(right,-.009,1.403),(.23,.082,.025))
    hood(part(p,'wear-visor',(right,0,0)))
    for sign in [-1,1]:
        x=right+sign*.101
        box(p,'挂钩',steel,(x,.087,.746),(.018,.25,.018))
        box(p,'手套夹',navy,(x,-.042,.72),(.036,.041,.059))
        box(p,'夹片',steel,(x,-.064,.721),(.023,.004,.035))
    gloves(part(p,'wear-gloves',(right,-.049,.608)),kind)
    for x,z,k,name in [(left,.163,'suit','防护服'),(right,.921,'visor','防护帽'),(right,.163,'gloves','防护手套')]:
        box(p,'品名牌',navy,(x,-.246,z),(.303,.012,.066),role='wear-'+k)
        label(p,name,(x,-.254,z),.05,white,'wear-'+k)
    return p

def cabinet(kind):
    p=obj('后墙转角 · 教学源柜',None,None,(-3.395,3.49,-.82),'environment')
    p.rotation_euler.z=pi/4
    p['station']='cabinet'
    box(p,'底座',navy,(0,0,.055),(.774,.47,.11))
    box(p,'储物区',slate,(0,0,.395),(.843,.508,.57),.01)
    for z in [.254,.529]:
        box(p,'抽屉',white,(0,-.263,z),(.791,.031,.257),.006)
        box(p,'拉槽',navy,(0,-.283,z+.069),(.234,.018,.03))
        box(p,'握把',steel,(0,-.296,z+.078),(.204,.016,.016))
    for x in [-.402,.402]:box(p,'柜体',slate,(x,0,1.071),(.04,.51,.802))
    box(p,'背板',lining,(0,.236,1.073),(.77,.038,.783))
    for z in [.695,1.47]:box(p,'上下封板',slate,(0,0,z),(.857,.518,.054))
    for z in [.882,1.293]:
        box(p,'隔板',white,(0,.008,z),(.765,.416,.026))
        box(p,'压边',steel,(0,-.204,z),(.765,.008,.022))
    box(p,'放置垫',navy,(0,-.034,.90),(.332,.268,.01))
    door=part(p,'cabinet-door',(-.382,-.266,1.081))
    door['openDegrees']=-106
    box(door,'门扇',white,(.382,0,0),(.759,.043,.713),.008)
    for z in [-.255,.255]:
        cyl(door,'门铰链',steel,(0,-.008,z),.02,.118)
        cyl(door,'铰链环',navy,(0,-.008,z),.021,.009)
        box(door,'铰链片',steel,(.038,-.025,z),(.076,.008,.051))
    for z in [-.11,.11]:
        box(door,'把手支座',navy,(.682,-.044,z),(.04,.06,.032))
    box(door,'拉手',navy,(.682,-.078,0),(.037,.037,.294),.01)
    cyl(door,'锁芯',steel,(.682,-.025,.215),.025,.014,'y')
    box(door,'锁孔',navy,(.682,-.034,.215),(.005,.006,.024))
    box(door,'警示牌边框',navy,(.355,-.024,0),(.369,.006,.338))
    box(door,'警示牌',amber,(.355,-.028,0),(.353,.004,.322))
    for k in range(3):
        arc=[k*tau/3+i*pi/60 for i in range(21)]
        v=[(r*cos(a),0,r*sin(a)) for r in [.024,.085] for a in arc]
        mesh(door,'扇叶',ink,(.355,-.031,.055),v,[(i,i+21,i+22,i+1) for i in range(20)])
    cyl(door,'中心',ink,(.355,-.032,.055),.016,.002,'y')
    label(door,'虚拟放射源柜',(.355,-.032,-.081),.058,ink)
    label(door,'教学仿真',(.355,-.032,-.13),.032,ink)
    box(door,'内门牌',navy,(.38,.024,0),(.311,.006,.09))
    label(door,'取后关门',(.38,.028,0),.068,white,back=True)
    src=part(p,'take-cs',(0,-.054,.905))
    for z,r,h,m in [(.04,.059,.078,steel),(.009,.062,.018,navy),(.079,.063,.014,amber),(.088,.06,.005,navy)]:
        cyl(src,'教学源座',m,(0,0,z),r,h)
    box(src,'核素牌',amber,(0,-.059,.044),(.112,.005,.047))
    for code,text in [('CS','¹³⁷Cs'),('CO','⁶⁰Co'),('BETA','β'),('NA','²²Na')]:
        if kind=='gamma' and code!='CS':continue
        tag=label(src,text,(0,-.062,.044),.036,ink)
        tag['isotope']=code
    tray=part(None,'cs-tray',(-.834,-.207,-.003) if kind=='gamma' else (.067,-.375,-.003))
    box(tray,'教学源托',slate,(0,0,.006),(.164,.161,.012))
    cyl(tray,'内衬',navy,(0,0,.012),.071,.003)
    # The same insert travels from this carrier to the apparatus and back.
    # The slot origin is its installed centre. Positions are teaching illustrations.
    if kind=='gamma':
        insert=part(src,'mounted-source',(0,0,.1025))
        for z,r,h,m in [(0,.032,.023,steel),(-.007,.033,.005,navy),(.006,.033,.006,amber),
                         (.012,.026,.002,slate),(.013,.017,.002,steel)]:
            cyl(insert,'仿真源 · 圆片',m,(0,0,z),r,h)
        slot=part(None,'source-slot',(-.615,.095,.06))
        cyl(slot,'源位 · 座',slate,(0,0,-.0185),.048,.011)
        cyl(slot,'源位 · 定位环',amber,(0,0,-.0129),.043,.0012)
        cyl(slot,'源位 · 凹座',navy,(0,0,-.012),.035,.0009)
        box(slot,'源位牌',amber,(0,-.045,-.013),(.068,.011,.021),.001)
        label(slot,'源位',(0,-.051,-.013),.016,ink)
    else:
        # Handout p.5 fig.4: calibration at the right end, beta on the left.
        insert=part(src,'mounted-source',(0,0,.108))
        for y,r,h,m in [(0,.0165,.069,steel),(.028,.017,.005,navy),(-.024,.017,.004,amber),
                         (-.035,.017,.004,steel),(-.037,.013,.001,slate),(-.038,.009,.001,ink)]:
            cyl(insert,'仿真源 · 银色圆筒',m,(0,y,0),r,h,'y')
        # The beta cradle spans the existing short support. Its axis is at
        # the 8 cm source reference on the authored ruler (origin x=.085).
        left=part(None,'beta-slot',(.165,.082,.153))
        left['station']='beta'
        box(left,'β 源托 · 过渡板',steel,(.011,.004,-.020),(.066,.061,.006),.001)
        box(left,'β 源托 · 衬片',navy,(0,.004,-.017),(.035,.059,.001),.0004)
        for x in [-.019,.019]:
            box(left,'β 源托 · 槽边',slate,(x,.004,-.009),(.003,.06,.016),.001)
        box(left,'β 源位牌',amber,(0,-.030,-.028),(.054,.007,.022),.001)
        label(left,'β 源',(0,-.034,-.028),.015,ink)
        # Fit a separate recessed cradle under the right end of the scale.
        # Its position within the end bay is an illustration, not a measured coordinate.
        slot=part(None,'source-slot',(.508,.082,.157))
        box(slot,'γ 定标器 · 支座',slate,(0,-.01,-.041),(.04,.02,.044),.002)
        box(slot,'γ 定标器 · 底板',steel,(0,0,-.020),(.056,.068,.006),.001)
        box(slot,'γ 定标器 · 衬片',navy,(0,0,-.017),(.038,.062,.001),.0004)
        for x in [-.026,.026]:
            box(slot,'γ 定标器 · 槽壁',slate,(x,0,.004),(.004,.068,.048),.001)
            box(slot,'γ 定标器 · 压边',steel,(x,-.034,.004),(.004,.003,.048),.001)
        box(slot,'γ 定标器 · 槽顶',steel,(0,0,.029),(.056,.068,.004),.001)
        box(slot,'γ 定标器 · 槽底',ink,(0,.0364,.003),(.051,.002,.048),.001)
        cyl(slot,'γ 定标器 · 对位环',steel,(0,.0352,.001),.0195,.001,'y')
        cyl(slot,'γ 定标器 · 对位内衬',navy,(0,.0344,.001),.017,.001,'y')
        box(slot,'γ 定标器标识',amber,(0,-.035,-.029),(.063,.007,.022),.001)
        label(slot,'γ 定标',(0,-.039,-.029),.015,ink)
    slot['station']='source'
    return p

def meter():
    p=part(None,'dose',(.77,-.371,-.003))
    p['station']='dose'
    def plane(name,x,y,z,w,h,m,role):
        o=mesh(p,name,m,(x,y,z),[(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[(0,1,2,3)],role=role)
        data=o.data.uv_layers.new().data
        for i,uv in enumerate([(0,0),(1,0),(1,1),(0,1)]):data[i].uv=uv
        o['display']=name
    box(p,'记录板',navy,(0,0,.003),(.302,.21,.006),role='dose-sheet')
    box(p,'记录纸',white,(0,0,.0065),(.286,.2,.001),role='dose-sheet')
    plane('paper',0,0,.0071,.286,.2,white,'dose-sheet')
    box(p,'固定夹',steel,(-.04,.097,.01),(.067,.017,.006),role='dose-sheet')
    x=.097
    red=material('剂量仪外壳','b93529')
    box(p,'防滑外壳',red,(x,-.009,.021),(.079,.157,.028),.012)
    box(p,'仪表面板',ink,(x,-.009,.038),(.071,.151,.011),.005)
    box(p,'显示屏',navy,(x,.016,.044),(.057,.081,.003))
    plane('lcd',x,.016,.0456,.049,.07,navy,'dose')
    power=part(p,'dose-button',(x,-.043,.045))
    box(power,'开关键',red,(0,0,0),(.023,.015,.005))
    tube(power,'电源符号',white,[(.0044*sin(a*.1),.0044*cos(a*.1),.0026) for a in range(7,57)],.00055)
    box(power,'竖线',white,(0,.003,.0026),(.001,.005,.0009))
    for s in [-1,1]:
        box(p,'功能键',slate,(x+s*.013,-.063,.045),(.019,.012,.005))
        for n in range(7):box(p,'侧面握纹',ink,(x+s*.039,-.062+.007*n,.023),(.002,.003,.015))
    for j in range(5):box(p,'蜂鸣孔',steel,(x-.012+j*.006,.063,.0436),(.002,.009,.0005))
    tube(p,'挂绳',navy,[(x-.01+.017*cos(a*pi/25),.065+.031*sin(a*pi/25),.02-.01*sin(a*pi/25)) for a in range(26)],.0013)
    return p

def camera(name,base,eye,focus):
    data=bpy.data.cameras.new(name)
    o=bpy.data.objects.new(name,data)
    sc.collection.objects.link(o)
    transform=base.matrix_world if base else Matrix.Identity(4)
    o.location=transform @ Vector(eye)
    o.rotation_euler=(transform @ Vector(focus)-o.location).to_track_quat('-Z','Y').to_euler()
    data.lens=40
    data.clip_start=.005
    data.display_size=.08
    o.hide_set(True)
    return o

def preview(locker,cabinet,dose):
    """Native, scrubbable demonstration only. Web state never reads these keys."""
    ending=100 if kind=='relativity' else 0
    sc.frame_end=420+ending
    sc.frame_set(30)
    bpy.context.view_layer.update()
    eye=Vector((-.11,-3.11,1.13))
    aim=Vector((-.035,.72,-.14))
    overview=camera('07 实验室全景',None,eye,aim)
    overview.data.lens=27
    sc.camera=overview
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.region_3d.view_perspective='CAMERA'
            space.region_3d.view_camera_zoom=10
            space.overlay.show_overlays=False
            space.clip_start=.004
    def shot(frame,text,cam):
        mark=sc.timeline_markers.new(text,frame=frame)
        mark.camera=cam
    shot(1,'实验室布局',overview)
    shot(67,'穿戴防护用品',locker)
    shot(154,'模拟剂量仪',dose)
    shot(193,'开柜取源',cabinet)
    shot(265,'返回实验台',sc.objects.get('01 实验台全景'))
    centre=rigs['source-slot'].location
    shot(274,'装入与取出',camera('08 仪器源位',None,centre+Vector((.083,-.39,.137)),centre))
    if ending:
        left=rigs['beta-slot'].location
        shot(361,'切换至 β 源',sc.objects.get('01 实验台全景'))
        shot(374,'左侧 β 源位',camera('09 左侧 β 源位',None,left+Vector((.072,-.39,.142)),left))
    shot(366+ending,'放回穿戴用品',locker)
    shot(417+ending,'实验室布局',overview)
    def key(o,path,frame,value):
        setattr(o,path,value)
        o.keyframe_insert(data_path=path,frame=frame,group='准备步骤预览')
    def visibility(o,frame,visible):
        for path in ('hide_render','hide_viewport'):
            key(o,path,frame,not visible)
    for i,name in enumerate(['wear-suit','wear-visor','wear-gloves']):
        item=rigs[name]
        f=84+i*24
        start=item.location.copy()
        key(item,'location',f,start)
        key(item,'location',f+12,start+Vector((0,-.225,.034)))
        undo=375+ending+(2-i)*15
        key(item,'location',undo,start+Vector((0,-.225,.034)))
        key(item,'location',undo+10,start)
        for piece in item.children:
            visibility(piece,1,True)
            visibility(piece,f+12,False)
            visibility(piece,undo,True)
        for piece in rigs[name.replace('wear-','worn-')].children:
            visibility(piece,1,False)
            visibility(piece,f+12,True)
            visibility(piece,undo,False)
    meter=rigs['dose']
    # Printed insert and example display in Blender. The browser paints these
    # two authored UV surfaces dynamically from the student's own attempt.
    def printed(msg,x,y,z,size,m):
        t=label(meter,msg,(x,y,z),size,m)
        t.rotation_euler=(0,0,0)
        return t
    printed('实验操作辐射剂量记录表',-.037,.072,.00745,.014,navy)
    for j,title in enumerate(['日期','初始值','结束值']):
        printed(title,-.093+j*.056,.041,.00745,.010,navy)
    for j in range(9):
        box(meter,'横线',slate,(-.037,.048-j*.016,.00745),(.168,.00054,.0002),0)
    for j in range(4):
        box(meter,'竖线',slate,(-.121+j*.056,-.016,.00745),(.00054,.128,.0002),0)
    for msg,y,on,m in [('剂量仪',.015,False,white),('累计 μSv',.033,True,white),('0.00',.01,True,teal)]:
        t=printed(msg,.097,y,.046,.014 if msg=='0.00' else .009,m)
        visibility(t,1,not on)
        visibility(t,169,on)
        visibility(t,420+ending,not on)
    b=rigs['dose-button']
    start=b.location.copy()
    for frame,dz in [(166,0),(169,-.0014),(173,0)]:
        key(b,'location',frame,start+Vector((0,0,dz)))
    door=rigs['cabinet-door']
    for frame,angle in [(201,0),(218,-106),(244,-106),(261,0)]:
        key(door,'rotation_euler',frame,(0,0,radians(angle)))
    src=rigs['take-cs']
    start=src.location.copy()
    end=src.parent.matrix_world.inverted() @ (rigs['cs-tray'].matrix_world @ Vector((0,0,.0135)))
    for frame,pos,angle in [(224,start,0),(238,start+Vector((0,-.52,.032)),0),
                           (252,start.lerp(end,.55)+Vector((0,0,.46)),-22),
                           (265,end,-45),(419+ending,end,-45),(420+ending,start,0)]:
        key(src,'location',frame,pos)
        key(src,'rotation_euler',frame,(0,0,radians(angle)))
    for o in src.children:
        if o.get('isotope'):
            visibility(o,1,o['isotope']=='CS')
            if ending:
                visibility(o,365,o['isotope']=='BETA')
                visibility(o,520,o['isotope']=='CS')
    payload=rigs['mounted-source']
    dock=payload.location.copy()
    mounted=centre-(rigs['cs-tray'].location+Vector((0,0,.0135)))
    approach=mounted+Vector((0,-.123,.041))
    key(payload,'location',279,dock)
    for frame,pos in [(293,approach),(306,mounted),(331,mounted),(344,approach),(359,dock)]:
        key(payload,'location',frame,pos)
    if ending:
        beta=left-(rigs['cs-tray'].location+Vector((0,0,.0135)))
        via=beta+Vector((0,-.123,.041))
        for frame,pos in [(379,dock),(393,via),(406,beta),(431,beta),(444,via),(459,dock)]:
            key(payload,'location',frame,pos)
    if payload.animation_data:
        for fc in payload.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
            for point in fc.keyframe_points:point.interpolation='LINEAR'
    sc['准备动作预览']='30正面全景，67穿戴，154剂量仪，193开柜，265台面，274装入和取出，'+('374左侧 β 源，466放回用品。' if ending else '366放回用品。')+'第30帧复位。'
    sc.frame_set(30)
    bpy.context.view_layer.update()



selection=next((arg.split('=',1)[1] for arg in sys.argv if arg.startswith('--only=')),None)
if selection and selection not in STEMS:raise ValueError(selection)
for kind in STEMS:
    if selection and selection!=kind:continue
    dst=DIR/(STEMS[kind]+'V6.blend')
    if dst.exists() and '--replace-generated' not in sys.argv:
        raise FileExistsError(dst)
    BACKUP.mkdir(exist_ok=True,parents=True)
    folder=WEB/kind/'assets/models'
    for ext in ['.glb','.json']:
        f=kind+ext
        if not (BACKUP/f).exists():shutil.copy2(folder/f,BACKUP/f)
    assert hashlib.sha256((BACKUP/(kind+'.glb')).read_bytes()).hexdigest().startswith(BASES[kind])
    bpy.ops.wm.open_mainfile(filepath=str(dst if dst.exists() else V5[kind]))
    sc=bpy.context.scene
    if dst.exists():
        # Regenerate only our collection and its own preview in the existing V6 file.
        # Keep the room, instrument rigs, custom views and original glove meshes.
        sc.frame_set(30)
        old=sc.collection.children['V6 · 防护与监测']
        for marker in list(sc.timeline_markers):
            if marker.name in {'实验室布局','穿戴防护用品','模拟剂量仪','开柜取源','返回实验台','装入与取出','切换至 β 源','左侧 β 源位','放回穿戴用品'}:
                sc.timeline_markers.remove(marker)
        for o in list(sc.objects):
            if o.type=='CAMERA' and o.name in {'04 入口防护柜','04 正面穿戴区','05 剂量仪','06 教学源柜','07 实验室全景','08 仪器源位','09 左侧 β 源位'}:
                bpy.data.objects.remove(o,do_unlink=True)
        for o in list(old.objects):
            if kind=='gamma' and o.name.startswith('R3_手套'):
                o.animation_data_clear()
                o.parent=None
                sc.collection.objects.link(o)
            else:
                bpy.data.objects.remove(o,do_unlink=True)
        bpy.data.collections.remove(old)
        for m in list(bpy.data.materials):
            if m.name.startswith('V6_') and not m.users:bpy.data.materials.remove(m)
    bpy.ops.object.select_all(action='DESELECT')
    rigs={}
    col=bpy.data.collections.new('V6 · 防护与监测')
    sc.collection.children.link(col)
    font=bpy.data.fonts.load('C:/Windows/Fonts/msyhbd.ttc')
    white=material('搪瓷白','e1ebed')
    lining=material('内衬','a3bac4')
    slate=material('柜体','506a7b')
    steel=material('拉丝钢','a0b2bc',.38,.48)
    navy=material('深蓝','203c51')
    ink=material('炭黑','14212d')
    blue=material('防护服蓝','245ea5',.78)
    amber=material('警示黄','ffcc36')
    teal=material('青色','62d9cf')
    locker=wardrobe(kind)
    source=cabinet(kind)
    dose=meter()
    bpy.context.view_layer.update()
    wardrobe_camera=camera('04 正面穿戴区',locker,(.03,-2.94,1.018),(0,0,.916))
    wardrobe_camera.data.lens=29
    dose_camera=camera('05 剂量仪',dose,(0,-.118,.49),(0,0,.015))
    source_camera=camera('06 教学源柜',source,(.39,-2.92,1.26),(-.125,0,.933))
    manifest=json.loads(sc['web_rig_manifest'])
    manifest.pop('gloves',None)
    new={k:dict(gesture=v['gesture'],pivot=[round(c,5) for c in v.matrix_world.translation]) for k,v in rigs.items()}
    manifest.update(new)
    sc['web_rig_manifest']=json.dumps(manifest,ensure_ascii=False)
    sc['preparation_v6']='穿戴区面向实验台，教学源柜位于后墙转角。源位为教学示意，非实测。'
    if kind=='relativity':
        lid=next(o for o in sc.objects if o.get('interaction')=='cover' and o.type=='EMPTY')
        lid.rotation_euler.x=radians(-100)
        box(lid,'透明罩前沿把手',slate,(0,-.395,.035),(.066,.018,.017),.004,'cover-grip')
    # Export only the base pose. Interactive choices in the two browser packages
    # are independent of the timeline illustration in the editable file.
    for o in col.objects:o.select_set(True)
    if kind=='relativity':
        # Export this child in its hinge-local frame. merge() attaches it to PART_cover.
        grip=next(o for o in col.objects if o.get('interaction')=='cover-grip')
        grip.parent=None
        bpy.context.view_layer.update()
    with tempfile.TemporaryDirectory(prefix='lab-v6-') as temp_dir:
        stage=Path(temp_dir)
        bpy.ops.export_scene.gltf(filepath=str(stage/(kind+'.glb')),export_format='GLB',use_selection=True,
            export_apply=True,export_extras=True,export_cameras=False,export_lights=False,
            export_draco_mesh_compression_enable=True,export_draco_position_quantization=18,
            export_draco_normal_quantization=12)
        if kind=='relativity':
            grip.parent=lid
        bpy.ops.object.select_all(action='DESELECT')
        preview(wardrobe_camera,source_camera,dose_camera)
        bpy.ops.wm.save_as_mainfile(filepath=str(dst))
        merge(BACKUP,stage,folder,kind,new)
    print('Ready',dst)
