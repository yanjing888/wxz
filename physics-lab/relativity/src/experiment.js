import {createSessionConfirmation} from './session-confirmation.js';
import {restartAttempt,hasEntryAcknowledgement} from './session-lifecycle.js';
import {createLaboratoryEntry} from './laboratory-entry.js';
import {CS_FEATURES} from './gamma-spectrum.js';
import {gammaFlow,GAMMA_INSTRUCTIONS} from './gamma-flow.js';
import {RELATIVITY_PREPARATION,RELATIVITY_OPTIONAL,RELATIVITY_DISCUSSION} from './relativity-course.js';
import {createScenePreparation,preparationHint} from './scene-preparation.js';
import {preparationStage,preparationDone,requireCompletedPreparation} from './preparation.js';
import {createDosePanel,readingGuide} from './dose-panel.js';
import {doseRegistered,isDoseOn} from './dosimetry.js';
import {Lab} from './lab-state.js';
import {sum,THICKNESS,relEnergy,pcMeV} from './physics.js';
import {createOperationNotice} from './operation-notice.js';
import {gammaRecords} from './gamma-records.js';
import {populateMaterialSheet} from './material-sheet.js';
import {BETA_ENDPOINT} from './instrument-config.js';
import {createScene,partLabel} from './scene.js';
import {drawSpectrum,drawComputerScreen,spectrumContext,drawAnalysis,margin,spectrumLayout} from './charts.js';
import {WindowManager} from './window-manager.js';
import {createWorkspace} from './workspace.js';
import {createBottomPanels} from './bottom-panels.js';
import {stepCompletion} from './step-progress.js';
import {makePanels} from './panels.js';
import {EXPERIMENTS,currentStep,instrumentSVG} from './curriculum.js';

