import {CS_FEATURES,featureRange,energyChannel} from './gamma-spectrum.js';
import {N,THICKNESS,sum,response,poisson,analyseROI,regress,pcMeV,correctAl,correctPlastic,equivalentB,interpolate,cubicFit} from './physics.js';
import {REL_RAIL} from './instrument-config.js';
import {AL_CORRECTION,PLASTIC_CORRECTION} from './lecture-tables.js';
import {correctionSlope} from './physics.js';
export const VERSION=1;
const copy=v=>JSON.parse(JSON.stringify(v));
export class Lab {
  constructor(kind='relativity',saved=null){
    if(!['relativity','gamma'].includes(kind))throw Error('未知实验');
    this.s={version:VERSION,kind,attemptId:globalThis.crypto?.randomUUID?.()||String(Date.now()),power:false,computerOn:false,hv:0,coarse:16,fine:1,
      source:'CS',sourceOpen:false,cover:true,safetyChecked:false,spectrumSafetyValid:true,pump:false,vacuumAssumption:false,warm:0,speed:20,sourceSec:0,
      x:REL_RAIL.reference,x0:8,correction:'table',resolutionRecords:[],B:.079,slit:3.5,method:'average',fieldSamples:[],fieldModel:'',fieldX:null,trajectory:[],dataSource:'',material:'Al',plates:[],gloves:false,glovesRemovedLock:false,tweezers:false,smooth:true,thicknessReadings:{},lower:0,upper:511,analysisViewed:false,independentPlotConfirmed:false,
      links:{HV:true,SIG:true,PRE:true},duration:60,elapsed:0,running:false,counts:Array(N).fill(0),snapshot:null,roi:[140,180],
      calibration:null,calPoints:[],records:[],background:null,features:{},discussion:'',events:[],finished:false,sessionSeconds:0,sessionEnded:false,sessionEndedAt:null};
    if(saved){
      if(saved.version!==VERSION||saved.kind!==kind||!Array.isArray(saved.counts)||saved.counts.length!==N||saved.counts.some(v=>!Number.isFinite(v)||v<0)||!Array.isArray(saved.records))throw Error('本机记录版本或内容不兼容，请导出备份后重置');
      this.s={...this.s,...copy(saved),running:false,manipulating:false};
    }
    if(kind==='relativity'&&(this.s.x<REL_RAIL.min||this.s.x>REL_RAIL.max)){const previousX=this.s.x;this.s.x=Math.max(REL_RAIL.min,Math.min(REL_RAIL.max,previousX));this.s.spectrumSafetyValid=false;this.s.events.push({time:new Date().toISOString(),action:'rail-position-restored',previousX,x:this.s.x,message:'滑台已归位至当前模型允许行程，保留已有记录；重新采集后可记录新数据'});}
    if(kind==='relativity'&&!this.s.cover){this.s.cover=true;this.s.sourceOpen=false;this.s.safetyChecked=false;this.s.spectrumSafetyValid=false;this.s.events.push({time:new Date().toISOString(),action:'safety-violation',code:'RESTORED_OPEN_COVER',severity:'critical',message:'恢复的场景曾缺少防护罩；已归位并停用源，须重新检查并采谱'});}
    if(kind==='gamma'&&(this.s.glovesRemovedLock||(!this.s.gloves&&this.s.sourceOpen))){this.s.glovesRemovedLock=false;this.s.gloves=false;this.s.sourceOpen=false;this.s.running=false;this.s.manipulating=false;this.s.tweezers=false;this.s.spectrumSafetyValid=false;}
    this.s.glovesRemovedLock=false;
    if(kind==='gamma'&&this.s.plates.some(p=>!Number.isFinite(THICKNESS[p.material]?.[p.index]))){this.s.plates=[];this.s.sourceOpen=false;this.s.spectrumSafetyValid=false;this.s.events.push({time:new Date().toISOString(),action:'inventory-restored',message:'库存已按原表调整，旧场景中的超库存片已归位；历史测量记录保留，重新采集后继续。'});}
    this.listeners=new Set();this.rng=Math.random;
  }
  on(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
  emit(){for(const fn of this.listeners)fn(this.s);}
  log(action,detail={}){this.s.events.push({time:new Date().toISOString(),action,...copy(detail)});this.s.finished=false;}
  safetyViolation(code,message){const s=this.s;s.running=false;s.safetyChecked=false;this.log('safety-violation',{code,severity:'critical',message,source:s.source,sourceOpen:s.sourceOpen,cover:s.cover,hv:s.hv});this.emit();const error=new Error('安全警告：'+message);error.code=code;error.severity='critical';throw error;}
  cfg(){const s=this.s;return {kind:s.kind,source:s.source,sourceOpen:s.kind==='gamma'?s.source!=='BG':s.sourceOpen,cover:s.cover,safetyChecked:s.safetyChecked,vacuumAssumption:s.vacuumAssumption,gain:s.coarse*s.fine/16,hv:s.hv,material:s.material,thickness:sum(s.plates.map(p=>p.thickness)),x:s.x,x0:s.x0,B:s.B,slit:s.slit,correction:s.correction,fieldModel:s.fieldModel,plateCount:s.plates.length,thicknesses:s.plates.map(p=>p.thickness),lower:s.lower,upper:s.upper,method:s.method,calibration:copy(s.calibration)};}
  idle(){if(this.s.running)throw Error('请先停止采集，再改变仪器或样品');}
  clear(){this.s.spectrumSafetyValid=true;this.s.counts=Array(N).fill(0);this.s.elapsed=0;this.s.snapshot=null;this.s.activeFeature=null;}
  endSession(){const s=this.s;if(s.sessionEnded)return;s.running=false;s.manipulating=false;s.sessionEnded=true;s.sessionEndedAt=new Date().toISOString();const finished=s.finished;this.log('session-ended',{records:s.records.length,seconds:s.sessionSeconds});s.finished=finished;this.emit();}
  resumeSession(){if(this.s.sessionEnded)throw Error('本次实验已结束，请重新开始实验');}
  requireGloves(){if(this.s.kind==='gamma'&&!this.s.gloves)this.safetyViolation('GLOVES_REQUIRED','未佩戴防护手套，实验操作已禁止。请先点击桌面的手套模型佩戴，再操作仪器或取放样品。关闭提醒不会解除限制。');}
  requireClosedCover(){if(this.s.kind==='relativity'&&!this.s.cover)throw Error('防护罩已打开：请先合上防护罩，其他实验操作已锁定。');}
  change(key,value){
    if(this.s.sessionEnded&&key!=='discussion')throw Error('本次实验已结束，请重新开始实验');
    this.requireClosedCover();
    if(this.s.kind==='gamma'&&key==='gloves'){
      const s=this.s;if(typeof value!=='boolean')throw Error('手套状态无效');if(s.gloves===value)return;
      s.gloves=value;
      if(value){s.glovesRemovedLock=false;this.log('gloves-worn');this.emit();return;}
      s.glovesRemovedLock=false;s.running=false;s.sourceOpen=false;s.tweezers=false;s.manipulating=false;s.spectrumSafetyValid=false;
      this.safetyViolation('GLOVES_REMOVED','手套已摘下，实验操作和采集已停止。请回到桌面手套处重新佩戴。停止采集或关闭仪器不会使放射源停止发射射线；普通手套不能屏蔽γ射线。');
    }

    if(key!=='discussion')this.requireGloves();
    if(this.s.sessionEnded&&!['discussion','method','independentPlotConfirmed'].includes(key))throw Error('本次实验已结束，请重新开始实验');
    if(this.s.kind==='relativity'&&key==='hv'&&Number(value)>1000)this.safetyViolation('HV_OUT_OF_RANGE','高压超出设备0–1000V调节范围。已阻止设置，请按实验室推荐值操作。');
    this.idle();const s=this.s;
    const ranges={hv:[0,1000],fine:[1,3],x:[REL_RAIL.min,REL_RAIL.max],x0:[0,13],B:[.078,.080],slit:[3,4],duration:[1,3600],speed:[1,120],lower:[0,510],upper:[1,511]};
    if(ranges[key]){value=Number(value);if(!Number.isFinite(value)||value<ranges[key][0]||value>ranges[key][1])throw Error(`${key}超出允许范围`);}
    const enums={source:['BG','CS','CO','NA','BETA'],coarse:[4,8,16,32],material:['Fe','Al','Cu','Pb'],method:['average','equivalent','trajectory'],correction:['table','formula']};
    if(enums[key]&&!enums[key].includes(value))throw Error('不支持的设置');
    if(!ranges[key]&&!enums[key]&&!['gloves','tweezers','discussion','smooth','independentPlotConfirmed'].includes(key))throw Error('不支持的参数');
    if(key==='independentPlotConfirmed'&&(s.kind!=='relativity'||typeof value!=='boolean'))throw Error('独立绘图确认无效');
    if(s[key]===value)return;
    if(key==='tweezers'&&value&&s.kind==='gamma'&&!s.gloves)throw Error('请先佩戴手套，再拿取镊子和金属片');
    if(key==='hv'&&value>0&&!s.power)throw Error('先开启主机，再设置高压');
    if(key==='lower'&&value>=s.upper||key==='upper'&&value<=s.lower)throw Error('下阈值必须小于上阈值');
    if(key==='source'&&s.kind==='relativity'&&s.sourceOpen){if(s.kind==='relativity')this.safetyViolation('SOURCE_CHANGE_WHILE_EXPOSED','必须先关闭当前源，再更换源配置。已阻止换源并停止采集。');throw Error('先关闭虚拟源，再更换源配置');}
    if(key==='source'&&s.kind==='gamma'&&!['CS','BG'].includes(value))throw Error('γ吸收实验使用137Cs源');
    if(key==='material'&&s.plates.length)throw Error('先取回托盘上的吸收片，再更换材料');
    if(key==='gloves'&&!value&&s.kind==='gamma'&&(s.sourceOpen||s.manipulating||s.plates.length))throw Error('虚拟源使用中或正在夹持样品，请保持手套防护；先放好样品并关闭虚拟源');
    if(['hv','coarse','fine'].includes(key)){s.calibration=null;s.calPoints=[];}
    s[key]=value;
    if(key==='B'&&s.fieldModel==='lecture-uniform'){s.fieldSamples=[];s.fieldModel='';s.fieldX=null;s.dataSource='';}
    if(!['gloves','tweezers','discussion','smooth','speed','duration','method','independentPlotConfirmed'].includes(key))this.clear();
    this.log('set',{key,value});this.emit();
  }
  act(action,arg){
    const s=this.s;

    if(s.sessionEnded&&action!=='stop')throw Error('本次实验已结束，请重新开始实验');
    if(action!=='stop')this.requireGloves();
    if(action!=='cover')this.requireClosedCover();
    if(action==='cover'&&s.kind==='relativity'){
      s.cover=!s.cover;s.running=false;s.safetyChecked=false;
      if(!s.cover){s.sourceOpen=false;s.spectrumSafetyValid=false;this.log('cover',{closed:false});this.safetyViolation('COVER_OPENED','防护罩已打开：存在放射源暴露风险。仿真已停止采集并关闭虚拟源，当前谱不可记录。请合上防护罩，重新检查防护与接线后再启用源、重新采集。实物开罩须由教师按实验室规程处理。');}
      this.log('cover',{closed:true});this.emit();return;
    }
    if(action==='link'&&s.kind==='relativity'&&(s.power||s.hv>0))this.safetyViolation('LIVE_CABLE_OPERATION','禁止带电插拔探测器接线。请关闭源、高压归零并断电后检查。');
    if(!['stop','roi','clear'].includes(action))this.idle();
    if(s.kind==='gamma'&&!s.gloves&&['start','add','remove','thickness','calpoint','calfit','background','record','feature','resolution'].includes(action))throw Error('请先点击桌面手套模型佩戴，再进行此实验操作');
    if(action==='computer'){s.computerOn=!s.computerOn;}else if(action==='check-safety'){
      if(s.kind!=='relativity')throw Error('本检查适用于相对论实验');
      if(!s.cover)throw Error('防护罩未就位，不能确认检查');
      if(Object.values(s.links).some(v=>!v))throw Error('请先恢复高压、信号及低压连接');
      s.safetyChecked=true;
    }else if(action==='power'){
      if(s.power&&s.hv>0)throw Error('先将高压降至0，再关闭主机');
      s.power=!s.power;if(!s.power){s.warm=0;s.sourceOpen=false;}this.clear();
    }else if(action==='cover'){
      if(s.sourceOpen)throw Error('先关闭虚拟源，再操作防护罩');s.cover=!s.cover;
    }else if(action==='pump'){
      if(s.sourceOpen)throw Error('先关闭虚拟源，再操作真空教学条件');s.pump=!s.pump;s.vacuumAssumption=false;
    }else if(action==='vacuum'){
      if(!s.pump)throw Error('请先操作泵开关');s.vacuumAssumption=true;
    }else if(action==='source'){
      if(!s.sourceOpen&&s.kind==='relativity'&&(!s.cover||!s.safetyChecked))this.safetyViolation('SOURCE_WITHOUT_PROTECTION','开启放射源前须完成防护罩与接线检查。已阻止开启。');
      if(!s.sourceOpen&&s.kind==='relativity'&&s.source==='BETA'&&!s.calibration)throw Error('请先完成Cs、Co四点能量定标，再启用β源');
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
      if(!s.gloves||!s.tweezers)throw Error('先戴手套并用镊子取回吸收片');if(!s.plates.length)throw Error('托盘为空');s.plates.pop();this.clear();
    }else if(action==='thickness'){
      if(s.kind!=='gamma')throw Error('本实验无吸收片厚度登记');
      const {material,index,value}=arg||{},expected=THICKNESS[material]?.[index];
      if(!Number.isFinite(expected)||!Number.isInteger(index)||!Number.isFinite(Number(value)))throw Error('请选择材料和片号，填写有效厚度');
      if(Math.abs(Number(value)-expected)>.0051)throw Error('登记值与本教学样品标示的片厚不一致，请核对读数（单位mm）');
      s.thicknessReadings[`${material}_${index}`]={value:Number(value),source:material==='Cu'?'讲义p30教学样品标示值':'照片代表值教学样品标示值',registeredAt:new Date().toISOString()};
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
    else if(action==='locate-feature'){
      if(s.kind!=='gamma'||!CS_FEATURES[arg])throw Error('未知谱特征');
      if(!s.snapshot||s.elapsed<=0)throw Error('请先采集137Cs能谱，再定位和读取特征');
      if(s.snapshot.source!=='CS')throw Error('请先采集137Cs能谱');
      s.roi=featureRange(arg,s.snapshot);s.activeFeature=arg;
    }else if(action==='feature'){
      if(s.kind==='gamma'&&!s.smooth)throw Error('讲义p29要求读峰前进行平滑处理，请先勾选“平滑显示”，再读取谱特征');
      if(s.snapshot?.source!=='CS')throw Error('先采集Cs能谱');
      if(!['photopeak','compton','backscatter','xray'].includes(arg))throw Error('未知谱特征');
      const expected=energyChannel(CS_FEATURES[arg].energy,s.snapshot);
      if(s.roi[0]>expected||s.roi[1]<expected)throw Error('选区不包含'+CS_FEATURES[arg].name+'，请定位对应特征后再读取');
      let ch;
      if(arg==='compton'){
        // Edge position from steepest falling slope of measured smoothed data,
        // constrained near the kinematic edge; never use a peak centroid here.
        const vals=s.counts.map((_,i)=>sum(s.counts.slice(Math.max(0,i-2),Math.min(N,i+3)))/(Math.min(N,i+3)-Math.max(0,i-2)));
        const lo=Math.max(s.roi[0]+2,Math.floor(expected-6)),hi=Math.min(s.roi[1]-2,Math.ceil(expected+6));let slope=0;
        for(let i=lo;i<=hi;i++){const d=(vals[i+2]-vals[i-2])/4;if(d<slope){slope=d;ch=i;}}
        if(ch==null)throw Error('选区内没有清晰的下降边缘，请增加采集时间');
      }else{const a=this.analysis();if(!a.fwhm)throw Error('请完整包围该峰再标记峰位');ch=a.centroid;}
      s.activeFeature=arg;
      s.features[arg]={channel:ch,energy:s.calibration?s.calibration.a+s.calibration.b*ch:null,range:[...s.roi],counts:[...s.counts],time:s.elapsed};
    }else if(action==='resolution'){
      if(s.kind!=='gamma'||s.snapshot?.source!=='CS')throw Error('先采集137Cs能谱');
      if(!s.smooth)throw Error('读峰前请先勾选平滑显示');
      if(!s.calibration)throw Error('先选取Cs的反散射峰与全能峰完成两点定标，再计算能量分辨率');
      const a=this.analysis(),energy=s.calibration.a+s.calibration.b*a.centroid;if(!a.fwhm||energy<.60||energy>.72)throw Error('请完整选择137Cs全能峰');
      s.resolutionRecords.push({ch:a.centroid,fwhmCH:a.fwhm,energy,deltaEnergy:Math.abs(s.calibration.b)*a.fwhm,resolution:Math.abs(s.calibration.b)*a.fwhm/energy,time:s.elapsed,calibration:copy(s.calibration)});
    }else if(action==='finish'){
      const checks=this.checklist();if(checks.some(c=>!c.done&&!c.optional))throw Error('还有必做环节未完成，请查看讲义进度');s.finished=true;
    }else throw Error('未知操作');
    this.log(action,{arg});if(action==='finish')s.finished=true;this.emit();
  }
  ready(){const s=this.s,e=[];if(s.manipulating)e.push('请先放好夹持中的样品或取消操作');if(!s.power)e.push('请开启主机');if(s.hv<=0)e.push('请设置教学高压（实机遵循实验室推荐值）');if(Object.values(s.links).some(v=>!v))e.push('检查高压、信号和低压连接');
    if(s.kind==='gamma'&&!s.gloves)e.push('使用放射源前请先佩戴手套（实验准备→手套防护）');
    if(s.kind==='gamma'&&s.warm<1200)e.push('预热尚未达到20教学分钟');
    if(s.kind==='relativity'&&s.source!=='BG'&&!s.sourceOpen)e.push('请打开虚拟源');
    if(s.kind==='relativity'&&(!s.safetyChecked||!s.cover))e.push('请先完成防护罩与接线安全检查');
    if(s.source==='BETA'){
      if(!s.calibration)e.push('先完成能量定标');if(!s.cover)e.push('防护罩未就位');if(!s.pump||!s.vacuumAssumption)e.push('未采用真空教学条件');
    }return e;
  }
  tick(dt){
    if(this.s.sessionEnded)return;
    if(this.s.kind==='relativity'&&this.s.running&&!this.s.cover){this.s.sourceOpen=false;this.s.spectrumSafetyValid=false;this.safetyViolation('COVER_LOST_DURING_ACQUISITION','采集时防护罩失位，已停止采集并关闭虚拟源；请合罩、检查后重新采集。');}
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

    this.requireClosedCover();
    const s=this.s,c=s.snapshot;if(s.kind==='relativity'&&(!s.safetyChecked||!s.spectrumSafetyValid))throw Error('请完成安全检查；防护失效时采集的能谱不能记录，须重新采集');if(!c||s.elapsed<=0)throw Error('请先完成采集');
    if(s.kind==='gamma'){
      if(!s.gloves||!s.spectrumSafetyValid)throw Error('手套防护失效，当前谱不能记录；请重新佩戴手套并重新采集');
      if(!s.smooth)throw Error('讲义p29要求读峰前平滑处理，请先勾选“平滑显示”再记录');
      const missing=(c.thicknesses||[]).map((_,i)=>i).filter(i=>!s.thicknessReadings[`${c.material}_${i}`]);
      if(missing.length)throw Error(`尚未登记${c.material}第${missing.map(i=>i+1).join('、')}片厚度。请打开“片厚登记”，核对并填写后再记录本次测量`);
    }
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
        uncertainty:'峰位±0.5道仅在讲义统计条件满足时适用，低统计量下为条件假设；平均场按0.5%磁场误差与0.5mm半径误差线性相加传播；未含定标/材料系统误差，导入方法缺少误差资料时不虚构Δpc'});
    }else{
      if(c.source!=='CS')throw Error('吸收表仅记录Cs全能峰');
      // This is a guard against accidentally recording a low-energy peak as the full-energy peak.
      const expected=(.662+.0337)/(.0044/c.gain);
      if(expected<s.roi[0]||expected>s.roi[1])throw Error('吸收测量需选择Cs全能峰');
      if(c.thickness>0&&!s.records.some(r=>r.material===c.material&&r.thickness===0))throw Error('先记录该材料的无片基准');
      Object.assign(record,{material:c.material,plateCount:c.plateCount,singleThickness:c.thicknesses?.at(-1)||0,thickness:c.thickness,thicknessReadings:(c.thicknesses||[]).map((_,i)=>copy(s.thicknessReadings[`${c.material}_${i}`])),peakCount:a.peakCount,gross:a.gross,net:a.net,rate:a.rate,sigmaRate:a.sigmaRate});
    }
    s.records.push(record);if(s.kind==='gamma')s.analysisViewed=false;
  }
  fits(){const s=this.s;if(s.kind==='relativity'){
    const rows=s.records.filter(r=>r.method===s.method&&(r.correction||'formula')===s.correction);if(new Set(rows.map(r=>r.pc)).size<4)return null;
    // A singular intermediate fit must not prevent exporting or saving the measurements.
    try {
      const coefficients=cubicFit(rows.map(r=>r.pc),rows.map(r=>r.em));
      return coefficients.every(Number.isFinite)?coefficients:null;
    } catch(error) {
      if(error.message==='拟合矩阵奇异')return null;
      throw error;
    }
  }const fits={};for(const m of Object.keys(THICKNESS)){
    const rows=s.records.filter(r=>r.material===m&&r.rate>0);if(new Set(rows.map(r=>r.thickness)).size>=2)fits[m]=regress(rows.map(r=>r.thickness),rows.map(r=>Math.log(r.rate)));
  }return fits;}
  checklist(){const s=this.s;
    if(s.kind==='gamma')return [
      {label:'预热20教学分钟',done:s.warm>=1200||s.events.some(e=>e.action==='record')},
      {label:'标注全能峰、康普顿边缘、X射线峰、反散射峰（γ讲义p27）',done:Object.keys(s.features).length===4},
      {label:'课前拓展：能量分辨率（p2，非第五部分必做）',done:s.resolutionRecords?.length>0,optional:true},
      ...['Al','Cu','Pb'].map(m=>({label:`${m}：基准及逐片累计厚度测量`,done:Array.from({length:THICKNESS[m].length+1},(_,n)=>sum(THICKNESS[m].slice(0,n))).every(x=>s.records.some(r=>r.material===m&&Math.abs(r.thickness-x)<1e-5))})),
      {label:'三种材料吸收曲线与线性吸收系数（γ讲义p22、28、30）',done:s.analysisViewed&&['Al','Cu','Pb'].every(m=>!!this.fits()[m])},
      {label:'填写误差分析与课后思考（内容由教师审核，γ讲义p31、33）',done:s.discussion.trim().length>0},
      {label:'取回吸收片，高压归零并关闭仪器',done:s.records.length>0&&!s.plates.length&&s.hv===0&&!s.power}];
    return [
      {label:'Cs与Co四点能量定标',done:s.calibration?.points?.filter(p=>[.184,.662,1.170,1.330].includes(p.energy)).length===4||s.records.some(r=>r.config.calibration?.points?.length>=4)},
      {label:'至少7个不同位置的β谱、能量修正与误差估计',done:new Set(s.records.filter(r=>r.method==='average').map(r=>r.x)).size>=7},
      {label:'至少7位置等效场计算（实测资料未提供时可用注明的均匀场算例）',done:new Set(s.records.filter(r=>r.method==='equivalent').map(r=>r.x)).size>=7},
      {label:'径迹插值（需教师位置—动量表）',done:s.records.some(r=>r.method==='trajectory'),optional:true},
      {label:'比较经典、相对论与三次拟合曲线，并自行确认已独立绘图（非教师审核）',done:s.analysisViewed&&!!this.fits()&&s.independentPlotConfirmed&&new Set(s.records.filter(r=>r.method===s.method&&(r.correction||'formula')===s.correction).map(r=>r.x)).size>=7},
      {label:'误差分析、理论偏差、改进建议及p与Δx近似讨论（讲义p16）',done:s.discussion.trim().length>0},
      {label:'结束测量：关闭源、高压与主机',done:s.records.length>0&&!s.sourceOpen&&s.hv===0&&!s.power}];
  }
  importData(data){

    this.requireClosedCover();this.requireGloves();
    if(this.s.sessionEnded)throw Error('本次实验已结束，请重新开始实验');
    this.idle();if(!data.source?.trim())throw Error('必须填写实测/教师数据的来源，不能匿名补造');
    if(data.fieldSamples?.length)equivalentB(data.fieldSamples);
    if(data.trajectory?.length)interpolate(data.trajectory,data.trajectory[0][0]);
    if(data.uniformLecture&&(!data.fieldSamples?.length||data.fieldSamples.some(p=>Math.abs(p[1]-this.s.B)>1e-10)))throw Error('均匀场教学算例必须使用当前B常数，不冒充实测分布');
    this.s.fieldModel=data.uniformLecture?'lecture-uniform':'provided';this.s.fieldSamples=copy(data.fieldSamples||[]);this.s.fieldX=this.s.x;this.s.trajectory=copy(data.trajectory||[]);this.s.dataSource=data.source.trim();this.clear();this.log('import-field-data',{source:data.source});this.emit();
  }
  result(){return {schema:'wxz-modern-physics-v1',experiment:this.s.kind,simulation:true,generatedAt:new Date().toISOString(),safety:{policy:'warn-and-block',scoreDeductionApplied:false,incidents:copy(this.s.events.filter(e=>e.action==='safety-violation'))},state:copy(this.s),checklist:this.checklist(),analysis:this.fits(),
    fullLectureCovered:false,limitations:['未提供实测磁场分布及泵阀规程','探测窗材料与薄膜修正表述需教师确认','响应强度、效率与分辨率为教学模型参数，不是设备实测']};}
}
