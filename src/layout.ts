/** Pure tree geometry: no DOM, Obsidian API, file writes or viewport changes. */
export interface LayoutTree { id: string; children: LayoutTree[] }
export interface NodeSize { w: number; h: number }
export interface LayoutNode extends NodeSize { id: string; x: number; y: number }
export interface LayoutEdge { from: string; to: string; color?: string; stem: boolean; points: [number, number, number, number] }
export function layoutTree(roots: LayoutTree[], sizes: ReadonlyMap<string, NodeSize>, positions: Record<string,{x:number;y:number}> = {}, foldOffsets: Record<string,number> = {}) {
  const heights = new Map<string,number>();
  const measure = (n: LayoutTree): number => { const own=sizes.get(n.id)!; const children=n.children.map(measure);const height=Math.max(own.h,children.reduce((a,b)=>a+b,0)+Math.max(0,children.length-1)*28);heights.set(n.id,height);return height; };
  roots.forEach(measure);
  const nodes: LayoutNode[]=[], edges: LayoutEdge[]=[];let maxX=0,maxY=0,top=50;
  const place=(n:LayoutTree,x:number,y:number):LayoutNode=>{
    const size=sizes.get(n.id)!,offset=positions[n.id]||{x:0,y:0};
    const node={id:n.id,...size,x:x+offset.x,y:y+(heights.get(n.id)!-size.h)/2+offset.y};nodes.push(node);
    maxX=Math.max(maxX,node.x+size.w);maxY=Math.max(maxY,node.y+size.h);
    const a=node.x+size.w,b=node.y+size.h/2;
    if(n.children.length){edges.push({from:n.id,to:n.id,stem:true,points:[a,b,a+20,b]},{from:n.id,to:n.id,color:n.children[0].id,stem:true,points:[a+20,b,a+40,b]});}
    let childY=y+offset.y;
    for(const child of n.children){const c=place(child,node.x+size.w+88,childY);edges.push({from:n.id,to:child.id,stem:false,points:[a+40,b,c.x,c.y+c.h/2]});childY+=heights.get(child.id)!+28;}
    return node;
  };
  for(const root of roots){place(root,50,top+(foldOffsets[root.id]||0));top+=heights.get(root.id)!+50;}
  return {nodes,edges,size:{w:maxX+50,h:maxY+50}};
}
