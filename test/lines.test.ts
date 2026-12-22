import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast, rgb, lineColor, edgePath } from '../src/lines';
test('automatic and inverse lines stay visible across light, dark, gray and saturated backgrounds', () => {
  for (let r=0;r<=255;r+=17) for(let g=0;g<=255;g+=17) for(let b=0;b<=255;b+=17) for(const mode of ['auto','inverse']) {
    const bg=`rgb(${r}, ${g}, ${b})`;assert.ok(contrast(rgb(bg),rgb(lineColor(bg,mode)))>=3);
  }
});
test('inverse inverts screenshot background; middle gray falls back to readable contrast',()=>{
 assert.equal(lineColor('#2b2e3e','inverse'),'#d4d1c1');assert.ok(contrast(rgb('#808080'),rgb(lineColor('#808080','inverse')))>=3);
 assert.equal(lineColor('#fff','custom','#123456'),'#123456');assert.notEqual(lineColor('#fff','custom','bad'),'bad');
});
test('line geometry preserves exact attachment points',()=>{
 assert.equal(edgePath(10,20,90,80,'straight'),'M 10 20 L 90 80');assert.equal(edgePath(10,20,90,80,'elbow'),'M 10 20 H 50 V 80 H 90');assert.equal(edgePath(10,20,90,80),'M 10 20 C 50 20, 50 80, 90 80');
});
