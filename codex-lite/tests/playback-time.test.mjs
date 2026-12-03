import {test} from 'node:test';
import assert from 'node:assert/strict';
import {playbackTime,formatTime} from '../playback-time.mjs';

test('completion screen starts at zero and counts real seconds at the song tempo',()=>{
  assert.equal(playbackTime(0,122880,80).label,'00:00 / 01:36');
  assert.equal(playbackTime(960*80/60*12.8,122880,80).elapsed,12);
});
test('jumping to a section preserves its position within the whole song',()=>{
  assert.equal(playbackTime(61440,122880,80).label,'00:48 / 01:36');
  assert.equal(playbackTime(76800,122880,80).label,'01:00 / 01:36');
});
test('fractional song lengths round the total up, and completion reaches that total',()=>{
  assert.equal(playbackTime(0,122880,88).total,88);
  assert.equal(playbackTime(122879,122880,88).elapsed,87);
  assert.equal(playbackTime(122880,122880,88).label,'01:28 / 01:28');
});
test('audio preroll and release cannot show a negative or overflowing counter',()=>{
  assert.equal(playbackTime(-960,122880,96).elapsed,0);
  assert.equal(playbackTime(200000,122880,96).label,'01:20 / 01:20');
});
test('standard player formatting pads seconds and carries cleanly into minutes',()=>{
  for(const [seconds,label]of [[0,'00:00'],[9,'00:09'],[59.99,'00:59'],[60,'01:00'],[77,'01:17'],[80,'01:20'],[600,'10:00']])assert.equal(formatTime(seconds),label);
});
