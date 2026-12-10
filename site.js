const B = document.documentElement.dataset.base || '';
// Halfpenny Arcade: favourites, recently played, genre filter, random pick, fullscreen, share.
// Everything stays in this browser's localStorage; nothing is sent anywhere.
(() => {
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hp:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('hp:' + k, JSON.stringify(v)); } catch {} },
  };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  let catalog = null;
  const loadCatalog = () => catalog || (catalog = fetch(B + '/games.json').then(r => r.json()).then(j => j.games).catch(() => []));

  // ----- favourites -----
  const favs = () => store.get('favs', []);
  function paintFavs() {
    const f = favs();
    $$('[data-fav]').forEach(b => {
      const on = f.includes(b.dataset.fav);
      b.setAttribute('aria-pressed', on);
      b.textContent = b.classList.contains('fav-btn') ? (on ? '★ Favourited' : '☆ Favourite') : (on ? '★' : '☆');
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fav]');
    if (!b) return;
    const id = b.dataset.fav, f = favs();
    store.set('favs', f.includes(id) ? f.filter(x => x !== id) : [id, ...f]);
    paintFavs(); paintRows();
  });

  // ----- recently played (recorded when a game page opens) -----
  const gamePage = $('main.game-page');
  if (gamePage) {
    const id = gamePage.dataset.id;
    store.set('recent', [id, ...store.get('recent', []).filter(x => x !== id)].slice(0, 8));
  }

  // ----- rows on the homepage -----
  async function paintRows() {
    const favBox = $('#favourites'), recBox = $('#recent');
    if (!favBox && !recBox) return;
    const games = await loadCatalog();
    const byId = Object.fromEntries(games.map(g => [g.id, g]));
    const fill = (box, ids) => {
      if (!box) return;
      const ul = $('ul', box); ul.textContent = '';
      ids.map(i => byId[i]).filter(Boolean).forEach(g => {
        const li = document.createElement('li');
        li.innerHTML = '<a><img width="40" height="50" alt=""><span></span></a>';
        $('a', li).href = B + '/games/' + g.id + '/';
        $('img', li).src = B + '/img/' + g.id + '-thumb.jpg';
        $('span', li).textContent = g.title;
        ul.append(li);
      });
      box.hidden = !ul.children.length;
    };
    fill(favBox, favs());
    fill(recBox, store.get('recent', []));
  }

  // ----- genre filter -----
  const filters = $$('[data-filter]');
  function applyFilter(id) {
    filters.forEach(b => b.setAttribute('aria-selected', b.dataset.filter === id));
    let shown = 0;
    $$('.card').forEach(c => { const on = id === 'all' || c.dataset.genre === id; c.hidden = !on; shown += on; });
    const empty = $('.empty'); if (empty) empty.hidden = shown > 0;
    store.set('filter', id);
  }
  if (filters.length) {
    filters.forEach(b => b.addEventListener('click', () => applyFilter(b.dataset.filter)));
    const fromHash = location.hash.match(/^#genre=([a-z]+)/);
    applyFilter(fromHash ? fromHash[1] : store.get('filter', 'all'));
  }
  $$('[data-genre-link]').forEach(a => a.addEventListener('click', () => store.set('filter', a.dataset.genreLink)));

  // ----- random pick -----
  $$('[data-random]').forEach(b => b.addEventListener('click', async () => {
    const games = await loadCatalog();
    const here = gamePage && gamePage.dataset.id;
    const pool = games.filter(g => g.id !== here);
    const g = pool[Math.floor(Math.random() * pool.length)];
    if (g) location.href = B + '/games/' + g.id + '/';
  }));

  // ----- fullscreen + share on game pages -----
  const fsBtn = $('[data-fullscreen]');
  if (fsBtn) {
    const frame = $('.frame');
    if (!frame.requestFullscreen && !frame.webkitRequestFullscreen) fsBtn.hidden = true;
    fsBtn.addEventListener('click', () => (frame.requestFullscreen || frame.webkitRequestFullscreen).call(frame));
  }
  const shareBtn = $('[data-share]');
  if (shareBtn) shareBtn.addEventListener('click', async () => {
    const data = { title: shareBtn.dataset.title, text: 'Play ' + shareBtn.dataset.title + ' free in your browser', url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(location.href); shareBtn.textContent = 'Link copied'; setTimeout(() => shareBtn.textContent = 'Share', 1500); }
    } catch {}
  });

  // ----- result-screen ad: at most one per round end, never during play -----
  // The portal copy of each game posts {source:'halfpenny', type:'round-end'} when a round ends (see build.mjs BRIDGE).
  const card = $('.round-card'), iframe = $('#game');
  if (card && iframe) {
    const html = document.documentElement.dataset;
    const gap = (+html.adGap || 90) * 1000, minPlay = (+html.adMinPlay || 30) * 1000;
    let playStart = Date.now(), lastAd = 0, adLoaded = false, timer = 0;
    const hide = () => { card.hidden = true; playStart = Date.now(); try { iframe.focus(); } catch {} };
    $$('[data-round-close]', card).forEach(b => b.addEventListener('click', hide));
    window.addEventListener('message', e => {
      if (e.source !== iframe.contentWindow || !e.data || e.data.source !== 'halfpenny' || e.data.type !== 'round-end') return;
      const now = Date.now();
      if (!card.hidden || now - playStart < minPlay || now - lastAd < gap) return;
      clearTimeout(timer);
      timer = setTimeout(() => {          // let the game's own result screen appear first
        lastAd = Date.now();
        if (html.adClient && !adLoaded) {
          const slot = $('[data-round-ad]', card);
          slot.innerHTML = `<ins class="adsbygoogle" style="display:block" data-ad-client="${html.adClient}" data-ad-slot="${html.adSlot}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
          try { (window.adsbygoogle = window.adsbygoogle || []).push({}); adLoaded = true; } catch {}
        }
        card.hidden = false;
      }, 900);
    });
  }

  paintFavs(); paintRows();
})();
