// Perfect Matchup website: links "open the app" buttons and fills in demo profile photos.
{
  // The web app lives on app.<your domain>. On a local preview it is the Expo dev server.
  const host = location.hostname;
  const local = host === 'localhost' || host === '127.0.0.1' || location.protocol === 'file:';
  const appUrl = local ? 'http://localhost:8081' : `https://app.${host.replace(/^www\./, '')}`;
  window.pmAppUrl = appUrl;

  // The app leaves a small hint cookie on the shared domain when someone signs in (first name only, never the
  // session itself), so the site can greet members and send them straight into the app instead of to sign-up.
  const hint = (() => {
    const m = document.cookie.match(/(?:^|;\s*)pm_hint=([^;]+)/);
    try { return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch { return null; }
  })();
  const member = !!(hint && hint.n);
  document.documentElement.classList.toggle('member', member);
  if (member) for (const el of document.querySelectorAll('.nav-me')) {
    el.querySelector('b').textContent = hint.n;
    el.querySelector('.av').textContent = hint.n.trim().charAt(0).toUpperCase();
  }

  // Every app button says what the visitor came to do. data-app: "" or "create" = make a profile,
  // "signin" = sign in, "/path" = a screen in the app (members) or that screen after signing up (visitors).
  const swapLabel = (a, text) => {
    const nodes = [...a.childNodes].filter((n) => n.textContent.trim() && n.nodeName !== 'svg');
    const last = nodes[nodes.length - 1];
    if (!last) return;
    last.textContent = text;
  };
  for (const a of document.querySelectorAll('[data-app]')) {
    const v = a.dataset.app || 'create';
    let path;
    if (v === 'signin') path = '/sign-in?mode=signin';
    else if (v === 'create') path = member ? '/' : '/sign-in?mode=create';
    else path = member ? v : `/sign-in?mode=create&next=${encodeURIComponent(v)}`;
    a.href = appUrl + path;
    if (member && v === 'create' && a.dataset.in) swapLabel(a, a.dataset.in);
  }
  const y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();

  // Demo profile photos (Unsplash License, posed by models). The scene argument is kept for older callers.
  const draw = (who) => `<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="300" height="400" fill="#3a0718"/><image href="/assets/people/${who}-1.jpg" width="300" height="400" preserveAspectRatio="xMidYMid slice"/></svg>`;
  window.pmDraw = draw; // used by home.js for the playable deck
  for (const el of document.querySelectorAll('[data-photo]')) {
    const [who, scene] = el.dataset.photo.split(':');
    el.insertAdjacentHTML('afterbegin', draw(who, scene));
  }
}

// Navigation: sliding highlight, section tracking, hide on scroll down, progress line, phone menu.
{
  const nav = document.getElementById('nav');
  const links = nav && nav.querySelector('.links');
  if (nav && links) {
    const pill = links.querySelector('.pill');
    const items = [...links.querySelectorAll('a')];
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let active = null;

    const movePill = (a) => {
      if (!a) { pill.style.opacity = 0; return; }
      pill.style.opacity = 1;
      pill.style.width = a.offsetWidth + 'px';
      pill.style.transform = `translateX(${a.offsetLeft}px)`;
    };
    const setActive = (a) => {
      active = a;
      items.forEach((x) => { x.classList.toggle('on', x === a); x.toggleAttribute('aria-current', x === a); });
      menuLinks.forEach((x) => x.classList.toggle('on', a && x.getAttribute('href') === a.getAttribute('href')));
      movePill(a);
    };
    items.forEach((a) => a.addEventListener('mouseenter', () => movePill(a)));
    links.addEventListener('mouseleave', () => movePill(active));
    addEventListener('resize', () => movePill(active));

    // On a page itself (e.g. /safety), its link is the active one.
    const here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    const pageLink = items.find((a) => !a.hash && new URL(a.href).pathname === here);

    // On the home page, follow the section in view.
    const sections = items
      .map((a) => ({ a, el: new URL(a.href).pathname === location.pathname && a.hash ? document.querySelector(a.hash) : null }))
      .filter((s) => s.el);

    // Phone menu: built from the same links.
    const menu = document.getElementById('menu');
    const burger = nav.querySelector('.burger');
    const menuNav = menu.querySelector('.menu-links');
    menuNav.innerHTML = items.map((a, i) => `<a href="${a.getAttribute('href')}" style="--i:${i}"><small>0${i + 1}</small>${a.textContent}</a>`).join('');
    const menuLinks = [...menuNav.querySelectorAll('a')];
    const setMenu = (open) => {
      burger.setAttribute('aria-expanded', open);
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.classList.toggle('menu-open', open);
      if (open) { menu.hidden = false; requestAnimationFrame(() => menu.classList.add('open')); menuLinks[0]?.focus({ preventScroll: true }); }
      else { menu.classList.remove('open'); setTimeout(() => { if (!menu.classList.contains('open')) menu.hidden = true; }, calm ? 0 : 600); }
    };
    burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); burger.focus(); } });
    matchMedia('(min-width: 961px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

    // Scroll: solid after the top, hide when going down, show when going up, progress line.
    let lastY = scrollY;
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = scrollY;
      const max = document.documentElement.scrollHeight - innerHeight;
      nav.style.setProperty('--p', max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
      nav.classList.toggle('solid', y > 40);
      if (!document.body.classList.contains('menu-open')) {
        if (y > lastY + 6 && y > 240) nav.classList.add('away');
        else if (y < lastY - 6 || y < 240) nav.classList.remove('away');
      }
      lastY = y;
      if (sections.length) {
        const mid = innerHeight * 0.4;
        let cur = null;
        for (const s of sections) { const r = s.el.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) cur = s.a; }
        if (cur !== active) setActive(cur);
      }
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    // Show the nav again whenever someone tabs into it.
    nav.addEventListener('focusin', () => nav.classList.remove('away'));

    setActive(pageLink || null);
    update();
    document.fonts?.ready.then(() => movePill(active));
  }
}

