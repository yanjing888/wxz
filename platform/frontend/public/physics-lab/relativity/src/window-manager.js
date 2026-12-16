// All experiment windows share one ordinary DOM stacking context. No modal top layer.
export class WindowManager {
  constructor(layer,{storageKey='physics-window-layout',taskbar=null}={}){
    this.layer=layer;this.taskbar=taskbar;this.windows=new Map();this.storageKey=storageKey;this.counter=20;
    try{this.layout=JSON.parse(localStorage.getItem(storageKey)||'{}');}catch{this.layout={};}
    this.resizeObserver=new ResizeObserver(changes=>{
      if(changes.some(({target})=>target===layer)){this.clampAll();return;}
      // A compact window (for example the unpowered meter) can grow in place.
      for(const {target} of changes){
        if(!target.hidden&&this.windows.get(target.dataset.window)?.free)this.setRect(target,this.rect(target));
      }
    });
    this.resizeObserver.observe(layer);
  }
  create(id,title,content,{width=660,height=480,left=100,top=60,paper=false,pinned=false,minWidth=280,minHeight=150}={}){
    const el=document.createElement('section');el.className=`lab-window${paper?' paper-window':''}`;el.dataset.window=id;el.hidden=true;el.tabIndex=-1;el.setAttribute('role','region');el.setAttribute('aria-label',title);
    const bar=document.createElement('div');bar.className='window-titlebar';const label=document.createElement('span');label.textContent=title;
    const tools=document.createElement('div');tools.className='window-tools';
    const tool=(className,text,description,fn)=>{const b=document.createElement('button');b.className=className;b.type='button';b.title=description;b.setAttribute('aria-label',description);b.textContent=text;b.onclick=e=>{e.stopPropagation();fn();};tools.append(b);return b;};
    tool('window-minimize','−',`最小化${title}`,()=>this.minimize(id));
    const compact=tool('window-compact','□',`缩小${title}`,()=>this.compact(id));
    tool('window-close','×',`关闭${title}`,()=>this.close(id));bar.append(label,tools);
    const body=document.createElement('div');body.className='window-body';if(typeof content==='string')body.innerHTML=content;else body.append(content);
    const grip=document.createElement('div');grip.className='resize-grip';grip.setAttribute('aria-hidden','true');el.append(bar,body,grip);this.layer.append(el);
    const entry={id,el,bar,body,title,compact,pinned,minWidth,minHeight,opened:false,minimized:false,restoreRect:null};this.windows.set(id,entry);this.resizeObserver.observe(el);
    const initial={left,top,width,height,...this.layout[id]};this.setRect(el,initial);
    if(this.taskbar){const b=document.createElement('button');b.type='button';b.className='window-task';b.textContent=title;b.hidden=!pinned;b.dataset.task=id;b.onclick=()=>entry.el.hidden?this.open(id):this.minimize(id);entry.task=b;this.taskbar.append(b);}
    el.addEventListener('pointerdown',()=>{if(!entry.background)this.raise(id);},true);
    let gesture=null;
    const finish=()=>{gesture=null;el.classList.remove('moving');this.save(id);};
    bar.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;const r=this.rect(el);gesture={x:e.clientX,y:e.clientY,r};bar.setPointerCapture(e.pointerId);el.classList.add('moving');e.preventDefault();});
    bar.addEventListener('pointermove',e=>{if(!gesture||gesture.resize)return;if(!gesture.started&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>4){gesture.started=true;if(entry.onDragStart?.()){gesture.r=this.rect(el);gesture.x=e.clientX;gesture.y=e.clientY;}}const {x,y,r}=gesture;this.setRect(el,{...r,free:true,left:r.left+e.clientX-x,top:r.top+e.clientY-y});});
    bar.addEventListener('pointerup',finish);bar.addEventListener('pointercancel',finish);bar.addEventListener('lostpointercapture',()=>{if(gesture)finish();});
    bar.addEventListener('dblclick',e=>{if(!e.target.closest('button'))this.compact(id);});
    grip.addEventListener('pointerdown',e=>{if(e.button!==0)return;gesture={x:e.clientX,y:e.clientY,r:this.rect(el),resize:true};grip.setPointerCapture(e.pointerId);e.preventDefault();});
    grip.addEventListener('pointermove',e=>{if(!gesture?.resize)return;this.setRect(el,{...gesture.r,free:true,width:gesture.r.width+e.clientX-gesture.x,height:gesture.r.height+e.clientY-gesture.y});});
    grip.addEventListener('pointerup',finish);grip.addEventListener('pointercancel',finish);grip.addEventListener('lostpointercapture',()=>{if(gesture)finish();});
    return entry;
  }
  rect(el){return {free:!!this.windows.get(el.dataset.window)?.free,left:parseFloat(el.style.left)||0,top:parseFloat(el.style.top)||0,width:parseFloat(el.style.width)||660,height:parseFloat(el.style.height)||480};}
  setRect(el,r){
    const entry=this.windows.get(el.dataset.window),layer=this.layer;
    // Keep coordinates relative to the work area so old layouts and automatic
    // docking stay intact. Only a manual gesture can opt into the full height.
    entry.free=!!r.free&&!entry.background;
    const app=entry.free&&layer.offsetParent;
    const start=app?-layer.offsetTop:0;
    const w=Math.max(1,layer.clientWidth),h=Math.max(1,app?app.clientHeight:layer.clientHeight);
    const width=Math.min(w,Math.max(entry.minWidth,r.width)),height=Math.min(h,Math.max(entry.minHeight,r.height));
    const visibleHeight=app&&r.top+height>start+h?Math.min(height,parseFloat(getComputedStyle(el).maxHeight)||height):height;
    const left=Math.max(0,Math.min(w-width,r.left)),top=Math.max(start,Math.min(start+h-visibleHeight,r.top));
    Object.assign(el.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
  }
  clampAll(){for(const w of this.windows.values())this.setRect(w.el,this.rect(w.el));}
  syncTask(w){this.layer.dispatchEvent(new CustomEvent('windowvisibilitychange',{detail:{id:w.id,visible:!w.el.hidden}}));if(!w.task)return;w.task.hidden=!w.pinned&&!w.opened;const visible=!w.el.hidden;w.task.dataset.minimized=String(!visible);if(!visible)w.task.dataset.active='false';w.task.setAttribute('aria-pressed',String(visible));w.task.title=visible?`最小化${w.title}`:`打开${w.title}`;}
  motion(el,frames,options={}){if(!matchMedia('(prefers-reduced-motion: reduce)').matches)el.animate(frames,{duration:160,easing:'cubic-bezier(.2,.8,.2,1)',...options});}
  open(id){const w=this.windows.get(id);if(!w)throw Error('窗口不存在：'+id);const wasHidden=w.el.hidden;w.opened=true;w.minimized=false;w.el.hidden=false;this.setRect(w.el,this.rect(w.el));this.raise(id);this.syncTask(w);
    if(w.task&&this.taskbar.scrollWidth>this.taskbar.clientWidth)w.task.scrollIntoView({block:'nearest',inline:'nearest'});
    if(wasHidden)this.motion(w.el,[{opacity:0,transform:'translateY(6px) scale(.995)'},{opacity:1,transform:'none'}]);return w;}
  minimize(id){const w=this.windows.get(id);if(!w||!w.opened)return;w.minimized=true;w.el.hidden=true;w.el.dataset.active='false';if(w.task)w.task.dataset.active='false';this.save(id);this.syncTask(w);if(w.task)this.motion(w.task,[{opacity:.4,transform:'translateY(3px)'},{opacity:1,transform:'none'}]);this.activateNext();}
  compact(id){const w=this.windows.get(id);if(!w)return;if(w.restoreRect){this.setRect(w.el,w.restoreRect);w.restoreRect=null;w.compact.title=`缩小${w.title}`;}else{w.restoreRect=this.rect(w.el);this.setRect(w.el,{...w.restoreRect,width:360,height:240});w.compact.title=`还原${w.title}大小`;}w.compact.setAttribute('aria-label',w.compact.title);this.raise(id);this.save(id);}
  close(id){const w=this.windows.get(id);if(!w)return;w.opened=false;w.minimized=false;this.save(id);w.el.hidden=true;w.el.dispatchEvent(new CustomEvent('windowclosed'));this.syncTask(w);this.activateNext();}
  activateNext(){const visible=[...this.windows.values()].filter(x=>!x.el.hidden).sort((a,b)=>Number(b.el.style.zIndex)-Number(a.el.style.zIndex));if(visible[0])this.raise(visible[0].id);}
  raise(id){const entry=this.windows.get(id);if(!entry)return;if(entry.background){entry.el.style.zIndex='1';return;}for(const w of this.windows.values()){w.el.dataset.active=String(w.id===id);if(w.task)w.task.dataset.active=String(w.id===id&&!w.minimized);}entry.el.style.zIndex=String(++this.counter);}
  isOpen(id){const w=this.windows.get(id);return !!w&&!w.el.hidden;}
  save(id){const w=this.windows.get(id);if(!w)return;this.layout[id]={...this.rect(w.el),minimized:w.minimized};try{localStorage.setItem(this.storageKey,JSON.stringify(this.layout));}catch{}}
  closeAll({includeScene=false}={}){for(const id of this.windows.keys())if(includeScene||id!=='scene')this.close(id);}
  minimizeAll({includeScene=false}={}){for(const id of this.windows.keys())if(includeScene||id!=='scene')this.minimize(id);}
}
