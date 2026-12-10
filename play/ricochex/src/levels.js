// Level generator. Every level is solvable by construction: a random shot is simulated in an empty-ish
// room, and the gems are placed on that very path. The recorded shot is the proof, and the par shot count is 1.
// Deterministic per level number, so level 37 is the same for every player (leaderboard-friendly).
window.Levels = (function () {
  const W = 1000, H = 600;        // logical playfield in world units
  const R = 14;                  // ball radius

  function rng(seed) {
    let s = (seed * 2654435761 + 1013904223) >>> 0;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s >>> 0) / 4294967296; };
  }

  // Axis-aligned walls {x, y, w, h}. The outer frame is implicit.
  function makeWalls(level, rand) {
    const walls = [];
    const n = Math.min(7, 1 + Math.floor(level / 3));
    for (let i = 0; i < n; i++) {
      const vertical = rand() < 0.5;
      const len = 90 + rand() * 180;
      const x = 160 + rand() * (W - 320), y = 110 + rand() * (H - 220);
      walls.push(vertical ? { x: x - 10, y: y - len / 2, w: 20, h: len } : { x: x - len / 2, y: y - 10, w: len, h: 20 });
    }
    return walls;
  }

  function circleRectHit(px, py, r, w) {
    const cx = Math.max(w.x, Math.min(px, w.x + w.w)), cy = Math.max(w.y, Math.min(py, w.y + w.h));
    const dx = px - cx, dy = py - cy;
    return dx * dx + dy * dy < r * r;
  }

  // Simulates a shot with the same rules the game uses (perfect bounces, friction per second). Returns the path samples.
  function simulate(start, vx, vy, walls, maxT) {
    const pts = []; let x = start.x, y = start.y; let bounces = 0;
    const dt = 1 / 120; const friction = 0.985; let t = 0;
    while (t < maxT) {
      x += vx * dt; y += vy * dt;
      if (x < R) { x = R; vx = -vx; bounces++; } if (x > W - R) { x = W - R; vx = -vx; bounces++; }
      if (y < R) { y = R; vy = -vy; bounces++; } if (y > H - R) { y = H - R; vy = -vy; bounces++; }
      for (const w of walls) {
        if (circleRectHit(x, y, R, w)) {
          // push out along the smaller penetration axis
          const left = x + R - w.x, right = w.x + w.w - (x - R), top = y + R - w.y, bottom = w.y + w.h - (y - R);
          const m = Math.min(left, right, top, bottom);
          if (m === left) { x -= left; vx = -Math.abs(vx); } else if (m === right) { x += right; vx = Math.abs(vx); }
          else if (m === top) { y -= top; vy = -Math.abs(vy); } else { y += bottom; vy = Math.abs(vy); }
          bounces++;
        }
      }
      vx *= Math.pow(friction, dt * 60); vy *= Math.pow(friction, dt * 60);
      t += dt;
      pts.push({ x, y, t });
      if (vx * vx + vy * vy < 400) break;
    }
    return { pts, bounces };
  }

  function build(level) {
    const rand = rng(level * 7919 + 17);
    for (let attempt = 0; attempt < 200; attempt++) {
      const walls = makeWalls(level, rand);
      const start = { x: 80 + rand() * 120, y: 80 + rand() * (H - 160) };
      if (walls.some((w) => circleRectHit(start.x, start.y, R + 30, w))) continue;
      const angle = (rand() * 1.2 - 0.6) + (rand() < 0.5 ? 0 : Math.PI / 2) * (rand() < 0.5 ? 1 : -1) * 0.5;
      const speed = 900 + rand() * 500;
      const sim = simulate(start, Math.cos(angle) * speed, Math.sin(angle) * speed, walls, 7);
      if (sim.bounces < Math.min(1 + Math.floor(level / 6), 4)) continue;
      // Place gems along the path after the first bounce or so, spaced in time, away from walls and the start.
      const gemCount = Math.min(3 + Math.floor(level / 2), 9);
      const after = sim.pts.filter((p) => p.t > 0.35);
      const usable = after.slice(0, Math.floor(after.length * 0.8));
      if (usable.length < gemCount * 20) continue;
      const gems = [];
      for (let i = 0; i < gemCount; i++) {
        const p = usable[Math.floor(((i + 0.5) / gemCount) * usable.length)];
        if (walls.some((w) => circleRectHit(p.x, p.y, R + 12, w))) continue;          // skip this gem, keep the attempt
        if (gems.some((g) => (g.x - p.x) ** 2 + (g.y - p.y) ** 2 < 44 * 44)) continue;
        if ((p.x - start.x) ** 2 + (p.y - start.y) ** 2 < 80 * 80) continue;
        gems.push({ x: p.x, y: p.y });
      }
      if (gems.length < 3) continue;
      // Goal: the latest point on the path that is clear of walls and at least 70 away from every gem.
      let goal = null;
      for (let i = sim.pts.length - 1; i >= Math.floor(sim.pts.length * 0.6); i -= 3) {
        const p = sim.pts[i];
        if (walls.some((w) => circleRectHit(p.x, p.y, R + 24, w))) continue;
        if (gems.some((g) => (g.x - p.x) ** 2 + (g.y - p.y) ** 2 < 70 * 70)) continue;
        goal = p; break;
      }
      if (!goal) continue;
      return { level, walls, start, gems, goal: { x: goal.x, y: goal.y }, par: 1, proof: { angle, speed }, w: W, h: H, r: R };
    }
    // Fallback: a plain room with a straight shot (never reached in practice, kept for safety).
    return { level, walls: [], start: { x: 120, y: 300 }, gems: [{ x: 400, y: 300 }, { x: 600, y: 300 }, { x: 800, y: 300 }], goal: { x: 900, y: 300 }, par: 1, proof: { angle: 0, speed: 1000 }, w: W, h: H, r: R };
  }

  return { build, simulate, circleRectHit, W, H, R };
})();
