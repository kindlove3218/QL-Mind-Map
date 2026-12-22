import { MapDocument, MapNode } from './model';
export function intersects(a: {left:number;top:number;right:number;bottom:number}, b: {left:number;top:number;right:number;bottom:number}) {
 return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}
export function deleteSelection(doc: MapDocument, selected: Set<string>) {
 const ids = new Set(selected);
 const protectedRoot = doc.roots.length > 0 && doc.roots.every(n=>ids.has(n.id)) ? doc.roots[0].id : '';
 ids.delete(protectedRoot);
 const prune = (nodes: MapNode[]): MapNode[] => nodes.filter(n=>!ids.has(n.id)).map(n=>{n.children=prune(n.children);return n;});
 doc.roots=prune(doc.roots);
 return protectedRoot;
}

// A folded or filtered branch is not an implicit command target. Keep visible
// members of a multi-selection, but never select a new target on the user's behalf.
export function visibleSelection(primary: string, selection: ReadonlySet<string>, visible: ReadonlySet<string>) {
  const ids = new Set([...selection].filter(id => visible.has(id)));
  return { ids, primary: visible.has(primary) ? primary : ids.values().next().value || '' };
}

// Explicitly deleting a visible parent also removes its folded / filtered children.
// Count descendants once, even if both a branch and its child were selected.
export function hiddenDeletions(doc: MapDocument, selected: Set<string>, visible: ReadonlySet<string>) {
  const keep = doc.roots.every(n => selected.has(n.id)) ? doc.roots[0]?.id : undefined;
  let count = 0;
  function visit(n: MapNode, deleting: boolean) {
    const remove = deleting || (n.id !== keep && selected.has(n.id));
    if (remove && !visible.has(n.id)) count++;
    for (const child of n.children) visit(child, remove);
  }
  for (const root of doc.roots) visit(root, false);
  return count;
}
