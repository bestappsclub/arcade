// Splashbarn: hose the mud off the farm's filthiest friends. Phaser 3.90, all art drawn in code.
// The mud is a grid of thickness values (src/levels.js) and a RenderTexture that a soft brush erases
// where the water lands, so what you see and what counts as clean come from the same numbers.
(function () {
  const L = window.Levels;
  const SAVE_KEY = 'splashbarn.save.v1';
  const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const INK = '#2b2118';
  const Q = new URLSearchParams(location.search);
  const BOT = Q.get('bot') === '1';                 // debug: a robot hoses the muddiest spot (also used for screenshots)
  const START_LEVEL = parseInt(Q.get('level') || '0', 10);

  const Save = {
    data: { unlocked: 1, stars: {}, best: {}, played: 0 },
    load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && s.unlocked) this.data = Object.assign(this.data, s); } catch (e) {} return this.data; },
    write() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {} },
    stars(level) { return this.data.stars[level] || 0; },
    best(level) { return this.data.best[level] || 0; },
    set(level, stars, time) {
      if (stars > this.stars(level)) this.data.stars[level] = stars;
      if (!this.best(level) || time < this.best(level)) this.data.best[level] = Math.round(time * 10) / 10;
      if (level + 1 > this.data.unlocked) this.data.unlocked = level + 1;
      this.data.played++; this.write();
    },
    totalStars() { return Object.values(this.data.stars).reduce((a, b) => a + b, 0); },
  };

  const clamp = L.clamp, lerp = (a, b, u) => a + (b - a) * u;
  function mix(c1, c2, u) {
    const a = Phaser.Display.Color.IntegerToRGB(c1), b = Phaser.Display.Color.IntegerToRGB(c2);
    return Phaser.Display.Color.GetColor(Math.round(lerp(a.r, b.r, u)), Math.round(lerp(a.g, b.g, u)), Math.round(lerp(a.b, b.b, u)));
  }
  const darken = (c, k) => mix(c, 0x000000, 1 - k);

  // ---------- Boot ----------
  class Boot extends Phaser.Scene {
    constructor() { super('boot'); }
    async create() {
      window.CG.loadingStart();
      await window.CG.init();
      Save.load();
      const el = document.getElementById('loading'); if (el) el.remove();
      window.CG.loadingStop();
      if (Q.get('menu') === '1') { this.scene.start('menu'); return; }
      if (START_LEVEL > 0) { this.scene.start('play', { level: START_LEVEL }); return; }
      // New players land in gameplay one click away (portal rule): first visit opens level 1 directly.
      const target = Save.data.played === 0 ? 'play' : 'menu';
      this.scene.start(target, { level: Save.data.unlocked, fresh: true });
    }
  }

  // ---------- Shared drawing ----------
  function roundedButton(scene, x, y, w, h, label, onClick, opts = {}) {
    const g = scene.add.graphics();
    const color = opts.color !== undefined ? opts.color : 0xff8a5c;
    const draw = (hover) => {
      g.clear();
      g.fillStyle(0x000000, 0.12); g.fillRoundedRect(x - w / 2, y - h / 2 + 4, w, h, h / 2);
      g.fillStyle(color, hover ? 1 : 0.95); g.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
      g.lineStyle(2, 0xffffff, 0.35); g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    };
    draw(false);
    const t = scene.add.text(x, y, label, { fontFamily: FONT, fontSize: (opts.size || 22) + 'px', fontStyle: '800', color: opts.textColor || '#ffffff' }).setOrigin(0.5);
    const zone = scene.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => draw(true)); zone.on('pointerout', () => draw(false));
    zone.on('pointerdown', (p, lx, ly, ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); window.Sfx.click(); onClick(); });
    return { g, t, zone, setDepth(d) { g.setDepth(d); t.setDepth(d + 1); zone.setDepth(d + 1); return this; }, destroy() { g.destroy(); t.destroy(); zone.destroy(); } };
  }
  function muteButton(scene) {
    const t = scene.add.text(scene.scale.width - 14, 12, window.Sfx.muted ? '🔇' : '🔊', { fontSize: '24px' }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setDepth(50);
    t.on('pointerdown', (p, lx, ly, ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); const m = window.Sfx.toggle(); t.setText(m ? '🔇' : '🔊'); });
    return t;
  }
  // Sky, hills, barn, fence: the same backdrop in the menu and in play.
  function drawBackdrop(scene, groundY) {
    const W = scene.scale.width, H = scene.scale.height;
    const g = scene.add.graphics().setDepth(0);
    for (let i = 0; i < 12; i++) { g.fillStyle(mix(0xbfe0f2, 0xeaf6fb, i / 11), 1); g.fillRect(0, (groundY * i) / 12, W, groundY / 12 + 1); }
    g.fillStyle(0xfff1b8, 1); g.fillCircle(W * 0.82, groundY * 0.22, Math.min(46, W * 0.07));
    g.fillStyle(0xffffff, 0.8); [[0.15, 0.3], [0.5, 0.18], [0.72, 0.36]].forEach(([fx, fy]) => { const x = W * fx, y = groundY * fy, r = Math.min(26, W * 0.04); g.fillCircle(x, y, r); g.fillCircle(x + r, y + r * 0.3, r * 0.8); g.fillCircle(x - r, y + r * 0.35, r * 0.7); });
    g.fillStyle(0xa8d99a, 1); g.fillEllipse(W * 0.25, groundY, W * 1.1, groundY * 0.5);
    g.fillStyle(0x92cc84, 1); g.fillEllipse(W * 0.85, groundY, W * 0.9, groundY * 0.36);
    // barn
    const bw = Math.min(150, W * 0.26), bx = W * 0.78 - bw / 2, by = groundY - bw * 0.72;
    g.fillStyle(0xc9573f, 1); g.fillRect(bx, by + bw * 0.22, bw, bw * 0.5);
    g.fillStyle(0x8e3b2c, 1); g.fillPoints([{ x: bx - 6, y: by + bw * 0.24 }, { x: bx + bw * 0.5, y: by }, { x: bx + bw + 6, y: by + bw * 0.24 }], true);
    g.fillStyle(0xf4ead2, 1); g.fillRect(bx + bw * 0.38, by + bw * 0.42, bw * 0.24, bw * 0.3);
    g.lineStyle(3, 0x8e3b2c, 1); g.strokeRect(bx + bw * 0.38, by + bw * 0.42, bw * 0.24, bw * 0.3);
    g.lineBetween(bx + bw * 0.38, by + bw * 0.42, bx + bw * 0.62, by + bw * 0.72); g.lineBetween(bx + bw * 0.62, by + bw * 0.42, bx + bw * 0.38, by + bw * 0.72);
    // fence
    g.fillStyle(0xe8d9bd, 1);
    for (let x = 10; x < W; x += 46) g.fillRect(x, groundY - 34, 8, 36);
    g.fillRect(0, groundY - 28, W, 5); g.fillRect(0, groundY - 14, W, 5);
    // ground
    g.fillStyle(0x7fc46a, 1); g.fillRect(0, groundY, W, H - groundY);
    g.fillStyle(0x6db35a, 1); for (let x = 0; x < W; x += 28) g.fillEllipse(x + 14, groundY + 4, 30, 8);
    return g;
  }
  // Animal body from its part list, in body coordinates offset by (-200, -GROUND).
  function drawAnimal(g, a, ox, oy) {
    for (const p of a.parts) {
      const fill = p.shade ? darken(p.c, 0.8) : p.c;
      g.fillStyle(fill, 1); g.lineStyle(2.5, 0x2b2118, p.k === 'wool' || p.k === 'earin' ? 0 : 0.35);
      g.save(); g.translateCanvas(p.x + ox, p.y + oy); if (p.rot) g.rotateCanvas(p.rot);
      g.fillEllipse(0, 0, p.rx * 2, p.ry * 2); if (p.k !== 'wool' && p.k !== 'earin') g.strokeEllipse(0, 0, p.rx * 2, p.ry * 2);
      g.restore();
    }
    if (a.hooves) for (const [x, y] of a.hooves) { g.fillStyle(a.hoofC, 1); g.fillEllipse(x + ox, y + oy - 4, a.hoofW * 2, 12); }
    if (a.feet) for (const [x, y] of a.feet) { g.fillStyle(0xf0a030, 1); g.fillPoints([{ x: x + ox - 10, y: y + oy }, { x: x + ox + 14, y: y + oy }, { x: x + ox + 2, y: y + oy - 10 }], true); }
    if (a.horns) for (const [x, y] of a.horns) {
      g.fillStyle(0x8a6a4a, 1); g.lineStyle(2, 0x2b2118, 0.3);
      if (a.hornLong) { g.save(); g.translateCanvas(x + ox, y + oy); g.rotateCanvas(-0.5); g.fillEllipse(0, -10, 10, 30); g.strokeEllipse(0, -10, 10, 30); g.restore(); }
      else { g.fillEllipse(x + ox, y + oy, 12, 14); g.strokeEllipse(x + ox, y + oy, 12, 14); }
    }
    if (a.cheek) { g.fillStyle(0xf28aa0, 0.35); g.fillCircle(a.cheek.x + ox, a.cheek.y + oy, a.cheek.r); }
    if (a.nostrils) { g.fillStyle(0x2b2118, 0.55); for (const [x, y] of a.nostrils) g.fillEllipse(x + ox, y + oy, 5, 7); }
    if (a.nose) { g.fillStyle(a.nose.pink ? 0xf28aa0 : 0x2b2118, 1); g.fillCircle(a.nose.x + ox, a.nose.y + oy, a.nose.r); }
    if (a.whiskers) { g.lineStyle(1.5, 0x2b2118, 0.5); for (const d of [-8, 0, 8]) { g.lineBetween(a.whiskers.x + ox, a.whiskers.y + oy, a.whiskers.x + ox + 26, a.whiskers.y + oy + d); g.lineBetween(a.whiskers.x + ox - 10, a.whiskers.y + oy, a.whiskers.x + ox - 36, a.whiskers.y + oy + d); } }
    // highlight on the body
    const body = a.parts.find((p) => p.k === 'body');
    if (body) { g.fillStyle(0xffffff, 0.18); g.fillEllipse(body.x + ox - body.rx * 0.25, body.y + oy - body.ry * 0.45, body.rx * 0.8, body.ry * 0.35); }
  }
  // Eyes, mouth and tail are redrawn every frame (blink, squint, wag).
  function drawFace(g, a, ox, oy, t, blink, mood) {
    g.clear();
    const e = a.eye;
    const open = mood === 'happy' ? 0 : blink;
    if (e.white) { g.fillStyle(0xffffff, 1); g.lineStyle(1.5, 0x2b2118, 0.4); g.fillEllipse(e.x + ox, e.y + oy, e.r * 2.4, Math.max(1, e.r * 2.4 * open)); }
    if (open > 0.1) {
      g.fillStyle(e.iris || 0x2b2118, 1);
      if (e.slit) g.fillEllipse(e.x + ox, e.y + oy, e.r * 1.6, e.r * 0.8 * open); else g.fillEllipse(e.x + ox + e.r * 0.3, e.y + oy, e.r * 1.4, e.r * 1.4 * open);
      if (e.slit) { g.fillStyle(0x2b2118, 1); g.fillEllipse(e.x + ox, e.y + oy, e.r * 1.4, e.r * 0.4 * open); }
      g.fillStyle(0xffffff, 0.9); g.fillCircle(e.x + ox + e.r * 0.6, e.y + oy - e.r * 0.45 * open, e.r * 0.35);
    } else {
      g.lineStyle(2.5, 0x2b2118, 0.8); g.beginPath();
      if (mood === 'happy') g.arc(e.x + ox, e.y + oy + e.r * 0.5, e.r * 1.2, Math.PI * 1.15, Math.PI * 1.85); else g.arc(e.x + ox, e.y + oy - e.r * 0.5, e.r * 1.2, Math.PI * 0.15, Math.PI * 0.85);
      g.strokePath();
    }
    if (a.mouth) {
      g.lineStyle(2, 0x2b2118, a.mouth.light ? 0.4 : 0.6); g.beginPath();
      const wide = mood === 'happy' ? 1.5 : 1;
      g.arc(a.mouth.x + ox, a.mouth.y + oy, a.mouth.r * wide, Math.PI * 0.15, Math.PI * 0.85); g.strokePath();
      if (a.tongue && mood === 'happy') { g.fillStyle(0xf28aa0, 1); g.fillEllipse(a.mouth.x + ox + 2, a.mouth.y + oy + a.mouth.r * 1.3, 8, 10); }
    }
    const tl = a.tail;
    if (tl) {
      const body = a.parts.find((p) => p.k === 'body');
      const col = body ? body.c : 0xffffff;
      g.lineStyle(5, col, 1);
      if (tl.type === 'curl') { g.beginPath(); g.arc(tl.x + ox - 8, tl.y + oy - 6, 9, 0.2, Math.PI * 1.6 + Math.sin(t / 300) * 0.3); g.strokePath(); g.lineStyle(1.5, 0x2b2118, 0.3); g.beginPath(); g.arc(tl.x + ox - 8, tl.y + oy - 6, 11, 0.2, Math.PI * 1.6); g.strokePath(); }
      else if (tl.type === 'stub') { g.fillStyle(col, 1); g.fillEllipse(tl.x + ox, tl.y + oy, 14, 20 + Math.sin(t / 250) * 2); }
      else if (tl.type === 'tuft') { const sw = Math.sin(t / 500) * 10; g.lineStyle(4, col, 1); g.lineBetween(tl.x + ox, tl.y + oy, tl.x + ox - 10 + sw, tl.y + oy + 60); g.fillStyle(0x2b2b2e, 1); g.fillEllipse(tl.x + ox - 10 + sw, tl.y + oy + 66, 14, 20); }
      else if (tl.type === 'wag') { const ang = -1.1 + Math.sin(t / 110) * 0.45; g.lineStyle(8, col, 1); g.lineBetween(tl.x + ox, tl.y + oy, tl.x + ox + Math.cos(ang) * 44, tl.y + oy + Math.sin(ang) * 44); }
      else if (tl.type === 'hair') { const sw = Math.sin(t / 600) * 8; g.fillStyle(0x4a2a16, 1); g.fillPoints([{ x: tl.x + ox + 8, y: tl.y + oy - 10 }, { x: tl.x + ox - 14 + sw, y: tl.y + oy + 40 }, { x: tl.x + ox - 2 + sw, y: tl.y + oy + 70 }, { x: tl.x + ox + 14 + sw, y: tl.y + oy + 44 }, { x: tl.x + ox + 16, y: tl.y + oy }], true); }
    }
  }

  // ---------- Menu / barn ----------
  class Menu extends Phaser.Scene {
    constructor() { super('menu'); }
    create() {
      window.CG.gameplayStop();
      const W = this.scale.width, H = this.scale.height;
      drawBackdrop(this, H - 70);
      const ty = Math.min(60, H * 0.1);
      this.add.text(W / 2, ty, 'SPLASHBARN', { fontFamily: FONT, fontSize: Math.min(54, W / 9) + 'px', fontStyle: '900', color: '#2b2118', letterSpacing: 4 }).setOrigin(0.5).setDepth(5);
      this.add.text(W / 2, ty + 38, 'Hose the mud off the farm’s filthiest friends.', { fontFamily: FONT, fontSize: '16px', color: INK }).setOrigin(0.5).setAlpha(0.85).setDepth(5);
      this.add.text(W / 2, ty + 62, '★ ' + Save.totalStars(), { fontFamily: FONT, fontSize: '18px', fontStyle: '700', color: '#c97a1a' }).setOrigin(0.5).setDepth(5);
      muteButton(this);

      const cols = W > H ? 8 : 4, size = Math.min(78, (W - 40) / cols - 8), gap = 8;
      const total = Math.max(16, Math.ceil(Save.data.unlocked / 8) * 8 + 8);
      const rows = Math.ceil(total / cols);
      const gridW = cols * (size + gap) - gap, top = ty + 96;
      const container = this.add.container(0, 0).setDepth(5);
      for (let i = 0; i < total; i++) {
        const lvl = i + 1, c = i % cols, r = Math.floor(i / cols);
        const x = (W - gridW) / 2 + c * (size + gap) + size / 2, y = top + r * (size + gap) + size / 2;
        const unlocked = lvl <= Save.data.unlocked;
        const animal = L.ANIMALS[(lvl - 1) % L.ANIMALS.length];
        const g = this.add.graphics();
        g.fillStyle(0x000000, 0.1); g.fillRoundedRect(x - size / 2, y - size / 2 + 3, size, size, 14);
        g.fillStyle(unlocked ? 0xfff8ea : 0xd9d2c4, 1); g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 14);
        if (lvl === Save.data.unlocked) { g.lineStyle(3, 0xff8a5c, 1); g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 14); }
        const t = this.add.text(x, y - size * 0.22, String(lvl), { fontFamily: FONT, fontSize: Math.round(size * 0.34) + 'px', fontStyle: '800', color: unlocked ? INK : '#9a9284' }).setOrigin(0.5);
        const n = this.add.text(x, y + size * 0.06, unlocked ? animal.name : '?', { fontFamily: FONT, fontSize: Math.round(size * 0.17) + 'px', color: unlocked ? '#6b5a48' : '#9a9284' }).setOrigin(0.5);
        container.add([g, t, n]);
        if (unlocked) {
          const s = Save.stars(lvl);
          container.add(this.add.text(x, y + size * 0.3, '★'.repeat(s) + '☆'.repeat(3 - s), { fontSize: Math.round(size * 0.2) + 'px', color: s ? '#e0a020' : '#b8b0a0' }).setOrigin(0.5));
          const z = this.add.zone(x, y, size, size).setInteractive({ useHandCursor: true });
          z.on('pointerdown', () => { window.Sfx.click(); this.scene.start('play', { level: lvl }); });
          container.add(z);
        }
      }
      const gridH = rows * (size + gap), maxScroll = Math.max(0, top + gridH + 90 - H);
      let scroll = 0; const apply = () => { container.y = -scroll; };
      this.input.on('wheel', (p, objs, dx, dy) => { scroll = clamp(scroll + dy * 0.5, 0, maxScroll); apply(); });
      let dragY = null;
      this.input.on('pointerdown', (p) => { dragY = p.y; });
      this.input.on('pointermove', (p) => { if (dragY !== null && p.isDown && maxScroll > 0) { scroll = clamp(scroll - (p.y - dragY), 0, maxScroll); dragY = p.y; apply(); } });
      this.input.on('pointerup', () => { dragY = null; });
      const nextAnimal = L.ANIMALS[(Save.data.unlocked - 1) % L.ANIMALS.length];
      roundedButton(this, W / 2, H - 42, Math.min(300, W - 40), 54, `WASH THE ${nextAnimal.name.toUpperCase()}`, () => this.scene.start('play', { level: Save.data.unlocked })).setDepth(40);
      this.scale.on('resize', () => this.scene.restart());
    }
  }

  // ---------- Play ----------
  class Play extends Phaser.Scene {
    constructor() { super('play'); }
    init(data) { this.levelNo = data.level || 1; this.fresh = !!data.fresh; this.keep = data.keep || null; }

    create() {
      this.layout();
      drawBackdrop(this, this.groundY);
      this.buildLevel();
      this.buildAnimal();
      this.puddleG = this.add.graphics().setDepth(2);
      this.waterG = this.add.graphics().setDepth(10);
      this.nozzleG = this.add.graphics().setDepth(11);
      this.hintG = this.add.graphics().setDepth(12);
      this.drops = []; this.wetFx = []; this.sparkles = [];
      this.puddle = 0; this.hitCount = 0; this.groundCount = 0; this.hitRate = 0; this.groundRate = 0;
      this.wet = 0; this.shakeT = -1; this.squealCD = 0; this.gruntCD = 1; this.blinkT = 2; this.blink = 1; this.squint = 0; this.flinch = 0;
      this.lastMudHit = 0; this.boostUntil = 0; this.overlayOpen = false; this.spraying = false; this.aim = null;
      this.buildHud();
      this.input.on('pointerdown', this.onDown, this);
      this.input.on('pointermove', this.onMove, this);
      this.input.on('pointerup', this.onUp, this);
      if (this.input.keyboard) {
        this.input.keyboard.on('keydown-R', () => this.restartLevel());
        this.input.keyboard.on('keydown-M', () => { const m = window.Sfx.toggle(); this.muteBtn.setText(m ? '🔇' : '🔊'); });
        this.input.keyboard.on('keydown-SPACE', () => { if (!this.overlayOpen && this.state !== 'finish' && this.state !== 'done') { const p = this.input.activePointer; this.aim = { x: p.x, y: p.y }; this.startSpray(); } });
        this.input.keyboard.on('keyup-SPACE', () => { if (!this.input.activePointer.isDown) this.spraying = false; });
      }
      this.scale.on('resize', this.onResize, this);
      window.CG.context(this.levelNo);
      if (this.fresh) this.showTutorial();
    }

    onResize() {
      // Keep the mud and the clock across a rotation: the RenderTexture is repainted from the grid.
      this.scale.off('resize', this.onResize, this);
      this.scene.restart({ level: this.levelNo, keep: { lv: this.lv, playT: this.playT, state: this.state === 'play' ? 'play' : 'ready' } });
    }

    layout() {
      const W = this.scale.width, H = this.scale.height;
      const topPad = 86, bottomPad = Math.max(80, H * 0.14), pad = 12;
      const s = Math.min((W - pad * 2) / L.W, (H - topPad - bottomPad) / L.H);
      this.sc = s;
      this.ox = (W - L.W * s) / 2; this.oy = topPad + (H - topPad - bottomPad - L.H * s) / 2;
      this.groundY = this.oy + L.GROUND * s;
      this.nozzle = { x: Math.max(44, this.ox + 10 * s), y: H - 34 };
    }
    // screen <-> body coordinates through the animal container (which breathes, shakes and paces)
    toBody(sx, sy) {
      const c = this.cont, dx = sx - c.x, dy = sy - c.y, cs = Math.cos(-c.rotation), sn = Math.sin(-c.rotation);
      return { x: (dx * cs - dy * sn) / c.scaleX + 200, y: (dx * sn + dy * cs) / c.scaleY + L.GROUND };
    }
    toScreen(bx, by) {
      const c = this.cont, lx = (bx - 200) * c.scaleX, ly = (by - L.GROUND) * c.scaleY, cs = Math.cos(c.rotation), sn = Math.sin(c.rotation);
      return { x: c.x + lx * cs - ly * sn, y: c.y + lx * sn + ly * cs };
    }

    buildLevel() {
      if (this.keep && this.keep.lv && this.keep.lv.level === this.levelNo) { this.lv = this.keep.lv; this.playT = this.keep.playT; this.state = this.keep.state; }
      else { this.lv = L.build(this.levelNo); this.playT = 0; this.state = 'ready'; }
      this.animal = this.lv.animal;
      this.clean = L.status(this.lv).clean;
    }

    buildAnimal() {
      const s = this.sc, ox = -200, oy = -L.GROUND;
      // shadow on the ground
      const sh = this.add.graphics().setDepth(1); sh.fillStyle(0x3a5a2a, 0.22); sh.fillEllipse(this.ox + 200 * s, this.groundY + 4 * s, 240 * s, 26 * s);
      this.cont = this.add.container(this.ox + 200 * s, this.groundY).setDepth(3).setScale(s);
      this.bodyG = this.add.graphics(); drawAnimal(this.bodyG, this.animal, ox, oy);
      // mud layer: 2 px per body unit
      this.rt = this.add.renderTexture(ox, oy, L.W * 2, L.H * 2).setOrigin(0, 0).setScale(0.5);
      this.faceG = this.add.graphics();
      this.wetG = this.add.graphics();
      this.cont.add([this.bodyG, this.rt, this.wetG, this.faceG]);
      // silhouette mask so mud never shows outside the animal
      this.maskG = this.make.graphics({ add: false });
      this.maskG.fillStyle(0xffffff, 1);
      for (const p of this.animal.parts) { if (p.mud === false) continue; this.maskG.save(); this.maskG.translateCanvas(p.x + ox, p.y + oy); if (p.rot) this.maskG.rotateCanvas(p.rot); this.maskG.fillEllipse(0, 0, p.rx * 2, p.ry * 2); this.maskG.restore(); }
      // WebGL only: under the Canvas renderer a geometry mask on a container child hides the layer entirely (Phaser 3.90),
      // and since mud cells are generated only inside the silhouette the unmasked overflow is at most a few pixels.
      if (this.game.renderer.type === Phaser.WEBGL && Q.get('nomask') !== '1') this.rt.setMask(this.maskG.createGeometryMask());
      // soft brush for erasing
      if (!this.textures.exists('brush')) {
        const ct = this.textures.createCanvas('brush', 64, 64); const c = ct.context;
        const grd = c.createRadialGradient(32, 32, 2, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = grd; c.fillRect(0, 0, 64, 64); ct.refresh();
      }
      this.brush = this.make.image({ key: 'brush', add: false }).setOrigin(0.5);
      this.paintMud();
    }

    // Paint the mud grid into the RenderTexture: thin mud is light and translucent, thick mud dark, dried mud pale with cracks.
    paintMud() {
      const lv = this.lv, mg = this.make.graphics({ add: false });
      const cells = [];
      for (let j = 0; j < L.ROWS; j++) for (let i = 0; i < L.COLS; i++) { const m = lv.mud[j * L.COLS + i]; if (m > 0) cells.push({ i, j, m }); }
      cells.sort((a, b) => a.m - b.m);
      for (const c of cells) {
        const x = (c.i * L.CELL + L.CELL / 2) * 2, y = (c.j * L.CELL + L.CELL / 2) * 2;
        const n = L.vnoise(c.i * 0.7, c.j * 0.7, lv.seed + 9);
        const r = L.CELL * 2 * 0.8 * (0.85 + 0.45 * n);
        const dry = c.m > 1.35;
        const col = dry ? mix(0x9c8260, 0x6b5238, n) : mix(0x8a6a45, 0x3d2a1a, clamp(c.m / 1.4, 0, 1));
        mg.fillStyle(col, clamp(0.55 + c.m * 0.6, 0, 1));
        mg.fillCircle(x + (n - 0.5) * 4, y + (n - 0.5) * 4, r);
        if (dry && n > 0.55) { mg.lineStyle(1.5, 0x2b1a10, 0.5); mg.lineBetween(x - r * 0.6, y + (n - 0.5) * r, x + r * 0.6, y - (n - 0.5) * r); }
      }
      this.rt.clear(); this.rt.draw(mg); mg.destroy();
      this.rt.setAlpha(1);
    }

    buildHud() {
      const W = this.scale.width;
      const style = { fontFamily: FONT, fontSize: '18px', fontStyle: '800', color: INK };
      this.add.text(14, 12, '‹ Barn', style).setDepth(50).setInteractive({ useHandCursor: true }).on('pointerdown', (p, lx, ly, ev) => { ev && ev.stopPropagation && ev.stopPropagation(); window.Sfx.click(); this.scene.start('menu'); });
      this.add.text(W / 2, 12, `LEVEL ${this.levelNo} · ${this.animal.name.toUpperCase()}`, style).setOrigin(0.5, 0).setDepth(50);
      this.muteBtn = muteButton(this);
      this.boostBtn = this.add.text(W - 14, 44, '⚡ boost', { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: '#c97a1a' }).setOrigin(1, 0).setDepth(50).setInteractive({ useHandCursor: true });
      this.boostBtn.on('pointerdown', (p, lx, ly, ev) => { ev && ev.stopPropagation && ev.stopPropagation(); this.offerBoost(); });
      this.barG = this.add.graphics().setDepth(50);
      this.barW = Math.min(220, W - 160);
      this.pctText = this.add.text(W / 2, 48, '', { fontFamily: FONT, fontSize: '13px', fontStyle: '800', color: '#ffffff' }).setOrigin(0.5).setDepth(51);
      // narrow (portrait) screens: the clock goes under the bar instead of beside it, clear of the boost button
      this.timeText = W < 620
        ? this.add.text(W / 2, 70, '', { fontFamily: FONT, fontSize: '14px', fontStyle: '700', color: INK }).setOrigin(0.5, 0.5).setDepth(51)
        : this.add.text(W / 2 + this.barW / 2 + 10, 48, '', { fontFamily: FONT, fontSize: '15px', fontStyle: '700', color: INK }).setOrigin(0, 0.5).setDepth(51);
      this.updateHud();
    }
    updateHud() {
      const W = this.scale.width, g = this.barG, w = this.barW, x = W / 2 - w / 2, y = 38;
      g.clear();
      g.fillStyle(0x000000, 0.12); g.fillRoundedRect(x, y + 2, w, 20, 10);
      g.fillStyle(0x6b5238, 1); g.fillRoundedRect(x, y, w, 20, 10);
      const u = clamp(this.clean, 0, 1);
      if (u > 0.02) { g.fillStyle(mix(0xb98b5e, 0x5ad0a4, u), 1); g.fillRoundedRect(x, y, Math.max(20, w * u), 20, 10); }
      g.lineStyle(2, 0xffffff, 0.5); g.strokeRoundedRect(x, y, w, 20, 10);
      this.pctText.setText(`${Math.floor(u * 100)}% clean`);
      this.timeText.setText(this.playT.toFixed(1) + 's');
    }

    showTutorial() {
      const W = this.scale.width;
      this.tutorialText = this.add.text(W / 2, this.groundY + 28, 'Hold anywhere to spray. Hose off every speck of mud!', { fontFamily: FONT, fontSize: '16px', fontStyle: '700', color: INK, align: 'center', wordWrap: { width: W - 40 } }).setOrigin(0.5).setDepth(50);
    }

    // ----- input -----
    onDown(p) { if (this.overlayOpen || this.state === 'finish' || this.state === 'done') return; this.aim = { x: p.x, y: p.y }; this.startSpray(); }
    onMove(p) { if (this.aim && (p.isDown || this.spraying)) { this.aim.x = p.x; this.aim.y = p.y; } }
    onUp() { this.spraying = false; }
    startSpray() {
      if (this.state === 'ready') { this.state = 'play'; window.CG.gameplayStart(); }
      if (!this.spraying) { this.spraying = true; window.Sfx.psst(); }
      if (this.tutorialText) { this.tutorialText.destroy(); this.tutorialText = null; }
    }

    // ----- boost: rewarded ad gives a wide nozzle for 8 seconds; the level never depends on it -----
    async offerBoost() {
      if (this.overlayOpen || this.state !== 'play' && this.state !== 'ready' || this.time.now < this.boostUntil) return;
      const grant = () => { this.boostUntil = this.time.now + 8000; window.Sfx.win(); };
      if (!window.CG.ready) { grant(); return; }
      this.overlayOpen = true; this.spraying = false;
      const ok = await window.CG.rewarded(() => { window.Sfx.duck(true); this.scene.pause(); }, () => { window.Sfx.duck(false); this.scene.resume(); });
      this.overlayOpen = false;
      if (ok) grant();
    }

    // ----- simulation -----
    update(time, delta) {
      const dt = Math.min(0.05, delta / 1000);
      const s = this.sc, boost = time < this.boostUntil;
      if (BOT && this.state !== 'finish' && this.state !== 'done' && !this.overlayOpen) {
        // Like a person: pick the muddiest spot and hold the hose on it until it is clean, then move on.
        if (!this.botTarget || L.mudAt(this.lv, this.botTarget.x, this.botTarget.y) <= 0) this.botTarget = L.muddiest(this.lv);
        const m = this.botTarget;
        if (m) { const sp = this.toScreen(m.x + Math.sin(time / 90) * 3, m.y); this.aim = sp; this.startSpray(); }
      }
      if (this.spraying && !BOT && !this.input.activePointer.isDown && !(this.input.keyboard && this.input.keyboard.checkDown(this.input.keyboard.addKey('SPACE')))) this.spraying = false;
      if (this.state === 'play') this.playT += dt;

      // animal motion: breathing, pacing (later levels), flinch, shake
      const c = this.cont;
      const pace = this.lv.fidget ? Math.sin(time / 1100) * 40 * this.lv.fidget * s : 0;
      c.x = this.ox + 200 * s + pace;
      c.scaleY = s * (1 + 0.012 * Math.sin(time / 420)); c.scaleX = s * (1 - 0.006 * Math.sin(time / 420));
      let rot = 0;
      if (this.shakeT >= 0) {
        this.shakeT += dt; const k = this.shakeT / 0.9;
        if (k >= 1) this.shakeT = -1; else { rot += Math.sin(this.shakeT * 42) * 0.07 * (1 - k); if (this.shakeT < 0.5 && Math.random() < 0.7) this.flingDrop(); }
      }
      if (this.flinch > 0) { this.flinch -= dt; rot -= 0.05 * clamp(this.flinch / 0.4, 0, 1); }
      c.rotation = rot;
      this.maskG.setPosition(c.x, c.y).setRotation(c.rotation).setScale(c.scaleX, c.scaleY);

      // face
      this.blinkT -= dt;
      if (this.blinkT < 0) { this.blinkT = 2 + Math.random() * 3; this.blink = 0; }
      this.blink = Math.min(1, this.blink + dt * 9);
      if (this.squint > 0) this.squint -= dt;
      const eyeOpen = Math.min(this.blink, this.squint > 0 ? 0.15 : 1);
      drawFace(this.faceG, this.animal, -200, -L.GROUND, time, eyeOpen, this.state === 'finish' || this.state === 'done' ? 'happy' : 'normal');

      // water: emitted per second, not per frame, so 30 Hz and 144 Hz screens get the same stream
      if (this.spraying && this.aim) {
        this.emitAcc = (this.emitAcc || 0) + (boost ? 480 : 360) * dt;
        const n = Math.floor(this.emitAcc); this.emitAcc -= n;
        if (n > 0) this.emitWater(Math.min(n, 40), boost);
      } else this.emitAcc = 0;
      this.hitCount = 0; this.groundCount = 0;
      this.stepDrops(dt, boost);
      this.hitRate = lerp(this.hitRate, this.hitCount / Math.max(dt, 0.001) / 240, 0.2);
      this.groundRate = lerp(this.groundRate, this.groundCount / Math.max(dt, 0.001) / 240, 0.2);
      window.Sfx.water(this.spraying, this.hitRate, this.groundRate);

      // reactions
      this.squealCD -= dt; this.gruntCD -= dt;
      if (this.hitRate > 0.15 && this.state === 'play') {
        this.wet += this.hitRate * dt * 0.07;   // a full-body shake roughly every 10 s of steady spraying
        if (this.aimOnHead && this.squealCD < 0) { window.Sfx.squeal(this.animal.voice); this.squealCD = 2.5 + Math.random() * 1.5; this.flinch = 0.4; this.squint = 0.5; }
        else if (this.gruntCD < 0) { window.Sfx.grunt(this.animal.voice); this.gruntCD = 2.5 + Math.random() * 2; }
        if (this.wet > 1 && this.shakeT < 0) { this.shakeT = 0; this.wet = 0; window.Sfx.shake(); }
      }

      // clean check (every 6th frame like a slow sensor; cheap anyway)
      if (this.state === 'play' && this.game.loop.frame % 6 === 0) {
        const st = L.status(this.lv); this.clean = st.clean; this.updateHud();
        if (st.done) this.finish();
      } else if (this.state === 'play' && this.game.loop.frame % 10 === 0) this.updateHud();

      this.draw(time, dt, boost);
    }

    // The hose is held in front of the animal, so water lands where you point: every drop flies a gravity arc to its
    // own jittered target point and splashes there. Only then do we ask whether that point is on the animal.
    emitWater(n, boost) {
      const s = this.sc, nz = this.nozzle, g = 1100 * s;
      const spread = (boost ? 34 : 20) * s;
      const dx0 = this.aim.x - nz.x, dy0 = this.aim.y - nz.y, dist0 = Math.max(1, Math.hypot(dx0, dy0));
      const speed = Math.max(700 * s, dist0 * 1.9), T0 = dist0 / speed;
      this.nozzleAngle = Math.atan2(dy0 - g * T0 / 2, dx0);
      if (this.drops.length > 900) return;
      const tipX = nz.x + Math.cos(this.nozzleAngle) * 26, tipY = nz.y + Math.sin(this.nozzleAngle) * 26;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * spread;
        const tx = this.aim.x + Math.cos(a) * rr, ty = this.aim.y + Math.sin(a) * rr * 0.7;
        const dx = tx - tipX, dy = ty - tipY, dist = Math.max(1, Math.hypot(dx, dy)), T = dist / speed;
        const vx = dx / T, vy = dy / T - g * T / 2;
        const lead = (i / n) * (1 / 60);   // spread one frame's drops along the jet so a slow frame still draws a continuous stream
        this.drops.push({ x: tipX + vx * lead, y: tipY + vy * lead, vx, vy, kind: 0, tx, ty, T, age: lead, r: (i % 2 ? 2.2 : 3.2) * Math.max(0.7, s) * (boost ? 1.3 : 1), life: 2 });
      }
    }
    flingDrop() {
      const m = L.muddiest(this.lv); const a = this.animal;
      for (let k = 0; k < 2; k++) {
        const p = a.parts[Math.floor(Math.random() * a.parts.length)];
        const ang = Math.random() * Math.PI * 2, b = { x: p.x + Math.cos(ang) * p.rx, y: p.y + Math.sin(ang) * p.ry };
        if (b.y > L.GROUND - 10) continue;
        const sp = this.toScreen(b.x, b.y), sc = this.sc;
        this.drops.push({ x: sp.x, y: sp.y, vx: Math.cos(ang) * 260 * sc, vy: Math.sin(ang) * 200 * sc - 120 * sc, kind: m && m.m > 0.5 && Math.random() < 0.4 ? 1 : 2, r: 2.5 * sc, life: 0.9 });
      }
    }
    stepDrops(dt, boost) {
      const s = this.sc, g = 1100 * s, groundY = this.groundY, W = this.scale.width, H = this.scale.height;
      const R = (boost ? 20 : 13), amt = boost ? 0.018 : 0.012;
      let headHits = 0, hits = 0;
      const head = this.animal.parts.find((p) => p.k === 'head');
      const cleared = (cx, cy) => { this.brush.setDisplaySize(L.CELL * 2 * 1.6, L.CELL * 2 * 1.6).setAlpha(1); this.rt.erase(this.brush, cx * 2, cy * 2); };
      const next = [];
      for (const d of this.drops) {
        d.life -= dt;
        if (d.life <= 0) continue;
        if (d.kind === 3) {                          // runoff sliding down the body
          d.vy += 300 * s * dt; d.x += d.vx * dt; d.y += d.vy * dt;
          const b = this.toBody(d.x, d.y);
          if (!L.inside(this.animal, b.x, b.y)) { d.kind = 2; d.life = 0.8; }
          next.push(d); continue;
        }
        let hitBody = null;
        if (d.kind === 0 && !d.landed) {
          d.age += dt;
          if (d.age >= d.T) {           // arrived: land exactly on the target point and test it
            d.landed = true; d.x = d.tx; d.y = d.ty;
            const b = this.toBody(d.x, d.y);
            if (L.inside(this.animal, b.x, b.y)) hitBody = b;
            else if (d.y < groundY) { d.vx *= 0.3; d.vy = Math.abs(d.vy) * 0.2; }   // missed: falls on
          } else { d.vy += g * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
        } else { d.vy += g * dt * (d.kind === 1 ? 0.8 : 1); d.x += d.vx * dt; d.y += d.vy * dt; }
        if (hitBody) {
          const b = hitBody;
          {
            hits++;
            if (head && L.inPart(head, b.x, b.y)) headHits++;
            const seen = L.wash(this.lv, b.x, b.y, R, amt, cleared);
            if (seen > 0) {
              this.lastMudHit = this.time.now;
              this.brush.setDisplaySize(R * 2 * 2.2, R * 2 * 2.2).setAlpha(clamp(amt * 0.6 / Math.max(seen, 0.05), 0.01, 0.5));
              this.rt.erase(this.brush, b.x * 2, b.y * 2);
              if (Math.random() < 0.3) next.push({ x: d.x, y: d.y, vx: (Math.random() - 0.5) * 40 * s, vy: 20 * s, kind: 1, r: 2.5 * s * (0.8 + Math.random() * 0.6), life: 1.2 });
            }
            this.wetFx.push({ x: b.x, y: b.y, t: 0 });
            for (let k = 0; k < 2; k++) next.push({ x: d.x, y: d.y, vx: -d.vx * 0.25 + (Math.random() - 0.5) * 240 * s, vy: -Math.abs(d.vy) * 0.3 - Math.random() * 160 * s, kind: 2, r: 1.8 * s, life: 0.35 + Math.random() * 0.2 });
            if (Math.random() < 0.18) next.push({ x: d.x, y: d.y, vx: (Math.random() - 0.5) * 30 * s, vy: 10 * s, kind: 3, r: 2 * s, life: 2.5 });
            continue;
          }
        }
        // The nozzle sits in the grass below the ground line, so the ground only catches drops that have been above it.
        if (d.y < groundY) d.up = true;
        if (d.up && d.y > groundY + 2 * s) {
          if (d.kind === 0) { this.groundCount++; this.puddle = Math.min(1, this.puddle + 0.0008); for (let k = 0; k < 2; k++) next.push({ x: d.x, y: groundY, vx: (Math.random() - 0.5) * 220 * s, vy: -Math.random() * 200 * s, kind: 2, r: 1.8 * s, life: 0.3 }); }
          else if (d.kind === 1) this.puddleMud = Math.min(1, (this.puddleMud || 0) + 0.01);
          continue;
        }
        if (d.x < -20 || d.x > W + 20 || d.y > H + 20) continue;
        next.push(d);
      }
      this.drops = next;
      this.hitCount += hits;
      this.aimOnHead = hits > 0 && headHits > hits * 0.5;
    }

    // ----- finish -----
    finish() {
      if (this.state !== 'play') return;
      this.state = 'finish'; this.spraying = false; this.drops = this.drops.filter((d) => d.kind !== 0);
      const t = this.playT, par = this.lv.par;
      const stars = t <= par ? 3 : t <= par * 1.5 ? 2 : 1;
      this.clean = 1; this.updateHud();
      Save.set(this.levelNo, stars, t);
      window.Sfx.chime();
      window.CG.gameplayStop();
      if (stars === 3) window.CG.happytime();
      window.CG.progress(Math.min(100, this.levelNo * 2.5));
      this.tweens.add({ targets: this.rt, alpha: 0, duration: 900, ease: 'Sine.easeIn' });
      for (let k = 0; k < 12; k++) {
        const p = this.animal.parts[Math.floor(Math.random() * this.animal.parts.length)];
        if (p.k === 'leg') continue;
        this.sparkles.push({ x: p.x + (Math.random() - 0.5) * p.rx * 1.6, y: p.y + (Math.random() - 0.5) * p.ry * 1.6, t: -0.3 - k * 0.15, d: 1 + Math.random() * 0.6 });
      }
      this.time.delayedCall(1000, () => this.sayThanks());
      this.time.delayedCall(2400, () => { this.state = 'done'; this.resultsOverlay(stars); });
    }
    sayThanks() {
      const head = this.animal.parts.find((p) => p.k === 'head');
      const sp = this.toScreen(head.x, head.y - head.ry - 10);
      const W = this.scale.width;
      const txt = this.add.text(0, 0, 'Thank you!', { fontFamily: FONT, fontSize: '22px', fontStyle: '800', color: INK }).setOrigin(0.5).setDepth(56);
      const bw = txt.width + 36, bh = 46, bx = clamp(sp.x, bw / 2 + 8, W - bw / 2 - 8), by = Math.max(100, sp.y - 40);
      const g = this.add.graphics().setDepth(55);
      g.fillStyle(0xffffff, 0.96); g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 18); g.fillTriangle(bx - 10, by + bh / 2 - 2, bx + 10, by + bh / 2 - 2, sp.x < bx ? bx - 24 : bx + 24, by + bh / 2 + 16);
      g.lineStyle(2, 0x2b2118, 0.25); g.strokeRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 18);
      txt.setPosition(bx, by);
      this.bubble = [g, txt];
      window.Sfx.thanks(this.animal.voice, this.animal.vowels);
      this.flinch = 0.6;   // a little nod
    }
    restartLevel() { if (this.overlayOpen) return; this.scene.restart({ level: this.levelNo }); }

    resultsOverlay(stars) {
      this.overlayOpen = true;
      const W = this.scale.width, H = this.scale.height;
      this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.35).setDepth(60).setInteractive();
      const cw = Math.min(360, W - 32), ch = 300, cy = Math.min(H / 2, H - ch / 2 - 10);
      const card = this.add.graphics().setDepth(61);
      card.fillStyle(0x000000, 0.15); card.fillRoundedRect(W / 2 - cw / 2, cy - ch / 2 + 6, cw, ch, 24);
      card.fillStyle(0xfff8ea, 1); card.fillRoundedRect(W / 2 - cw / 2, cy - ch / 2, cw, ch, 24);
      card.lineStyle(3, 0xff8a5c, 0.8); card.strokeRoundedRect(W / 2 - cw / 2, cy - ch / 2, cw, ch, 24);
      this.add.text(W / 2, cy - 112, stars === 3 ? 'SQUEAKY CLEAN!' : 'ALL CLEAN', { fontFamily: FONT, fontSize: '28px', fontStyle: '900', color: '#2b2118' }).setOrigin(0.5).setDepth(62);
      this.add.text(W / 2, cy - 72, '★'.repeat(stars) + '☆'.repeat(3 - stars), { fontSize: '36px', color: '#e0a020' }).setOrigin(0.5).setDepth(62);
      const best = Save.best(this.levelNo);
      this.add.text(W / 2, cy - 36, `${this.playT.toFixed(1)}s · par ${this.lv.par}s · best ${best.toFixed(1)}s`, { fontFamily: FONT, fontSize: '15px', color: '#6b5a48' }).setOrigin(0.5).setDepth(62);
      this.add.text(W / 2, cy - 8, '“' + this.animal.line + '”', { fontFamily: FONT, fontSize: '14px', fontStyle: 'italic', color: '#6b5a48', align: 'center', wordWrap: { width: cw - 40 } }).setOrigin(0.5).setDepth(62);
      const nextAnimal = L.ANIMALS[this.levelNo % L.ANIMALS.length];
      roundedButton(this, W / 2, cy + 52, cw - 60, 50, `NEXT: ${nextAnimal.name.toUpperCase()}`, async () => {
        if (this.levelNo % 3 === 0) {   // midgame ad between levels only, never during play
          await window.CG.midgame(() => { window.Sfx.duck(true); }, () => { window.Sfx.duck(false); });
        }
        this.scene.restart({ level: this.levelNo + 1 });
      }).setDepth(63);
      roundedButton(this, W / 2, cy + 108, cw - 60, 42, stars < 3 ? 'WASH AGAIN FOR 3 STARS' : 'WASH AGAIN', () => this.scene.restart({ level: this.levelNo }), { color: 0xd9d2c4, textColor: INK, size: 16 }).setDepth(63);
    }

    // ----- drawing -----
    draw(time, dt, boost) {
      const s = this.sc, g = this.waterG; g.clear();
      // puddle at the feet
      const pg = this.puddleG; pg.clear();
      if (this.puddle > 0) {
        const pw = (60 + 170 * this.puddle) * s, c = this.cont;
        pg.fillStyle(mix(0x9fd8f0, 0x7a6248, (this.puddleMud || 0) * 0.6), 0.75); pg.fillEllipse(c.x + 10 * s, this.groundY + 6 * s, pw, pw * 0.16);
        pg.fillStyle(0xffffff, 0.35); pg.fillEllipse(c.x - pw * 0.2, this.groundY + 4 * s, pw * 0.3, pw * 0.04);
      }
      // drops
      for (const d of this.drops) {
        if (d.kind === 0) { g.lineStyle(d.r * 2, 0x9fe3ff, 0.9); g.lineBetween(d.x, d.y, d.x - d.vx * 0.014, d.y - d.vy * 0.014); g.fillStyle(0xffffff, 0.8); g.fillCircle(d.x, d.y, d.r * 0.8); }
        else if (d.kind === 1) { g.fillStyle(0x4a3524, clamp(d.life, 0, 1)); g.fillCircle(d.x, d.y, d.r); }
        else if (d.kind === 2) { g.fillStyle(0xdff6ff, clamp(d.life * 2.5, 0, 0.9)); g.fillCircle(d.x, d.y, d.r); }
        else { g.fillStyle(0xbfefff, 0.7); g.fillCircle(d.x, d.y, d.r); }
      }
      // wet sheen on the body, and sparkles once clean
      const wg = this.wetG; wg.clear();
      this.wetFx = this.wetFx.filter((w) => (w.t += dt) < 0.5);
      for (const w of this.wetFx) { wg.fillStyle(0xcff4ff, 0.3 * (1 - w.t / 0.5)); wg.fillCircle(w.x - 200, w.y - L.GROUND, 12 + w.t * 20); }
      for (const sp of this.sparkles) {
        sp.t += dt; if (sp.t < 0) continue;
        const k = (sp.t % sp.d) / sp.d, a = Math.sin(k * Math.PI), r = 6 + 6 * a;
        wg.fillStyle(0xffffff, a * 0.95);
        wg.fillPoints([{ x: sp.x - 200, y: sp.y - L.GROUND - r }, { x: sp.x - 200 + r * 0.25, y: sp.y - L.GROUND - r * 0.25 }, { x: sp.x - 200 + r, y: sp.y - L.GROUND }, { x: sp.x - 200 + r * 0.25, y: sp.y - L.GROUND + r * 0.25 }, { x: sp.x - 200, y: sp.y - L.GROUND + r }, { x: sp.x - 200 - r * 0.25, y: sp.y - L.GROUND + r * 0.25 }, { x: sp.x - 200 - r, y: sp.y - L.GROUND }, { x: sp.x - 200 - r * 0.25, y: sp.y - L.GROUND - r * 0.25 }], true);
      }
      // hints: tap ring before the first spray, and a pointer to the last specks
      const hg = this.hintG; hg.clear();
      if (this.state === 'ready' && !BOT) {
        const c = this.toScreen(200, 170), k = (time % 1800) / 1800;
        hg.lineStyle(3, 0xffffff, 0.9 * (1 - k)); hg.strokeCircle(c.x, c.y, 20 + 50 * k * s);
      } else if (this.state === 'play' && this.clean > 0.88 && this.time.now - this.lastMudHit > 2500) {
        const m = L.muddiest(this.lv);
        if (m) { const c = this.toScreen(m.x, m.y), k = (time % 1200) / 1200; hg.lineStyle(3, 0xff8a5c, 0.9 * (1 - k)); hg.strokeCircle(c.x, c.y, 10 + 30 * k * s); }
      }
      this.drawNozzle(time, boost);
    }
    drawNozzle(time, boost) {
      const g = this.nozzleG, nz = this.nozzle, s = clamp(this.sc, 0.7, 1.3), H = this.scale.height;
      g.clear();
      let ang;
      if (this.spraying && this.nozzleAngle !== undefined) ang = this.nozzleAngle;
      else { const t = this.aim || this.toScreen(200, 170); ang = Math.atan2(t.y - nz.y, t.x - nz.x) - 0.3; }
      // hose from below the screen
      g.lineStyle(14 * s, 0x2f7a46, 1); g.beginPath(); g.moveTo(nz.x - 40 * s, H + 20); g.lineTo(nz.x - 30 * s, nz.y + 30 * s); g.lineTo(nz.x, nz.y + 6 * s); g.strokePath();
      g.lineStyle(9 * s, 0x4caf6a, 1); g.beginPath(); g.moveTo(nz.x - 40 * s, H + 20); g.lineTo(nz.x - 30 * s, nz.y + 30 * s); g.lineTo(nz.x, nz.y + 6 * s); g.strokePath();
      g.save(); g.translateCanvas(nz.x, nz.y); g.rotateCanvas(ang);
      g.fillStyle(0x3b4a5a, 1); g.fillRoundedRect(-14 * s, -8 * s, 36 * s, 16 * s, 5 * s);
      g.fillStyle(boost ? 0xff8a5c : 0x6b7f93, 1); g.fillRoundedRect(18 * s, -10 * s, 12 * s, 20 * s, 3 * s);
      g.fillStyle(0x2f7a46, 1); g.fillRoundedRect(-14 * s, 4 * s, 14 * s, 26 * s, 4 * s);
      g.fillStyle(0xffd166, 1); g.fillRoundedRect(2 * s, 6 * s, 6 * s, 14 * s, 2 * s);
      if (this.spraying) { g.fillStyle(0xffffff, 0.6); g.fillCircle(30 * s, 0, 7 * s); }
      g.restore();
      if (boost) { const left = Math.max(0, (this.boostUntil - this.time.now) / 1000); this.boostBtn.setText(`⚡ ${left.toFixed(1)}s`); } else if (this.boostBtn.text !== '⚡ boost') this.boostBtn.setText('⚡ boost');
    }
  }

  const config = {
    type: Q.get('canvas') === '1' ? Phaser.CANVAS : Phaser.AUTO,   // ?canvas=1 forces the Canvas renderer for testing
    parent: 'game',
    backgroundColor: 0xcfe6f3,
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH, width: '100%', height: '100%' },
    render: { antialias: true, roundPixels: false },
    scene: [Boot, Menu, Play],
  };
  window.addEventListener('load', () => { window.splashbarn = new Phaser.Game(config); });
})();
