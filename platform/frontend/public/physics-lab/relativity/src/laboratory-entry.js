import {ENTRY_SECONDS} from './session-lifecycle.js';
const readingTime=ENTRY_SECONDS*1000;
const rules={
 gamma:{
  title:'γ 射线吸收实验注意事项',
  action:['用镊子取放吸收片','换片后重新采谱。'],
  icon:'<path d="M9 6l8.5 13.5M9 6l4 15.5M9 6l2-1 10 13.5M5 26h22M7 22.5h18"/>'
 },
 relativity:{
  title:'相对论效应实验注意事项',
  action:['取放源或移动探测器前','先停止采集并打开透明罩。'],
  icon:'<path d="M4 25h24M6 21V10l19-5 2 5-19 5M11 20h14m-3-3 3 3-3 3m-8-6-3 3 3 3"/>'
 }
};

function safetyList(rule){
 const warning='<circle cx="16" cy="16" r="2" fill="currentColor"/><g fill="currentColor" stroke="none">'+
  [0,120,240].map(angle=>'<path transform="rotate('+angle+' 16 16)" d="M12 16H3.5A12.5 12.5 0 0 1 9.75 5.17L14 12.54A4 4 0 0 0 12 16Z"/>').join('')+'</g>';
 const suit='<path d="M12 5 7 7 3 16l4 2 2-4v13h14V14l2 4 4-2-4-9-5-2-4 6zM12 5h8m-4 6v16m-4-10h-1m10 0h-1"/>';
 const meter='<rect x="7" y="3.5" width="18" height="25" rx="4"/><path d="M11 8h10v9H11zM11 21h4m-4 3h4"/><circle cx="20.5" cy="22.5" r="1.7"/>';
 return [
  [warning,'关机后放射源仍有辐射','严禁直接触碰。'],
  [suit,'穿戴好防护服、防护帽和手套','开启剂量仪后再取源。'],
  [rule.icon,...rule.action],
  [meter,'取出虚拟源并整理仪器后','登记累计剂量。']
 ].map(([icon,when,action])=>'<li><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg><span>'+when+'，<span class="rule-action">'+action+'</span></span></li>').join('');
}

export function createLaboratoryEntry({application,kind,scene,windows,onEnter,onPause,onAcknowledge,resume=false}){
 const rule=rules[kind];let state='rules',readMilliseconds=0,timer=null,lastTime=0;
 const modal=document.createElement('div');modal.className='admission-backdrop';
 modal.innerHTML=`
  <section class="admission-dialog" role="dialog" aria-modal="true" aria-labelledby="admission-title">
    <header>
      <h2 id="admission-title">${rule.title}</h2>
      <button class="admission-close" type="button" aria-label="关闭注意事项">
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="m4 4 10 10M14 4 4 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    </header>
    <ul class="admission-reading" tabindex="0">${safetyList(rule)}</ul>
    <footer>
      <button id="enter-laboratory" type="button" disabled>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4">
          <circle cx="12" cy="12" r="9" opacity=".18"/>
          <circle class="admission-arc" cx="12" cy="12" r="9" transform="rotate(-90 12 12)" pathLength="100" stroke-dasharray="100" stroke-linecap="round"/>
        </svg>
        <span id="entry-read-state"></span>
      </button>
    </footer>
  </section>`;
 application.append(modal);
 const button=modal.querySelector('#enter-laboratory'),reading=modal.querySelector('.admission-reading'),closeButton=modal.querySelector('.admission-close');let reviewFocus=null;
 const readState=modal.querySelector('#entry-read-state'),arc=modal.querySelector('.admission-arc');
 function lock(value){application.classList.toggle('entry-pending',value);for(const el of application.querySelectorAll('.menubar,.window-taskbar,.session-clock,.station-guide'))el.inert=value;for(const w of windows.windows.values())if(w.id!=='scene')w.el.inert=value;}
 function resetReadingClock(){lastTime=performance.now();}
 function stop(){clearInterval(timer);timer=null;document.removeEventListener('visibilitychange',resetReadingClock);}
 function update(){
  const remaining=Math.max(0,Math.ceil((readingTime-readMilliseconds)/1000));
  arc.style.strokeDashoffset=String(100*readMilliseconds/readingTime);
  button.disabled=remaining>0;
  const status=remaining?remaining+' 秒后可开始':'确认已读，开始实验';
  if(readState.textContent!==status){
   if(remaining)modal.querySelector('#admission-seconds').textContent=String(remaining);
   else readState.textContent=status;
  }
 }
 function showEntrance(){
  readState.innerHTML='<span id="admission-seconds">'+ENTRY_SECONDS+'</span> 秒后可开始';
  delete modal.dataset.keyboard;
  modal.dataset.mode='admission';stop();onPause?.();state='rules';readMilliseconds=0;
  modal.hidden=false;reading.scrollTop=0;lock(true);windows.closeAll();scene.showEntrance();
  resetReadingClock();document.addEventListener('visibilitychange',resetReadingClock);update();
  timer=setInterval(()=>{
   const now=performance.now();
   if(!document.hidden)readMilliseconds=Math.min(readingTime,readMilliseconds+now-lastTime);
   lastTime=now;update();if(readMilliseconds>=readingTime)stop();
  },200);
  reading.focus();
 }
 button.onclick=()=>{
  if(state!=='rules')return;
  update();
  if(button.disabled)return;
  state='inside';stop();modal.hidden=true;lock(false);
  const revision=kind==='relativity'?'admission-r5-scene':'admission-r3-no-door';
  onAcknowledge?.({kind,revision,minimumReadSeconds:ENTRY_SECONDS});scene.enterLaboratory();onEnter?.();
 };
 function closeReview(){if(state!=='review')return;state='inside';modal.hidden=true;lock(false);reviewFocus?.focus();}
 function showReview(){if(state!=='inside')return;reviewFocus=document.activeElement;delete modal.dataset.keyboard;stop();onPause?.();state='review';modal.dataset.mode='review';modal.hidden=false;lock(true);reading.scrollTop=0;closeButton.focus();}
 closeButton.onclick=closeReview;
 modal.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeReview();}
  if(e.key!=='Tab')return;
  modal.dataset.keyboard='true';
  const first=state==='review'?closeButton:reading;
  const last=state==='review'?reading:button.disabled?reading:button;
  if(document.activeElement===(e.shiftKey?first:last)){
   e.preventDefault();(e.shiftKey?last:first).focus();
  }
 });
 const review=document.createElement('button');review.id='review-laboratory-entry';review.type='button';review.textContent='注意事项';review.onclick=showReview;application.querySelector('.application-actions').prepend(review);if(resume){state='inside';modal.hidden=true;lock(false);scene.enterLaboratory();onEnter?.();}else showEntrance();
 return {get inside(){return state==='inside';},get state(){return state;},showEntrance,showRules(){if(state==='inside')showReview();},prompt(){if(state!=='rules'&&state!=='review')showEntrance();}};
}
