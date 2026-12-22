import { Menu } from 'obsidian';
import { setPosition } from './canvas-renderer';
import { button } from './dialogs';
import type { MapNode, Relation } from './model';
import { relationRoute } from './relation-route';

interface RelationActions {
  select(id: string): void;
  edit(edge: Relation): void;
  reveal(edge: Relation): void;
  drag(edge: Relation, event: PointerEvent): void;
  reset(edge: Relation): void;
}

export function drawRelations(
  world: HTMLElement, layer: SVGSVGElement, labels: HTMLElement, roots: MapNode[],
  relations: Relation[], zoom: number, overrides: Map<string, { x: number; y: number }> | undefined,
  actions: RelationActions
) {
  const els=new Map(Array.from(world.querySelectorAll<HTMLElement>('.qlm-node')).map(el=>[el.dataset.nodeId!,el]));
  const representatives=new Map<string,string | undefined>();
  const visit=(nodes:MapNode[],visible?:string)=>{for(const n of nodes){const nearest=els.has(n.id)?n.id:visible;representatives.set(n.id,nearest);visit(n.children,nearest);}};
  visit(roots);
  const representative=(id:string)=>representatives.get(id);
  const linksByNode=new Map<string,string[]>();
  for(const r of relations)for(const id of new Set([representative(r.from),representative(r.to)])){if(id){const list=linksByNode.get(id)||[];list.push(r.id);linksByNode.set(id,list);}}
  const ports=new Map<string,Map<string,number>>();
  for(const [id,links] of linksByNode)ports.set(id,new Map(links.map((rid,i)=>[rid,.3+.4*(i+1)/(links.length+1)])));
  const boxes=new Map<string,{x:number;y:number;w:number;h:number}>();
  const worldRect=world.getBoundingClientRect();
  const box=(id:string)=>{let result=boxes.get(id);if(!result){const el=els.get(id)!,rect=el.getBoundingClientRect(),override=overrides?.get(id);result={x:(rect.x-worldRect.x)/zoom+(override?.x||0),y:(rect.y-worldRect.y)/zoom+(override?.y||0),w:rect.width/zoom,h:rect.height/zoom};boxes.set(id,result);}return result;};
  // Read geometry before appending paths/buttons to avoid repeated synchronous layout.
  for(const id of linksByNode.keys())if(els.has(id))box(id);
  const badges=new Map<string,Relation[]>();
  for(const r of relations){
    const from=representative(r.from),to=representative(r.to);if(!from||!to)continue;
    const hidden=from!==r.from||to!==r.to;
    if(hidden){for(const id of new Set([...(from!==r.from?[from]:[]),...(to!==r.to?[to]:[])])){const list=badges.get(id)||[];list.push(r);badges.set(id,list);}}
    if(from===to)continue;
    const port=(id:string)=>ports.get(id)?.get(r.id)||.5;
    const route=relationRoute(box(from),box(to),r.offset,port(from),port(to));
    const {d,mx,my}=route;
    const path=layer.createSvg('path',{attr:{d,class:'qlm-relation-path','data-relation-id':r.id}});
    path.addEventListener('pointerdown',e=>e.stopPropagation());path.addEventListener('click',e=>{e.stopPropagation();actions.edit(r);});
    layer.createSvg('path',{attr:{d:route.arrow,class:'qlm-relation-arrow','data-relation-id':r.id}});
    path.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();const menu=new Menu();menu.addItem(item=>item.setTitle(r.label?'编辑标签':'添加标签').onClick(()=>actions.edit(r)));menu.showAtMouseEvent(e);});
    path.createSvg('title').textContent = r.label || '点击添加标签';
    const handle=button(labels,'',()=>actions.select(r.id),'点击选中，Delete 删除关系线；拖动调整；双击恢复默认','qlm-relation-handle');
    setPosition(handle, mx, my);
    handle.dataset.relationId=r.id;
    handle.addEventListener('pointerdown',e=>actions.drag(r,e));
    handle.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();actions.reset(r);});
    if (r.label) {
    const label=button(labels,r.label+(hidden?' · 展开':''),()=>hidden?actions.reveal(r):actions.edit(r),'关系：'+r.label,'qlm-relation-label');
    setPosition(label, mx, my - 22);
    label.addEventListener('pointerdown',e=>e.stopPropagation());
    }
  }
  for (const [id, items] of badges) {
    const b = box(id);
    const badge = button(labels, `↗ ${items.length}`, () => actions.reveal(items[0]), '展开隐藏节点的关系', 'qlm-relation-badge');
    setPosition(badge, b.x + b.w, b.y - 18);
    badge.addEventListener('pointerdown', e => e.stopPropagation());
  }
}
