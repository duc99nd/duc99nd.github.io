{
  const $ = (id) => document.getElementById(id);

  // A water buffalo grazes on the contribution calendar. It walks by itself until a visitor takes the lead.
  const LIVE = 'https://raw.githubusercontent.com/duc99nd/duc99nd/output/profile.json';
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down' };
  const ROWS = 7, BOTTOM = 0.8;
  const board = $('board'), ctx = board.getContext('2d'), game = board.closest('.game');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const idle = $('status').textContent;
  let days = [], cell = 20, cols = 53, left = 0, first = 0, top = 2.4;
  let grass = new Map(), total = 0, score = 0, time = 0;
  let playing = false, over = false, seen = true, last = 0, colors = {};
  // x and y are the square under the muzzle; `step` is how far it is towards the next square.
  const buffalo = { x: 4, y: 3, next: null, step: 0, side: 1, turn: 1, head: 0, pause: 0, legs: 0, ready: false };
  let heading = null, wanted = [];

  const key = (x, y) => x + ',' + y;
  const weeks = () => Math.ceil(days.length / 7);
  const niceDate = (iso) => new Date(iso + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const best = {
    get() { try { return Number(localStorage.getItem('graze-best')) || 0; } catch { return 0; } },
    set(v) { try { localStorage.setItem('graze-best', String(v)); } catch { /* private mode */ } },
  };

  function readColors() {
    const probe = document.createElement('i');
    game.append(probe);
    for (const name of ['cell', 'day1', 'day2', 'day3', 'day4', 'blade1', 'blade2', 'blade3', 'blade4', 'hide', 'shade', 'hoof', 'nose', 'horn', 'horn2', 'eye']) {
      probe.style.color = `var(--${name})`;
      colors[name] = getComputedStyle(probe).color;
    }
    probe.remove();
  }

  // The grass grows back wherever there was a contribution.
  function grow() {
    grass = new Map();
    days.forEach(([date, count], i) => {
      const x = Math.floor(i / 7) - first;
      if (count > 0 && x >= 0 && x < cols) grass.set(key(x, i % 7), { x, y: i % 7, date, count, size: still.matches ? 1 : 0, eaten: false });
    });
    total = grass.size;
    score = 0; time = 0; over = false;
    $('score').textContent = 0;
    $('goal').textContent = total;
    $('time').textContent = '';
  }

  function reset() {
    grow();
    Object.assign(buffalo, { x: Math.min(5, cols - 1), y: 3, next: null, step: 0, side: 1, turn: 1, head: 0, pause: 0, ready: true });
    heading = null; wanted = [];
  }

  function resize() {
    const width = board.clientWidth, ratio = devicePixelRatio || 1;
    cell = Math.max(13, Math.min(30, width / 53));
    top = Math.max(2.4, 48 / cell - 0.8); // room for the egret on small boards
    const fit = Math.floor(width / cell + 0.01), height = (top + ROWS + BOTTOM) * cell;
    const changed = fit !== cols || !buffalo.ready;
    cols = fit;
    left = (width - cols * cell) / 2;
    first = cols >= weeks() ? -Math.floor((cols - weeks()) / 2) : weeks() - cols;
    board.width = width * ratio;
    board.height = height * ratio;
    board.style.height = height + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (changed) { if (playing) stop(); else reset(); }
    draw(0);
  }

  function square(x, y, color) {
    const size = cell * 0.82;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(left + (x + 0.5) * cell - size / 2, (y + top + 0.5) * cell - size / 2, size, size, cell * 0.18);
    ctx.fill();
  }

  const BLADES = [[-4.4, -1.8, 0.7], [-2, -0.8, 0.95], [0.3, 0.6, 1.1], [2.4, 1.8, 0.85], [4.6, 2.6, 0.65]];
  const level = (count) => (count > 15 ? 4 : count > 6 ? 3 : count > 2 ? 2 : 1);

  function tuft({ x, y, count, size }) {
    const n = level(count), h = 7 + n * 2.2, u = cell / 16;
    ctx.save();
    ctx.translate(left + (x + 0.5) * cell, (y + top + 0.91) * cell);
    ctx.scale(u, u * size);
    ctx.fillStyle = colors['day' + n];
    ctx.beginPath();
    ctx.roundRect(-6.5, -13.1, 13.1, 13.1, 2.9);
    ctx.fill();
    ctx.fillStyle = colors['blade' + n];
    ctx.beginPath();
    for (const [at, lean, k] of BLADES) {
      ctx.moveTo(at - 1.3, 0);
      ctx.quadraticCurveTo(at - 0.6, -h * k * 0.6, at + lean, -h * k);
      ctx.quadraticCurveTo(at + 1.2, -h * k * 0.5, at + 1.3, 0);
    }
    ctx.fill();
    ctx.restore();
  }

  // The buffalo looks to the right, stands on y = 0 and has its muzzle above x = 0.
  const SHAPES = {
    tail: 'M-53 -25C-58 -22-57 -16-58.5 -11',
    body: 'M-54 -20C-54 -27-48 -30-41 -29.5C-35 -31.5-26 -32-20 -29C-15 -26-14 -19-17 -14C-22 -9.5-44 -9-50 -12C-53 -14-54 -17-54 -20z',
    egret: 'M-44.5 -33C-41 -39-35.5 -39-33.8 -36.8C-32.5 -39-34.8 -41-33.6 -43.4C-32.6 -45.2-30 -44.8-29.8 -43C-30.5 -41.8-31.6 -42-31.7 -41C-31.4 -39-31 -36-33.5 -34C-36.5 -32-41 -33.2-44.5 -33z',
    egretLegs: 'M-38.5 -30v-3.5M-36.5 -30v-3.5',
    beak: 'M-30 -43.8l5.4 1.5-5.5 .4z',
    horn2: 'M-12.5 -27C-13 -33-18 -37-24.5 -36.5C-19.5 -34.5-17 -31-16.5 -26.5z',
    face: 'M-22 -27C-17 -29.3-11 -28.5-7.5 -25L0 -16.5C1.5 -13.5-1 -11.3-4 -11.6L-11 -14C-14 -14-18 -13-21 -14z',
    nose: 'M-3.6 -20.2L0 -16.5C1.5 -13.5-1 -11.3-4 -11.6L-6.3 -12.4C-3.5 -14-2.8 -17-3.6 -20.2z',
    ear: 'M-15 -23.5C-20 -24.5-22.5 -21.5-23 -19C-19 -18.5-15.5 -20-13.8 -22z',
    horn: 'M-10.5 -26C-12 -31.5-18 -35-27 -32.5C-20.5 -31.8-16.5 -29-15.3 -24.3z',
    leg: 'M-2.4 -1h5.2l-.5 12.4h-4.2z',
    hoof: 'M-2 11.2h4.4l.5 2.8h-5.4z',
  };
  for (const name in SHAPES) SHAPES[name] = new Path2D(SHAPES[name]);

  function drawBuffalo(now) {
    const b = buffalo, [dx, dy] = b.next ? DIRS[heading] : [0, 0], u = Math.max(1, cell / 16);
    const paint = (shape, color) => { ctx.fillStyle = color; ctx.fill(SHAPES[shape]); };
    const dot = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    const swing = b.next ? Math.sin(b.legs) * 0.32 : 0;
    ctx.save();
    ctx.translate(left + (b.x + dx * b.step + 0.5) * cell + b.turn * 9 * u, (b.y + dy * b.step + top + 0.91) * cell);
    ctx.scale((Math.abs(b.turn) < 0.08 ? 0.08 : b.turn) * u, u);
    ctx.fillStyle = 'rgb(0 0 0 / 0.18)';
    ctx.beginPath(); ctx.ellipse(-34, 0, 25, 2.6, 0, 0, 7); ctx.fill();
    ctx.save();
    ctx.translate(-53, -25); ctx.rotate(still.matches ? 0 : 0.1 + Math.sin(now / 420) * 0.22); ctx.translate(53, 25);
    ctx.strokeStyle = colors.shade; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke(SHAPES.tail);
    ctx.restore();
    for (const [x, sign, color] of [[-43.6, 1, 'shade'], [-21.6, -1, 'shade'], [-48.6, -1, 'hide'], [-27.1, 1, 'hide']]) {
      ctx.save();
      ctx.translate(x, -14); ctx.rotate(swing * sign);
      paint('leg', colors[color]); paint('hoof', colors.hoof);
      ctx.restore();
    }
    paint('body', colors.hide);
    ctx.save();
    ctx.translate(0, b.next ? Math.abs(Math.sin(b.legs)) * -0.8 : 0);
    ctx.strokeStyle = '#e9a92f'; ctx.lineWidth = 0.9; ctx.stroke(SHAPES.egretLegs);
    ctx.strokeStyle = colors.hoof; ctx.lineWidth = 0.5; ctx.stroke(SHAPES.egret);
    paint('egret', '#fff'); paint('beak', '#e9a92f'); dot(-31.7, -43.2, 0.55, '#18211c');
    ctx.restore();
    ctx.translate(-18, -21); ctx.rotate(b.head * 0.76); ctx.translate(18, 21);
    paint('horn2', colors.horn2); paint('face', colors.hide); paint('nose', colors.nose);
    dot(-0.6, -15.2, 0.7, '#18211c');
    paint('ear', colors.shade); paint('horn', colors.horn);
    dot(-8.3, -21.3, 1.2, colors.eye);
    ctx.restore();
  }

  function draw(now) {
    ctx.clearRect(0, 0, board.width, board.height);
    for (let i = 0; i < days.length; i++) {
      const x = Math.floor(i / 7) - first;
      if (x >= 0 && x < cols) square(x, i % 7, colors.cell);
    }
    for (const g of grass.values()) if (g.size > 0.02) tuft(g);
    if (buffalo.ready) drawBuffalo(now);
  }

  // By itself, the buffalo walks to the nearest grass.
  function nearest() {
    let goal = null, far = Infinity;
    for (const g of grass.values()) {
      if (g.eaten) continue;
      // Turning around costs a little, so it does not zigzag.
      const away = Math.abs(g.x - buffalo.x) + Math.abs(g.y - buffalo.y) + ((g.x - buffalo.x) * buffalo.side < 0 ? 3 : 0);
      if (away < far) { far = away; goal = g; }
    }
    if (!goal) return null;
    if (goal.x !== buffalo.x) return goal.x > buffalo.x ? 'right' : 'left';
    return goal.y > buffalo.y ? 'down' : goal.y < buffalo.y ? 'up' : null;
  }

  function choose() {
    if (playing) { if (wanted.length) heading = wanted.shift(); } else heading = nearest();
    if (!heading) return;
    const x = buffalo.x + DIRS[heading][0], y = buffalo.y + DIRS[heading][1];
    if (DIRS[heading][0]) buffalo.side = DIRS[heading][0];
    if (x < 0 || y < 0 || x >= cols || y >= ROWS) return;
    buffalo.next = [x, y];
  }

  function graze() {
    const g = grass.get(key(buffalo.x, buffalo.y));
    if (!g || g.eaten) return;
    g.eaten = true;
    score += 1;
    buffalo.pause = playing ? 0.16 : 0.6;
    $('score').textContent = score;
    $('status').textContent = `${niceDate(g.date)}: ${g.count} contribution${g.count === 1 ? '' : 's'}`;
    if (score === total && playing) finish();
  }

  function finish() {
    const taken = Math.round(time * 10) / 10, before = best.get();
    over = true; playing = false;
    if (!before || taken < before) best.set(taken);
    game.classList.remove('playing');
    $('pad').hidden = true;
    $('play').textContent = 'Play again';
    $('time').textContent = `${taken.toFixed(1)} s`;
    $('status').textContent = `You grazed all ${total} days in ${taken.toFixed(1)} seconds. ${!before ? '' : taken < before ? 'A new personal best!' : `Your best is ${before.toFixed(1)}.`}`.trim();
  }

  const towards = (from, to, by) => (from < to ? Math.min(to, from + by) : Math.max(to, from - by));

  function update(dt) {
    const b = buffalo;
    for (const g of grass.values()) g.size = towards(g.size, g.eaten ? 0 : 1, dt * (g.eaten ? 5 : 2));
    b.turn = towards(b.turn, b.side, dt * 9);
    b.head = towards(b.head, b.pause > 0 ? 1 : 0, dt * (playing ? 12 : 5));
    if (playing && heading) { time += dt; $('time').textContent = `${time.toFixed(1)} s`; }
    if (over) return;
    if (b.pause > 0) { b.pause -= dt; if (b.pause > 0) return; if (score === total && !playing) grow(); }
    if (!b.next) choose();
    if (!b.next) return;
    const speed = playing ? 10.5 : 5;
    b.step += dt * speed;
    b.legs += dt * (playing ? 17 : 9);
    if (b.step < 1) return;
    [b.x, b.y] = b.next;
    b.next = null; b.step -= 1;
    graze();
    if (b.pause > 0) b.step = 0; else choose();
    if (!b.next) b.step = 0;
  }

  function turn(next) {
    if (next !== (wanted.at(-1) ?? heading) && wanted.length < 2) wanted.push(next);
  }

  function stop() {
    playing = false;
    game.classList.remove('playing');
    $('pad').hidden = true;
    $('play').textContent = 'Play it yourself';
    $('status').textContent = idle;
    reset(); draw(0);
  }

  $('play').addEventListener('click', () => {
    if (playing) return stop();
    reset();
    playing = true;
    game.classList.add('playing');
    $('pad').hidden = false;
    $('play').textContent = 'Stop';
    $('status').textContent = 'Lead the buffalo with the arrow keys, W A S D or a swipe. Eat all the grass as fast as you can.';
    board.focus({ preventScroll: true });
    board.scrollIntoView({ block: 'center' });
  });
  addEventListener('keydown', (e) => {
    if (!playing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') return stop();
    const next = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (next) { e.preventDefault(); turn(next); }
  });
  $('pad').addEventListener('pointerdown', (e) => { const d = e.target.dataset.d; if (d) turn(d); });
  let touch = null;
  board.addEventListener('pointerdown', (e) => { touch = [e.clientX, e.clientY]; });
  board.addEventListener('pointermove', (e) => {
    if (!playing || !touch) return;
    const dx = e.clientX - touch[0], dy = e.clientY - touch[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    touch = [e.clientX, e.clientY];
  });
  addEventListener('pointerup', () => { touch = null; });

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!seen || !days.length || (!playing && still.matches)) return;
    update(dt); draw(now);
  }

  function start(data) {
    if (!Array.isArray(data?.days) || !data.days.length) return;
    const fresh = data.days.map(([date, count]) => [String(date), Number(count) || 0]);
    if (JSON.stringify(fresh) === JSON.stringify(days)) return;
    days = fresh;
    buffalo.ready = false;
    resize();
  }

  const recolor = () => { readColors(); if (days.length) draw(0); };
  readColors();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
  const watchSize = new ResizeObserver(() => { if (days.length) resize(); });
  watchSize.observe(game);
  const watchView = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
  watchView.observe(board);
  requestAnimationFrame(frame);

  const load = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  load('./data/contributions.json').then(start).catch(() => {});
  // A GitHub Action refreshes this file every day; the copy above is only the fallback.
  load(LIVE).then((data) => {
    if (!playing) start(data);
    for (const el of document.querySelectorAll('[data-pr]')) {
      const state = data.prs?.[el.dataset.pr];
      if (state === 'merged') { el.textContent = 'Merged'; el.classList.add('merged'); }
      else if (state === 'closed') el.textContent = 'Closed';
    }
  }).catch(() => {});

  $('copy').addEventListener('click', async (e) => {
    const button = e.currentTarget, label = 'Copy the address';
    try { await navigator.clipboard.writeText('contact@kitlocal.dev'); button.textContent = 'Copied'; }
    catch { button.textContent = 'Select it above to copy'; }
    setTimeout(() => { button.textContent = label; }, 2200);
  });
}
