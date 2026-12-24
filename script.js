{
  const $ = (id) => document.getElementById(id);

  // A water buffalo grazes on the contribution calendar. It walks by itself until a visitor takes the lead.
  const LIVE = 'https://raw.githubusercontent.com/duc99nd/duc99nd/output/profile.json';
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down' };
  const ROWS = 7, BOTTOM = 0.8;
  const board = $('board'), ctx = board.getContext('2d'), game = board.closest('.game');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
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
    for (const name of ['cell', 'day1', 'day2', 'day3', 'day4', 'blade1', 'blade2', 'blade3', 'blade4', 'hide', 'shade', 'hoof', 'nose', 'horn', 'horn2', 'rim', 'feather']) {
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
    tail: 'M-53.5 -25C-58 -23.5-58.5 -18-58 -13.5',
    tuft: 'M-58.6 -14.5C-60.8 -11-60.4 -7.5-58.2 -5.5C-56 -7.5-55.8 -11-57.3 -14.5z',
    body: 'M-55 -19.5C-55.5 -27-50.5 -30.8-43.5 -30.6C-37.5 -30.4-34 -31.6-28 -31.6C-20.5 -31.6-14 -28-13 -21.5C-12.5 -16-16 -12.5-21.5 -11C-29 -9-42 -9-48.5 -10.2C-53 -11.5-54.8 -14.5-55 -19.5z',
    belly: 'M-52.5 -14C-45 -11.5-28 -11.5-17 -14.5C-18.5 -12.4-20 -11.5-21.5 -11C-29 -9-42 -9-48.5 -10.2C-50.5 -10.9-51.8 -12.3-52.5 -14z',
    leg: 'M-4.6 -4C-4.8 2-2.9 4-2.7 11.5h5.4C2.8 5 4.9 2 4.6 -4z',
    hoof: 'M-2.8 10.6h5.6l.5 2.5q.1 .9-.8 .9h-5q-.9 0-.8-.9z',
    egret: 'M-49.5 -32.5C-46 -38.5-40.5 -38.5-38.8 -36.3C-37.5 -38.5-39.8 -40.5-38.6 -42.9C-37.6 -44.7-35 -44.3-34.8 -42.5C-35.5 -41.3-36.6 -41.5-36.7 -40.5C-36.4 -38.5-36 -35.5-38.5 -33.5C-41.5 -31.5-46 -32.7-49.5 -32.5z',
    egretLegs: 'M-43.5 -33.5v3.5M-41.5 -33.5v3.5',
    beak: 'M-35 -43.3l5 1.5-5.1 .5z',
    horn2: 'M-9.5 -27.5C-8 -33.5-11 -38.5-17.5 -41.5C-14.5 -37-14 -32-14.5 -27z',
    head: 'M-22 -27.5C-18.5 -31.5-11.5 -31.8-8 -28C-5.8 -25.5-4 -22-.8 -20.6C2.8 -19 3.4 -14.2 .8 -12C-1.8 -10-6 -10.4-9.5 -11.8C-14 -13-18.5 -13-22 -16z',
    nose: 'M-2.8 -21.7C-2.2 -21.2-1.5 -20.9-.8 -20.6C2.8 -19 3.4 -14.2 .8 -12C-1.2 -10.5-4 -10.4-6.7 -10.9C-4.2 -13.5-5.2 -18-2.8 -21.7z',
    mouth: 'M-6.2 -13.5Q-3.8 -12-1 -12.9',
    ear: 'M-14.8 -24.5C-19 -27.5-24.5 -26.5-27 -22.5C-23.5 -19.5-18 -19.3-14.3 -21.8z',
    earIn: 'M-16.5 -23.7C-19.5 -25.2-22.8 -24.7-24.6 -22.6C-22 -21.2-18.8 -21.2-16.5 -22.4z',
    horn: 'M-11.3 -26.8C-11.5 -33.5-17.5 -38.3-28.5 -37.8C-22.5 -35.8-18.5 -31.5-17.6 -26.3Q-14.5 -24.9-11.3 -26.8z',
    rings: 'M-12.3 -30.3Q-15.3 -30.7-17.9 -28.9M-14 -33.2Q-17 -33-19.2 -31',
    collar: 'M-23.5 -30.8Q-17.5 -22-20.5 -11.5',
  };
  for (const name in SHAPES) SHAPES[name] = new Path2D(SHAPES[name]);

  const LEGS = [[-42, 1, 'shade'], [-20.5, -1, 'shade'], [-48.5, -1, 'hide'], [-26.5, 1, 'hide']];

  function drawBuffalo(now) {
    const b = buffalo, [dx, dy] = b.next ? DIRS[heading] : [0, 0], u = Math.max(1, cell / 16);
    const swing = b.next ? Math.sin(b.legs) * 0.3 : 0;
    const bob = b.next ? Math.abs(Math.sin(b.legs)) * -0.8 : 0;
    const wag = still.matches ? 0 : 0.06 + Math.sin(now / 420) * 0.2;
    // In the rim pass, every shape gets the same colour and a thick edge.
    let rim = false;
    const paint = (shape, color) => {
      ctx.fillStyle = rim ? colors.rim : color;
      ctx.fill(SHAPES[shape]);
      if (rim) { ctx.strokeStyle = colors.rim; ctx.lineWidth = 2.2; ctx.stroke(SHAPES[shape]); }
    };
    const line = (shape, color, width) => { ctx.strokeStyle = rim ? colors.rim : color; ctx.lineWidth = rim ? width + 2.2 : width; ctx.stroke(SHAPES[shape]); };
    const dot = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    const part = (x, y, angle, paintPart) => { ctx.save(); ctx.translate(x, y); ctx.rotate(angle); paintPart(); ctx.restore(); };
    const tail = () => part(-53.5, -25, wag, () => {
      ctx.translate(53.5, 25);
      line('tail', colors.hide, 2); paint('tuft', colors.shade);
    });
    const legs = () => {
      for (const [x, sign, color] of LEGS) part(x, -14, swing * sign, () => { paint('leg', colors[color]); paint('hoof', colors.hoof); });
    };
    const head = (paintHead) => part(-18, -21, b.head * 0.75, () => { ctx.translate(18, 21); paintHead(); });

    ctx.save();
    ctx.translate(left + (b.x + dx * b.step + 0.5) * cell + b.turn * 9 * u, (b.y + dy * b.step + top + 0.91) * cell);
    ctx.scale((Math.abs(b.turn) < 0.08 ? 0.08 : b.turn) * u, u);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgb(0 0 0 / 0.18)';
    ctx.beginPath(); ctx.ellipse(-34, 0, 25, 2.4, 0, 0, 7); ctx.fill();
    // On the dark panel, a light rim keeps the black buffalo visible.
    if (dark.matches) {
      rim = true;
      tail(); legs(); paint('body');
      head(() => { for (const shape of ['horn2', 'head', 'ear', 'horn']) paint(shape); });
      rim = false;
    }
    tail(); legs();
    paint('body', colors.hide); paint('belly', colors.shade);
    part(0, bob, 0, () => {
      line('egretLegs', '#e9a92f', 1); line('egret', colors.feather, 0.6);
      paint('egret', '#fff'); paint('beak', '#e9a92f'); dot(-36.7, -42.7, 0.6, '#18211c');
    });
    head(() => {
      paint('horn2', colors.horn2); paint('head', colors.hide); paint('nose', colors.nose);
      line('mouth', colors.shade, 0.8); dot(0.3, -17.3, 0.9, colors.shade);
      paint('ear', colors.shade); paint('earIn', colors.nose);
      paint('horn', colors.horn); line('rings', colors.horn2, 0.8);
      dot(-9, -22.3, 2.3, '#fff'); dot(-8.6, -22.2, 1.5, '#18211c'); dot(-8.1, -22.8, 0.5, '#fff');
    });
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
    if (!playing) return;
    if (score === total) finish(); else sound.play('munch', score - 1);
  }

  function finish() {
    const taken = Math.round(time * 10) / 10, before = best.get();
    over = true; playing = false;
    sound.play('win');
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
    sound.play('moo');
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
  board.addEventListener('click', (e) => { if (!playing && onBuffalo(e)) sound.play('moo'); });
  board.addEventListener('mousemove', (e) => { board.style.cursor = !playing && sound.on && onBuffalo(e) ? 'pointer' : ''; });
  board.addEventListener('pointermove', (e) => {
    if (!playing || !touch) return;
    const dx = e.clientX - touch[0], dy = e.clientY - touch[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    touch = [e.clientX, e.clientY];
  });
  addEventListener('pointerup', () => { touch = null; });

  // Outside a game, a click on the buffalo makes it moo.
  function onBuffalo(e) {
    const b = buffalo, [dx, dy] = b.next ? DIRS[heading] : [0, 0], u = Math.max(1, cell / 16);
    const x = (e.offsetX - left - (b.x + dx * b.step + 0.5) * cell) * b.side / u - 9, y = (e.offsetY - (b.y + dy * b.step + top + 0.91) * cell) / u;
    return x > -64 && x < 8 && y > -48 && y < 6;
  }

  const showSound = () => $('sound').setAttribute('aria-pressed', String(sound.on));
  $('sound').addEventListener('click', () => {
    sound.on = !sound.on;
    showSound();
    if (!playing) sound.play('moo');
  });
  showSound();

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
  dark.addEventListener('change', recolor);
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
