// Replay the same first fork with normal game inputs and no retry override.
const assert = require('node:assert/strict');
const { newBrain, newNight, press, tick, step, NAMES } = require('./core.js');
const RIGHT = 1, LEFT = 3;

function approach(brain) {
  const game = newNight(0, 140, brain);
  press(game, RIGHT);
  for (let frame = 0; frame < 120 && !game.forecast; frame++) tick(game, 1 / 60);
  assert.equal(game.forecast.cell, 86);
  assert.notEqual(game.me.cell, 86);
  assert.deepEqual(game.forecast.s.legal, [RIGHT, LEFT]);
  assert.equal(game.forecast.memory, false);
  assert.equal(game.turns, 0);
  return game;
}
function practice(brain, choice, count) {
  for (let run = 0; run < count; run++) {
    const game = approach(brain);
    for (let frame = 0; frame < 90 && game.me.cell !== 86; frame++) tick(game, 1 / 60);
    press(game, choice);
    tick(game, 1 / 60);
    assert.equal(game.choices[0].dir, choice);
  }
}
function check(brain, expected, minimum = .9) {
  const game = approach(brain);
  const { guess, trap } = game.forecast;
  assert.equal(guess.dir, expected);
  assert.equal(trap.cell, step(game.m, 86, expected));
  assert.ok(game.traps.includes(trap));
  assert.ok(guess.sure > minimum);
  console.log(brain.turns, 'choices ->', NAMES[expected], guess.sure.toFixed(4), 'trap at', trap.cell);
}

const left = newBrain(), right = newBrain();
assert.equal(approach(left).forecast.guess.sure, .5);
practice(left, LEFT, 8);
practice(right, RIGHT, 8);
check(left, LEFT);
check(right, RIGHT);
// Save and reload the model, then change the habit. The forecast must switch too.
const changed = JSON.parse(JSON.stringify(left));
practice(changed, RIGHT, 8);
check(changed, RIGHT, .5);
assert.equal(approach(newBrain()).forecast.guess.sure, .5);
