export const wavelength = 0.0005893 // mm
export const radius = 1000
export const codes = ['newton_rings', 'air_wedge_thickness']
export function course(w) {
  const sample = w ? '空气劈尖' : '牛顿环组件'
  return {
    title: w ? '空气劈尖干涉测量薄片厚度' : '牛顿环法测定平凸透镜曲率半径',
    unit: w ? 'μm' : 'mm',
    formula: w ? 'd = (L / L′) × n′λ / 2' : 'R = (Dₘ² − Dₙ²) / [4(m − n)λ]',
    steps: ['认识仪器','预习自测','光路装调', w?'条纹校正':'调焦居中',w?'条纹测量':'暗环测量',w?'薄片厚度':'曲率半径','仪器复原'],
    parts: [
      ['Light_1','钠光灯','灯窗正对半反镜。钠黄光波长为 589.3 nm，测量中保持亮度稳定。'],
      ['Pow_1','电源','单击电源箱正面的红色开关为钠光灯供电。结束实验时，先关闭电源再收纳光学元件。'],
      [w?'Fringe':'MTK_1000',sample,w?'两块平玻璃与薄片形成楔形空气膜。转动夹座螺钉，使等厚直条纹平行于横叉丝。':'平凸透镜与平板之间的空气膜产生同心暗环。手持外框移到载物台，单击样品微调位置。'],
      ['P3_ObjectiveLen_Mi2','半反镜','调到约 45°，将侧入射光反射到样品。左右转动底座正面黑色旋钮收起底镜，减少杂散光。'],
      ['P4_Eyepiece2','目镜与叉丝','单击目镜观察视场，转动上环调清叉丝，下环调整方向。'],
      ['FocusAxis','调焦手轮','先调清叉丝，再转动镜筒旁的小黑轮，从低处缓慢升起物镜，观察条纹清晰度。'],
      ['P3_ObjectiveLen1','物镜与镜筒','物镜对准样品，调焦时镜筒上下移动。测量时整个镜筒随滑座平移，样品保持不动。'],
      ['DrumAxis','测微鼓轮','转动带黑柄的银色大鼓轮，沿标尺移动镜筒。每转 1 mm，分为 100 格。读主尺整毫米数，再加鼓轮读数。']
    ],
    quiz: [
      ['怎样消除测微螺杆的空程影响？','在目标两侧来回找准','越过起点后单向逼近','每次读数都反转'],
      ['先调清叉丝后，怎样安全寻找条纹？','由低向高缓慢调焦','边观察边快速下降','压紧玻璃增大对比度'],
      w?['相邻两条暗纹的膜厚差为多少？','λ','2λ','λ / 2']:['暗环直径的平方与哪个量成正比？','环级数的平方','环级数的倒数','环级数'],
      w?['测量中，L 是哪段距离？','棱边到薄片','相邻两条暗纹间距','观察区间的长度']:['测量线偏离环心会直接测到什么？','暗环半径','暗环的弦长','透镜曲率半径']
    ]
  }
}

