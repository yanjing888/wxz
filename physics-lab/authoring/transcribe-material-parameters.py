from pathlib import Path
import json
from PIL import Image,ImageDraw,ImageFont
p=Path('assets/reference/material-parameters.json');d=json.loads(p.read_text(encoding='utf-8'));d.pop('photo',None);d['source']='用户提供的新样品几何参数照片，人工转录';d['notes']=['纸面与电子表均重新排版，不显示原照片。','原件模糊或歧义处标注待核对，不推算填补原始数据。','Al、Pb原表各7片；桌面库存与原始参数表一致。']
values={
'Al':[(50.06,44.86,2245.692,57.191),(50,44.9,2245,56.964),(50,44.94,2247,56.262),(50.06,44.96,2250.698,57.319),(50.1,44.94,2251.494,57.32),(50.04,45.1,2256.804,57.669),(50.08,45.98,2302.678,57.354)],
'Pb':[(46.38,49.56,2298.593,42.234),(50.1,46.39,2324.139,44.8),(49.88,47.38,2363.314,46.215),(50.02,46.46,2323.929,45.251),(47.18,49.78,2348.62,46.659),(47.06,47.5,2235.35,39.914),(48.88,46.88,2291.494,44.415)],
'Cu':[(50,45.2,2260,50.77),(50.36,44.72,2252.099,49.987),(49.4,44.72,2209.168,49.943),(50.4,44.72,2253.888,50.133),(50,44.72,2236,50.181),(50.26,44.8,2251.648,50.422),(50,44.74,2237,50.346),(50.26,45.22,2272.757,50.58),(50.08,44.72,2239.578,50.258),(50.2,44.94,2255.988,50.138)],
'Fe':[(50,44.91,2247,46.393),(50.14,45.04,2258.306,46.727),(50.3,45,2263.5,46.442),(50,44.98,2249,46.754),(None,None,2251.5,46.132),(50.08,None,2252.078,46.961),(None,45,2255.1,None),(None,None,2257.572,None),(None,None,2268.634,None),(None,None,None,None)]}
cuX=[2.870842536,None,None,None,14.30565969,17.16738109,20.0496138,22.8848284,25.75261524,28.5924382]
feX=[2.484578609,4.97430653,7.443378626,None,12.40348834,14.91276237,None,None,None,None]
for r in d['rows']:
 r['length'],r['width'],r['area'],r['mass']=values[r['material']][r['plate']-1]
 r['cumulativeOriginal']=cuX[r['plate']-1] if r['material']=='Cu' else feX[r['plate']-1] if r['material']=='Fe' else r['cumulativeCalculated']
 if r['material']=='Cu' and r['plate']==7:r['calculated']=2.870
# The damaged photograph cannot reliably establish these cells; preserve the gap.
d['footerNote']='手写备注、密度修正长句及页脚部分字迹模糊，待核对。原表Cu、钢块的个别计算厚度与累计列可能不一致，此处不自行改算原始记录。'
p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
W,H=2600,3540;im=Image.new('RGB',(W,H),'#fffef9');dr=ImageDraw.Draw(im)
fontpath='C:/Windows/Fonts/msyh.ttc';f=ImageFont.truetype(fontpath,34);small=ImageFont.truetype(fontpath,29);title=ImageFont.truetype(fontpath,64);bold=ImageFont.truetype(fontpath,40)
dr.text((W/2,60),'新样品几何参数',fill='#17252e',font=title,anchor='mt');dr.text((W/2,150),'2006-5-8',fill='#37454d',font=f,anchor='mt')
dr.text((80,220),'密度：钢块 7.83　黄铜块 8.31　实际 Fe 7.89　Cu 8.9',fill='#17252e',font=f)
dr.text((80,285),'原始参数转录；模糊数据标为“待核对”，不推算补齐。',fill='#46535b',font=f)
xs=[80,220,470,720,1050,1330,1660,1990,2520];heads=['片号','长 L/mm','宽 W/mm','面积 S/mm²','质量 M/g','计算 D/mm','实测 D/mm','累计 X/mm']
fmt=lambda v:'待核对' if v is None else str(v)
y=360
for mat,label in [('Fe','钢块 Fe'),('Al','铝块 Al'),('Pb','铅块 Pb'),('Cu','铜块 Cu')]:
 dr.text((80,y),label,fill='#17252e',font=bold);y+=60
 rows=[heads]+[[r['plate'],r['length'],r['width'],r['area'],r['mass'],r['calculated'],r['measured'],r['cumulativeOriginal']] for r in d['rows'] if r['material']==mat]
 for j,row in enumerate(rows):
  for k,value in enumerate(row):
   dr.rectangle((xs[k],y,xs[k+1],y+56),fill='#edf1f2' if j==0 else '#fffef9',outline='#8c999e',width=2)
   dr.text(((xs[k]+xs[k+1])/2,y+28),str(value) if j==0 else fmt(value),font=small,fill='#17252e' if value is not None else '#876544',anchor='mm')
  y+=56
 y+=28
dr.text((80,y+12),'原表铝、铅各7片，铜、钢各10片；桌面库存与原表一致。',font=small,fill='#46535b')
dr.text((80,y+65),'手写备注及部分原始数值待核对。个别计算厚度与累计列差异按原表保留。',font=small,fill='#46535b')
im.save('assets/reference/material-geometry-clean.png')
