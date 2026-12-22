import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layoutTree,LayoutTree} from '../src/layout';
const tree:LayoutTree[]=[{id:'r',children:[{id:'a',children:[]},{id:'b',children:[{id:'c',children:[]}]}]}];
const sizes=new Map(['r','a','b','c'].map(id=>[id,{w:100,h:40}]));
test('layout balances parent and preserves standard spacing without mutating inputs',()=>{
 const before=JSON.stringify(tree);const out=layoutTree(tree,sizes);const by=new Map(out.nodes.map(n=>[n.id,n]));
 assert.deepEqual(by.get('r'),{id:'r',w:100,h:40,x:50,y:84});
 assert.equal(by.get('a')!.y,50);assert.equal(by.get('b')!.y,118);assert.equal(by.get('a')!.x,238);assert.equal(by.get('c')!.x,426);
 assert.equal(JSON.stringify(tree),before);assert.equal(out.edges.length,7);
});
test('child edges meet measured boundaries and outgoing stem uses next-level color',()=>{
 const out=layoutTree(tree,new Map([...sizes].map(([id,s])=>[id,{...s,w:id==='b'?320:100,h:id==='a'?120:40}])));
 const by=new Map(out.nodes.map(n=>[n.id,n]));for(const e of out.edges.filter(e=>!e.stem)){const from=by.get(e.from)!,to=by.get(e.to)!;assert.deepEqual(e.points,[from.x+from.w+40,from.y+from.h/2,to.x,to.y+to.h/2]);}
 assert.equal(out.edges.find(e=>e.color)?.color,'a');
});
test('free placement propagates to descendants and folding offset stays on its root',()=>{
 const base=layoutTree(tree,sizes),moved=layoutTree(tree,sizes,{b:{x:80,y:-30}},{r:25});
 for(let i=0;i<base.nodes.length;i++){const a=base.nodes[i],b=moved.nodes[i];const branch=['b','c'].includes(a.id);assert.equal(b.x-a.x,branch?80:0);assert.equal(b.y-a.y,branch?-5:25);}
});
test('multiple roots and large trees produce finite non-overlapping node boxes',()=>{
 const roots=Array.from({length:20},(_,i)=>({id:'r'+i,children:Array.from({length:20},(_,j)=>({id:i+'-'+j,children:[]}))}));
 const all=roots.flatMap(r=>[r,...r.children]);const out=layoutTree(roots,new Map(all.map(n=>[n.id,{w:100,h:40}])));
 assert.equal(out.nodes.length,420);for(const a of out.nodes){assert.ok(Number.isFinite(a.x)&&Number.isFinite(a.y));for(const b of out.nodes)if(a!==b)assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);}
});