// Footer: a date idea for this time of day, the lit wordmark, back to top.
{
  const foot = document.querySelector('.foot');
  if (foot) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const h = new Date().getHours();
    const [greet, when, ideas] =
      h >= 5 && h < 11 ? ['Good morning', 'Perfect morning for', ['a farmers market stroll', 'coffee and a bookshop wander', 'a sunrise hike', 'pastries in the park']]
      : h < 17 ? ['Good afternoon', 'Perfect afternoon for', ['a pottery class', 'a picnic in the park', 'a gallery, then gelato', 'a board game café']]
      : h < 22 ? ['Good evening', 'Perfect night for', ['a rooftop at sunset', 'a street food crawl', 'live music', 'salsa for beginners']]
      : ['Up late?', 'Perfect night for', ['late-night dumplings', 'stargazing', 'a midnight movie', 'a jazz bar']];
    foot.querySelector('[data-greet]').textContent = greet;
    foot.querySelector('[data-when]').textContent = when;
    const word = foot.querySelector('[data-idea]');
    let i = Math.floor(Math.random() * ideas.length);
    word.textContent = ideas[i];
    const roll = foot.querySelector('.roll');
    roll.addEventListener('click', () => {
      i = (i + 1 + Math.floor(Math.random() * (ideas.length - 1))) % ideas.length;
      if (calm) { word.textContent = ideas[i]; return; }
      roll.classList.remove('spin'); void roll.offsetWidth; roll.classList.add('spin');
      word.classList.add('out');
      setTimeout(() => { word.textContent = ideas[i]; word.classList.remove('out'); }, 240);
    });

    // The spotlight follows the pointer over the wordmark, and drifts on its own otherwise.
    const mark = foot.querySelector('.foot-mark');
    // Size the wordmark so it spans the footer exactly, whatever the screen.
    const fit = () => {
      mark.style.fontSize = '';
      const span = mark.firstElementChild;
      const size = parseFloat(getComputedStyle(mark).fontSize);
      mark.style.fontSize = Math.min(220, (size * mark.clientWidth) / span.offsetWidth) + 'px';
    };
    fit();
    addEventListener('resize', fit);
    document.fonts?.ready.then(fit);
    let pointer = false;
    const set = (x, y) => { mark.style.setProperty('--mx', x + '%'); mark.style.setProperty('--my', y + '%'); };
    foot.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      pointer = true;
      const r = mark.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
    });
    foot.addEventListener('pointerleave', () => { pointer = false; });
    if (!calm) {
      let raf = 0;
      const drift = (t) => { if (!pointer) set(50 + 42 * Math.sin(t / 2600), 50 + 30 * Math.sin(t / 1700)); raf = requestAnimationFrame(drift); };
      new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) raf = requestAnimationFrame(drift); }).observe(mark);
    }

    const top = foot.querySelector('.totop');
    top.addEventListener('click', () => { scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); document.querySelector('.logo')?.focus({ preventScroll: true }); });
    const prog = () => { const max = document.documentElement.scrollHeight - innerHeight; top.style.setProperty('--p', max > 0 ? Math.min(1, scrollY / max).toFixed(3) : 0); };
    addEventListener('scroll', prog, { passive: true });
    prog();
  }
}

