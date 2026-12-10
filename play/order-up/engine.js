/*
 * Order Up! — match-3 engine (pure logic, no DOM).
 * Loaded by index.html as a classic script (window.OrderUpEngine)
 * and by test.mjs through node's vm (module.exports).
 *
 * Board: W×H, index i = row * W + col, row 0 at the top.
 *   k[i]  ingredient kind 0..K-1, BLENDER (kindless special), or EMPTY
 *   sp[i] special on the tile: 0 | 'row' | 'col' | 'pan'  (the blender is its own kind)
 *   st[i] stain layers under the tile (0..2); a match on top removes one layer
 */
(function (root) {
  'use strict';

  const W = 7, H = 8, N = W * H;
  const EMPTY = -1, BLENDER = 99;

  /* ── RNG (state lives on the game so clones replay identically) ── */
  function rand(g) {
    g.rs = (g.rs + 0x6d2b79f5) >>> 0;
    let t = g.rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const randInt = (g, n) => Math.floor(rand(g) * n);

  const rc = (i) => [Math.floor(i / W), i % W];
  const idx = (r, c) => r * W + c;
  const inside = (r, c) => r >= 0 && r < H && c >= 0 && c < W;
  const adjacent = (a, b) => {
    const [ra, ca] = rc(a), [rb, cb] = rc(b);
    return Math.abs(ra - rb) + Math.abs(ca - cb) === 1;
  };

  /* ── Levels ─────────────────────────────────────────────────── */
  // Dishes name the order card; `kinds` are what the customer wants.
  const DISHES = [
    { name: ['Tomato Soup', '番茄汤'], icon: '🍲', kinds: [0] },
    { name: ['Cheese Toast', '芝士吐司'], icon: '🥪', kinds: [1] },
    { name: ['Omelette', '欧姆蛋'], icon: '🍳', kinds: [2, 1] },
    { name: ['Pizza', '披萨'], icon: '🍕', kinds: [0, 1] },
    { name: ['Carrot Cake', '胡萝卜蛋糕'], icon: '🍰', kinds: [3, 2] },
    { name: ['Mushroom Risotto', '蘑菇烩饭'], icon: '🍚', kinds: [4, 1] },
    { name: ['Garden Salad', '田园沙拉'], icon: '🥗', kinds: [3, 0, 5] },
    { name: ['Veggie Stir-fry', '炒时蔬'], icon: '🥘', kinds: [5, 4, 3] },
    { name: ['Breakfast Plate', '早餐拼盘'], icon: '🍽️', kinds: [2, 0, 4] },
  ];
  const LEVEL_COUNT = 40;

  function levelSpec(n) {
    n = Math.max(1, Math.min(LEVEL_COUNT, n | 0));
    const K = n <= 3 ? 4 : n <= 19 ? 5 : 6;
    // Pick a dish whose ingredients exist at this K.
    const usable = DISHES.filter((d) => d.kinds.every((k) => k < K));
    const dish = usable[(n * 7 + 3) % usable.length];
    const wants = dish.kinds.slice(0, n <= 2 ? 1 : n <= 10 ? 2 : 3);
    const base = 10 + Math.min(10, Math.floor(n * 0.35));
    const goals = wants.map((k, j) => ({ type: 'kind', kind: k, need: base - j * 2 }));
    let stains = 0, deep = 0;
    if (n >= 5) stains = Math.min(10, 3 + Math.floor((n - 5) * 0.3));
    if (n >= 15) deep = Math.min(4, Math.floor((n - 12) / 4));
    if (stains) goals.push({ type: 'stain', need: stains + deep * 2 });
    // Tuned with the greedy bot in test.mjs; people plan better than it does.
    const moves = 20 + Math.min(10, Math.floor(n / 4)) + (stains ? 6 : 0) + wants.length * 3 + deep * 2 + (K === 6 ? 4 : 0) + (n >= 5 && n <= 7 ? 3 : 0); // 5–7 introduce stains gently
    return { n, K, dish, goals, moves, stains, deep };
  }

  /* ── Setup ──────────────────────────────────────────────────── */
  function newGame(levelNo, seed) {
    const spec = levelSpec(levelNo);
    const g = {
      level: spec.n, K: spec.K, dish: spec.dish,
      k: new Array(N).fill(EMPTY), sp: new Array(N).fill(0), st: new Array(N).fill(0),
      moves: spec.moves, movesStart: spec.moves, score: 0,
      goals: spec.goals.map((x) => ({ ...x, got: 0 })),
      rs: (seed === undefined ? spec.n * 2654435761 : seed) >>> 0,
    };
    // Stains sit in the middle/bottom of the board, where matches happen.
    const spots = [];
    for (let r = 3; r < H; r++) for (let c = 0; c < W; c++) spots.push(idx(r, c));
    for (let s = 0; s < spec.stains + spec.deep && spots.length; s++) {
      const j = randInt(g, spots.length);
      const i = spots.splice(j, 1)[0];
      g.st[i] = s < spec.deep ? 2 : 1;
    }
    for (let i = 0; i < N; i++) g.k[i] = pickNoMatch(g, i);
    ensurePlayable(g);
    return g;
  }

  /** A kind that doesn't complete a run of 3 with tiles already placed above/left. */
  function pickNoMatch(g, i) {
    const [r, c] = rc(i);
    for (let tries = 0; tries < 20; tries++) {
      const k = randInt(g, g.K);
      const left = c >= 2 && g.k[i - 1] === k && g.k[i - 2] === k;
      const up = r >= 2 && g.k[i - W] === k && g.k[i - 2 * W] === k;
      if (!left && !up) return k;
    }
    return randInt(g, g.K);
  }

  function clone(g) {
    return { ...g, k: g.k.slice(), sp: g.sp.slice(), st: g.st.slice(), goals: g.goals.map((x) => ({ ...x })), dish: g.dish };
  }

  /* ── Matching ───────────────────────────────────────────────── */
  const matchable = (g, i) => g.k[i] >= 0 && g.k[i] < g.K;

  /** Runs of 3+ grouped into shapes. Each group: {cells, kind, make: null|{type, at}} */
  function findGroups(g, prefer = []) {
    const runs = [];
    for (let r = 0; r < H; r++) {
      let c = 0;
      while (c < W) {
        const i = idx(r, c);
        let e = c + 1;
        if (matchable(g, i)) while (e < W && g.k[idx(r, e)] === g.k[i]) e++;
        if (matchable(g, i) && e - c >= 3) runs.push({ dir: 'h', cells: Array.from({ length: e - c }, (_, j) => idx(r, c + j)) });
        c = e;
      }
    }
    for (let c = 0; c < W; c++) {
      let r = 0;
      while (r < H) {
        const i = idx(r, c);
        let e = r + 1;
        if (matchable(g, i)) while (e < H && g.k[idx(e, c)] === g.k[i]) e++;
        if (matchable(g, i) && e - r >= 3) runs.push({ dir: 'v', cells: Array.from({ length: e - r }, (_, j) => idx(r + j, c)) });
        r = e;
      }
    }
    // Union runs that share a cell (L and T shapes).
    const parent = runs.map((_, j) => j);
    const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    const owner = new Map();
    runs.forEach((run, j) => run.cells.forEach((i) => {
      if (owner.has(i)) parent[find(j)] = find(owner.get(i)); else owner.set(i, j);
    }));
    const byRoot = new Map();
    runs.forEach((run, j) => {
      const root = find(j);
      if (!byRoot.has(root)) byRoot.set(root, []);
      byRoot.get(root).push(run);
    });
    const groups = [];
    for (const rs of byRoot.values()) {
      const cells = [...new Set(rs.flatMap((x) => x.cells))];
      const longest = rs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
      const hasH = rs.some((x) => x.dir === 'h'), hasV = rs.some((x) => x.dir === 'v');
      let type = null;
      if (longest.cells.length >= 5) type = 'blender';
      else if (hasH && hasV) type = 'pan';
      else if (longest.cells.length === 4) type = longest.dir === 'h' ? 'row' : 'col';
      let make = null;
      if (type) {
        const at = prefer.find((p) => cells.includes(p) && !g.sp[p]) ??
          (hasH && hasV ? cells.find((i) => rs.filter((x) => x.cells.includes(i)).length > 1) : null) ??
          longest.cells[Math.floor(longest.cells.length / 2)];
        make = { type, at };
      }
      groups.push({ cells, kind: g.k[cells[0]], make });
    }
    return groups;
  }

  /* ── Clearing ───────────────────────────────────────────────── */
  function mostCommonKind(g) {
    const count = new Array(g.K).fill(0);
    for (let i = 0; i < N; i++) if (matchable(g, i)) count[g.k[i]]++;
    let best = 0;
    for (let k = 1; k < g.K; k++) if (count[k] > count[best]) best = k;
    return best;
  }

  function blastArea(i, type) {
    const [r, c] = rc(i);
    const out = [];
    if (type === 'row') for (let x = 0; x < W; x++) out.push(idx(r, x));
    if (type === 'col') for (let y = 0; y < H; y++) out.push(idx(y, c));
    if (type === 'pan') for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (inside(y, x)) out.push(idx(y, x));
    return out;
  }

  /**
   * Clears `cells`, chaining any specials caught in the blast. Cells in `keep` survive
   * (they're about to become new specials). Returns the cleared indices.
   */
  function clear(g, cells, keep = new Set(), mult = 1) {
    const queue = [...cells];
    const done = new Set();
    while (queue.length) {
      const i = queue.shift();
      if (done.has(i) || g.k[i] === EMPTY) continue;
      done.add(i);
      if (g.k[i] === BLENDER) {
        const kind = mostCommonKind(g);
        for (let j = 0; j < N; j++) if (g.k[j] === kind) queue.push(j);
      } else if (g.sp[i]) {
        queue.push(...blastArea(i, g.sp[i]));
      }
    }
    for (const i of done) {
      if (g.st[i] > 0) {
        g.st[i]--;
        for (const goal of g.goals) if (goal.type === 'stain') goal.got = Math.min(goal.need, goal.got + 1);
      }
      if (keep.has(i)) continue;
      const kind = g.k[i];
      for (const goal of g.goals) if (goal.type === 'kind' && goal.kind === kind) goal.got = Math.min(goal.need, goal.got + 1);
      g.score += 10 * mult;
      g.k[i] = EMPTY;
      g.sp[i] = 0;
    }
    return [...done].filter((i) => !keep.has(i));
  }

  /* ── Gravity ────────────────────────────────────────────────── */
  /** Drops tiles down and spawns new ones. Returns per-cell fall distance (rows). */
  function gravity(g) {
    const fall = new Array(N).fill(0);
    for (let c = 0; c < W; c++) {
      let write = H - 1;
      for (let r = H - 1; r >= 0; r--) {
        const i = idx(r, c);
        if (g.k[i] === EMPTY) continue;
        if (write !== r) {
          const j = idx(write, c);
          g.k[j] = g.k[i]; g.sp[j] = g.sp[i];
          g.k[i] = EMPTY; g.sp[i] = 0;
          fall[j] = write - r;
        }
        write--;
      }
      const spawned = write + 1;
      for (let r = write; r >= 0; r--) {
        const i = idx(r, c);
        g.k[i] = randInt(g, g.K);
        g.sp[i] = 0;
        fall[i] = spawned;
      }
    }
    return fall;
  }

  /* ── Moves ──────────────────────────────────────────────────── */
  const isSpecial = (g, i) => g.k[i] === BLENDER || !!g.sp[i];

  function swapTiles(g, a, b) {
    [g.k[a], g.k[b]] = [g.k[b], g.k[a]];
    [g.sp[a], g.sp[b]] = [g.sp[b], g.sp[a]];
  }

  /** Would swapping a and b do anything? */
  function isValidSwap(g, a, b) {
    if (!adjacent(a, b) || g.k[a] === EMPTY || g.k[b] === EMPTY) return false;
    if (g.k[a] === BLENDER || g.k[b] === BLENDER) return true;
    if (g.sp[a] && g.sp[b]) return true;
    if (g.k[a] === g.k[b]) return false;
    swapTiles(g, a, b);
    const ok = findGroups(g).length > 0;
    swapTiles(g, a, b);
    return ok;
  }

  function findMove(g) {
    for (let i = 0; i < N; i++) {
      const [r, c] = rc(i);
      if (c + 1 < W && isValidSwap(g, i, i + 1)) return [i, i + 1];
      if (r + 1 < H && isValidSwap(g, i, i + W)) return [i, i + W];
    }
    return null;
  }

  /** Reshuffles normal tiles until there's a move and no ready-made match. */
  function ensurePlayable(g) {
    for (let attempt = 0; attempt < 200; attempt++) {
      if (findGroups(g).length === 0 && findMove(g)) return attempt > 0;
      const slots = [], kinds = [];
      for (let i = 0; i < N; i++) if (matchable(g, i) && !g.sp[i]) { slots.push(i); kinds.push(g.k[i]); }
      for (let j = kinds.length - 1; j > 0; j--) { const x = randInt(g, j + 1); [kinds[j], kinds[x]] = [kinds[x], kinds[j]]; }
      slots.forEach((i, j) => { g.k[i] = kinds[j]; });
      if (attempt > 100) for (const i of slots) g.k[i] = pickNoMatch(g, i);
    }
    return true;
  }

  /**
   * Plays one swap. Returns {ok, frames} where frames animate the result:
   *   {type:'clear', cleared:[i], made:[i]} then {type:'fall', fall:[rows per cell]}
   */
  function play(g, a, b) {
    if (status(g) !== 'playing' || !isValidSwap(g, a, b)) return { ok: false, frames: [] };
    g.moves--;
    swapTiles(g, a, b);
    const frames = [];
    const first = comboClear(g, a, b);
    if (first) {
      frames.push({ type: 'clear', cleared: first, made: [] });
      frames.push({ type: 'fall', fall: gravity(g) });
    }
    let cascade = first ? 1 : 0;
    for (;;) {
      const groups = findGroups(g, cascade === 0 ? [b, a] : []);
      if (!groups.length) break;
      cascade++;
      const keep = new Set(), makes = [];
      const cells = [];
      for (const grp of groups) {
        cells.push(...grp.cells);
        if (grp.make) { keep.add(grp.make.at); makes.push(grp.make); }
      }
      const cleared = clear(g, cells, keep, Math.min(cascade, 5));
      for (const m of makes) {
        if (m.type === 'blender') { g.k[m.at] = BLENDER; g.sp[m.at] = 0; } else g.sp[m.at] = m.type;
      }
      frames.push({ type: 'clear', cleared, made: makes.map((m) => m.at) });
      frames.push({ type: 'fall', fall: gravity(g) });
    }
    if (status(g) === 'playing' && ensurePlayable(g)) frames.push({ type: 'shuffle' });
    return { ok: true, frames, cascade };
  }

  /** Special-tile swaps. Returns cleared cells, or null for an ordinary swap. */
  function comboClear(g, a, b) {
    // After swapTiles, the tile the player dragged sits at b.
    const ka = g.k[a], kb = g.k[b];
    if (ka === BLENDER && kb === BLENDER) return clear(g, Array.from({ length: N }, (_, i) => i), new Set(), 2);
    if (ka === BLENDER || kb === BLENDER) {
      const [bl, other] = ka === BLENDER ? [a, b] : [b, a];
      const kind = g.k[other], type = g.sp[other];
      g.k[bl] = EMPTY;
      const targets = [];
      for (let i = 0; i < N; i++) if (g.k[i] === kind) {
        if (type) g.sp[i] = type === 'pan' ? 'pan' : (rand(g) < 0.5 ? 'row' : 'col');
        targets.push(i);
      }
      return [bl, ...clear(g, targets, new Set(), 2)];
    }
    const sa = g.sp[a], sb = g.sp[b];
    if (!sa || !sb) return null;
    let area;
    const lines = (t) => t === 'row' || t === 'col';
    g.sp[a] = 0; g.sp[b] = 0;
    if (lines(sa) && lines(sb)) area = [...blastArea(b, 'row'), ...blastArea(b, 'col')];
    else if (sa === 'pan' && sb === 'pan') {
      const [r, c] = rc(b);
      area = [];
      for (let y = r - 2; y <= r + 2; y++) for (let x = c - 2; x <= c + 2; x++) if (inside(y, x)) area.push(idx(y, x));
    } else {
      const [r, c] = rc(b);
      area = [];
      for (let d = -1; d <= 1; d++) {
        if (inside(r + d, 0)) area.push(...blastArea(idx(r + d, c), 'row'));
        if (inside(0, c + d)) area.push(...blastArea(idx(r, c + d), 'col'));
      }
    }
    return clear(g, area, new Set(), 2);
  }

  function status(g) {
    if (g.goals.every((x) => x.got >= x.need)) return 'won';
    if (g.moves <= 0) return 'lost';
    return 'playing';
  }

  /** 3 stars with ≥ 30% of moves left, 2 with ≥ 10%, else 1. */
  function stars(g) {
    if (status(g) !== 'won') return 0;
    const left = g.moves / g.movesStart;
    return left >= 0.3 ? 3 : left >= 0.1 ? 2 : 1;
  }

  /** Leftover moves become bonus points when the order is served. */
  function finishBonus(g) {
    if (status(g) !== 'won') return 0;
    const bonus = g.moves * 60;
    g.score += bonus;
    return bonus;
  }

  const api = {
    W, H, N, EMPTY, BLENDER, LEVEL_COUNT, DISHES,
    levelSpec, newGame, clone, findGroups, isValidSwap, findMove, play, status, stars, finishBonus,
    gravity, clear, ensurePlayable, adjacent, rc, idx, isSpecial,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OrderUpEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
