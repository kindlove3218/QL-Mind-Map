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
