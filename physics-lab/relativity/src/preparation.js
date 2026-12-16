import {hasEntryAcknowledgement} from './session-lifecycle.js';

export const equipment={suit:'防护服',visor:'透明防护帽',gloves:'防护手套'};

// The relativity handout distinguishes calibration from beta measurement
// (fig. 4 on p. 5). Background acquisition leaves both positions empty.
export function sourcePosition(s){
  if(s.kind==='gamma')return {role:'source-slot',label:'探头下方源位'};
  return s.source==='BETA'?{role:'beta-slot',label:'左侧 β 源位'}:{role:'source-slot',label:'右侧 γ 定标器'};
}

export function requiredStep(message,destination){
  throw Object.assign(new Error(message),{severity:'critical',destination});
}

export function preparationState(){
  return {doseWorkflow:2,sourceWorkflow:1,ppe:{suit:false,visor:false,gloves:false},gloves:false,cabinetOpen:false,csTaken:false,dose:null};
}

// Earlier attempts had no power switch. Read them as on without rewriting their records.
export function isDoseOn(s){
  return !!s.dose&&s.dose.powered!==false;
}

function missingEquipment(s){
  return Object.keys(equipment).filter(key=>s.ppe?.[key]!==true||(key==='gloves'&&s.gloves!==true));
}

function pendingPreparation(s){
  if(missingEquipment(s).length)return 'ppe';
  if(!isDoseOn(s))return 'dose';
  if(s.csTaken!==true||s.cabinetOpen!==false)return 'cabinet';
  return null;
}

// A suggested next step, independent of the camera and of access to the workbench.
export function preparationStage(s){
  return s.sessionEnded?null:pendingPreparation(s);
}

export function preparationDone(s){
  // The source can only leave the cabinet while fully dressed and monitored.
  // Powering off or removing equipment later still preserves the completed exercise.
  return hasEntryAcknowledgement(s)&&!!s.dose&&s.csTaken===true&&s.cabinetOpen===false;
}

export function requireCompletedPreparation(s){
  if(!preparationDone(s))requireSourceHandling(s);
}

export function requirePrepared(s){
  if(!hasEntryAcknowledgement(s))throw Error('请先阅读并确认注意事项。');
  const stage=preparationStage(s);
  if(stage==='ppe')throw Error('请在防护用品柜穿戴防护服、透明防护帽和手套。');
  if(stage==='dose')throw Error('请按剂量仪的红色电源键开机。');
  if(stage==='cabinet')throw Error(s.csTaken?'请关闭放射源柜柜门。':'请打开虚拟放射源柜，取出 ¹³⁷Cs 源并关好柜门。');
}

function danger(code,destination,message){
  throw Object.assign(new Error('安全警告：辐射危险！'+message),{severity:'critical',code,destination});
}

export function requireDoseOn(s){
  if(!isDoseOn(s))danger('MONITORING_REQUIRED','dose','请先开启剂量仪，再进行操作。');
}

export function requireSafeDoseShutdown(s){
  if(s.cabinetOpen)danger('DOSE_POWER_OFF_BLOCKED','cabinet','请先关好放射源柜柜门，再关闭剂量仪。');
  if(s.sourceOpen)danger('DOSE_POWER_OFF_BLOCKED','source','请先从仪器源位取出虚拟源，再关闭剂量仪。');
}

// A past cabinet visit is evidence of preparation, not permission for a new
// source action. Check the currently worn items and monitoring state each time.
// A rejected attempt must not reset checks, interrupt background acquisition,
// invalidate a recorded spectrum, or deduct points.
export function requireSourceProtection(s){
  if(!hasEntryAcknowledgement(s))throw Error('请先阅读并确认注意事项。');
  const missing=missingEquipment(s);
  if(missing.length)danger('PPE_REQUIRED','ppe','请先穿戴'+missing.map(key=>equipment[key]).join('、')+'，再进行操作。');
  requireDoseOn(s);
  if(s.dose.endedAt)danger('MONITORING_REQUIRED','dose','请先在剂量仪窗口恢复监测，再进行操作。');
}

export function requireSourceHandling(s){
  requireSourceProtection(s);
  if(!s.csTaken&&!s.cabinetOpen)danger('SOURCE_NOT_COLLECTED','cabinet','请先打开虚拟放射源柜，取出虚拟源并关好柜门。');
  if(s.cabinetOpen)danger('SOURCE_CABINET_OPEN','cabinet',s.csTaken?'请先关好放射源柜柜门。':'请先从放射源柜取出虚拟源，再关好柜门。');
}

export function prepare(s,action){
  if(!hasEntryAcknowledgement(s))throw Error('请先阅读并确认注意事项。');
  if(action.startsWith('wear-')){
    const key=action.slice(5);
    if(!Object.hasOwn(equipment,key))throw Error('未知防护用品。');
    if(s.ppe[key])return false;
    s.ppe[key]=true;
    if(key==='gloves')s.gloves=true;
    return true;
  }
  if(action.startsWith('remove-')){
    const key=action.slice(7);
    if(!Object.hasOwn(equipment,key))throw Error('未知防护用品。');
    if(!s.ppe[key])return false;
    if(s.sourceOpen)danger('PPE_REMOVAL_BLOCKED','source','请先从仪器源位取出虚拟源，再脱下防护用品。');
    if(s.cabinetOpen)danger('PPE_REMOVAL_BLOCKED','cabinet','请先关好放射源柜柜门，再脱下防护用品。');
    if(s.manipulating)throw Error('请先放好夹持中的样品或取消夹取。');
    s.ppe[key]=false;
    if(key==='gloves'){
      s.gloves=false;
      s.tweezers=false;
    }
    return true;
  }
  if(action==='cabinet-close'&&s.cabinetOpen){
    s.cabinetOpen=false;
    return true;
  }
  if(action==='cabinet-open'||action==='take-cs')requireSourceProtection(s);
  if(action==='take-cs'&&!s.cabinetOpen&&!s.csTaken)danger('CABINET_CLOSED','cabinet','请先打开放射源柜柜门。');
  if(preparationStage(s)!=='cabinet'){
    requirePrepared(s);
    throw Error('本次已取出虚拟 ¹³⁷Cs 源。');
  }
  if(action==='cabinet-open'&&!s.cabinetOpen)s.cabinetOpen=true;
  else if(action==='take-cs'&&s.cabinetOpen&&!s.csTaken)s.csTaken=true;
  else throw Error('请核对柜门和虚拟源状态。');
  return true;
}
