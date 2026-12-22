import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allNodes, canSave, duplicateNode, importMarkdown, isOwnMap, locate, moveNode, parse, serialize, template } from '../src/model';

test('28 Notes outline import retains hierarchy, color, image references and original input', () => {
  const input = '---\n28notes: mindmap\nai: old instruction\n28notes-id: old\ntags: [research]\n---\n- 中心 <!--color:red-->\n\t- 分支一\n\t- 分支二\n\t\t- 图片\n\t\t\t![[截图.png]]\n';
  const imported = importMarkdown(input, 'sample');
  assert.equal(allNodes(imported).length, 4);
  assert.equal(imported.roots[0].color, 'red');
  assert.deepEqual(imported.roots[0].children[1].children[0].detail, ['\t![[截图.png]]']);
  const serialized = serialize(imported);
  assert.ok(isOwnMap(serialized)); assert.ok(!serialized.includes('28notes:')); assert.ok(serialized.includes('tags: [research]'));
  assert.equal(serialize(parse(serialized)), serialized);
  assert.ok(input.includes('28notes: mindmap'));
});
test('saving and reopening retains IDs, flags, links, notes and multiple roots', () => {
  const doc = parse('- A\n  - [[其他笔记]]\n- B\n');
  const n = doc.roots[0].children[0]; n.now = true; n.minor = true; n.color = '#ff0000';
  n.detail = ['\t多行备注', '\t- 备注内列表', '\t```js', '\t- code, not node', '\t```', '\t![[image.png]]'];
  const saved = serialize(doc), loaded = parse(saved);
  assert.deepEqual(loaded, { ...doc, newline: '\n' });
  assert.equal(allNodes(loaded).length, 3); assert.equal(serialize(loaded), saved);
});
test('duplicate IDs from externally edited Markdown are made unique', () => {
  const doc = parse('- A <!--ql:id=same-->\n- B <!--ql:id=same-->\n');
  assert.equal(new Set(allNodes(doc).map(n => n.id)).size, 2);
});
test('move never creates cycles, supports reparenting and sibling ordering', () => {
  const doc = parse('- A\n\t- B\n\t\t- C\n\t- D\n');
  const [a, b, c, d] = allNodes(doc);
  assert.equal(moveNode(doc, a.id, c.id), false);
  assert.equal(moveNode(doc, b.id, b.id), false);
  assert.equal(moveNode(doc, c.id, d.id), true);
  assert.equal(locate(doc, c.id)?.parent?.id, d.id);
  assert.equal(moveNode(doc, d.id, b.id, 'before'), true);
  assert.equal(a.children[0].id, d.id);
  assert.equal(allNodes(doc).length, 4);
});
test('branch duplication has fresh IDs and does not mutate original', () => {
  const original = parse('- A\n  - B\n').roots[0], copy = duplicateNode(original);
  assert.equal(copy.text, 'A'); assert.equal(copy.children[0].text, 'B');
  assert.notEqual(copy.id, original.id); assert.notEqual(copy.children[0].id, original.children[0].id);
  copy.children[0].text = 'changed'; assert.equal(original.children[0].text, 'B');
});
test('CRLF, unknown metadata and fenced code remain readable after roundtrip', () => {
  const doc = parse('---\r\nql-mindmap: true\r\naliases:\r\n  - sample\r\n---\r\n- A <!--other:keep-->\r\n\t```md\r\n\t- code\r\n\t```\r\n\t- B\r\n');
  assert.equal(allNodes(doc).length, 2);
  const saved = serialize(doc);
  assert.ok(saved.includes('<!--other:keep-->')); assert.ok(saved.includes('aliases:\r\n  - sample')); assert.equal(serialize(parse(saved)), saved);
});
test('general prose is retained verbatim in root notes, including nested lists', () => {
  const original = '# 标题\n\n段落\n\n- 项目 A\n  - 项目 B\n\n| 表格 |\n| --- |\n';
  const imported = importMarkdown(original, '普通笔记');
  assert.equal(imported.roots.length, 1);
  assert.equal(imported.roots[0].detail.map(l => l.replace(/^\t/, '')).join('\n'), original);
  const reopened = parse(serialize(imported));
  assert.equal(allNodes(reopened).length, 1); assert.deepEqual(reopened.roots[0].detail, imported.roots[0].detail);
});
test('conflict guard permits own write and idempotent save, rejects external edit', () => {
  assert.ok(canSave('base', 'base', 'ours')); assert.ok(canSave('ours', 'base', 'ours'));
  assert.equal(canSave('external edit', 'base', 'ours'), false);
});
test('new map template can be repeatedly edited and reopened without data drift', () => {
  const initial = template('测试导图');
  assert.ok(isOwnMap(initial)); assert.equal(allNodes(parse(initial)).length, 1);
  let saved = initial;
  for (let i = 0; i < 20; i++) { const doc = parse(saved); doc.roots[0].text = '版本 ' + i; saved = serialize(doc); assert.equal(allNodes(parse(saved)).length, 1); }
});
test('large map preserves all nodes through roundtrip', () => {
  const doc = parse('- root\n' + Array.from({ length: 1000 }, (_, i) => '\t- node ' + i + '\n').join(''));
  assert.equal(allNodes(parse(serialize(doc))).length, 1001);
});

