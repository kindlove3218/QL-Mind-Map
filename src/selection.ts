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
