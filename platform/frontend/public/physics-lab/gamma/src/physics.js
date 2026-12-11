// Physics port of the audited Blender teaching model; units are explicit.
// See coverage.json for provenance and limits. No instrument measurements are invented.
import {AL_CORRECTION,PLASTIC_CORRECTION,CU_EXAMPLE_THICKNESS} from './lecture-tables.js';
import {BETA_ENDPOINT} from './instrument-config.js';
import {CS_ENERGY} from './gamma-spectrum.js';
export const N = 512;
export const THICKNESS = { Fe:[2.455,2.475,2.455,2.48,2.455,2.495,2.495,2.495,2.475,2.49], Al: Array(7).fill(9.54), Cu:[...CU_EXAMPLE_THICKNESS], Pb: Array(7).fill(1.68) };
export const sum = a => a.reduce((x,y)=>x+y,0);
export function regress(xs,ys) {
  if(xs.length<2 || xs.length!==ys.length || ![...xs,...ys].every(Number.isFinite)) throw Error('需要至少两个有效数据点');
  const mx=sum(xs)/xs.length,my=sum(ys)/ys.length,xx=sum(xs.map(x=>(x-mx)**2));
  if(xx<1e-12) throw Error('横坐标不能相同');
  const b=sum(xs.map((x,i)=>(x-mx)*(ys[i]-my)))/xx,a=my-b*mx;
  const residual=sum(xs.map((x,i)=>(ys[i]-a-b*x)**2)),total=sum(ys.map(y=>(y-my)**2));
  return {a,b,R2:total?1-residual/total:1,slopeSE:xs.length>2?Math.sqrt(residual/(xs.length-2)/xx):null};
}
// Fe extension: pure-iron approximation, NIST z26, not measured steel composition.
export function muMM(m,e=.662) {
  const data={Fe:[7.89,.07704,.06699],Al:[2.699,.07802,.06841],Cu:[8.960,.07625,.06605],Pb:[11.35,.1248,.08870]};
  if(!data[m] || e<.6 || e>.8) throw Error('参考衰减模型仅支持 Fe/Al/Cu/Pb、0.6–0.8 MeV');
  const [rho,l,h]=data[m],t=Math.log(e/.6)/Math.log(.8/.6);
  return Math.exp(Math.log(l)*(1-t)+Math.log(h)*t)*rho/10;
}
export const pcMeV = (B,x,x0=8)=>299.792458*B*Math.abs(x-x0)*.005;
export const relEnergy = p=>Math.hypot(p,.511)-.511;
export const classicalEnergy = p=>p*p/(2*.511);
const correctionLookup=(table,e,name)=>{if(!Number.isFinite(e)||e<table[0][0]||e>table.at(-1)[0])throw Error(`${name}输入能量超出讲义表范围 ${table[0][0]}–${table.at(-1)[0]} MeV，不外推；请选择适用的定量位置。`);return interpolate(table,e);};
export const correctAl = (e,mode='formula')=>mode==='table'?correctionLookup(AL_CORRECTION,e,'铝膜表3'):.1165+.9519*e+.018*e*e;
export const correctPlastic = (e,mode='formula')=>mode==='table'?correctionLookup(PLASTIC_CORRECTION,e,'塑料膜表4反查'):.0229+.9746*e+.0096*e*e;
export function correctionSlope(table,e){if(e<table[0][0]||e>table.at(-1)[0])throw Error('超出讲义修正表范围');const next=table.findIndex(p=>p[0]>e),i=next<0?table.length-2:Math.max(0,next-1);return(table[i+1][1]-table[i][1])/(table[i+1][0]-table[i][0]);}
const invert=(y,a,b,c)=>{const d=b*b+4*c*(y-a);if(d<0)throw Error('超出薄膜修正模型范围');return(-b+Math.sqrt(d))/(2*c);};
export const detectorEnergy = (e,mode='formula')=>mode==='table'?interpolate(AL_CORRECTION.map(([ek,e0])=>[e0,ek]),interpolate(PLASTIC_CORRECTION.map(([e0,em])=>[em,e0]),e)):invert(invert(e,.0229,.9746,.0096),.1165,.9519,.018);
export function poisson(mu,random=Math.random) {
  if(mu<=0)return 0;
  if(mu>30){const u=Math.max(Number.MIN_VALUE,random()),v=random();return Math.max(0,Math.round(mu+Math.sqrt(mu)*Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)));}
  let p=1,n=0;const lim=Math.exp(-mu);do{p*=random();n++;}while(p>lim);return n-1;
}
export function response(c) {
  const out=Array(N).fill(.015),slope=.0044/c.gain,zero=-.0337;
  if(c.source==='BG' || !c.sourceOpen)return out.map((v,i)=>i<(c.lower??0)||i>(c.upper??511)?0:v);
  let peaks,atten=1;
  if(c.source==='BETA'){
    const energy=relEnergy(pcMeV(c.B,c.x,c.x0));
    if(c.x<=c.x0||energy>BETA_ENDPOINT)return out.map((v,i)=>i<(c.lower??0)||i>(c.upper??511)?0:v);
    const detected=e=>{try{return detectorEnergy(e,c.correction||'formula');}catch{return detectorEnergy(e,'formula');}};
    let ek;try{ek=detected(energy);}catch{return out.map((v,i)=>i<(c.lower??0)||i>(c.upper??511)?0:v);}
    if(ek<=0)return out.map((v,i)=>i<(c.lower??0)||i>(c.upper??511)?0:v);
    peaks=Array.from({length:9},(_,j)=>[detected(relEnergy(pcMeV(c.B,c.x+(j/8-.5)*c.slit/10,c.x0))),200/9]);
  } else {
    peaks=c.source==='CS'?[[CS_ENERGY,340]]:c.source==='CO'?[[1.170,220],[1.330,210]]:[[.511,120],[1.275,110],[1.786,15]];
    if(c.kind==='gamma' && c.source==='CS')atten=Math.exp(-muMM(c.material)*c.thickness);
  }
  function gauss(e,rate,w=1){
    const sigma=Math.max(1,.07*Math.sqrt(.662*Math.max(.001,e))/2.35482/slope)*w,center=(e-zero)/slope;
    for(let i=0;i<N;i++)out[i]+=rate*Math.exp(-.5*((i-center)/sigma)**2)/(Math.sqrt(2*Math.PI)*sigma);
  }
  for(const[e,rate]of peaks){
    gauss(e,rate*atten);
    if(c.source!=='BETA'){
      const edge=e*(2*e/.511)/(1+2*e/.511),back=e/(1+2*e/.511);
      gauss(back,rate*.12*atten,1.2);
      // Klein–Nishina single-scatter recoil-energy density, convolved with
      // the same NaI resolution as the peaks. Relative component rates are
      // illustrative geometry parameters, not measured source activity.
      const recoil=[];
      for(let i=0;i<N;i++){
        const en=zero+slope*i;
        if(en>0&&en<edge){const r=1-en/e,cos=1-.511*en/(e*(e-en));recoil.push([en,r+1/r-(1-cos*cos)]);}
      }
      const norm=sum(recoil.map(([,v])=>v));
      for(const [en,v]of recoil)gauss(en,rate*.65*atten*v/norm);
    }
  }
  if(c.source==='CS')gauss(.032,20*atten);
  return out.map((v,i)=>i<(c.lower??0)||i>(c.upper??511)?0:v);
}
export const smoothed = a=>a.map((_,i)=>{const slice=a.slice(Math.max(0,i-2),Math.min(N,i+3));return sum(slice)/slice.length;});
export function analyseROI(counts,lo,hi,time,smooth=false) {
  lo=Math.max(0,Math.round(lo));hi=Math.min(N-1,Math.round(hi));
  if(hi-lo<6)throw Error('选峰范围至少7道，需在峰两侧留出连续本底');
  if(time<=0)throw Error('请先采集能谱');
  const vals=smooth?smoothed(counts):counts,k=Math.min(4,Math.max(1,Math.floor((hi-lo)/8)));
  const left=sum(counts.slice(lo,lo+k))/k,right=sum(counts.slice(hi-k+1,hi+1))/k;
  const base=i=>left+(right-left)*(i-lo)/(hi-lo);
  // Raw counts always determine area/variance; smoothing only finds centroid and width.
  const net=sum(counts.slice(lo,hi+1).map((v,j)=>v-base(lo+j))),gross=sum(counts.slice(lo,hi+1));
  const heights=vals.slice(lo,hi+1).map((v,j)=>v-base(lo+j)),weights=heights.map(v=>Math.max(0,v));
  if(net<=0||sum(weights)<=0)throw Error('选峰范围无正净峰面积，请检查范围或增加采集时间');
  const centroid=sum(weights.map((v,j)=>v*(lo+j)))/sum(weights),j=heights.indexOf(Math.max(...heights)),half=heights[j]/2;
  let l=j,r=j;while(l>0&&heights[l]>half)l--;while(r<heights.length-1&&heights[r]>half)r++;
  let fwhm=null;
  if(l<j&&j<r&&heights[l]<=half&&heights[r]<=half){
    const xl=l+(half-heights[l])/(heights[l+1]-heights[l]);
    const xr=r-1+(heights[r-1]-half)/(heights[r-1]-heights[r]);fwhm=xr-xl;
  }
  return {lo,hi,gross,net,centroid,peak:lo+j,peakCount:counts[lo+j],fwhm,rate:net/time,sigmaRate:Math.sqrt(Math.max(0,gross+(hi-lo+1)**2*(left+right)/(4*k)))/time};
}
export function cubicFit(xs,ys){
  if(new Set(xs).size<4)throw Error('三次拟合至少需要4个不同动量点');
  const a=Array.from({length:4},(_,r)=>[...Array.from({length:4},(_,c)=>sum(xs.map(x=>x**(r+c)))),sum(xs.map((x,i)=>ys[i]*x**r))]);
  for(let i=0;i<4;i++){
    let p=i;for(let r=i+1;r<4;r++)if(Math.abs(a[r][i])>Math.abs(a[p][i]))p=r;
    [a[i],a[p]]=[a[p],a[i]];const d=a[i][i];if(Math.abs(d)<1e-14)throw Error('拟合矩阵奇异');a[i]=a[i].map(v=>v/d);
    for(let r=0;r<4;r++)if(r!==i){const f=a[r][i];a[r]=a[r].map((v,j)=>v-f*a[i][j]);}
  }return a.map(r=>r[4]);
}
// Input columns theta_rad,B_T must span 0..pi. Trapezoid integration, lecture §4.1.
export function equivalentB(samples){
  if(samples.length<3)throw Error('至少输入3个沿轨迹磁场采样点');
  const a=[...samples].sort((a,b)=>a[0]-b[0]);
  if(Math.abs(a[0][0])>1e-6||Math.abs(a.at(-1)[0]-Math.PI)>1e-5)throw Error('角度采样必须覆盖0至π');
  if(a.some(([t,b],i)=>!Number.isFinite(t)||!Number.isFinite(b)||b<=0||(i&&t<=a[i-1][0])))throw Error('磁场采样须为正值，角度不能重复');
  let numerator=0,denominator=0;
  for(let i=1;i<a.length;i++){const[t,b]=a[i],[t0,b0]=a[i-1],dt=t-t0;numerator+=dt*(Math.sin(t)+Math.sin(t0))/2;denominator+=dt*(Math.sin(t)/b+Math.sin(t0)/b0)/2;}
  if(denominator<=0)throw Error('角度采样不足以计算等效场');
  return numerator/denominator;
}
export function interpolate(table,x){
  if(table.length<2)throw Error('需要教师提供的位置—动量表');
  const a=[...table].sort((a,b)=>a[0]-b[0]);
  if(a.some(([u,v],i)=>!Number.isFinite(u)||!Number.isFinite(v)||v<=0||(i&&u<=a[i-1][0])))throw Error('径迹表位置不得重复，动量须为正');
  if(x<a[0][0]||x>a.at(-1)[0])throw Error('位置超出径迹表，不作无依据外推');
  const i=Math.max(1,a.findIndex(v=>v[0]>=x)),[x0,y0]=a[i-1],[x1,y1]=a[i];return y0+(y1-y0)*(x-x0)/(x1-x0);
}
