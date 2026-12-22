export interface RelationBox { x:number; y:number; w:number; h:number }
/** Reserve side ports for the tree. Relations leave via spaced top/bottom ports. */
export function relationRoute(a:RelationBox,b:RelationBox,offset={x:0,y:0},fromPort=.5,toPort=.5) {
  const below=b.y>=a.y+a.h+16,above=a.y>=b.y+b.h+16;
  const sn=below?1:-1,tn=above?1:-1;
  const sx=a.x+a.w*fromPort,sy=(sn===1?a.y+a.h:a.y)+sn*3;
  const tx=b.x+b.w*toPort,ty=(tn===1?b.y+b.h:b.y)+tn*3;
  const startY=sy+sn*12,endY=ty+tn*12;
  const bend=Math.max(28,Math.min(110,Math.abs(tx-sx)*.22+Math.abs(ty-sy)*.18));
  const c1x=sx+offset.x*4/3,c2x=tx+offset.x*4/3;
  const c1y=startY+sn*bend+offset.y*4/3,c2y=endY+tn*bend+offset.y*4/3;
  const mx=(sx+3*c1x+3*c2x+tx)/8,my=(startY+3*c1y+3*c2y+endY)/8;
  return {sx,sy,tx,ty,mx,my,d:`M ${sx} ${sy} L ${sx} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${endY} L ${tx} ${ty}`,arrow:`M ${tx-4} ${ty+tn*7} L ${tx} ${ty} L ${tx+4} ${ty+tn*7}`};
}
