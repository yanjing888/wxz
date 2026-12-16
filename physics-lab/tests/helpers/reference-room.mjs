import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// Legacy room tests cover the reference export, independent of both student packages.
// Read the export itself so running the Blender tools beforehand is unnecessary.
export function referenceRoom(kind) {
  const read=path=>readFileSync(new URL('../../'+path,import.meta.url));
  const model='assets/models/'+kind;
  const {assetRevision,roomEnvironment:room}=JSON.parse(read(model+'.json'));
  const data=read(model+'.glb');
  assert.equal(createHash('sha256').update(data).digest('hex').slice(0,16),assetRevision,kind+' reference export changed');
  const {nodes}=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  assert.ok(nodes.some(n=>n.name.startsWith('static_WEB_实验台_')),kind+' bench missing');
  for(const role of ['computer','power',kind==='gamma'?'hv':'probe']){
    assert.ok(nodes.some(n=>n.extras?.interaction===role),kind+' missing '+role);
  }
  const formulaSource=read('authoring/reference-laboratory-room-r7.py').toString('utf8');
  return {room,nodes,formulaSource};
}
