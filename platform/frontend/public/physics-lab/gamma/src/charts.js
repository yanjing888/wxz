import {REL_RAIL} from './instrument-config.js';
import {CS_FEATURES,energyChannel} from './gamma-spectrum.js';
import {sum,smoothed,relEnergy,classicalEnergy} from './physics.js';
export const margin={l:66,r:26,t:35,b:48};
export function spectrumLayout(canvas){
  const rect=canvas.getBoundingClientRect?.(),scale=rect?.width?canvas.width/rect.width:1;
  return {l:48*scale,r:18*scale,t:32*scale,b:38*scale,font:12*scale};
}
export function drawSpectrum(canvas,s,mini=false,smooth=true){
  const ctx=canvas.getContext('2d'),rect=canvas.getBoundingClientRect?.(),density=!mini&&rect?.width?canvas.width/rect.width:1;
  const w=canvas.width/density,h=canvas.height/density;
  ctx.save();ctx.setTransform(density,0,0,density,0,0);
  ctx.fillStyle=mini?'#142226':'#fff';ctx.fillRect(0,0,w,h);
  const fg=mini?'#d3e7e8':'#4b596c',grid=mini?'#2c4146':'#e9edf2',line=mini?'#a5b4fc':'#415ba7';
  const layout=mini?{...margin,font:22}:{l:48,r:18,t:32,b:38,font:12};
  ctx.font=`${layout.font}px Microsoft YaHei`;ctx.fillStyle=fg;
  
  const m=layout,pw=w-m.l-m.r,ph=h-m.t-m.b,max=Math.max(10,...s.counts)*1.12;
  ctx.strokeStyle=grid;ctx.lineWidth=1;
  for(let i=0;i<=4;i++){const y=m.t+ph*i/4;ctx.beginPath();ctx.moveTo(m.l,y);ctx.lineTo(w-m.r,y);ctx.stroke();ctx.fillText(Math.round(max*(1-i/4)).toLocaleString(),3,y+5);}
  for(let i=0;i<=4;i++){const x=m.l+pw*i/4;ctx.fillText(String(Math.round(511*i/4)),x-10,h-22);}
  ctx.fillText('道址 CH',w-m.r-6*layout.font,h-3);ctx.fillText('计数',4,layout.font+2);
  ctx.fillText(`${s.source}  ${s.running?'采集中':'停止'}  ${s.elapsed.toFixed(1)} s`,m.l,m.t-10);
  ctx.save();ctx.beginPath();ctx.rect(m.l,m.t,pw,ph);ctx.clip();
  const hasData=s.elapsed>0&&s.counts.some(v=>v>0),[lo,hi]=s.roi;
  if(hasData){
    ctx.fillStyle=mini?'#25494c':'#f3f5fb';ctx.fillRect(m.l+lo/511*pw,m.t,(hi-lo)/511*pw,ph);
    if(!mini){ctx.strokeStyle='#9ba8c1';ctx.setLineDash([4,4]);for(const ch of [lo,hi]){const x=m.l+ch/511*pw;ctx.beginPath();ctx.moveTo(x,m.t);ctx.lineTo(x,m.t+ph);ctx.stroke();}ctx.setLineDash([]);}
  }
  const vals=smooth?smoothed(s.counts):s.counts;
  ctx.strokeStyle=line;ctx.lineWidth=mini?2.4:1.7;ctx.beginPath();vals.forEach((v,i)=>{const x=m.l+i/511*pw,y=m.t+ph-v/max*ph;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.stroke();
  if(s.background?.time>0&&s.elapsed>0){ctx.strokeStyle=mini?'#a2b4b6':'#7a878a';ctx.setLineDash([5,5]);ctx.beginPath();s.background.counts.forEach((v,i)=>{const x=m.l+i/511*pw,y=m.t+ph-v*s.elapsed/s.background.time/max*ph;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();ctx.setLineDash([]);}
  if(hasData&&!mini){
    const feature=CS_FEATURES[s.activeFeature];
    if(s.kind==='gamma'&&feature){
      const ch=energyChannel(feature.energy,s.snapshot||s),x=m.l+ch/511*pw;
      ctx.strokeStyle='#6d7895';ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(x,m.t+23);ctx.lineTo(x,m.t+ph);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=fg;ctx.fillText(feature.name+' · 参考位置',Math.min(w-m.r-12*layout.font,Math.max(m.l+8,x+8)),m.t+19);
    }else{ctx.fillStyle=fg;ctx.fillText('选区 ROI：'+lo+'–'+hi+' CH',m.l+10,m.t+20);}
  }
  ctx.restore();
  if(!hasData&&!mini){ctx.fillStyle=fg;ctx.textAlign='center';ctx.fillText(pw/layout.font<30?'尚未采集 · 准备后点击“开始”':'尚未采集能谱 · 完成仪器准备后点击“开始”',m.l+pw/2,m.t+ph/2);ctx.textAlign='left';}
  if(!mini&&s.background)ctx.fillText('虚线：按时间归一的独立本底对照（净峰面积不重复扣除）',m.l,h-4);
  ctx.restore();
}
export function spectrumContext(s){
 const c=s.snapshot||s;
 return s.kind==='gamma'?{title:'γ射线吸收实验 · 能谱采集',condition:`137Cs · ${c.material} · 累计厚度 ${Number(c.thickness??c.plates?.reduce((t,p)=>t+p.thickness,0)??0).toFixed(2)} mm`,task:'选取全能峰，记录净峰计数率；比较 ln(I/I₀) 与吸收厚度'}:{title:'相对论效应实验 · 能谱采集',condition:c.source==='BETA'?`β选能测量 · 探头 x = ${Number(c.x).toFixed(2)} cm · B = ${Number(c.B).toFixed(4)} T`:`能量定标 · ${c.source} 源 · 探头 x = ${Number(c.x).toFixed(2)} cm`,task:c.source==='BETA'?'选峰记录动能与动量，比较经典及相对论关系':'采集 Cs、Co 定标谱，拟合道址与能量关系'};
}
const computerPlots=new WeakMap();
export function drawComputerScreen(canvas,s,smooth=true){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,info=spectrumContext(s);
 ctx.fillStyle='#080b0f';ctx.fillRect(0,0,w,h);if(!s.computerOn)return;
 ctx.fillStyle='#426f86';ctx.fillRect(0,0,w,h);
 // A plain desktop with this laboratory's acquisition application.
 ctx.fillStyle='#d5e3e9';ctx.fillRect(30,28,44,34);ctx.fillStyle='#759ab0';ctx.fillRect(35,33,34,22);ctx.fillStyle='#fff';ctx.font='18px Microsoft YaHei';ctx.fillText('实验采集',22,88);
 ctx.fillStyle='#213947';ctx.fillRect(0,h-34,w,34);ctx.fillStyle='#e5edf1';ctx.font='17px Microsoft YaHei';ctx.fillText('物小智实验室',18,h-11);ctx.fillText(s.running?'正在采集':'采集软件',180,h-11);
 const x=120,y=34,cw=w-150,ch=h-86;
 ctx.fillStyle='#f7fafb';ctx.fillRect(x,y,cw,ch);ctx.fillStyle='#dde7ec';ctx.fillRect(x,y,cw,40);ctx.fillStyle='#253f4b';ctx.font='22px Microsoft YaHei';ctx.fillText(info.title,x+16,y+28);
 ctx.font='18px Microsoft YaHei';ctx.fillText(info.condition,x+16,y+68);
 const hasData=s.elapsed>0&&s.counts.some(v=>v>0);
 if(hasData){let plot=computerPlots.get(canvas);if(!plot){plot=document.createElement('canvas');computerPlots.set(canvas,plot);}plot.width=cw-16;plot.height=ch-112;drawSpectrum(plot,s,false,smooth);ctx.drawImage(plot,x+8,y+82);}
 else {ctx.strokeStyle='#cad6dc';ctx.strokeRect(x+20,y+90,cw-40,ch-125);}
 if(s.kind==='relativity'&&!s.cover){ctx.fillStyle='#a52e28';ctx.fillText('开罩安全联锁：停止采集，当前谱不可记录',x+16,y+ch-10);}

}
export function drawRuler(canvas,s){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.fillStyle='#f4f6f6';ctx.fillRect(0,0,w,h);
  const l=32,r=w-32,min=Math.max(REL_RAIL.rulerMin,Math.min(REL_RAIL.rulerMax-4,s.x-2)),max=min+4,x=v=>l+(v-min)/(max-min)*(r-l);
  ctx.strokeStyle='#526466';ctx.fillStyle='#34494c';ctx.font='18px Microsoft YaHei';
  ctx.beginPath();ctx.moveTo(l,105);ctx.lineTo(r,105);ctx.stroke();
  for(let k=Math.ceil(min*10);k<=Math.floor(max*10);k++){const v=k/10,p=x(v),major=k%10===0,mid=k%5===0;ctx.beginPath();ctx.moveTo(p,105);ctx.lineTo(p,105-(major?43:mid?30:18));ctx.stroke();if(major)ctx.fillText(String(v),p-12,138);}
  const px=x(s.x);ctx.fillStyle='#4f46e5';ctx.beginPath();ctx.moveTo(px,92);ctx.lineTo(px-8,63);ctx.lineTo(px+8,63);ctx.closePath();ctx.fill();ctx.fillText('随动指针',px+16,45);
}
export function drawAnalysis(canvas,lab){
  const s=lab.s,ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,m={l:80,r:32,t:72,b:55};ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
  const rows=s.kind==='relativity'?s.records.filter(r=>r.method===s.method&&(r.correction||'formula')===s.correction):s.records.filter(r=>r.material===s.material);
  if(!rows.length){ctx.fillStyle='#526466';ctx.font='18px Microsoft YaHei';ctx.fillText('记录测量数据后，在这里比较曲线。',90,90);return;}
  const rel=s.kind==='relativity',baseline=rows.find(r=>r.thickness===0)?.rate||1,xs=rows.map(r=>rel?r.pc:r.thickness),ys=rows.map(r=>rel?r.em:Math.log(r.rate/baseline));
  const minX=0,maxX=Math.max(...xs)*1.1||1,minY=rel?0:Math.min(...ys)-.3,maxY=rel?Math.max(classicalEnergy(maxX),...ys)*1.05:Math.max(...ys)+.3;
  const px=x=>m.l+(x-minX)/(maxX-minX)*(w-m.l-m.r),py=y=>h-m.b-(y-minY)/(maxY-minY)*(h-m.t-m.b);
  ctx.font='16px Microsoft YaHei';ctx.fillStyle='#526466';ctx.strokeStyle='#e2e9e9';ctx.lineWidth=1;
  for(let i=0;i<=4;i++){const y=minY+(maxY-minY)*i/4;ctx.beginPath();ctx.moveTo(m.l,py(y));ctx.lineTo(w-m.r,py(y));ctx.stroke();ctx.fillText(y.toFixed(2),8,py(y)+5);const x=maxX*i/4;ctx.fillText(x.toFixed(2),px(x)-12,h-26);}
  ctx.fillText(rel?'动量 pc / MeV':'累计厚度 x / mm',w-210,h-3);ctx.fillText(rel?'修正动能 Em / MeV':'ln(I / I₀)',8,25);
  function line(fn,color,dash=[],start=0,end=maxX){ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash(dash);ctx.beginPath();for(let i=0;i<=200;i++){const x=start+(end-start)*i/200,y=fn(x);i?ctx.lineTo(px(x),py(y)):ctx.moveTo(px(x),py(y));}ctx.stroke();ctx.setLineDash([]);}
  ctx.save();ctx.beginPath();ctx.rect(m.l,m.t,w-m.l-m.r,h-m.t-m.b);ctx.clip();
  const fit=lab.fits();
  if(rel){line(relEnergy,'#4f46e5');line(classicalEnergy,'#67777b',[7,4]);if(fit)line(x=>sum(fit.map((c,i)=>c*x**i)),'#9b7115',[2,3],Math.min(...xs),Math.max(...xs));}
  else if(fit[s.material]){const f=fit[s.material];line(x=>f.a-Math.log(baseline)+f.b*x,'#4f46e5');}
  ctx.fillStyle='#24393c';rows.forEach((r,i)=>{ctx.beginPath();ctx.arc(px(xs[i]),py(ys[i]),4,0,Math.PI*2);ctx.fill();const dy=rel?r.dEm:r.sigmaRate/r.rate;ctx.strokeStyle='#526466';ctx.beginPath();ctx.moveTo(px(xs[i]),py(ys[i]-dy));ctx.lineTo(px(xs[i]),py(ys[i]+dy));if(rel&&Number.isFinite(r.dPc)){ctx.moveTo(px(xs[i]-r.dPc),py(ys[i]));ctx.lineTo(px(xs[i]+r.dPc),py(ys[i]));}ctx.stroke();});ctx.restore();
  ctx.fillStyle='#526466';ctx.fillText(rel?'● 仿真测量点   实线：相对论   长虚线：经典   点线：三次拟合':'● ln(I/I₀)；实线：吸收曲线线性拟合',m.l,50);
}
