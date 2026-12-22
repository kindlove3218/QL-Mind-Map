export type LayoutBox = { id: string; parent: string | null; x: number; y: number; w: number; h: number };
// Parent-before-child input: only move the current subtree, never a previously placed node.
export function separateOverlaps(input: LayoutBox[], gap = 18): Map<string, number> {
  const offsets = new Map<string, number>();
  const inherited = new Map<string, number>();
  // A box only needs previously placed boxes in its vertical neighborhood.
  // Keep very tall groups out of the buckets to bound memory.
  const band = 128;
  const bins = new Map<number, LayoutBox[]>(), tall: LayoutBox[] = [], placed: LayoutBox[] = [];
  for (const original of input) {
    const parentShift = original.parent ? inherited.get(original.parent) || 0 : 0;
    const origin = original.y + parentShift;
    const box = { ...original, y: origin };
    const large = box.h + gap * 2 > band * 32;
    for (let pass = 0; pass <= placed.length; pass++) {
      let target = box.y;
      const check = (others: LayoutBox[] | undefined) => {
        if (!others) return;
        for (const other of others) {
          if (box.x < other.x + other.w + gap && box.x + box.w + gap > other.x &&
              box.y < other.y + other.h + gap && box.y + box.h + gap > other.y) {
            target = Math.max(target, other.y + other.h + gap);
          }
        }
      };
      if (large || !(Math.abs(box.y) < 1e15)) check(placed);
      else {
        check(tall);
        const high = Math.floor((box.y + box.h + gap) / band);
        for (let i = Math.floor((box.y - gap) / band); i <= high; i++) check(bins.get(i));
      }
      if (target === box.y) break;
      box.y = target;
    }
    const delta = box.y - origin;
    if (delta) offsets.set(box.id, delta);
    inherited.set(box.id, parentShift + delta);
    placed.push(box);
    if (large || !(Math.abs(box.y) < 1e15)) tall.push(box);
    else {
      const high = Math.floor((box.y + box.h) / band);
      for (let i = Math.floor(box.y / band); i <= high; i++) {
        const bin = bins.get(i);
        if (bin) bin.push(box); else bins.set(i, [box]);
      }
    }
  }
  return offsets;
}

// Preview from the drag-start geometry every frame, so neighbours return when
// the pointer leaves. Detach the moving subtree from its ancestors for avoidance.
export function previewAvoidance(input: LayoutBox[], moving: Set<string>, dx: number, dy: number) {
 const boxes=input.map(b=>({...b,parent: moving.has(b.id) && !moving.has(b.parent || '') ? null : b.parent,x:b.x+(moving.has(b.id)?dx:0),y:b.y+(moving.has(b.id)?dy:0)}));
 boxes.sort((a,b)=>Number(moving.has(b.id))-Number(moving.has(a.id)));
 const offsets=separateOverlaps(boxes),byId=new Map(boxes.map(b=>[b.id,b]));
 return new Map(boxes.map(b=>{
  if(moving.has(b.id))return [b.id,{x:dx,y:dy}] as const;
  let y=0,p:LayoutBox|undefined=b;
  while(p){y+=offsets.get(p.id)||0;p=p.parent?byId.get(p.parent):undefined;}
  return [b.id,{x:0,y}] as const;
 }));
}

interface BranchTree { id: string; children: BranchTree[] }

// Partition the tree around the moved subtree. Keep its root at the drop point;
// move other groups as rigid units, compensating for any ancestor translation.
export function settleAroundBranch(roots: BranchTree[], input: LayoutBox[], anchorId: string, gap = 36): Map<string, number> {
 const boxes=new Map(input.map(b=>[b.id,b])),parents=new Map<string,string>(),path=new Set<string>();
 const index=(n:BranchTree,parent?:string):boolean=>{if(parent)parents.set(n.id,parent);const children=n.children.map(c=>index(c,n.id));const contains=n.id===anchorId||children.some(Boolean);if(contains)path.add(n.id);return contains;};
 roots.forEach(n=>index(n));
 const groups:LayoutBox[]=[],membership=new Map<string,string>();
 const add=(n:BranchTree,whole:boolean)=>{
  const ids:string[]=[];const collect=(x:typeof n)=>{if(boxes.has(x.id))ids.push(x.id);if(whole)x.children.forEach(collect);};collect(n);
  if(!ids.length)return;ids.forEach(id=>membership.set(id,n.id));const b=ids.map(id=>boxes.get(id)!);
  const x=Math.min(...b.map(v=>v.x)),y=Math.min(...b.map(v=>v.y));groups.push({id:n.id,parent:null,x,y,w:Math.max(...b.map(v=>v.x+v.w))-x,h:Math.max(...b.map(v=>v.y+v.h))-y});
 };
 const partition=(n:BranchTree)=>{if(n.id===anchorId||!path.has(n.id))add(n,true);else{add(n,false);n.children.forEach(partition);}};roots.forEach(partition);
 groups.sort((a,b)=>Number(b.id===anchorId)-Number(a.id===anchorId)||a.y-b.y);
 const shifts=separateOverlaps(groups,gap),globalShift=(id:string)=>shifts.get(membership.get(id)||'')||0,result=new Map<string,number>();
 for(const id of membership.keys()){const delta=globalShift(id)-globalShift(parents.get(id)||'');if(delta)result.set(id,delta);}
 return result;
}
