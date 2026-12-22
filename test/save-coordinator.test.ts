import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveCoordinator, SavePort } from '../src/save-coordinator';
function fixture(overrides: Partial<SavePort> = {}) {
 let disk='initial'; const writes:string[]=[],recovered:string[]=[],snapshots:string[]=[];
 const saver=new SaveCoordinator(disk,{isCurrentFile:()=>true,snapshot:async b=>{snapshots.push(b);},process:async update=>{disk=update(disk);writes.push(disk);},recover:async t=>{recovered.push(t);},status:()=>{},...overrides});
 return {saver,writes,recovered,snapshots,get disk(){return disk;},external(t:string){disk=t;}};
}
test('rapid edits coalesce to latest, snapshot original once',async()=>{const f=fixture();f.saver.enqueue('one');f.saver.enqueue('two');await f.saver.enqueue('three');assert.deepEqual(f.writes,['three']);assert.deepEqual(f.snapshots,['initial']);assert.equal(f.saver.pending,false);});
test('edits during a write drain before close and preserve final undo',async()=>{
 let release!:()=>void;const gate=new Promise<void>(r=>release=r);let disk='initial',count=0;const writes:string[]=[];
 const f=fixture({process:async update=>{if(++count===1)await gate;disk=update(disk);writes.push(disk);}});
 f.saver.enqueue('one');await new Promise(r=>setImmediate(r));f.saver.enqueue('two');f.saver.enqueue('initial');const flush=f.saver.settled;release();await flush;assert.deepEqual(writes,['one','initial']);assert.equal(f.saver.base,'initial');
});
test('external conflict preserves external disk and latest local recovery',async()=>{const f=fixture();f.external('external');f.saver.enqueue('one');await f.saver.enqueue('latest');assert.equal(f.disk,'external');assert.deepEqual(f.recovered,['latest']);assert.equal(f.saver.blocked,true);await f.saver.enqueue('ignored');assert.deepEqual(f.writes,[]);});
test('write failure recovers local edit and blocks further writes',async()=>{const f=fixture({process:async()=>{throw Error('offline');}});await f.saver.enqueue('local');assert.deepEqual(f.recovered,['local']);assert.equal(f.saver.base,'initial');assert.equal(f.saver.pending,false);});
test('independent file sessions cannot update one another',async()=>{const a=fixture(),b=fixture();await Promise.all([a.saver.enqueue('a'),b.saver.enqueue('b')]);assert.equal(a.disk,'a');assert.equal(b.disk,'b');});
test('no-op save does not snapshot or write',async()=>{const f=fixture();await f.saver.enqueue('initial');assert.deepEqual(f.writes,[]);assert.deepEqual(f.snapshots,[]);});
test('enqueue from saved notification is flushed too',async()=>{let once=true;const f=fixture({status:s=>{if(s==='saved'&&once){once=false;f.saver.enqueue('late');}}});await f.saver.enqueue('first');assert.deepEqual(f.writes,['first','late']);assert.equal(f.saver.pending,false);});

test('a new file at the same path never inherits an old pending write or snapshot', async () => {
  const f = fixture({ isCurrentFile: () => false });
  await f.saver.enqueue('draft');
  assert.deepEqual(f.snapshots, []);
  assert.deepEqual(f.writes, []);
  assert.deepEqual(f.recovered, ['draft']);
  assert.equal(f.saver.blocked, true);
});

test('recheck identity inside process even if the replacement is byte-identical', async () => {
  let current = true, disk = 'initial';
  const f = fixture({
    isCurrentFile: () => current,
    process: async update => { current = false; disk = update(disk); }
  });
  await f.saver.enqueue('pending');
  assert.equal(disk, 'initial');
  assert.deepEqual(f.recovered, ['pending']);
});
