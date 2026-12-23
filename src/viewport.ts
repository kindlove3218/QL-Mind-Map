// Compare layout pixels on the same axis. Canvas zoom and ordinary wrapping
// must not turn a fully readable title into a tooltip.
export function isTitleClipped(
  box: Pick<HTMLElement, 'clientWidth' | 'clientHeight' | 'scrollWidth' | 'scrollHeight'>,
  style: Pick<CSSStyleDeclaration, 'overflowX' | 'overflowY'>
) {
  if (!box.clientWidth || !box.clientHeight) return false;
  return (style.overflowX !== 'visible' && box.scrollWidth > box.clientWidth) ||
    (style.overflowY !== 'visible' && box.scrollHeight > box.clientHeight);
}

type Rect = Pick<DOMRectReadOnly, 'left' | 'top' | 'right' | 'bottom'>;

// All measurements and the world translation are in CSS pixels, including at non-unit zoom.
function revealAxis(start: number, end: number, min: number, max: number) {
  const slack = (max - min) - (end - start);
  // If the whole node cannot fit, show the start of the title consistently.
  if (slack < 0) return min - start;
  const inset = Math.min(8, slack);
  if (start < min) return min + inset - start;
  if (end > max) return max - inset - end;
  return 0;
}

export function revealOffset(node: Rect, view: Rect, zoomControls?: Rect) {
  if (node.right <= node.left || node.bottom <= node.top || view.right <= view.left || view.bottom <= view.top) {
    return { x: 0, y: 0 };
  }
  const x = revealAxis(node.left, node.right, view.left, view.right);
  const y = revealAxis(node.top, node.bottom, view.top, view.bottom);
  // The controls only occupy the bottom-right corner. Avoid reserving an entire row.
  const bar = zoomControls;
  if (!bar || node.right + x <= bar.left || node.left + x >= bar.right ||
      node.bottom + y <= bar.top || node.top + y >= bar.bottom) return { x, y };

  // At small scales a node may even fit below or to the right of the controls.
  const choices: { x: number; y: number }[] = [];
  for (const [min, max] of [[view.left, bar.left], [bar.right, view.right]]) {
    if (max - min >= node.right - node.left) choices.push({ x: revealAxis(node.left, node.right, min, max), y });
  }
  for (const [min, max] of [[view.top, bar.top], [bar.bottom, view.bottom]]) {
    if (max - min >= node.bottom - node.top) choices.push({ x, y: revealAxis(node.top, node.bottom, min, max) });
  }
  return choices.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0] ?? { x, y };
}

export function edgePan(x: number, y: number, width: number, height: number) {
  if (x < 0 || y < 0 || x > width || y > height) return { x: 0, y: 0 };
  const speed = (p: number, size: number) => { const band = Math.min(56, size / 4); return p < band ? 10 * (1 - p / band) : p > size - band ? -10 * (1 - (size - p) / band) : 0; };
  return { x: speed(x, width), y: speed(y, height) };
}

export function contentBounds(boxes: { x: number; y: number; w: number; h: number }[], padding = 50) {
  const valid = boxes.filter(b => [b.x, b.y, b.w, b.h].every(Number.isFinite));
  if (!valid.length) return { x: 0, y: 0, w: 700, h: 400 };
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const b of valid) {
    left = Math.min(left, b.x); top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.w); bottom = Math.max(bottom, b.y + b.h);
  }
  return { x: left - padding, y: top - padding, w: right - left + padding * 2, h: bottom - top + padding * 2 };
}
