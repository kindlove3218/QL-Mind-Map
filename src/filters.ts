import { MapNode } from './model';
import { TaskProgress } from './tasks';
export const markers = { red: { label: '红色', color: '#cc5368' }, yellow: { label: '黄色', color: '#b58a27' }, green: { label: '绿色', color: '#368568' }, blue: { label: '蓝色', color: '#487fc4' } };
export type Marker = keyof typeof markers;
export type TaskFilter = 'all' | 'open' | 'done';
// Preserve old annotations without silently rewriting existing Markdown files.
export function nodeMarker(n: MapNode): Marker | '' { return n.marker || (n.now ? 'red' : n.minor ? 'blue' : ''); }
export interface FilteredNode { n: MapNode; children: FilteredNode[] }
export function filterTree(roots: MapNode[], progress: Map<string, TaskProgress>, collapsed: Set<string>, query: string, task: TaskFilter, marker: Marker | ''): FilteredNode[] {
  query = query.trim().toLocaleLowerCase();
  const filtering = !!query || task !== 'all' || !!marker;
  const walk = (n: MapNode, searchAncestor = false): FilteredNode | null => {
    const searchMatch = !query || (n.text + '\n' + n.detail.join('\n')).toLocaleLowerCase().includes(query);
    const p = progress.get(n.id);
    const statusMatch = task === 'all' || (n.task !== undefined && !!p?.total && (task === 'done' ? p.done === p.total : p.done < p.total));
    const self = (searchMatch || searchAncestor) && statusMatch && (!marker || nodeMarker(n) === marker);
    const children = n.children.map(c => walk(c, searchAncestor || searchMatch)).filter((x): x is FilteredNode => !!x);
    if (filtering && !self && !children.length) return null;
    return { n, children: !filtering && collapsed.has(n.id) ? [] : children };
  };
  return roots.map(n => walk(n)).filter((x): x is FilteredNode => !!x);
}
