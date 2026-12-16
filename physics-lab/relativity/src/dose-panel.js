import {accumulatedDose,doseReadRequirement,doseRegistered,dosePowerAction,isDoseOn,RATE_USV_H} from './dosimetry.js';
import {preparationDone,preparationStage} from './preparation.js';

const timeLabel=iso=>iso?new Date(iso).toLocaleString('zh-CN',{hour12:false}):'—';
const targets={
  ppe:'定位穿戴区',cabinet:'定位放射源柜',source:'定位源位',bench:'定位实验台',
  stop:'停止采集',cover:'打开透明罩',pump:'关闭仿真泵',hv:'教学高压归零'
};
export function readingGuide(s){
  if(!isDoseOn(s))return ['meter','请先开启剂量仪。'];
  if(!preparationDone(s)){
    if(preparationStage(s)==='ppe')return ['ppe','请先穿戴防护服、防护帽和手套。'];
    return ['cabinet',s.csTaken?'请先关好放射源柜。':'请先取出虚拟源并关好柜门。'];
  }
  const [target,reason]=doseReadRequirement(s);
  if(target==='hv'&&(s.snapshot||s.calPoints.length)){
    const cleared=s.calPoints.length?'当前谱和定标':'当前谱';
    return [target,reason+'归零将清空'+cleared+'，请先保存测量。'];
  }
  return [target,reason];
}

