export function createSessionConfirmation(application,onConfirm){
 const dialog=document.createElement('dialog');dialog.className='session-confirmation';
 dialog.setAttribute('aria-labelledby','end-confirm-title');dialog.setAttribute('aria-describedby','end-confirm-description');
 dialog.innerHTML='<header id="end-confirm-title">提示</header><section><svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M20 3a16 16 0 0 0-10 28l-2 6 8-4A16 16 0 1 0 20 3Z" fill="#dbeaf3"/><path d="M16 14a4.2 4.2 0 1 1 6 3.8c-2 1-2 2-2 4" fill="none" stroke="#4f7893" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="27" r="1.4" fill="#4f7893"/></svg><p id="end-confirm-description">请确认实验数据是否已记录完整、正确</p></section><footer><button type="button" id="confirm-end-session">确认</button><button type="button" id="cancel-end-session">返回实验</button></footer>';
 application.append(dialog);let previousFocus=null;
 const cancel=()=>{dialog.close();previousFocus?.focus();};
 dialog.querySelector('#cancel-end-session').onclick=cancel;
 dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();});
 dialog.querySelector('#confirm-end-session').onclick=()=>{dialog.close();onConfirm();};
 return {show(){if(dialog.open)return;previousFocus=document.activeElement;dialog.showModal();dialog.querySelector('#cancel-end-session').focus();}};
}
