export function gammaRecords(rows,value){
 const box=document.createElement('div'),table=document.createElement('table');table.className='record-table gamma-measurements';
 const labels=[['材料类别','material'],['金属片数','plateCount'],['峰值 I','net'],['单片厚度 / mm','singleThickness'],['总厚度 x / mm','thickness']];
 const head=document.createElement('thead'),hr=document.createElement('tr');for(const [label]of labels){const th=document.createElement('th');th.textContent=label;th.scope='col';if(label==='峰值 I')th.title='净全能峰面积';hr.append(th);}head.append(hr);table.append(head);
 const body=document.createElement('tbody');
 for(const r of rows){const tr=document.createElement('tr');tr.dataset.material=r.material;tr.dataset.recordId=r.id;tr.classList.toggle('latest-record',r===rows.at(-1));for(const [,key]of labels){const td=document.createElement('td'),v=value(r,key);td.textContent=typeof v==='string'?v:Number.isFinite(v)?v.toFixed(['plateCount','net'].includes(key)?0:2):'—';tr.append(td);}body.append(tr);}
 if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.textContent='暂无测量记录';tr.append(td);body.append(tr);}table.append(body);box.append(table);box.className='gamma-records';
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='采集明细';details.append(summary);
 const extra=document.createElement('table');extra.className='record-table';
 const cols=[['材料','material'],['片数','plateCount'],['时间 / s','time'],['峰顶单道计数','peakCount'],['I / s⁻¹','rate'],['σI / s⁻¹','sigmaRate'],['ln(I/I₀)','lnRatio']];
 const row=(cells,tag)=>{const tr=document.createElement('tr');for(const text of cells){const td=document.createElement(tag);td.textContent=text;tr.append(td);}extra.append(tr);};
 row(cols.map(([label])=>label),'th');for(const r of rows)row(cols.map(([,key])=>{const v=value(r,key);return typeof v==='string'?v:Number.isFinite(v)?v.toFixed(['plateCount','peakCount'].includes(key)?0:key==='time'?2:4):'—';}),'td');details.append(extra);box.append(details);return box;
}
