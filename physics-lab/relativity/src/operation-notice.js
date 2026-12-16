const labels={
  dose:'查看剂量仪',ppe:'定位穿戴区',cabinet:'定位放射源柜',source:'定位源位',
  cover:'定位透明罩开关',setup:'打开仪器设置',monitor:'打开采集软件',thickness:'去登记片厚','session-end':'查看结束窗口'
};

// Older instrument errors have only a message. Prefer the target supplied by Lab.
function resolveTarget(text,critical){
  if(/源柜|柜门|开柜/.test(text))return 'cabinet';
  if(/源位|取出.*源|先移出/.test(text)&&!/接线|定标|真空/.test(text))return 'source';
  if(/手套|防护服|防护帽|穿戴/.test(text))return 'ppe';
  if(text.includes('剂量仪'))return 'dose';
  if(critical)return 'setup';
  if(/片厚|登记.*厚度/.test(text))return 'thickness';
  if(/平滑|ROI|峰|采集/.test(text)&&!/预热|高压|镊子|虚拟源/.test(text))return 'monitor';
  return /继续实验/.test(text)?'session-end':'setup';
}

function recoveryHint(destination,text){
  if(destination==='cover')return '点击模型上的透明罩把手，或在仪器设置中点击“打开透明罩”。';
  if(destination==='ppe')return '在穿戴区点击柜中缺少的防护用品，穿戴齐全后再试。';
  if(destination==='dose')return text.includes('恢复监测')
    ?'打开剂量仪窗口，点击“恢复监测并继续实验”。'
    :'定位到剂量仪，按红色电源键开机，确认仪表开始显示读数。';
  if(destination==='cabinet'&&/打开.*柜/.test(text))return '定位到放射源柜，点击柜门。取出虚拟源后再点击柜门关闭。';
  if(destination==='cabinet'&&text.includes('取出'))return '点击柜内标有 ¹³⁷Cs 的虚拟源，再点击柜门关闭。';
  if(destination==='cabinet'&&/关好|关闭|未关/.test(text))return '点击场景中敞开的柜门，确认柜门已关。';
  if(destination==='source'&&text.includes('取出'))return '停止采集后，点击仪器中已装入的虚拟源。';
  return '';
}

// The Lab rejects unsafe actions. Acknowledging a warning never changes the experiment.
export function createOperationNotice(host,onResolve){
  const layer=document.createElement('div');
  layer.className='operation-notice';
  layer.hidden=true;
  layer.innerHTML=`
    <section role="alert" aria-atomic="true" aria-labelledby="operation-notice-title">
      <header>
        <svg class="notice-danger-icon" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
          <path d="M13.6 5.3a2.8 2.8 0 0 1 4.8 0L30 25.2a2.7 2.7 0 0 1-2.4 4H4.4a2.7 2.7 0 0 1-2.4-4Z" fill="none" stroke="currentColor" stroke-width="2.4"/>
          <path d="M16 12v7m0 4.5v.2" stroke="currentColor" stroke-linecap="round" stroke-width="3.2"/>
        </svg>
        <strong id="operation-notice-title"></strong>
        <button type="button" aria-label="关闭操作提示">×</button>
      </header>
      <p></p>
      <div class="notice-recovery"></div>
      <footer>
        <button type="button" class="notice-resolve"></button>
        <button type="button" class="notice-dismiss">知道了</button>
      </footer>
    </section>`;
  host.append(layer);
  const title=layer.querySelector('strong'),content=layer.querySelector('p');
  const recovery=layer.querySelector('.notice-recovery');
  const resolve=layer.querySelector('.notice-resolve'),dismiss=layer.querySelector('.notice-dismiss');
  const warningVisible=()=>!layer.hidden&&layer.dataset.severity==='critical';
  const hide=()=>{layer.hidden=true;};
  layer.querySelector('header button').onclick=hide;
  dismiss.onclick=hide;
  resolve.onclick=()=>{hide();onResolve(layer.dataset.destination);};

  function show(text,severity='',target){
    const critical=severity==='critical'||text.startsWith('安全警告：');
    if(warningVisible()&&!critical)return false;
    const destination=Object.hasOwn(labels,target)?target:resolveTarget(text,critical);
    layer.dataset.severity=critical?'critical':'notice';
    layer.dataset.destination=destination;
    title.textContent=text.startsWith('安全警告：')?'安全警告 · 已阻止操作':critical?'必要步骤未完成 · 已阻止操作':'请先完成这一步';
    const detail=text.replace(/^安全警告：/,'');
    const danger=critical&&detail.match(/^.{1,12}危险[！!]/)?.[0];
    if(danger){
      const hazard=document.createElement('b');
      hazard.textContent=danger;
      content.replaceChildren(hazard,detail.slice(danger.length));
    }else content.textContent=detail;
    recovery.textContent=critical?recoveryHint(destination,text):'';
    dismiss.textContent=critical?'我已知晓':'知道了';
    resolve.textContent=destination==='dose'&&text.includes('开启')?'定位剂量仪':labels[destination];
    layer.hidden=false;
    return true;
  }
  return {
    show,
    get critical(){return warningVisible();},
    close(){if(!warningVisible())hide();}
  };
}
