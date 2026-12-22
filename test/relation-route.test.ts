import {test} from 'node:test';
import assert from 'node:assert/strict';
import {relationRoute} from '../src/relation-route';
test('relations reserve horizontal tree and fold ports and approach vertically',()=>{
 const a={x:0,y:100,w:100,h:60},b={x:300,y:0,w:100,h:60};const r=relationRoute(a,b);
 assert.equal(r.sx,50);assert.equal(r.sy,97);assert.equal(r.tx,350);assert.equal(r.ty,63);
 assert.ok(r.d.endsWith('L 350 63'));
 const lateral=relationRoute(a,{...b,y:100});assert.equal(lateral.ty,97);
});
test('control midpoint tracks exact drag offset and ports distribute connections',()=>{
 const a={x:0,y:0,w:100,h:60},b={x:300,y:250,w:100,h:60};const r=relationRoute(a,b),m=relationRoute(a,b,{x:80,y:-45});
 assert.ok(Math.abs(m.mx-r.mx-80)<1e-8);assert.ok(Math.abs(m.my-r.my+45)<1e-8);assert.equal(m.tx,r.tx);assert.equal(m.ty,r.ty);
 assert.notEqual(relationRoute(a,b,undefined,.35).sx,relationRoute(a,b,undefined,.65).sx);
});
