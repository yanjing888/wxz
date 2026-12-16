// The tip of the extended index finger is the hotspot (11, 2). A CSS cursor
// keeps hit testing on the canvas and works in the standalone file package.
const gloveSvg=`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="36" viewBox="0 0 32 36">
  <defs>
    <linearGradient id="latex" x1="0" y1="0" x2=".85" y2="1">
      <stop stop-color="#fff"/><stop offset=".52" stop-color="#e0f4ff"/><stop offset="1" stop-color="#76b4dd"/>
    </linearGradient>
  </defs>
  <g stroke="#194462" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">
    <path fill="url(#latex)" d="M10.8 30c-.3-2-1.4-3.5-3.1-5.3L2.3 18c-1.9-2.9 1.1-5.4 3.5-3.3L9 18 8.6 4.5c-.1-4.3 5-4.3 5.1-.1l.5 9.4v-2.6c.1-3.6 4.8-3.6 5 .1l.2 3.4v-2.1c.3-3.2 4.7-3 4.8.4v3.2l.1-1.5c.3-2.9 4.6-2.7 4.6.8v5.2c0 4.1-2.5 6.3-2.8 9.4Z"/>
    <path d="M10 29.4q7.4 1.4 16.7 0l.2 4.4q-8.7 1.6-17.1 0Z" fill="#6da7d1"/>
    <path d="M12 31.7q7 1 12.8-.1M11 4.6l.3 9" stroke="#fff" stroke-width="1.2"/>
    <path d="M9 18.2q4.1 1.8 4.5 5.6m2.1-4.5q4.3-1.7 8.2 0" fill="none" stroke="#689cbb" stroke-width="1"/>
  </g>
</svg>`;
export const gloveIcon='data:image/svg+xml,'+encodeURIComponent(gloveSvg);
const gloveCursor='url("'+gloveIcon+'") 11 2, ';
const labels={suit:'脱下防护服',visor:'摘下防护帽',gloves:'摘下手套'};

export function bindPpePointer(canvas,{pick,get,onPart,locked,cancel}){
  const controller=new AbortController();
  const capture={capture:true,signal:controller.signal};
  const menu=document.createElement('div');
  menu.className='glove-context-menu';
  menu.hidden=true;
  const button=document.createElement('button');
  button.type='button';
  menu.append(button);
  document.body.append(menu);
  let worn=false,fallback='grab',gesture=null,timer;

  function paint(){
    canvas.dataset.gloves=worn?'worn':'off';
    canvas.style.cursor=(worn?gloveCursor:'')+fallback;
  }
  function close(){
    clearTimeout(timer);
    gesture=null;
    menu.hidden=true;
  }
  function keyAt(event){
    const s=get();
    if(locked()||s.sessionEnded)return;
    const role=pick(event)?.role;
    if(!role?.startsWith('wear-'))return;
    const key=role.slice(5);
    if(Object.hasOwn(labels,key)&&s.ppe?.[key])return key;
  }
  function show(event,key){
    cancel();
    button.textContent=labels[key];
    button.dataset.remove=key;
    (document.fullscreenElement||document.body).append(menu);
    menu.hidden=false;
    const offset=(at,size,limit)=>Math.max(4,at+size+10<=limit?at+6:at-size-6)+'px';
    menu.style.left=offset(event.clientX,menu.offsetWidth,innerWidth);
    menu.style.top=offset(event.clientY,menu.offsetHeight,innerHeight);
    button.focus({preventScroll:true});
  }
  button.onclick=()=>{
    const key=button.dataset.remove;
    if(menu.hidden)return;
    close();
    if(!locked()&&!get().sessionEnded&&get().ppe?.[key])onPart('remove-'+key);
  };

  // Only release a stationary right click over the original cabinet slot.
  // Camera pans, pinch gestures and short taps stay with the scene controls.
  document.addEventListener('pointerdown',event=>{
    if(menu.contains(event.target))return;
    close();
    const touch=event.pointerType==='touch';
    if(event.target!==canvas||(touch?!event.isPrimary:event.button!==2))return;
    const key=keyAt(event);
    if(!key)return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,key,touch};
    if(touch)timer=setTimeout(()=>{
      if(keyAt(event)===key)show(event,key);
    },550);
  },capture);
  document.addEventListener('pointermove',event=>{
    if(gesture?.id===event.pointerId&&Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>6)close();
  },capture);
  document.addEventListener('pointerup',event=>{
    if(gesture?.id!==event.pointerId)return;
    clearTimeout(timer);
    const {touch,key,x,y}=gesture;
    gesture=null;
    if(!touch&&Math.hypot(event.clientX-x,event.clientY-y)<=6&&keyAt(event)===key)show(event,key);
  },capture);
  canvas.addEventListener('contextmenu',event=>event.preventDefault(),capture);
  canvas.addEventListener('pointercancel',close,capture);
  canvas.addEventListener('wheel',close,capture);
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!menu.hidden){
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  },capture);
  window.addEventListener('resize',close,capture);
  window.addEventListener('blur',close,{signal:controller.signal});
  document.addEventListener('fullscreenchange',close,capture);
  paint();
  return {
    update(s){
      if(worn!==!!s.gloves){worn=!!s.gloves;paint();}
      if(!menu.hidden&&(locked()||s.sessionEnded||!s.ppe?.[button.dataset.remove]))close();
    },
    move(hit,held){
      const next=held?'grabbing':hit?'pointer':'grab';
      if(next!==fallback){fallback=next;paint();}
    },
    dispose(){
      close();
      controller.abort();
      menu.remove();
      delete canvas.dataset.gloves;
      canvas.style.removeProperty('cursor');
    }
  };
}
