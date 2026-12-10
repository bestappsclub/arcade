// Thin wrapper around the CrazyGames HTML5 SDK v3. Every call is a no-op when the SDK is absent or
// the game runs outside CrazyGames (environment "disabled"), so the same build runs locally and on any host.
// Docs read 28 Nov 2026: docs.crazygames.com/sdk/intro, /sdk/game, /sdk/video-ads, /requirements/ads.
window.CG = (function () {
  let sdk = null;
  let ready = false;
  let listeners = [];
  const settings = { muteAudio: false, disableChat: false };

  async function init() {
    try {
      if (window.CrazyGames && window.CrazyGames.SDK) {
        await window.CrazyGames.SDK.init();
        sdk = window.CrazyGames.SDK;
        if (sdk.environment === 'disabled') { sdk = null; return false; }
        ready = true;
        try {
          Object.assign(settings, sdk.game.settings || {});
          sdk.game.addSettingsChangeListener((s) => { Object.assign(settings, s); listeners.forEach((l) => l(settings)); });
        } catch (e) { /* settings are optional */ }
        return true;
      }
    } catch (e) { sdk = null; }
    return false;
  }

  const call = (fn) => { if (!ready) return; try { fn(sdk); } catch (e) { /* never let SDK errors break play */ } };

  return {
    init,
    get ready() { return ready; },
    get environment() { return sdk ? sdk.environment : 'disabled'; },
    get settings() { return settings; },
    onSettings(l) { listeners.push(l); },
    loadingStart() { call((s) => s.game.loadingStart()); },
    loadingStop() { call((s) => s.game.loadingStop()); },
    gameplayStart() { call((s) => s.game.gameplayStart()); },
    gameplayStop() { call((s) => s.game.gameplayStop()); },
    happytime() { call((s) => s.game.happytime()); },
    progress(p) { call((s) => s.game.reportGameCompletedPercentage(Math.max(0, Math.min(100, Math.round(p))))); },
    context(level) { call((s) => s.game.setGameContext({ level: String(level) })); },
    /** Midgame ad between levels. Resolves when the ad is over or could not be shown. Never rewards. */
    midgame(onStart, onEnd) {
      return new Promise((resolve) => {
        if (!ready) { resolve(false); return; }
        let started = false;
        try {
          sdk.ad.requestAd('midgame', {
            adStarted: () => { started = true; onStart && onStart(); },
            adFinished: () => { onEnd && onEnd(); resolve(true); },
            adError: () => { if (started) onEnd && onEnd(); resolve(false); },
          });
        } catch (e) { resolve(false); }
      });
    },
    /** Rewarded ad. Resolves true only when the ad finished; the caller grants the reward then. */
    rewarded(onStart, onEnd) {
      return new Promise((resolve) => {
        if (!ready) { resolve(false); return; }
        let started = false;
        try {
          sdk.ad.requestAd('rewarded', {
            adStarted: () => { started = true; onStart && onStart(); },
            adFinished: () => { onEnd && onEnd(); resolve(true); },
            adError: () => { if (started) onEnd && onEnd(); resolve(false); },
          });
        } catch (e) { resolve(false); }
      });
    },
    get isMobile() {
      try { return !!(sdk && sdk.user && sdk.user.systemInfo && sdk.user.systemInfo.device && sdk.user.systemInfo.device.type === 'mobile'); } catch (e) { return false; }
    },
  };
})();

;(function(){function post(r){try{if(window.parent!==window)window.parent.postMessage({source:'halfpenny',type:'round-end',result:r},'*')}catch(e){}}
if(window.SFX){var f=SFX.fail,w=SFX.win;SFX.fail=function(){post('fail');return f.apply(this,arguments)};SFX.win=function(){post('win');return w.apply(this,arguments)}}
if(window.CG&&CG.midgame){var m=CG.midgame;CG.midgame=function(){post('level');return m.apply(this,arguments)}}})();
