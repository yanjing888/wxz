import {Lab} from './lab-state.js';
import {sum} from './physics.js';
import {REL_RAIL} from './instrument-config.js';
import {createScene,partLabel} from './scene.js';
import {drawSpectrum,drawRuler,drawAnalysis,margin} from './charts.js';
import {WindowManager} from './window-manager.js';
import {createWorkspace} from './workspace.js';
import {makePanels} from './panels.js';
import {EXPERIMENTS,currentStep,instrumentSVG} from './curriculum.js';

const $=id=>document.getElementById(id),kind=new URLSearchParams(location.search).get('experiment')==='relativity'?'relativity':'gamma',course=EXPERIMENTS[kind];
const storageKey=`wuxiaozhi-lab-${kind}-20261208`;
const fmt=(v,n=3)=>Number.isFinite(v)?v.toFixed(n):'—';
const sourceName={CS:'137Cs',CO:'60Co',BETA:'β',NA:'22Na',BG:'本底'};
$('experiment-title').textContent=course.name+' — 物小智物理实验室';document.title=course.name+' · 物小智物理实验室';
function syncWorkspaceBounds(){const app=$('application'),header=document.querySelector('.application-title'),taskbar=document.querySelector('.window-taskbar'),status=document.querySelector('.statusbar');app.style.setProperty('--workspace-top',(header.offsetHeight+document.querySelector('.menubar').offsetHeight)+'px');app.style.setProperty('--workspace-bottom',(taskbar.offsetHeight+status.offsetHeight)+'px');}
syncWorkspaceBounds();const boundsObserver=new ResizeObserver(syncWorkspaceBounds);for(const e of document.querySelectorAll('.application-title,.menubar,.window-taskbar,.statusbar'))boundsObserver.observe(e);
const wm=new WindowManager($('window-layer'),{storageKey:storageKey+'-windows-independent',taskbar:$('window-tasks')});makePanels(wm,kind);$('menu-scale').hidden=kind!=='relativity';
// Move the existing contents into the same window system as records and monitor.
const floatingPanels=[['instruments','实验仪器','.instrument-panel',230,180],['tips','实验提示','.tips-panel',Math.min(550,Math.max(300,wm.layer.clientWidth-522)),180],['steps','实验步骤','.steps-panel',260,180]];
let panelLeft=8;
for(const [id,title,selector,width,height]of floatingPanels){const panel=document.querySelector(selector);panel.querySelector('header').remove();const content=document.createElement('div');content.className='floating-'+id;while(panel.firstChild)content.append(panel.firstChild);const entry=wm.create(id,title,content,{width,height,left:panelLeft,top:Math.max(0,$('window-layer').clientHeight-height-8),minWidth:id==='instruments'?180:220,minHeight:130});entry.el.classList.add('utility-window');wm.open(id);if(wm.layout[id]?.minimized||(!wm.layout[id]&&innerWidth<900&&id==='steps')||(!wm.layout[id]&&innerWidth<600&&id==='tips'))wm.minimize(id);panelLeft+=width+8;}
$('bottom-dock').remove();
document.querySelector('.statusbar').prepend($('part-hint'));
const workspace=createWorkspace(wm,{viewport:$('viewport'),clock:document.querySelector('.session-clock'),onRecord:()=>open('record')});
$('minimize-all').onclick=()=>{wm.minimizeAll();document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);};
let lab,scene=null,dirty=false,noticeUntil=0,roiDraft=false,recordSignature='',selectedStep=null;
function message(text,error=false){$('message').textContent=text;$('message').style.color=error?'#922d20':'';noticeUntil=performance.now()+5000;}
let saved=null;try{saved=JSON.parse(localStorage.getItem(storageKey)||'null');}catch{message('本机记录无法读取，已开始新练习。',true);}
try{lab=new Lab(kind,saved);}catch(e){lab=new Lab(kind);message(e.message,true);}
lab.s.sessionSeconds??=0;
function safe(fn){try{return fn();}catch(e){message(e.message,true);return false;}}
function act(action,arg){return safe(()=>{lab.act(action,arg);if(action==='record')message('本次测量已记入实验数据表格。');});}
function open(id){if(id==='scale'&&kind!=='relativity')return;wm.open(id);if(id==='analysis'){lab.s.analysisViewed=true;lab.log('view-analysis');dirty=true;}if(id==='lecture'){const iframe=wm.windows.get(id).body.querySelector('iframe');if(!iframe.src)iframe.src=iframe.dataset.src;}render();}
document.querySelectorAll('button[data-window],button[data-open]').forEach(button=>button.onclick=()=>{open(button.dataset.window||button.dataset.open);document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);});
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{scene?.view(button.dataset.view);document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.menu'))document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);});
document.querySelectorAll('[data-action]').forEach(button=>button.onclick=()=>{act(button.dataset.action);});
document.querySelectorAll('[data-feature]').forEach(button=>button.onclick=()=>act('feature',button.dataset.feature));
const numeric=['hv','coarse','fine','duration','speed','x0','B','slit'];
for(const id of [...numeric,'source','method','correction','gloves','discussion'])$(id).addEventListener('change',()=>safe(()=>lab.change(id,id==='gloves'?$(id).checked:numeric.includes(id)?Number($(id).value):$(id).value)));
$('lecture-field').onclick=()=>safe(()=>{lab.importData({source:`讲义p6均匀场教学算例：B=${lab.s.B}T沿轨迹恒定；非实测分布`,uniformLecture:true,fieldSamples:Array.from({length:33},(_,i)=>[Math.PI*i/32,lab.s.B])});message('已配置理想均匀场算例（非实测）。请重新采谱，分别保存平均场与等效场记录。');});
$('plot-material').onchange=()=>renderAnalysis();
for(const id of ['roi-lo','roi-hi'])for(const type of ['input','change'])$(id).addEventListener(type,()=>{roiDraft=true;});
$('apply-roi').onclick=()=>safe(()=>{lab.act('roi',[Number($('roi-lo').value),Number($('roi-hi').value)]);roiDraft=false;render();});
$('smooth').onchange=()=>render();$('add-calibration').onclick=()=>act('calpoint',Number($('known-energy').value));
$('record-current').onclick=()=>act('record');$('save-resolution').onclick=()=>act('resolution');$('tip-source').onclick=()=>{const step=selectedStep??currentStep(lab.s),page=course.requirements[step].page;wm.windows.get('lecture').body.querySelector('iframe').src=`assets/manuals/${kind}.pdf#page=${page}`;open('lecture');};$('import-open').onclick=()=>open('import');
$('apply-import').onclick=()=>safe(()=>{lab.importData(JSON.parse($('import-text').value));message('教师数据已导入。重新采集后用于动量处理。');});
$('import-file').onchange=async()=>{try{const file=$('import-file').files[0];if(file){if(file.size>2_000_000)throw Error('数据文件应小于2MB');$('import-text').value=await file.text();}}catch(e){message(e.message,true);}};
function endSession(){scene?.cancelCarry();lab.endSession();dirty=true;const saved=persist();$('session-end-save').textContent=saved?'实验状态和记录已保存在本机，可随时查看或导出。':'本机保存失败，记录仍在当前页面，请立即导出完整记录。';document.querySelectorAll('.menu[open]').forEach(m=>m.open=false);message('本次操作已结束。采集与计时已停止，记录已保留。');open('session-end');render();}
function resumeSession(){lastTime=performance.now();lab.resumeSession();wm.close('session-end');message('已继续本次实验，测量记录保持不变。');render();persist();}
$('resume-session').onclick=resumeSession;$('end-export').onclick=()=>$('json-export').click();
$('end-session').onclick=endSession;$('clock-stop').onclick=endSession;
$('fullscreen').onclick=()=>safe(async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await $('application').requestFullscreen();});
window.addEventListener('keydown',e=>{if(e.key==='F1'){e.preventDefault();open('help');}});

