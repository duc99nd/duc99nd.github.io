{
  const $ = (id) => document.getElementById(id);

  // Snake on the contribution calendar. It plays by itself until a visitor takes over.
  const LIVE = 'https://raw.githubusercontent.com/duc99nd/duc99nd/output/profile.json';
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down' };
  const PAD = 2, ROWS = 7 + PAD * 2;
  const board = $('board'), ctx = board.getContext('2d'), game = board.closest('.game');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const idle = $('status').textContent;
  let days = [], cell = 20, cols = 53, left = 0, first = 0;
  let food = new Map(), total = 0, snake = [], dir = 'right', turns = [], grow = 0, score = 0;
  let playing = false, over = false, seen = true, last = 0, colors = {};

  const key = (x, y) => x + ',' + y;
  const weeks = () => Math.ceil(days.length / 7);
  const niceDate = (iso) => new Date(iso + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  function readColors() {
    const probe = document.createElement('i');
    game.append(probe);
    for (const [name, value] of [['ink', '--limeink'], ['cell', '--cell'], ['food', '--food'], ['ground', '--lime']]) {
      probe.style.color = `var(${value})`;
      colors[name] = getComputedStyle(probe).color;
    }
    probe.remove();
  }

  function reset() {
    food = new Map();
    days.forEach(([date, count], i) => {
      const x = Math.floor(i / 7) - first;
      if (count > 0 && x >= 0 && x < cols) food.set(key(x, (i % 7) + PAD), { date, count });
    });
    total = food.size;
    const y = ROWS - 1;
    snake = [[3, y], [2, y], [1, y], [0, y]];
    dir = 'right'; turns = []; grow = 0; score = 0; over = false;
    $('score').textContent = 0;
    $('goal').textContent = total;
  }

  function resize() {
    const width = game.clientWidth, ratio = devicePixelRatio || 1;
    cell = Math.max(13, Math.min(30, width / 53));
    const fit = Math.floor(width / cell + 0.01);
    const changed = fit !== cols || !snake.length;
    cols = fit;
    left = (width - cols * cell) / 2;
    first = cols >= weeks() ? -Math.floor((cols - weeks()) / 2) : weeks() - cols;
    board.width = width * ratio;
    board.height = ROWS * cell * ratio;
    board.style.height = ROWS * cell + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (changed) reset();
    draw();
  }

  function square(x, y, size, color) {
    ctx.fillStyle = color;
    ctx.fillRect(left + x * cell + (cell - size) / 2, y * cell + (cell - size) / 2, size, size);
  }

  function draw() {
    ctx.clearRect(0, 0, board.width, board.height);
    for (let i = 0; i < days.length; i++) {
      const x = Math.floor(i / 7) - first;
      if (x >= 0 && x < cols) square(x, (i % 7) + PAD, cell * 0.82, colors.cell);
    }
    for (const [k, { count }] of food) {
      const [x, y] = k.split(',').map(Number);
      square(x, y, cell * (count > 15 ? 0.82 : count > 6 ? 0.7 : count > 2 ? 0.56 : 0.42), colors.food);
    }
    snake.forEach(([x, y], i) => square(x, y, cell * (i ? 0.86 : 1), colors.ink));
    // Fill the gaps between the parts, so the body reads as one line.
    ctx.fillStyle = colors.ink;
    for (let i = 1; i < snake.length; i++) {
      const [ax, ay] = snake[i - 1], [bx, by] = snake[i];
      if (Math.abs(ax - bx) + Math.abs(ay - by) !== 1) continue;
      const s = cell * 0.86;
      ctx.fillRect(left + ((ax + bx) / 2) * cell + (cell - s) / 2, ((ay + by) / 2) * cell + (cell - s) / 2, s, s);
    }
    if (!snake.length) return;
    const [hx, hy] = snake[0], [dx, dy] = DIRS[dir], e = cell * 0.18;
    const cx = left + (hx + 0.5) * cell + dx * cell * 0.18, cy = (hy + 0.5) * cell + dy * cell * 0.18;
    ctx.fillStyle = over ? colors.food : colors.ground;
    ctx.fillRect(cx - dy * cell * 0.24 - e / 2, cy - dx * cell * 0.24 - e / 2, e, e);
    ctx.fillRect(cx + dy * cell * 0.24 - e / 2, cy + dx * cell * 0.24 - e / 2, e, e);
  }

  // Shortest way to a square with food; otherwise the neighbour with the most room.
  function autopilot() {
    const body = new Set(snake.slice(0, -1).map(([x, y]) => key(x, y)));
    const open = (x, y) => x >= 0 && y >= 0 && x < cols && y < ROWS && !body.has(key(x, y));
    const flood = (sx, sy, stop) => {
      const seenAt = new Set([key(sx, sy)]), queue = [[sx, sy, null]];
      for (let i = 0; i < queue.length; i++) {
        const [x, y, start] = queue[i];
        if (stop && i && food.has(key(x, y))) return start;
        for (const d in DIRS) {
          const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
          if (open(nx, ny) && !seenAt.has(key(nx, ny))) { seenAt.add(key(nx, ny)); queue.push([nx, ny, start || d]); }
        }
      }
      return stop ? null : queue.length;
    };
    const [hx, hy] = snake[0];
    const room = (d) => { const x = hx + DIRS[d][0], y = hy + DIRS[d][1]; return open(x, y) ? flood(x, y, false) : 0; };
    const way = flood(hx, hy, true);
    if (way && room(way) > snake.length) return way;
    return Object.keys(DIRS).sort((a, b) => room(b) - room(a))[0];
  }

  function step() {
    if (playing) { if (turns.length) dir = turns.shift(); } else dir = autopilot();
    let x = snake[0][0] + DIRS[dir][0], y = snake[0][1] + DIRS[dir][1];
    if (playing) { x = (x + cols) % cols; y = (y + ROWS) % ROWS; }
    const hit = snake.slice(0, grow ? undefined : -1).some(([a, b]) => a === x && b === y);
    if (hit || x < 0 || y < 0 || x >= cols || y >= ROWS) return playing ? finish(false) : reset();
    snake.unshift([x, y]);
    const meal = food.get(key(x, y));
    if (meal) {
      food.delete(key(x, y));
      grow += 1; score += 1;
      $('score').textContent = score;
      $('status').textContent = `${niceDate(meal.date)}: ${meal.count} contribution${meal.count === 1 ? '' : 's'}`;
    }
    if (grow) grow--; else snake.pop();
    if (!food.size) { if (playing) finish(true); else reset(); }
  }

  function finish(won) {
    over = true; playing = false;
    game.classList.remove('playing');
    $('pad').hidden = true;
    $('play').textContent = 'Play again';
    $('status').textContent = won ? `You ate my whole year: ${score} of ${total} days.` : `Game over. You ate ${score} of ${total} days.`;
  }

  function turn(next) {
    const from = turns.length ? turns[turns.length - 1] : dir;
    if (next !== from && DIRS[next][0] + DIRS[from][0] && turns.length < 3) turns.push(next);
    else if (next !== from && DIRS[next][1] + DIRS[from][1] && turns.length < 3) turns.push(next);
  }

  function stop() {
    playing = false;
    game.classList.remove('playing');
    $('pad').hidden = true;
    $('play').textContent = 'Play it yourself';
    $('status').textContent = idle;
    reset(); draw();
  }

  $('play').addEventListener('click', () => {
    if (playing) return stop();
    reset();
    playing = true;
    game.classList.add('playing');
    $('pad').hidden = false;
    $('play').textContent = 'Stop';
    $('status').textContent = 'Steer with the arrow keys, W A S D or a swipe. Walls wrap around.';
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
    if (over || !seen || !days.length || (!playing && still.matches)) return;
    if (now - last < (playing ? 125 : 95)) return;
    last = now;
    step(); draw();
  }

  function start(data) {
    if (!Array.isArray(data?.days) || !data.days.length) return;
    days = data.days.map(([date, count]) => [String(date), Number(count) || 0]);
    snake = [];
    resize();
  }

  const recolor = () => { readColors(); if (days.length) draw(); };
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
