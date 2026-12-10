// Ricochex: one shot, every bounce counts. Pull back, release, and the ball ricochets through every gem to the goal.
// Phaser 3.90, all art drawn in code. Ball physics is the same deterministic simulation the level generator used,
// so the proof shot always works and the game feels identical at any frame rate.
(function () {
  const L = window.Levels;
  const SAVE_KEY = 'ricochex.save.v1';
  const COLORS = { bg: 0x0b0f1c, wall: 0x2b3a67, wallEdge: 0x5ee7c6, ball: 0xffffff, gem: 0xffd166, gemDone: 0x3a4a7a, goal: 0xff6b9d, aim: 0x5ee7c6, text: '#dff3ff' };

  const Save = {
    data: { unlocked: 1, stars: {}, played: 0 },
    load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && s.unlocked) this.data = Object.assign(this.data, s); } catch (e) {} return this.data; },
    write() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {} },
    stars(level) { return this.data.stars[level] || 0; },
    set(level, stars) { if (stars > this.stars(level)) this.data.stars[level] = stars; if (level + 1 > this.data.unlocked) this.data.unlocked = level + 1; this.data.played++; this.write(); },
    totalStars() { return Object.values(this.data.stars).reduce((a, b) => a + b, 0); },
  };

  // ---------- Boot ----------
  class Boot extends Phaser.Scene {
    constructor() { super('boot'); }
    async create() {
      window.CG.loadingStart();
      await window.CG.init();
      Save.load();
      const el = document.getElementById('loading'); if (el) el.remove();
      window.CG.loadingStop();
      const target = Save.data.played === 0 ? 'play' : 'menu';
      this.scene.start(target, { level: Save.data.unlocked, fresh: true });
    }
  }

  // ---------- Shared drawing helpers ----------
  function roundedButton(scene, x, y, w, h, label, onClick, opts = {}) {
    const g = scene.add.graphics();
    const color = opts.color !== undefined ? opts.color : 0x5ee7c6;
    const draw = (hover) => {
      g.clear();
      g.fillStyle(color, hover ? 1 : 0.9); g.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
      if (opts.outline) { g.lineStyle(2, 0xffffff, 0.25); g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, h / 2); }
    };
    draw(false);
    const t = scene.add.text(x, y, label, { fontFamily: 'system-ui, Segoe UI, Roboto, sans-serif', fontSize: (opts.size || 22) + 'px', fontStyle: '700', color: opts.textColor || '#0b0f1c' }).setOrigin(0.5);
    const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => draw(true)); zone.on('pointerout', () => draw(false));
    zone.on('pointerdown', (p, lx, ly, ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); window.Sfx.click(); onClick(); });
    return { g, t, zone, destroy() { g.destroy(); t.destroy(); zone.destroy(); } };
  }

  function muteButton(scene) {
    const t = scene.add.text(scene.scale.width - 18, 16, window.Sfx.muted ? '🔇' : '🔊', { fontSize: '22px' }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setDepth(50);
    t.on('pointerdown', (p, lx, ly, ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); const m = window.Sfx.toggle(); t.setText(m ? '🔇' : '🔊'); });
    return t;
  }

  // ---------- Menu / level select ----------
  class Menu extends Phaser.Scene {
    constructor() { super('menu'); }
    create() {
      window.CG.gameplayStop();
      const W = this.scale.width, H = this.scale.height;
      this.cameras.main.setBackgroundColor(COLORS.bg);
      this.add.text(W / 2, Math.min(70, H * 0.12), 'RICOCHEX', { fontFamily: 'system-ui, Segoe UI, Roboto, sans-serif', fontSize: Math.min(56, W / 10) + 'px', fontStyle: '900', color: '#5ee7c6', letterSpacing: 6 }).setOrigin(0.5);
      this.add.text(W / 2, Math.min(70, H * 0.12) + 40, 'One shot. Every bounce counts.', { fontFamily: 'system-ui, sans-serif', fontSize: '18px', color: COLORS.text }).setOrigin(0.5).setAlpha(0.8);
      this.add.text(W / 2, Math.min(70, H * 0.12) + 66, '★ ' + Save.totalStars(), { fontFamily: 'system-ui, sans-serif', fontSize: '18px', color: '#ffd166' }).setOrigin(0.5);
      muteButton(this);

      const cols = W > H ? 10 : 5, size = Math.min(64, (W - 40) / cols - 8), gap = 8;
      const total = Math.max(30, Math.ceil(Save.data.unlocked / 10) * 10 + 10);
      const rows = Math.ceil(total / cols);
      const gridW = cols * (size + gap) - gap;
      const top = Math.min(70, H * 0.12) + 100;
      const container = this.add.container(0, 0);
      for (let i = 0; i < total; i++) {
        const lvl = i + 1, c = i % cols, r = Math.floor(i / cols);
        const x = (W - gridW) / 2 + c * (size + gap) + size / 2, y = top + r * (size + gap) + size / 2;
        const unlocked = lvl <= Save.data.unlocked;
        const g = this.add.graphics();
        g.fillStyle(unlocked ? 0x1b2540 : 0x11162a, 1); g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 12);
        if (lvl === Save.data.unlocked) { g.lineStyle(2, 0x5ee7c6, 1); g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 12); }
        const t = this.add.text(x, y - (unlocked ? 6 : 0), String(lvl), { fontFamily: 'system-ui, sans-serif', fontSize: Math.round(size * 0.36) + 'px', fontStyle: '700', color: unlocked ? COLORS.text : '#3a4664' }).setOrigin(0.5);
        container.add([g, t]);
        if (unlocked) {
          const s = Save.stars(lvl);
          const st = this.add.text(x, y + size * 0.26, '★'.repeat(s) + '☆'.repeat(3 - s), { fontSize: Math.round(size * 0.22) + 'px', color: s ? '#ffd166' : '#3a4664' }).setOrigin(0.5);
          container.add(st);
          const z = this.add.zone(x, y, size, size).setInteractive({ useHandCursor: true });
          z.on('pointerdown', () => { window.Sfx.click(); this.scene.start('play', { level: lvl }); });
          container.add(z);
        }
      }
      // Scroll the grid with wheel / drag when it overflows.
      const gridH = rows * (size + gap);
      const maxScroll = Math.max(0, top + gridH + 90 - H);
      let scroll = 0;
      const apply = () => { container.y = -scroll; };
      this.input.on('wheel', (p, objs, dx, dy) => { scroll = Phaser.Math.Clamp(scroll + dy * 0.5, 0, maxScroll); apply(); });
      let dragY = null;
      this.input.on('pointerdown', (p) => { dragY = p.y; });
      this.input.on('pointermove', (p) => { if (dragY !== null && p.isDown && maxScroll > 0) { scroll = Phaser.Math.Clamp(scroll - (p.y - dragY), 0, maxScroll); dragY = p.y; apply(); } });
      this.input.on('pointerup', () => { dragY = null; });

      roundedButton(this, W / 2, H - 46, Math.min(260, W - 40), 52, 'PLAY LEVEL ' + Save.data.unlocked, () => this.scene.start('play', { level: Save.data.unlocked })).g.setDepth(40);
      this.scale.on('resize', () => this.scene.restart());
    }
  }

  // ---------- Play ----------
  class Play extends Phaser.Scene {
    constructor() { super('play'); }

    init(data) { this.levelNo = data.level || 1; this.fresh = !!data.fresh; }

    create() {
      this.cameras.main.setBackgroundColor(COLORS.bg);
      this.buildLevel();
      this.gfx = this.add.graphics();
      this.fx = this.add.graphics().setDepth(5);
      this.trail = [];
      this.hud();
      this.input.on('pointerdown', this.onDown, this);
      this.input.on('pointermove', this.onMove, this);
      this.input.on('pointerup', this.onUp, this);
      this.input.keyboard && this.input.keyboard.on('keydown-R', () => this.restartLevel());
      this.input.keyboard && this.input.keyboard.on('keydown-M', () => { const m = window.Sfx.toggle(); this.muteBtn.setText(m ? '🔇' : '🔊'); });
      this.scale.on('resize', this.onResize, this);
      window.CG.context(this.levelNo);
      window.CG.gameplayStart();
      if (this.fresh) this.showTutorial();
    }

    onResize() { this.scene.restart({ level: this.levelNo }); }

    // World (1000x600 or transposed 600x1000) → screen mapping that fits the viewport with margins.
    layout() {
      const W = this.scale.width, H = this.scale.height;
      const portrait = H > W;
      const ww = portrait ? L.H : L.W, wh = portrait ? L.W : L.H;
      const topPad = 64, pad = 12;
      const s = Math.min((W - pad * 2) / ww, (H - topPad - pad) / wh);
      this.sc = s; this.ox = (W - ww * s) / 2; this.oy = topPad + (H - topPad - pad - wh * s) / 2;
      this.portrait = portrait; this.ww = ww; this.wh = wh;
    }
    tx(p) { return this.portrait ? { x: p.y, y: p.x } : p; }   // transpose for portrait
    toScreen(p) { const q = this.tx(p); return { x: this.ox + q.x * this.sc, y: this.oy + q.y * this.sc }; }
    toWorld(sx, sy) { const q = { x: (sx - this.ox) / this.sc, y: (sy - this.oy) / this.sc }; return this.portrait ? { x: q.y, y: q.x } : q; }

    buildLevel() {
      this.layout();
      const lv = L.build(this.levelNo);
      this.level = lv;
      this.ball = { x: lv.start.x, y: lv.start.y, vx: 0, vy: 0, moving: false };
      this.gems = lv.gems.map((g) => ({ x: g.x, y: g.y, got: false, pulse: Math.random() * 6 }));
      this.shots = 0; this.done = false; this.aim = null; this.ghost = null; this.collected = 0;
      this.bounceCount = 0;
    }

    hud() {
      const W = this.scale.width;
      const style = { fontFamily: 'system-ui, Segoe UI, Roboto, sans-serif', fontSize: '18px', fontStyle: '700', color: COLORS.text };
      this.add.text(16, 16, '', style).setDepth(50).setInteractive({ useHandCursor: true }).setText('‹ Levels').on('pointerdown', (p, lx, ly, ev) => { ev && ev.stopPropagation && ev.stopPropagation(); this.scene.start('menu'); });
      this.lvlText = this.add.text(W / 2, 16, 'LEVEL ' + this.levelNo, style).setOrigin(0.5, 0).setDepth(50);
      this.shotText = this.add.text(W / 2, 40, '', { fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#8fa3c7' }).setOrigin(0.5, 0).setDepth(50);
      this.muteBtn = muteButton(this);
      this.hintBtn = this.add.text(W - 60, 16, 'hint', { fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#8fa3c7' }).setOrigin(1, 0).setDepth(50).setInteractive({ useHandCursor: true });
      this.hintBtn.on('pointerdown', (p, lx, ly, ev) => { ev && ev.stopPropagation && ev.stopPropagation(); this.offerHint(); });
      this.updateHud();
    }
    updateHud() { this.shotText.setText(`gems ${this.collected}/${this.gems.length} · shots ${this.shots} · par 1`); }

    showTutorial() {
      const W = this.scale.width, H = this.scale.height;
      const t = this.add.text(W / 2, H - 40, 'Drag anywhere to aim, release to shoot. Collect every gem, then reach the ring.', { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: COLORS.text, align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5).setDepth(50).setAlpha(0.9);
      this.tutorialText = t;
    }

    // ----- input: slingshot aim -----
    onDown(p) { if (this.done || this.ball.moving || this.overlayOpen) return; this.aim = { sx: p.x, sy: p.y, x: p.x, y: p.y }; }
    onMove(p) { if (this.aim) { this.aim.x = p.x; this.aim.y = p.y; } }
    onUp(p) {
      if (!this.aim) return;
      const dx = this.aim.sx - p.x, dy = this.aim.sy - p.y;   // pull back → shoot opposite
      this.aim = null;
      const dist = Math.hypot(dx, dy);
      if (dist < 12) return;
      const v = this.aimVelocity(dx, dy);
      this.shoot(v.vx, v.vy);
    }
    aimVelocity(dx, dy) {
      const d = this.portrait ? { x: dy, y: dx } : { x: dx, y: dy };   // screen drag → world direction
      const len = Math.hypot(d.x, d.y);
      const speed = Phaser.Math.Clamp(len / this.sc * 6, 300, 1500);
      return { vx: d.x / len * speed, vy: d.y / len * speed };
    }
    shoot(vx, vy) {
      if (this.tutorialText) { this.tutorialText.destroy(); this.tutorialText = null; }
      this.ball.vx = vx; this.ball.vy = vy; this.ball.moving = true; this.shots++; this.bounceCount = 0;
      this.shotStartGems = this.collected;
      window.Sfx.shot(); this.updateHud();
      window.CG.gameplayStart();
    }

    // ----- hint: rewarded ad shows the proof shot as a ghost path -----
    async offerHint() {
      if (this.done || this.ball.moving || this.overlayOpen) return;
      const show = () => {
        const lv = this.level;
        const sim = L.simulate(this.ball.x === lv.start.x && this.ball.y === lv.start.y ? lv.start : this.ball, Math.cos(lv.proof.angle) * lv.proof.speed, Math.sin(lv.proof.angle) * lv.proof.speed, lv.walls, 7);
        this.ghost = { pts: sim.pts, until: this.time.now + 4000 };
      };
      if (!window.CG.ready) { show(); return; }
      this.overlayOpen = true;
      const ok = await window.CG.rewarded(() => { window.Sfx.duck(true); this.scene.pause(); }, () => { window.Sfx.duck(false); this.scene.resume(); });
      this.overlayOpen = false;
      if (ok) show();
    }

    // ----- physics -----
    update(time, delta) {
      const dt = Math.min(0.05, delta / 1000);
      if (this.ball.moving) this.step(dt);
      this.draw(time);
    }
    step(dt) {
      const b = this.ball, lv = this.level, R = L.R;
      // sub-step for stability
      const n = 4, h = dt / n;
      for (let k = 0; k < n; k++) {
        b.x += b.vx * h; b.y += b.vy * h;
        let hit = false;
        if (b.x < R) { b.x = R; b.vx = -b.vx; hit = true; } if (b.x > L.W - R) { b.x = L.W - R; b.vx = -b.vx; hit = true; }
        if (b.y < R) { b.y = R; b.vy = -b.vy; hit = true; } if (b.y > L.H - R) { b.y = L.H - R; b.vy = -b.vy; hit = true; }
        for (const w of lv.walls) {
          if (L.circleRectHit(b.x, b.y, R, w)) {
            const left = b.x + R - w.x, right = w.x + w.w - (b.x - R), top = b.y + R - w.y, bottom = w.y + w.h - (b.y - R);
            const m = Math.min(left, right, top, bottom);
            if (m === left) { b.x -= left; b.vx = -Math.abs(b.vx); } else if (m === right) { b.x += right; b.vx = Math.abs(b.vx); }
            else if (m === top) { b.y -= top; b.vy = -Math.abs(b.vy); } else { b.y += bottom; b.vy = Math.abs(b.vy); }
            hit = true;
          }
        }
        if (hit) { this.bounceCount++; window.Sfx.bounce(Math.hypot(b.vx, b.vy)); this.spark(b.x, b.y); }
        const f = Math.pow(0.985, h * 60); b.vx *= f; b.vy *= f;
        for (const g of this.gems) {
          if (!g.got && (g.x - b.x) ** 2 + (g.y - b.y) ** 2 < (R + 16) ** 2) { g.got = true; this.collected++; window.Sfx.gem(this.collected); this.burst(g.x, g.y); this.updateHud(); }
        }
        if (this.collected === this.gems.length && (lv.goal.x - b.x) ** 2 + (lv.goal.y - b.y) ** 2 < (R + 22) ** 2) { this.complete(); return; }
      }
      this.trail.push({ x: b.x, y: b.y, a: 1 });
      if (this.trail.length > 40) this.trail.shift();
      if (b.vx * b.vx + b.vy * b.vy < 400) { b.vx = 0; b.vy = 0; b.moving = false; }
    }

    spark(x, y) { this.particles = this.particles || []; for (let i = 0; i < 6; i++) this.particles.push({ x, y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, life: 0.4, color: COLORS.wallEdge }); }
    burst(x, y) { this.particles = this.particles || []; for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2, s = 120 + Math.random() * 220; this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, color: COLORS.gem }); } }

    complete() {
      if (this.done) return;
      this.done = true; this.ball.moving = false; this.ball.vx = this.ball.vy = 0;
      const stars = this.shots <= 1 ? 3 : (this.shots === 2 ? 2 : 1);
      Save.set(this.levelNo, stars);
      window.Sfx.win();
      window.CG.gameplayStop();
      if (stars === 3) window.CG.happytime();
      window.CG.progress(Math.min(100, this.levelNo));
      this.time.delayedCall(350, () => this.resultsOverlay(stars));
    }

    restartLevel() { if (this.overlayOpen) return; this.scene.restart({ level: this.levelNo }); }

    resultsOverlay(stars) {
      this.overlayOpen = true;
      const W = this.scale.width, H = this.scale.height;
      const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55).setDepth(60).setInteractive();
      const card = this.add.graphics().setDepth(61);
      const cw = Math.min(360, W - 32), ch = 250;
      card.fillStyle(0x121a30, 1); card.fillRoundedRect(W / 2 - cw / 2, H / 2 - ch / 2, cw, ch, 22);
      card.lineStyle(2, 0x5ee7c6, 0.6); card.strokeRoundedRect(W / 2 - cw / 2, H / 2 - ch / 2, cw, ch, 22);
      const title = this.add.text(W / 2, H / 2 - 88, this.shots === 1 ? 'TRICK SHOT!' : 'CLEARED', { fontFamily: 'system-ui, sans-serif', fontSize: '30px', fontStyle: '900', color: '#5ee7c6' }).setOrigin(0.5).setDepth(62);
      const st = this.add.text(W / 2, H / 2 - 44, '★'.repeat(stars) + '☆'.repeat(3 - stars), { fontSize: '36px', color: '#ffd166' }).setOrigin(0.5).setDepth(62);
      const sub = this.add.text(W / 2, H / 2 - 6, `${this.shots} shot${this.shots === 1 ? '' : 's'} · ${this.bounceCount} bounces on the last one`, { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color: '#8fa3c7' }).setOrigin(0.5).setDepth(62);
      const next = roundedButton(this, W / 2, H / 2 + 44, cw - 60, 48, 'NEXT LEVEL', async () => {
        if (this.levelNo % 3 === 0) {   // midgame ad between levels only, never during play
          await window.CG.midgame(() => { window.Sfx.duck(true); }, () => { window.Sfx.duck(false); });
        }
        this.scene.restart({ level: this.levelNo + 1 });
      });
      const retry = roundedButton(this, W / 2, H / 2 + 98, cw - 60, 40, stars < 3 ? 'RETRY FOR 3 STARS' : 'REPLAY', () => this.scene.restart({ level: this.levelNo }), { color: 0x1b2540, textColor: COLORS.text, size: 16, outline: true });
      [next.g, next.t, next.zone, retry.g, retry.t, retry.zone].forEach((o) => o.setDepth(63));
    }

    // ----- drawing -----
    draw(time) {
      const g = this.gfx, lv = this.level, R = L.R;
      g.clear();
      // playfield frame
      const tl = this.toScreen({ x: 0, y: 0 }), br = this.toScreen({ x: L.W, y: L.H });
      g.fillStyle(0x0f1527, 1); g.fillRoundedRect(Math.min(tl.x, br.x), Math.min(tl.y, br.y), Math.abs(br.x - tl.x), Math.abs(br.y - tl.y), 10);
      g.lineStyle(3, 0x24335c, 1); g.strokeRoundedRect(Math.min(tl.x, br.x), Math.min(tl.y, br.y), Math.abs(br.x - tl.x), Math.abs(br.y - tl.y), 10);
      // walls
      for (const w of lv.walls) {
        const a = this.toScreen({ x: w.x, y: w.y }), b = this.toScreen({ x: w.x + w.w, y: w.y + w.h });
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), ww = Math.abs(b.x - a.x), hh = Math.abs(b.y - a.y);
        g.fillStyle(COLORS.wall, 1); g.fillRoundedRect(x, y, ww, hh, 6);
        g.lineStyle(2, COLORS.wallEdge, 0.9); g.strokeRoundedRect(x, y, ww, hh, 6);
      }
      // ghost (hint) path
      if (this.ghost) {
        if (time > this.ghost.until) this.ghost = null; else {
          g.lineStyle(2, 0xffffff, 0.25);
          for (let i = 0; i < this.ghost.pts.length; i += 6) { const p = this.toScreen(this.ghost.pts[i]); g.fillStyle(0xffffff, 0.35); g.fillCircle(p.x, p.y, 2); }
        }
      }
      // goal ring
      const goal = this.toScreen(lv.goal);
      const active = this.collected === this.gems.length;
      const pulse = 1 + Math.sin(time / 180) * 0.08;
      g.lineStyle(4, COLORS.goal, active ? 1 : 0.35); g.strokeCircle(goal.x, goal.y, (R + 22) * this.sc * (active ? pulse : 1));
      if (active) { g.fillStyle(COLORS.goal, 0.18); g.fillCircle(goal.x, goal.y, (R + 22) * this.sc * pulse); }
      // gems
      for (const gem of this.gems) {
        const p = this.toScreen(gem);
        const s = (gem.got ? 7 : 11 + Math.sin(time / 200 + gem.pulse) * 1.5) * this.sc;
        g.fillStyle(gem.got ? COLORS.gemDone : COLORS.gem, gem.got ? 0.35 : 1);
        g.fillPoints([{ x: p.x, y: p.y - s }, { x: p.x + s * 0.75, y: p.y }, { x: p.x, y: p.y + s }, { x: p.x - s * 0.75, y: p.y }], true);
        if (!gem.got) { g.fillStyle(0xffffff, 0.5); g.fillPoints([{ x: p.x, y: p.y - s * 0.6 }, { x: p.x + s * 0.3, y: p.y - s * 0.1 }, { x: p.x - s * 0.3, y: p.y - s * 0.1 }], true); }
      }
      // trail
      for (let i = 0; i < this.trail.length; i++) { const t = this.trail[i]; const p = this.toScreen(t); g.fillStyle(0x5ee7c6, (i / this.trail.length) * 0.5); g.fillCircle(p.x, p.y, R * this.sc * (i / this.trail.length) * 0.8); }
      if (!this.ball.moving) this.trail = [];
      // aim preview
      if (this.aim) {
        const dx = this.aim.sx - this.aim.x, dy = this.aim.sy - this.aim.y;
        if (Math.hypot(dx, dy) > 12) {
          const v = this.aimVelocity(dx, dy);
          const sim = L.simulate(this.ball, v.vx, v.vy, lv.walls, 0.75);
          g.lineStyle(2, COLORS.aim, 0.8);
          for (let i = 0; i < sim.pts.length; i += 5) { const p = this.toScreen(sim.pts[i]); g.fillStyle(COLORS.aim, 0.9 - i / sim.pts.length * 0.7); g.fillCircle(p.x, p.y, 3); }
          // power meter under the ball
          const b = this.toScreen(this.ball), pw = Phaser.Math.Clamp(Math.hypot(dx, dy) / this.sc * 6, 300, 1500) / 1500;
          g.fillStyle(0x1b2540, 1); g.fillRoundedRect(b.x - 30, b.y + 24 * this.sc + 8, 60, 6, 3);
          g.fillStyle(COLORS.aim, 1); g.fillRoundedRect(b.x - 30, b.y + 24 * this.sc + 8, 60 * pw, 6, 3);
        }
      }
      // ball
      const bp = this.toScreen(this.ball);
      g.fillStyle(0x5ee7c6, 0.25); g.fillCircle(bp.x, bp.y, R * this.sc * 1.6);
      g.fillStyle(COLORS.ball, 1); g.fillCircle(bp.x, bp.y, R * this.sc);
      g.fillStyle(0x0b0f1c, 0.25); g.fillCircle(bp.x + R * this.sc * 0.3, bp.y + R * this.sc * 0.3, R * this.sc * 0.45);
      // particles
      const fx = this.fx; fx.clear();
      if (this.particles) {
        const dt = this.game.loop.delta / 1000;
        this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
        for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; const s = this.toScreen(p); fx.fillStyle(p.color, Math.max(0, p.life * 1.6)); fx.fillCircle(s.x, s.y, 3 * this.sc + 1); }
      }
    }
  }

  const config = {
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: COLORS.bg,
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH, width: '100%', height: '100%' },
    render: { antialias: true, roundPixels: false },
    scene: [Boot, Menu, Play],
  };
  window.addEventListener('load', () => { window.ricochex = new Phaser.Game(config); });
})();
