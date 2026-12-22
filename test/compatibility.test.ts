import test from 'node:test';
import assert from 'node:assert/strict';
import { copyBranches, node, parse, serialize, template } from '../src/model';
import { archiveMap, relocateMaps, addSnapshot, type Preferences } from '../src/storage';
import { syncChangedSummaries, taskProgress } from '../src/tasks';

test('literal titles survive two saves, including tasks and metadata collisions', () => {
  for (const text of ['[x]ray', '[X] notes', '[ ]', ' [ ] ', '<!--ql:id=b-->', '<!--color:red-->', 'a &lt; <br>\nb', '  left\t', '&#91; &amp;']) {
    for (const task of [undefined, true, false]) {
      const doc = parse(template('Root'));
      const title = node(text);
      title.task = task;
      doc.roots.push(title);
      const saved = serialize(doc);
      const again = parse(saved).roots[1];
      assert.deepEqual([again.id, again.text, again.task], [title.id, text, task]);
      assert.equal(serialize(parse(saved)), saved);
    }
  }
  assert.equal(parse('- [x]ray').roots[0].task, undefined);
  assert.equal(parse('- [X] task').roots[0].task, true);
});

test('reserved note delimiters and example lists remain literal note text', () => {
  const d = parse('- Root\n  - Inner\n');
  const lines = ['\t<!--ql-note-->', '\t<!--/ql-note-->', '\t- literal', '\t<!--ql-note-text:test-->', '\t~~~', '\t<!--/ql-note-->', '\t~~~'];
  d.roots[0].children[0].detail = lines;
  assert.deepEqual(parse(serialize(d)).roots, d.roots);
});

test('branch copy remaps internal relation IDs without copying external links', () => {
  const d = parse('- A <!--ql:id=a-->\n  - B <!--ql:id=b-->\n- C <!--ql:id=c-->');
  d.relations = [{ id: 'one', from: 'a', to: 'b', label: 'test', offset: { x: 2, y: 3 } },
    { id: 'two', from: 'a', to: 'c', label: 'external' }];
  const [copy] = copyBranches(d, [d.roots[0]], d.relations);
  d.roots.push(copy);
  assert.equal(d.relations.length, 3);
  const relation = d.relations[2];
  assert.deepEqual([relation.from, relation.to], [copy.id, copy.children[0].id]);
  assert.notEqual(relation.id, d.relations[0].id);
  assert.deepEqual(parse(serialize(d)).relations, d.relations);
});

test('task changes sync parent checkboxes but leave unrelated old summaries alone', () => {
  const d = parse('- [ ] Root\n  - [ ] Task\n- [ ] Other\n  - [x] Existing');
  const old = taskProgress(d);
  d.roots[0].children[0].task = true;
  syncChangedSummaries(d, old);
  assert.equal(d.roots[0].task, true);
  assert.equal(d.roots[1].task, false);
});

const prefs = (): Preferences => ({ files:{}, history:{}, theme:'auto', folder:'', autoOpen:true });
test('delete/recreate keeps the old snapshots separate and retains their view', () => {
  const p = prefs();
  p.files['a.md'] = { collapsed: ['parent'] };
  addSnapshot(p, 'a.md', 'old', 'test');
  assert.ok(archiveMap(p, 'a.md'));
  assert.ok(!archiveMap(p, 'a.md'));
  addSnapshot(p, 'a.md', 'new', 'test');
  assert.deepEqual(p.history['a.md'].map(s=>s.text), ['new']);
  assert.equal(p.archived?.[0].snapshots[0].text, 'old');
  assert.deepEqual(p.archived?.[0].prefs?.collapsed, ['parent']);
});

test('folder rename is boundary aware; target collisions preserve archived data', () => {
  const p = prefs();
  for (const k of ['a/n.md','abc/n.md','b/n.md']) addSnapshot(p, k, k, 'test');
  assert.equal(relocateMaps(p, 'u.md', 'z.md', false), false);
  assert.equal(relocateMaps(p, 'a', 'b', true), true);
  assert.equal(p.history['b/n.md'][0].text, 'a/n.md');
  assert.equal(p.history['abc/n.md'][0].text, 'abc/n.md');
  assert.equal(p.archived?.[0].snapshots[0].text, 'b/n.md');
});

test('history deduplicates and retains the last 30 versions', () => {
  const p = prefs();
  for(let i=0; i<35; i++) addSnapshot(p, 'map.md', String(i), 'history');
  assert.equal(addSnapshot(p, 'map.md', '34', 'repeat'), false);
  assert.equal(p.history['map.md'].length, 30);
  assert.equal(p.history['map.md'][0].text, '5');
});

test('legacy notes containing examples of the escape syntax stay verbatim', () => {
  const lines = ['<!--ql-note-text:preview-->', '<!--ql-note-text:%41-->', '<!--ql-note-text:%zz-->'];
  const d = parse(['- Example', '\t<!--ql-note-->', ...lines, '\t<!--/ql-note-->', ''].join('\n'));
  assert.deepEqual(d.roots[0].detail, lines);
  assert.deepEqual(parse(serialize(d)).roots[0].detail, lines);
});
