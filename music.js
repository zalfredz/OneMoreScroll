// "After Lights Out" • 16 bars, 4/4. The score and game cues share one audio clock.
// Each melody entry is [sixteenth, MIDI note, duration in sixteenths].
const score = (() => {
  const changes = [
    [38, 53,57,60,64], [34, 53,57,62,65], [41, 53,57,60,67], [36, 52,55,60,62],
    [38, 53,57,60,64], [34, 53,57,62,65], [31, 53,58,62,69], [33, 52,55,61,64],
    [34, 53,57,62,65], [36, 52,55,60,64], [33, 52,55,60,64], [38, 53,57,60,65],
    [31, 53,58,62,69], [36, 52,55,60,64], [41, 53,57,60,67], [33, 52,55,61,64],
  ];
  const lead = [
    [[0,69,3],[3,72,1],[4,76,3],[8,74,2],[11,69,4]],
    [[2,65,2],[4,69,2],[7,72,3],[12,70,2],[14,69,2]],
    [[0,67,3],[3,69,1],[4,72,3],[8,76,2],[11,79,4]],
    [[0,76,3],[6,74,5],[13,72,1],[14,74,2]],
    [[0,69,3],[3,72,1],[4,76,3],[8,74,2],[11,81,4]],
    [[2,77,2],[4,76,2],[7,74,3],[12,72,2],[14,69,2]],
    [[0,70,5],[6,69,2],[8,67,3],[11,65,3]],
    [[0,64,2],[3,67,2],[6,69,4],[12,73,2],[14,76,2]],
    [[0,77,6],[7,76,1],[8,74,4],[14,69,2]],
    [[0,67,2],[3,72,3],[7,76,4],[12,74,3]],
    [[0,72,5],[6,67,2],[8,69,4],[14,72,2]],
    [[0,76,3],[3,77,1],[4,81,4],[10,79,2],[12,77,2],[14,76,2]],
    [[0,74,6],[7,70,3],[12,69,2],[14,67,2]],
    [[0,64,3],[3,67,2],[6,72,4],[12,74,4]],
    [[0,76,3],[3,77,1],[4,79,3],[8,76,2],[11,72,5]],
    [[0,73,4],[6,76,3],[10,69,2],[12,67,2],[14,64,2]]
  ];
  let ctx, master, music, delay, noise, next, stepNo = 0;
  const gain = (vol, to) => {
    const g = ctx.createGain(); g.gain.value = vol; g.connect(to); return g;
  };
  function wake() {
    if (save.muted || !window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = gain(.8, ctx.destination);
      music = gain(0, master);
      delay = ctx.createDelay(); delay.delayTime.value = .33;
      delay.connect(gain(.21, music)); delay.connect(gain(.24, delay));
      noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .25), ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      next = ctx.currentTime + .035;
      setInterval(schedule, 25);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    levels();
  }
  function levels() {
    if (!ctx) return;
    master.gain.setTargetAtTime(save.muted || document.hidden ? 0 : .8, ctx.currentTime, .015);
    music.gain.setTargetAtTime(save.noMusic ? 0 : .76, ctx.currentTime, .06);
  }
  function tone(freq, t, dur, amp, type = 'sine', to = music, wet = false, end = 0, attack = .006) {
    const osc = ctx.createOscillator(), env = gain(0, to);
    if (wet) env.connect(delay);
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (end) osc.frequency.exponentialRampToValueAtTime(end, t + dur * .7);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(amp, t + attack);
    env.gain.exponentialRampToValueAtTime(.0001, t + dur);
    osc.connect(env); osc.start(t); osc.stop(t + dur + .01);
  }
  function drum(t, hz, amp, dur) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = gain(0, music);
    src.buffer = noise; filter.type = 'highpass'; filter.frequency.value = hz;
    env.gain.setValueAtTime(amp, t); env.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(filter).connect(env); src.start(t); src.stop(t + dur);
  }
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  function playStep(t, s, bar, unit, run, danger, final) {
    const [root, ...chord] = changes[bar];
    const motif = lead[bar].find(n => n[0] === s);
    if (motif) {
      const f = hz(motif[1]);
      tone(f, t, unit * motif[2] + .28, .105, 'triangle', music, true);
      tone(f * 2.003, t, .18, .032);
      tone(f * .998, t, .42, .042, 'sine', music, true);
    }
    if (s === 0 || s === 10) chord.forEach((n, i) => {
      tone(hz(n), t + i * .018, s ? .7 : 1.65, s ? .036 : .062, 'sine', music, true, 0, .028);
      tone(hz(n + 12) * 1.003, t + i * .018, .42, .012);
    });
    if (s === 0 || s === 7 || s === 10 || (run && s === 14)) {
      const f = hz(root + (s === 7 ? 12 : s === 14 ? 7 : 0));
      tone(f, t, s ? .38 : .82, .175, 'triangle'); tone(f, t, s ? .4 : .78, .09);
    }
    if (s === 0 || s === 10 || (run && (s === 6 || s === 8)) || (danger && s === 14))
      tone(155, t, .23, run ? .34 : .21, 'sine', music, false, 39, .003);
    if (s === 4 || s === 12) {
      drum(t, 1400, run ? .095 : .05, .16); tone(193, t, .135, .09, 'triangle', music, false, 105);
      if (run) drum(t + .023, 2200, .045, .115);
    }
    if (!(s % 2) || danger) drum(t, 7200, s % 4 === 2 ? .055 : .022, s === 14 ? .135 : .055);
    if (run && (s % 2 || danger || final)) {
      const n = chord[[0,1,2,3,2,1,3,1][s % 8]];
      tone(hz(n + (final ? 24 : 12)), t, .19, danger ? .066 : .037, 'triangle');
    }
  }
  function schedule() {
    if (ctx.state !== 'running' || document.hidden || save.muted || save.noMusic) return;
    if (next < ctx.currentTime) next = ctx.currentTime + .018;
    const run = G && !$('game').hidden && (B ? started() && !B.done : G.ready && !G.over);
    const danger = run && (B?.local ? B.players.some(p => p.danger > .23) : G.danger > .23);
    const final = run && !G.pages.size;
    const unit = 15 / (run ? final ? 146 : danger ? 138 : 124 : 96);
    while (next < ctx.currentTime + .13) {
      const s = stepNo % 16, bar = (stepNo >> 4) % 16;
      playStep(next + (s % 2) * unit * .085, s, bar, unit, run, danger, final);
      next += unit; stepNo++;
    }
  }
  function cue(freq, length, delay = 0, type = 'sine', volume = .1) {
    if (!ctx || save.muted) return;
    const t = ctx.currentTime + delay;
    if (type === 'sawtooth' || type === 'square') tone(freq, t, length, volume, 'triangle', master, false, freq * .56);
    else {
      tone(freq, t, length + .04, volume, type, master);
      if (freq > 300) tone(freq * 1.5, t + .016, length + .075, volume * .26, 'sine', master);
    }
  }
  document.addEventListener('visibilitychange', levels);
  return { wake, levels, cue };
})();
