import test from 'node:test';
import assert from 'node:assert/strict';
import {starField} from '../../../static/site/scene/star-field.js';

function photo(background=0){
  const width=32,height=16,data=new Uint8ClampedArray(width*height*4);
  function pixel(x,y,value){
    const i=(y*width+x)*4;
    data.fill(value,i,i+3);data[i+3]=255;
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixel(x,y,background);
  return {width,height,data,pixel};
}

test('trail heads use top-down pixel centres and one centroid per saturated core',()=>{
  const sky=photo();
  sky.pixel(7,4,255);sky.pixel(8,4,255);
  sky.pixel(22,11,255);
  const stars=starField(sky);
  assert.equal(stars.length,6);
  assert.deepEqual([...stars.slice(0,5)],[8/32,4.5/16,1,22.5/32,11.5/16]);
  assert.ok(stars[5]>0 && stars[5]<1);
});

test('diffuse cloud and faint grain do not seed trails',()=>{
  const sky=photo(102);
  sky.pixel(19,6,126);
  assert.equal(starField(sky).length,0);
  sky.pixel(7,9,240);
  assert.deepEqual([...starField(sky)],[7.5/32,9.5/16,1]);
});

test('retain the strongest local contrasts in stable order within the trail budget',()=>{
  const sky=photo();
  sky.pixel(5,6,111);
  sky.pixel(13,6,182);
  sky.pixel(24,6,255);
  const stars=starField(sky,2);
  assert.deepEqual(stars,starField(sky,2));
  assert.equal(stars.length,6);
  assert.equal(stars[0],24.5/32);
  assert.equal(stars[3],13.5/32);
  assert.ok(stars[2]>stars[5] && stars[5]>0);
});