// Grating pitch in mm. Five different windows on the same air wedge.
export const pitch = .24
export const ringOrders = [12,11,10,9,8,7,6,5]
export function targets(w) {
  if (!w) return [...ringOrders,...ringOrders.slice().reverse()].map((k,i)=>{
    const side = i < ringOrders.length ? -1 : 1
    return {label: `${side<0?'左':'右'}侧第 ${k} 级暗环`, x: 25 + side * Math.sqrt(k * wavelength * radius)}
  })
  return Array.from({length:5},(_,i)=>[
    {label:'区间起点 x₁',x:5+(8+3*i)*pitch},
    {label:'区间终点 x₂',x:5+(18+4*i)*pitch},
    {label:'交棱 x棱',x:5,restart:true},
    {label:'薄片边缘 x片',x:23}
  ]).flat()
}
export function analysis(w,xs,counts){
  const results=[],lines=[]
  const fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—'
  const diff=(a,b)=>Number.isFinite(xs[a])&&Number.isFinite(xs[b])?xs[b]-xs[a]:NaN
  if(w){
    lines.push('组　x₁　x₂　x棱　x片（mm）　n′　L′　L（mm）　d（μm）')
    for(let i=0;i<5;i++){
      const j=i*4,l=diff(j,j+1),L=diff(j+2,j+3),n=counts[i]
      const value=l>0&&L>0&&n>0?L/l*n*wavelength*500:NaN
      results.push(value)
      lines.push([i+1,...[0,1,2,3].map(k=>fmt(xs[j+k])),n??'—',fmt(l),fmt(L),fmt(value,3)].join('　'))
    }
  }else{
    const D=ringOrders.map((k,i)=>diff(i,15-i))
    lines.push('环级　左读数（mm）　右读数（mm）　直径（mm）')
    ringOrders.forEach((k,i)=>lines.push([k,fmt(xs[i]),fmt(xs[15-i]),fmt(D[i])].join('　　 ')))
    for(let i=0;i<3;i++){
      const value=(D[i]**2-D[i+5]**2)/(20*wavelength)
      results.push(value)
      if(Number.isFinite(value))lines.push(`第 ${12-i} 与 ${7-i} 级　R = ${value.toFixed(2)} mm`)
    }
  }
  return {lines,mean:results.reduce((a,b)=>a+b,0)/results.length}
}
export function gradePractice(w,r){
  const step=r.endedAtStep??7, xs=r.readings
  const correct=[1,0,2,w?0:1].map((answer,i)=>r.answers[i]==null?null:r.answers[i]===answer)
  const aligned=step>=4&&r.seen.length===8&&r.setup&&Math.abs(r.mirror-45)<=1&&Math.abs(r.sight)<=1&&Math.abs(r.focus-12)<=.5&&Math.abs(r.align)<=(w?.5:.02)
  const measured=aligned&&step>=5&&targets(w).every((goal,i)=>Number.isFinite(xs[i])&&Math.abs(xs[i]-goal.x)<=.015&&Math.abs(xs[i]*100-Math.round(xs[i]*100))<1e-6)&&r.counts.every((v,i)=>v===10+i)
  const mean=measured?analysis(w,xs,r.counts).mean:null
  const calculated=measured&&r.value>0&&Math.abs(r.value-mean)<=Math.max(.01,mean*.005)
  const restored=step===7&&r.clean&&!r.power&&!r.mounted&&r.folded
  const reviewed=restored&&r.note.trim().length>=4
  const scores=[correct.filter(Boolean).length*5,aligned?20:0,measured?30:0,calculated?20:0,reviewed?10:0]
  const totalScore=scores.reduce((a,b)=>a+b,0)
  const rubric=['预习自测','仪器认识与装调','单向测量','计算与单位','误差记录与复原'].map((label,i)=>({label,score:scores[i],max:[20,20,30,20,10][i]}))
  return {...r,correct,aligned,measured,restored,rubric,totalScore,passed:calculated&&reviewed&&totalScore>=80&&!correct.includes(null)}
}

export function formatTime(seconds){
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(t=>String(t).padStart(2,'0')).join(':')
}
export function report(w,r) {
  const c=course(w), a=analysis(w,r.readings,r.counts)
  return [
    c.title+' · 仿真预习报告',
    '仿真数据，仅用于预习。钠黄光 λ = 589.3 nm',
    ...(Number.isInteger(r.durationSeconds)?['实验操作用时　'+formatTime(r.durationSeconds)]:[]),
    '一、仪器与预习自测',
    c.parts.filter((_,i)=>r.seen.includes(i)).map(p=>p[1]).join('、')||'尚未认识仪器',
    ...c.quiz.map(([q,...opts],i)=>q+'　'+(opts[r.answers[i]]??'未答')+(r.correct?.[i]==null?'':r.correct[i]?' ✓':' ×')),
    '二、光路与成像',
    r.aligned===false?'光路装调与校正未完成。':`压稳样品，收起底镜，接通钠光灯。半反镜 ${r.mirror}°，目镜已调清，镜筒相对起点升高 ${((r.focus-8)*.55).toFixed(2)} mm（仿真值），${w?'条纹倾角 '+r.align+'°':'偏心 '+r.align+' mm'}。`,
    '三、单向测量与计算',
    c.formula, ...a.lines,
    `计算均值 ${Number.isFinite(a.mean)?a.mean.toFixed(3):'—'} ${c.unit}　填写结果 ${r.value??'—'} ${c.unit}`,
    ...(r.measured===false?['单向测量未完成或读数待复核，表内为本次填写的数据。']:[]),
    '四、误差分析与整理',r.note||'未填写',r.restored===false?'仪器复原未完成。':'已关闭钠光灯，收回样品，整理实验台。',
    ...(r.totalScore==null?['待提交评定']:['五、仿真成绩', ...r.rubric.map(x=>x.label+'　'+x.score+' / '+x.max), `总分 ${r.totalScore} / 100　${r.passed?'通过':'未通过'}`])
  ]
}
