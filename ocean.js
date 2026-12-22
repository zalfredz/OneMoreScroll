// Painted once at viewport resolution. Only the swimmers and motes move.
const ocean = (() => {
  let backdrop, last = -1;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function glow(c, x, y, r, color) {
    const fill = c.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, color); fill.addColorStop(1, color.slice(0, 7) + '00');
    dot(c, fill, x, y, r);
  }
  function kelp(c, x, y, h, color, sway) {
    c.save(); c.translate(x, y); c.scale(h / 95, h / 95);
    c.fillStyle = color;
    c.fill(new Path2D(`M-4 0 Q-14 -24 ${sway} -53 Q${-sway} -80 6 -95 Q${4-sway} -76 ${sway+7} -54 Q-4 -22 6 0Z`));
    for (let k = 1; k < 5; k++) {
      c.save(); c.translate(-1 + sway * .4, -k * 13); c.scale(k % 2 ? -1 : 1, 1);
      c.fill(new Path2D('M-4 5Q3 -15 18 -19Q16 -4 -4 5')); c.restore();
    }
    c.restore();
  }
  function fan(c, x, y, h, color) {
    c.save(); c.translate(x, y); c.scale(h / 98, h / 98);
    line(c, color, 11, 'M0 2Q8 -15 -4 -46T-4 -87M2 -16Q-31 -26 -27 -60M-2 -32Q27 -37 23 -74M-3 -56Q13 -63 10 -83');
    line(c, color, 7, 'M-26 -44Q-45 -46 -40 -65M-24 -35Q-13 -48 -17 -62M21 -49Q42 -49 37 -76M-6 -71Q-22 -73 -18 -94');
    for (const [a,b] of [[-40,-65],[-18,-94],[37,-76],[10,-83],[-4,-87]]) dot(c, '#ffddbf90', a, b, 3.2);
    c.restore();
  }
  function paint(w, h) {
    const b = document.createElement('canvas'); b.width = w; b.height = h;
    const c = b.getContext('2d'), rand = seeded(474), u = Math.min(w, h);
    const sky = c.createLinearGradient(0, 0, 0, h);
    ['#168fab','#0b5688','#10386c','#101e52','#080e2f'].forEach((k, i) => sky.addColorStop(i / 4, k));
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    glow(c, w * .46, -.26 * h, h * .99, '#4bfff3ac');
    for (let i = 0; i < 23; i++) {
      const x = rand() * w, d = (x / w - .61) * h * .76, a = rand() * .065 * w;
      const g = c.createLinearGradient(0, 0, 0, h * (.32 + rand() * .66));
      g.addColorStop(0, '#a3fff824'); g.addColorStop(1, '#8df7ff00'); c.fillStyle = g;
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x + a, 0); c.lineTo(x + a * 2 + d, h); c.lineTo(x + d, h); c.fill();
    }
    for (let i = 0; i < 260; i++) {
      const x = rand() * w, y = rand() ** 3 * h * .13;
      box(c, '#b3fff620', x, y, (1 - y / h * 4) * rand() * u * .11, rand() * 6 + 1, 5);
    }
    // Distant shelves, then two closer layers of reef on each side.
    for (const flip of [false, true]) {
      c.save(); if (flip) { c.translate(w, 0); c.scale(-1, 1); }
      for (let j = 0; j < 3; j++) {
        const col = ['#102f61a8','#0a1d48','#060e2d'][j];
        const lip = i => h * (.48 + j * .155 + Math.sin(i * 1.3 + 4) * .036 + .38 * (i / 13) ** .85);
        const dx = w * (.05 - j * .009);
        for (let i = 0; i < 15; i++) {
          const x = i * dx, y = lip(i) + rand() * .04 * h;
          box(c, col, x - dx, y, dx * 2 + 1, h, .045 * u);
          for (let k = 0; k < 5; k++) kelp(c, x + dx * rand(), y + .05 * u, (.07 + rand() * .18) * u, col, rand() * 18 - 9);
          if (j === 1 && i < 6) {
            fan(c, x, y + u * .035, (.07 + rand() * .13) * u, ['#5651a1','#bb548b','#277fa2'][i % 3]);
            glow(c, x, y - u * .055, u * .145, '#af64ff36');
          }
          if (j === 2 && i < 6) {
            const f = (.11 + rand() * .14) * u;
            kelp(c, x, y + .025 * u, f, '#16537a', rand() * 14);
            for (let q = 0; q < 5; q++) dot(c,'#47fadd88', x + rand() * dx, y - f * rand(), rand() * 3);
          }
        }
      }
      c.restore();
    }
    return b;
  }
  function jelly(c, x, y, scale, t, pink) {
    c.save(); c.translate(x,y); c.scale(scale,scale);
    glow(c, 0, 0, 110, pink ? '#fe6bea42' : '#59fff448');
    const col = pink ? '#ffa8ed' : '#7ef5ff';
    for (let i = 0; i < 5; i++) {
      const d = Math.sin(t + i * .65) * 10;
      line(c, col + '9a', 3, `M${i * 12 - 24} 4q${d} 17 0 33t${d} ${27 + 15 * Math.cos(i * 3)}`);
    }
    c.scale(1 + .054 * Math.sin(t), 1 - .07 * Math.sin(t));
    c.fillStyle = col + 'af';
    c.fill(new Path2D('M-37 6C-37 -52 37 -52 37 6Q30 17 18 6Q9 17 0 6Q-9 17 -18 6Q-28 17 -37 6'));
    line(c,'#edffffad',4,'M-24 -13q3 -9 14 -12'); dot(c, '#ffffffc2', 15,-14,3);
    for (const a of [-9,9]) dot(c,'#18316d',a,-3,2.4);
    c.restore();
  }
  function fish(c, x, y, s, color, t) {
    c.save(); c.translate(x, y); c.scale(s, Math.abs(s)); c.rotate(.13 * Math.cos(t));
    c.fillStyle = color; c.beginPath(); c.ellipse(0,0,14,7,0,0,7); c.fill();
    c.scale(1 + .08 * Math.sin(t * 4), 1); c.fill(new Path2D('M-9 0L-21 -8Q-18 0 -21 8Z'));
    dot(c, '#c7fbff98',7,-1,1.5); c.restore();
  }
  function render(t) {
    const canvas = $('sea'), w = innerWidth, h = innerHeight;
    const still = reduce.matches, play = document.body.dataset.screen === 'game';
    if (!backdrop || w !== canvas.width || h !== canvas.height) {
      canvas.width = w; canvas.height = h;
      backdrop = paint(w, h); last = -1;
    }
    if (last !== -1 && (still || t - last < (play ? .095 : .04))) return;
    last = t;
    const c = canvas.getContext('2d'), u = Math.min(w, h);
    c.drawImage(backdrop, 0, 0);
    for (let i = 0; i < 34; i++) {
      const x = ((i * 51 + t * 24 + 140 * Math.sin(i * 18)) % (w + 200)) - 100;
      fish(c, x, h * (.26 + .24 * (i % 3)) + 34 * Math.sin(i * 22 + t), .35 + (i % 4) * .19, '#04285975', t + i);
    }
    for (let i = 0; i < 6; i++) {
      const x = [.14,.21,.07,.87,.93,.79][i] * w;
      jelly(c, x + Math.sin(t * .55 + i) * 14, h * [.36,.49,.21,.52,.28,.23][i] + Math.cos(t * .8 + i) * 17, u / 700 * [1,.49,.32,1.2,.42,.62][i], t * 2 + i, i % 2);
    }
    for (let i = 0; i < 98; i++) {
      const x = (i * 233) % w + Math.sin(i + t * .64) * 16, y = h - (i * 137 + t * (8 + i % 19)) % h;
      if (i % 6) dot(c, '#cfffff7a', x,y, .7 + i % 3 * .45);
      else {
        c.strokeStyle = '#aafbff60'; c.lineWidth = 1.4; c.beginPath(); c.arc(x,y,5 + i % 7,0,7); c.stroke();
        dot(c, '#f1ffff82', x-2, y-3, 1.4);
      }
    }
  }
  return { render, glow, fan, kelp, fish };
})();
