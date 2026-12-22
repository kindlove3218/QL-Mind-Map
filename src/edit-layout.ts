import { allNodes, type MapNode } from './model';
import { previewAvoidance } from './collisions';
import { edgePath } from './lines';

export function beginTitleLayout(
  world: HTMLElement, model: MapNode, parents: ReadonlyMap<string, string | null>,
  lineShape: string | undefined, paintRelations: () => void
) {
  const id = model.id;
  const nodes = Array.from(world.querySelectorAll<HTMLElement>('.qlm-node'), el => ({
    el, id: el.dataset.nodeId!, parent: parents.get(el.dataset.nodeId!) ?? null,
    x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth, h: el.offsetHeight,
    dx: 0, dy: 0
  }));
  const edited = nodes.find(n => n.id === id);
  if (!edited) return;
  const descendants = new Set(allNodes(model).slice(1).map(n => n.id));
  const minWidth = edited.el.style.minWidth;
  const paths = Array.from(world.querySelectorAll<SVGPathElement>('.qlm-edges path'), path => ({
    path, from: path.dataset.from!, to: path.dataset.to!, stem: path.classList.contains('qlm-edge-stem'),
    original: path.getAttribute('d')!, points: path.dataset.points!.split(',').map(Number), moved: false
  }));
  let lastWidth: number | undefined, lastHeight: number | undefined;

  function restore() {
    edited!.el.setCssStyles({ minWidth });
    for (const n of nodes) if (n.dx || n.dy) n.el.setCssStyles({ left: n.x + 'px', top: n.y + 'px' });
    for (const p of paths) if (p.moved) {
      p.path.setAttribute('d', p.original);
      p.path.dataset.points = p.points.join(',');
    }
    paintRelations();
  }

  function update() {
    const width = edited!.el.offsetWidth, height = edited!.el.offsetHeight;
    // Typing within a line normally does not change the bounding rectangle.
    if (lastWidth === width && lastHeight === height) return;
    lastWidth = width; lastHeight = height;
    const dw = width - edited!.w, dh = height - edited!.h;
    const boxes = nodes.map(n => ({
      id: n.id, parent: n.parent, x: n.x + (descendants.has(n.id) ? dw : 0),
      y: n.y + (descendants.has(n.id) ? dh / 2 : 0),
      w: (n.id === id ? width : n.w) + 36, h: n.id === id ? height : n.h
    }));
    const shifts = previewAvoidance(boxes, new Set([id]), 0, 0);
    for (const n of nodes) {
      const shift = shifts.get(n.id)!;
      const dx = shift.x + (descendants.has(n.id) ? dw : 0);
      const dy = shift.y + (descendants.has(n.id) ? dh / 2 : 0);
      if (dx !== shift.x || dy !== shift.y) shifts.set(n.id, { x: dx, y: dy });
      if (dx === n.dx && dy === n.dy) continue;
      n.dx = dx; n.dy = dy;
      n.el.setCssStyles({ left: (n.x + n.dx) + 'px', top: (n.y + n.dy) + 'px' });
    }
    for (const p of paths) {
      const from = shifts.get(p.from)!, to = shifts.get(p.to)!;
      const active = !!(from.x || from.y || to.x || to.y || p.from === id || p.to === id);
      if (!active && !p.moved) continue;
      p.moved = active;
      const [a,b,c,d] = p.points;
      const points: [number, number, number, number] = [
        a + from.x + (p.from === id ? dw : 0), b + from.y + (p.from === id ? dh / 2 : 0),
        c + to.x + (p.stem && p.to === id ? dw : 0), d + to.y + (p.to === id ? dh / 2 : 0)
      ];
      p.path.dataset.points = points.join(',');
      p.path.setAttribute('d', edgePath(...points, p.stem ? 'straight' : lineShape));
    }
    paintRelations();
  }
  return { update, restore };
}
