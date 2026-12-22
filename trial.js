// Fixed-seed time trials share the same 60 Hz simulation on the client and score server.
const Trial = (() => {
  const core = typeof module !== 'undefined' ? require('./core.js') : {newNight, newBrain, tick, press, useSkill};
  const seeds = [42, 1309, 721, 1723, 2681, 503, 609, 709, 822, 969, 1066, 1119, 1221, 1377, 1441];
  const maxFrames = 60 * 180;
  function start(n) {
    const g = core.newNight(n, seeds[n], core.newBrain(), 'kiko');
    return Object.assign(g, { mode:'trial', replay:'', accumulator:0 });
  }
  function advance(g, code) {
    // 0 = no direction, 1..4 = up/right/down/left, add 5 to use a skill.
    const events = code >= 5 ? core.useSkill(g) || [] : [];
    if (code % 5) core.press(g, code % 5 - 1);
    g.replay += code;
    events.push(...core.tick(g,1/60));
    if (!g.over && g.replay.length === maxFrames) {
      g.over = 'timeout'; events.push({ type:'timeout' });
    }
    return events;
  }
  function verify(n, replay) {
    if (!Number.isInteger(n) || n < 0 || n >= seeds.length || typeof replay !== 'string'
        || !replay.length || replay.length > maxFrames || /[^0-9]/.test(replay)) return false;
    const g = start(n);
    for (const code of replay) {
      if (g.over) return false;
      advance(g, Number(code));
    }
    return g.over === 'bed';
  }
  return { start, advance, verify, count: seeds.length };
})();
if (typeof module !== 'undefined') module.exports = Trial;
