import test from 'node:test';
import assert from 'node:assert/strict';
import { recoveryText } from '../src/edit-session';
import { parse, serialize, locate } from '../src/model';
import { deleteSelection, visibleSelection, hiddenDeletions } from '../src/selection';
import { SaveCoordinator } from '../src/save-coordinator';

const tree = () => parse('- Root <!--ql:id=r-->\n  - Hidden <!--ql:id=a-->\n    - Child <!--ql:id=c-->\n  - Visible <!--ql:id=b-->\n');

test('filtered batch acts only on members still visible', () => {
  const doc = tree();
  const selected = visibleSelection('a', new Set(['a', 'b']), new Set(['r', 'b']));
  assert.equal(selected.primary, 'b');
  deleteSelection(doc, selected.ids);
  assert.ok(locate(doc, 'c'));
  assert.ok(!locate(doc, 'b'));
});

test('folding the only target leaves no implicit deletion target', () => {
  const s = visibleSelection('c', new Set(['c']), new Set(['r', 'a']));
  assert.equal(s.primary, '');
  assert.equal(s.ids.size, 0);
  assert.equal(visibleSelection('c', new Set(), new Set()).primary, '');
});

test('deleting an explicitly selected parent still deletes its subtree', () => {
  const doc = tree();
  deleteSelection(doc, visibleSelection('a', new Set(['a']), new Set(['a'])).ids);
  assert.ok(!locate(doc, 'c'));
  assert.ok(locate(doc, 'b'));
});

test('a blocked write includes the next inline draft in both export and recovery', async () => {
  const doc = tree(), base = serialize(doc);
  let recovered = '';
  const saver = new SaveCoordinator(base, {
    isCurrentFile: () => true,
    snapshot: async () => {}, status: () => {},
    process: async update => update('external'),
    recover: async latest => { recovered = recoveryText(doc, latest, { id: 'b', text: 'draft\nnext' }); },
  });
  locate(doc, 'a')!.node.text = 'first';
  await saver.enqueue(serialize(doc));
  assert.ok(saver.blocked);
  assert.equal(saver.base, base);
  assert.equal(recovered, serialize(doc));
  assert.equal(locate(parse(recovered), 'a')?.node.text, 'first');
  assert.equal(locate(parse(recovered), 'b')?.node.text, 'draft\nnext');
});

test('no draft keeps queued bytes verbatim', () => {
  assert.equal(recoveryText(tree(), 'queued'), 'queued');
});

test('hidden descendant warning excludes the protected root and counts each removed child once', () => {
  const d = tree(), visible = new Set(['r', 'a', 'b']);
  assert.equal(hiddenDeletions(d, new Set(['r']), visible), 0);
  assert.equal(hiddenDeletions(d, new Set(['a']), visible), 1);
  assert.equal(hiddenDeletions(d, new Set(['r','a','b']), visible), 1);
});
