import {test} from 'node:test';import assert from 'node:assert/strict';import {separateOverlaps} from '../src/collisions';
test('pushes overlapping subtree without changing its internal spacing',()=>{const d=separateOverlaps([{id:'a',parent:null,x:0,y:0,w:300,h:80},{id:'b',parent:null,x:100,y:30,w:60,h:40},{id:'c',parent:'b',x:400,y:30,w:60,h:40}]);assert.equal(d.get('b'),68);assert.equal(d.has('c'),false);});
test('separates cascaded overlaps and leaves distant nodes alone',()=>{const d=separateOverlaps([{id:'a',parent:null,x:0,y:0,w:60,h:40},{id:'b',parent:null,x:0,y:10,w:60,h:40},{id:'c',parent:null,x:0,y:20,w:60,h:40},{id:'d',parent:null,x:500,y:0,w:60,h:40}]);assert.equal(d.get('b'),48);assert.equal(d.get('c'),96);assert.equal(d.has('d'),false);});

test('drag preview yields before release and returns when the branch leaves',async()=>{
 const {previewAvoidance}=await import('../src/collisions');
 const boxes=[{id:'a',parent:null,x:0,y:0,w:80,h:40},{id:'b',parent:null,x:200,y:0,w:80,h:40},{id:'c',parent:'b',x:350,y:0,w:80,h:40}];
 const near=previewAvoidance(boxes,new Set(['a']),200,0);
 assert.equal(near.get('b')?.y,58);assert.equal(near.get('c')?.y,58);
 assert.deepEqual(near.get('a'),{x:200,y:0});
 const away=previewAvoidance(boxes,new Set(['a']),0,200);
 assert.equal(away.get('b')?.y,0);assert.equal(away.get('c')?.y,0);
});