// Store badges: the App Store and Google Play logos, marked "coming soon" until the apps are listed.
{
  const APPLE = '<svg class="logo-apple" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>';
  let n = 0;
  const play = () => {
    const k = `gp${n++}`;
    return `<svg class="logo-play" viewBox="0 0 48 52" aria-hidden="true"><defs>
      <linearGradient id="${k}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00d2ff"/><stop offset="1" stop-color="#1a73e8"/></linearGradient>
      <linearGradient id="${k}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#00e676"/><stop offset="1" stop-color="#00b85c"/></linearGradient>
      <linearGradient id="${k}y" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd500"/><stop offset="1" stop-color="#ffa000"/></linearGradient>
      <linearGradient id="${k}r" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff3d57"/><stop offset="1" stop-color="#e8174a"/></linearGradient></defs>
      <path fill="url(#${k}b)" d="M3.2 1.3C2.5 2 2 3.1 2 4.5v43c0 1.4.5 2.5 1.2 3.2L27.6 26z"/>
      <path fill="url(#${k}g)" d="M3.2 1.3 27.6 26l7.9-7.9L7.4.9C5.8 0 4.2.2 3.2 1.3z"/>
      <path fill="url(#${k}y)" d="m35.5 18.1-7.9 7.9 7.9 7.9 8.6-4.9c2.5-1.4 2.5-4.6 0-6z"/>
      <path fill="url(#${k}r)" d="M3.2 50.7c1 1.1 2.6 1.3 4.2.4l28.1-17.2-7.9-7.9z"/></svg>`;
  };

  const web = document.querySelector('[data-app]')?.href || '/';
  document.querySelectorAll('[data-stores]').forEach((box) => {
    box.innerHTML = `
      <button class="store-badge ios" type="button" data-store="iPhone">${APPLE}<span><small>Coming soon to the</small><b>App Store</b></span></button>
      <button class="store-badge gplay" type="button" data-store="Android">${play()}<span><small>Coming soon to</small><b>Google Play</b></span></button>
      <p class="store-note" role="status"></p>`;
    const note = box.querySelector('.store-note');
    box.querySelectorAll('.store-badge').forEach((b) => b.addEventListener('click', () => {
      const dev = b.dataset.store;
      note.innerHTML = `<b>${dev === 'iPhone' ? 'Landing on the App Store soon.' : 'Landing on Google Play soon.'}</b> Perfect Matchup already works in your ${dev} browser, with the same account. <a href="${web}">Open the web app →</a>`;
      note.classList.remove('show'); void note.offsetWidth; note.classList.add('show');
      box.dataset.active = dev;
    }));
    // The glow on each badge follows the cursor.
    box.addEventListener('pointermove', (e) => {
      const b = e.target.closest('.store-badge');
      if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.setProperty('--gx', `${e.clientX - r.left}px`);
      b.style.setProperty('--gy', `${e.clientY - r.top}px`);
    });
  });

}
