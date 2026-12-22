import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, serialize } from '../src/model';
import { applyTaskAction, taskProgress } from '../src/tasks';
test('batch convert preserves completed tasks; remove handles every selection and roundtrips',()=>{
 const d=parse('- [x] A <!--ql:id=a-->\n- B <!--ql:id=b-->\n- [ ] C <!--ql:id=c-->\n');
 applyTaskAction(d,new Set(['a','b']),'convert');assert.deepEqual(d.roots.map(n=>n.task),[true,false,false]);
 applyTaskAction(d,new Set(['a','b']),'done');assert.deepEqual(d.roots.map(n=>n.task),[true,true,false]);
 applyTaskAction(d,new Set(['a','b']),'open');assert.deepEqual(d.roots.map(n=>n.task),[false,false,false]);
 applyTaskAction(d,new Set(['a','b']),'remove');assert.deepEqual(parse(serialize(d)).roots.map(n=>n.task),[undefined,undefined,false]);
});
test('aggregate completion updates descendants once and removal preserves children',()=>{
 const d=parse('- [ ] P <!--ql:id=p-->\n  - [ ] A <!--ql:id=a-->\n  - B <!--ql:id=b-->\n    - [ ] C <!--ql:id=c-->\n');
 applyTaskAction(d,new Set(['p','a']),'done');assert.deepEqual(taskProgress(d).get('p'),{done:2,total:2});
 assert.equal(d.roots[0].children[1].task,undefined);
 applyTaskAction(d,new Set(['p']),'remove');assert.equal(d.roots[0].task,undefined);assert.equal(d.roots[0].children[0].task,true);
});

test('convert writes the displayed summary even if child totals did not change', () => {
  const d = parse('- Parent <!--ql:id=p-->\n  - [x] Done\n- [ ] Legacy\n  - [x] Old\n');
  applyTaskAction(d, new Set(['p']), 'convert');
  assert.deepEqual(parse(serialize(d)).roots.map(n => n.task), [true, false]);
  assert.equal(d.roots[0].children[0].task, true);
});

test('converting a parent and a new child includes the newly opened task', () => {
  const d = parse('- Parent <!--ql:id=p-->\n  - [x] Done\n  - Next <!--ql:id=c-->\n');
  applyTaskAction(d, new Set(['p', 'c']), 'convert');
  assert.equal(d.roots[0].task, false);
  assert.deepEqual(taskProgress(d).get('p'), { done: 1, total: 2 });
});
