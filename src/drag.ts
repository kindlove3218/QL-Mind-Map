export interface DropBox { id: string; parent: string | null; left: number; top: number; width: number; height: number }
export type DropIntent = { id: string; position: 'before' | 'after' | 'child' };
/** Coordinates are all in the same space; no zoom-dependent pixel thresholds. */
export function resolveDrop(x: number, y: number, boxes: DropBox[], source: DropBox, excluded: Set<string>, alt = false): DropIntent | null {
  const hit = boxes.find(b => x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height);
  if (hit) {
    if (excluded.has(hit.id)) return null;
    const vertical = (y - hit.top) / hit.height;
    if (alt) return { id: hit.id, position: 'after' };
    // Same-column dragging means reorder. The right-hand area explicitly means reparent.
    if (hit.parent === source.parent && x < hit.left + hit.width * .75) return { id: hit.id, position: vertical < .5 ? 'before' : 'after' };
    return { id: hit.id, position: vertical < .23 ? 'before' : vertical > .77 ? 'after' : 'child' };
  }
  // Include whitespace between and below siblings, even when their children are tall.
  const candidates = boxes.filter(b => !excluded.has(b.id) && b.parent === source.parent && x >= b.left - b.width * .35 && x <= b.left + b.width * 1.25);
  const nearest = candidates.sort((a, b) => Math.abs(y - a.top - a.height / 2) - Math.abs(y - b.top - b.height / 2))[0];
  return nearest ? { id: nearest.id, position: y < nearest.top + nearest.height / 2 ? 'before' : 'after' } : null;
}

/** Use visible node boxes. Padding is supplied in screen pixels by the caller. */
export function resolveFreeDrop(x: number, y: number, boxes: DropBox[], excluded: Set<string>, padding = 12, retained?: string): DropIntent | null {
  const eligible = boxes.filter(b => !excluded.has(b.id));
  const contains = (b: DropBox, pad: number) => x >= b.left - pad && x <= b.left + b.width + pad && y >= b.top - pad && y <= b.top + b.height + pad;
  // Prefer the actual node under the pointer over another node's padded zone.
  const direct = eligible.find(b => contains(b, 0));
  const held = eligible.find(b => b.id === retained && contains(b, padding * 1.5));
  const nearby = eligible.filter(b => contains(b, padding)).sort((a,b) =>
    Math.hypot(x-a.left-a.width/2,y-a.top-a.height/2) - Math.hypot(x-b.left-b.width/2,y-b.top-b.height/2))[0];
  const hit = direct || held || nearby;
  return hit ? {id:hit.id,position:'child'} : null;
}
