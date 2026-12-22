import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgePan, isTitleClipped } from '../src/viewport';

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
