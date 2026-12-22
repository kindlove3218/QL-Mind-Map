export interface MapNode {
  id: string;
  text: string;
  detail: string[];
  children: MapNode[];
  now: boolean;
  minor: boolean;
  color: string;
  task?: boolean;
  marker?: 'red' | 'yellow' | 'green' | 'blue';
}
export interface Relation { id: string; from: string; to: string; label: string; offset?: { x:number; y:number } }
export interface MapDocument {
  relations?: Relation[];
  frontmatter: string;
  prefix: string[];
  roots: MapNode[];
  newline: string;
}
export const uid = () => 'n' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
export function node(text = '新节点'): MapNode {
  return { id: uid(), text, detail: [], children: [], now: false, minor: false, color: '' };
}
export function splitFrontmatter(text: string) {
  const match = text.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  return { frontmatter: match?.[0] || '', body: text.slice(match?.[0].length || 0) };
}
export function isOwnMap(text: string): boolean {
  return /^ql-mindmap:\s*true\s*$/m.test(splitFrontmatter(text).frontmatter);
}
function indentWidth(s: string) { return s.replace(/\t/g, '    ').length; }
function removeIndent(s: string, width: number) {
  let i = 0, count = 0;
  while (i < s.length && /[ \t]/.test(s[i]) && count < width) count += s[i++] === '\t' ? 4 : 1;
  return s.slice(i);
}
// Escape only lines that collide with note framing. Literal escape markers
// are themselves escaped so the transform remains reversible on a second save.
function noteLine(line: string) {
  return /^(?:<!--\/?ql-note-->|<!--ql-note-text:)/.test(line.trim())
    ? '<!--ql-note-text:' + encodeURIComponent(line) + '-->' : line;
}
function readNoteLine(line: string) {
  const match = line.match(/^<!--ql-note-text:(.*)-->$/);
  if (match) {
    try {
      const decoded = decodeURIComponent(match[1]);
      // Older maps may contain literal comments that only resemble our encoding.
      if (noteLine(decoded) === line) return decoded;
    } catch { /* keep malformed input */ }
  }
  return line;
}
export function parse(text: string): MapDocument {
  const { frontmatter, body } = splitFrontmatter(text);
  const doc: MapDocument = { frontmatter, roots: [], prefix: [], newline: text.includes('\r\n') ? '\r\n' : '\n' };
  const stack: { node: MapNode; indent: number }[] = [];
  const used = new Set<string>();
  let current: { node: MapNode; indent: number } | undefined;
  let fence = '';
  let noteBlock = false;
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  if (lines.at(-1) === '') lines.pop();
  for (const line of lines) {
    if (current && !fence && line.trim() === '<!--ql-note-->') { noteBlock = true; continue; }
    if (noteBlock && line.trim() === '<!--/ql-note-->') { noteBlock = false; continue; }
    if (noteBlock && current) { current.node.detail.push(readNoteLine(removeIndent(line, current.indent))); continue; }
    if (!fence && /^<!--ql-rel:.*-->$/.test(line.trim())) {
      try {
        const r = JSON.parse(decodeURIComponent(line.trim().slice(11, -3)));
        if (r && ['id', 'from', 'to'].every(k => typeof r[k] === 'string' && /^[\w-]+$/.test(r[k])) && typeof r.label === 'string' && r.from !== r.to) {
          if (r.offset && (!Number.isFinite(r.offset.x) || !Number.isFinite(r.offset.y))) delete r.offset;
          if (!(doc.relations || []).some(x => x.id === r.id)) (doc.relations ||= []).push(r);
          continue;
        }
      } catch {}
    }
    const fenceMatch = line.trimStart().match(/^(`{3,}|~{3,})/);
    const isFenced = !!fence;
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length && line.trim() === fenceMatch[1]) fence = '';
    }
    const bullet = !isFenced && !fenceMatch ? line.match(/^([ \t]*)(?:[-+*]|\d+[.)])(?:[ \t]+(.*)|$)/) : null;
    if (!bullet) {
      if (current) current.node.detail.push(removeIndent(line, current.indent));
      else doc.prefix.push(line);
      continue;
    }
    const item = node(bullet[2] || '');
    item.text = item.text.replace(/^\[([ xX])\](?:[ \t]+|$)/, (_all, done: string) => { item.task = done.toLowerCase() === 'x'; return ''; });
    let multiline = false, literal = false;
    item.text = item.text.replace(/\s*<!--ql:([^>]*?)-->/g, (_all, attrs: string) => {
      for (const part of attrs.split(';')) {
        if (/^id=[\w-]+$/.test(part)) item.id = part.slice(3);
        if (/^marker=(red|yellow|green|blue)$/.test(part)) item.marker = part.slice(7) as MapNode['marker'];
        if (part === 'literal') literal = true;
        if (part === 'multiline') multiline = true;
        if (part === 'now') item.now = true;
        if (part === 'minor') item.minor = true;
        if (/^color=[a-zA-Z0-9#]+$/.test(part)) item.color = part.slice(6);
      }
      return '';
    });
    // Interoperability with the observed Markdown color annotation, no vendor code used.
    item.text = item.text.replace(/\s*<!--color:([\w#]+)-->/g, (_all, color: string) => { item.color ||= color; return ''; });
    if (multiline) item.text = item.text.replace(/<br>/g, '\n');
    if (literal) item.text = item.text.replace(/&#91;/g, '[').replace(/&#32;/g, ' ').replace(/&#9;/g, '\t');
    if (multiline || literal) item.text = item.text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    if (used.has(item.id)) item.id = uid();
    used.add(item.id);
    const indent = indentWidth(bullet[1]);
    while (stack.length && stack.at(-1)!.indent >= indent) stack.pop();
    (stack.at(-1)?.node.children || doc.roots).push(item);
    current = { node: item, indent };
    stack.push(current);
  }
  return doc;
}
export function serialize(doc: MapDocument): string {
  const ids = new Set(allNodes(doc).map(n => n.id));
  const lines = [...doc.prefix, ...(doc.relations || []).filter(r => ids.has(r.from) && ids.has(r.to)).map(r => '<!--ql-rel:' + encodeURIComponent(JSON.stringify(r)) + '-->')];
  function visit(n: MapNode, depth: number) {
    const metadata = [`id=${n.id}`, ...(n.marker ? [`marker=${n.marker}`] : []), ...(n.now ? ['now'] : []), ...(n.minor ? ['minor'] : []), ...(n.color ? [`color=${n.color}`] : [])];
    const multiline = /[\r\n]/.test(n.text);
    if (multiline) metadata.push('multiline');
    const literal = /^\[[ xX]\]|<!--(?:ql|color):|^[ \t]|[ \t]$/.test(n.text);
    let title = n.text;
    if (multiline || literal) {
      title = title.replace(/\r\n?/g, '\n').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
    }
    if (literal) {
      metadata.push('literal');
      title = title.replace(/^\[/, '&#91;').replace(/^[ \t]+|[ \t]+$/g, spaces =>
        spaces.replace(/ /g, '&#32;').replace(/\t/g, '&#9;'));
    }
    lines.push(`${'\t'.repeat(depth)}- ${n.task === undefined ? '' : n.task ? '[x] ' : '[ ] '}${title} <!--ql:${metadata.join(';')}-->`);
    if (n.detail.length) {
      lines.push('\t'.repeat(depth + 1) + '<!--ql-note-->');
      for (const detail of n.detail) lines.push(detail ? '\t'.repeat(depth) + noteLine(detail) : '');
      lines.push('\t'.repeat(depth + 1) + '<!--/ql-note-->');
    }
    for (const child of n.children) visit(child, depth + 1);
  }
  for (const root of doc.roots) visit(root, 0);
  const fm = doc.frontmatter.replace(/\r\n/g, '\n');
  return ((fm ? fm.replace(/\n?$/, '\n') : '') + lines.join('\n') + '\n').replace(/\n/g, doc.newline);
}
export function allNodes(doc: MapDocument | MapNode): MapNode[] {
  const result: MapNode[] = [];
  const visit = (n: MapNode) => { result.push(n); n.children.forEach(visit); };
  ('roots' in doc ? doc.roots : [doc]).forEach(visit);
  return result;
}
export function locate(doc: MapDocument, id: string): { node: MapNode; parent: MapNode | null; siblings: MapNode[]; index: number } | undefined {
  function walk(siblings: MapNode[], parent: MapNode | null): ReturnType<typeof locate> {
    for (let index = 0; index < siblings.length; index++) {
      const item = siblings[index];
      if (item.id === id) return { node: item, parent, siblings, index };
      const nested = walk(item.children, item);
      if (nested) return nested;
    }
  }
  return walk(doc.roots, null);
}
export function pathTo(doc: MapDocument, id: string): MapNode[] {
  const result: MapNode[] = [];
  let at = locate(doc, id);
  while (at) { result.unshift(at.node); at = at.parent ? locate(doc, at.parent.id) : undefined; }
  return result;
}
export function moveNode(doc: MapDocument, id: string, targetId: string, position: 'child' | 'before' | 'after' = 'child'): boolean {
  const source = locate(doc, id), target = locate(doc, targetId);
  if (!source || !target || allNodes(source.node).some(n => n.id === targetId)) return false;
  source.siblings.splice(source.index, 1);
  if (position === 'child') target.node.children.push(source.node);
  else {
    const fresh = locate(doc, targetId)!;
    fresh.siblings.splice(fresh.index + (position === 'after' ? 1 : 0), 0, source.node);
  }
  return true;
}
// Only copy links whose two ends travel together, including multi-root pastes.
export function copyBranches(doc: MapDocument, roots: MapNode[], relations: Relation[] = []) {
  const copies = structuredClone(roots);
  const ids = new Map<string, string>();
  for (const root of copies) for (const n of allNodes(root)) {
    const next = uid();
    ids.set(n.id, next);
    n.id = next;
  }
  for (const edge of [...relations]) {
    const from = ids.get(edge.from), to = ids.get(edge.to);
    if (from && to) (doc.relations ||= []).push({ ...structuredClone(edge), id: uid(), from, to });
  }
  return copies;
}
export function duplicateNode(source: MapNode): MapNode {
  const copy = structuredClone(source);
  allNodes(copy).forEach(n => n.id = uid());
  return copy;
}
export function importMarkdown(text: string, title: string): MapDocument {
  let doc = parse(text);
  const fmLines = doc.frontmatter.replace(/\r\n/g, '\n').split('\n').filter(l => l !== '---' && l.trim() && !/^(28notes(?:-id)?|ai|ql-mindmap):/.test(l));
  doc.frontmatter = ['---', 'ql-mindmap: true', ...fmLines, '---', ''].join('\n');
  if (doc.prefix.some(l => l.trim()) || !doc.roots.length) {
    // General Markdown is retained verbatim as root notes instead of guessing a destructive conversion.
    const root = node(title);
    root.detail = splitFrontmatter(text).body.replace(/\r\n/g, '\n').split('\n').map(l => '\t' + l);
    doc.roots = [root]; doc.prefix = [];
  }
  return doc;
}
export function canSave(currentDisk: string, base: string, desired: string): boolean {
  return currentDisk === base || currentDisk === desired;
}
export function template(title: string): string {
  const root = node(title);
  return serialize({ frontmatter: '---\nql-mindmap: true\n---\n', prefix: [], roots: [root], newline: '\n' });
}
