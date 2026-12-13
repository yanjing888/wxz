const labelForMaterial=m=>({Fe:'钢块',Al:'Al块',Pb:'Pb块',Cu:'铜块'}[m]);
export async function populateMaterialSheet(host){
 const data=globalThis.__PHYSICS_LAB_OFFLINE__?.materials||await fetch('assets/reference/material-parameters.json').then(res=>{if(!res.ok)throw Error('材料参数表加载失败');return res.json();});
 document.getElementById('sheet-document-title').textContent=data.title;
 document.getElementById('sheet-document-date').textContent=data.date+' · 样品参数记录';
 const columns=[['片号','','plate'],['长 L','mm','length'],['宽 W','mm','width'],['面积 S','mm²','area'],['质量 M','g','mass'],['计算 D','mm','calculated'],['实测 D','mm','measured'],['累计 X','mm','cumulativeOriginal']];
 const documentBody=document.createElement('div');documentBody.className='sheet-original-layout';host.replaceChildren(documentBody);
 for(const [material,label]of [['Fe','钢块 Fe'],['Al','铝块 Al'],['Pb','铅块 Pb'],['Cu','铜块 Cu']]){
  const rows=data.rows.filter(r=>r.material===material);
  const panel=document.createElement('section');panel.className='sheet-material-panel';panel.id='sheet-panel-'+material;
  const viewport=document.createElement('div');viewport.className='sheet-table-viewport';
  const table=document.createElement('table');table.className='record-table material-parameters-table';table.createCaption().textContent=label+'几何尺寸与厚度';
  const head=document.createElement('thead'),tr=document.createElement('tr');for(const [columnIndex,[label,unit]]of columns.entries()){const th=document.createElement('th');th.scope='col';th.append(document.createTextNode(columnIndex===0?labelForMaterial(material):label));if(unit){const u=document.createElement('span');u.className='sheet-unit';u.textContent=unit;th.append(u);}tr.append(th);}head.append(tr);table.append(head);
  const body=document.createElement('tbody');for(const r of rows){const row=document.createElement('tr');row.dataset.material=r.material;row.dataset.plate=r.plate;
   for(const [,,key]of columns){const cell=document.createElement('td');cell.textContent=r[key]==null?'待核对':String(r[key]);if(r[key]==null){cell.title=r.note||'原件字迹模糊，待核对';cell.className='uncertain-value';}row.append(cell);}body.append(row);
  }table.append(body);viewport.append(table);panel.append(viewport);documentBody.append(panel);
 }
 const notes=document.createElement('details');notes.className='sheet-reference-notes';const summary=document.createElement('summary');summary.textContent='数据说明与密度参考';notes.append(summary);
 for(const text of ['密度参考：钢块7.83，黄铜块8.31，实际Fe 7.89，Cu 8.9。','模糊原始值标为待核对。Al、Pb原表各7片，桌面库存与表格一致：钢10、铝7、铅7、铜10。',data.footerNote]){const p=document.createElement('p');p.textContent=text;notes.append(p);}host.append(notes);return data;
}
