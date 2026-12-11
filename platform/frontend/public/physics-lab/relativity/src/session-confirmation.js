export function createSessionConfirmation(application,onConfirm){
 const dialog=document.createElement('dialog');dialog.className='session-confirmation';
 dialog.setAttribute('aria-labelledby','end-confirm-title');dialog.setAttribute('aria-describedby','end-confirm-description');
 dialog.innerHTML='<header><span>结束实验</span><button type="button" id="cancel-end-close" aria-label="返回实验">×</button></header><section><h2 id="end-confirm-title">实验数据记录完整、正确了吗？</h2><p id="end-confirm-description">请确认测量数据已记录，并核对实验记录中的数值。</p><p id="end-confirm-records"></p><p class="end-confirm-note">确认后将停止本次实验，保留已有记录。再次操作需要重新开始。</p></section><footer><button type="button" id="cancel-end-session">返回实验</button><button type="button" id="confirm-end-session">确认结束</button></footer>';
 application.append(dialog);let previousFocus=null;
 const cancel=()=>{dialog.close();previousFocus?.focus();};
 dialog.querySelector('#cancel-end-session').onclick=cancel;dialog.querySelector('#cancel-end-close').onclick=cancel;
 dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();});
 dialog.querySelector('#confirm-end-session').onclick=()=>{dialog.close();onConfirm();};
 return {show(count){if(dialog.open)return;previousFocus=document.activeElement;dialog.querySelector('#end-confirm-records').textContent=`本次已记录 ${count} 次测量${count?'':'，请确认是否还需补充数据'}。`;dialog.showModal();dialog.querySelector('#cancel-end-session').focus();}};
}
