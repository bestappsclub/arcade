/*
 * Purrfect Grid — puzzle engine (pure logic, no DOM).
 * Loaded by index.html as a classic script (window.CatGridEngine)
 * and by test.mjs through node's vm (module.exports).
 *
 * Cells hold 0 (empty) or 1..n (a cat). Index = row * n + col.
 */
(function (root) {
  'use strict';

  const SIZES = {
    4: { n: 4, br: 2, bc: 2 },
    6: { n: 6, br: 2, bc: 3 },
    9: { n: 9, br: 3, bc: 3 },
  };

  /* ── Seeded RNG ─────────────────────────────────────────── */
  function hashString(str) {           // FNV-1a 32-bit
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function dateKey(d) {
    const dt = d || new Date();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${dt.getFullYear()}-${m}-${day}`;
  }
  function dailySeed(key, size) { return hashString(`purrfect-grid|daily|${key}|${size}`); }

  /* ── Geometry ───────────────────────────────────────────── */
  const geoCache = {};
  function geometry(size) {
    if (geoCache[size]) return geoCache[size];
    const cfg = SIZES[size];
    if (!cfg) throw new Error('Unsupported size ' + size);
    const { n, br, bc } = cfg;
    const rows = [], cols = [], boxes = [];
    for (let r = 0; r < n; r++) { rows.push([]); cols.push([]); boxes.push([]); }
    const rowOf = [], colOf = [], boxOf = [];
    const perRow = n / bc;                     // boxes across
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n), c = i % n;
      const b = Math.floor(r / br) * perRow + Math.floor(c / bc);
      rows[r].push(i); cols[c].push(i); boxes[b].push(i);
      rowOf.push(r); colOf.push(c); boxOf.push(b);
    }
    const units = [];
    rows.forEach((u, k) => units.push({ type: 'row', index: k, cells: u }));
    cols.forEach((u, k) => units.push({ type: 'col', index: k, cells: u }));
    boxes.forEach((u, k) => units.push({ type: 'box', index: k, cells: u }));
    const peers = [];
    for (let i = 0; i < n * n; i++) {
      const s = new Set([...rows[rowOf[i]], ...cols[colOf[i]], ...boxes[boxOf[i]]]);
      s.delete(i);
      peers.push([...s]);
    }
    const g = { size, n, br, bc, cells: n * n, full: (1 << n) - 1,
      rows, cols, boxes, units, rowOf, colOf, boxOf, peers };
    geoCache[size] = g;
    return g;
  }

  const bit = (v) => 1 << (v - 1);
  function popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; }
  function lowValue(mask) { let v = 1; while (!(mask & 1)) { mask >>= 1; v++; } return v; }

  /** Candidate bitmask for every empty cell (0 for filled cells). */
  function candidates(grid, g) {
    const out = new Array(g.cells).fill(0);
    for (let i = 0; i < g.cells; i++) {
      if (grid[i]) continue;
      let used = 0;
      for (const p of g.peers[i]) if (grid[p]) used |= bit(grid[p]);
      out[i] = g.full & ~used;
    }
    return out;
  }

  /** True if no filled cell repeats a value among its peers. */
  function isConsistent(grid, g) {
    for (let i = 0; i < g.cells; i++) {
      if (!grid[i]) continue;
      for (const p of g.peers[i]) if (grid[p] === grid[i]) return false;
    }
    return true;
  }

  /* ── Brute-force solution counter (bitmask DFS, MRV) ─────── */
  function countSolutions(grid, size, limit) {
    const g = geometry(size);
    const lim = limit || 2;
    const work = grid.slice();
    if (!isConsistent(work, g)) return 0;
    let count = 0;
    function dfs() {
      let best = -1, bestMask = 0, bestCount = 99;
      for (let i = 0; i < g.cells; i++) {
        if (work[i]) continue;
        let used = 0;
        for (const p of g.peers[i]) if (work[p]) used |= bit(work[p]);
        const mask = g.full & ~used;
        const c = popcount(mask);
        if (c === 0) return;               // dead end
        if (c < bestCount) { best = i; bestMask = mask; bestCount = c; if (c === 1) break; }
      }
      if (best === -1) { count++; return; }
      let m = bestMask;
      while (m) {
        const low = m & -m; m ^= low;
        work[best] = lowValue(low);
        dfs();
        if (count >= lim) break;
      }
      work[best] = 0;
    }
    dfs();
    return count;
  }

  /* ── Random full solution ───────────────────────────────── */
  function fillSolution(size, rng) {
    const g = geometry(size);
    const grid = new Array(g.cells).fill(0);
    const values = []; for (let v = 1; v <= g.n; v++) values.push(v);
    function rec(i) {
      if (i === g.cells) return true;
      for (const v of shuffle(values.slice(), rng)) {
        let ok = true;
        for (const p of g.peers[i]) if (grid[p] === v) { ok = false; break; }
        if (!ok) continue;
        grid[i] = v;
        if (rec(i + 1)) return true;
      }
      grid[i] = 0;
      return false;
    }
    rec(0);
    return grid;
  }

  /* ── Human-style logic solver ───────────────────────────────
   * Technique levels (also used for grading and hints):
   *   1 hidden single  — the only place in a row/col/box for a cat
   *   2 naked single   — the only cat that fits a cell
   *   3 locked cats    — pointing / claiming (box ↔ line)
   *   4 naked pair     — two cells sharing exactly two cats
   */
  const TECH = { HIDDEN: 1, NAKED: 2, LOCKED: 3, PAIR: 4 };

  function findSingle(grid, cand, g) {
    // Hidden singles first: they read most naturally ("only spot in this row").
    for (const u of g.units) {
      let present = 0;
      for (const i of u.cells) if (grid[i]) present |= bit(grid[i]);
      for (let v = 1; v <= g.n; v++) {
        if (present & bit(v)) continue;
        let spot = -1, hits = 0;
        for (const i of u.cells) if (!grid[i] && (cand[i] & bit(v))) { spot = i; hits++; }
        if (hits === 1) return { cell: spot, value: v, tech: TECH.HIDDEN, unit: u };
      }
    }
    for (let i = 0; i < g.cells; i++) {
      if (!grid[i] && popcount(cand[i]) === 1) {
        return { cell: i, value: lowValue(cand[i]), tech: TECH.NAKED, unit: null };
      }
    }
    return null;
  }

  function lockedCandidates(grid, cand, g) {
    let changed = false;
    // Pointing: within a box, a cat confined to one row/col clears it from the rest of that line.
    // Claiming: within a row/col, a cat confined to one box clears it from the rest of that box.
    for (const u of g.units) {
      for (let v = 1; v <= g.n; v++) {
        const b = bit(v);
        const spots = u.cells.filter((i) => !grid[i] && (cand[i] & b));
        if (spots.length < 2) continue;
        const targets = [];
        if (u.type === 'box') {
          if (spots.every((i) => g.rowOf[i] === g.rowOf[spots[0]])) targets.push(g.rows[g.rowOf[spots[0]]]);
          if (spots.every((i) => g.colOf[i] === g.colOf[spots[0]])) targets.push(g.cols[g.colOf[spots[0]]]);
        } else if (spots.every((i) => g.boxOf[i] === g.boxOf[spots[0]])) {
          targets.push(g.boxes[g.boxOf[spots[0]]]);
        }
        for (const t of targets) {
          for (const i of t) {
            if (!grid[i] && !u.cells.includes(i) && (cand[i] & b)) { cand[i] &= ~b; changed = true; }
          }
        }
      }
    }
    return changed;
  }

  function nakedPairs(grid, cand, g) {
    let changed = false;
    for (const u of g.units) {
      const empties = u.cells.filter((i) => !grid[i]);
      for (let a = 0; a < empties.length; a++) {
        const m = cand[empties[a]];
        if (popcount(m) !== 2) continue;
        for (let b = a + 1; b < empties.length; b++) {
          if (cand[empties[b]] !== m) continue;
          for (const i of empties) {
            if (i !== empties[a] && i !== empties[b] && (cand[i] & m)) { cand[i] &= ~m; changed = true; }
          }
        }
      }
    }
    return changed;
  }

  /**
   * Next logical deduction from `grid` (which must contain only correct cats).
   * Returns { cell, value, tech, unit, usedLevel } or null if stuck.
   * usedLevel is the hardest technique needed to reach this placement.
   */
  function nextStep(grid, size, cand) {
    const g = geometry(size);
    const c = cand || candidates(grid, g);
    let level = 0;
    for (let guard = 0; guard < 200; guard++) {
      const s = findSingle(grid, c, g);
      if (s) { s.usedLevel = Math.max(level, s.tech); return s; }
      if (lockedCandidates(grid, c, g)) { level = Math.max(level, TECH.LOCKED); continue; }
      if (nakedPairs(grid, c, g)) { level = Math.max(level, TECH.PAIR); continue; }
      return null;
    }
    return null;
  }

  /** Solve with logic only. Returns { solved, grid, maxLevel, steps }. */
  function logicSolve(puzzle, size) {
    const g = geometry(size);
    const grid = puzzle.slice();
    const cand = candidates(grid, g);
    let maxLevel = 0, steps = 0;
    for (;;) {
      if (grid.every((v) => v)) return { solved: true, grid, maxLevel, steps };
      const s = nextStep(grid, size, cand);
      if (!s) return { solved: false, grid, maxLevel, steps };
      grid[s.cell] = s.value;
      cand[s.cell] = 0;
      for (const p of g.peers[s.cell]) cand[p] &= ~bit(s.value);
      maxLevel = Math.max(maxLevel, s.usedLevel);
      steps++;
    }
  }

  /* ── Generator ──────────────────────────────────────────── */
  const DIFFICULTY = { 4: 'easy', 6: 'medium', 9: 'hard' };
  // After carving a minimal puzzle, gift back a few clues on the smaller boards
  // so they stay relaxing. Adding clues never breaks uniqueness.
  const EXTRA_CLUES = { 4: 2, 6: 4, 9: 0 };

  function grade(puzzle, size) {
    const res = logicSolve(puzzle, size);
    const clues = puzzle.filter((v) => v).length;
    const g = geometry(size);
    const density = clues / g.cells;
    // 1–5 paws: technique depth plus how sparse the clues are.
    let paws = res.maxLevel <= 1 ? 1 : res.maxLevel === 2 ? 2 : res.maxLevel === 3 ? 3 : 4;
    if (density < 0.34) paws++;
    if (size === 4) paws = Math.min(paws, 2);
    return { clues, maxLevel: res.maxLevel, logical: res.solved, paws: Math.min(5, paws) };
  }

  /**
   * Deterministic for (size, seed). Produces a puzzle with exactly one
   * solution that is also solvable by the logic techniques above
   * (so hints always have something honest to say — no guessing needed).
   */
  function generate(size, seed) {
    const g = geometry(size);
    const rng = mulberry32(seed >>> 0);
    const solution = fillSolution(size, rng);
    const puzzle = solution.slice();
    const order = shuffle([...Array(g.cells).keys()], rng);
    for (const i of order) {
      const keep = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle, size, 2) !== 1 || !logicSolve(puzzle, size).solved) puzzle[i] = keep;
    }
    const removed = order.filter((i) => !puzzle[i]);
    for (let k = 0; k < EXTRA_CLUES[size] && k < removed.length; k++) puzzle[removed[k]] = solution[removed[k]];
    return { size, seed: seed >>> 0, puzzle, solution, difficulty: DIFFICULTY[size], grade: grade(puzzle, size) };
  }

  function generateDaily(size, key) { return generate(size, dailySeed(key || dateKey(), size)); }

  /**
   * Gentle hint for the player's board.
   * Returns one of:
   *   { type: 'mistake', cell }                      a placed cat is wrong
   *   { type: 'step', cell, value, tech, unit, usedLevel }
   *   { type: 'reveal', cell, value }                fallback (should not happen for generated puzzles)
   *   { type: 'done' }
   */
  function hint(board, solution, size) {
    const g = geometry(size);
    for (let i = 0; i < g.cells; i++) if (board[i] && board[i] !== solution[i]) return { type: 'mistake', cell: i };
    if (board.every((v) => v)) return { type: 'done' };
    const s = nextStep(board, size);
    if (s) return Object.assign({ type: 'step' }, s);
    const i = board.findIndex((v) => !v);
    return { type: 'reveal', cell: i, value: solution[i] };
  }

  const API = {
    SIZES, TECH, hashString, mulberry32, dateKey, dailySeed, geometry, candidates,
    isConsistent, countSolutions, fillSolution, logicSolve, nextStep, generate,
    generateDaily, grade, hint,
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.CatGridEngine = API;
})(typeof window !== 'undefined' ? window : this);
