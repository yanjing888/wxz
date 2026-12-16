import {isDoseOn,preparationDone,requireCompletedPreparation,requireDoseOn,requireSafeDoseShutdown} from './preparation.js';
import {hasEntryAcknowledgement} from './session-lifecycle.js';
export {isDoseOn};

export function dosePowerAction(s){
  if(!s.dose)return 'dose-start';
  return isDoseOn(s)?'dose-off':'dose-on';
}

// A constant teaching example in accelerated simulation time, independent of the source and lid.
export const RATE_USV_H=0.25;
export function accumulatedDose(dose){
  return Number((dose.startUSv+dose.elapsedSeconds*RATE_USV_H/3600).toFixed(2));
}

export function doseRegistered(s){
  const d=s.dose;
  return preparationDone(s) && !!d?.endedAt && d.recordedUSv===d.endUSv && d.endUSv===accumulatedDose(d);
}

export function requireDoseRegistration(s){
  if(!doseRegistered(s))throw Error('请先读取剂量仪结束值并登记累计剂量。');
}

// The panel and the state machine offer the same next step for the apparatus.
// Preparation and meter power are checked separately.
export function doseReadRequirement(s){
  if(s.running)return ['stop','请先停止采集。'];
  if(s.kind==='gamma'&&s.manipulating)return ['bench','请先放好夹持中的吸收片或取消夹取。'];
  if(s.sourceOpen){
    if(s.kind==='relativity'&&s.cover)return ['cover','请先打开透明罩，再从仪器源位取出虚拟源。'];
    return ['source','请先从仪器源位取出虚拟源。'];
  }
  if(s.kind==='gamma'&&s.plates.length)return ['bench','请先将吸收片全部放回片架。'];
  if(s.kind==='relativity'&&s.pump)return ['pump','请先关闭仿真泵。'];
  if(s.hv!==0)return ['hv','请先将教学高压归零。'];
  if(s.power)return ['power',s.kind==='gamma'?'请先关闭谱仪电源。':'请先关闭教学主机。'];
  return [];
}

export function doseReadBlocker(s){
  return doseReadRequirement(s)[1]||'';
}

export function doseAction(s,action,value){
  const d=s.dose;
  if(!hasEntryAcknowledgement(s))throw Error('请先阅读并确认注意事项。');
  if(action==='dose-start'){
    if(d)throw Error(isDoseOn(s)?'剂量仪已开启。':'本次已有监测记录，请重新开启剂量仪。');
    const start={startedAt:new Date().toISOString(),startUSv:0};
    s.dose={...start,powered:true,elapsedSeconds:0,endedAt:null,endUSv:null,recordedUSv:null};
    return start;
  }
  if(action==='dose-off'||action==='dose-on'){
    const on=action==='dose-on';
    if(!d)throw Error('剂量仪尚未开机。');
    if(isDoseOn(s)===on)throw Error(on?'剂量仪已开启。':'剂量仪已关闭。');
    if(!on)requireSafeDoseShutdown(s);
    // A power cycle neither resets the accumulated value nor reopens a final reading.
    d.powered=on;
    return {};
  }
  requireCompletedPreparation(s);
  if(action==='dose-read'||action==='dose-resume')requireDoseOn(s);
  if(action==='dose-read'){
    if(d.endedAt)throw Error('已读取结束值。');
    const blocker=doseReadBlocker(s);
    if(blocker)throw Error(blocker);
    d.endedAt=new Date().toISOString();
    d.endUSv=accumulatedDose(d);
    return {endedAt:d.endedAt,endUSv:d.endUSv};
  }
  if(!d.endedAt)throw Error('请先读取剂量仪的结束值。');
  if(action==='dose-resume'){
    d.endedAt=null;
    d.endUSv=null;
    d.recordedUSv=null;
    return {};
  }
  if(action!=='dose-record')throw Error('未知剂量仪操作');
  if(d.recordedUSv!==null)throw Error('已登记本次累计剂量。');
  if(!Number.isFinite(value)||value!==d.endUSv)throw Error('请核对剂量仪最下方的累计值（μSv），不要填入剂量率（μSv/h）。');
  d.recordedUSv=value;
  return {recordedUSv:value};
}
