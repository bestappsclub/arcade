// Splashbarn level data: eight farm animals drawn from ellipse parts, and a deterministic mud layer per level.
// Pure JavaScript with no Phaser dependency, so tools/check-levels.js can run the same code in node.
// Body space is 400x300 units, the animal faces right, the ground line is y = GROUND.
(function (root) {
  const W = 400, H = 300, GROUND = 262, CELL = 5;   // CELL must divide W and H exactly
  const COLS = W / CELL, ROWS = H / CELL;

  // xorshift32: same level number → same mud for everyone.
  function rng(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  function hash2(ix, iy, seed) { let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) >>> 0; h = (h ^ (h >>> 13)) * 1274126177 >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  // value noise in [0,1]
  function vnoise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  }

  // Part: { x, y, rx, ry, rot, c (fill), k (kind), mud (false = mud does not stick), shade (darker leg) }
  const P = (x, y, rx, ry, c, k, extra) => Object.assign({ x, y, rx, ry, rot: 0, c, k: k || 'body' }, extra || {});
  const ANIMALS = [
    {
      id: 'piglet', name: 'Piglet', voice: 300, vowels: 'aniu', line: 'Oink! Mud bath went a bit far.',
      parts: [
        P(145, 228, 13, 36, 0xe88aa0, 'leg', { shade: true }), P(240, 228, 13, 36, 0xe88aa0, 'leg', { shade: true }),
        P(190, 168, 96, 62, 0xf4a3b5), // body
        P(170, 230, 13, 36, 0xf4a3b5, 'leg'), P(215, 230, 13, 36, 0xf4a3b5, 'leg'),
        P(272, 110, 15, 27, 0xf4a3b5, 'ear', { rot: -0.45 }), P(304, 106, 14, 25, 0xf4a3b5, 'ear', { rot: 0.25 }),
        P(292, 152, 50, 46, 0xf4a3b5, 'head'),
        P(338, 162, 20, 15, 0xe88aa0, 'snout'),
      ],
      hooves: [[145, 262], [170, 264], [215, 264], [240, 262]], hoofW: 11, hoofC: 0x6b3a46,
      eye: { x: 306, y: 140, r: 5, white: true }, nostrils: [[332, 162], [344, 162]], mouth: { x: 322, y: 180, r: 8 }, cheek: { x: 268, y: 170, r: 9 },
      tail: { x: 96, y: 150, type: 'curl' },
    },
    {
      id: 'lamb', name: 'Lamb', voice: 360, vowels: 'eee', line: 'Baa. Fluff is not supposed to be brown.',
      parts: [
        P(150, 232, 10, 34, 0x3a3a3f, 'leg', { shade: true }), P(238, 232, 10, 34, 0x3a3a3f, 'leg', { shade: true }),
        P(190, 170, 92, 58, 0xf3ead8),
        P(120, 150, 24, 24, 0xf3ead8, 'wool'), P(150, 125, 26, 26, 0xf3ead8, 'wool'), P(190, 115, 28, 28, 0xf3ead8, 'wool'), P(232, 122, 26, 26, 0xf3ead8, 'wool'), P(265, 150, 24, 24, 0xf3ead8, 'wool'),
        P(120, 195, 22, 22, 0xf3ead8, 'wool'), P(160, 220, 24, 20, 0xf3ead8, 'wool'), P(220, 220, 24, 20, 0xf3ead8, 'wool'), P(262, 195, 20, 20, 0xf3ead8, 'wool'),
        P(172, 232, 10, 34, 0x4a4a50, 'leg'), P(216, 232, 10, 34, 0x4a4a50, 'leg'),
        P(292, 158, 38, 34, 0x4a4a50, 'head'),
        P(266, 150, 10, 22, 0x3a3a3f, 'ear', { rot: 0.3 }),
        P(286, 122, 22, 18, 0xf3ead8, 'wool'),
      ],
      hooves: [[150, 264], [172, 264], [216, 264], [238, 264]], hoofW: 9, hoofC: 0x222226,
      eye: { x: 306, y: 150, r: 5, white: true, light: true }, nostrils: [[318, 170], [326, 168]], mouth: { x: 316, y: 180, r: 6, light: true },
      tail: { x: 98, y: 165, type: 'stub' },
    },
    {
      id: 'calf', name: 'Calf', voice: 220, vowels: 'ouu', line: 'Moo. Someone found the puddle.',
      parts: [
        P(140, 230, 12, 38, 0xe8e2da, 'leg', { shade: true }), P(238, 230, 12, 38, 0xe8e2da, 'leg', { shade: true }),
        P(188, 166, 100, 60, 0xf7f3ee),
        P(150, 150, 36, 26, 0x2b2b2e, 'patch', { rot: 0.3 }), P(228, 186, 30, 22, 0x2b2b2e, 'patch', { rot: -0.2 }),
        P(166, 232, 12, 38, 0xf7f3ee, 'leg'), P(212, 232, 12, 38, 0xf7f3ee, 'leg'),
        P(266, 126, 22, 10, 0xf7f3ee, 'ear', { rot: -0.5 }),
        P(296, 160, 44, 40, 0xf7f3ee, 'head'),
        P(284, 128, 10, 14, 0x2b2b2e, 'patch'),
        P(332, 180, 24, 16, 0xe8a7a0, 'snout'),
      ],
      hooves: [[140, 266], [166, 266], [212, 266], [238, 266]], hoofW: 11, hoofC: 0x3a2a24,
      eye: { x: 308, y: 148, r: 6, white: true }, nostrils: [[326, 180], [340, 180]], mouth: { x: 318, y: 196, r: 8 },
      tail: { x: 90, y: 150, type: 'tuft' }, horns: [[300, 122], [280, 118]],
    },
    {
      id: 'goat', name: 'Goat', voice: 260, vowels: 'eaa', line: 'Meh. I regret nothing.',
      parts: [
        P(150, 228, 10, 38, 0x9c968e, 'leg', { shade: true }), P(236, 228, 10, 38, 0x9c968e, 'leg', { shade: true }),
        P(190, 168, 92, 56, 0xb9b4ad),
        P(172, 230, 10, 38, 0xb9b4ad, 'leg'), P(214, 230, 10, 38, 0xb9b4ad, 'leg'),
        P(262, 140, 10, 24, 0xa39d95, 'ear', { rot: 0.5 }),
        P(296, 146, 40, 32, 0xb9b4ad, 'head'),
        P(324, 176, 8, 16, 0xd8d3cc, 'beard'),
      ],
      hooves: [[150, 264], [172, 264], [214, 264], [236, 264]], hoofW: 9, hoofC: 0x3a3230,
      eye: { x: 310, y: 136, r: 6, iris: 0xe0b060, slit: true }, nostrils: [[330, 150], [334, 142]], mouth: { x: 322, y: 160, r: 6 },
      tail: { x: 102, y: 140, type: 'stub' }, horns: [[300, 116], [284, 114]], hornLong: true,
    },
    {
      id: 'puppy', name: 'Puppy', voice: 420, vowels: 'aau', line: 'Woof! It was a very good puddle.',
      parts: [
        P(150, 228, 12, 36, 0x9e6530, 'leg', { shade: true }), P(238, 228, 12, 36, 0x9e6530, 'leg', { shade: true }),
        P(190, 170, 90, 56, 0xb97a3f),
        P(240, 185, 36, 28, 0xf1dfc3, 'chest'),
        P(172, 230, 12, 36, 0xb97a3f, 'leg'), P(216, 230, 12, 36, 0xb97a3f, 'leg'),
        P(294, 150, 44, 42, 0xb97a3f, 'head'),
        P(262, 158, 16, 34, 0x8a5428, 'ear', { rot: 0.15 }),
        P(330, 166, 24, 16, 0xf1dfc3, 'snout'),
      ],
      hooves: [],
      eye: { x: 306, y: 140, r: 6, white: true }, nose: { x: 346, y: 162, r: 7 }, mouth: { x: 332, y: 178, r: 7 }, tongue: true,
      tail: { x: 100, y: 150, type: 'wag' },
    },
    {
      id: 'pony', name: 'Pony', voice: 200, vowels: 'ieee', line: 'Neigh. The field was muddier than it looked.',
      parts: [
        P(140, 222, 11, 44, 0x8a4a22, 'leg', { shade: true }), P(232, 222, 11, 44, 0x8a4a22, 'leg', { shade: true }),
        P(185, 160, 100, 56, 0xa0582a),
        P(164, 224, 11, 44, 0xa0582a, 'leg'), P(210, 224, 11, 44, 0xa0582a, 'leg'),
        P(268, 118, 28, 56, 0xa0582a, 'neck', { rot: -0.55 }),
        P(246, 90, 14, 40, 0x4a2a16, 'mane', { rot: -0.6 }), P(270, 72, 12, 30, 0x4a2a16, 'mane', { rot: -0.3 }),
        P(306, 92, 40, 26, 0xa0582a, 'head', { rot: 0.15 }),
        P(292, 60, 8, 16, 0xa0582a, 'ear', { rot: -0.1 }),
        P(340, 100, 16, 13, 0x7a3a18, 'snout'),
      ],
      hooves: [[140, 264], [164, 266], [210, 266], [232, 264]], hoofW: 10, hoofC: 0x2a1a10,
      eye: { x: 308, y: 84, r: 5, white: true }, nostrils: [[348, 100]], mouth: { x: 336, y: 112, r: 6 },
      tail: { x: 90, y: 150, type: 'hair' },
    },
    {
      id: 'duck', name: 'Duck', voice: 480, vowels: 'aaa', line: 'Quack. Ducks are meant to be waterproof.',
      parts: [
        P(200, 254, 9, 10, 0xf0a030, 'leg', { mud: false }), P(228, 254, 9, 10, 0xf0a030, 'leg', { mud: false }),
        P(212, 208, 68, 42, 0xfffaf0),
        P(150, 180, 22, 12, 0xfffaf0, 'tailfeather', { rot: -0.6 }),
        P(206, 206, 40, 24, 0xf2ead8, 'wing', { rot: 0.1 }),
        P(258, 180, 16, 30, 0xfffaf0, 'neck', { rot: 0.2 }),
        P(274, 152, 28, 26, 0xfffaf0, 'head'),
        P(306, 158, 20, 8, 0xf0a030, 'beak', { mud: false }),
      ],
      hooves: [], feet: [[200, 264], [228, 264]],
      eye: { x: 282, y: 146, r: 4 }, cheek: { x: 266, y: 160, r: 6 },
      tail: null,
    },
    {
      id: 'bunny', name: 'Bunny', voice: 500, vowels: 'iii', line: 'Hop hop. Carrots were on the other side of the mud.',
      parts: [
        P(128, 182, 16, 16, 0xffffff, 'puff'),
        P(200, 198, 72, 52, 0xc9b8a8),
        P(162, 232, 30, 22, 0xbfae9e, 'leg'), P(246, 244, 20, 12, 0xbfae9e, 'leg'),
        P(270, 102, 12, 42, 0xc9b8a8, 'ear', { rot: -0.15 }), P(300, 100, 12, 42, 0xc9b8a8, 'ear', { rot: 0.15 }),
        P(270, 104, 6, 30, 0xf2b8c0, 'earin', { rot: -0.15, mud: false }), P(300, 102, 6, 30, 0xf2b8c0, 'earin', { rot: 0.15, mud: false }),
        P(286, 160, 40, 36, 0xc9b8a8, 'head'),
        P(314, 172, 18, 14, 0xe8ddd0, 'snout'),
      ],
      hooves: [],
      eye: { x: 300, y: 150, r: 6, white: true }, nose: { x: 326, y: 168, r: 4, pink: true }, mouth: { x: 316, y: 182, r: 5 }, whiskers: { x: 320, y: 174 },
      tail: null,
    },
  ];

  // Point-in-part test (rotated ellipse).
  function inPart(p, x, y) {
    const dx = x - p.x, dy = y - p.y;
    let lx = dx, ly = dy;
    if (p.rot) { const c = Math.cos(-p.rot), s = Math.sin(-p.rot); lx = dx * c - dy * s; ly = dx * s + dy * c; }
    return (lx * lx) / (p.rx * p.rx) + (ly * ly) / (p.ry * p.ry) <= 1;
  }
  function inside(animal, x, y) {
    for (const p of animal.parts) if (p.mud !== false && inPart(p, x, y)) return true;
    return false;
  }
  const bodyCount = new Map();
  function countBody(animal) {
    if (bodyCount.has(animal.id)) return bodyCount.get(animal.id);
    let n = 0;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) if (inside(animal, i * CELL + CELL / 2, j * CELL + CELL / 2)) n++;
    bodyCount.set(animal.id, n); return n;
  }
  function randomPoint(animal, r) {
    for (let i = 0; i < 200; i++) {
      const x = r() * W, y = r() * H;
      if (inside(animal, x, y)) return { x, y };
    }
    return { x: 200, y: 180 };
  }

  // Build a level: which animal, the mud grid (Float32Array thickness per cell, 0 = clean) and the par time.
  function build(level) {
    const animal = ANIMALS[(level - 1) % ANIMALS.length];
    const r = rng(level);
    const difficulty = Math.min(1, (level - 1) / 24);
    // Blobs of mud; lower on the body is muddier (it stood in it), level adds more and thicker blobs.
    // Scale blob count to the animal's size so the duck is not buried and the pony is not spotless.
    const sizeK = Math.sqrt(countBody(animal) / 700);
    const nb = Math.round((7 + 6 * difficulty + r() * 3) * sizeK);
    const blobs = [];
    for (let i = 0; i < nb; i++) {
      let p = randomPoint(animal, r);
      if (r() < 0.6) { const q = randomPoint(animal, r); if (q.y > p.y) p = q; }   // bias to the lower body
      blobs.push({ x: p.x, y: p.y, rad: (13 + r() * (16 + 4 * difficulty)) * Math.sqrt(sizeK), thick: 0.5 + r() * 0.6 + 0.4 * difficulty, dry: level >= 3 && r() < 0.18 + 0.3 * difficulty });
    }
    const seed = level * 7 + 3;
    const mud = new Float32Array(COLS * ROWS);
    const body = new Uint8Array(COLS * ROWS);
    let bodyCells = 0, muddy = 0, total = 0;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const x = i * CELL + CELL / 2, y = j * CELL + CELL / 2;
      if (!inside(animal, x, y)) continue;
      const idx = j * COLS + i; body[idx] = 1; bodyCells++;
      let t = 0;
      for (const b of blobs) {
        const d = Math.hypot(x - b.x, y - b.y) / b.rad;
        if (d < 1.15) t += b.thick * sstep(1.15, 0.3, d) * (b.dry ? 1.5 : 1);
      }
      t *= 0.75 + 0.55 * vnoise(x / 11, y / 11, seed);         // ragged edges
      t += (y - 150) / 300 * 0.35 * sstep(0.1, 0.6, t);         // lower = thicker
      if (t < 0.14) t = 0;
      t = Math.min(t, 2.2);
      mud[idx] = t;
      if (t > 0) { muddy++; total += t; }
    }
    // par for 3 stars: a perfect robot aimed at the muddiest cell needs about 0.03 s per unit of mud
    // (tools/check-levels.js measures it); the in-browser bot with a real spray cone needs about 0.06 s,
    // and a careful human sweeping by hand should fit in 0.1 s per unit.
    const par = Math.round(8 + total * 0.1);
    return { level, animal, blobs, mud, body, bodyCells, muddyCells: muddy, totalMud: total, par, fidget: level >= 6 ? Math.min(1, (level - 5) / 12) : 0, seed };
  }

  // Wash: reduce mud within radius r of (x, y) by amt, strongest at the centre. Returns the thickest mud touched.
  function wash(lv, x, y, r, amt, onClear) {
    const i0 = Math.max(0, Math.floor((x - r) / CELL)), i1 = Math.min(COLS - 1, Math.floor((x + r) / CELL));
    const j0 = Math.max(0, Math.floor((y - r) / CELL)), j1 = Math.min(ROWS - 1, Math.floor((y + r) / CELL));
    let seen = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const idx = j * COLS + i; const m = lv.mud[idx]; if (m <= 0) continue;
      const d = Math.hypot(i * CELL + CELL / 2 - x, j * CELL + CELL / 2 - y) / r;
      if (d >= 1) continue;
      let f = 1 - d; f = f * (2 - f);
      if (m > seen) seen = m;
      const left = Math.max(0, m - amt * f);
      lv.mud[idx] = left;
      if (left === 0 && onClear) onClear(i * CELL + CELL / 2, j * CELL + CELL / 2);   // the cell just came clean
    }
    return seen;
  }

  // Clean ratio over the body, and whether a visible clump (3x3 cells) remains.
  function status(lv) {
    let dirt = 0, maxBlock = 0;
    const blocks = new Float32Array(Math.ceil(COLS / 3) * Math.ceil(ROWS / 3));
    const bc = Math.ceil(COLS / 3);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const m = lv.mud[j * COLS + i]; if (m <= 0) continue;
      const d = sstep(0.06, 0.3, m); dirt += d;
      const b = Math.floor(j / 3) * bc + Math.floor(i / 3); blocks[b] += d; if (blocks[b] > maxBlock) maxBlock = blocks[b];
    }
    const clean = 1 - dirt / lv.bodyCells;
    return { clean, maxBlock, done: clean >= 0.97 && maxBlock < 1.6 };
  }
  // Index of the muddiest cell (for the bot and the "find the last spot" arrow).
  function muddiest(lv) {
    let best = -1, bm = 0;
    for (let k = 0; k < lv.mud.length; k++) if (lv.mud[k] > bm) { bm = lv.mud[k]; best = k; }
    if (best < 0) return null;
    return { x: (best % COLS) * CELL + CELL / 2, y: Math.floor(best / COLS) * CELL + CELL / 2, m: bm };
  }

  function mudAt(lv, x, y) {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
    if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return 0;
    return lv.mud[j * COLS + i];
  }

  const api = { W, H, GROUND, CELL, COLS, ROWS, ANIMALS, build, wash, status, muddiest, mudAt, inside, inPart, vnoise, rng, sstep, clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Levels = api;
})(typeof window !== 'undefined' ? window : globalThis);
