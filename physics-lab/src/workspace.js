// Reparent the existing WebGL surface. Never clone the renderer or reset the experiment.
export function createWorkspace(wm,{viewport,clock,onRecord,onLayout}){
 const surface=document.createElement('div');surface.className='scene-surface';surface.append(viewport,clock);
 const layer=wm.layer,entry=wm.create('scene','实验场景',surface,{left:0,top:0,width:layer.clientWidth,height:layer.clientHeight,minWidth:320,minHeight:240});
 entry.el.classList.add('scene-window');entry.bar.querySelector('span').classList.add('scene-heading');
 const subtitle=document.createElement('small');subtitle.textContent='三维仪器 · 直接操作';entry.bar.querySelector('span').append(subtitle);
 let mode='expanded';
 const controls=document.createElement('div');controls.className='scene-layout-controls';
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=e=>{e.stopPropagation();fn();};controls.append(b);return b;};
 button('并排记录',()=>compare());entry.bar.insertBefore(controls,entry.bar.querySelector('.window-tools'));
 const publish=()=>{entry.el.dataset.mode=mode;document.getElementById('application').dataset.layout=mode;for(const b of document.querySelectorAll('[data-layout]'))b.setAttribute('aria-pressed',String(b.dataset.layout===mode));entry.compact.title=mode==='expanded'?'缩小为可拖动场景':'铺满实验场景';entry.compact.setAttribute('aria-label',entry.compact.title);onLayout?.(mode);};
 function place(rect,animate=true){if(animate){entry.el.classList.add('layout-transition');clearTimeout(entry.transitionTimer);entry.transitionTimer=setTimeout(()=>entry.el.classList.remove('layout-transition'),240);}wm.setRect(entry.el,rect);wm.save('scene');}
 function expand(){mode='expanded';entry.background=true;wm.open('scene');place({left:0,top:0,width:layer.clientWidth,height:layer.clientHeight});publish();}
 function float(){mode='floating';entry.background=false;wm.open('scene');place({left:16,top:16,width:Math.min(980,layer.clientWidth*.72),height:Math.min(650,layer.clientHeight*.82)});publish();}
 function compare(){mode='compare';for(const [id,w]of wm.windows)if(!['scene','record'].includes(id)&&w.opened)wm.minimize(id);entry.background=false;wm.open('scene');onRecord();arrange();publish();}
 function arrange(){const w=layer.clientWidth,h=layer.clientHeight,pad=12,gap=12,record=wm.windows.get('record');if(w>=980){const sceneWidth=Math.floor((w-pad*2-gap)*.61);place({left:pad,top:pad,width:sceneWidth,height:h-pad*2});wm.setRect(record.el,{left:pad+sceneWidth+gap,top:pad,width:w-pad*2-gap-sceneWidth,height:h-pad*2});}else{const sceneHeight=Math.max(240,Math.floor((h-pad*2-gap)*.54));place({left:pad,top:pad,width:w-pad*2,height:sceneHeight});wm.setRect(record.el,{left:pad,top:pad+sceneHeight+gap,width:w-pad*2,height:h-pad*2-gap-sceneHeight});}}
 entry.compact.onclick=e=>{e.stopPropagation();mode==='expanded'?float():expand();};
 // Drag and resize use the normal window controls; expanded mode first detaches from the background.
 const detach=()=>{if(mode==='expanded'){float();entry.el.classList.remove('layout-transition');return true;}return false;};
 entry.onDragStart=detach;
 entry.el.querySelector('.resize-grip').addEventListener('pointerdown',detach,true);
 entry.bar.addEventListener('dblclick',e=>{if(!e.target.closest('button')){e.stopImmediatePropagation();mode==='expanded'?float():expand();}},true);
 const observer=new ResizeObserver(()=>{if(mode==='expanded')place({left:0,top:0,width:layer.clientWidth,height:layer.clientHeight},false);else if(mode==='compare')arrange();});observer.observe(layer);
 document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>({expanded:expand,floating:float,compare}[b.dataset.layout])());
 expand();
 return {entry,expand,float,compare,get mode(){return mode;}};
}
