import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDrop, DropBox } from '../src/drag';
import { parse, moveNode, serialize } from '../src/model';
const boxes: DropBox[] = [
  { id: 'a', parent: 'root', left: 200, top: 50, width: 120, height: 40 },
  { id: 'b', parent: 'root', left: 200, top: 300, width: 120, height: 40 },
  { id: 'c', parent: 'b', left: 400, top: 350, width: 120, height: 40 },
];
const excluded = new Set(['a']);
test('vertical whitespace drop reorders below tall sibling branches without a modifier', () => {
  assert.deepEqual(resolveDrop(245, 500, boxes, boxes[0], excluded), { id: 'b', position: 'after' });
  assert.deepEqual(resolveDrop(245, 250, boxes, boxes[0], excluded), { id: 'b', position: 'before' });
});
test('left side of a sibling reorders; right center explicitly reparents', () => {
  assert.deepEqual(resolveDrop(245, 305, boxes, boxes[0], excluded), { id: 'b', position: 'before' });
  assert.deepEqual(resolveDrop(245, 325, boxes, boxes[0], excluded), { id: 'b', position: 'after' });
  assert.deepEqual(resolveDrop(310, 320, boxes, boxes[0], excluded), { id: 'b', position: 'child' });
});
test('descendant, self and unrelated whitespace are invalid', () => {
  assert.equal(resolveDrop(220, 60, boxes, boxes[0], excluded), null);
  assert.equal(resolveDrop(420, 370, boxes, boxes[1], new Set(['b','c'])), null);
  assert.equal(resolveDrop(900, 500, boxes, boxes[0], excluded), null);
});
test('hit testing is invariant under zoom and canvas translation', () => {
  for (const scale of [.2, .7, 1.15, 3]) {
    const transformed = boxes.map(b => ({ ...b, left: b.left * scale + 100, top: b.top * scale - 40, width: b.width * scale, height: b.height * scale }));
    assert.deepEqual(resolveDrop(245 * scale + 100, 500 * scale - 40, transformed, transformed[0], excluded), { id: 'b', position: 'after' });
  }
});
test('reorder retains branch, IDs and notes through save/reopen and handles upward moves', () => {
  const doc = parse('- root\n\t- A\n\t\t- child\n\t- B\n\t- C\n');
  const [a,b,c] = doc.roots[0].children;
  a.detail = ['\tnotes'];
  assert.ok(moveNode(doc, a.id, c.id, 'after'));
  const loaded = parse(serialize(doc));
  assert.deepEqual(loaded.roots[0].children.map(n => n.id), [b.id,c.id,a.id]);
  assert.equal(loaded.roots[0].children[2].children[0].text, 'child');
  assert.ok(moveNode(loaded, a.id, b.id, 'before'));
  assert.deepEqual(loaded.roots[0].children.map(n => n.id), [a.id,b.id,c.id]);
});
