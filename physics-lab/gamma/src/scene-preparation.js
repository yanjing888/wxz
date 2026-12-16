import {dosePowerAction} from './dosimetry.js';
import {gloveIcon} from './ppe-pointer.js';
import {equipment,isDoseOn,preparationStage,preparationDone,sourcePosition} from './preparation.js';

const stations={bench:'实验台',ppe:'穿戴区',dose:'剂量仪',cabinet:'放射源柜',source:'源位'};
const sources={CS:'¹³⁷Cs',CO:'⁶⁰Co',BETA:'β',NA:'²²Na'};

export function preparationHint(s){
  if(preparationDone(s))return '';
  switch(preparationStage(s)){
    case 'ppe':return '点击穿戴区的'+Object.keys(equipment).filter(key=>!s.ppe?.[key]).map(key=>equipment[key]).join('、');
    case 'dose':return '点击剂量仪的红色电源键开机';
    case 'cabinet':return !s.cabinetOpen?'点击放射源柜的柜门开柜':s.csTaken?'点击敞开的柜门关柜':'点击柜内的虚拟 ¹³⁷Cs 源取出';
    default:return '';
  }
}

function sourceStatus(s){
  const position=sourcePosition(s).label;
  if(s.source==='BG')return '本底测量 · 不装源';
  if(!s.csTaken)return '尚未从柜内取源';
  if(s.cabinetOpen)return '已取出 · 待关柜';
  if(s.kind==='relativity'&&s.cover&&!s.running&&!s.dose?.endedAt&&!s.sessionEnded)return s.sourceOpen?'已装源 · 打开透明罩后可取源或移动探测器':'请先打开透明罩再装源';
  if(s.sourceOpen)return sources[s.source]+' 已装入'+position+(s.running?' · 正在采集':' · 点击取出');
  if(s.dose?.endedAt||s.sessionEnded)return '已取出 · 监测已结束';
  if(!isDoseOn(s))return '剂量仪已关机 · 再次装源前请开机';
  if(preparationStage(s)==='ppe')return '已取出 · 再次装入前请穿戴齐全';
  if(s.kind==='relativity'&&!s.safetyChecked)return '已取出 · 请在仪器设置中检查接线';
  if(s.source==='BETA'&&!s.calibration)return '已取出 · 装入 β 源前请完成四点定标';
  if(s.source==='BETA'&&(!s.pump||!s.vacuumAssumption))return '已取出 · 装入 β 源前请确认真空条件';
  return sources[s.source]+' 已取出 · 点击'+position+'装入';
}

// Camera shortcuts do not change the apparatus.
export function createScenePreparation({application,lab,scene,wm,act,open,message}){
  const guide=document.createElement('div');
  guide.className='station-guide';
  guide.innerHTML='<div class="station-links" role="group" aria-label="定位实验区域"></div>';
  application.querySelector('.window-taskbar').append(guide);
  const nav=guide.querySelector('.station-links');
  const readout=application.querySelector('#source-status');
  const buttons={};
  for(const [key,name] of Object.entries(stations)){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.station=key;
    button.dataset.short=({bench:'台面',ppe:'穿戴',dose:'剂量',cabinet:'源柜',source:'源位'})[key];
    button.setAttribute('aria-label','定位'+name);
    const label=document.createElement('span');
    label.textContent=name;
    button.append(label);
    button.onclick=()=>visit(key);
    nav.append(button);
    buttons[key]=button;
  }
  function visit(key){
    if(!wm.isOpen('scene'))wm.open('scene');
    scene.visitStation(key==='bench'?null:key);
  }
  const glove=document.createElement('img');
  glove.src=gloveIcon;
  glove.alt='手套已戴';
  glove.className='worn-glove';
  let previous;
  function update(){
    const s=lab.s;
    const count=Object.keys(equipment).filter(key=>s.ppe?.[key]).length;
    const done={ppe:count===3,dose:isDoseOn(s),cabinet:s.csTaken&&!s.cabinetOpen};
    const status=sourceStatus(s);
    const signature=[count,s.gloves,done.dose,done.cabinet,status,s.sessionEnded].join('/');
    if(signature===previous)return;
    previous=signature;
    for(const [key,complete] of Object.entries(done)){
      const detail=key==='dose'?(complete?'已开机':'未开机'):complete?'已完成':key==='ppe'?`已穿戴 ${count}/3`:'未完成';
      const button=buttons[key];
      button.title=`定位${stations[key]} · ${detail}`+(key==='ppe'?' · 右键或长按可脱下':'');
      button.setAttribute('aria-label',button.title);
      button.dataset.done=String(complete);
    }
    buttons.ppe.querySelector('span').textContent=done.ppe?stations.ppe:`穿戴区 ${count}/3`;
    if(s.gloves)buttons.ppe.prepend(glove);
    else glove.remove();
    buttons.source.title='定位源位 · '+status;
    buttons.source.dataset.mounted=String(!!s.sourceOpen);
    if(readout.textContent!==status)readout.textContent=status;
    guide.hidden=!!s.sessionEnded;
  }
  function interact(role){
    const s=lab.s;
    if(role?.startsWith('wear-')){
      const key=role.slice(5);
      act(role);
      if(s.ppe?.[key])message('已穿戴'+equipment[key]);
    }else if(['remove-suit','remove-visor','remove-gloves'].includes(role)){
      const key=role.slice(7);
      act(role);
      if(!s.ppe?.[key])message(equipment[key]+'已放回');
    }else if(role==='dose-button'){
      act(dosePowerAction(s));
    }else if(role==='dose'||role==='dose-sheet')open('dose');
    else if(role==='cabinet-door'){
      if(s.cabinetOpen){
        act('cabinet-close');
        if(!s.cabinetOpen&&s.csTaken)message('虚拟源已取出，柜门已关');
      }else act('cabinet-open');
    }else if(role==='take-cs')act('take-cs');
    else if(role==='mounted-source'||(['source-slot','beta-slot'].includes(role)&&s.sourceOpen)){
      act('remove-source',role);
      if(!s.sourceOpen)message('已从源位取出，虚拟源已放回台面。');
    }else if(['cs-tray','source-slot','beta-slot'].includes(role)){
      if(s.sourceOpen)message('源位已有虚拟源。点击源位可取出。');
      else{
        act('place-source',role);
        if(s.sourceOpen)message(sources[s.source]+' 已装入'+sourcePosition(s).label);
      }
    }else return false;
    return true;
  }
  return {update,visit,interact};
}