const $=id=>document.getElementById(id),kind=(document.querySelector('meta[name=physics-experiment]')?.content||new URLSearchParams(location.search).get('experiment'))==='relativity'?'relativity':'gamma',course=EXPERIMENTS[kind];
const channel=window.wxzPhysicsLabChannel;
const storageKey=`wuxiaozhi-lab-${kind}-20261208`;
const fmt=(v,n=3)=>Number.isFinite(v)?v.toFixed(n):'—';
const sourceName={CS:'137Cs',CO:'60Co',BETA:'β',NA:'22Na',BG:'本底'};
$('experiment-title').textContent=course.name+' · 物小智';document.title=course.name+' · 物小智物理实验室';
function syncWorkspaceBounds(){const app=$('application'),header=document.querySelector('.application-title'),taskbar=document.querySelector('.window-taskbar');app.style.setProperty('--workspace-top',header.offsetHeight+'px');app.style.setProperty('--workspace-bottom',taskbar.offsetHeight+'px');}
syncWorkspaceBounds();const boundsObserver=new ResizeObserver(syncWorkspaceBounds);for(const e of document.querySelectorAll('.application-title,.menubar,.window-taskbar'))boundsObserver.observe(e);
const wm=new WindowManager($('window-layer'),{storageKey:storageKey+'-windows-independent',taskbar:$('window-tasks')});makePanels(wm,kind);$('menu-paper-view').hidden=kind!=='gamma';
// Move the existing contents into the same window system as records and monitor.
const floatingPanels=[['instruments','实验仪器','.instrument-panel',230,180],['tips','实验提示','.tips-panel',Math.min(550,Math.max(300,wm.layer.clientWidth-522)),180],['steps','实验步骤','.steps-panel',260,180]];
let panelLeft=8;
for(const [id,title,selector,width,height]of floatingPanels){const panel=document.querySelector(selector);panel.querySelector('header').remove();const content=document.createElement('div');content.className='floating-'+id;while(panel.firstChild)content.append(panel.firstChild);const entry=wm.create(id,title,content,{pinned:true,width,height,left:panelLeft,top:Math.max(0,$('window-layer').clientHeight-height-8),minWidth:id==='instruments'?180:220,minHeight:130});entry.el.classList.add('utility-window');wm.open(id);if(innerWidth<900&&(wm.layout[id]?.minimized||(!wm.layout[id]&&id==='steps')||(!wm.layout[id]&&innerWidth<600&&id==='tips')))wm.minimize(id);panelLeft+=width+8;}
$('bottom-dock').remove();
const bottomPanels=createBottomPanels(wm);$('restore-bottom-panels').onclick=()=>{bottomPanels.restore();document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);};
const compactBar=matchMedia('(max-width:1060px)'),switcher=$('task-switcher');
function syncTaskSwitcher(){
 if(compactBar.matches)switcher.setAttribute('popover','auto');
 else switcher.removeAttribute('popover');
}
compactBar.addEventListener('change',syncTaskSwitcher);
syncTaskSwitcher();
switcher.addEventListener('click',event=>{
 if(event.target.closest('.window-task')&&switcher.hasAttribute('popover'))switcher.hidePopover();
});
const taskList=$('window-tasks');
taskList.addEventListener('wheel',event=>{
 if(event.ctrlKey||event.deltaX||!event.deltaY||taskList.scrollWidth<=taskList.clientWidth)return;
 event.preventDefault();
 taskList.scrollLeft+=event.deltaY*(event.deltaMode===WheelEvent.DOM_DELTA_LINE?16:1);
},{passive:false});
const workspace=createWorkspace(wm,{viewport:$('viewport'),clock:document.querySelector('.session-clock'),onRecord:()=>open('record')});
$('minimize-all').onclick=()=>{wm.minimizeAll();document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);};
let lab,scene=null,preparation=null,entrance=null,dirty=false,noticeUntil=0,roiDraft=false,recordSignature='',selectedStep=null;
const operationNotice=createOperationNotice($('application'),id=>{if(id==='cover'){open('setup');$('cover-toggle').focus();return;}if(['ppe','cabinet','source'].includes(id)||(id==='dose'&&!isDoseOn(lab.s))){visit(id);return;}if(id==='thickness')selectThickness(lab.s.material,Math.max(0,lab.s.plates.length-1));open(id);});
function message(text,error=false,severity='',destination){
 if(error){
  if(!operationNotice.show(text,severity,destination))return;
 }else if(operationNotice.critical)return;
 $('message').textContent=text;
 $('message').style.color=error?'#922d20':'';
 noticeUntil=performance.now()+5000;
}
let saved=channel?.state;
if(!channel)try{saved=JSON.parse(localStorage.getItem(storageKey)||'null');}catch{message('本机记录无法读取，已开始新练习。',true);}
try{lab=new Lab(kind,saved);}catch(e){if(channel){channel.fail(e.message);throw e;}lab=new Lab(kind);message(e.message,true);}
lab.s.sessionSeconds??=0;
const renderDose=createDosePanel(wm,lab,{open,act,endSession,visit,resetHV:()=>safe(()=>{noticeUntil=0;lab.change('hv',0);})});
function safe(fn){if(entrance&&!entrance.inside){entrance.prompt();return false;}try{return fn();}catch(e){message(e.message,true,e.severity,e.destination);render();return false;}}
function act(action,arg){
 if(action==='start'&&kind==='relativity'&&lab.s.source==='BETA'&&!preparationStage(lab.s)&&!lab.s.dose?.endedAt&&lab.s.sourceOpen&&relEnergy(pcMeV(lab.s.B,lab.s.x,lab.s.x0))>BETA_ENDPOINT){
  open('setup');$('simulation-position').focus();message('当前位置超出 β 谱的能量范围。请向左移动探测器或选择测量点。',true,'critical','setup');return;
 }
 return safe(()=>{lab.act(action,arg);
 if(action==='dose-start')message('剂量仪已开机');
 if(action==='dose-off')message('剂量仪已关机，累计值已保留。');
 if(action==='dose-on')message(lab.s.dose.endedAt?'剂量仪已开机，已保留结束值。':'剂量仪已开机，继续累计剂量。');
 if(action==='computer'){if(!lab.s.computerOn)wm.close('monitor');}if(action==='check-safety'){operationNotice.close();message('接线检查已完成');}if(action==='record')message('本次测量已记入实验数据表格。');
 if(action==='dose-record')message('累计剂量已登记。');
 if(['stop','pump','power','cover','dose-read'].includes(action))noticeUntil=0;
 if(action==='dose-resume')message('监测已恢复，结束时请重新登记。');
 });
}
function open(id){if(entrance&&!entrance.inside){entrance.prompt();return;}if(id==='scale'&&kind!=='relativity')return;wm.open(id);if(id==='analysis'){lab.s.analysisViewed=true;lab.log('view-analysis');dirty=true;}render();}
document.querySelectorAll('button[data-window],button[data-open]').forEach(button=>button.onclick=()=>{open(button.dataset.window||button.dataset.open);document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);});
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{scene?.view(button.dataset.view);document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);});
// Quick positions use the same rail and checks as a mouse drag.
const simulationPoints=[16,17,19,21,23,24.5,26];
const pointControls=[];
if(kind==='relativity'){
 function pointSelector(id){
  const label=document.createElement('label'),select=document.createElement('select');
  label.append(id==='scale-position'?'测量位置 (cm)':'探测器位置 x (cm)',select);select.id=id;
  const current=new Option();current.disabled=true;select.add(current);
  for(const x of simulationPoints)select.add(new Option(x.toFixed(2),String(x)));
  select.onchange=()=>safe(()=>lab.change('x',Number(select.value)));
  pointControls.push(select);
  return label;
 }
 $('lecture-field').before(pointSelector('simulation-position'));
 $('rail-operation-pending').replaceWith(pointSelector('scale-position'));
 $('monitor-context').before(pointSelector('monitor-position'));
 const pump=document.createElement('button');
 pump.type='button';pump.id='simulation-pump';pump.dataset.action='pump';
 document.querySelector('[data-action=vacuum]').before(pump);
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menu'))document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);});
document.querySelectorAll('[data-action]').forEach(button=>button.onclick=()=>{act(button.dataset.action);});
document.querySelectorAll('[data-feature]').forEach(button=>button.onclick=()=>{roiDraft=false;act('locate-feature',button.dataset.feature);});
$('read-feature').onclick=()=>{if(lab.s.activeFeature)act('feature',lab.s.activeFeature);};
const numeric=['hv','coarse','fine','duration','speed','x0','B','slit'];
for(const id of [...numeric,'source','method','correction'])$(id).addEventListener('change',()=>safe(()=>lab.change(id,numeric.includes(id)?Number($(id).value):$(id).value)));
// Capture edits even if the textarea is still focused when a checkpoint runs.
let discussionEdited=false;
function commitDiscussion(){
 if(!discussionEdited)return;
 const text=$('discussion').value;
 if(text!==lab.s.discussion)safe(()=>lab.change('discussion',text));
 discussionEdited=lab.s.discussion!==text;
}
$('discussion').addEventListener('input',()=>{discussionEdited=true;dirty=true;});
$('discussion').addEventListener('change',commitDiscussion);
window.addEventListener('pagehide',commitDiscussion);
if(channel){
 window.addEventListener('message',event=>{
  if(event.source===parent&&event.origin===location.origin&&event.data?.type==='wxz-physics-lab-flush')commitDiscussion();
 });
}
$('gamma-material').onchange=()=>safe(()=>{lab.change('material',$('gamma-material').value);selectThickness(lab.s.material);$('plot-material').value=lab.s.material;});
function visit(key){
 // Restore access to the model when the request comes from a floating panel.
 for(const {id,pinned} of wm.windows.values()){
   if(id!=='scene'&&!pinned&&wm.isOpen(id))wm.minimize(id);
 }
 preparation?.visit(key);
}
$('locate-source').onclick=()=>visit('source');
$('lecture-field').onclick=()=>safe(()=>{lab.importData({source:`讲义p6均匀场教学算例：B=${lab.s.B}T沿轨迹恒定；非实测分布`,uniformLecture:true,fieldSamples:Array.from({length:33},(_,i)=>[Math.PI*i/32,lab.s.B])});message('已配置理想均匀场算例（非实测）。请重新采谱，分别保存平均场与等效场记录。');});
let sheetZoom=1,materialParameters=null;
populateMaterialSheet($('material-sheet-content')).then(data=>{materialParameters=data;}).catch(e=>message(e.message,true));
$('sheet-export').onclick=()=>{if(!materialParameters)return;const rows=[['材料','片号','长L/mm','宽W/mm','面积S/mm²','质量M/g','计算厚度D/mm','实测厚度D/mm','原表累计X/mm'],...materialParameters.rows.map(r=>[r.material,r.plate,r.length??'',r.width??'',r.area??'',r.mass??'',r.calculated??'',r.measured??'',r.cumulativeOriginal??''])];download('新样品几何参数.csv','\ufeff'+rows.map(row=>row.join(',')).join('\r\n'),'text/csv;charset=utf-8');};
function zoomSheet(value){sheetZoom=Math.max(1,Math.min(4,value));$('material-sheet-content').style.setProperty('--sheet-font-size',`${Math.round(13*sheetZoom)}px`);$('material-sheet-content').style.setProperty('--sheet-scale',String(sheetZoom));$('sheet-zoom-level').textContent=`${Math.round(sheetZoom*100)}%`;}
$('sheet-zoom-in').onclick=()=>zoomSheet(sheetZoom+.25);$('sheet-zoom-out').onclick=()=>zoomSheet(sheetZoom-.25);$('sheet-fit').onclick=()=>zoomSheet(1);
$('plot-material').value=lab.s.material;
$('plot-material').onchange=()=>renderAnalysis();
for(const id of ['roi-lo','roi-hi'])for(const type of ['input','change'])$(id).addEventListener(type,()=>{roiDraft=true;});
$('apply-roi').onclick=()=>safe(()=>{lab.act('roi',[Number($('roi-lo').value),Number($('roi-hi').value)]);roiDraft=false;render();});
$('smooth').onchange=()=>safe(()=>lab.change('smooth',$('smooth').checked));$('add-calibration').onclick=()=>act('calpoint',Number($('known-energy').value));
$('record-current').onclick=()=>act('record');$('monitor-save').hidden=kind!=='gamma';$('monitor-save').onclick=()=>runGammaFlow();$('save-resolution').onclick=()=>act('resolution');$('import-open').onclick=()=>open('import');
$('apply-import').onclick=()=>safe(()=>{lab.importData(JSON.parse($('import-text').value));message('教师数据已导入。重新采集后用于动量处理。');});
$('import-file').onchange=async()=>{try{const file=$('import-file').files[0];if(file){if(file.size>2_000_000)throw Error('数据文件应小于2MB');$('import-text').value=await file.text();}}catch(e){message(e.message,true);}};
const endConfirmation=createSessionConfirmation($('application'),()=>{
 commitDiscussion();
 scene?.cancelCarry();if(!safe(()=>{lab.endSession();return true;}))return;dirty=true;
 if(channel){
   dirty=false;
   channel.submit();
   message('实验已结束，正在提交本次记录…');
   render();
   return;
 }
 const saved=persist();$('session-end-save').textContent=saved?'已保存至本机':'保存失败，请先导出记录';
 message('本次实验已结束，采集与计时已停止。记录已保留，后续操作需重新开始实验。');open('session-end');render();
});
function endSession(){
 if(entrance&&!entrance.inside)return;
 if(lab.s.sessionEnded){open('session-end');return;}
 document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);
 if(!safe(()=>{requireCompletedPreparation(lab.s);return true;}))return;
 if(!doseRegistered(lab.s)){
  const [target,reason]=lab.s.dose?.endedAt?[]:readingGuide(lab.s);
  if(target==='source'||target==='cover'){
   message('安全警告：'+reason,true,'critical',target);
   return;
  }
  open('dose');
  message(reason||(lab.s.dose?.endedAt?'请核对并登记结束累计剂量。':'请在剂量仪窗口读取并登记结束累计剂量。'));
  return;
 }
 commitDiscussion();
 if(!channel){
  const remaining=lab.checklist().filter(c=>!c.optional&&!c.done).length;
  $('end-confirm-description').textContent='结束累计剂量 '+lab.s.dose.recordedUSv.toFixed(2)+' μSv。'+(lab.s.records.length?'':'本次未保存任何测量记录。')+(remaining?'还有 '+remaining+' 项必做内容未完成。':'必做项已完成。')+'确认后结束本次练习并保存在本机。';
 }
 endConfirmation.show();
}
$('restart-session').onclick=()=>{
 try{restartAttempt(localStorage,storageKey,lab.s,()=>new Lab(kind).s);dirty=false;location.reload();}
 catch(e){message('无法保存本次实验备份，未重新开始。请先导出记录，再重试。',true);}
};
$('end-export').onclick=()=>$('json-export').click();
$('end-session').onclick=endSession;$('clock-stop').onclick=endSession;
document.addEventListener('fullscreenchange',()=>{$('fullscreen-label').textContent=document.fullscreenElement?'退出全屏':'全屏';$('fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement));});
$('fullscreen').onclick=()=>safe(async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await $('application').requestFullscreen();});
window.addEventListener('keydown',e=>{if(e.key==='F1'){e.preventDefault();open('help');}});

function download(filename,text,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
$('json-export').onclick=()=>download(course.name+'-实验记录.json',JSON.stringify(lab.result(),null,2),'application/json');
$('csv-export').onclick=()=>{
 const columns=kind==='gamma'?['material','plateCount','singleThickness','thickness','time','peakCount','net','rate','sigmaRate','lnRatio']:['ch','method','correction','fieldModel','fieldDataSource','x','x0','B','R','pc','dPc','ek','dEk','e0','dE0','em','dEm','es','dEs','time'];
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';download(course.name+'-测量表.csv','\ufeff'+[columns,...lab.s.records.map(r=>columns.map(k=>recordValue(r,k)))].map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
};
function selectThickness(material,index=0){$('thickness-material').value=material;const list=THICKNESS[material];$('thickness-index').replaceChildren(...list.map((_,i)=>{const o=document.createElement('option');o.value=i;o.textContent=`第${i+1}片`;return o;}));$('thickness-index').value=Math.min(index,list.length-1);$('thickness-input').value='';renderThickness();}
function renderThickness(){if(kind!=='gamma')return;const material=$('thickness-material').value,index=Number($('thickness-index').value||0),reading=lab.s.thicknessReadings[`${material}_${index}`];$('sample-thickness-label').textContent=`${material} 第${index+1}片 · 标示 ${THICKNESS[material][index].toFixed(2)} mm`;$('sample-thickness-origin').textContent=material==='Fe'?'钢块为扩展示例：厚度取参数表实测列；衰减按纯铁近似，非实测钢材结果。':material==='Cu'?'来源：讲义p30铜片示例；教学配置。':'教学样品标示值；真实实验应逐片测厚。';$('thickness-registration').textContent=reading?`已登记 ${reading.value.toFixed(2)} mm · ${Object.keys(lab.s.thicknessReadings).length}/34`:'未登记';$('register-thickness').disabled=lab.s.running||lab.s.sessionEnded;}
$('thickness-material').onchange=()=>selectThickness($('thickness-material').value);
$('thickness-index').onchange=()=>{$('thickness-input').value='';renderThickness();};
$('register-thickness').onclick=()=>safe(()=>{lab.act('thickness',{material:$('thickness-material').value,index:Number($('thickness-index').value),value:Number($('thickness-input').value)});message('本片厚度已登记。采集后可记录本次测量。');operationNotice.close();});
selectThickness('Al');
function fillHelp(){const items=[['定位','点击底部定位栏中的区域名可切换视角，定位不计作实验操作。'],['穿戴','逐件点击防护用品穿戴。右键点击对应柜格可脱下，触屏可长按。'],['剂量仪','红色电源键控制开关机。点击屏幕或记录表可查看读数，也可在窗口内开关机。关机保留累计值。整理仪器后，读取并登记结束累计剂量（μSv）。'],['取源','穿戴齐全并开启监测，再打开源柜、取出虚拟源并关门。'],['源位','右侧 γ 定标器用于 Cs、Co 定标，左侧用于 β 测量。停采并打开透明罩后，点击台面源或对应源位装入，点击已装入的源取出。'],['调位','停采、开罩并装源后，左右拖动探测器。点击探测器或钢尺可查看放大刻度。'],['安全','发现异常立即停止操作并报告教师。真实实验须按学校规程在教师指导下进行。'],['观察','左键拖动旋转，Shift＋左键拖动平移，滚轮缩放'],['部件','点击开关；按住旋钮拖动，Shift细调'],['吸收片','先戴手套并拿起镊子，夹取顶片放到托盘；Esc取消'],['能谱','在曲线上拖出选区，平滑后读取峰位'],['窗口','拖动标题栏移动，右下角缩放；底部入口重新打开']];const dl=document.createElement('dl');dl.className='operation-help';for(const [label,text]of items.filter(([label])=>kind==='gamma'||label!=='吸收片')){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=text;dl.append(dt,dd);}$('help-content').replaceChildren(dl);}
fillHelp();
if(kind==='gamma'){
 const guide=document.createElement('article');guide.id='gamma-experiment-guide';guide.className='lecture-guide';
 for(const [i,text]of GAMMA_INSTRUCTIONS.entries()){const section=document.createElement('section');section.id='gamma-guide-'+i;const h=document.createElement('h3');h.textContent=(i+1)+'. '+course.steps[i][0];const p=document.createElement('p');p.textContent=text;section.append(h,p);guide.append(section);}const final=document.createElement('p');final.textContent='放入吸收片只改变测量条件，不会自动生成记录。每个厚度都要重新采谱、框选全能峰并点击记录。表格里的“峰值I”采用净全能峰面积，时间不同用净计数率比较。';guide.append(final);$('help-content').append(guide);
 const actions=document.createElement('div');actions.className='gamma-flow-actions';const next=document.createElement('button');next.id='gamma-next-action';next.type='button';next.onclick=()=>runGammaFlow();const detail=document.createElement('button');detail.id='gamma-guide-action';detail.type='button';detail.textContent='完整操作说明';detail.onclick=()=>{const i=selectedStep??currentStep(lab);open('help');requestAnimationFrame(()=>document.getElementById('gamma-guide-'+i).scrollIntoView({block:'start'}));};actions.append(next,detail);$('experiment-tip').after(actions);
}
function runGammaFlow(){const action=gammaFlow(lab).action;
 if(['power','computer'].includes(action)){wm.closeAll();wm.open('tips');scene?.focus(action);return;}
 if(action==='samples'){wm.closeAll();wm.open('tips');scene?.view('samples');return;}
 if(action==='source-position'){visit('source');return;}
 if(action==='power-off'){if(lab.s.power)act('power');return;}
 if(action==='thickness'){const missing=lab.s.plates.find(p=>!lab.s.thicknessReadings[`${p.material}_${p.index}`]);if(missing)selectThickness(missing.material,missing.index);open('thickness');return;}
 if(action==='start'){act('start');open('monitor');return;}
 if(action==='save'){const n=lab.s.records.length;act('record');if(lab.s.records.length>n)open('record');return;}
 if(action==='features'){open('monitor');return;}

 open(action);
}
if(kind==='relativity'){
 const guide=document.createElement('article');guide.id='relativity-lecture-guide';guide.className='lecture-guide';
 const paragraph=(parent,text)=>{const p=document.createElement('p');p.textContent=text;parent.append(p);};
 const heading=(parent,text)=>{const h=document.createElement('h3');h.textContent=text;parent.append(h);};
 heading(guide,'实验目的与实验前准备');paragraph(guide,course.purpose);paragraph(guide,RELATIVITY_PREPARATION);
 course.requirements.forEach((r,i)=>{const section=document.createElement('section');section.id='lecture-step-'+i;heading(section,(i+1)+'. '+r.title);paragraph(section,r.operate);paragraph(section,'记录：'+r.record);paragraph(section,'完成要求：'+r.result);guide.append(section);});
 heading(guide,'实验要求');const tasks=document.createElement('ol');for(const text of RELATIVITY_DISCUSSION){const li=document.createElement('li');li.textContent=text;tasks.append(li);}guide.append(tasks);
 heading(guide,'进一步研究（选做）');const optional=document.createElement('ol');for(const text of RELATIVITY_OPTIONAL){const li=document.createElement('li');li.textContent=text;optional.append(li);}guide.append(optional);paragraph(guide,'选做课题仅供设计与讨论：当前未实现移走真空盒后的空气输运和单能β材料吸收测量，不计入必做完成度。');
 $('help-content').append(guide);
 const details=document.createElement('button');details.id='lecture-step-details';details.type='button';details.textContent='本步操作说明';details.onclick=()=>{const i=selectedStep??currentStep(lab);open('help');requestAnimationFrame(()=>document.getElementById('lecture-step-'+i).scrollIntoView({block:'start'}));};$('experiment-tip').after(details);
 const next=document.createElement('button');next.id='step-action';next.type='button';
 next.onclick=()=>{
   const target=next.dataset.target;
   selectedStep=null;
   if(target==='end')endSession();
   else if(['ppe','meter','cabinet','source'].includes(target))visit(target==='meter'?'dose':target);
   else open(target);
 };
 details.before(next);
 const prompts=document.createElement('ol');prompts.className='lecture-discussion-prompts';for(const text of RELATIVITY_DISCUSSION){const li=document.createElement('li');li.textContent=text;prompts.append(li);}document.querySelector('.record-discussion textarea').before(prompts);
 $('discussion').placeholder='填写讨论';

 $('independent-plot').addEventListener('change',()=>safe(()=>lab.change('independentPlotConfirmed',$('independent-plot').checked)));
}

const instruments=kind==='gamma'?[['computer','采集电脑','overview','scope'],['mca','多道谱仪','panel'],['probe','闪烁探头','detector','inspect_probe'],['samples','吸收片/镊子','samples']]:[['dose','剂量仪','dose','dose'],['computer','采集电脑','overview','scope'],['stage','磁谱仪','spectrometer'],['pump','真空泵','pump'],['relativityProbe','探测器','probe','probe']];
for(const [icon,label,view,windowRole]of instruments){const b=document.createElement('button');b.type='button';b.innerHTML=instrumentSVG(icon)+'<span></span>';b.querySelector('span').textContent=label;b.title='单击定位仪器；双击可查看操作窗口';b.onclick=()=>{if(icon==='dose'){if(lab.s.dose)open('dose');else visit('dose');return;}if(icon==='computer'){if(!lab.s.computerOn)scene?.focus('computer');else open('monitor');}else scene?.view(view);};b.ondblclick=()=>icon==='dose'?open('dose'):icon==='computer'?(lab.s.computerOn?open('monitor'):scene?.focus('computer')):windowRole?onPart(windowRole):open('help');if(icon==='computer'){b.querySelector('span').textContent='打开电脑主机';b.title='定位到机箱前面的 POWER 电源键；点击模型按钮开机';b.dataset.computerEntry='true';}$('instrument-list').append(b);}
for(const [i,[title]]of course.steps.entries()){const li=document.createElement('li');const mark=document.createElement('span');mark.className='step-mark';mark.textContent=i+1;const name=document.createElement('span');name.className='step-name';name.textContent=title.replace(/^[一二三四五六]、/,'');const state=document.createElement('span');state.className='step-state';li.append(mark,name,state);li.tabIndex=0;li.onclick=()=>{selectedStep=i;renderTips();};li.onkeydown=e=>{if(e.key==='Enter')li.click();};$('procedure-list').append(li);}
function renderTips(){
 const completed=stepCompletion(lab),current=completed.findIndex(done=>!done);
 const active=selectedStep??currentStep(lab,completed),requirement=course.requirements[active];
 $('tip-records').textContent='本步记录：'+requirement.record;
 $('tip-results').textContent='本步结果：'+requirement.result;
 $('tip-title').textContent=course.steps[active][0];
 $('tip-title').title=requirement.reference;
 $('experiment-tip').textContent=requirement.tip;
 const s=lab.s;
 const stage=preparationDone(s)?null:preparationStage(s);
 const meterOff=s.dose&&!isDoseOn(s)&&!s.dose.endedAt;
 if(active===0&&!s.sessionEnded){
   $('experiment-tip').textContent=stage?preparationHint(s)+(s.safetyChecked?'。接线已检查。':'。也可先在“仪器设置”检查接线。'):
    s.safetyChecked?'穿戴、监测、取源和接线检查已完成。':'穿戴、监测与取源已完成。请在“仪器设置”中检查接线。';
 }
 if(meterOff&&active<3&&!s.sessionEnded&&s.csTaken){
   $('experiment-tip').textContent='剂量仪已关机。再次装源前，请按红色电源键开机。';
 }
 const [target,label]=meterOff&&active<3&&s.csTaken?['meter','定位剂量仪']:[
   ({ppe:['ppe','定位穿戴区'],dose:['meter','定位剂量仪'],cabinet:['cabinet','定位放射源柜']})[stage]||['setup','检查接线'],
   !s.power||!s.hv||!s.safetyChecked||s.source==='BG'?['setup','仪器设置']:
    s.sourceOpen?['monitor','采集定标谱']:['source','定位源位'],
   s.sourceOpen?(s.source==='BETA'?['monitor','采集 β 谱']:['source','定位源位']):
    s.source==='BETA'&&s.pump&&s.vacuumAssumption?['source','定位源位']:['setup','准备 β 测量'],
   ['record','查看记录'],['analysis','绘图与拟合'],
   doseRegistered(s)?['end','结束实验']:s.sourceOpen?['source','定位源位']:s.power||s.pump?['setup','整理仪器']:['dose','登记累计剂量']
 ][active];
 $('step-action').textContent=label;
 $('step-action').dataset.target=target;
 $('step-action').hidden=!!s.sessionEnded;
 [...$('procedure-list').children].forEach((li,i)=>{const status=completed[i]?'done':i===current?'current':'pending';li.dataset.state=status;li.classList.toggle('current',status==='current');li.classList.toggle('done',status==='done');li.classList.toggle('selected',i===active);li.querySelector('.step-mark').textContent=completed[i]?'✓':String(i+1);li.querySelector('.step-state').textContent={done:'已完成',current:'进行中',pending:'未完成'}[status];if(status==='current')li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');});}
function onPart(role){if(role?.startsWith('lab_door')){entrance?.showRules();return;}if(entrance&&!entrance.inside){entrance.prompt();return;}
 if(preparation?.interact(role))return;
 if(role==='lecture_board'){scene.focus('lecture_board');return;}
 if(role==='computer')act('computer');else if(role==='scope'){if(lab.s.computerOn)open('monitor');else message('请先点击电脑主机电源开机。');}else if(role==='power_terminal')open('setup');
 else if(['scale','screw','probe'].includes(role)){open('scale');scene?.focus('probe');}
 else if(role==='gauge')open('record');
 else if(role==='power'&&kind==='relativity')open('setup');
 else if(role==='inspect_probe'){open('probe-info');}
 else if(role==='material_sheet'){open('material-sheet');}
 else if(['tray','inspect_tray','remove'].includes(role))message('用镊子夹取托盘最上片，拖回原片组。');
 else if(role?.startsWith('link_')){const link=role.match(/HV|SIG|PRE/)[0];message(`${{HV:'高压',SIG:'信号',PRE:'低压'}[link]}连接：${lab.s.links[link]?'已就位':'未连接'}。`);}
 else if(role==='cover')act('cover');
 else if(['power','pump'].includes(role))act(role);
 else if(role==='hv_readout')message(`教学高压：${lab.s.hv} V`);
 else if(role)message(partLabel(role)||'可在“帮助”中查看此部件的说明。');
}
function paint(canvas,mini=false){
 if(mini){drawComputerScreen(canvas,lab.s,$('smooth').checked);return;}
 const r=canvas.getBoundingClientRect(),d=Math.max(2,window.devicePixelRatio||1);
 if(r.width&&r.height){const w=Math.round(r.width*d),h=Math.round(r.height*d);if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;}
 drawSpectrum(canvas,lab.s,false,$('smooth').checked);
}
let lastScenePaint=0;
function render(){
 preparation?.update();
 renderDose();
 $('discussion').readOnly=lab.s.running||lab.s.sessionEnded;
 if(!discussionEdited&&document.activeElement!==$('discussion'))$('discussion').value=lab.s.discussion;
 if(kind==='relativity'){
  const {running,sessionEnded,x,pump,source}=lab.s;
  for(const control of pointControls){
   const current=control.options[0],preset=simulationPoints.includes(x);
   if((!preset&&current.value!==String(x))||current.hidden!==preset){
    current.hidden=preset;
    current.value=preset?'':String(x);
    current.text=x.toFixed(2)+'（当前）';
   }
   control.value=String(x);
   control.disabled=running||sessionEnded;
  }
  $('monitor-position').parentElement.hidden=source!=='BETA';
  $('simulation-pump').disabled=running||sessionEnded;
  $('simulation-pump').textContent=pump?'关闭仿真泵':'开启仿真泵';
 }
 $('application').dataset.running=String(lab.s.running);$('smooth').checked=lab.s.smooth;renderThickness();
 const s=lab.s;if(kind==='gamma'){$('steel-reference-note').hidden=s.material!=='Fe';$('gamma-material').value=s.material;$('gamma-material').disabled=s.running||s.manipulating||s.plates.length>0||s.sessionEnded;}if(kind==='relativity'){$('independent-plot').checked=!!s.independentPlotConfirmed;$('independent-plot').disabled=s.running; }for(const id of [...numeric,'source','method','correction'])if(document.activeElement!==$(id))$(id).value=s[id];
 for(const id of [...numeric,'correction'])$(id).disabled=s.running||s.sessionEnded;
 document.querySelectorAll('[data-action="start"]').forEach(b=>b.disabled=s.running||s.sessionEnded);document.querySelectorAll('[data-action="stop"]').forEach(b=>b.disabled=!s.running);
 $('source').disabled=s.running||s.sessionEnded||s.sourceOpen;
 $('source').title=s.sourceOpen?'先在场景中取出虚拟源，再切换核素或本底。':'';
 for(const action of ['power','calfit','background'])document.querySelectorAll(`[data-action="${action}"]`).forEach(b=>b.disabled=s.running||(s.sessionEnded&&action==='power'));
 document.querySelectorAll('[data-action=clear]').forEach(b=>b.disabled=!!s.sessionEnded);document.querySelectorAll('[data-action=vacuum]').forEach(b=>b.disabled=s.running||s.sessionEnded);$('apply-import').disabled=!!s.sessionEnded;$('lecture-field').disabled=s.running||s.sessionEnded;$('field-source').textContent=s.fieldModel==='lecture-uniform'?'均匀场算例 · 非实测':s.dataSource?'已载入磁场数据':'未载入磁场数据';$('field-source').title=s.dataSource||'';
 $('cover-toggle').textContent=s.cover?'打开透明罩':'合上透明罩';
 $('cover-toggle').disabled=!!s.sessionEnded;
 $('check-safety').disabled=s.running||s.sessionEnded||!!s.dose?.endedAt;
 $('protection-readout').textContent=(s.cover?'透明罩已合上':'透明罩已打开')+' · '+(s.safetyChecked?'接线已检查':'待检查接线');
 const safetyLog=$('safety-events');if(safetyLog){const incidents=s.events.filter(e=>e.action==='safety-violation');safetyLog.hidden=!incidents.length;const summary=safetyLog.querySelector('summary');summary.textContent=`安全记录 · ${incidents.length}`;const list=safetyLog.querySelector('ul');if(list.childElementCount!==incidents.length){list.replaceChildren(...incidents.map(e=>{const li=document.createElement('li');li.textContent=new Date(e.time).toLocaleTimeString()+' · '+e.message;return li;}));}}
 $('record-current').disabled=s.running;$('monitor-save').disabled=s.running;$('add-calibration').disabled=s.running;
 $('terminal-power').textContent=s.power?'关闭教学主机':'开启教学主机';
 $('warm-readout').textContent=`定标点 ${s.calPoints.length} 个 · ${s.calibration?'已拟合':'未拟合'}`;
 $('vacuum-readout').textContent=s.pump?(s.vacuumAssumption?'已采用理想真空教学条件':'泵已开启 · 待确认真空条件'):'泵未开启';
 $('thickness-readout').textContent=`托盘：${s.plates.length}片 ${s.material}；累计厚度 ${fmt(sum(s.plates.map(p=>p.thickness)))} mm`;
 $('spectrum-state').textContent=`${sourceName[s.source]}　${s.running?'采集中':'停止'}　${fmt(s.elapsed,1)} / ${s.duration} s`;$('spectrum-total').textContent=`总计数 ${sum(s.counts).toLocaleString()}`;
 if(!roiDraft){$('roi-lo').value=s.roi[0];$('roi-hi').value=s.roi[1];}
 let analysis=null;try{analysis=lab.analysis();$('roi-summary').textContent=`峰位 ${fmt(analysis.centroid,2)} CH；半高宽 ${fmt(analysis.fwhm,2)} CH；净峰面积 ${fmt(analysis.net,0)}；净计数率 ${fmt(analysis.rate,2)} ± ${fmt(analysis.sigmaRate,2)} s⁻¹`;}catch(e){$('roi-summary').textContent=e.message;}
 if(kind==='gamma'&&s.activeFeature==='compton'&&s.elapsed>0)$('roi-summary').textContent=`康普顿边缘选区 ${s.roi[0]}–${s.roi[1]} CH。${s.features.compton?'已读取下降边缘：'+fmt(s.features.compton.channel,2)+' CH。':'点击“读取当前特征”估计下降边缘位置。'} 边缘不按谱峰计算半高宽或净峰面积。`;
 $('calibration-summary').textContent=s.calPoints.length?`定标点：${s.calPoints.map(p=>`${fmt(p.energy,3)} MeV / ${fmt(p.ch,2)} CH`).join('；')}。${s.calibration?` E = ${fmt(s.calibration.a,6)} + ${fmt(s.calibration.b,7)} CH；R²=${fmt(s.calibration.R2,6)}`:'尚未拟合。'}`:'';
 const activeFeature=CS_FEATURES[s.activeFeature];
 $('feature-explanation').hidden=kind!=='gamma';
 $('feature-explanation').textContent=activeFeature?`参考 ${(activeFeature.energy*1000).toFixed(1)} keV · ${activeFeature.description}${s.features[s.activeFeature]?` 已读取 ${fmt(s.features[s.activeFeature].channel,2)} CH。`:""}`:'四个特征属于同一张137Cs能谱。采集后点击名称定位选区，再读取；切换特征不会改变原始曲线。';
 $('read-feature').disabled=s.running||!s.activeFeature||s.elapsed<=0;
 document.querySelectorAll('[data-feature]').forEach(b=>{b.title=CS_FEATURES[b.dataset.feature]?.description||'';b.setAttribute('aria-pressed',String(b.dataset.feature===s.activeFeature));b.disabled=s.running||s.elapsed<=0;});
 $('feature-summary').textContent=Object.entries(s.features).map(([k,v])=>`${{photopeak:'全能峰',compton:'康普顿边缘',backscatter:'反散射峰',xray:'X射线峰'}[k]}：${fmt(v.channel,2)} CH${v.energy!=null?' / '+fmt(v.energy,4)+' MeV':''}`).join('；');const resolution=s.resolutionRecords?.at(-1);$('resolution-summary').textContent=resolution?`ΔCH=${fmt(resolution.fwhmCH,2)}；ΔE=${fmt(resolution.deltaEnergy,4)} MeV；R=${fmt(resolution.resolution*100,2)}%（已保存）`:'';$('save-resolution').disabled=s.running;
 const secs=Math.floor(s.sessionSeconds||0);$('session-time').textContent=[Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(v=>String(v).padStart(2,'0')).join(':');
 const submitButton=$('submit-record');
 if(submitButton)submitButton.textContent=s.sessionEnded?'查看结束结果':'提交实验记录';
 $('run-state').textContent=s.sessionEnded?'本次实验已结束':s.running?'正在采集':'实验进行中';$('clock-label').textContent=s.sessionEnded?'本次实验已结束':'实验已进行：';$('clock-stop').textContent=s.sessionEnded?'查看结束':'结束实验';$('end-session').textContent=s.sessionEnded?'查看结束结果':'结束实验';const required=lab.checklist().filter(c=>!c.optional);$('session-end-summary').textContent=`操作用时 ${$('session-time').textContent}，保留 ${s.records.length} 次测量记录。`+(doseRegistered(s)?'结束累计剂量 '+s.dose.recordedUSv.toFixed(2)+' μSv。':'');$('session-end-progress').textContent=`必做环节完成 ${required.filter(c=>c.done).length} / ${required.length}。${required.some(c=>!c.done)?'尚有环节未完成；本次已结束，重新开始后可再次练习。':'可查看记录并导出数据。'}`;
 if(!operationNotice.critical&&performance.now()>noticeUntil){
  $('message').style.color='';
  $('message').textContent=`${s.power?'主机开启':'主机关闭'}${kind==='relativity'?(s.pump?'　泵开启':'　泵关闭'):''}　${s.running?'采集':'停止'} ${fmt(s.elapsed,1)} s　教学仿真`;
 }
 const scale=$('scale-readout');
 if(scale.dataset.position!==s.x+'/'+s.x0){
  scale.dataset.position=s.x+'/'+s.x0;
  const dx=Math.abs(s.x-s.x0);
  scale.children[0].textContent='x = '+fmt(s.x,2)+' cm';
  scale.children[1].textContent='Δx = '+fmt(dx,2)+' cm';
  scale.children[2].textContent='R = '+fmt(dx/2,3)+' cm';
 }
 const metrics=kind==='gamma'?[['材料',s.material],['总厚度',fmt(sum(s.plates.map(p=>p.thickness)),2)+' mm'],['采集时间',fmt(s.elapsed,1)+' s'],['峰值 I',s.elapsed>0&&analysis?fmt(analysis.net,0):'—']]:[['位置 x',fmt(s.x,2)+' cm'],['半径 R',fmt(Math.abs(s.x-s.x0)/2,3)+' cm'],['采集时间',fmt(s.elapsed,1)+' s'],['峰位',s.elapsed>0&&analysis?fmt(analysis.centroid,2)+' CH':'—']];
 $('current-measurement').replaceChildren(...metrics.map(([label,value])=>{const metric=document.createElement('span'),name=document.createElement('small'),reading=document.createElement('strong');name.textContent=label;reading.textContent=value;metric.append(name,reading);return metric;}));

 const signature=s.records.map(r=>r.id).join('|')+'|'+s.method+'|'+s.correction+'|'+JSON.stringify(s.calPoints)+'|'+JSON.stringify(s.calibration);if(recordSignature!==signature){recordSignature=signature;renderRecords();}
 if(wm.isOpen('monitor'))paint($('spectrum'));if(wm.isOpen('scale'))scene?.requestRuler($('ruler-canvas'));if(wm.isOpen('analysis'))renderAnalysis();
 document.querySelectorAll('[data-computer-entry]').forEach(b=>{b.querySelector('span').textContent=s.computerOn?'采集软件':'电脑电源';});
 const context=$('monitor-context');if(context){const info=spectrumContext(s);context.textContent=kind==='gamma'?info.condition:info.title+' · '+info.condition;}const computerPower=$('computer-power');if(computerPower)computerPower.textContent=s.computerOn?'关闭电脑主机':'打开电脑主机';
 renderTips();const now=performance.now();if(scene){const repaint=now-lastScenePaint>100;scene.update(s,paint,repaint);if(repaint)lastScenePaint=now;}
}
function recordValue(r,key){if(key==='B')return r.config?.B;if(key==='x0')return r.x0??r.config?.x0;if(key==='ch')return r.ch??r.analysis?.centroid;if(key==='method')return{average:'平均场',equivalent:'等效场',trajectory:'径迹'}[r.method]||r.method;if(key==='fieldModel')return r.fieldModel==='lecture-uniform'?'讲义均匀场算例（非实测）':r.fieldDataSource||'平均场教学配置';if(key==='correction')return(r.correction||'formula')==='table'?'表3/4插值':'公式4.9/4.10';if(key==='plateCount')return r.plateCount??r.config?.plateCount;if(key==='singleThickness')return r.singleThickness??r.config?.thicknesses?.at(-1)??(r.thickness===0?0:null);if(key==='peakCount')return r.peakCount??r.analysis?.peakCount;if(key==='net')return r.net??r.analysis?.net;if(key==='lnRatio'){const baseline=lab.s.records.find(v=>v.material===r.material&&v.thickness===0);return baseline&&r.rate>0?Math.log(r.rate/baseline.rate):null;}return r[key];}
function calibrationRecord(){
 const s=lab.s,details=document.createElement('details');details.className='record-calibration';details.open=!s.calibration;const summary=document.createElement('summary');summary.textContent=s.calibration?`能量定标 · a=${fmt(s.calibration.a,5)} · b=${fmt(s.calibration.b,6)}`:'能量定标';details.append(summary);
 const table=document.createElement('table');table.className='record-table';const energies=[.184,.662,1.170,1.330];for(const [label,values,tag]of [['能量 / MeV',energies.map(e=>e.toFixed(3)),'th'],['道址 CH',energies.map(e=>fmt(s.calPoints.find(p=>p.energy===e)?.ch,2)),'td']]){const tr=document.createElement('tr');for(const text of [label,...values]){const cell=document.createElement(tag);cell.textContent=text;tr.append(cell);}table.append(tr);}details.append(table);return details;
}
function renderRecords(){
 if(kind==='gamma'){const rows=lab.s.records;$('record-table').replaceChildren(gammaRecords(rows,recordValue));$('record-count').textContent=`${rows.length} 条记录`;$('record-introduction').textContent='第五部分实验内容：一、读出137Cs谱特征；二、测量Al、Cu、Pb吸收系数。表格对应p30，增加材料类别，片厚须先核对登记。';return;}
 const rows=kind==='relativity'?lab.s.records.filter(r=>r.method===lab.s.method&&(r.correction||'formula')===lab.s.correction):lab.s.records,table=document.createElement('table');table.className='record-table';
 const labels=kind==='gamma'?[['材料','material'],['金属片数','plateCount'],['本次单片厚度 / mm','singleThickness'],['累计厚度 x / mm','thickness'],['采集时间 / s','time'],['峰顶单道计数','peakCount'],['净峰面积','net'],['净峰计数率 I / s⁻¹','rate'],['统计误差 / s⁻¹','sigmaRate'],['ln(I / I₀)','lnRatio']]:[['Ch','ch'],['处理方法','method'],['修正依据','correction'],['磁场数据来源','fieldModel'],['x / cm','x'],['x₀ / cm','x0'],['平均磁场 B / T','B'],['R / cm','R'],['pc / MeV','pc'],['Δpc / MeV','dPc'],['Ek / MeV','ek'],['ΔEk / MeV','dEk'],['E₀ / MeV','e0'],['ΔE₀ / MeV','dE0'],['Em / MeV','em'],['ΔEm / MeV','dEm'],['Es / MeV','es'],['ΔEs / MeV','dEs']];
 const header=document.createElement('tr');for(const t of ['测量次数',...rows.map((r,i)=>String(i+1))]){const th=document.createElement('th');th.textContent=t;header.append(th);}table.append(header);
 for(const [label,key]of labels){const tr=document.createElement('tr'),title=document.createElement('td');title.textContent=label;tr.append(title);for(const r of rows){const td=document.createElement('td');const value=recordValue(r,key);td.textContent=typeof value==='string'?value:fmt(value,['time','x','R','ch'].includes(key)?2:4);tr.append(td);}table.append(tr);}
 $('record-table').replaceChildren(calibrationRecord(),table);$('record-count').textContent=rows.length?`${rows.length} / ${lab.s.records.length} 条记录${rows.some(r=>r.statisticsWarning)?' · 统计量不足':''}`:'暂无记录';
 const count=method=>new Set(lab.s.records.filter(r=>r.method===method).map(r=>r.x)).size;
 const progress='平均场 '+count('average')+' / 7　等效场 '+count('equivalent')+' / 7';
 $('relativity-record-quality').textContent=progress+
  (rows.some(r=>r.statisticsWarning)?'　峰顶单道计数不足2000的记录，其±0.5道误差估计仅为条件假设。':'')+
  (rows.some(r=>r.correctionWarnings?.length)?'　含塑料膜公式超范围记录，请核对修正依据。':'');
 $('record-introduction').textContent=kind==='gamma'?'测量Al、Cu、Pb金属片对γ射线的吸收。取放使用镊子，吸收片应平放；记录片数、单片与累计厚度、净峰面积、时间、I和ln(I/I₀)，对应讲义p22、30。':'对应讲义p16：记录Ch、x、R、pc、Ek、E₀、Em、Es及各自误差。B与x₀保存在每次测量条件中；表3/4插值与公式修正分开标记。';
}
renderRecords();
function renderAnalysis(){
 let target=lab;if(kind==='gamma'){target=Object.create(lab);target.s={...lab.s,material:$('plot-material').value};}
 drawAnalysis($('analysis-chart'),target);const fit=lab.fits();$('analysis-method').textContent=kind==='gamma'?'ln(I/I₀) — x / mm':'pc — 修正动能';
 $('fit-results').textContent=kind==='gamma'?Object.entries(fit).map(([m,f])=>`${m}：μ = ${fmt(-f.b,6)} mm⁻¹；μ = ${fmt(-f.b*10,6)} cm⁻¹；R² = ${fmt(f.R2,6)}；斜率标准误 ${fmt(f.slopeSE,6)}`).join('\n')||'待记录至少两个厚度':fit?`三次拟合系数（常数项至三次项）：\n${fit.map(v=>fmt(v,8)).join(', ')}`:'待记录至少4个动量点';
}
let roiStart=null;
function spectrumChannel(e){const c=$('spectrum'),r=c.getBoundingClientRect(),m=spectrumLayout(c),x=(e.clientX-r.left)*c.width/r.width;return Math.round(Math.max(0,Math.min(511,(x-m.l)/(c.width-m.l-m.r)*511)));}
$('spectrum').onpointerdown=e=>{roiStart=spectrumChannel(e);$('spectrum').setPointerCapture(e.pointerId);};
$('spectrum').onpointermove=e=>{const c=spectrumChannel(e);$('cursor-readout').textContent=`道址 ${c} CH；计数 ${lab.s.counts[c]}${lab.s.calibration?`；能量 ${fmt(lab.s.calibration.a+lab.s.calibration.b*c,4)} MeV`:''}`;};
$('spectrum').onpointerup=e=>{if(roiStart!==null){roiDraft=false;act('roi',[roiStart,spectrumChannel(e)]);}roiStart=null;};$('spectrum').onpointercancel=()=>roiStart=null;
function persist(){
 if(!dirty)return true;
 commitDiscussion();
 if(channel){
  channel.checkpoint();
  $('save-state').textContent=lab.s.records.length+' 次测量';
  dirty=false;return true;
 }
 try{localStorage.setItem(storageKey,JSON.stringify({...lab.s,running:false,manipulating:false}));$('save-state').textContent=`本机已保存 ${lab.s.records.length} 次测量`;dirty=false;return true;}catch{$('save-state').textContent='保存失败，请导出记录';return false;}}
const submitRecord=document.createElement('button');
submitRecord.id='submit-record';
submitRecord.type='button';
submitRecord.className='primary';
submitRecord.textContent='提交实验记录';
submitRecord.onclick=endSession;
const recordFooter=wm.windows.get('record').body.querySelector('.record-footer');
const recordActions=recordFooter.querySelector('.form-actions');
recordActions.append(submitRecord);
recordFooter.append(recordActions);
channel?.attach(lab);
lab.on(()=>{dirty=true;render();});setInterval(persist,1500);window.addEventListener('beforeunload',persist);
document.addEventListener('visibilitychange',()=>{if(document.hidden){commitDiscussion();if(lab.s.running)act('stop');if(channel)channel.checkpoint(false,true);else persist();}});
let lastTime=performance.now();const timer=setInterval(()=>{const now=performance.now(),dt=Math.min(1,(now-lastTime)/1000);lastTime=now;if(!document.hidden&&!lab.s.sessionEnded&&entrance?.inside){lab.s.sessionSeconds+=dt;dirty=true;safe(()=>lab.tick(dt));}},200);
try{
 scene=await createScene($('viewport'),kind,onPart,(x,drag)=>lab.change('x',x,drag),{get:()=>lab.s,set:(k,v)=>lab.change(k,v),act:(a,v)=>lab.act(a,v),notice:(text,severity,destination)=>message(text,true,severity,destination),requireGloves:()=>lab.requireGloves(),notify:render});
 $('loading').hidden=true;scene.update(lab.s,paint);
 preparation=createScenePreparation({application:$('application'),lab,scene,wm,act,open,message});
 entrance=createLaboratoryEntry({
   application:$('application'),kind,scene,windows:wm,resume:lab.s.sessionEnded||hasEntryAcknowledgement(lab.s),
   onPause:()=>{if(lab.s.running)lab.act('stop');scene.cancelCarry();},
   onAcknowledge:data=>{lab.acknowledgeEntry(data);persist();},
   onEnter:()=>{
     if(wm.layer.clientWidth>=900)bottomPanels.restore();
     else{
       bottomPanels.arrange();
       wm.open('tips');
       if(wm.layer.clientWidth>=600)wm.open('instruments');
     }
     render();
     if(lab.s.sessionEnded)open('session-end');
     else if(lab.s.dose?.endedAt)open('dose');
   }
 });
 window.physicsLab={lab,scene,entrance,workspace,windows:wm,open,exportResult:()=>lab.result()};
 channel?.started();
}catch(e){channel?.fail('实验模型加载失败');$('loading').textContent='实验室加载失败：'+e.message+'。请刷新重试。';message(e.message,true);clearInterval(timer);}
render();if(lab.s.sessionEnded&&entrance?.inside){$('session-end-save').textContent='已恢复本机记录';open('session-end');}
if(!channel)window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent)return;if(e.data?.type==='wxz-request-physics-lab-result')e.source.postMessage({type:'wxz-physics-lab-result',result:lab.result()},e.origin);});
