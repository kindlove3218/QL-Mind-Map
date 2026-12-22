import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settleAroundBranch} from '../src/collisions';
import {layoutTree} from '../src/layout';
test('settling protects a moved branch and its natural child geometry while clearing collisions',()=>{
 const roots=[{id:'r',children:[{id:'a',children:[{id:'x',children:[]},{id:'y',children:[]}]},{id:'b',children:[]}]}];
 const sizes=new Map(['r','a','b','x','y'].map(id=>[id,{w:100,h:40}]));
 const positions:Record<string,{x:number;y:number}>={a:{x:0,y:110}};
 const before=layoutTree(roots,sizes,positions),changes=settleAroundBranch(roots,before.nodes.map(n=>({...n,parent:null})), 'a');
 for(const [id,y]of changes){const old=positions[id]||{x:0,y:0};positions[id]={x:old.x,y:old.y+y};}
 const after=layoutTree(roots,sizes,positions),by=new Map(after.nodes.map(n=>[n.id,n]));
 for(const id of ['a','x','y'])assert.deepEqual(by.get(id),before.nodes.find(n=>n.id===id));
 for(const a of after.nodes)for(const b of after.nodes)if(a!==b)assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
});
test('moving a whole root keeps its location and separates another root as a unit',()=>{
 const roots=[{id:'r',children:[{id:'a',children:[]}]},{id:'s',children:[{id:'b',children:[]}]}];
 const sizes=new Map(['r','a','s','b'].map(id=>[id,{w:100,h:40}]));
 const positions={s:{x:0,y:-90}};const before=layoutTree(roots,sizes,positions);
 const changes=settleAroundBranch(roots,before.nodes.map(n=>({...n,parent:null})),'s');
 assert.ok((changes.get('r')||0)>0);assert.equal(changes.get('s'),undefined);assert.equal(changes.get('a'),undefined);assert.equal(changes.get('b'),undefined);
});
