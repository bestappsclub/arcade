// Synthesized sound: no audio files. Water is three looping noise beds whose gains follow what is happening
// (hose hiss, water on the animal, water on the ground); voices are a sawtooth through vowel formants.
// Respects the portal's muteAudio setting and the player's own toggle; duck() silences everything while an ad plays.
window.Sfx = (function () {
  let ctx = null, master = null, loops = null;
  let userMuted = false;
  const KEY = 'splashbarn.muted';
  try { userMuted = localStorage.getItem(KEY) === '1'; } catch (e) { /* storage may be unavailable */ }

  function effectiveGain() { return (userMuted || (window.CG && window.CG.settings.muteAudio)) ? 0 : 0.5; }
  function apply() { if (master && ctx) master.gain.setTargetAtTime(effectiveGain(), ctx.currentTime, 0.02); }

  function noiseBuffer(seconds) {
    const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function loopNoise(buf, filters) {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    let node = src;
    for (const [type, freq, q] of filters) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; node.connect(f); node = f; }
    const g = ctx.createGain(); g.gain.value = 0; node.connect(g); g.connect(master); src.start();
    return g;
  }
  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = effectiveGain(); master.connect(ctx.destination);
    try {
      const buf = noiseBuffer(1.5);
      loops = {
        hose: loopNoise(buf, [['bandpass', 2600, 0.6], ['highshelf', 6000, 0.7]]),
        hit: loopNoise(buf, [['bandpass', 1300, 0.8]]),
        ground: loopNoise(buf, [['lowpass', 900, 0.6]]),
      };
    } catch (e) { loops = null; }
  }
  function resume() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
  // iOS can suspend the context; resume inside user gestures (CrazyGames requirement).
  ['touchend', 'pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, resume, { passive: true }));
  if (window.CG) window.CG.onSettings(apply);

  function setLoop(name, v, tc) { if (!loops || !loops[name]) return; loops[name].gain.setTargetAtTime(v, ctx.currentTime, tc || 0.06); }

  function tone(freq, dur, type, vol, slide, delay) {
    ensure(); if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function burst(dur, vol, hp) {
    ensure(); if (!ctx) return;
    const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain(); g.gain.value = vol || 0.2;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 800;
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }
  // Voice: sawtooth "vocal cords" plus breath through three formant bandpasses, one vowel per beat.
  const VOWEL = { a: [800, 1200, 2600], i: [300, 2300, 3000], u: [350, 1250, 2500], e: [500, 1900, 2600], o: [500, 850, 2500], n: [280, 1000, 2400] };
  function speak(f0, vowels, mora, vol, wobble) {
    ensure(); if (!ctx) return 0;
    mora = mora || 0.13; vol = vol || 0.4;
    const seq = vowels.split(''), dur = seq.length * mora, now = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.15, now); o.frequency.linearRampToValueAtTime(f0 * 1.3, now + mora); o.frequency.linearRampToValueAtTime(f0 * 0.9, now + dur);
    if (wobble) { const lfo = ctx.createOscillator(); const lg = ctx.createGain(); lfo.frequency.value = wobble; lg.gain.value = f0 * 0.08; lfo.connect(lg); lg.connect(o.frequency); lfo.start(now); lfo.stop(now + dur + 0.05); }
    const env = ctx.createGain(); env.gain.setValueAtTime(0.0001, now);
    seq.forEach((v, k) => { const t = now + k * mora; env.gain.linearRampToValueAtTime(vol, t + 0.02); env.gain.linearRampToValueAtTime(vol * 0.35, t + mora * 0.9); });
    env.gain.linearRampToValueAtTime(0.0001, now + dur + 0.04);
    o.connect(env);
    for (let b = 0; b < 3; b++) {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 7 + b * 2;
      seq.forEach((v, k) => { const F = (VOWEL[v] || VOWEL.a)[b]; f.frequency.setValueAtTime(F, now + k * mora); });
      const g = ctx.createGain(); g.gain.value = b === 0 ? 0.9 : b === 1 ? 0.5 : 0.25;
      env.connect(f); f.connect(g); g.connect(master);
    }
    o.start(now); o.stop(now + dur + 0.1);
    return dur;
  }

  return {
    get muted() { return userMuted; },
    toggle() { userMuted = !userMuted; try { localStorage.setItem(KEY, userMuted ? '1' : '0'); } catch (e) {} apply(); return userMuted; },
    /** External mute while an ad plays (portal rule), separate from the player's toggle. */
    duck(on) { if (master && ctx) master.gain.setTargetAtTime(on ? 0 : effectiveGain(), ctx.currentTime, 0.02); },
    /** Continuous water beds: hose 0/1, hit rate 0..1, ground rate 0..1. Call every frame. */
    water(hose, hit, ground) { setLoop('hose', hose ? 0.12 : 0, 0.04); setLoop('hit', Math.min(1, hit) * 0.3, 0.05); setLoop('ground', Math.min(1, ground) * 0.35, 0.05); },
    psst() { burst(0.08, 0.12, 2000); },
    splat() { tone(140, 0.08, 'triangle', 0.1, 0.6); },
    squeal(f0) { speak(f0 * 1.6, 'iii', 0.07, 0.35, 30); },
    grunt(f0) { speak(f0 * 0.7, 'oo', 0.11, 0.3, 28); },
    shake() { for (let i = 0; i < 6; i++) burst(0.05, 0.08, 1200 + i * 150); for (let i = 0; i < 4; i++) tone(90, 0.06, 'triangle', 0.1, 1.2, i * 0.09); },
    chime() { [0, 7, 12, 19].forEach((s, i) => tone(660 * Math.pow(1.0595, s), 0.5, 'sine', 0.22, 1, i * 0.12)); },
    thanks(f0, vowels) { return speak(f0, vowels || 'aniu', 0.15, 0.45, 0); },
    click() { tone(900, 0.04, 'square', 0.08); },
    win() { [0, 4, 7, 12].forEach((s, i) => tone(440 * Math.pow(1.0595, s), 0.25, 'triangle', 0.25, 1, i * 0.09)); },
  };
})();
