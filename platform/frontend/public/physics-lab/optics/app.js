import {createSessionConfirmation} from '../gamma/src/session-confirmation.js'
import {createWorkspace} from '../gamma/src/workspace.js'
import {illustration} from './icons.js'
import {codes,course,targets,analysis,report,formatTime,gradePractice} from './course.js'
import {createScene,field} from './scene.js'
import {WindowManager} from './window-manager.js'
import {drawDrum,dataTable,worksheet} from './micrometer.js'

const $=q=>document.querySelector(q)
const query=new URLSearchParams(location.search)
const w=query.get('mode')==='wedge', experiment=codes[+w], c=course(w), goals=targets(w)
const online=parent!==window && query.has('student')
const owner=query.get('student')
const key=`wxz-optics-4:${experiment}:${online?owner:'practice'}`
const message=(type,result)=>parent.postMessage({type,experiment,result},location.origin)
const initial=()=>({
  step:0, startedAt:Date.now(), seen:[], answers:[], readings:[], counts:[], elapsed:0,
  mounted:false,folded:false,power:false,mirror:37,sight:-5,focus:8,align:w?8:.4,
  offsetX:0,offsetY:0,crossAngle:0,x:w?14:25, raw:[], cells:{}, draft:{}, memo:'', value:null,note:'',clean:false
})
let s=initial(), scene, entered=false, part=-1, noStore=false, last=performance.now(), visible=!document.hidden
try{ s=JSON.parse(localStorage.getItem(key))||s }catch{noStore=true}
// Preserve earlier measurements. The eighth instrument is now the micrometer.
if(Object.hasOwn(s,'ccd')){
  if(s.step===0)s.seen=s.seen.filter(i=>i!==7)
  if(s.step<4)s.x=w?14:25
  delete s.ccd
}
s.offsetX??=0
s.offsetY??=0
s.crossAngle??=0
s.raw??=[]
s.memo??=''
s.draft??={}
s.cells??={}
if(s.step===4)for(const k of Object.keys(s.draft)){
  const key=currentField(k)
  if(key)s.cells[key]??=s.draft[k]
}
function tick(){
  const now=performance.now()
  if(entered&&visible&&s.step<7&&!s.finished)s.elapsed=(s.elapsed||0)+now-last
  last=now
  s.durationSeconds=Math.floor((s.elapsed||0)/1000)
  $('#run-state').textContent=s.step===7?'实验已结束':entered?'实验进行中':'准备实验'
  $('#clock-stop').textContent=s.step===7?'查看成绩':'结束实验'
  $('#save-state').textContent='已填写 '+worksheet(w,s).readings.filter(Number.isFinite).length+' / '+goals.length+' 个位置'
  $('#device').textContent=s.power?'光源开启':'光源关闭'
  $('time').textContent=formatTime(s.durationSeconds)
  $('#clock-label').textContent=s.step===7?'实验结束':entered?'实验已进行：':'准备实验'
}
function save(){
  tick()
  try{localStorage.setItem(key,JSON.stringify(s))}catch{noStore=true}
  $('#status').textContent=(online?(s.saved?'已同步':s.payload?'待同步':'平台预习'):'练习模式')+(noStore?' · 无法保存本机草稿':s.saved?'':' · 本机草稿')
}
setInterval(()=>{if(visible&&s.step<7)tick()},500)
setInterval(()=>{if(visible&&s.step<7)save()},10000)
document.addEventListener('visibilitychange',()=>{save();visible=!document.hidden})
window.addEventListener('pagehide',save)
const wm=new WindowManager($('#layer'),{storageKey:'wxz-optics-layout-1',taskbar:$('#window-tasks')})
const opticalPair=(key,label,id)=>`<div class="optic-pair"><span>${label}</span><button aria-label="${label}减小" data-opt="${key}" data-by="-1">−</button><output id="${id}"></output><button aria-label="${label}增大" data-opt="${key}" data-by="1">＋</button></div>`
const opticalView=`<canvas id="optic" width="400" height="400" aria-label="目镜视场"></canvas>
  <div id="eyepiece-settings">${opticalPair('sight','视度','sight-value')}${opticalPair('crossAngle','叉丝','angle-value')}</div>`
const adjustment=`<div class="sample-adjust">
  <canvas id="sample-pad" tabindex="0" aria-label="载物台俯视，拖动样品或用方向键微调"></canvas>
  <div id="sample-xy"></div>
  <div class="sample-arrows">
    <button data-shift="up" aria-label="向上移动">↑</button>
    <button data-shift="down" aria-label="向下移动">↓</button>
    <button data-shift="left" aria-label="向左移动">←</button>
    <button data-shift="right" aria-label="向右移动">→</button>
  </div>
  <div ${w?'':'hidden'}>${opticalPair('align','夹座倾角','sample-tilt')}</div>
  <small>拖动实物，或用方向键微调 0.01 mm。按住 Shift 用方向键移动 0.1 mm。</small>
  <div class="actions"><button id="pick-sample">拿起样品</button><button class="primary" id="accept-position">放稳</button></div>
</div>`

