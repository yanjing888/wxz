// A fresh desktop session starts in one bottom row, regardless of older saved coordinates.
export function createBottomPanels(wm){
 const ids=['instruments','tips','steps'];let docked=true,lastBand=null;
 function arrange(){
  const width=wm.layer.clientWidth,height=wm.layer.clientHeight;
  const band=width>=900?'desktop':width>=600?'tablet':'phone';
  if(band!=='desktop'){
   const h=Math.min(210,Math.max(170,height*.29)),top=height-h-10;
   wm.setRect(wm.windows.get('instruments').el,{left:12,top,width:band==='tablet'?220:width-24,height:h});
   wm.setRect(wm.windows.get('tips').el,{left:band==='tablet'?244:12,top,width:band==='tablet'?width-256:width-24,height:h});
   wm.setRect(wm.windows.get('steps').el,{left:12,top,width:width-24,height:h});
   if(lastBand!==band){wm.minimize('steps');if(band==='phone')wm.minimize('tips');}
   lastBand=band;return;
  }
  if(lastBand&&lastBand!=='desktop')for(const id of ids)wm.open(id);
  lastBand=band;
  const row=Math.min(1280,width-24),gap=12,h=Math.min(226,Math.max(170,height*.29));
  const instruments=row<1000?200:240,steps=row<1000?280:330;
  const widths=[instruments,row-instruments-steps-gap*2,steps];let left=(width-row)/2;
  ids.forEach((id,i)=>{const w=wm.windows.get(id);wm.setRect(w.el,{left,top:height-h-10,width:widths[i],height:h});wm.save(id);left+=widths[i]+gap;});
 }
 for(const id of ids){const w=wm.windows.get(id);w.onDragStart=()=>{docked=false;};w.el.querySelector('.resize-grip').addEventListener('pointerdown',()=>{docked=false;},true);}
 const observer=new ResizeObserver(()=>{if(docked)arrange();});observer.observe(wm.layer);
 const restore=()=>{docked=true;if(wm.layer.clientWidth>=900)arrange();else{
  const h=Math.min(200,(wm.layer.clientHeight-32)/3),width=wm.layer.clientWidth-16;
  ids.forEach((id,i)=>wm.setRect(wm.windows.get(id).el,{left:8,top:wm.layer.clientHeight-(3-i)*(h+8),width,height:h}));
 }for(const id of ids)wm.open(id);};
 arrange();return{restore,arrange};
}
