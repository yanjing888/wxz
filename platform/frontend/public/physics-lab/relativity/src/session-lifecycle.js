// Admission belongs to an attempt, never to a browser-wide “read” flag.
export function hasEntryAcknowledgement(state){
 return state.entryAcknowledgement?.attemptId===state.attemptId||state.events?.some(e=>e.action==='entry-rules-acknowledged'&&e.minimumReadSeconds>=15);
}
export function restartAttempt(storage,key,state,makeState){
 if(!state.sessionEnded)throw Error('请先结束当前实验');
 // Write the immutable backup first. A failed write must leave the current attempt intact.
 const archiveKey=`${key}-attempt-${state.attemptId}`;
 storage.setItem(archiveKey,JSON.stringify({...state,running:false,manipulating:false}));
 const next=makeState();
 storage.setItem(key,JSON.stringify(next));
 return next;
}
