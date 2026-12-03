import {test} from 'node:test';
import assert from 'node:assert/strict';
import {playbackTime} from '../playback-time.mjs';

test('completion screen starts at zero and counts real seconds at the song tempo',()=>{
  assert.deepEqual(playbackTime(0,122880,80),{elapsed:0,total:96,label:'已播 0 秒 / 共 96 秒'});
  assert.equal(playbackTime(960*80/60*12.8,122880,80).elapsed,12);
});
test('jumping to a section preserves its position within the whole song',()=>{
  assert.equal(playbackTime(61440,122880,80).label,'已播 48 秒 / 共 96 秒');
  assert.equal(playbackTime(76800,122880,80).label,'已播 60 秒 / 共 96 秒');
});
test('fractional song lengths round the total up, and completion reaches that total',()=>{
  assert.equal(playbackTime(0,122880,88).total,88);
  assert.equal(playbackTime(122879,122880,88).elapsed,87);
  assert.equal(playbackTime(122880,122880,88).label,'已播 88 秒 / 共 88 秒');
});
test('audio preroll and release cannot show a negative or overflowing counter',()=>{
  assert.equal(playbackTime(-960,122880,96).elapsed,0);
  assert.equal(playbackTime(200000,122880,96).label,'已播 80 秒 / 共 80 秒');
});