for(const [id,title,html] of [
  ['instruments','实验仪器',''],['tips','实验提示','<div id="guide"></div><div id="hint" role="status"></div><div class="actions" id="buttons"></div>'],['steps','实验步骤',''],
  ['optic','目镜视场 · 589.3 nm',opticalView],
  ['position',w?'载物台 · 空气劈尖':'载物台 · 牛顿环',adjustment],
  ['drum','鼓轮读数 · 1 圈 1 mm','<canvas id="drum" tabindex="0" width="1480" height="480" aria-label="向上拖动测微鼓轮，方向键上微调"></canvas><div id="readout"></div>'],
  ['record','实验数据表','<div id="table"></div>'],
  ['sheet','实验记录','<div id="sheet"></div>']
])wm.create(id,title,html,{pinned:['instruments','tips','steps'].includes(id),minWidth:210,minHeight:100})
// Share the desktop experiment workspace with the modern physics benches.
for(const id of ['instruments','tips','steps']){
  wm.windows.get(id).el.classList.add('utility-window','floating-'+id)
}
const workspace=createWorkspace(wm,{
  viewport:$('#scene'),clock:$('.session-clock'),
  onRecord:()=>wm.open('record'),
  onLayout(mode){
    if(mode==='expanded')return
    for(const id of ['instruments','steps','tips','drum','optic','position','sheet','record']){
      if(id==='record'&&mode==='compare')continue
      if(wm.isOpen(id))wm.minimize(id)
    }
  }
})
const guideText=`<h2>显微镜操作</h2><p>单击实验仪器窗口里的部件，或在场景中直接点选仪器。用鼠标左键拖动空白处旋转，按住 Shift 用鼠标左键拖动平移，也可以用右键拖动平移。滚轮缩放。</p>
  <h2>装调与读数</h2><p>单击目镜打开视场，拖动上端黑色调节环调清叉丝，转动下环校正叉丝角度。转动镜筒旁的小黑轮，由低向高调清条纹。带黑柄的银色大鼓轮控制镜筒横移。拖动半反镜调角度，左右拖动底座正面黑色旋钮，观察杂散光和对比度。单击电源箱正面红色开关控制钠光灯。拖动桌面样品到物镜下方，或单击拿起，再单击载物台放下。单击已安放的样品打开位置微调窗口。整理时把样品拖回前方桌面。牛顿环通过微移样品对中，劈尖通过调节两端夹座螺钉校正。读数可在鼓轮窗口或数据表录入，按回车确认。鼓轮每格 0.01 mm。下拖退至首个测点外，上拖同向进给。在鼓轮读数窗口中按住 Shift 快转，滚轮微调。进入测量前可在数据表写观察记录。未通过核对的读数保留在本机，点击重新逼近可保留先前测点。</p>
  <h2>窗口操作</h2><p>拖动标题栏移动窗口，拖动右下角调整大小。用底部任务栏找回已收起的窗口。选择「视图 → 恢复底部排列」可回到当前步骤的默认布局。</p>
  <h2>讲义与练习参数</h2>
  <p>操作次序依据物小智实验讲义。<a href="https://jxzy.ustc.edu.cn/jxzy/teacher/jiangyi/file/2021/3/18150101.pdf#page=10" target="_blank" rel="noopener noreferrer">中国科大《读数显微镜》</a>说明调焦、横移和标尺读法。<a href="https://sose.uestc.edu.cn/__local/D/7E/E0/33E34B9078A0C1AE973D01EE78D_0490AB07_B6BFD.pdf?e=.pdf#page=37" target="_blank" rel="noopener noreferrer">电子科技大学实验七</a>说明由低向高调焦、越过起点和同向测量。<a href="https://www.phylab.sdu.edu.cn/syszl/jcwl/jichushiyan3-guangxue.pdf#page=48" target="_blank" rel="noopener noreferrer">山东大学光学实验讲义</a>说明半反镜、环心与劈尖夹座的调整。</p>
  <p>本练习按 0.01 mm 记录。测点级次、分组、退回位置和焦程为仿真设置。实际操作应以本校讲义和实物刻度为准。</p>`
wm.create('help','操作说明',guideText,{width:460,height:360})
const intro=$('#optics-entry'),enter=$('#enter-laboratory')
const application=$('#application')
$('#admission-title').textContent=c.title
$('#measurement-heading').textContent=w?'校正条纹并测量间隔':'沿直径测量暗环'
$('#measurement-note').textContent=w
  ?'使横叉丝与暗纹平行。每组记录起点和终点的位置及暗纹间隔数，再测交棱和薄片的位置。'
  :'使叉丝对准环心。左侧从第 12 级测到第 5 级，跨过中心后，右侧从第 5 级测到第 12 级。'
