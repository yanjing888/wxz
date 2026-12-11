const notes={
 gamma:{name:'γ射线吸收实验',before:[['先做防护准备','按讲义佩戴手套，取放金属吸收片使用镊子。普通手套不能屏蔽γ射线。'],['检查仪器与预热','接线前断电、高压归零；按实验室规定设置工作值，实验前预热20分钟。']],during:[['放平样品，保持位置','保持源、吸收片与探头的测量几何；每次增加厚度后重新采谱，登记片厚并保存记录。'],['读峰前先平滑','区分全能峰、康普顿边缘、反散射峰和X射线峰；吸收测量读取完整全能峰。']],finish:'归还吸收片，高压归零并关闭仪器，整理实验台。'},
 relativity:{name:'相对论效应实验',before:[['检查防护与接线','确认防护罩就位，检查仪器连接；高压、真空和放射源操作遵循教师与设备规程。'],['先定标，再测量','先完成能量定标，再进行后续测量；不套用γ吸收实验的预热条件。']],during:[['开罩后停止操作','防护罩打开时停止实验操作，观察后合罩并重新检查；不自行拆卸泵、管路或防护部件。'],['不要擅自移动探测器','调位控制方式尚待实机核实，不直接拉动探测器或转动未知部件。']],finish:'按规程结束测量，高压归零并关闭仪器，保留数据、整理实验台。'}
};
export function createLaboratoryEntry({application,kind,scene,windows,onEnter,onPause,onAcknowledge,resume=false}){
 const content=notes[kind];let state='rules',readMilliseconds=0,timer=null,lastTime=0;
 const modal=document.createElement('div');modal.className='admission-backdrop';
 modal.innerHTML='<section class="admission-dialog" role="dialog" aria-modal="true" aria-labelledby="admission-title"><header><div><span class="admission-eyebrow">开始实验前 · 请先阅读</span><h2 id="admission-title"></h2><p>实验注意事项</p></div><div class="admission-count"><strong id="admission-seconds">15</strong><span>秒阅读时间</span></div></header><div class="admission-reading" tabindex="0"><section class="admission-priority"><svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 6v7m0 3v1" stroke="currentColor" stroke-width="2"/></svg><div><h3>放射源不会随仪器关机而停止发射</h3><p>探测器接收射线。不得直接触碰、拆卸或擅自移动放射源；真实实验须在教师指导下进行。</p></div></section><div class="admission-chapters"></div><section class="admission-finish"><h3>结束与异常处理</h3><p></p></section><p class="admission-source">依据本实验讲义整理，现场操作以教师指导和所在实验室规程为准。</p></div><footer><div><strong id="entry-read-state">请阅读注意事项</strong><span>阅读期间切换到后台将暂停计时</span></div><button id="enter-laboratory" type="button" disabled>确认已读，开始实验</button></footer><div class="admission-progress" aria-hidden="true"><span></span></div></section>';
 modal.querySelector('h2').textContent=content.name;
 const chapters=modal.querySelector('.admission-chapters');
 for(const [title,rows]of [['开始之前',content.before],['实验过程中',content.during]]){
  const section=document.createElement('section'),h=document.createElement('h3');h.textContent=title;section.append(h);
  for(const [label,text]of rows){const item=document.createElement('div'),strong=document.createElement('h4'),p=document.createElement('p');strong.textContent=label;p.textContent=text;item.append(strong,p);section.append(item);}chapters.append(section);
 }
 modal.querySelector('.admission-finish p').textContent=content.finish+' 发现异常立即停止操作并向教师报告，实验区不饮食。';application.append(modal);
 const button=modal.querySelector('#enter-laboratory'),reading=modal.querySelector('.admission-reading');
 function lock(value){application.classList.toggle('entry-pending',value);for(const el of application.querySelectorAll('.menubar,.window-taskbar,.session-clock'))el.inert=value;for(const w of windows.windows.values())if(w.id!=='scene')w.el.inert=value;}
 function stop(){clearInterval(timer);timer=null;}
 function update(){const remaining=Math.max(0,Math.ceil((15000-readMilliseconds)/1000));modal.querySelector('#admission-seconds').textContent=String(remaining);modal.querySelector('.admission-progress span').style.width=(readMilliseconds/150)+'%';button.disabled=remaining>0;modal.querySelector('#entry-read-state').textContent=remaining?'请阅读，倒计时结束后可确认':'倒计时结束，请确认已读后开始';}
 function showEntrance(){stop();onPause?.();state='rules';readMilliseconds=0;modal.hidden=false;lock(true);windows.closeAll();scene.showEntrance();lastTime=performance.now();update();timer=setInterval(()=>{const now=performance.now();if(!document.hidden)readMilliseconds=Math.min(15000,readMilliseconds+now-lastTime);lastTime=now;update();if(readMilliseconds>=15000)stop();},200);reading.focus();}
 button.onclick=()=>{if(button.disabled||state!=='rules')return;state='inside';stop();modal.hidden=true;lock(false);onAcknowledge?.({kind,revision:'admission-r3-no-door',minimumReadSeconds:15});scene.enterLaboratory();onEnter?.();};
 modal.addEventListener('keydown',e=>{if(e.key==='Escape')e.preventDefault();if(e.key==='Tab'){if(button.disabled){e.preventDefault();reading.focus();}else if(e.shiftKey&&document.activeElement===reading){e.preventDefault();button.focus();}else if(!e.shiftKey&&document.activeElement===button){e.preventDefault();reading.focus();}}});
 const review=document.createElement('button');review.id='review-laboratory-entry';review.type='button';review.textContent='注意事项';review.onclick=showEntrance;application.querySelector('.application-actions').prepend(review);if(resume){state='inside';modal.hidden=true;lock(false);scene.enterLaboratory();onEnter?.();}else showEntrance();
 return {get inside(){return state==='inside';},get state(){return state;},showEntrance,showRules(){if(state!=='rules')showEntrance();},prompt(){if(state!=='rules')showEntrance();}};
}
