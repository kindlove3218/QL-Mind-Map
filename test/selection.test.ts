import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse,serialize} from '../src/model';
import {deleteSelection,intersects} from '../src/selection';
test('marquee uses viewport intersections with reversed-direction rectangle normalization by caller',()=>{
 assert.ok(intersects({left:10,top:10,right:100,bottom:100},{left:90,top:20,right:120,bottom:30}));
 assert.ok(!intersects({left:10,top:10,right:100,bottom:100},{left:110,top:20,right:120,bottom:30}));
});
test('batch delete removes overlapping parent/child once and preserves unselected branches',()=>{
 const d=parse('- Root\n  - A\n    - child\n  - B\n  - C\n');const [a,b,c]=d.roots[0].children;
 deleteSelection(d,new Set([a.id,a.children[0].id,b.id]));assert.deepEqual(d.roots[0].children.map(n=>n.id),[c.id]);assert.equal(parse(serialize(d)).roots[0].children[0].text,'C');
});
test('batch delete always retains a root and only deletes explicitly selected descendants of protected root',()=>{
 const d=parse('- Root\n  - A\n  - B\n- Other\n');const root=d.roots[0];deleteSelection(d,new Set([root.id,root.children[0].id,d.roots[1].id]));assert.equal(d.roots.length,1);assert.equal(d.roots[0].children[0].text,'B');
});