function showInstructions(review){
  intro.dataset.mode=review?'review':'admission'
  if(!review)application.classList.add('reading-intro')
  intro.showModal()
  $('.admission-reading').scrollTop=0
}
$('.admission-close').onclick=()=>intro.close()
intro.oncancel=e=>{if(!entered)e.preventDefault()}
function startDesk(){
  entered=true
  application.classList.remove('lab-starting','reading-intro')
  for(const el of application.querySelectorAll('.menubar,.work-area,.window-taskbar'))el.inert=false
  if(intro.open)intro.close()
  last=performance.now()
  save()
}
enter.onclick=()=>{
  if(!scene)return
  s.introRead=true
  startDesk()
}
$('#hide-tools').onclick=()=>wm.minimizeAll()
$('#current-work').onclick=()=>s.step===7?showResult():open([1,5].includes(s.step)?'sheet':s.step===4?'drum':'tips')
const menus=[...document.querySelectorAll('.menu')]
function closeMenus(except){
  for(const m of menus)if(m!==except)m.open=false
}
document.addEventListener('click',e=>closeMenus(e.target.closest('summary')?.parentElement))
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')closeMenus()
  if(e.key==='F1'){e.preventDefault();open('help')}
})
document.addEventListener('fullscreenchange',()=>{
  $('#fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement))
  $('#fullscreen-label').textContent=document.fullscreenElement?'退出全屏':'全屏'
})
const scoreDialog=$('#score-dialog')
const endPrompt=createSessionConfirmation($('#application'),()=>{
  if(s.step===7)return
  tick()
  s.endedAtStep=s.step===6&&!action()&&!scene?.isCarrying()?7:s.step
  s.finished=true
  s.step=7
  render()
  layout()
  submit()
})
function finish(){
  if(s.step===7)return showResult()
  document.querySelectorAll('.menu[open]').forEach(menu=>menu.open=false)
  if(!online)$('#end-confirm-description').textContent='请确认实验数据已记录完整、正确。确认后结束本次练习并保存在本机。'
  endPrompt.show()
}
function submission(){
  const {memo,raw,draft,cells,payload,saved,introRead,...graded}=s
  return {...graded,...worksheet(w,s)}
}
function showResult(){
  const r=s.saved
  const score=$('#score-value')
  score.textContent=r?r.totalScore:'—'
  $('#score-status').textContent=r?(r.passed?'已通过':'未通过'):s.payload?'等待平台确认':'待提交'
  $('#score-status').dataset.pass=r?String(r.passed):''
  $('#score-meta').textContent=`${c.title}　·　${formatTime(s.durationSeconds)}　·　${worksheet(w,s).readings.filter(Number.isFinite).length} 个读数`
  const feedback=[]
  if(r){
    if(r.correct?.includes(false))feedback.push('请复习自测第 '+r.correct.flatMap((ok,i)=>ok?[]:[i+1]).join('、')+' 题。')
    if(r.measured===false)feedback.push('尚未完成有效的单向测量，请核对装调和表格读数。')
    else if(r.restored===false)feedback.push('本次未完成仪器复原。')
    else if(!r.passed)feedback.push('请检查计算公式、平均值和单位，计算正确且总分达到 80 分才通过。')
    if(!feedback.length)feedback.push(w?'五组测量完整，薄片厚度计算正确。':'左右暗环读数完整，曲率半径计算正确。')
    feedback.push(online?'本次成绩已同步。':'本机练习，不计入平台成绩。')
  }
  $('#score-note').textContent=r?feedback.join(' '):s.payload?'正在提交，本机已保留记录。若未同步，请重试。':'请核对记录并提交评分。'
  $('#score-report').textContent=report(w,r||gradePractice(w,submission())).join('\n')
  $('#score-report').hidden=true
  $('#preview').textContent='预习报告'
  $('#preview').setAttribute('aria-expanded','false')
  $('#submit').hidden=!!r
  $('#submit').textContent=s.payload?'重试同步':'提交实验记录'
  $('#enter').hidden=!online
  $('#restart').hidden=!r
  $('#download').hidden=true
  if(!scoreDialog.open)scoreDialog.showModal()
}
$('#preview').onclick=()=>{
  const panel=$('#score-report')
  panel.hidden=!panel.hidden
  $('#download').hidden=panel.hidden
  $('#preview').setAttribute('aria-expanded',String(!panel.hidden))
  $('#preview').textContent=panel.hidden?'预习报告':'收起报告'
}
$('#score-close').onclick=()=>scoreDialog.close()


const body=id=>wm.windows.get(id).body
const open=id=>wm.open(id)
const notify=text=>{$('#hint').textContent=text;$('#hint').style.color=''}
function inspect(id){
  if(id==='position'){
    if(!s.mounted)return
    if(s.step===4){notify('测量期间样品已固定，请使用测微鼓轮横移。');return}
    if(![0,2,3].includes(s.step))return
    open('optic')
    pairWindows()
  }
  open(id)
  refresh()
}
function putDown({mounted,parking}){
  if(!enabled('mounted'))return
  s.mounted=mounted
  if(parking)s.parking=parking
  if(s.step===6)s.clean=false
  wm.close('position')
  render()
  notify(mounted?'样品已放稳。单击样品可微调位置。':'样品已放回桌面。')
}
function shiftSample(x,y){
  if(!s.mounted||![0,2,3].includes(s.step))return
  const clamp=(v,max)=>Math.max(-max,Math.min(max,Math.round(v*100)/100))
  s.offsetX=clamp(x,w?3.5:1.8)
  if(w)s.offsetY=clamp(y,2)
  else s.align=clamp(y,1.8)
  render()
}
const pad=$('#sample-pad')
let grabbing
pad.onpointerdown=e=>{
  if(e.button!==0||e.target.closest('button'))return
  const scale=scene?.grabSample(e)
  if(!scale)return
  pad.focus({preventScroll:true})
  pad.setPointerCapture(e.pointerId)
  grabbing={scale,x:e.clientX,y:e.clientY,a:s.offsetX,b:w?s.offsetY:s.align}
}
pad.onpointermove=e=>{
  if(!grabbing||!pad.hasPointerCapture(e.pointerId))return
  const {x,y,a,b,scale}=grabbing
  shiftSample(a+(e.clientX-x)*scale,b+(e.clientY-y)*scale)
}
pad.onlostpointercapture=()=>grabbing=null
const arrows={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}
function nudge(dir,coarse){
  const [dx,dy]=arrows[dir],step=coarse?.1:.01
  shiftSample(s.offsetX+dx*step,(w?s.offsetY:s.align)+dy*step)
}
pad.onkeydown=e=>{
  const k=e.key.replace('Arrow','').toLowerCase()
  if(!arrows[k])return
  e.preventDefault();e.stopPropagation()
  nudge(k,e.shiftKey)
}
function readControls(){
  const dx=s.offsetX,dy=w?s.offsetY:s.align
  const sign=x=>(x>0?'+':'')+x.toFixed(2)
  $('#sample-xy').textContent=`横向 ${sign(dx)}　纵向 ${sign(dy)} mm`
  $('#sample-tilt').textContent=s.align+'°'
  $('#angle-value').textContent=s.crossAngle+'°'
  $('#sight-value').textContent=Math.abs(s.sight)<=1?'清晰':'模糊'
  for(const b of document.querySelectorAll('[data-opt]'))b.disabled=!enabled(b.dataset.opt)
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.shift)nudge(b.dataset.shift,e.shiftKey)
  if(b.dataset.opt)operate(b.dataset.opt,Number(b.dataset.by))
  if(b.id==='pick-sample'){
    wm.close('position')
    scene.view(-1)
    scene.lift()
  }
  if(b.id==='accept-position'){wm.close('position');refresh()}
})
$('#layer').addEventListener('windowvisibilitychange',e=>{
  if(['position','optic'].includes(e.detail.id))refresh()
})

