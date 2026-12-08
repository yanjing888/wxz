import {N,THICKNESS,sum,response,poisson,analyseROI,regress,pcMeV,correctAl,correctPlastic,equivalentB,interpolate,cubicFit} from './physics.js';
import {REL_RAIL} from './instrument-config.js';
import {AL_CORRECTION,PLASTIC_CORRECTION} from './lecture-tables.js';
import {correctionSlope} from './physics.js';
export const VERSION=1;
const copy=v=>JSON.parse(JSON.stringify(v));
export class Lab {
  constructor(kind='relativity',saved=null){
    if(!['relativity','gamma'].includes(kind))throw Error('未知实验');
    this.s={version:VERSION,kind,attemptId:globalThis.crypto?.randomUUID?.()||String(Date.now()),power:false,hv:0,coarse:16,fine:1,
      source:'CS',sourceOpen:false,cover:true,pump:false,vacuumAssumption:false,warm:0,speed:20,sourceSec:0,
      x:REL_RAIL.reference,x0:8,correction:'table',resolutionRecords:[],B:.079,slit:3.5,method:'average',fieldSamples:[],fieldModel:'',fieldX:null,trajectory:[],dataSource:'',material:'Al',plates:[],gloves:false,tweezers:false,lower:0,upper:511,analysisViewed:false,
      links:{HV:true,SIG:true,PRE:true},duration:60,elapsed:0,running:false,counts:Array(N).fill(0),snapshot:null,roi:[140,180],
      calibration:null,calPoints:[],records:[],background:null,features:{},discussion:'',events:[],finished:false,sessionSeconds:0,sessionEnded:false,sessionEndedAt:null};
    if(saved){
      if(saved.version!==VERSION||saved.kind!==kind||!Array.isArray(saved.counts)||saved.counts.length!==N||saved.counts.some(v=>!Number.isFinite(v)||v<0)||!Array.isArray(saved.records))throw Error('本机记录版本或内容不兼容，请导出备份后重置');
      this.s={...this.s,...copy(saved),running:false,manipulating:false};
    }
    this.listeners=new Set();this.rng=Math.random;
  }
  on(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  emit(){for(const fn of this.listeners)fn(this.s);}
  log(action,detail={}){this.s.events.push({time:new Date().toISOString(),action,...copy(detail)});this.s.finished=false;}
  cfg(){const s=this.s;return {kind:s.kind,source:s.source,sourceOpen:s.sourceOpen,gain:s.coarse*s.fine/16,hv:s.hv,material:s.material,thickness:sum(s.plates.map(p=>p.thickness)),x:s.x,x0:s.x0,B:s.B,slit:s.slit,correction:s.correction,fieldModel:s.fieldModel,plateCount:s.plates.length,thicknesses:s.plates.map(p=>p.thickness),lower:s.lower,upper:s.upper,method:s.method,calibration:copy(s.calibration)};}
  idle(){if(this.s.running)throw Error('请先停止采集，再改变仪器或样品');}
  clear(){this.s.counts=Array(N).fill(0);this.s.elapsed=0;this.s.snapshot=null;}
  endSession(){const s=this.s;if(s.sessionEnded)return;s.running=false;s.manipulating=false;s.sessionEnded=true;s.sessionEndedAt=new Date().toISOString();const finished=s.finished;this.log('session-ended',{records:s.records.length,seconds:s.sessionSeconds});s.finished=finished;this.emit();}
  resumeSession(){if(!this.s.sessionEnded)return;this.s.sessionEnded=false;this.log('session-resumed');this.emit();}
  change(key,value){
    if(this.s.sessionEnded&&!['discussion','method'].includes(key))throw Error('本次操作已结束，请先点击“继续实验”');
    this.idle();const s=this.s;
    const ranges={hv:[0,1000],fine:[1,3],x:[REL_RAIL.min,REL_RAIL.max],x0:[0,13],B:[.078,.080],slit:[3,4],duration:[1,3600],speed:[1,120],lower:[0,510],upper:[1,511]};
    if(ranges[key]){value=Number(value);if(!Number.isFinite(value)||value<ranges[key][0]||value>ranges[key][1])throw Error(`${key}超出允许范围`);}
    const enums={source:['BG','CS','CO','NA','BETA'],coarse:[4,8,16,32],material:['Al','Cu','Pb'],method:['average','equivalent','trajectory'],correction:['table','formula']};
    if(enums[key]&&!enums[key].includes(value))throw Error('不支持的设置');
    if(!ranges[key]&&!enums[key]&&!['gloves','tweezers','discussion'].includes(key))throw Error('不支持的参数');
    if(s[key]===value)return;
    if(key==='hv'&&value>0&&!s.power)throw Error('先开启主机，再设置高压');
    if(key==='lower'&&value>=s.upper||key==='upper'&&value<=s.lower)throw Error('下阈值必须小于上阈值');
    if(key==='source'&&s.sourceOpen)throw Error('先关闭虚拟源，再更换源配置');
    if(key==='source'&&s.kind==='gamma'&&!['CS','BG'].includes(value))throw Error('γ吸收实验使用137Cs源');
    if(key==='material'&&s.plates.length)throw Error('先取回托盘上的吸收片，再更换材料');
    if(['hv','coarse','fine'].includes(key)){s.calibration=null;s.calPoints=[];}
    s[key]=value;
    if(key==='B'&&s.fieldModel==='lecture-uniform'){s.fieldSamples=[];s.fieldModel='';s.fieldX=null;s.dataSource='';}
    if(!['gloves','tweezers','discussion','speed','duration','method'].includes(key))this.clear();
    this.log('set',{key,value});this.emit();
  }
  act(action,arg){
    const s=this.s;
    if(s.sessionEnded&&!['stop','roi','record','feature','calpoint','calfit','background','finish','resolution'].includes(action))throw Error('本次操作已结束，请先点击“继续实验”');
    if(!['stop','roi','clear'].includes(action))this.idle();
    if(action==='power'){
      if(s.power&&s.hv>0)throw Error('先将高压降至0，再关闭主机');
      s.power=!s.power;if(!s.power){s.warm=0;s.sourceOpen=false;}this.clear();
    }else if(action==='cover'){
      if(s.sourceOpen)throw Error('先关闭虚拟源，再操作防护罩');s.cover=!s.cover;
    }else if(action==='pump'){
      if(s.sourceOpen)throw Error('先关闭虚拟源，再操作真空教学条件');s.pump=!s.pump;s.vacuumAssumption=false;
    }else if(action==='vacuum'){
      if(!s.pump)throw Error('请先操作泵开关');s.vacuumAssumption=true;
    }else if(action==='source'){
      if(!s.sourceOpen&&s.kind==='relativity'&&s.source==='BETA'&&(!s.cover||!s.vacuumAssumption))throw Error('β测量需要防护罩就位，并选择已说明的真空教学条件');
      if(!s.sourceOpen&&s.kind==='gamma'&&!s.gloves)throw Error('先完成讲义要求的手套防护准备');
      s.sourceOpen=!s.sourceOpen;this.clear();
    }else if(action==='link'){
      if(s.power||s.hv>0)throw Error('接线练习需断电且高压为0');
      if(!['HV','SIG','PRE'].includes(arg))throw Error('未知连接');s.links[arg]=!s.links[arg];
    }else if(action==='add'){
      if(s.kind!=='gamma')throw Error('本实验无吸收片操作');
      if(!s.gloves||!s.tweezers)throw Error('先戴手套并选择镊子，再取放金属片');
      if(arg&&arg!==s.material){if(s.plates.length)throw Error('先清空托盘');s.material=arg;}
      const list=THICKNESS[s.material],i=s.plates.length;if(i>=list.length)throw Error('该材料库存已用完');
      s.plates.push({material:s.material,index:i,thickness:list[i]});this.clear();
    }else if(action==='remove'){
      if(!s.tweezers)throw Error('请用镊子取回吸收片');if(!s.plates.length)throw Error('托盘为空');s.plates.pop();this.clear();
    }else if(action==='start'){
      const errors=this.ready();if(errors.length)throw Error(errors.join('；'));
      if(s.elapsed>=s.duration)throw Error('本次采集已完成，请清除或记录后开始新一次采集');
      if(!s.snapshot)s.snapshot={...this.cfg(),fieldSamples:copy(s.fieldSamples),fieldX:s.fieldX,trajectory:copy(s.trajectory),dataSource:s.dataSource,startedAt:new Date().toISOString()};
      response(s.snapshot);s.running=true;
    }else if(action==='stop')s.running=false;
    else if(action==='clear'){s.running=false;this.clear();}
    else if(action==='roi'){
      const [lo,hi]=arg.map(Number).sort((a,b)=>a-b);if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi>=N||hi-lo<6)throw Error('ROI需在0–511道，且至少7道');s.roi=[Math.round(lo),Math.round(hi)];
    }else if(action==='calpoint'){
      if(!s.snapshot||!['CS','CO','NA'].includes(s.snapshot.source))throw Error('请先采集定标源能谱');
      const allowed={CS:[.184,.662],CO:[1.170,1.330],NA:[.511,1.275,1.786]}[s.snapshot.source];
      const energy=Number(arg);if(!allowed.includes(energy))throw Error('该能量不属于本次定标源');
      const a=this.analysis();if(!a.fwhm)throw Error('请完整包围单个峰，包含两侧半高位置');
      const p={energy,ch:a.centroid,source:s.snapshot.source,roi:copy(s.roi),time:s.elapsed};
      s.calPoints=s.calPoints.filter(p=>p.energy!==energy);s.calPoints.push(p);s.calibration=null;
    }else if(action==='calfit'){
      const required=[.184,.662,1.170,1.330];if(s.kind==='relativity'&&!required.every(e=>s.calPoints.some(p=>p.energy===e)))throw Error('先完成讲义表1的4个定标点');
      if(s.calPoints.length<2)throw Error('至少需要两个定标点');
      const fit=regress(s.calPoints.map(p=>p.ch),s.calPoints.map(p=>p.energy));if(fit.b<=0)throw Error('定标斜率应为正，请检查峰与能量对应关系');s.calibration={...fit,points:copy(s.calPoints)};
    }else if(action==='background'){
      if(!s.snapshot||s.snapshot.source!=='BG')throw Error('先在本底配置下采集');s.background={counts:[...s.counts],time:s.elapsed};
    }else if(action==='record')this.record();
    else if(action==='feature'){
      if(s.snapshot?.source!=='CS')throw Error('先采集Cs能谱');
      if(!['photopeak','compton','backscatter','xray'].includes(arg))throw Error('未知谱特征');
      let ch=(s.roi[0]+s.roi[1])/2;if(arg!=='compton'){const a=this.analysis();if(!a.fwhm)throw Error('请完整包围该峰再标记峰位');ch=a.centroid;}
      s.features[arg]={channel:ch,energy:s.calibration?s.calibration.a+s.calibration.b*ch:null,range:[...s.roi],counts:[...s.counts],time:s.elapsed};
    }else if(action==='resolution'){
      if(s.kind!=='gamma'||s.snapshot?.source!=='CS')throw Error('先采集137Cs能谱');
      if(!s.calibration)throw Error('先选取Cs的反散射峰与全能峰完成两点定标，再计算能量分辨率');
      const a=this.analysis(),energy=s.calibration.a+s.calibration.b*a.centroid;if(!a.fwhm||energy<.60||energy>.72)throw Error('请完整选择137Cs全能峰');
      s.resolutionRecords.push({ch:a.centroid,fwhmCH:a.fwhm,energy,deltaEnergy:Math.abs(s.calibration.b)*a.fwhm,resolution:Math.abs(s.calibration.b)*a.fwhm/energy,time:s.elapsed,calibration:copy(s.calibration)});
    }else if(action==='finish'){
      const checks=this.checklist();if(checks.some(c=>!c.done&&!c.optional))throw Error('还有必做环节未完成，请查看讲义进度');s.finished=true;
    }else throw Error('未知操作');
    this.log(action,{arg});if(action==='finish')s.finished=true;this.emit();
  }
  ready(){const s=this.s,e=[];if(s.manipulating)e.push('请先放好夹持中的样品或取消操作');if(!s.power)e.push('请开启主机');if(s.hv<=0)e.push('请设置教学高压（实机遵循实验室推荐值）');if(Object.values(s.links).some(v=>!v))e.push('检查高压、信号和低压连接');
    if(s.kind==='gamma'&&s.warm<1200)e.push('预热尚未达到20教学分钟');
    if(s.source!=='BG'&&!s.sourceOpen)e.push('请打开虚拟源');
    if(s.source==='BETA'){
      if(!s.calibration)e.push('先完成能量定标');if(!s.cover)e.push('防护罩未就位');if(!s.pump||!s.vacuumAssumption)e.push('未采用真空教学条件');
    }return e;
  }
  tick(dt){
    if(this.s.sessionEnded)return;
    const s=this.s,seconds=Math.min(1,Math.max(0,dt))*s.speed;
    if(s.power&&s.hv>0)s.warm+=seconds;
    if(s.running){
      const t=Math.min(seconds,s.duration-s.elapsed),rates=response(s.snapshot);
      for(let i=0;i<N;i++)s.counts[i]+=poisson(rates[i]*t,this.rng);
      s.elapsed+=t;if(s.elapsed>=s.duration){s.running=false;this.log('acquisition-completed',{seconds:s.elapsed});}
    }this.emit();
  }
  analysis(){return analyseROI(this.s.counts,...this.s.roi,this.s.elapsed,true);}
  record(){
    const s=this.s,c=s.snapshot;if(!c||s.elapsed<=0)throw Error('请先完成采集');
    const a=this.analysis();if(!a.fwhm)throw Error('ROI未完整包围峰，无法可靠记录峰位');
    let record={id:globalThis.crypto?.randomUUID?.()||`${Date.now()}-${s.records.length}`,time:s.elapsed,counts:[...s.counts],roi:copy(s.roi),analysis:a,config:copy(c)};
    if(s.kind==='relativity'){
      if(c.source!=='BETA'||!c.calibration)throw Error('测量表仅记录已定标的β能谱');
      const ek=c.calibration.a+c.calibration.b*a.centroid;
      if(ek<.2||ek>1.95)throw Error('能量超出讲义修正适用范围');
      const correction=c.correction||'formula';const e0=correctAl(ek,correction),em=correctPlastic(e0,correction);let pc;
      // Method is an analysis choice, but imported field data are frozen at acquisition.
      const method=s.method;
      if(method==='equivalent'){
        if(c.fieldModel!=='lecture-uniform'&&c.fieldX!==c.x)throw Error('沿轨迹磁场样本不属于本次位置；请为当前位置重新导入并采集');
        const b=equivalentB(c.fieldSamples);pc=pcMeV(b,c.x,c.x0);
      }else if(method==='trajectory')pc=interpolate(c.trajectory,c.x);
      else pc=pcMeV(c.B,c.x,c.x0);
      const es=correctPlastic(em,correction),dEk=Math.abs(c.calibration.b)*.5,dE0=(correction==='table'?correctionSlope(AL_CORRECTION,ek):.9519+.036*ek)*dEk,dEm=(correction==='table'?correctionSlope(PLASTIC_CORRECTION,e0):.9746+.0192*e0)*dE0,dEs=(correction==='table'?correctionSlope(PLASTIC_CORRECTION,em):.9746+.0192*em)*dEm;
      Object.assign(record,{ch:a.centroid,correction,fieldModel:c.fieldModel||'provided',fieldDataSource:c.dataSource||'',x:c.x,x0:c.x0,R:Math.abs(c.x-c.x0)/2,pc,ek,e0,em,es,dEk,dE0,dEm,dEs,
        dPc:method==='average'?pc*(.005+.1/Math.abs(c.x-c.x0)):null,method,
        correctionWarnings:correction==='formula'&&(e0<.382||e0>1.752||em<.382||em>1.752)?['塑料膜经验式输入超出讲义表4列出的E1范围，涉及外推，须教师核实；窗材料及公式方向本身仍待确认']:[],
        statisticsWarning:a.peakCount<2000?'峰顶单道计数不足2000，讲义±0.5道寻峰误差假设的统计条件尚未满足，建议延长采集。':'',
        uncertainty:'峰位±0.5道传播；平均场动量采用讲义上限估计，未含定标/材料系统误差；导入方法缺少原始误差时不虚构Δpc'});
    }else{
      if(c.source!=='CS')throw Error('吸收表仅记录Cs全能峰');
      // This is a guard against accidentally recording a low-energy peak as the full-energy peak.
      const expected=(.662+.0337)/(.0044/c.gain);
      if(expected<s.roi[0]||expected>s.roi[1])throw Error('吸收测量需选择Cs全能峰');
      if(c.thickness>0&&!s.records.some(r=>r.material===c.material&&r.thickness===0))throw Error('先记录该材料的无片基准');
      Object.assign(record,{material:c.material,plateCount:c.plateCount,singleThickness:c.thicknesses?.at(-1)||0,thickness:c.thickness,peakCount:a.peakCount,gross:a.gross,net:a.net,rate:a.rate,sigmaRate:a.sigmaRate});
    }
    s.records.push(record);
  }
  fits(){const s=this.s;if(s.kind==='relativity'){
    const rows=s.records.filter(r=>r.method===s.method&&(r.correction||'formula')===s.correction);if(new Set(rows.map(r=>r.pc)).size<4)return null;
    return cubicFit(rows.map(r=>r.pc),rows.map(r=>r.em));
  }const fits={};for(const m of Object.keys(THICKNESS)){
    const rows=s.records.filter(r=>r.material===m&&r.rate>0);if(new Set(rows.map(r=>r.thickness)).size>=2)fits[m]=regress(rows.map(r=>r.thickness),rows.map(r=>Math.log(r.rate)));
  }return fits;}
  checklist(){const s=this.s;
    if(s.kind==='gamma')return [
      {label:'预热20教学分钟',done:s.warm>=1200||s.events.some(e=>e.action==='record')},
      {label:'标注全能峰、康普顿边缘、X射线峰、反散射峰（γ讲义p27）',done:Object.keys(s.features).length===4},
      {label:'计算并保存全能峰能量分辨率（γ讲义p2）',done:s.resolutionRecords?.length>0},
      ...Object.keys(THICKNESS).map(m=>({label:`${m}：基准及逐片累计厚度测量`,done:Array.from({length:THICKNESS[m].length+1},(_,n)=>sum(THICKNESS[m].slice(0,n))).every(x=>s.records.some(r=>r.material===m&&Math.abs(r.thickness-x)<1e-5))})),
      {label:'三种材料吸收曲线与线性吸收系数（γ讲义p22、28、30）',done:s.analysisViewed&&Object.keys(this.fits()).length===3},
      {label:'填写误差分析与课后思考（内容由教师审核，γ讲义p31、33）',done:s.discussion.trim().length>0},
      {label:'取回吸收片，关闭源、高压与主机',done:s.records.length>0&&!s.plates.length&&!s.sourceOpen&&s.hv===0&&!s.power}];
    return [
      {label:'Cs与Co四点能量定标',done:s.calibration?.points?.filter(p=>[.184,.662,1.170,1.330].includes(p.energy)).length===4||s.records.some(r=>r.config.calibration?.points?.length>=4)},
      {label:'至少7个不同位置的β谱、能量修正与误差估计',done:new Set(s.records.filter(r=>r.method==='average').map(r=>r.x)).size>=7},
      {label:'至少7位置等效场计算（实测资料未提供时可用注明的均匀场算例）',done:new Set(s.records.filter(r=>r.method==='equivalent').map(r=>r.x)).size>=7},
      {label:'径迹插值（需教师位置—动量表）',done:s.records.some(r=>r.method==='trajectory'),optional:true},
      {label:'比较经典、相对论与三次拟合曲线',done:s.analysisViewed&&!!this.fits()},
      {label:'误差分析、理论偏差、改进建议及p与Δx近似讨论（讲义p16）',done:s.discussion.trim().length>0},
      {label:'结束测量：关闭源、高压与主机',done:s.records.length>0&&!s.sourceOpen&&s.hv===0&&!s.power}];
  }
  importData(data){
    if(this.s.sessionEnded)throw Error('本次操作已结束，请先点击“继续实验”');
    this.idle();if(!data.source?.trim())throw Error('必须填写实测/教师数据的来源，不能匿名补造');
    if(data.fieldSamples?.length)equivalentB(data.fieldSamples);
    if(data.trajectory?.length)interpolate(data.trajectory,data.trajectory[0][0]);
    if(data.uniformLecture&&(!data.fieldSamples?.length||data.fieldSamples.some(p=>Math.abs(p[1]-this.s.B)>1e-10)))throw Error('均匀场教学算例必须使用当前B常数，不冒充实测分布');
    this.s.fieldModel=data.uniformLecture?'lecture-uniform':'provided';this.s.fieldSamples=copy(data.fieldSamples||[]);this.s.fieldX=this.s.x;this.s.trajectory=copy(data.trajectory||[]);this.s.dataSource=data.source.trim();this.clear();this.log('import-field-data',{source:data.source});this.emit();
  }
  result(){return {schema:'wxz-modern-physics-v1',experiment:this.s.kind,simulation:true,generatedAt:new Date().toISOString(),state:copy(this.s),checklist:this.checklist(),analysis:this.fits(),
    fullLectureCovered:false,limitations:['未提供实测磁场分布及泵阀规程','探测窗材料与薄膜修正表述需教师确认','响应强度、效率与分辨率为教学模型参数，不是设备实测']};}
}
