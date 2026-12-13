// Dismissible feedback; protection requirements are enforced by the experiment state.
export function createOperationNotice(host,onResolve){
 const layer=document.createElement('div');layer.className='operation-notice';layer.hidden=true;
 layer.innerHTML='<section role="alert" aria-labelledby="operation-notice-title"><header><strong id="operation-notice-title"></strong><button type="button" aria-label="关闭操作提示">×</button></header><p></p><footer><button type="button" class="notice-resolve"></button><button type="button" class="notice-dismiss">知道了</button></footer></section>';
 host.append(layer);let destination='setup';
 const close=()=>{layer.hidden=true;};layer.querySelector('header button').onclick=close;layer.querySelector('.notice-dismiss').onclick=close;
 layer.querySelector('.notice-resolve').onclick=()=>{close();onResolve(destination);};
 return {show(text,severity=''){
  const glove=text.includes('手套'),critical=glove||severity==='critical'||text.startsWith('安全警告：');
  layer.dataset.severity=critical?'critical':'notice';
  layer.querySelector('strong').textContent=glove?(text.includes('摘下')?'安全警告 · 手套已摘下':'安全警告 · 未佩戴防护手套'):critical?(text.includes('防护罩已打开')?'安全警告 · 防护罩已打开':'安全警告 · 已阻止操作'):'请先完成这一步';
  layer.querySelector('p').textContent=text;
  destination=glove?'gloves':critical?'setup':/片厚|登记.*厚度/.test(text)?'thickness':/平滑|ROI|峰|采集/.test(text)&&!/预热|高压|镊子|虚拟源/.test(text)?'monitor':/继续实验/.test(text)?'session-end':'setup';
  layer.querySelector('.notice-dismiss').textContent=critical?'我已知晓':'知道了';
  layer.querySelector('.notice-resolve').textContent={gloves:'定位桌面手套',setup:'打开实验准备',monitor:'打开采集软件',thickness:'去登记片厚','session-end':'查看结束窗口'}[destination];layer.hidden=false;
 },close,unlock:close};
}
