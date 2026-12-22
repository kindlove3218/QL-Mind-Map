import { nodeMarker, type FilteredNode } from './filters';
import { layoutTree, type LayoutTree } from './layout';
import { edgePath } from './lines';
import type { MapNode } from './model';
import type { TaskProgress } from './tasks';

export function setPosition(el: HTMLElement, x: number, y: number) {
  el.setCssStyles({ left: x + 'px', top: y + 'px' });
}

interface CanvasState {
  visible: ReadonlySet<string>;
  collapsed: ReadonlySet<string>;
  widths: Record<string, number>;
  parents: ReadonlyMap<string, string | null>;
  progress: ReadonlyMap<string, TaskProgress>;
  positions: Record<string, { x: number; y: number }>;
  foldOffsets: Record<string, number>;
  lineShape?: string;
  taskProgressBar?: boolean;
  selected(id: string): boolean;
  create(node: MapNode): HTMLElement;
}

// Cache DOM for this view only. This layer does not read the vault, modify
// document content, change selection or schedule writes.
export class CanvasRenderer {
  private nodeCache = new Map<string, { node: MapNode; key: string; el: HTMLElement }>();
  clear() { this.nodeCache.clear(); }

  draw(world: HTMLElement, tree: FilteredNode[], state: CanvasState) {
    const svg = world.createSvg('svg', { cls: 'qlm-edges', attr: { 'aria-hidden': 'true' } });
    world.prepend(svg);
    const elements = new Map<string,HTMLElement>();
    const { visible } = state;
    const build = (item: typeof tree[number]): LayoutTree => {
      const n = item.n;
      // Event handlers capture the model object: replace after undo/external reload
      // even when the visible text is identical. Child text is not part of this key.
      const key = JSON.stringify([n.text,n.detail,n.task,n.color,nodeMarker(n),n.children.map(c=>c.id),state.progress.get(n.id),state.collapsed.has(n.id),state.widths[n.id],state.parents.get(n.id) === null,state.taskProgressBar]);
      let cached = this.nodeCache.get(n.id);
      if (!cached || cached.el.parentElement !== world || cached.node !== n || cached.key !== key) {
        cached?.el.remove();
        cached = {node:n,key,el:state.create(n)}; this.nodeCache.set(n.id,cached);
      }
      cached.el.toggleClass('is-selected', state.selected(n.id)); cached.el.setAttr('aria-selected', String(state.selected(n.id)));
      elements.set(n.id,cached.el);
      return {id:item.n.id,children:item.children.map(build)};
    };
    const roots=tree.map(build);
    for (const [id, cached] of this.nodeCache) if (!visible.has(id)) { cached.el.remove(); this.nodeCache.delete(id); }
    let previous: Element = svg;
    for (const el of elements.values()) { if (previous.nextElementSibling !== el) previous.after(el); previous = el; }
    roots.forEach(root => elements.get(root.id)!.addClass('is-root'));
    // Complete DOM writes before measuring. This avoids a layout flush per node.
    const sizes=new Map<string,{w:number;h:number}>();
    const multiline: {title:HTMLElement;value:boolean}[]=[];
    for(const [id,el] of elements){
      sizes.set(id,{w:el.offsetWidth||150,h:el.offsetHeight||42});
      const title=el.querySelector<HTMLElement>('.qlm-node-title')!;
      multiline.push({title,value:title.offsetHeight>parseFloat(world.win.getComputedStyle(title).lineHeight)*1.5});
    }
    const layout=layoutTree(roots,sizes,state.positions,state.foldOffsets);
    multiline.forEach(({title,value})=>title.toggleClass('is-multiline',value));
    for (const n of layout.nodes) setPosition(elements.get(n.id)!, n.x, n.y);
    for(const edge of layout.edges){const [a,b,c,d]=edge.points;
      svg.createSvg('path',{attr:{class:edge.stem?'qlm-edge-stem'+(edge.color?' qlm-edge-outgoing':''):'',d:edgePath(a,b,c,d,edge.stem?'straight':state.lineShape),'data-from':edge.from,'data-to':edge.to,...(edge.color?{'data-color':edge.color}:{}),'data-points':edge.points.join(',')}});
    }
    const size = layout.size;
    svg.setAttribute('width', String(size.w)); svg.setAttribute('height', String(size.h));
    world.setCssStyles({ width: size.w + 'px', height: size.h + 'px' });
  }
}