function download(filename,text,type){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
$('json-export').onclick=()=>download(course.name+'-实验记录.json',JSON.stringify(lab.result(),null,2),'application/json');
$('csv-export').onclick=()=>{
 const columns=kind==='gamma'?['material','plateCount','singleThickness','thickness','time','peakCount','net','rate','sigmaRate','lnRatio']:['ch','method','correction','fieldModel','fieldDataSource','x','x0','B','R','pc','dPc','ek','dEk','e0','dE0','em','dEm','es','dEs','time'];
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';download(course.name+'-测量表.csv','\ufeff'+[columns,...lab.s.records.map(r=>columns.map(k=>recordValue(r,k)))].map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
};
function fillHelp(){const box=$('help-content');const p=document.createElement('p');p.textContent=course.purpose;box.append(p);const ol=document.createElement('ol');for(const [title,text]of course.steps){const li=document.createElement('li'),strong=document.createElement('strong');strong.textContent=title+'：';li.append(strong,document.createTextNode(text));ol.append(li);}box.append(ol);const p2=document.createElement('p');p2.textContent='窗口操作：拖动标题栏移动；拖动右下角改变大小；单击窗口可将其置前；点击−最小化到窗口栏，点击▱缩小或还原大小，点击×关闭。底部窗口栏可恢复最小化窗口。仪器、提示和步骤也可自由移动与最小化。整个三维场景同样是窗口，点击上方“场景浮动”可以缩小后拖动；“并排记录”同时显示可操作的场景与记录表。关闭窗口不会停止采集，也不会清除记录。';box.append(p2);}
fillHelp();
const instruments=kind==='gamma'?[['computer','采集电脑','overview','scope'],['mca','多道谱仪','panel'],['probe','闪烁探头','samples'],['samples','吸收片/镊子','samples']]:[['computer','采集电脑','overview','scope'],['stage','磁谱仪','panel'],['pump','真空泵','bench'],['probe','探测器','panel']];
for(const [icon,label,view,windowRole]of instruments){const b=document.createElement('button');b.type='button';b.innerHTML=instrumentSVG(icon)+'<span></span>';b.querySelector('span').textContent=label;b.title='单击定位仪器；双击可查看操作窗口';b.onclick=()=>scene?.view(view);b.ondblclick=()=>windowRole?onPart(windowRole):open('help');$('instrument-list').append(b);}
for(const [i,[title]]of course.steps.entries()){const li=document.createElement('li');li.textContent=(i+1)+'. '+title;li.tabIndex=0;li.onclick=()=>{selectedStep=i;renderTips();};li.onkeydown=e=>{if(e.key==='Enter')li.click();};$('procedure-list').append(li);}
function renderTips(){const active=selectedStep??currentStep(lab.s),[title,text]=course.steps[active],requirement=course.requirements[active];$('tip-records').textContent='本步记录：'+requirement.record;$('tip-results').textContent='本步结果：'+requirement.result;$('tip-source').textContent='讲义 '+requirement.reference;$('tip-source').title='查看原始PDF第'+requirement.page+'页；'+requirement.reference;$('tip-title').textContent=title;$('experiment-tip').textContent=text;[...$('procedure-list').children].forEach((li,i)=>{li.classList.toggle('current',i===active);li.classList.toggle('done',i<currentStep(lab.s));});}
function onPart(role){
 if(['scope','keyboard','power_terminal'].includes(role)){open('monitor');if(role==='power_terminal')open('setup');}
 else if(['scale','screw','probe'].includes(role))open('scale');
 else if(role==='gauge')open('record');
 else if(role==='power'&&kind==='relativity')open('setup');
 else if(['tray','remove'].includes(role))message('用镊子夹取托盘最上片，拖回原片组。');
 else if(role?.startsWith('link_')){const link=role.match(/HV|SIG|PRE/)[0];message(`${{HV:'高压',SIG:'信号',PRE:'低压'}[link]}连接：${lab.s.links[link]?'已就位':'未连接'}。完整电缆插拔暂未复现。`);}
 else if(['power','pump','cover'].includes(role))act(role);
 else if(role==='hv_readout')message(`教学高压：${lab.s.hv} V`);
 else if(role)message(partLabel(role)||'可在“帮助”中查看此部件的说明。');
}
function paint(canvas,mini=false){drawSpectrum(canvas,lab.s,mini,$('smooth').checked);}
let lastScenePaint=0;
function render(){
 $('application').dataset.running=String(lab.s.running);
 const s=lab.s;for(const id of [...numeric,'source','method','correction'])if(document.activeElement!==$(id))$(id).value=s[id];$('gloves').checked=s.gloves;if(document.activeElement!==$('discussion'))$('discussion').value=s.discussion;
 for(const id of [...numeric,'source','correction','gloves'])$(id).disabled=s.running||s.sessionEnded;
 document.querySelectorAll('[data-action="start"]').forEach(b=>b.disabled=s.running||s.sessionEnded);document.querySelectorAll('[data-action="stop"]').forEach(b=>b.disabled=!s.running);
 for(const action of ['source','power','calfit','background'])document.querySelectorAll(`[data-action="${action}"]`).forEach(b=>b.disabled=s.running||(s.sessionEnded&&['source','power'].includes(action)));
 document.querySelectorAll('[data-action=clear]').forEach(b=>b.disabled=!!s.sessionEnded);document.querySelectorAll('[data-action=vacuum]').forEach(b=>b.disabled=s.running||s.sessionEnded);$('apply-import').disabled=!!s.sessionEnded;$('lecture-field').disabled=s.running||s.sessionEnded;$('field-source').textContent=s.dataSource||'尚未配置沿轨迹磁场数据。';
 $('record-current').disabled=s.running;$('add-calibration').disabled=s.running;
 $('source-toggle').textContent=s.sourceOpen?'关闭虚拟源':'打开虚拟源';$('terminal-power').textContent=s.power?'关闭教学主机':'开启教学主机';
 $('warm-readout').textContent=kind==='gamma'?`预热：${fmt(Math.min(s.warm,1200)/60,1)} / 20教学分钟`:`已完成${s.calPoints.length}个定标点；${s.calibration?'已拟合':'未拟合'}`;
 $('vacuum-readout').textContent=s.pump?(s.vacuumAssumption?'已采用理想真空教学条件':'泵已开启；真空条件尚未确认'):'泵未开启';
 $('thickness-readout').textContent=`托盘：${s.plates.length}片 ${s.material}；累计厚度 ${fmt(sum(s.plates.map(p=>p.thickness)))} mm`;
 $('spectrum-state').textContent=`${sourceName[s.source]}　${s.running?'采集中':'停止'}　${fmt(s.elapsed,1)} / ${s.duration} s`;$('spectrum-total').textContent=`总计数 ${sum(s.counts).toLocaleString()}`;
 if(!roiDraft){$('roi-lo').value=s.roi[0];$('roi-hi').value=s.roi[1];}
 let analysis=null;try{analysis=lab.analysis();$('roi-summary').textContent=`峰位 ${fmt(analysis.centroid,2)} CH；半高宽 ${fmt(analysis.fwhm,2)} CH；净峰面积 ${fmt(analysis.net,0)}；净计数率 ${fmt(analysis.rate,2)} ± ${fmt(analysis.sigmaRate,2)} s⁻¹`;}catch(e){$('roi-summary').textContent=e.message;}
 $('calibration-summary').textContent=s.calPoints.length?`定标点：${s.calPoints.map(p=>`${fmt(p.energy,3)} MeV / ${fmt(p.ch,2)} CH`).join('；')}。${s.calibration?` E = ${fmt(s.calibration.a,6)} + ${fmt(s.calibration.b,7)} CH；R²=${fmt(s.calibration.R2,6)}`:'尚未拟合。'}`:'改变高压或增益后，应重新完成能量定标。';
 $('feature-summary').textContent=Object.entries(s.features).map(([k,v])=>`${{photopeak:'全能峰',compton:'康普顿边缘',backscatter:'反散射峰',xray:'X射线峰'}[k]}：${fmt(v.channel,2)} CH${v.energy!=null?' / '+fmt(v.energy,4)+' MeV':''}`).join('；');const resolution=s.resolutionRecords?.at(-1);$('resolution-summary').textContent=resolution?`ΔCH=${fmt(resolution.fwhmCH,2)}；ΔE=${fmt(resolution.deltaEnergy,4)} MeV；R=${fmt(resolution.resolution*100,2)}%（已保存）`:'按讲义预习要求计算ΔE/E；先完成Cs两点定标。';$('save-resolution').disabled=s.running;
 const secs=Math.floor(s.sessionSeconds||0);$('session-time').textContent=[Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(v=>String(v).padStart(2,'0')).join(':');
 $('run-state').textContent=s.sessionEnded?'本次操作已结束':s.running?'正在采集':'实验进行中';$('clock-label').textContent=s.sessionEnded?'本次操作已结束':'实验已进行：';$('clock-stop').textContent=s.sessionEnded?'查看结束':'结束操作';$('end-session').textContent=s.sessionEnded?'查看结束结果':'结束操作';const required=lab.checklist().filter(c=>!c.optional);$('session-end-summary').textContent=`已停止采集和计时。操作用时 ${$('session-time').textContent}，保留 ${s.records.length} 次测量记录。`;$('session-end-progress').textContent=`必做环节完成 ${required.filter(c=>c.done).length} / ${required.length}。${required.some(c=>!c.done)?'尚有环节未完成，可点击“继续实验”补做。':'可查看记录并导出数据。'}`;
 if(performance.now()>noticeUntil)$('message').textContent=`${s.power?'主机开启':'主机关闭'}　${s.running?'采集':'停止'} ${fmt(s.elapsed,1)} s　教学仿真`;
 $('scale-readout').textContent=`钢尺/模型/弹窗 x = ${fmt(s.x,2)} cm\nΔx = ${fmt(Math.abs(s.x-s.x0),2)} cm　R = ${fmt(Math.abs(s.x-s.x0)/2,2)} cm`;
 $('current-measurement').textContent=kind==='gamma'?`${s.material}；累计厚度 ${fmt(sum(s.plates.map(p=>p.thickness)))} mm；采集 ${fmt(s.elapsed,1)} s；${analysis?'净计数率 '+fmt(analysis.rate,2)+' s⁻¹':'尚无可记录峰值'}`:`位置x=${fmt(s.x,2)} cm；R=${fmt(Math.abs(s.x-s.x0)/2,2)} cm；${analysis?'峰位 '+fmt(analysis.centroid,2)+' CH':'尚无可记录峰值'}`;
 const signature=s.records.map(r=>r.id).join('|')+'|'+s.method+'|'+s.correction;if(recordSignature!==signature){recordSignature=signature;renderRecords();}
 if(wm.isOpen('monitor'))paint($('spectrum'));if(wm.isOpen('scale'))drawRuler($('ruler-canvas'),s);if(wm.isOpen('analysis'))renderAnalysis();
 renderTips();const now=performance.now();if(scene){const repaint=now-lastScenePaint>100;scene.update(s,paint,repaint);if(repaint)lastScenePaint=now;}
}
function recordValue(r,key){if(key==='B')return r.config?.B;if(key==='x0')return r.x0??r.config?.x0;if(key==='ch')return r.ch??r.analysis?.centroid;if(key==='method')return{average:'平均场',equivalent:'等效场',trajectory:'径迹'}[r.method]||r.method;if(key==='fieldModel')return r.fieldModel==='lecture-uniform'?'讲义均匀场算例（非实测）':r.fieldDataSource||'平均场教学配置';if(key==='correction')return(r.correction||'formula')==='table'?'表3/4插值':'公式4.9/4.10';if(key==='plateCount')return r.plateCount??r.config?.plateCount;if(key==='singleThickness')return r.singleThickness??r.config?.thicknesses?.at(-1)??(r.thickness===0?0:null);if(key==='peakCount')return r.peakCount??r.analysis?.peakCount;if(key==='net')return r.net??r.analysis?.net;if(key==='lnRatio'){const baseline=lab.s.records.find(v=>v.material===r.material&&v.thickness===0);return baseline&&r.rate>0?Math.log(r.rate/baseline.rate):null;}return r[key];}
function renderRecords(){
 const rows=kind==='relativity'?lab.s.records.filter(r=>r.method===lab.s.method&&(r.correction||'formula')===lab.s.correction):lab.s.records,table=document.createElement('table');table.className='record-table';
 const labels=kind==='gamma'?[['材料','material'],['金属片数','plateCount'],['本次单片厚度 / mm','singleThickness'],['累计厚度 x / mm','thickness'],['采集时间 / s','time'],['峰顶单道计数','peakCount'],['净峰面积','net'],['净峰计数率 I / s⁻¹','rate'],['统计误差 / s⁻¹','sigmaRate'],['ln(I / I₀)','lnRatio']]:[['Ch','ch'],['处理方法','method'],['修正依据','correction'],['磁场数据来源','fieldModel'],['x / cm','x'],['x₀ / cm','x0'],['平均磁场 B / T','B'],['R / cm','R'],['pc / MeV','pc'],['Δpc / MeV','dPc'],['Ek / MeV','ek'],['ΔEk / MeV','dEk'],['E₀ / MeV','e0'],['ΔE₀ / MeV','dE0'],['Em / MeV','em'],['ΔEm / MeV','dEm'],['Es / MeV','es'],['ΔEs / MeV','dEs']];
 const header=document.createElement('tr');for(const t of ['测量次数',...rows.map((r,i)=>String(i+1))]){const th=document.createElement('th');th.textContent=t;header.append(th);}table.append(header);
 for(const [label,key]of labels){const tr=document.createElement('tr'),title=document.createElement('td');title.textContent=label;tr.append(title);for(const r of rows){const td=document.createElement('td');const value=recordValue(r,key);td.textContent=typeof value==='string'?value:fmt(value,['time','x','R','ch'].includes(key)?2:4);tr.append(td);}table.append(tr);}
 $('record-table').replaceChildren(table);$('record-count').textContent=rows.length?`本表显示 ${rows.length} 次测量（共${lab.s.records.length}条处理记录）。条件与原始谱已冻结保存。${rows.some(r=>r.statisticsWarning)?'部分峰顶计数不足2000，需延长采集；±0.5CH误差是假设值。':''}`:'尚无记录。请先采集并选择完整的测量峰。';
 $('record-introduction').textContent=kind==='gamma'?'测量Al、Cu、Pb金属片对γ射线的吸收。取放使用镊子，吸收片应平放；记录片数、单片与累计厚度、净峰面积、时间、I和ln(I/I₀)，对应讲义p22、30。':'对应讲义p16：记录Ch、x、R、pc、Ek、E₀、Em、Es及各自误差。B与x₀保存在每次测量条件中；表3/4插值与公式修正分开标记。';
}
renderRecords();
function renderAnalysis(){
 let target=lab;if(kind==='gamma'){target=Object.create(lab);target.s={...lab.s,material:$('plot-material').value};}
 drawAnalysis($('analysis-chart'),target);const fit=lab.fits();$('analysis-method').textContent=kind==='gamma'?'ln(I/I₀) — 累计厚度（讲义p30）':'pc — 修正动能';
 $('fit-results').textContent=kind==='gamma'?Object.entries(fit).map(([m,f])=>`${m}：μ = ${fmt(-f.b,6)} mm⁻¹；μ = ${fmt(-f.b*10,6)} cm⁻¹；R² = ${fmt(f.R2,6)}；斜率标准误 ${fmt(f.slopeSE,6)}`).join('\n')||'每种材料至少记录两个不同厚度的数据点。':fit?`三次拟合系数（常数项至三次项）：\n${fit.map(v=>fmt(v,8)).join(', ')}\n误差棒采用表中已声明的Δpc、ΔEm，未包含完整系统误差。按讲义p16要求，可导出CSV后用自己的软件绘图。`:'同一动量处理方法至少需要4个不同动量点进行三次拟合。';
}
let roiStart=null;
function channel(e){const r=$('spectrum').getBoundingClientRect(),x=(e.clientX-r.left)*1100/r.width;return Math.round(Math.max(0,Math.min(511,(x-margin.l)/(1100-margin.l-margin.r)*511)));}
$('spectrum').onpointerdown=e=>{roiStart=channel(e);$('spectrum').setPointerCapture(e.pointerId);};
$('spectrum').onpointermove=e=>{const c=channel(e);$('cursor-readout').textContent=`道址 ${c} CH；计数 ${lab.s.counts[c]}${lab.s.calibration?`；能量 ${fmt(lab.s.calibration.a+lab.s.calibration.b*c,4)} MeV`:''}`;};
$('spectrum').onpointerup=e=>{if(roiStart!==null){roiDraft=false;act('roi',[roiStart,channel(e)]);}roiStart=null;};$('spectrum').onpointercancel=()=>roiStart=null;
function persist(){if(!dirty)return true;try{localStorage.setItem(storageKey,JSON.stringify({...lab.s,running:false,manipulating:false}));$('save-state').textContent=`本机已保存 ${lab.s.records.length} 次测量`;dirty=false;return true;}catch{$('save-state').textContent='保存失败，请导出记录';return false;}}
lab.on(()=>{dirty=true;render();});setInterval(persist,1500);window.addEventListener('beforeunload',persist);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(lab.s.running)act('stop');persist();}});
let lastTime=performance.now();const timer=setInterval(()=>{const now=performance.now(),dt=Math.min(1,(now-lastTime)/1000);lastTime=now;if(!document.hidden&&!lab.s.sessionEnded){lab.s.sessionSeconds+=dt;safe(()=>lab.tick(dt));}},200);
try{
 const response=await fetch('assets/lecture-coverage.json');if(!response.ok)throw Error('讲义依据读取失败');const evidence=await response.json(),box=$('conditions-content');box.replaceChildren();
 for(const item of evidence[kind]){const h=document.createElement('h3'),p=document.createElement('p');h.textContent=item.topic;p.textContent=item.reference+'。'+item.behavior+'。'+item.status;box.append(h,p);}
 const ul=document.createElement('ul');for(const text of evidence.limits){const li=document.createElement('li');li.textContent=text;ul.append(li);}box.append(ul);
 scene=await createScene($('viewport'),kind,onPart,x=>lab.change('x',x),{get:()=>lab.s,set:(k,v)=>lab.change(k,v),act:(a,v)=>lab.act(a,v),notice:text=>message(text,true),notify:render});
 $('loading').hidden=true;scene.update(lab.s,paint);window.physicsLab={lab,scene,workspace,windows:wm,open,exportResult:()=>lab.result()};
}catch(e){$('loading').textContent='实验室加载失败：'+e.message+'。请刷新重试。';message(e.message,true);clearInterval(timer);}
render();if(lab.s.sessionEnded){$('session-end-save').textContent='已恢复本机保存的结束状态，记录可继续查看与导出。';open('session-end');}
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent)return;if(e.data?.type==='wxz-request-physics-lab-result')e.source.postMessage({type:'wxz-physics-lab-result',result:lab.result()},e.origin);});
