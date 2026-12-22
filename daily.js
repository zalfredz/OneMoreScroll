// Calendar arithmetic uses the local date as a label, independent of daylight saving changes.
const Daily = (() => {
  const dayNumber = day => Date.parse(day + 'T00:00:00Z') / 86400000;
  const shift = (day, n) => new Date((dayNumber(day) + n) * 86400000).toISOString().slice(0, 10);
  const goals = [
    { label: 'Send 2 echoes', progress: g => `${Math.min(2,g.echoes)}/2 echoes`, met: g => g.echoes >= 2 },
    { label: 'Open zero alerts', progress: g => g.hits ? 'Alert opened' : 'No alerts', met: g => g.hits === 0 },
    { label: 'Fool the Feed 4 times', progress: g => `${Math.min(4,g.turns - g.called)}/4 fooled`, met: g => g.turns - g.called >= 4 },
    { label: 'Beat the clock', progress: g => `≤${g.par}s`, timed: true, met: g => g.time <= g.par },
    { label: 'Save one skill', progress: () => 'Save 1 skill', met: g => g.charges >= 1 },
  ];
  function target(day, game) {
    const goal = goals[dayNumber(day) % goals.length];
    return game && goal.timed ? { ...goal, label: `Finish in ${game.par}s or less` } : goal;
  }
  function record(log, g) {
    const day = g.day;
    const entry = log[day] ??= { attempts: 0 };
    entry.attempts++;
    if (g.over === 'bed') {
      entry.best = Math.min(entry.best ?? Infinity, g.time);
      entry.gold ||= target(day).met(g);
    }
    // Keep the last week of play, including losses, without saving any routes.
    for (const d of Object.keys(log)) if (d < shift(day, -6)) delete log[d];
    return entry;
  }
  function week(log, day) {
    return Array.from({ length: 7 }, (_, i) => {
      const key = shift(day, i - 6), run = log[key];
      return { day: key, label: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(key).getUTCDay()],
        mark: run?.gold ? '★' : run?.best != null ? '✓' : run?.attempts ? '·' : '–' };
    });
  }
  return { target, record, week, shift };
})();
if (typeof module !== 'undefined') module.exports = Daily;
