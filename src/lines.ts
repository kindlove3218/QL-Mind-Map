type RGB = [number, number, number];
export function rgb(value: string): RGB {
  const hex = value.match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/i)?.[1];
  if (hex) { const h = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB; }
  const normalized = value.startsWith('color(srgb') ? value.replace('color(srgb', '') : value.replace(/^rgba?\(/, '');
  const numbers = normalized.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  return numbers?.length === 3 ? numbers.map(n => Math.round(Math.max(0, Math.min(255, n * (value.startsWith('color(srgb') ? 255 : 1))))) as RGB : [255, 255, 255];
}
export function contrast(a: RGB, b: RGB): number {
  const lum = (c: RGB) => c.map(x => { const s = x / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; }).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
  const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
export function lineColor(background: string, mode = 'auto', custom?: string): string {
  if (mode === 'custom' && custom && /^#[0-9a-f]{6}$/i.test(custom)) return custom;
  const bg = rgb(background), black: RGB = [0, 0, 0], white: RGB = [255, 255, 255];
  const end = contrast(bg, black) > contrast(bg, white) ? black : white;
  let color = bg.map(n => 255 - n) as RGB;
  if (mode !== 'inverse' || contrast(bg, color) < 3) {
    color = end;
    for (let alpha = .5; alpha <= 1; alpha += .025) {
      const candidate = bg.map((n, i) => Math.round(n + (end[i] - n) * alpha)) as RGB;
      if (contrast(bg, candidate) >= 3) { color = candidate; break; }
    }
  }
  return '#' + color.map(n => n.toString(16).padStart(2, '0')).join('');
}
export function edgePath(a: number, b: number, c: number, d: number, shape = 'curve'): string {
  if (shape === 'straight') return `M ${a} ${b} L ${c} ${d}`;
  if (shape === 'elbow') { const mid = (a + c) / 2; return `M ${a} ${b} H ${mid} V ${d} H ${c}`; }
  return `M ${a} ${b} C ${a + (c - a) / 2} ${b}, ${c - (c - a) / 2} ${d}, ${c} ${d}`;
}
