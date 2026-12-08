import {REL_RAIL} from './instrument-config.js';
import {sum,smoothed,relEnergy,classicalEnergy} from './physics.js';
export const margin={l:66,r:26,t:35,b:48};
export function drawSpectrum(canvas,s,mini=false,smooth=true){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.fillStyle=mini?'#142226':'#fff';ctx.fillRect(0,0,w,h);
  const fg=mini?'#d3e7e8':'#44595c',grid=mini?'#2c4146':'#e3eaea',line=mini?'#a5b4fc':'#4f46e5';
  ctx.font=`${mini?22:16}px Microsoft YaHei`;ctx.fillStyle=fg;
  if(mini&&!s.power){ctx.fillText('主机未开启',60,h/2);return;}
  const m=margin,pw=w-m.l-m.r,ph=h-m.t-m.b,max=Math.max(10,...s.counts)*1.12;
  ctx.strokeStyle=grid;ctx.lineWidth=1;
  for(let i=0;i<=4;i++){const y=m.t+ph*i/4;ctx.beginPath();ctx.moveTo(m.l,y);ctx.lineTo(w-m.r,y);ctx.stroke();ctx.fillText(Math.round(max*(1-i/4)).toLocaleString(),3,y+5);}
  for(let i=0;i<=4;i++){const x=m.l+pw*i/4;ctx.fillText(String(Math.round(511*i/4)),x-10,h-22);}
  ctx.fillText('道址 CH',w-105,h-3);ctx.fillText('计数',6,22);
  ctx.fillText(`${s.source}  ${s.running?'采集中':'停止'}  ${s.elapsed.toFixed(1)} s`,m.l,m.t-10);
  ctx.save();ctx.beginPath();ctx.rect(m.l,m.t,pw,ph);ctx.clip();
  const [lo,hi]=s.roi;ctx.fillStyle=mini?'#25494c':'#eef2ff';ctx.fillRect(m.l+lo/511*pw,m.t,(hi-lo)/511*pw,ph);
  const vals=smooth?smoothed(s.counts):s.counts;
  ctx.strokeStyle=line;ctx.lineWidth=mini?2.4:1.7;ctx.beginPath();vals.forEach((v,i)=>{const x=m.l+i/511*pw,y=m.t+ph-v/max*ph;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.stroke();
  if(s.background?.time>0&&s.elapsed>0){ctx.strokeStyle=mini?'#a2b4b6':'#7a878a';ctx.setLineDash([5,5]);ctx.beginPath();s.background.counts.forEach((v,i)=>{const x=m.l+i/511*pw,y=m.t+ph-v*s.elapsed/s.background.time/max*ph;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();ctx.setLineDash([]);}
  ctx.restore();
  if(!mini&&s.background)ctx.fillText('虚线：按时间归一的独立本底对照（净峰面积不重复扣除）',m.l,h-4);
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
  ctx.fillStyle='#526466';ctx.fillText(rel?'● 仿真测量点   实线：相对论   长虚线：经典   点线：三次拟合':'● ln(I/I₀)；实线：吸收曲线线性拟合（讲义p30）',m.l,50);
}