function pairWindows(){
  const W=$('#layer').clientWidth,H=$('#layer').clientHeight
  if(W>=620)return
  const ph=Math.min(w?407:372,Math.max(190,H-195)),pw=Math.min(W-10,305)
  wm.setRect(wm.windows.get('position').el,{left:(W-pw)/2,top:H-ph-4,width:pw,height:ph})
  wm.setRect(wm.windows.get('optic').el,{left:5,top:4,width:Math.min(226,W-10),height:Math.min(269,H-ph-13)})
}
function arrange(reset=false){
  const W=$('#layer').clientWidth,H=$('#layer').clientHeight, narrow=W<840
  const bottom=Math.min(226,Math.max(170,Math.round(H*.29))),h=H-bottom-18
  const rowWidth=Math.min(1280,W-24), edge=(W-rowWidth)/2
  const left=rowWidth<1000?230:280,right=rowWidth<1000?262:330
  $('#scene').dataset.reserve=H-h
  function rect(id,x,y,width,height){
    const item=wm.windows.get(id)
    item.restoreRect=null
    wm.setRect(item.el,{left:x,top:y,width,height})
  }
  for(const [id,x,width] of [['instruments',edge,left],['tips',edge+left+12,rowWidth-left-right-24],['steps',edge+rowWidth-right,right]]){
    rect(id,narrow?5:x,h+5,narrow?W-10:width,bottom)
    if(reset){
      open(id)
      if(narrow&&id!=='tips')wm.minimize(id)
    }
  }
  rect('help',(W-490)/2,(H-390)/2,490,390)
  const panelW=Math.min(W-12,Math.max(310,Math.min(385,W*.288)))
  rect('position',6,6,panelW,Math.min(w?407:372,H-12))
  const reading=s.step===4, lens=Math.max(180,Math.min(W*.36,h-163,400))
  const dw=Math.max(335,Math.min(W*.39,495)),dh=Math.min(h-12,Math.round(dw*.324)+173)
  const sheetW=Math.min(608,W-16)
  rect('sheet',(W-sheetW)/2,9,sheetW,Math.min(H-20,660))
  rect('optic',W-lens-15,122,lens,lens+38)
  rect('record',8,9,reading?Math.min(W*.315,w?460:388):Math.min(W-16,510),Math.min(h-18,w?346:409))
  rect('drum',W*.51-dw/2,h-dh-6,dw,dh)
  if(reading&&!narrow){
    const tw=Math.min(W*.321,w?460:402)
    const drumWidth=Math.min(W*.374,535,Math.max(319,h*1.07))
    const drumHeight=Math.min(h-10,Math.ceil(drumWidth*.27)+141)
    const available=W-tw-drumWidth-50
    const diameter=Math.min(available,h-92,380)
    rect('record',W-tw-10,9,tw,Math.min(h-14,516))
    rect('drum',10,h-drumHeight-4,drumWidth,drumHeight)
    rect('optic',drumWidth+20+(available-diameter)/2,Math.max(55,(h-diameter-32)/2),diameter,diameter+32)
  }
  document.body.classList.toggle('measuring',reading)
  if(narrow){
    const d=Math.min(W-8,420)
    rect('optic',W-Math.min(211,W*.48)-6,119,Math.min(211,W*.48),Math.min(211,W*.48)+33)
    rect('record',4,4,W-8,Math.min(395,H-8))
    rect('drum',(W-d)/2,Math.max(5,H-(d*.324+190)),d,d*.324+184)
  }
}
function layout(){
  if(workspace.mode!=='expanded'||!wm.isOpen('scene'))workspace.expand()
  arrange(true)
  for(const id of ['optic','position','drum','record','sheet'])wm.close(id)
  if([2,3,4].includes(s.step))open('optic')
  if(s.step===4){
    if(innerWidth>=840)open('record')
    open('drum')
  }
  if([1,5].includes(s.step))open('sheet')
}
window.addEventListener('resize',()=>{
  if(workspace.mode!=='expanded')return
  arrange(true)
  if(wm.isOpen('position'))inspect('position')
})
document.querySelector('button[data-layout=expanded]').addEventListener('click',()=>{
  layout()
  scene?.view([3,4].includes(s.step)?-4:-1)
})
$('#restore').onclick=()=>{layout();scene?.view(s.step===3||s.step===4?-4:-1)}
$('#fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
$('h1').textContent=(w?'空气劈尖干涉测厚':'牛顿环法测曲率半径')+' · 物小智'
document.title=c.title
if(online)$('.application-actions a').hidden=true
function warn(t){
  $('#hint').style.color=''
  $('#hint').textContent=t
  if($('#table-error'))$('#table-error').textContent=t
  if($('#error'))$('#error').textContent=t
  if($('#sheet-error'))$('#sheet-error').textContent=t
}
function button(text,id,active=false){
  return `<button id="${id}" class="${active?'primary':''}">${text}</button>`
}
const continuous=new Set(['crossAngle','sight','focus','align','mirror','drum'])
const limits={crossAngle:[-30,30,1],mirror:[33,57,1],sight:[-6,6,1],focus:[8,16,.5],align:w?[-10,10,.5]:[-.6,.6,.01]}
function aligned(){
  const centered=w?Math.abs(s.offsetY)<.006:Math.abs(s.offsetX)<.006&&Math.abs(s.align)<=.02
  return centered&&Math.abs(s.crossAngle)<=1&&Math.abs(s.align)<=(w?.5:.02)&&(w||s.step!==3||Math.abs(s.x-25)<=.02)
}
function lit(){
  return s.mounted&&s.folded&&s.power&&Math.abs(s.mirror-45)<=1
}
function adjusted(){
  return lit()&&Math.abs(s.sight)<=1&&Math.abs(s.focus-12)<=.5&&aligned()
}
function action(){
  if(s.step===2)return !lit()
  if(s.step===3)return !adjusted()
  if(s.step===6)return s.power||s.mounted||!s.clean
  return false
}
function enabled(k){
  if(!k)return false
  if(s.step===0)return k!=='clean'
  if(s.step===6)return ['power','mounted','clean'].includes(k)
  if(s.step===4)return (continuous.has(k)&&k!=='align')||k==='folded'
  if(s.step!==2&&s.step!==3)return false
  return k!=='clean'
}
function operate(k,amount){
  if(!enabled(k))return
  if(k==='drum'){
    if(s.step===4)return turn(amount)
    s.x=Math.max(w?5:22,Math.min(w?23:28,(Math.round(s.x*100)+amount)/100))
    render();return
  }
  if(k==='focus'&&[2,3].includes(s.step)){
    if(!lit())return warn('请先检查照明和样品。')
    if(Math.abs(s.sight)>1)return warn('十字叉丝仍模糊，请先调清叉丝。')
  }
  if(k==='folded'){
    const angle=s.baseTilt??(s.folded?0:36)
    s.baseTilt=amount==null?(s.folded?36:0):Math.max(0,Math.min(36,angle-amount*3))
    s.folded=s.baseTilt===0
    if(s.step===4){save();refresh();guide();return}
    render()
    return
  }
  if(continuous.has(k)){
    const [min,max,step]=limits[k]
    s[k]=Number(Math.max(min,Math.min(max,s[k]+step*amount)).toFixed(2))
  }else if(k==='clean'){
    if(s.power||s.mounted)return warn('请先关闭钠光灯，再收回样品。')
    s.clean=true
  }else{
    s[k]=!s[k]
    if(s.step===6)s.clean=false
  }
  if(s.step===4){save();refresh();guide();warn('');return}
  render()
}
function pick(i,manual=false){
  if(!scene)return
  if(i===4&&!manual)inspect('optic')
  if(i===2&&!manual&&s.mounted&&[2,3].includes(s.step))inspect('position')
  if(!s.step){
    if(!manual)scene.view(i)
    if(!s.seen.includes(i))s.seen.push(i)
    part=i
    render()
  }else{
    scene.view(i)
    const hint=$('#hint')
    hint.textContent=c.parts[i].slice(1).join(' · ')
    hint.style.color='var(--brand-700)'
  }
}
let repaint=false
function refresh(){
  if(repaint)return
  repaint=true
  requestAnimationFrame(()=>{
    repaint=false
    scene?.update(s)
    readControls()
    if(wm.isOpen('optic'))field($('#optic'),scene?.isCarrying()?{...s,mounted:false}:s,w,wm.isOpen('position'))
    if(wm.isOpen('drum'))drawDrum($('#drum'),s.x)
  })
}
function readingInputs(inTable){
  const i=s.readings.length
  const fields=inTable?'table-':''
  return `<div class="row manual">
    <label>mm <input aria-label="${inTable?'表格':'鼓轮'}位置读数 mm" id="${fields}entry" data-measure="entry" placeholder="主尺＋鼓轮" type="number" step=".01" min="0" inputmode="decimal"></label>
    ${w&&i%4===1?`<label>n′ <input aria-label="暗纹间隔数" id="${fields}count" data-measure="count" type="number" min="1" step="1"></label>`:''}
    ${button('记录',inTable?'table-record':'record',true)}</div>`
}
function showTable(){
  const i=s.readings.length
  const active=s.step===4&&goals[i]
  const scroll=$('#table .record-content')?.scrollTop??0
  $('#table').innerHTML='<div class="record-content">'+dataTable(w,s)+
    (active?`<div class="capture"><strong>${goals[i].label}</strong>${readingInputs(true)}<div class="error" role="status" id="table-error"></div></div>`:'')+
    `<small>已填写 <span id="filled"></span> / ${goals.length} 个位置　·　λ = 589.3 nm</small>
     <div class="actions">${active?button('查看鼓轮','show-drum'):''}${active&&i?button('重测上一点','undo'):''}</div>
     <div id="receipt" role="status"></div>
     <details id="notes"><summary>观察记录与待复核数据（${s.raw.length}）</summary>
       <textarea id="memo" rows="2" maxlength="1500" placeholder="记录观察到的现象、操作或读数，自动保存到本机"></textarea>
       <small>观察记录和待复核数据可导出，不计入成绩。</small>
       <div id="raw-log"></div>
     </details><p>${c.formula}</p></div>
     <div class="record-submit">${button('导出 CSV','csv')}<button id="submit-record">${s.step===7?'查看成绩':'提交实验记录'}</button></div>`
  $('#table .record-content').scrollTop=scroll
  $('#memo').value=s.memo
  $('#memo').readOnly=s.step===7
  for(const input of document.querySelectorAll('#table [data-cell]')){
    const key=input.dataset.cell, j=Number(key.slice(1))
    input.value=s.cells[key]??(key[0]==='x'?s.readings[j]?.toFixed(2):s.counts[j])??''
  }
  if(active)for(const input of document.querySelectorAll('[data-measure]')){
    const k=input.dataset.measure
    input.value=s.cells[currentField(k)]??s.draft[k]??''
  }
  syncSheet()
  historyView()
}
function historyView(){
  $('#notes summary').textContent='观察记录与待复核数据（'+s.raw.length+'）'
  $('#raw-log').replaceChildren()
  for(const r of s.raw.slice(-12).reverse()){
    const item=document.createElement('p')
    item.textContent=`${r.time} · ${r.name} · ${r.entry} mm${r.count?' · n′='+r.count:''} · ${r.reason}`
    $('#raw-log').append(item)
  }
}
function currentField(k){
  const i=s.readings.length
  return k==='entry'?'x'+i:w&&i%4===1?'n'+Math.floor(i/4):null
}
function syncSheet(){
  const {readings,counts}=worksheet(w,s)
  for(const el of document.querySelectorAll('#table [data-pair]')){
    const [a,b]=el.dataset.pair.split(',').map(i=>readings[i])
    el.textContent=a==null||b==null?'—':(b-a).toFixed(2)
  }
  $('#filled').textContent=readings.filter(Number.isFinite).length
  if($('#sheet pre'))$('#sheet pre').textContent=analysis(w,readings,counts).lines.join('\n')
}
document.addEventListener('input',e=>{
  if(s.step===7)return
  const el=e.target
  if(el.id==='memo'){s.memo=el.value;save();return}
  if(!el.dataset.cell&&!el.dataset.measure)return
  const k=el.dataset.measure||(el.dataset.cell.startsWith('x')?'entry':'count')
  const key=el.dataset.cell||currentField(k)
  if(!key)return
  const valid=k==='count'?/^\d{0,5}$/:/^-?\d{0,5}(?:\.\d{0,4})?$/
  if(!valid.test(el.value)){
    el.value=s.cells[key]??''
    return
  }
  s.cells[key]=el.value
  const cell=$('[data-cell="'+key+'"]')
  if(cell&&cell!==el)cell.value=el.value
  if(key===currentField(k)){
    s.draft[k]=el.value
    for(const field of document.querySelectorAll('[data-measure="'+k+'"]'))if(field!==el)field.value=el.value
  }
  syncSheet()
  warn('')
  save()
})
function exportTable(){
  const lines=Array.from($('#table table').rows,row=>Array.from(row.cells,cell=>cell.querySelector('input')?.value??cell.textContent).join(','))
  const quote=value=>'"'+String(value).replace(/^([=+@\-\t\r])/,"'$1").replaceAll('"','""')+'"'
  lines.push('','操作用时,测点,待复核读数 mm,间隔数,说明')
  for(const r of s.raw)lines.push([r.time,r.name,r.entry,r.count,r.reason].map(quote).join(','))
  if(s.step===4&&s.draft.entry)lines.push(['',goals[s.readings.length].label,s.draft.entry,s.draft.count||'','未确认'].map(quote).join(','))
  lines.push('观察记录,'+quote(s.memo))
  download(c.title+'-原始读数-mm.csv',lines.join('\r\n'),'text/csv')
}

function download(name,text,type='text/plain'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:type+';charset=utf-8'}))
  a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function render(){
  save()
  const n=s.readings.length
  const list=body('instruments')
  const scroll=list.scrollTop
  list.innerHTML='<div class="instrument-list">'+c.parts.map((p,i)=>`<button data-part="${i}" title="${p[1]}" aria-pressed="${i===part&&s.step===0}" class="${s.seen.includes(i)?'seen':''}">${illustration(i,w)}<span>${p[1]}</span></button>`).join('')+'</div>'
  list.scrollTop=scroll
  const steps=body('steps')
  const displayedStep=s.endedAtStep??(s.step===6&&!action()?7:s.step)
  steps.innerHTML='<ol>'+c.steps.map((t,i)=>`<li class="${s.step<7&&displayedStep===i?'current':displayedStep>i?'done':''}"><span class="step-mark">${displayedStep>i?'✓':i+1}</span><span class="step-name">${t}</span><span class="step-state">${s.step<7&&displayedStep===i?'进行中':displayedStep>i?'已完成':'未完成'}</span></li>`).join('')+'</ol>'
  steps.querySelector('.current')?.scrollIntoView({block:'nearest'})
  let title=c.steps[s.step]||'实验结束',tip='',buttons=button('下一步','next',true),sheet=''
  $('#sheet').innerHTML=''
  $('#readout').innerHTML='<small>进入测量步骤后，先退过起点，再沿同一方向测量。</small>'
  switch(s.step){
    case 0:
      title=`${part<0?'认识仪器':c.parts[part][1]}　${s.seen.length} / 8`
      tip=part<0?'可直接拖动仪器试用，或点左侧名称查看近景。试用状态将在自测前复原。':c.parts[part][2]
      buttons=button('开始预习自测','next',true)
      break
    case 1:
      tip='完成四道题，确认后开始装调光路。'
      buttons=button('打开自测','show-sheet',true)
      sheet=`<h2>预习自测</h2><p>${c.formula}</p>${w?'相邻同类条纹的膜厚差为 λ / 2。L 为交棱到薄片的距离。':'竖叉丝与暗环相切，沿直径测得 D。偏心会测到弦长。'}`+
        c.quiz.map(([q,...opts],i)=>`<h3>${i+1}. ${q}</h3>${opts.map((v,j)=>`<label><input type="radio" name="q${i}" value="${j}" ${s.answers[i]===j?'checked':''}> ${v}</label>`).join('')}`).join('')
      break
    case 2:
      title='光路装调　'+(lit()?'光路已就绪':'检查照明与成像')
      tip=`样品${s.mounted?'在位':'未安放'} · 底镜${s.folded?'已收起':'倾角 '+(s.baseTilt??36)+'°'} · 钠灯${s.power?'亮':'灭'} · 半反镜 ${s.mirror}°。调整至视场明亮均匀。`
      break
    case 3:
      title=adjusted()?'成像已校正':'调节成像与叉丝'
      tip=lit()&&Math.abs(s.crossAngle)>1?'叉丝方向尚未校正。':lit()&&(w?Math.abs(s.offsetY):Math.abs(s.offsetX))>=.006?'请在位置微调窗口对齐样品中心，保持测量方向的偏移为 0.00 mm。':lit()?`叉丝${Math.abs(s.sight)<=1?'清晰':'模糊'} · 条纹${Math.abs(s.focus-12)<=.5?'清晰':'模糊'} · ${w?'横叉丝与条纹':'暗斑与叉丝'}${aligned()?(w?'平行':'重合'):(w?'未平行':'未重合')}。`:'光路尚未就绪，请检查样品、照明和反射方向。'
      break
    case 6:
      buttons=button('结束实验','finish',true)+button('实验记录','show-record')
      tip=action()?`光源${s.power?'开':'关'} · 样品${s.mounted?'在位':'已收回'}。断电并收回样品后，单击载物台完成整理。`:'已完成仪器复原。确认结束后提交实验记录并查看分数。'
      break
    case 4:
      title=(w?'第 '+(Math.floor(n/4)+1)+' 组':'第 '+(n+1)+' / 16 次')+' · '+goals[n].label
      tip=w?`第 ${8+3*Math.floor(n/4)} 至 ${18+4*Math.floor(n/4)} 级暗纹，起点不计入间隔数。再测交棱和薄片。`:'竖叉丝对准暗环中心线。左侧 12 → 5 级，跨过中心后右侧 5 → 12 级。'
      buttons=button('查看鼓轮','show-drum')+button('重新逼近','rewind')+button('数据表','show-record')
      $('#readout').innerHTML=`<div class="row"><strong>${goals[n].label}</strong><span id="guide-distance"></span></div>
        ${readingInputs(false)}<div class="error" id="error"></div><small>下拖退回，上拖正转，滚轮微调，Shift 快转。</small>`
      guide()
      break
    case 5:
      tip='根据原始读数计算各组结果，填写平均值和误差分析。'
      buttons=button('计算与分析','show-sheet',true)
      sheet=`<h2>${c.steps[5]}</h2><p>${c.formula}　λ = 589.3 nm</p><pre></pre>
        <label>各组平均值（${c.unit}），保留两位小数 <input type="number" step=".01" id="value"></label>
        <label>误差分析<textarea maxlength="800" id="note" placeholder="说明至少一个误差来源及改进方法"></textarea></label>`
      break
    case 7:
      tip=s.saved?'本次成绩 '+s.saved.totalScore+' 分 · '+(s.saved.passed?'已通过':'未通过'):'操作计时已结束，请确认成绩同步状态。'
      buttons=button('查看成绩','result',true)
      break
  }
  $('#message').textContent=s.step===4?'下拖退回 · 上拖正转 · ↑↓ 微调 · Shift + ↑↓ 快转':[2,3].includes(s.step)?'拖动部件调节 · 滚轮微调 · 空白处旋转':'左键拖动旋转 · 右键平移 · 滚轮缩放'
  $('#guide').innerHTML=`<h2>${title}</h2><p>${tip}</p>`
  $('#buttons').innerHTML=buttons+button('完整操作说明','help-action')
  if(sheet){
    $('#sheet').innerHTML=sheet+'<div id="sheet-error" class="error"></div><div class="actions">'+button(s.step===1?'确认答案并装调':'完成计算','next',true)+'</div>'
    if(s.step===5){
      $('#note').value=s.note
      $('#value').value=s.value??''
    }
  }
  warn('')
  showTable()
  refresh()
}
function guide(){
  const target=goals[s.readings.length]
  if(!target||!$('#guide-distance'))return
  if(!adjusted()){$('#guide-distance').textContent='请校正视场';return}
  if(s.backing){
    $('#guide-distance').textContent=s.x<=leadIn()?'已退足，向上正转':'下拖退至 '+leadIn().toFixed(2)+' mm 或更低'
    return
  }
  const d=target.x-s.x
  $('#guide-distance').textContent=d<-.015?'越过目标，请重新逼近':d>.5?'继续正转':d>.015?'接近目标 · 微调':'已对准，请读数'
}
function next(){
  if(!scene)return warn('请等待仪器加载完成')
  if(scene.isCarrying())return notify('请先放下样品，或按 Esc 取消拿取。')
  if(!s.step&&s.seen.length<8)return warn('请先观察所有仪器部件')
  if(s.step===1&&c.quiz.some((q,i)=>!Number.isInteger(s.answers[i])))return warn('请完成四道预习题')
  if(action()&&s.step!==4)return warn(s.step===3?'请核对叉丝、条纹的清晰度及对中情况。':'请先完成当前操作')
  if(s.step===0){
    const defaults=initial()
    for(const k of ['mounted','folded','power','mirror','sight','focus','align','x','offsetX','offsetY','crossAngle'])s[k]=defaults[k]
    delete s.baseTilt
    delete s.parking
  }
  if(s.step===2)s.setup=true
  if(s.step===5&&(!(s.value>0)||s.value>100000||s.note.trim().length<4))return warn('请检查计算结果，并填写误差分析。')
  tick()
  if(s.step===6)s.finished=true
  s.step++
  if(s.step===4)s.backing=true
  render()
  layout()

  body('sheet').scrollTop=0
}
function logRaw(i,entry,count,reason){
  s.raw.push({time:formatTime(s.durationSeconds),name:goals[i].label,entry,count:count||'',reason})
}
function record(){
  if(s.step!==4)return
  const i=s.readings.length,g=goals[i]
  const text=$('#entry').value,reading=Number(text), count=$('#count')?.value
  if(!text||!Number.isFinite(reading))return warn('请输入主尺与鼓轮相加后的读数，单位 mm。')
  function review(reason){
    logRaw(i,text,count,reason)
    historyView()
    save()
    warn((noStore?'暂存于本页，请导出。':'已留存待复核。')+reason)
  }
  if(s.backing)return review('请先退至测点外，再同向逼近。')
  if(!adjusted())return review('请恢复清晰且已校正的视场。')
  if(Math.abs(g.x-s.x)>.015)return review(s.x>g.x?'已越过测点，请点「重新逼近」。':'叉丝未对准本次测点，请继续正转。')
  if(Math.abs(reading-s.x)>.00001)return review('请核对主尺整毫米数和鼓轮分度。')
  if(w&&i%4===1){
    const n=Number(count)
    if(n!==10+Math.floor(i/4))return review('请核对暗纹间隔数，起点不计入。')
    s.counts.push(n)
  }
  s.cells['x'+i]=reading.toFixed(2)
  if(w&&i%4===1)s.cells['n'+Math.floor(i/4)]=count
  s.readings.push(reading)
  s.draft={}
  if(i+1===goals.length)return next()
  if(w&&i%2===1)s.backing=true
  render()
  const receipt=g.label+'　'+reading.toFixed(2)+' mm 已记录'
  $('#receipt').textContent=receipt
  $('#hint').textContent=receipt
}
function reapproach(undo){
  if(s.step!==4)return
  if(undo&&s.readings.length){
    const old=s.readings.pop(),i=s.readings.length
    const count=w&&i%4===1?s.counts.pop():''
    logRaw(i,old.toFixed(2),count,'已选择重测')
    delete s.cells['x'+i]
    if(count)delete s.cells['n'+Math.floor(i/4)]
    s.draft={}
  }
  s.backing=true
  render()
}
function leadIn(){
  const i=s.readings.length
  if(w&&i%2===0)return i%4===0?6:4.5
  return i?Number((s.readings[i-1]-.1).toFixed(2)):22
}
function turn(ticks){
  if(s.step!==4||!ticks)return
  if(s.backing){
    if(ticks>0&&s.x>leadIn())return warn('需先反向退过测量起点。')
    if(ticks>0)s.backing=false
  }else if(ticks<0)return warn('测量中保持单向转动。越过测点可选「重新逼近」。')
  s.x=Math.max(w?4:21,Math.min(w?24:29,(Math.round(s.x*100)+ticks)/100))
  $('#receipt').textContent=''
  warn('')
  guide()
  save()
  refresh()
}
const drum=$('#drum')
let hold
drum.onpointerdown=e=>{
  if(s.step!==4||e.button!==0)return
  drum.setPointerCapture(e.pointerId)
  hold={x:e.clientX,y:e.clientY,last:0}
}
drum.onpointermove=e=>{
  if(!hold||!drum.hasPointerCapture(e.pointerId))return
  const delta=Math.trunc((hold.y-e.clientY+e.clientX-hold.x)/4)
  if(delta!==hold.last){
    turn((delta-hold.last)*(e.shiftKey?10:1))
    hold.last=delta
  }
}
drum.onlostpointercapture=()=>hold=null
drum.addEventListener('wheel',e=>{
  if(s.step!==4)return
  e.preventDefault()
  turn(-Math.sign(e.deltaY)*(e.shiftKey?10:1))
},{passive:false})
document.addEventListener('keydown',e=>{
  if(s.step!==4||e.isComposing)return
  if(e.target.matches('textarea,[data-cell]'))return
  if(e.target.matches('input')){
    if(e.key==='Enter'){e.preventDefault();record()}
    return
  }
  if(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(e.key)){
    e.preventDefault()
    turn((['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*(e.shiftKey?10:1))
  }
})
$('#sheet').oninput=e=>{
  const el=e.target
  if(el.type==='radio')s.answers[Number(el.name.slice(1))]=Number(el.value)
  if(el.id==='value')s.value=Number(el.value)
  if(el.id==='note')s.note=el.value
  warn('')
  save()
}

function submit(){
  if(s.step!==7||s.saved)return
  if(online&&localStorage.getItem('wxz_userId')!==owner)return warn('登录账号已变化，请刷新平台后重新进入。')
  if(!online){
    s.saved=gradePractice(w,submission())
    render()
    return showResult()
  }
  // The v4 service also accepts older clients that supply a powered-off
  // accessory flag. Keep that flag only at the legacy wire boundary.
  const graded=submission()
  s.payload??={...graded,ccd:false,version:4,experiment,revision:Date.now()}
  save()
  showResult()
  message('wxz-simulation-result',s.payload)
  warn('正在等待平台确认，请保留本机记录。')
}
window.addEventListener('message',e=>{
  if(!online||e.origin!==location.origin||e.source!==parent)return
  if(e.data?.type==='wxz-request-simulation-result'&&s.payload&&!s.saved)submit()
  if(e.data?.type==='wxz-optics-saved'&&e.data.experiment===experiment&&s.payload&&e.data.result?.revision===s.payload.revision){
    s.saved=e.data.result
    delete s.payload
    render()
    showResult()
  }
})
document.addEventListener('click',e=>{
  const element=e.target.closest('button')||e.target
  const id=element.id,data=element.dataset
  if(data.part!=null){
    pick(Number(data.part))
    if(innerWidth<840&&!wm.isOpen('position')&&data.part!=='4')open('tips')
  }
  if(e.target.closest('[data-stop]')||['finish','submit-record','result'].includes(id))return finish()
  if(data.view!=null){
    if(!wm.isOpen('scene'))workspace.expand()
    if(s.step===4&&Number(data.view)!==-4){
      for(const id of ['record','drum','optic'])wm.minimize(id)
    }
    scene?.view(Number(data.view))
  }
  if(data.open==='rules')return showInstructions(true)
  if(data.open||id.startsWith('show-')){
    open(data.open||id.slice(5))
    refresh()
  }
  if(data.task)refresh()
  if(data.task==='tips'||data.task==='instruments')body(data.task).scrollTop=0
  if(id==='help-action')open('help')
  if(id==='next')next()
  if(id==='record'||id==='table-record')record()
  if(id==='csv')exportTable()
  if(id==='rewind'||id==='undo')reapproach(id==='undo')
  if(id==='submit')submit()
  if(id==='enter')message('wxz-enter-lab')
  if(id==='restart'&&s.saved&&confirm(online?'已提交的成绩会保留，确定重新开始实验？':'重新开始将替换本机练习记录，请先下载需要保留的报告。')){
    scoreDialog.close()
    s=initial();s.introRead=true;last=performance.now();part=-1;scene?.view();render();layout()
  }
  if(id==='download')download(c.title+'-仿真预习报告.txt',report(w,s.saved||gradePractice(w,submission())).join('\r\n'))
})
// Older drafts predate introRead. Never put a returning student through entry again.
const resume=s.introRead||s.step>0||s.elapsed>0||s.seen.length>0||Object.keys(s.cells).length>0||!!s.memo
for(const el of application.querySelectorAll('.menubar,.work-area,.window-taskbar'))el.inert=true
layout()
render()
if(s.step===7)showResult()
else if(!resume)showInstructions(false)
createScene($('#scene'),w,c.parts,pick,{operate,enabled,continuous,inspect,notify,putDown,refresh}).then(api=>{
  scene=api
  scene.update(s)
  // Let the canvas resize and paint before uncovering it and starting the clock.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    $('#loading').hidden=true
    if(resume)startDesk()
    else{
      $('#entry-read-state').textContent='实验室与仪器已就绪'
      enter.disabled=false
    }
    refresh()
  }))
}).catch(e=>{
  console.error(e)
  if(intro.open)intro.close()
  application.classList.remove('reading-intro')
  $('.work-area').inert=false
  $('#load-status').textContent='三维模型未加载，请检查网络与浏览器 WebGL 支持后重试。'
  $('#reload-lab').hidden=false
})