export function createDosePanel(wm,lab,{open,act,endSession,visit,resetHV}){
  const {body}=wm.create('dose','仿真剂量仪',`
    <div class="dose-layout">
      <div class="dose-meter" aria-label="模拟剂量仪显示屏">
        <div><span>瞬时值　μSv/h</span><strong id="dose-rate"></strong></div>
        <div><span>平均值　μSv/h</span><strong id="dose-average"></strong></div>
        <div><span>累计值　μSv</span><strong id="dose-total"></strong></div>
      </div>
      <div class="dose-controls">
        <div class="dose-heading">
          <strong id="dose-status" role="status"></strong>
          <button id="dose-power" type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M12 2v10M6.5 5a9 9 0 1 0 11 0"/></svg>
            <span></span>
          </button>
        </div>
        <p id="dose-instruction" role="status"></p>
        <button id="dose-locate" type="button">定位剂量仪</button>
        <button id="dose-setup">前往仪器设置</button>
        <button id="dose-read" class="primary" aria-describedby="dose-instruction">读取结束值</button>
        <button id="dose-resume">恢复监测并继续实验</button>
      </div>
    </div>
    <form id="dose-form" novalidate>
      <table><caption>辐射剂量记录表</caption>
        <tbody>
          <tr><th>开始时间</th><td id="dose-begin"></td></tr>
          <tr><th>结束时间</th><td id="dose-end"></td></tr>
          <tr><th>开始累计剂量</th><td id="dose-initial"></td></tr>
          <tr><th><label for="dose-input">结束累计剂量</label></th>
            <td><input type="number" id="dose-input" min="0" step="0.01" inputmode="decimal" required autocomplete="off" aria-describedby="dose-feedback" placeholder="读表填写"> μSv</td></tr>
        </tbody>
      </table>
      <div class="dose-actions">
        <span id="dose-feedback" role="status"></span>
        <button class="primary" id="dose-save" type="submit">登记累计剂量</button>
        <button class="primary" id="dose-finish" type="button">结束实验</button>
      </div>
    </form>
  `,{width:460,height:526,left:24,top:12,minWidth:300});
  const get=id=>body.querySelector('#dose-'+id);
  const power=get('power');
  power.onclick=()=>act(dosePowerAction(lab.s));
  const input=get('input'),feedback=get('feedback');
  const switchWindow=id=>{wm.close('dose');open(id);};
  get('locate').onclick=()=>visit('dose');
  const instruction=get('instruction'),next=get('setup');
  next.onclick=event=>{
    const [target]=readingGuide(lab.s);
    // A double click must not trigger the next, different, operation.
    if(event.detail>1||!target||target!==next.dataset.action)return;
    if(target==='hv')resetHV();
    else if(['stop','pump','power','cover'].includes(target))act(target);
    else visit(target);
  };
  get('read').onclick=()=>{
    const [target,reason]=readingGuide(lab.s);
    if(reason){
      instruction.textContent='暂时无法读数。'+reason;
      instruction.classList.add('dose-warning');
      (target==='meter'?power:next).focus();
      return;
    }
    act('dose-read');
    if(lab.s.dose?.endedAt)input.focus();
  };
  get('resume').onclick=()=>{
    act('dose-resume');
    if(lab.s.dose?.endedAt)return;
    input.value='';input.removeAttribute('aria-invalid');feedback.textContent='';
    switchWindow('setup');
  };
  get('form').onsubmit=event=>{
    event.preventDefault();
    if(lab.s.sessionEnded||!lab.s.dose?.endedAt||doseRegistered(lab.s))return;
    if(input.valueAsNumber!==lab.s.dose.endUSv){
      feedback.textContent='请核对仪表下方的累计值（μSv）。';
      input.setAttribute('aria-invalid','true');input.focus();input.select();return;
    }
    act('dose-record',input.valueAsNumber);
    if(doseRegistered(lab.s))get('finish').focus();
  };
  input.oninput=()=>{input.removeAttribute('aria-invalid');feedback.textContent='';};
  get('finish').onclick=endSession;
  let lastDisplay;
  return function renderDose(){
    const s=lab.s,d=s.dose,on=isDoseOn(s),read=!!d?.endedAt,done=doseRegistered(s);
    const status=s.sessionEnded?'已结束':!d?'未开机':!on?'已关机':done?'已登记':read?'待登记':'监测中';
    const total=d?accumulatedDose(d).toFixed(2):'—';
    const [target,blocker]=d&&!read&&!s.sessionEnded?readingGuide(s):[];
    const key=[status,total,on,d?.startedAt,d?.endedAt,done,target,blocker].join('/');
    if(lastDisplay===key)return;
    lastDisplay=key;
    power.hidden=power.disabled=!!s.sessionEnded;
    power.lastElementChild.textContent=on?'关机':'开机';
    power.title=on?'关闭剂量仪，保留累计值':'开启剂量仪';
    body.dataset.dosePower=on?'on':'off';
    get('status').textContent=status;
    get('rate').textContent=get('average').textContent=on?RATE_USV_H.toFixed(2):'—';
    get('total').textContent=total;
    if(instruction.dataset.reason!==(blocker||'')){
      instruction.dataset.reason=blocker||'';
      instruction.classList.remove('dose-warning');
      instruction.textContent=blocker||'';
    }
    get('locate').hidden=on||read||s.sessionEnded;
    next.hidden=!target||target==='meter';
    next.dataset.action=target||'';
    next.textContent=target==='power'?(s.kind==='gamma'?'关闭谱仪电源':'关闭教学主机'):targets[target]||'';
    get('read').hidden=!d||read||s.sessionEnded;
    get('resume').hidden=!read||s.sessionEnded;
    get('resume').disabled=!on;
    get('form').hidden=!d;
    body.parentElement.classList.toggle('dose-off',!d);
    get('begin').textContent=timeLabel(d?.startedAt);
    get('end').textContent=timeLabel(d?.endedAt);
    get('initial').textContent=d?d.startUSv.toFixed(2)+' μSv':'—';
    input.disabled=!read||done||s.sessionEnded;
    input.placeholder=s.sessionEnded&&!done?'未登记':'读表填写';
    get('save').hidden=!read||done||s.sessionEnded;
    get('finish').hidden=!done||s.sessionEnded;
    if(done){input.value=d.recordedUSv.toFixed(2);feedback.textContent=on?'':'已登记';input.removeAttribute('aria-invalid');}
    else if(!read||s.sessionEnded){input.value='';feedback.textContent='';input.removeAttribute('aria-invalid');}
    const log=document.querySelector('#dose-log');
    if(log)log.textContent=done?'累计剂量 '+total+' μSv':'辐射剂量记录表';
  };
}
