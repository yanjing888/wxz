// One revolution advances the carriage by 1 mm. The same integer ticks drive
// the stage, the barrel graduation and the main scale, including at rollover.
export function drawDrum(canvas,x){
  const ctx=canvas.getContext('2d'), ticks=Math.round(x*100)
  const {width,height}=canvas
  ctx.setTransform(width/740,0,0,height/240,0,0)
  const line=(x,y,a,b,col='#1c2d36',size=1.4)=>{
    ctx.strokeStyle=col;ctx.lineWidth=size;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke()
  }
  function metal(x,y,w,h,colors,r=0){
    const gradient=ctx.createLinearGradient(0,y,0,y+h)
    colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c))
    ctx.fillStyle=gradient;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
  }
  const black=['#15202a','#596572','#1d2731','#35414c','#101a22']
  const silver=['#63707a','#c2cbd0','#fafcfb','#d5dfe2','#96a2aa','#596675']
  ctx.fillStyle='#15232d';ctx.fillRect(0,0,740,240)
  metal(8,43,710,100,black,8)
  metal(24,58,476,59,silver,6)
  metal(31,66,423,41,black,4)
  metal(10,151,456,77,['#b6c6cd','#f5f7f5','#ced7d9'],4)
  const pointer=225
  ctx.save();ctx.beginPath();ctx.rect(14,151,442,76);ctx.clip()
  ctx.textAlign='center';ctx.font='bold 21px Arial';ctx.fillStyle='#17232d'
  for(let k=Math.floor(x)-5;k<=Math.ceil(x)+5;k++){
    if(k<0)continue
    const px=pointer+(k-ticks/100)*52
    line(px,152,px,181,'#19282f',2)
    line(px+26,152,px+26,168)
    ctx.fillText(k,px,211)
  }
  ctx.restore()
  metal(147,23,156,106,black,7)
  metal(194,58,62,70,silver,4)
  metal(210,73,30,47,black,2)
  ctx.fillStyle='#e6edef';ctx.beginPath();ctx.moveTo(211,121);ctx.lineTo(239,121);ctx.lineTo(225,152);ctx.fill()
  line(225,123,225,187,'#dc6127',2.2)
  metal(455,17,173,206,silver,10)
  metal(627,34,96,172,black,9)
  for(let j=-13;j<=13;j++){
    const y=120+84*Math.sin(j*.11)
    line(637,y,714,y,'#0e1c29',3);line(637,y+1.6,714,y+1.6,'#87939c')
  }
  ctx.textAlign='left'
  for(let n=-16;n<=16;n++){
    const tick=(ticks+n+100)%100, y=120+102*Math.sin(n*.091)
    const long=tick%5===0
    line(476,y,long?531:508,y,'#101a21',long?2.3:1.5)
    if(long && Math.abs(n)<=12){
      ctx.font=`bold ${Math.round(22*Math.cos(n*.067))}px Arial`
      ctx.fillStyle='#13242d';ctx.fillText(String(tick).padStart(2,'0'),542,y+7)
    }
  }
  line(474,30,474,210)
  line(380,120,474,120,'#ffac52',3.5)
  ctx.fillStyle='#ffe5bf';ctx.font='bold 18px Microsoft YaHei'
  ctx.fillText('主尺  mm',25,27)
  ctx.fillText('基准线',370,104)
  ctx.fillStyle='#fff';ctx.font='16px Arial';ctx.fillText('0.01 mm',642,232)
}

// A worksheet can be filled in any order. The instrument cursor only moves on a verified measurement.
export function worksheet(w,s){
  const read=(key,i)=>{
    const v=s.cells?.[key+i]??(key==='x'?s.readings:s.counts)[i]
    return v===''||!Number.isFinite(Number(v))||v==null?null:Number(v)
  }
  return {readings:Array.from({length:w?20:16},(_,i)=>read('x',i)),
    counts:Array.from({length:w?5:0},(_,i)=>read('n',i))}
}
export function dataTable(w,s){
  const {readings,counts}=worksheet(w,s)
  const fmt=v=>Number.isFinite(v)?v.toFixed(2):'—'
  const headers=w?['组','x₁','x₂','n′','x棱','x片','L′','L']:['暗环级数','左侧','右侧','直径 D']
  const rows=Array.from({length:w?5:8},(_,i)=>{
    const j=i*4
    const cell=(k,col,key='x')=>{
      const count=key==='n',value=count?counts[k]:readings[k]
      if(s.step===7)return `<td>${count?value??'—':fmt(value)}</td>`
      const pending=s.step===4&&s.readings.length===(count?k*4+1:k)
      const label=(w?'第'+(i+1)+'组':'第'+(12-i)+'级')+headers[col]
      return `<td class="writable${pending?' pending':''}"><input data-cell="${key+k}" aria-label="${label}" inputmode="${count?'numeric':'decimal'}" maxlength="${count?5:10}" placeholder="—"></td>`
    }
    const diff=(l,r)=>`<td data-pair="${l},${r}">${readings[r]==null||readings[l]==null?'—':fmt(readings[r]-readings[l])}</td>`
    return w?`<tr><th>${i+1}</th>${cell(j,1)}${cell(j+1,2)}${cell(i,3,'n')}${cell(j+2,4)}${cell(j+3,5)}${diff(j,j+1)}${diff(j+2,j+3)}</tr>`:
      `<tr><th>${12-i}</th>${cell(i,1)}${cell(15-i,2)}${diff(i,15-i)}</tr>`
  }).join('')
  return `<div class="table-title">${w?'薄片厚度 · 5 组':'暗环直径 · 8 级'}<small>长度单位 mm</small></div>
    <table><thead><tr>${headers.map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table>`
}
