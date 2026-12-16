import {CALIBRATION_EXAMPLE,NA_EXAMPLE,AL_CORRECTION,PLASTIC_CORRECTION,CU_EXAMPLE_THICKNESS,CU_EXAMPLE_COUNTS} from './lecture-tables.js';
export function makePanels(wm,kind){
 const field=(id,label,type='number',value='',extra='')=>`<label>${label}<input id="${id}" type="${type}" value="${value}" ${extra}></label>`;
 wm.create('monitor','能谱采集',`<div class="software-toolbar"><button data-action="computer" id="computer-power">打开电脑主机</button><button data-action="start">开始</button><button data-action="stop">停止</button><button data-action="clear">清除</button><button data-open="setup">仪器设置</button><button data-open="record">数据记录</button><button id="monitor-save" type="button">记录本次测量</button></div><p id="monitor-context" class="readout"></p><div class="instrument-readings"><span id="spectrum-state"></span><span id="spectrum-total"></span></div><canvas id="spectrum" class="chart spectrum-chart" width="1100" height="480" aria-label="能谱；横轴道址，纵轴计数"></canvas><div id="cursor-readout" class="muted">道址：—　计数：—</div><div class="software-toolbar">${field('roi-lo','ROI左','number',140,'min="0" max="504"')}${field('roi-hi','ROI右','number',180,'min="6" max="511"')}<button id="apply-roi">应用选区</button><label><input id="smooth" type="checkbox" checked> 平滑显示</label></div><p id="roi-summary" class="monitor-status">请先采集能谱。</p><div id="gamma-resolution" class="software-toolbar"><button id="save-resolution">计算并保存能量分辨率</button><span id="resolution-summary" class="muted"></span></div><div class="software-toolbar"><label>已知峰 / MeV<select id="known-energy"><option value=".184">0.184</option><option value=".662" selected>0.662</option><option value="1.170">1.170</option><option value="1.330">1.330</option><option value=".511">0.511</option><option value="1.275">1.275</option><option value="1.786">1.786</option></select></label><button id="add-calibration">添加定标点</button><button data-action="calfit">拟合定标</button><button data-action="background">保存本底</button></div><p id="calibration-summary" class="muted"></p><div id="feature-tools" class="software-toolbar"><span>定位谱特征：</span><button data-feature="photopeak">全能峰</button><button data-feature="compton">康普顿边缘</button><button data-feature="backscatter">反散射峰</button><button data-feature="xray">X射线峰</button><button id="read-feature" type="button">读取当前特征</button></div><p id="feature-explanation" class="muted"></p><p id="feature-summary" class="muted"></p>`,{width:kind==='gamma'?900:760,height:kind==='gamma'?770:615,left:60,top:18});
 wm.create('setup','仪器设置',`<div class="setup-controls">
  <section ${kind==='gamma'?'hidden':''}>
   <header><strong>接线与防护</strong><span id="protection-readout" role="status"></span></header>
   <div class="setup-row"><button data-action="check-safety" id="check-safety">检查接线</button><button data-action="cover" id="cover-toggle">合上透明罩</button></div>
  </section>
  <section>
   <header><strong>能谱采集</strong><span id="warm-readout"></span></header>
   <div class="setup-row">
    <button data-action="power" id="terminal-power">开启教学主机</button>
    ${field('hv','教学高压 / V','number',0,'min="0" max="1000" step="10"')}
    ${field('duration','采集时间 / s','number',60,'min="1" max="3600"')}
    <label>时间倍率<select id="speed"><option>1</option><option selected>20</option><option>60</option><option>120</option></select></label>
   </div>
  </section>
  <section>
   <header><strong><label for="source">测量源</label></strong><span id="source-status" role="status"></span></header>
   <div class="setup-row">
    <select id="source"><option value="CS">137Cs</option><option value="CO">60Co</option><option value="BETA">90Sr–90Y β</option><option value="NA">22Na扩展示例</option><option value="BG">本底</option></select>
    <button type="button" id="locate-source">定位源位</button>
   </div>
  </section>
  <section id="gamma-preparation">
   <header><strong><label for="gamma-material">吸收片</label></strong><span id="thickness-readout"></span></header>
   <div class="setup-row">
    <select id="gamma-material" aria-label="本轮测量材料"><option value="Al">铝 Al · 必做</option><option value="Cu">铜 Cu · 必做</option><option value="Pb">铅 Pb · 必做</option><option value="Fe">钢 Fe · 扩展</option></select>
    <button data-open="thickness">登记片厚</button><button data-open="material-sheet">材料参数表</button><button data-open="probe-info">检查探头</button>
   </div>
   <span id="steel-reference-note" hidden>钢块衰减 · 纯铁近似值（非实测）</span>
  </section>
  <div id="rel-preparation">
   <section>
    <header><strong>增益与修正</strong></header>
    <div class="setup-row">
     <label>增益粗调<select id="coarse"><option>4</option><option>8</option><option selected>16</option><option>32</option></select></label>
     ${field('fine','增益细调','number',1,'min="1" max="3" step=".05"')}
     <label class="correction-mode">薄膜修正<select id="correction"><option value="table">表 3、4 插值</option><option value="formula">公式 4.9、4.10</option></select></label>
     <button data-open="reference-tables">讲义数据表</button>
    </div>
   </section>
   <section>
    <header><strong>仿真真空</strong><span id="vacuum-readout"></span></header>
    <div class="setup-row"><button data-action="vacuum">采用真空教学条件</button></div>
   </section>
   <section>
    <header><strong>磁场与测量点</strong><span id="field-source"></span></header>
    <div class="setup-row">
     ${field('x0','源坐标 x₀ / cm','number',8,'min="0" max="13" step=".05"')}
     ${field('B','平均磁场 / T','number','.079','min=".078" max=".080" step=".0001"')}
     ${field('slit','狭缝 / mm','number',3.5,'min="3" max="4" step=".1"')}
    </div>
    <div class="setup-row"><button id="lecture-field">均匀场教学算例</button><button data-open="import">导入教师数据</button></div>
   </section>
  </div>
 </div>`,{paper:true,width:640,height:kind==='gamma'?360:680,left:150,top:55});
 wm.create('record','实验记录',`<div class="record-capture"><p id="record-introduction" hidden></p><p id="current-measurement" role="status"></p><div class="record-capture-actions"><button id="record-current" type="button"><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 4v12M4 10h12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>记录本次测量</button><button data-open="monitor">查看能谱</button></div></div><div class="record-filters"><label id="method-label">动量处理方法<select id="method"><option value="average">平均磁场法</option><option value="equivalent">等效磁场法（算例/导入）</option><option value="trajectory">径迹表插值</option></select></label><span id="record-count" role="status"></span></div>${kind==='relativity'?'<p id="relativity-record-quality" class="muted" role="status"></p>':''}<div id="record-table" class="table-scroll"></div><div class="record-footer"><div class="form-actions"><button data-open="analysis">绘图与拟合</button><button id="csv-export">导出CSV</button><button id="json-export">保存记录</button><button id="import-open">导入教师数据</button></div><button id="dose-log" data-open="dose">辐射剂量记录表</button><details class="record-discussion"><summary>误差分析与讨论</summary><textarea id="discussion" rows="3" aria-label="误差分析与讨论" placeholder="填写误差分析与讨论"></textarea></details></div>`,{paper:true,width:820,height:600,left:240,top:38,minWidth:300,minHeight:300});
 // Upgrade the former default, keeping any hand-positioned windows.
 const previous=wm.layout.scale;
 if(previous?.width===440&&previous.height===240&&previous.top===35&&previous.left===Math.min(650,Math.max(0,wm.layer.clientWidth-440)))delete wm.layout.scale;
 const lensRect=innerWidth<=600?{width:Math.min(360,innerWidth-24),height:280,left:12,top:8}:{width:412,height:326,left:18,top:18};
 wm.create('scale','探测器标尺',`<canvas id="ruler-canvas" class="chart" width="950" height="350" role="img" aria-label="仪器标尺与探测器指针" aria-describedby="scale-readout"></canvas><output id="scale-readout"><span></span><span></span><span></span></output><div id="rail-operation-pending"></div>`,lensRect);
 wm.create('analysis','实验数据处理',`<div class="software-toolbar analysis-tools">
  <button data-open="record">实验记录与导出</button>
  <label id="plot-material-label">材料<select id="plot-material"><option>Fe</option><option>Al</option><option>Cu</option><option>Pb</option></select></label>
  <strong>仿真预览</strong><span id="analysis-method"></span>
  ${kind==='relativity'?'<label title="讲义第 16 页 · 自行确认，未经教师审核"><input id="independent-plot" type="checkbox"> 已独立绘图与三次拟合（自评）</label>':''}
 </div><canvas id="analysis-chart" class="chart" width="1050" height="460"></canvas><pre id="fit-results" class="help-text"></pre>`,{width:760,height:510,left:150,top:25});
 wm.create('help','实验操作说明',`<div id="help-content" class="help-text"></div>`,{paper:true,width:610,height:440,left:100,top:45});
 wm.create('import','教师数据导入',`<p class="help-text">输入JSON，source注明数据来源。fieldSamples为[角度rad,磁场T]，须覆盖0至π；trajectory为[位置cm,pc/MeV]。沿轨迹磁场样本只适用于所采集的位置。</p><label>选择文件<input type="file" id="import-file" accept=".json,application/json"></label><textarea id="import-text" rows="10" aria-label="教师数据JSON"></textarea><button id="apply-import">验证并导入</button><p class="muted">这里只用于动量的数据处理；能谱生成仍采用平均磁场教学模型。</p>`,{paper:true,width:570,height:410,left:170,top:55});
 wm.create('session-end','本次实验已结束',`<h2 class="session-end-heading">本次实验已结束</h2><p id="session-end-summary" class="help-text"></p><p id="session-end-save" class="muted"></p><div class="form-block"><h3>讲义完成情况</h3><p id="session-end-progress" class="help-text"></p></div><div class="form-actions"><button data-open="record">查看实验记录</button><button id="end-export">导出完整记录</button><a class="classic-button" href="../index.html">返回实验目录</a><button id="restart-session">重新开始实验</button></div><p class="muted">本次记录可继续查看、导出。重新开始将保存本次记录备份，并创建一次新的实验，重新阅读注意事项。结束实验不会自动提交成绩。</p>`,{paper:true,width:570,height:350,left:250,top:100});
 const table=(headers,rows)=>'<div class="table-scroll"><table class="record-table"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 let tables;if(kind==='relativity'){tables='<p id="lecture-example-note" class="help-text">以下数值逐项取自所给PDF，用于核对。表1与表2是讲义示例，不能替代学生重新采集的峰位；第16页测量表原本为空白。</p><h3>表1（p7、15）：定标示例</h3>'+table(['E / MeV','示例 Ch'],CALIBRATION_EXAMPLE)+'<h3>表2（p12）：²²Na扩展定标示例</h3>'+table(['E / MeV','示例 Ch'],NA_EXAMPLE)+'<h3>表3（p13）：铝膜修正</h3>'+table(['探测动能 Ek / MeV','入射 E₀ / MeV'],AL_CORRECTION)+'<h3>表4（p14）：塑料膜修正</h3>'+table(['入射 E₁ / MeV','出射 E₂ / MeV'],PLASTIC_CORRECTION.map(([exit,incident])=>[incident,exit]))+'<p id="lecture-plastic-direction" class="help-text">正文将E₁、E₂代入的方向与表头/表值不一致。本版“表格”模式依入射能量高于出射能量的物理定义反查，分段线性插值，不外推；“公式”模式按正文4.9、4.10顺序，分别标记保存，不能混为同一修正。</p><p id="lecture-window-material" class="help-text">p5写Be窗，p8、13按220μm Al修正；本版按表3的Al教学条件，材料需教师核实。讲义没有沿轨迹磁场数值表，不能由能量修正表推造B(x,y)。</p>';}else{let total=0;tables='<p class="help-text">γ讲义p30的Cu示例：片厚配置用于本版教学样品。示例计数仅作参考，学生记录来自实际仿真采集，不复制这些示例计数冒充测量。</p>'+table(['片数','讲义峰值示例','单片厚度 / mm','累计 x / mm'],[[0,CU_EXAMPLE_COUNTS[0],0,0],...CU_EXAMPLE_THICKNESS.map((v,i)=>{total+=v;return[i+1,CU_EXAMPLE_COUNTS[i+1],v,total.toFixed(2)];})])+'<p class="help-text">p22用全能峰面积表示强度；采集时间不同时比较净峰计数率。按p30作ln(I/I₀)–x图，斜率绝对值为μ / mm⁻¹。预习p2要求计算能量分辨率，本版用定标后的ΔE/E。</p>';}
 wm.create('reference-tables','讲义数据表',tables,{paper:true,width:690,height:540,left:140,top:40});
 wm.create('material-sheet','材料参数',`<div class="sheet-toolbar"><div class="sheet-document-heading"><h2 id="sheet-document-title">新样品几何参数</h2><p id="sheet-document-date"></p></div><div class="sheet-actions"><div class="sheet-zoom-controls" role="group" aria-label="表格字号"><button id="sheet-zoom-out" type="button" aria-label="缩小表格文字">−</button><output id="sheet-zoom-level" aria-live="polite">100%</output><button id="sheet-zoom-in" type="button" aria-label="放大表格文字">＋</button><button id="sheet-fit" type="button" title="恢复标准字号">重置</button></div><button id="sheet-export" type="button">导出CSV</button></div></div><div id="material-sheet-content" class="material-sheet-scroll">正在载入整理后的参数表……</div>`,{width:950,height:600,left:120,top:20});
 wm.create('thickness','片厚核对与登记',`<p class="help-text">按讲义p29记录所用金属片厚度。本版没有实机测厚工具，以下是教学样品标示值；核对并登记不等于实物测量。</p><div class="software-toolbar"><label>材料<select id="thickness-material"><option>Fe</option><option>Al</option><option>Cu</option><option>Pb</option></select></label><label>片号<select id="thickness-index"></select></label></div><p id="sample-thickness-label" class="readout"></p><p id="sample-thickness-origin" class="muted"></p><label>登记厚度 / mm<input id="thickness-input" type="number" min="0.01" step=".01" placeholder="核对后填写"></label><button id="register-thickness">登记本片</button><p id="thickness-registration" class="muted"></p>`,{width:520,height:340,left:180,top:65});
 wm.create('probe-info','闪烁探头',`<dl class="operation-help"><dt>探头与放射源</dt><dd>闪烁探头接收射线；137Cs放射源发出γ射线，两者是不同部件。关闭谱仪或停止采集不等于放射源停止发射。</dd><dt>手套防护</dt><dd>讲义要求使用放射源时戴手套、取放金属块时用镊子。普通手套用于防接触污染，不能屏蔽γ射线。</dd><dt>测量几何</dt><dd>探头、源与托盘保持固定</dd><dt>吸收厚度</dt><dd>用镊子逐片平放金属片</dd><dt>接线检查</dt><dd>先断电，高压归零</dd><dt>旋钮</dt><dd>向右或向上增加，Shift细调</dd></dl>`,{width:510,height:420,left:160,top:60});
 if(kind==='gamma'){
  const monitorBody=wm.windows.get('monitor').body;monitorBody.classList.add('spectrum-workspace');
  wm.windows.get('monitor').el.classList.add('spectrum-window');
  const controls=monitorBody.querySelector('.software-toolbar');controls.classList.add('spectrum-controls');
  const utilities=document.createElement('div');utilities.className='spectrum-utilities';
  for(const id of ['setup','record'])utilities.append(controls.querySelector(`[data-open=${id}]`));
  controls.append(utilities);
  const nextAction=document.getElementById('monitor-save');
  const footer=document.createElement('div');footer.className='spectrum-footer';footer.append(nextAction);monitorBody.append(footer);
  const power=document.getElementById('computer-power');utilities.prepend(power);
  controls.querySelector('[data-action=start]').classList.add('acquisition-start');
  controls.querySelector('[data-action=clear]').classList.add('acquisition-clear');
  const status=document.createElement('div');status.className='spectrum-condition';
  document.getElementById('monitor-context').before(status);status.append(document.getElementById('monitor-context'),monitorBody.querySelector('.instrument-readings'));
  document.getElementById('apply-roi').parentElement.classList.add('spectrum-roi-tools');
  const spectrum=document.getElementById('spectrum'),features=document.getElementById('feature-tools');spectrum.before(features,document.getElementById('feature-explanation'));
  const provenance=document.createElement('p');provenance.id='spectrum-model-note';provenance.className='muted';provenance.textContent='物理模型仿真，非实测：峰位由137Cs能量与康普顿关系确定，计数含统计涨落；绝对计数率及各成分强度未按本台实机标定。';const model=document.createElement('details');model.className='spectrum-model-details';const modelTitle=document.createElement('summary');modelTitle.textContent='仿真模型说明';model.append(modelTitle,provenance);footer.before(model);
  const advanced=document.createElement('details');advanced.className='gamma-advanced-tools';const summary=document.createElement('summary');summary.textContent='能量定标与分辨率（选做）';advanced.append(summary);const toolbar=document.getElementById('known-energy').closest('.software-toolbar');toolbar.before(advanced);advanced.append(toolbar,document.getElementById('calibration-summary'),document.getElementById('gamma-resolution'));model.before(advanced);footer.before(document.getElementById('feature-summary'));
  const scroll=document.createElement('div');scroll.className='spectrum-scroll';for(const child of [...monitorBody.children])if(child!==footer)scroll.append(child);monitorBody.prepend(scroll);
 }
 // Keep control labels, results and safety feedback; remove authoring explanations throughout the student UI.
 for(const window of wm.windows.values()){
  const body=window.body;
  body.querySelectorAll('p:not([id])').forEach(p=>p.remove());
  body.querySelectorAll('h2:not(#sheet-document-title),h3').forEach(h=>{const table=h.nextElementSibling?.querySelector('table');if(table){const caption=table.createCaption();caption.textContent=h.textContent.replace(/表[1-4]（.*?）：/,'');}h.remove();});
 }
 for(const id of ['monitor','setup','record','scale','analysis','thickness','material-sheet','reference-tables']){
  const body=wm.windows.get(id).body;
  for(const key of ['record-introduction','sample-thickness-origin']){const p=body.querySelector('#'+key);if(p){p.hidden=true;p.setAttribute('aria-hidden','true');}}
 }
 document.getElementById('gamma-resolution').hidden=kind!=='gamma';
 document.getElementById('gamma-preparation').hidden=kind!=='gamma';document.getElementById('rel-preparation').hidden=kind!=='relativity';document.getElementById('feature-tools').hidden=kind!=='gamma';document.getElementById('method-label').hidden=kind!=='relativity';document.getElementById('plot-material-label').hidden=kind!=='gamma';document.getElementById('import-open').hidden=kind!=='relativity';
 if(kind==='relativity'){const log=document.createElement('details');log.id='safety-events';log.hidden=true;log.innerHTML='<summary>安全记录</summary><ul></ul>';wm.windows.get('record').body.querySelector('.record-footer').append(log);}
 if(kind==='gamma')for(const option of [...document.getElementById('source').options])if(!['CS','BG'].includes(option.value))option.remove();
}
