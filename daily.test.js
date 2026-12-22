const assert = require('node:assert/strict');
const Daily = require('./daily.js');
const log = {};
for (let i = 0; i < 10; i++) {
  const day = Daily.shift('2026-12-27', i);
  const run = { day, over:'caught', echoes:2, hits:0, turns:6, called:1, time:10, par:12, charges:1 };
  Daily.record(log, run);
  assert.equal(Daily.week(log, day).at(-1).mark, '·');
  run.over = 'bed';
  Daily.record(log, run);
  run.time = 11;
  Daily.record(log, run);
  assert.equal(log[day].best, 10);
  assert.equal(log[day].attempts, 3);
  assert.equal(Daily.week(log, day).at(-1).mark, '★');
}
assert.equal(Object.keys(log).length, 7);
assert.equal(Daily.shift('2024-03-01', -1), '2024-02-29');
console.log('Daily calendar OK');
