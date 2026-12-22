import test from 'node:test';
import assert from 'node:assert/strict';
import { EditSession } from '../src/edit-session';
import { moveNode, serialize } from '../src/model';
import { separateOverlaps, type LayoutBox } from '../src/collisions';
import { SaveCoordinator } from '../src/save-coordinator';

const source = '- A <!--ql:id=a-->\n  - B <!--ql:id=b-->\n- C <!--ql:id=c-->\n';

test('parent index follows moves, undo, redo and snapshots', () => {
  const s = new EditSession(source);
  assert.equal(s.parents.get('b'), 'a');
  const moved = s.change(() => { moveNode(s.doc, 'b', 'c'); });
  assert.equal(s.parents.get('b'), 'c');
  s.step(false);
  assert.equal(s.parents.get('b'), 'a');
  assert.equal(s.step(true), moved);
  const snapshot = '- [ ] New <!--ql:id=n-->\n  - [x] Done <!--ql:id=m-->\n';
  s.change(() => s.replace(snapshot));
  assert.equal(s.nodes.has('b'), false);
  assert.equal(s.progress.get('n')?.done, 1);
  assert.equal(s.nodes.get('n')?.task, false);
  assert.equal(s.step(false), moved);
  assert.equal(s.parents.get('b'), 'c');
});

test('attachment and title on separate nodes retain both revisions, including after undo/redo', () => {
  const s = new EditSession(source);
  s.change(() => { s.nodes.get('a')!.detail.push('\t![[sample.png]]'); });
  const both = s.change(() => { s.nodes.get('b')!.text = 'edited'; })!;
  assert.match(both, /edited/);
  assert.match(both, /sample\.png/);
  assert.match(s.step(false)!, /sample\.png/);
  assert.equal(s.step(true), both);
  assert.equal(s.change(() => {}), undefined);
  assert.equal(serialize(s.doc), both);
});

test('user edits after an external reload snapshot the fresh baseline', async () => {
  const snapshots: string[] = [];
  let disk = 'A';
  const saver = new SaveCoordinator(disk, {
    isCurrentFile: () => true,
    snapshot: async base => { snapshots.push(base); },
    process: async edit => { disk = edit(disk); },
    status: () => {}, recover: async () => assert.fail('unexpected recovery')
  });
  await saver.enqueue('B');
  disk = 'external';
  saver.acceptExternal(disk);
  await saver.enqueue('C');
  assert.deepEqual(snapshots, ['A', 'external']);
  assert.equal(disk, 'C');
});

// Deliberately independent, exhaustive reference for the vertical bucket index.
function exhaustive(boxes: LayoutBox[], gap: number) {
  const moved = new Map<string, number>();
  const settled: LayoutBox[] = [];
  for (const original of boxes) {
    const node = { ...original };
    for (let parent = node.parent; parent; ) {
      node.y += moved.get(parent) || 0;
      parent = settled.find(p => p.id === parent)!.parent;
    }
    const start = node.y;
    while (true) {
      const conflicts = settled.filter(p =>
        node.x + node.w + gap > p.x && node.x < p.x + p.w + gap &&
        node.y + node.h + gap > p.y && node.y < p.y + p.h + gap);
      if (!conflicts.length) break;
      node.y = Math.max(...conflicts.map(p => p.y + p.h + gap));
    }
    if (node.y !== start) moved.set(node.id, node.y - start);
    settled.push(node);
  }
  return moved;
}

test('spatial index matches exhaustive layout for 100 trees, boundaries and tall groups', () => {
  let seed = 11;
  const pick = (n: number) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
  for (let trial = 0; trial < 100; trial++) {
    const boxes = Array.from({ length: 48 }, (_, i) => ({
      id: String(i), parent: i && pick(4) ? String(pick(i)) : null,
      x: pick(1200) - 500, y: pick(2400) - 1200,
      w: pick(400) + 20, h: trial % 5 === 0 && i === 12 ? 7000 : pick(120) + 10
    }));
    const gap = pick(40);
    assert.deepEqual(separateOverlaps(boxes, gap), exhaustive(boxes, gap));
  }
});

test('late dialogs and attachments cannot target a replacement with the same ID', () => {
  const s = new EditSession(source);
  const a = s.nodes.get('a')!;
  const prior = [...a.detail];
  s.change(() => { a.text = 'updated title'; });
  assert.equal(s.isCurrent(a, prior), true);
  s.change(() => { a.detail.push('\t![[example.png]]'); });
  assert.equal(s.isCurrent(a), true);
  assert.equal(s.isCurrent(a, prior), false);
  s.step(false);
  assert.equal(s.isCurrent(a), false);
  assert.equal(new EditSession(source).isCurrent(a), false);
  const restored = s.nodes.get('a')!;
  s.replace(source);
  assert.equal(s.isCurrent(restored, prior), false);
});
