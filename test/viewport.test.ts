import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgePan, isTitleClipped, revealOffset } from '../src/viewport';

test('short and wrapped titles do not repeat on hover, even with hidden overflow', () => {
  for (const height of [20, 120]) {
    const box = { clientWidth: 80, scrollWidth: 80, clientHeight: height, scrollHeight: height };
    assert.equal(isTitleClipped(box, { overflowX: 'hidden', overflowY: 'hidden' }), false);
  }
});

test('clipping must hide content on the overflowing axis and is rechecked after resize', () => {
  const box = { clientWidth: 80, scrollWidth: 130, clientHeight: 25, scrollHeight: 25 };
  const style = { overflowX: 'hidden', overflowY: 'visible' };
  assert.equal(isTitleClipped(box, style), true);
  box.clientWidth = 130;
  assert.equal(isTitleClipped(box, style), false);
  box.scrollHeight = 75;
  assert.equal(isTitleClipped(box, style), false);
  style.overflowY = 'clip';
  assert.equal(isTitleClipped(box, style), true);
  box.clientHeight = 0;
  assert.equal(isTitleClipped(box, style), false);
});
test('edge panning only runs inside edge band with proportional speed', () => {
 assert.deepEqual(edgePan(400,300,800,600),{x:0,y:0});
 assert.deepEqual(edgePan(-1,300,800,600),{x:0,y:0});
 assert.ok(edgePan(2,300,800,600).x>edgePan(40,300,800,600).x);
 assert.ok(edgePan(799,599,800,600).x<0); assert.ok(edgePan(799,599,800,600).y<0);
});

test('fit bounds follow free placement including negative coordinates', async () => {
 const { contentBounds } = await import('../src/viewport');
 const boxes = [{x:-600,y:-300,w:200,h:60},{x:-200,y:80,w:150,h:90}];
 assert.deepEqual(contentBounds(boxes),{x:-650,y:-350,w:650,h:570});
 const shifted = contentBounds(boxes.map(b=>({...b,x:b.x+5000,y:b.y+9000})));
 assert.deepEqual(shifted,{x:4350,y:8650,w:650,h:570});
});

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, right: left + width, bottom: top + height });
const pane = rect(40, 100, 600, 400);
const controls = rect(450, 430, 170, 50);
const still = { x: 0, y: 0 };

test('keyboard navigation leaves a visible node in place, even near a pane edge', () => {
  assert.deepEqual(revealOffset(rect(40, 100, 100, 40), pane), still);
  assert.deepEqual(revealOffset(rect(80, 459, 90, 40), pane, controls), still);
  assert.deepEqual(revealOffset(rect(510, 200, 130, 30), pane, controls), still);
});

test('each edge moves just the clipped axis, with a small inset in screen pixels', () => {
  assert.deepEqual(revealOffset(rect(120, 32, 90, 40), pane), { x: 0, y: 76 });
  assert.deepEqual(revealOffset(rect(120, 487, 90, 40), pane), { x: 0, y: -35 });
  assert.deepEqual(revealOffset(rect(-70, 150, 90, 40), pane), { x: 118, y: 0 });
  assert.deepEqual(revealOffset(rect(600.5, 150, 90, 40), pane), { x: -58.5, y: 0 });
});

test('a near-full node fits without oscillation, an oversized node shows its beginning', () => {
  assert.deepEqual(revealOffset(rect(38, 110, 597, 395), pane), { x: 5, y: -10 });
  assert.deepEqual(revealOffset(rect(43, 100, 597, 395), pane), still);
  assert.deepEqual(revealOffset(rect(50, -650, 800, 900), pane, controls), { x: -10, y: 750 });
  assert.deepEqual(revealOffset(rect(40, 100, 800, 900), pane, controls), still);
  assert.deepEqual(revealOffset(rect(110, 250, 80, 800), pane), { x: 0, y: -150 });
});

test('use the shorter feasible detour around the floating zoom controls', () => {
  assert.deepEqual(revealOffset(rect(355, 450, 100, 40), pane, controls), { x: -13, y: 0 });
  assert.deepEqual(revealOffset(rect(490, 400, 100, 40), pane, controls), { x: 0, y: -18 });
  assert.deepEqual(revealOffset(rect(190, 430, 450, 70), pane, controls), { x: 0, y: -78 });
  assert.deepEqual(revealOffset(rect(400, 120, 180, 370), pane, controls), { x: -138, y: 0 });
  assert.deepEqual(revealOffset(rect(505, 475, 18, 8), pane, controls), { x: 0, y: 13 });
});

test('a hidden or unmeasurable pane or node never moves the map', () => {
  assert.deepEqual(revealOffset(rect(0, 0, 0, 60), pane), still);
  assert.deepEqual(revealOffset(rect(0, 0, 120, 60), rect(0, 0, 0, 0)), still);
});

test('repeated reveals settle in one step across zoom levels and initial placements', () => {
  for (const zoom of [.15, .5, 1, 1.75, 2.4, 3]) {
    for (const left of [-500, 42, 280, 550, 1200]) for (const top of [-300, 100, 320, 460, 800]) {
      const original = rect(left, top, 120 * zoom, 42 * zoom);
      const delta = revealOffset(original, pane, controls);
      const next = rect(left + delta.x, top + delta.y, 120 * zoom, 42 * zoom);
      assert.ok(next.left >= pane.left && next.right <= pane.right);
      assert.ok(next.top >= pane.top && next.bottom <= pane.bottom);
      assert.ok(next.right <= controls.left || next.left >= controls.right ||
        next.bottom <= controls.top || next.top >= controls.bottom);
      assert.deepEqual(revealOffset(next, pane, controls), still);
    }
  }
});
