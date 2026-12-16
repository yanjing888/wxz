import {doseRegistered} from './dosimetry.js';
import {equipment,preparationStage} from './preparation.js';
import {THICKNESS,sum} from './physics.js';
export const GAMMA_CORE=['Al','Cu','Pb'];
export function materialComplete(s,m){return Array.from({length:THICKNESS[m].length+1},(_,n)=>sum(THICKNESS[m].slice(0,n))).every(x=>s.records.some(r=>r.material===m&&Math.abs(r.thickness-x)<1e-5));}
export function gammaFlow(lab){
 const s=lab.s,m=s.material,n=s.plates.length,all=GAMMA_CORE.every(m=>materialComplete(s,m));
 const result=(title,text,action,label)=>({title,text,action,label});
 if(s.sessionEnded)return result('本次实验已结束','记录已保留，可查看和导出；再次操作需重新开始实验。','session-end','查看结束结果');
 if(s.dose?.endedAt&&!doseRegistered(s))return result('登记累计剂量','把剂量仪最下方的累计值填入记录表，单位为 μSv。','dose-log','打开剂量记录表');
 if(doseRegistered(s)&&!all)return result('已登记累计剂量','还有测量未完成。如需补测，请在剂量仪窗口恢复监测。','dose-log','查看剂量记录表');
 const acquired=s.snapshot?.source==='CS'&&s.elapsed>0;
 const recorded=acquired&&s.records.some(r=>r.config.startedAt===s.snapshot.startedAt&&r.config.material===s.snapshot.material&&r.config.plateCount===s.snapshot.plateCount);
 const stage=preparationStage(s);
 const reviewing=s.csTaken&&!s.cabinetOpen&&((all&&!n)||(acquired&&!recorded));
 if(stage&&!reviewing&&(s.hv>0||s.records.length||s.dose||Object.values(s.ppe).some(Boolean))){
  if(stage==='ppe'){
   const missing=Object.keys(equipment).filter(key=>!s.ppe[key]).map(key=>equipment[key]);
   return result('穿戴防护用品','点击防护用品柜中的'+missing.join('、')+'。可以同时预热谱仪。','ppe','定位防护用品柜');
  }
  if(stage==='dose')return result('开启剂量仪','按剂量仪的红色电源键开机，累计值会保留。','dose','定位剂量仪');
  const hint=!s.cabinetOpen?'点击柜门或把手开柜。':s.csTaken?'点击柜门关好放射源柜。':'点击柜内标有 ¹³⁷Cs 的虚拟源取出。';
  return result('领取虚拟放射源',hint,'cabinet','定位放射源柜');
 }
 if(all&&!s.running){
  if(n)return result('三种材料测量已齐','用镊子从最上片开始归还托盘中的全部吸收片，再处理数据。','samples','定位托盘与片组');
  if(s.sourceOpen)return result('取出虚拟源','点击仪器源位，取出虚拟源并放回台面。','source-position','定位源位');
  if(!s.analysisViewed)return result('绘制吸收曲线','Al、Cu、Pb的无片基准及逐片记录已齐。查看ln(I/I₀)–x拟合，μ为斜率绝对值。','analysis','查看吸收曲线与μ');
  if(s.hv>0)return result('将教学高压降到零','在仪器设置中将教学高压设为0，然后关闭谱仪。','setup','打开仪器设置');
  if(s.power)return result('关闭谱仪并整理','高压已归零，关闭谱仪电源，保留测量记录。','power-off','关闭谱仪');
  if(!s.discussion.trim())return result('填写报告讨论','填写统计误差、厚度/几何与散射影响及课后讨论，再导出自己的数据。','discussion','填写误差分析与讨论');
  if(!doseRegistered(s))return result('登记累计剂量','点击剂量仪屏幕，读取结束值，把最下方的累计剂量（μSv）填入记录表。','dose-log','打开剂量记录表');
  return result('已登记累计剂量','核对完成清单和实验记录，确认后结束本次实验。','end','结束实验');
 }
 if(!s.power)return result('开启谱仪电源','点击谱仪 POWER，调节教学高压，预热 20 教学分钟。'+(stage?'也可先到防护用品柜穿戴。':''),'power','定位谱仪电源');
 if(s.hv<=0)return result('启用教学高压','拖动 HV 旋钮启用教学高压。'+(stage?'预热期间可完成穿戴、开剂量仪与取源。':''),'setup','设置教学高压');
 if(s.source==='CS'&&!s.sourceOpen&&!s.manipulating&&!reviewing)return result('装入虚拟源','点击台面上的 ¹³⁷Cs 源或仪器源位，装入虚拟源。','source-position','定位源位');
 if(s.warm<1200)return result('预热至20教学分钟',`当前预热 ${(s.warm/60).toFixed(1)} / 20 分钟；可在仪器设置调整教学时间倍率，不等于实机等待时间。`,'setup','查看预热与时间倍率');
 if(!s.computerOn)return result('开启采集电脑','点击电脑主机电源开机，再点击显示器打开能谱采集窗口。','computer','定位主机电源');
 if(s.source!=='CS')return result('选择137Cs源','本实验采用137Cs。在仪器设置中选择137Cs源配置。','setup','打开仪器设置');
 if(s.snapshot&&!s.spectrumSafetyValid)return result('重新采集能谱','当前能谱已失效，请在采集窗口清除旧谱，再重新采集。','monitor','前往采集窗口');
 if(s.manipulating)return result('先放稳吸收片','把夹持中的片放到探头下方的绿色圈内，或按Esc取消夹持；夹持中不能采集。','samples','查看实验台');
 if(s.running)return result('正在采集本次能谱',`${m} ${n}片，已采集 ${s.elapsed.toFixed(1)} / ${s.duration} 秒；达到设定时间后自动停止。`,'monitor','查看正在采集的曲线');
 if(n&&!s.records.some(r=>r.material===m&&r.thickness===0))return result('先测该材料的无片基准',`${m}还没有I₀。请归还托盘上全部片，选择本轮材料，在0片时采谱并记录一次。`,'samples','归还吸收片');
 const missing=s.plates.find(p=>!s.thicknessReadings[`${p.material}_${p.index}`]);
 if(missing)return result('登记本片厚度',`已放入${m} ${n}片。先核对登记第${missing.index+1}片的教学标示厚度，再开始本次采谱。历史参数纸与当前教学样品不可混用。`,'thickness','登记所缺片厚');
 if(acquired&&!recorded){
  if(Object.keys(s.features).length<4)return result('读取四种谱特征','依次点击全能峰、康普顿边缘、X射线峰和反散射峰定位选区，核对后点击“读取当前特征”。读峰前勾选平滑显示。','features','读取并标记四种谱特征');
  if(!s.smooth)return result('读峰前平滑显示','勾选平滑显示，原始计数保持不变。','monitor','前往采集窗口');
  let peak=false;try{const c=(.662+.0337)/(.0044/s.snapshot.gain);peak=s.roi[0]<=c&&s.roi[1]>=c&&!!lab.analysis().fwhm;}catch{}
  if(!peak)return result('框选完整全能峰','在能谱中框选右侧的137Cs全能峰及两侧连续本底，不要选康普顿边缘或反散射峰作为吸收计数。','monitor','前往框选全能峰');
  return result('记录本次测量',`${m} ${n}片，总厚度 ${sum(s.plates.map(p=>p.thickness)).toFixed(2)} mm。谱已采集，点击记录写入片数、厚度、净全能峰面积和计数率。`,'save','记录本次测量');
 }
 if(materialComplete(s,m)){
  if(n)return result('该材料已测完','归还全部吸收片后，在仪器设置选择下一种尚未完成的材料。','samples','归还本组吸收片');
  return result('选择下一种材料','本轮材料的数据已齐。切换到未完成的Al、Cu或Pb，先测无片基准，再逐片累计。','setup','选择本轮材料');
 }
 const donePoint=s.records.some(r=>r.material===m&&r.plateCount===n);
 if(donePoint)return result('增加下一片并重新采谱',`当前${m} ${n}片已记录。用镊子再加一片、放平、登记厚度，然后重新采谱；放片本身不会生成数据。`,'samples','继续夹取下一片');
 return result(n?'为放好的片重新采谱':'测量无片基准',`${m} ${n}片；设定采集时间后点击开始。采集结束再框选完整全能峰并记录。`,'start',n?'开始本次采集':'开始无片基准采集');
}
export const GAMMA_INSTRUCTIONS=[
 '打开谱仪 POWER，拖动 HV 旋钮启用教学高压，预热 20 教学分钟。可同时或提前完成穿戴与取源。点击防护用品柜中的防护服、透明防护帽和手套，按剂量仪红色电源键开机，点击屏幕可查看读数。打开虚拟放射源柜，点击 ¹³⁷Cs 源放到实验台，再关好柜门。打开采集电脑主机，点击显示器进入采集窗口，在“仪器设置”选择 ¹³⁷Cs 和采集时间。',
 '点击“定位源位”，再点击台面上的 ¹³⁷Cs 源或仪器源位装入虚拟源。点击开始，等待采集结束，勾选平滑显示。在同一张 ¹³⁷Cs 谱上辨认全能峰、康普顿边缘、X 射线峰和反散射峰。依次点击名称定位选区，可拖动调整，再点击“读取当前特征”保存。切换特征不会生成新曲线。吸收测量使用完整全能峰，而不是只取峰顶单道。',
 '在“仪器设置”选择本轮材料 Al、Cu 或 Pb，按片号核对并登记单片厚度。托盘保持 0 片，开始采谱，结束后重新框选完整全能峰及两侧本底，点击记录，得到该材料的I₀。每种材料都先测自己的无片基准。',
 '选中镊子一次后可以连续取放。夹一片放平到探头下方，登记本片厚度，再点击开始采集。等待结束，框选全能峰，点击记录本次测量。每增加一片都重复这个循环；换材料前从最上片开始归还全部片。空镊子跟随鼠标，Esc或空白桌面可归还。',
 '主表记录材料、片数、净全能峰面积、单片厚度和累计厚度；采集明细保留时间、净计数率及统计误差。采集时间不同时以净计数率作I。数据处理作ln(I/I₀)–x直线拟合，斜率绝对值为μ；导出自己的CSV绘图，不能把讲义示例计数当作本次测量。',
 '必做材料为Al、Cu、Pb，钢块只作扩展，不增加必做负担。完成后归还片组，点击仪器源位把虚拟源取回台面，将高压归零并关闭谱仪。点击剂量仪屏幕，选择“读取结束值”，把最下方的累计剂量（μSv）填入记录表。登记后可确认结束实验。如需补测，先恢复监测，补测结束后重新读取并登记。右键点击防护用品柜的空位可逐件脱下，触屏可长按。填写误差分析和课后讨论并导出记录。'
];
