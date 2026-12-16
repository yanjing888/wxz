// Admission belongs to an attempt, never to a browser-wide “read” flag.
export const ENTRY_SECONDS=10;
export function hasEntryAcknowledgement(state){
 const ack=state.entryAcknowledgement;
 const revision=state.kind==='relativity'?'admission-r5-scene':'admission-r3-no-door';
 return !!ack&&ack.attemptId===state.attemptId&&ack.minimumReadSeconds>=ENTRY_SECONDS&&ack.revision===revision;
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
