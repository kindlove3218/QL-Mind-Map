import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, serialize, duplicateNode } from '../src/model';
import { filterTree, nodeMarker } from '../src/filters';
import { taskProgress } from '../src/tasks';
const fixture = () => parse('- Plan <!--ql:id=r-->\n  - [x] done <!--ql:id=a;marker=red-->\n  - [ ] open <!--ql:id=b;marker=blue-->\n  - plain <!--ql:id=c-->\n');
const ids=(items: ReturnType<typeof filterTree>):string[]=>items.flatMap(x=>[x.n.id,...ids(x.children)]);
test('task filter retains ancestors, excludes opposite status and ordinary siblings, bypasses folds',()=>{
 const d=fixture(),p=taskProgress(d),folds=new Set(['r']);
 assert.deepEqual(ids(filterTree(d.roots,p,folds,'','done','')),['r','a']);
 assert.deepEqual(ids(filterTree(d.roots,p,folds,'','open','')),['r','b']);
 assert.deepEqual(ids(filterTree(d.roots,p,folds,'','all','')),['r']);
 assert.deepEqual(p.get('r'),{done:1,total:2});
});
test('task status, marker and text filters intersect without including unmatched descendants',()=>{
 const d=fixture(),p=taskProgress(d),c=new Set<string>();
 assert.deepEqual(ids(filterTree(d.roots,p,c,'Plan','open','blue')),['r','b']);
 assert.deepEqual(ids(filterTree(d.roots,p,c,'','done','blue')),[]);
 assert.deepEqual(ids(filterTree(d.roots,p,c,'','all','red')),['r','a']);
});
test('aggregate tasks follow descendants instead of stale checkbox state',()=>{
 const d=parse('- [x] parent <!--ql:id=p-->\n  - [ ] child <!--ql:id=c-->\n'),p=taskProgress(d);
 assert.deepEqual(ids(filterTree(d.roots,p,new Set(),'','done','')),[]);
 assert.deepEqual(ids(filterTree(d.roots,p,new Set(),'','open','')),['p','c']);
});
test('four markers survive save and copy; legacy flags map without rewriting on read',()=>{
 for(const marker of ['red','yellow','green','blue']){
 const d=parse('- A <!--ql:id=a;marker='+marker+'-->\n');
 assert.equal(nodeMarker(parse(serialize(d)).roots[0]),marker);
 assert.equal(nodeMarker(duplicateNode(d.roots[0])),marker);
 }
 const old=parse('- A <!--ql:id=a;now-->\n- B <!--ql:id=b;minor-->\n');
 assert.deepEqual(old.roots.map(nodeMarker),['red','blue']);
 assert.match(serialize(old),/;now/);assert.match(serialize(old),/;minor/);
});
