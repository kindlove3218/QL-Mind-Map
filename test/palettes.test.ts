import { test } from 'node:test';
import assert from 'node:assert/strict';
import { palettes, readableColor } from '../src/palettes';
import { rgb, contrast } from '../src/lines';
test('all schemes keep branch colors readable on light, dark and colored canvases',()=>{
 for(const p of Object.values(palettes))for(const color of p.colors)for(const bg of ['#ffffff','#2c3041','#808080','#faf8f2','#20242c','#478568'])assert.ok(contrast(rgb(readableColor(color,bg)),rgb(bg))>=3);
});