test('blank new map has one empty editable root and no examples', () => { const doc = parse(template('')); assert.equal(doc.roots.length, 1); assert.equal(doc.roots[0].text, ''); assert.equal(doc.roots[0].children.length, 0); assert.equal(serialize(parse(serialize(doc))), serialize(doc)); });

test('detach an existing subtree as a root without copying or losing metadata', () => {
 const doc=parse('- Root <!--ql:id=r-->\n  - Branch <!--ql:id=a;now-->\n    - [[Child]] <!--ql:id=b;minor-->\n      ![[image.png]]\n  - Keep <!--ql:id=c-->\n- Other <!--ql:id=s-->\n');
 const original=JSON.stringify(locate(doc,'a')!.node),ids=allNodes(doc).map(n=>n.id).sort();
 assert.equal(moveNode(doc,'a','r','after'),true);
 assert.deepEqual(doc.roots.map(n=>n.id),['r','a','s']);
 assert.deepEqual(doc.roots[0].children.map(n=>n.id),['c']);
 assert.equal(JSON.stringify(doc.roots[1]),original);
 assert.deepEqual(allNodes(parse(serialize(doc))).map(n=>n.id).sort(),ids);
});

test('long fences retain shorter nested fences and apparent list items as code', () => {
 const doc=parse('- Root\n\t````markdown\n\t```js\n\t- code\n\t```\n\t- still code\n\t````\n\t- Child\n');
 assert.equal(allNodes(doc).length,2);
 assert.equal(doc.roots[0].children[0].text,'Child');
 assert.ok(doc.roots[0].detail.includes('\t- still code'));
 assert.equal(serialize(parse(serialize(doc))),serialize(doc));
});

test('multiline titles preserve line breaks, literal HTML, tasks and children', () => {
 const doc=parse('- [ ] Root <!--ql:id=r-->\n  - Child <!--ql:id=c-->\n');
 doc.roots[0].text='第一行\n第二行 <br> &lt; & >\n\n- 标题中的列表';
 const saved=serialize(doc),restored=parse(saved);
 assert.equal(restored.roots[0].text,doc.roots[0].text);
 assert.equal(restored.roots[0].task,false);
 assert.equal(restored.roots[0].children[0].text,'Child');
 assert.equal(restored.roots[0].detail.length,0);
 assert.equal(serialize(restored),saved);
 assert.equal(parse('- literal <br> tag <!--ql:id=x-->\n').roots[0].text,'literal <br> tag');
});
