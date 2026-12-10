// Synthesized sound: no audio files to download. Respects the portal's muteAudio setting and the player's own toggle.
window.Sfx = (function () {
  let ctx = null;
  let master = null;
  let userMuted = false;
  const KEY = 'ricochex.muted';
  try { userMuted = localStorage.getItem(KEY) === '1'; } catch (e) { /* storage may be unavailable */ }

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = effectiveGain();
    master.connect(ctx.destination);
  }
  function effectiveGain() { return (userMuted || (window.CG && window.CG.settings.muteAudio)) ? 0 : 0.5; }
  function apply() { if (master && ctx) master.gain.setTargetAtTime(effectiveGain(), ctx.currentTime, 0.02); }
  function resume() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); }

  // iOS can suspend the context; resume inside user gestures (CrazyGames requirement).
  ['touchend', 'pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, resume, { passive: true }));
  if (window.CG) window.CG.onSettings(apply);

  function tone(freq, dur, type, vol, slide) {
    ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol) {
    ensure(); if (!ctx) return;
    const n = ctx.sampleRate * dur; const buf = ctx.createBuffer(1, n, ctx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain(); g.gain.value = vol || 0.2;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 800;
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }

  return {
    get muted() { return userMuted; },
    toggle() { userMuted = !userMuted; try { localStorage.setItem(KEY, userMuted ? '1' : '0'); } catch (e) {} apply(); return userMuted; },
    /** External mute while an ad plays (portal rule), separate from the player's toggle. */
    duck(on) { if (master && ctx) master.gain.setTargetAtTime(on ? 0 : effectiveGain(), ctx.currentTime, 0.02); },
    bounce(speed) { tone(220 + Math.min(400, speed * 0.6), 0.07, 'triangle', 0.25, 0.7); },
    gem(n) { tone(523 * Math.pow(1.0595, (n % 8) * 2), 0.16, 'sine', 0.3); tone(1046 * Math.pow(1.0595, (n % 8) * 2), 0.12, 'sine', 0.12); },
    shot() { noise(0.08, 0.15); tone(180, 0.12, 'square', 0.12, 2.0); },
    win() { [0, 4, 7, 12].forEach((s, i) => setTimeout(() => tone(440 * Math.pow(1.0595, s), 0.25, 'triangle', 0.3), i * 90)); },
    fail() { tone(200, 0.3, 'sawtooth', 0.2, 0.5); },
    click() { tone(900, 0.04, 'square', 0.08); },
  };
})();
