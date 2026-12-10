/**
 * SFX — shared Web Audio API sound engine for all ExploreMe games
 * Usage: SFX.tap() / SFX.score() / SFX.fail() / SFX.win() / SFX.pop() / SFX.bump()
 *        SFX.popup('+10', x, y)   — floating score text at screen position
 *        SFX.padTone('red')       — Simon Says per-colour tones
 */
window.SFX = (() => {
  /* ── Audio context (lazy init, must resume after first user gesture) ── */
  let _ctx = null;
  function ctx() {
    if (!_ctx) {
      try { _ctx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { return null; }
    }
    if (_ctx.state === 'suspended') _ctx.resume();
    return _ctx;
  }
  // Resume on first touch/click anywhere (iOS policy)
  const resume = () => { ctx(); document.removeEventListener('pointerdown', resume); };
  document.addEventListener('pointerdown', resume);

  /* ── Core tone generator ── */
  function tone(freq, dur, type = 'sine', vol = 0.22, bend = null) {
    const c = ctx(); if (!c) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.connect(gain); gain.connect(c.destination);
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (bend) osc.frequency.exponentialRampToValueAtTime(bend, c.currentTime + dur);
      gain.gain.setValueAtTime(vol, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      osc.start(c.currentTime);
      osc.stop(c.currentTime + dur + 0.01);
    } catch (e) {}
  }

  function seq(notes) { // [{f,d,t,type,vol}]
    notes.forEach(({ f, d, t = 0, type, vol }) => setTimeout(() => tone(f, d, type, vol), t * 1000));
  }

  /* ── Vibration ── */
  function vibe(pat) {
    try { navigator.vibrate?.(pat); } catch (e) {}
  }

  /* ── Score popup CSS (injected once) ── */
  const popStyle = document.createElement('style');
  popStyle.textContent = `
    .sfx-pop {
      position: fixed;
      font-size: 20px;
      font-weight: 900;
      pointer-events: none;
      z-index: 99999;
      transform-origin: center bottom;
      animation: _sfxfly .72s cubic-bezier(.22,.68,0,1.2) forwards;
      text-shadow: 0 2px 8px rgba(0,0,0,.55);
      letter-spacing: -.02em;
      white-space: nowrap;
    }
    @keyframes _sfxfly {
      0%   { transform: translateY(0)    scale(.8);  opacity: 1; }
      30%  { transform: translateY(-18px) scale(1.15); opacity: 1; }
      100% { transform: translateY(-54px) scale(.9);  opacity: 0; }
    }
    .sfx-combo {
      font-size: 26px;
      animation-duration: .9s;
      letter-spacing: .04em;
    }
  `;
  (document.head || document.documentElement).appendChild(popStyle);

  /* ── Public API ── */
  return {
    /** Short UI tap */
    tap() {
      tone(520, 0.045, 'square', 0.1);
      vibe(6);
    },

    /** Score gained — optional popup at (x, y) screen px */
    score(text = '+10', x, y) {
      tone(880, 0.07, 'sine', 0.18);
      setTimeout(() => tone(1108, 0.09, 'sine', 0.15), 65);
      vibe(12);
      if (x != null) this.popup(text, x, y, '#fde047');
    },

    /** Combo pop */
    combo(text = 'COMBO!', x, y) {
      seq([
        { f: 880, d: 0.08 },
        { f: 1108, d: 0.08, t: 0.07 },
        { f: 1320, d: 0.12, t: 0.14 },
      ]);
      vibe([15, 20, 15]);
      if (x != null) this.popup(text, x, y, '#f59e0b', true);
    },

    /** Fail / game over */
    fail() {
      seq([
        { f: 320, d: 0.14, type: 'sawtooth', vol: 0.22 },
        { f: 240, d: 0.18, type: 'sawtooth', vol: 0.18, t: 0.12 },
        { f: 160, d: 0.28, type: 'sawtooth', vol: 0.14, t: 0.26 },
      ]);
      vibe([40, 30, 80]);
    },

    /** Win / level complete */
    win() {
      seq([
        { f: 523, d: 0.14 },
        { f: 659, d: 0.14, t: 0.12 },
        { f: 784, d: 0.14, t: 0.24 },
        { f: 1047, d: 0.28, t: 0.36 },
      ]);
      vibe([40, 40, 40, 40, 160]);
    },

    /** Level up (shorter than win) */
    levelUp() {
      seq([
        { f: 440, d: 0.1 },
        { f: 550, d: 0.1, t: 0.08 },
        { f: 660, d: 0.1, t: 0.16 },
        { f: 880, d: 0.18, t: 0.24 },
      ]);
      vibe([25, 20, 50]);
    },

    /** Pop — bubble burst, mole, match, brick */
    pop() {
      tone(1200, 0.055, 'sine', 0.16, 600);
      vibe(9);
    },

    /** Bump — ball/paddle hit, token drop */
    bump() {
      tone(180, 0.07, 'triangle', 0.2, 120);
      vibe(8);
    },

    /** Jump — dino, flappy bird */
    jump() {
      tone(440, 0.08, 'sine', 0.14, 660);
      vibe(8);
    },

    /** Shoot — space invaders, bubble shooter */
    shoot() {
      tone(800, 0.04, 'square', 0.1, 300);
      vibe(7);
    },

    /** Simon Says per-pad tones (held for duration) */
    padTone(pad, dur = 0.42) {
      const freqs = { red: 220, green: 277, blue: 330, yellow: 415 };
      tone(freqs[pad] || 440, dur, 'sine', 0.26);
    },

    /** Flip — card, tile reveal */
    flip() {
      tone(660, 0.06, 'sine', 0.13);
      vibe(7);
    },

    /** Floating score text popup
     *  x, y — fixed pixel position on screen (pass event coords or element rect)
     *  isCombo — larger style
     */
    popup(text, x, y, color = '#fde047', isCombo = false) {
      const d = document.createElement('div');
      d.className = 'sfx-pop' + (isCombo ? ' sfx-combo' : '');
      d.style.cssText = `left:${x}px;top:${y}px;color:${color};`;
      d.textContent = text;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 730);
    },

    /** Helper: popup centred above an element */
    popupEl(text, el, color) {
      if (!el) return;
      const r = el.getBoundingClientRect();
      this.popup(text, r.left + r.width / 2 - 20, r.top - 10, color);
    },
  };
})();

;(function(){function post(r){try{if(window.parent!==window)window.parent.postMessage({source:'halfpenny',type:'round-end',result:r},'*')}catch(e){}}
if(window.SFX){var f=SFX.fail,w=SFX.win;SFX.fail=function(){post('fail');return f.apply(this,arguments)};SFX.win=function(){post('win');return w.apply(this,arguments)}}
if(window.CG&&CG.midgame){var m=CG.midgame;CG.midgame=function(){post('level');return m.apply(this,arguments)}}})();
