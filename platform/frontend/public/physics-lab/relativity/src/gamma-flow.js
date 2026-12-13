import {THICKNESS,sum} from './physics.js';
export const GAMMA_CORE=['Al','Cu','Pb'];
export function materialComplete(s,m){return Array.from({length:THICKNESS[m].length+1},(_,n)=>sum(THICKNESS[m].slice(0,n))).every(x=>s.records.some(r=>r.material===m&&Math.abs(r.thickness-x)<1e-5));}
export function gammaFlow(lab){
 const s=lab.s,m=s.material,n=s.plates.length,all=GAMMA_CORE.every(m=>materialComplete(s,m));
 const result=(title,text,action,label)=>({title,text,action,label});
 if(s.sessionEnded)return result('本次实验已结束','记录已保留，可查看和导出；再次操作需重新开始实验。','session-end','查看结束结果');
 if(!s.gloves)return result('先佩戴防护手套','点击桌面手套模型佩戴；未佩戴时不能操作仪器或取放样品。','gloves','定位桌面手套');
 if(all&&!s.running){
  if(n)return result('三种材料测量已齐','用镊子从最上片开始归还托盘中的全部吸收片，再处理数据。','samples','定位托盘与片组');
  if(!s.analysisViewed)return result('绘制吸收曲线','Al、Cu、Pb的无片基准及逐片记录已齐。查看ln(I/I₀)–x拟合，μ为斜率绝对值。','analysis','查看吸收曲线与μ');
  if(s.hv>0)return result('将教学高压降到零','在实验准备中将教学高压设为0，然后关闭谱仪。','setup','打开实验准备');
  if(s.power)return result('关闭谱仪并整理','高压已归零，关闭谱仪电源，保留测量记录。','power-off','关闭谱仪');
  if(!s.discussion.trim())return result('填写报告讨论','填写统计误差、厚度/几何与散射影响及课后讨论，再导出自己的数据。','discussion','填写误差分析与讨论');
  return result('必做流程已完成','三种材料、四种谱特征、曲线及讨论仍以完成清单为准。导出记录后结束本次操作。','record','查看并导出数据');
 }
 if(!s.power)return result('开启谱仪电源','点击谱仪POWER开关，然后调节教学高压。工作值须按实验室推荐值；此处仅模拟启用条件。','power','定位谱仪电源');
 if(s.hv<=0)return result('启用教学高压','操作HV旋钮或在实验准备中设置非零教学高压，开始累计预热时间。','setup','设置教学高压');
 if(s.warm<1200)return result('预热至20教学分钟',`当前预热 ${(s.warm/60).toFixed(1)} / 20 分钟；可在实验准备调整教学时间倍率，不等于实机等待时间。`,'setup','查看预热与时间倍率');
 if(!s.computerOn)return result('开启采集电脑','点击电脑主机电源开机，再点击显示器打开能谱采集窗口。','computer','定位主机电源');
 if(s.source!=='CS')return result('选择137Cs源','本实验采用137Cs。在实验准备中选择137Cs源配置。','setup','打开实验准备');
 if(s.manipulating)return result('先放稳吸收片','把夹持中的片放到探头下方的绿色圈内，或按Esc取消夹持；夹持中不能采集。','samples','查看实验台');
 if(s.running)return result('正在采集本次能谱',`${m} ${n}片，已采集 ${s.elapsed.toFixed(1)} / ${s.duration} 秒；达到设定时间后自动停止。`,'monitor','查看正在采集的曲线');
 if(n&&!s.records.some(r=>r.material===m&&r.thickness===0))return result('先测该材料的无片基准',`${m}还没有I₀。请归还托盘上全部片，选择本轮材料，在0片时采谱并记录一次。`,'samples','归还吸收片');
 const missing=s.plates.find(p=>!s.thicknessReadings[`${p.material}_${p.index}`]);
 if(missing)return result('登记本片厚度',`已放入${m} ${n}片。先核对登记第${missing.index+1}片的教学标示厚度，再开始本次采谱。历史参数纸与当前教学样品不可混用。`,'thickness','登记所缺片厚');
 const acquired=s.snapshot&&s.elapsed>0;
 const recorded=acquired&&s.records.some(r=>r.config.startedAt===s.snapshot.startedAt&&r.config.material===s.snapshot.material&&r.config.plateCount===s.snapshot.plateCount);
 if(acquired&&!recorded){
  if(Object.keys(s.features).length<4)return result('读取四种谱特征','依次点击全能峰、康普顿边缘、X射线峰和反散射峰定位选区，核对后点击“读取当前特征”。读峰前勾选平滑显示。','features','读取并标记四种谱特征');
  if(!s.smooth)return result('读峰前平滑显示','勾选平滑显示，原始计数保持不变。','monitor','前往采集窗口');
  let peak=false;try{const c=(.662+.0337)/(.0044/s.snapshot.gain);peak=s.roi[0]<=c&&s.roi[1]>=c&&!!lab.analysis().fwhm;}catch{}
  if(!peak)return result('框选完整全能峰','在能谱中框选右侧的137Cs全能峰及两侧连续本底，不要选康普顿边缘或反散射峰作为吸收计数。','monitor','前往框选全能峰');
  return result('记录本次测量',`${m} ${n}片，总厚度 ${sum(s.plates.map(p=>p.thickness)).toFixed(2)} mm。谱已采集，点击记录写入片数、厚度、净全能峰面积和计数率。`,'save','记录本次测量');
 }
 if(materialComplete(s,m)){
  if(n)return result('该材料已测完','归还全部吸收片后，在实验准备选择下一种尚未完成的材料。','samples','归还本组吸收片');
  return result('选择下一种材料','本轮材料的数据已齐。切换到未完成的Al、Cu或Pb，先测无片基准，再逐片累计。','setup','选择本轮材料');
 }
 const donePoint=s.records.some(r=>r.material===m&&r.plateCount===n);
 if(donePoint)return result('增加下一片并重新采谱',`当前${m} ${n}片已记录。用镊子再加一片、放平、登记厚度，然后重新采谱；放片本身不会生成数据。`,'samples','继续夹取下一片');
 return result(n?'为放好的片重新采谱':'测量无片基准',`${m} ${n}片；设定采集时间后点击开始。采集结束再框选完整全能峰并记录。`,'start',n?'开始本次采集':'开始无片基准采集');
}
export const GAMMA_INSTRUCTIONS=[
 '按讲义要求先佩戴手套。普通手套用于防接触污染，不能屏蔽γ射线；探头接收射线，137Cs放射源发出射线。再开启谱仪POWER与教学高压，预热20教学分钟。电脑通过主机电源开机；显示器用来打开采集窗口。实验准备中设置137Cs、采集时间和教学时间倍率，准备完成后开始采集。',
 '点击开始，等待采集结束；勾选平滑显示。四种特征在同一张能谱上。依次点击名称定位选区，可拖动调整，再点击“读取当前特征”保存。切换特征不会生成新曲线。吸收测量使用完整全能峰，而不是只取峰顶单道。',
 '在实验准备选择本轮材料Al、Cu或Pb。托盘保持0片，开始采谱，结束后重新框选完整全能峰及两侧本底，点击记录，得到该材料的I₀。每种材料都先测自己的无片基准。',
 '选中镊子一次后可以连续取放。夹一片放平到探头下方，登记本片厚度，再点击开始采集。等待结束，框选全能峰，点击记录本次测量。每增加一片都重复这个循环；换材料前从最上片开始归还全部片。空镊子跟随鼠标，Esc或空白桌面可归还。',
 '主表记录材料、片数、净全能峰面积、单片厚度和累计厚度；采集明细保留时间、净计数率及统计误差。采集时间不同时以净计数率作I。数据处理作ln(I/I₀)–x直线拟合，斜率绝对值为μ；导出自己的CSV绘图，不能把讲义示例计数当作本次测量。',
 '必做材料为Al、Cu、Pb，钢块只作扩展，不增加必做负担。完成后归还片组，高压归零、关闭谱仪，填写误差分析和教师布置的课后讨论并导出记录。'
];
