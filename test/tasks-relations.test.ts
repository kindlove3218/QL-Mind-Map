import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse,serialize,allNodes,moveNode,duplicateNode} from '../src/model';
import {taskProgress} from '../src/tasks';
import {resolveFreeDrop} from '../src/drag';

test('tasks use standard Markdown checkboxes and terminal tasks are counted once',()=>{
 const doc=parse('- [ ] Trip <!--ql:id=r-->\n  - [x] Tickets <!--ql:id=a-->\n  - [ ] Packing <!--ql:id=b-->\n    - [x] Passport <!--ql:id=c-->\n    - [ ] Clothes <!--ql:id=d-->\n  - Ideas <!--ql:id=e-->\n');
 assert.deepEqual(taskProgress(doc).get('r'),{done:2,total:3});
 assert.deepEqual(taskProgress(doc).get('b'),{done:1,total:2});
 assert.deepEqual(taskProgress(doc).get('e'),{done:0,total:0});
 const text=serialize(doc);assert.ok(text.includes('- [x] Passport'));assert.deepEqual(parse(text),doc);
 assert.equal(duplicateNode(doc.roots[0]).children[0].task,true);
});
test('relations roundtrip unicode labels, preserve identity through moves and exclude deleted endpoints',()=>{
 const doc=parse('- R <!--ql:id=r-->\n  - A <!--ql:id=a-->\n- S <!--ql:id=s-->\n');
 doc.relations=[{id:'edge',from:'a',to:'s',label:'依赖 → 支持 <!--文字-->\n说明'}];
 const text=serialize(doc);assert.deepEqual(parse(text).relations,doc.relations);assert.equal(serialize(parse(text)),text);
 assert.ok(moveNode(doc,'a','s','child'));assert.deepEqual(parse(serialize(doc)).relations,doc.relations);
 doc.roots[1].children=[];assert.equal(parse(serialize(doc)).relations,undefined);
 assert.equal(allNodes(doc).length,2);
});
test('attachment zone is explicit and excludes a moving node and its descendants',()=>{
 const boxes=[{id:'r',parent:null,left:0,top:0,width:100,height:40},{id:'s',parent:null,left:200,top:100,width:100,height:40}];
 assert.deepEqual(resolveFreeDrop(240,120,boxes,new Set(['r'])),{id:'s',position:'child'});
 assert.deepEqual(resolveFreeDrop(280,120,boxes,new Set(['r'])),{id:'s',position:'child'});
 assert.equal(resolveFreeDrop(280,120,boxes,new Set(['r','s'])),null);
 assert.equal(resolveFreeDrop(280,160,boxes,new Set(['r'])),null);
});

test('attachment prefers direct hit, tolerates edge jitter and releases outside padding',()=>{
 const boxes=[{id:'a',parent:null,left:100,top:100,width:100,height:40},{id:'b',parent:null,left:210,top:100,width:100,height:40}];
 assert.equal(resolveFreeDrop(205,120,boxes,new Set(),12,'a')?.id,'a');
 assert.equal(resolveFreeDrop(215,120,boxes,new Set(),12,'a')?.id,'b');
 assert.equal(resolveFreeDrop(150,160,boxes,new Set(),12,'a'),null);
 for(const zoom of [.5,1,2]) {
  const b=boxes.map(b=>({...b,left:b.left*zoom,top:b.top*zoom,width:b.width*zoom,height:b.height*zoom}));
  assert.equal(resolveFreeDrop(150*zoom,120*zoom,b,new Set())?.id,'a');
 }
});
