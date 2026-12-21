// Home page interactions: playable deck, scroll story, Vibe quiz, ribbons, reveals.
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = window.pmDraw;
  const icon = (id) => `<svg><use href="#i-${id}"/></svg>`;
  const appLink = () => $('[data-app]')?.href || '#';

  /* ribbons of date ideas (content doubled for a seamless loop) */
  const ideas1 = ['Street food crawl', 'Pottery class', 'Rooftop at <em>sunset</em>', 'Morning market', 'Live music night', 'Climbing, then dumplings'];
  const ideas2 = ['Bookshop dates', 'Board game café', 'Sunday hike', 'Salsa for beginners', 'Picnic in the park', 'Gallery, then gelato'];
  const fill = (el, list) => { el.innerHTML = [...list, ...list, ...list, ...list].map((t) => `<span>${t}</span>`).join(''); };
  if ($('.ribbon.r1')) { fill($('.ribbon.r1'), ideas1); fill($('.ribbon.r2'), ideas2); }

  /* statement words light up as you scroll */
  const st = $('#statement');
  if (st) {
  st.innerHTML = st.innerHTML.split(/(<em>.*?<\/em>|\s+)/).map((w) => (/^\s*$/.test(w) ? w : `<span class="dim">${w}</span>`)).join('');
  const words = $$('.dim', st);
  const lightWords = () => {
    const r = st.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
    words.forEach((w, i) => w.classList.toggle('lit', calm || i / words.length < p));
  };
  addEventListener('scroll', lightWords, { passive: true });
  lightWords();
  }

  /* reveal on scroll */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
  $$('.rv').forEach((el) => io.observe(el));

  /* count-up for percentages */
  const countUp = (el, to, ms = 1100) => {
    if (calm) { el.textContent = `${to}%`; return; }
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      el.textContent = `${Math.round(to * (1 - (1 - k) ** 3))}%`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const burst = (host) => {
    if (calm) return;
    for (let i = 0; i < 16; i++) {
      const h = document.createElement('span');
      h.className = 'burst';
      h.innerHTML = icon('heart');
      const a = (i / 16) * Math.PI * 2, d = 140 + Math.random() * 120;
      h.style.setProperty('--x', `${Math.cos(a) * d}px`);
      h.style.setProperty('--y', `${Math.sin(a) * d}px`);
      h.style.setProperty('--r', `${Math.random() * 120 - 60}deg`);
      h.style.animationDelay = `${Math.random() * 0.15}s`;
      host.appendChild(h);
      setTimeout(() => h.remove(), 1600);
    }
  };

  /* ---------- the playable deck ---------- */
  const PROFILES = [
    { who: 'zoe', scene: 'concert', name: 'Zoe', age: 25, line: 'Music producer · 1 km away', tags: ['Vinyl', 'Festivals'], compat: 91, likes: true, open: 'Give me your three desert island albums.' },
    { who: 'leo', scene: 'city', name: 'Leo', age: 30, line: '"Every city has one bench with the perfect view."', tags: ['Hiking', 'Design'], compat: 94, likes: true, open: 'Mountains or ocean, and why?' },
    { who: 'amara', scene: 'beach', name: 'Amara', age: 27, line: 'Pediatric nurse · 3 km away', tags: ['Dancing', 'Travel'], compat: 87, likes: false },
    { who: 'malik', scene: 'concert', name: 'Malik', age: 29, line: 'Chef · "I will cook you suya-spiced ribs."', tags: ['Cooking', 'Jazz'], compat: 82, likes: true, open: 'What is the best thing you ate this month?' },
    { who: 'priya', scene: 'beach', name: 'Priya', age: 28, line: 'Doctor · 3 km away', tags: ['Salsa', 'Travel'], compat: 89, likes: false },
    { who: 'hana', scene: 'mountain', name: 'Hana', age: 28, line: 'Data scientist · 4 km away', tags: ['Climbing', 'Sci-fi'], compat: 92, likes: true, open: 'Two truths and a lie. Go.' },
  ];
  const deck = $('#deck');
  if (deck) {
  const play = $('.play');
  let queue = [...PROFILES];
  let busy = false;
  const arena = $('.try');
  const slots = $$('.slots i');
  const scoreN = $('.score-n span');
  const fans = PROFILES.filter((p) => p.likes).length;
  let found = [];
  // How far the card leans toward LIKE or PASS, from 0 to 1; the giant words fill with it.
  const lean = (like, pass, live) => {
    arena.classList.toggle('live', !!live);
    arena.style.setProperty('--like', like.toFixed(3));
    arena.style.setProperty('--pass', pass.toFixed(3));
  };
  const resetScore = () => {
    found = [];
    slots.forEach((s) => { s.className = ''; s.innerHTML = ''; });
    scoreN.textContent = '0';
  };

  const card = (p, depth) => `<div class="pcard" data-depth="${depth}" data-name="${p.name}">${draw(p.who, p.scene)}<div class="shade"></div>
    <div class="stamp like">LIKE</div><div class="stamp nope">NOPE</div>
    <div class="meta"><h3>${p.name} <small>${p.age}</small></h3><p>${p.line}</p><div class="chips"><span class="chip gold">${p.compat}% match</span>${p.tags.map((t) => `<span class="chip">${t}</span>`).join('')}</div></div></div>`;

  function renderDeck() {
    if (!queue.length) {
      const all = found.length === fans;
      deck.innerHTML = `<div class="deck-end"><div><div class="score-big">${found.length}/${fans}</div><h3>${all ? 'Perfect score.' : found.length ? 'Nice instincts.' : 'Picky. We like it.'}</h3><p>${all ? 'You found everyone who liked you back. Imagine that with real people.' : `${fans - found.length} of them liked you back and you passed. In the app, Liked You shows them all.`}</p><a class="btn btn-glow" href="${appLink()}">Find my matches</a><p style="margin:14px 0 0"><button class="btn btn-line" type="button" id="again" style="min-height:44px;padding:8px 18px">Shuffle again</button></p></div></div>`;
      $('#again').onclick = () => { queue = [...PROFILES]; resetScore(); renderDeck(); };
      return;
    }
    deck.innerHTML = queue.slice(0, 4).map((p, i) => card(p, i)).reverse().join('');
    bindTop();
  }

  function decide(dir) {
    const top = $('.pcard[data-depth="0"]', deck);
    if (!top || busy) return;
    busy = true;
    const p = queue[0];
    top.classList.remove('dragging');
    top.style.transition = 'transform .45s cubic-bezier(.3,.6,.3,1)';
    top.style.transform = `translate(${dir === 'like' ? 140 : -140}%, 6%) rotate(${dir === 'like' ? 22 : -22}deg)`;
    $(`.stamp.${dir === 'like' ? 'like' : 'nope'}`, top).style.opacity = 1;
    lean(dir === 'like' ? 1 : 0, dir === 'like' ? 0 : 1, true);
    setTimeout(() => lean(0, 0), calm ? 0 : 420);
    setTimeout(() => {
      queue.shift();
      busy = false;
      if (dir === 'like' && p.likes) clicked(p);
      renderDeck();
    }, calm ? 0 : 380);
  }

  function clicked(p) {
    const el = document.createElement('div');
    el.className = 'clicked';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', `You and ${p.name} clicked`);
    el.innerHTML = `<div><h3>You two <em>clicked.</em></h3>
      <div class="pair"><span class="you">You</span><span>${draw(p.who, p.scene)}</span></div>
      <div class="pct"><span>0%</span><small>compatible with ${p.name}</small></div>
      <p style="margin-top:14px;font-size:14px;color:rgba(255,255,255,.8)">${p.name}'s opening move: <b style="color:#fff">${p.open}</b></p>
      <a class="btn btn-light" href="${appLink()}">Answer in the app</a><br><button class="btn btn-line" type="button" style="margin-top:10px;min-height:44px;padding:8px 18px">Keep swiping</button></div>`;
    play.appendChild(el);
    countUp($('.pct span', el), p.compat);
    burst(el);
    found.push(p);
    const slot = slots[found.length - 1];
    const close = () => {
      const from = $('.pair span:last-child', el).getBoundingClientRect();
      el.remove();
      collect(p, slot, from);
    };
    $('button', el).onclick = close;
    $('button', el).focus({ preventScroll: true });
  }

  function bindTop() {
    const top = $('.pcard[data-depth="0"]', deck);
    if (!top) return;
    let x0 = 0, y0 = 0, dx = 0, dy = 0, down = false;
    const like = $('.stamp.like', top), nope = $('.stamp.nope', top);
    top.addEventListener('pointerdown', (e) => { down = true; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; top.classList.add('dragging'); top.setPointerCapture(e.pointerId); });
    top.addEventListener('pointermove', (e) => {
      if (!down) return;
      dx = e.clientX - x0; dy = e.clientY - y0;
      top.style.transform = `translate(${dx}px, ${dy * 0.4}px) rotate(${dx / 16}deg)`;
      like.style.opacity = Math.max(0, dx / 90);
      nope.style.opacity = Math.max(0, -dx / 90);
      lean(Math.min(1, Math.max(0, dx / 160)), Math.min(1, Math.max(0, -dx / 160)), true);
    });
    const up = () => {
      if (!down) return;
      down = false;
      top.classList.remove('dragging');
      if (dx > 100) return decide('like');
      if (dx < -100) return decide('nope');
      top.style.transform = '';
      like.style.opacity = nope.style.opacity = 0;
      lean(0, 0);
    };
    top.addEventListener('pointerup', up);
    top.addEventListener('pointercancel', up);
  }

  $('#yes').onclick = () => decide('like');
  $('#nope').onclick = () => decide('nope');
  deck.addEventListener('keydown', (e) => {
    const key = e.key === 'ArrowRight' ? 'right-key' : e.key === 'ArrowLeft' ? 'left-key' : '';
    if (!key) return;
    e.preventDefault();
    arena.classList.add(key);
    setTimeout(() => arena.classList.remove(key), 180);
    decide(key === 'right-key' ? 'like' : 'nope');
  });
  // The match's portrait flies down into the next empty slot of the scoreboard.
  function collect(p, slot, from) {
    const fill = () => {
      slot.innerHTML = draw(p.who, p.scene);
      slot.className = 'got';
      scoreN.textContent = String(found.length);
    };
    const to = slot.getBoundingClientRect();
    if (calm || !from.width || !to.width) return fill();
    const f = document.createElement('div');
    f.className = 'flyer';
    f.innerHTML = draw(p.who, p.scene);
    Object.assign(f.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
    document.body.appendChild(f);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const k = to.width / from.width;
    f.animate([
      { transform: 'translate(0, 0) scale(1)' },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(${(1 + k) / 2}) rotate(-12deg)`, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${k})` },
    ], { duration: 850, easing: 'cubic-bezier(.5, 0, .3, 1)' }).finished.then(() => { f.remove(); fill(); });
  }

  // The deck leans toward the cursor while you hover it.
  if (!calm) {
    play.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = deck.getBoundingClientRect();
      arena.style.setProperty('--tx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
      arena.style.setProperty('--ty', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
    });
    play.addEventListener('pointerleave', () => { arena.style.setProperty('--tx', 0); arena.style.setProperty('--ty', 0); });
  }

  renderDeck();
  }

  /* ---------- scroll story: the pinned phone follows the steps ---------- */
  const screens = $$('#screens .scr');
  const steps = $$('.sstep');
  if (steps.length) {
  const show = (i) => {
    steps.forEach((s, j) => s.classList.toggle('on', j === i));
    screens.forEach((s, j) => s.classList.toggle('on', j === i));
  };
  const so = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && show(+e.target.dataset.step)), { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => so.observe(s));
  show(0);
  }

  /* ---------- 3-tap Vibe check ---------- */
  const QS = [
    ['Perfect first date?', ['Street food crawl', 'Candlelit dinner'], ['Loud, fun, spontaneous', 'Quiet, cosy, unhurried']],
    ['Weekend energy?', ['Sunrise hike', 'Sleep in, then brunch'], ['Out the door by 7', 'Nothing before 10']],
    ['Your Friday night?', ['Front row at a gig', 'Couch and a film'], ['The louder the better', 'Blanket required']],
  ];
  const MATCHES = [
    { p: PROFILES[1], picks: [0, 0, 1] },
    { p: PROFILES[0], picks: [0, 1, 0] },
    { p: PROFILES[5], picks: [1, 0, 1] },
    { p: PROFILES[3], picks: [1, 1, 0] },
    { p: PROFILES[2], picks: [0, 1, 0] },
    { p: PROFILES[4], picks: [1, 1, 1] },
  ];
  const quiz = $('#quiz');
  if (quiz) {
  let picks = [];
  function renderQuiz() {
    const i = picks.length;
    const prog = `<div class="qprog">${QS.map((_, j) => `<i class="${j < i || (i === QS.length && j <= i) ? 'on' : ''}"></i>`).join('')}</div>`;
    if (i < QS.length) {
      const [q, opts, subs] = QS[i];
      quiz.innerHTML = `${prog}<div class="qslide" style="display:flex;flex-direction:column;flex:1"><div class="qlabel">Question ${i + 1} of ${QS.length}</div><div class="qq">${q}</div>
        <div class="qopts">${opts.map((o, j) => `<button type="button" data-j="${j}" data-key="${'AB'[j]}">${o}<small>${subs[j]}</small></button>`).join('')}</div></div>`;
      const btns = $$('.qopts button', quiz);
      const pick = (b) => {
        if (quiz.dataset.busy) return;
        quiz.dataset.busy = '1';
        b.classList.add('picked');
        btns.filter((x) => x !== b).forEach((x) => x.classList.add('dropped'));
        setTimeout(() => { delete quiz.dataset.busy; picks.push(+b.dataset.j); renderQuiz(); }, calm ? 0 : 420);
      };
      btns.forEach((b) => (b.onclick = () => pick(b)));
      quiz.onkeydown = (e) => { const k = e.key.toUpperCase(); if (k === 'A' || k === 'B') pick(btns['AB'.indexOf(k)]); };
      return;
    }
    const best = MATCHES.map((m) => ({ ...m, agree: m.picks.filter((v, j) => v === picks[j]).length })).sort((a, b) => b.agree - a.agree || b.p.compat - a.p.compat)[0];
    const pct = Math.min(97, 72 + best.agree * 7 + (best.p.compat % 5));
    const shared = QS.map(([, o], j) => (best.picks[j] === picks[j] ? o[picks[j]] : null)).filter(Boolean);
    quiz.innerHTML = `${prog}<div class="qlabel">Your demo match</div>
      <div class="qresult" style="margin-top:14px"><div class="qring"><svg class="r" viewBox="0 0 120 120"><defs><linearGradient id="qgrad" x2="1" y2="1"><stop offset="0" stop-color="#ffc83d"/><stop offset="1" stop-color="#ff4d80"/></linearGradient></defs><circle class="bg" cx="60" cy="60" r="56"/><circle class="fg" cx="60" cy="60" r="56" pathLength="100"/></svg><div class="qav">${draw(best.p.who, best.p.scene)}</div></div>
      <div><div class="pct">0%</div><h4>${best.p.name}, ${best.p.age}</h4><p>${shared.length ? `You both picked ${shared.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : 'Opposites attract: you disagreed on everything, and still clicked.'}</p></div></div>
      <div class="qactions"><a class="btn btn-glow" href="${appLink()}">Get my real matches</a><button type="button" class="btn btn-line" id="redo">Try again</button></div>`;
    countUp($('.pct', quiz), pct, 1400);
    requestAnimationFrame(() => requestAnimationFrame(() => { $('.qring .fg', quiz).style.strokeDashoffset = 100 - pct; }));
    burst(quiz);
    $('#redo').onclick = () => { picks = []; renderQuiz(); };
  }
  renderQuiz();
  }
  /* ---------- the hero film ---------- */
  if ($('#film')) {
    const hero = $('.cine');
    const film = $('#film');
    const toggle = $('.film-toggle');
    const chapters = $$('.chapters button');
    // Scene boundaries in the edited film (seconds): coffee, dinner, the walk.
    const CUTS = [0, 5.6, 10.8, 17];
    const tall = matchMedia('(max-width: 900px) and (orientation: portrait)').matches;
    if (tall) film.poster = film.dataset.tallPoster;
    // VP9 WebM is smaller; H.264 MP4 covers every other browser.
    const ext = film.canPlayType('video/webm; codecs="vp9"') ? '.webm' : '.mp4';
    const src = (tall ? film.dataset.tall : film.dataset.wide) + ext;
    const saveData = navigator.connection && navigator.connection.saveData;
    if (!saveData) film.src = src;

    let scene = -1;
    let userPaused = calm || !!saveData;
    const showScene = (n) => {
      if (n === scene) return;
      scene = n;
      $$('.ov', hero).forEach((o) => o.classList.toggle('on', +o.dataset.scene === n));
      chapters.forEach((b, i) => b.classList.toggle('on', i === n));
      if (n === 0) { const p = $('.ov-pct', hero); countUp(p, +p.dataset.to, 1400); }
    };
    const tick = () => {
      const t = film.currentTime || 0;
      let n = CUTS.findIndex((c, i) => t >= c && t < CUTS[i + 1]);
      if (n < 0) n = 0;
      // Cards leave just before each dissolve, so they never float over the wrong scene.
      const leaving = !film.paused && (t > CUTS[n + 1] - 0.55 || t < 0.35);
      if (leaving) { $$('.ov.on', hero).forEach((o) => o.classList.remove('on')); scene = -1; }
      else showScene(n);
      chapters.forEach((b, i) => b.querySelector('i').style.setProperty('--f', i < n ? 1 : i > n ? 0 : ((t - CUTS[i]) / (CUTS[i + 1] - CUTS[i])).toFixed(3)));
      if (!film.paused) requestAnimationFrame(tick);
    };
    const setPaused = (p) => {
      toggle.classList.toggle('paused', p);
      toggle.setAttribute('aria-label', p ? 'Play the film' : 'Pause the film');
    };
    const play = () => {
      if (!film.getAttribute('src')) film.src = src;
      film.play().catch(() => setPaused(true));
    };
    film.addEventListener('play', () => { setPaused(false); tick(); });
    film.addEventListener('pause', () => setPaused(true));
    toggle.addEventListener('click', () => {
      if (film.paused) { userPaused = false; play(); } else { userPaused = true; film.pause(); }
    });
    chapters.forEach((b, i) => b.addEventListener('click', () => {
      film.currentTime = CUTS[i] + 0.45;
      scene = -1; userPaused = false; play(); tick();
    }));
    // Play only while the hero is on screen.
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (!userPaused) play(); } else film.pause();
    }, { threshold: 0.15 }).observe(hero);
    if (userPaused) { setPaused(true); showScene(0); }

    // Scrolling away shrinks the film into a rounded frame and lifts the words off.
    if (!calm) {
      let ticking = false;
      addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          hero.style.setProperty('--s', Math.min(1, Math.max(0, scrollY / innerHeight)).toFixed(3));
        });
      }, { passive: true });
    }
  }
  /* ---------- lower sections: everything reacts to you ---------- */
  {
    const fine = matchMedia('(pointer: fine)').matches;

    // Ribbons lean and speed up with how fast you scroll, then settle.
    const ribbons = $('.ribbons');
    if (ribbons && !calm) {
      const anims = $$('.ribbon', ribbons).map((r) => r.getAnimations()[0]).filter(Boolean);
      let lastY = scrollY, v = 0, raf = 0, seen = false;
      const loop = () => {
        const dy = scrollY - lastY;
        lastY = scrollY;
        v += (Math.max(-1, Math.min(1, dy / 40)) - v) * 0.12;
        ribbons.style.setProperty('--v', v.toFixed(3));
        anims.forEach((a) => { a.playbackRate = 1 + v * 6; });
        raf = seen ? requestAnimationFrame(loop) : 0;
      };
      new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) { lastY = scrollY; raf = requestAnimationFrame(loop); } }).observe(ribbons);
    }

    // Statement: [[who:scene]] markers become little photos that open as the words light up.
    $$('#statement .dim').forEach((w) => {
      w.innerHTML = w.innerHTML.replace(/\[\[(\w+):(\w+)\]\]/g, (_, who, scene) => `<span class="pill-img"><i>${draw(who, scene)}</i></span>`);
    });

    // Story: the big numeral and the phone's angle follow the step in view.
    const story = $('.story');
    if (story && steps.length) {
    const nums = $$('.story-num span');
    const syncStory = () => {
      const i = steps.findIndex((s) => s.classList.contains('on'));
      story.dataset.step = String(Math.max(0, i));
      nums.forEach((n, j) => n.classList.toggle('on', j === i));
    };
    new MutationObserver(syncStory).observe(steps[0].parentElement, { subtree: true, attributes: true, attributeFilter: ['class'] });
    syncStory();
    }

    // Spotlight and tilt on feature tiles and safety cards.
    if (fine && !calm) {
      $$('.tile, .sitem').forEach((el) => {
        const tilt = el.classList.contains('tile');
        el.addEventListener('pointermove', (e) => {
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
          el.style.setProperty('--mx', `${x * 100}%`);
          el.style.setProperty('--my', `${y * 100}%`);
          if (tilt) el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 6}deg) rotateY(${(x - 0.5) * 8}deg) translateY(-4px)`;
        });
        el.addEventListener('pointerleave', () => { if (tilt) el.style.transform = ''; });
      });
    }

    // Features: a live 24-hour countdown, and the comment types itself out.
    const timer = $('.t-e .ring b');
    if (timer) {
      let left = 14 * 3600 + 52 * 60 + 9;
      const pad = (n) => String(n).padStart(2, '0');
      const paint = () => { timer.innerHTML = `${Math.floor(left / 3600)}h ${pad(Math.floor(left / 60) % 60)}m<small>${pad(left % 60)}s</small>`; };
      paint();
      if (!calm) setInterval(() => { left = left > 0 ? left - 1 : 24 * 3600; paint(); }, 1000);
    }
    const cmt = $('.t-a .mini-cmt');
    if (cmt && !calm) {
      const text = cmt.textContent.trim();
      cmt.innerHTML = '<span class="caret"></span>';
      new IntersectionObserver(([e], o) => {
        if (!e.isIntersecting) return;
        o.disconnect();
        let n = 0;
        const step = () => { n++; cmt.innerHTML = `${text.slice(0, n)}<span class="caret"></span>`; if (n < text.length) setTimeout(step, 28 + Math.random() * 40); };
        setTimeout(step, 600);
      }, { threshold: 0.6 }).observe(cmt);
    }

    // FAQ: open and close with a smooth height change.
    $$('.faq details').forEach((d) => {
      const sum = $('summary', d), body = $('p', d);
      sum.addEventListener('click', (e) => {
        if (calm) return;
        e.preventDefault();
        if (d.open) {
          body.animate([{ height: `${body.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.4,0,.2,1)' }).finished.then(() => { d.open = false; });
          d.removeAttribute('data-open');
        } else {
          d.open = true;
          body.animate([{ height: '0px', opacity: 0 }, { height: `${body.offsetHeight}px`, opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
      });
    });

    // Finale: hearts drift up, and the button leans toward your cursor.
    const rise = $('.finale .rise');
    if (rise && !calm) {
      rise.innerHTML = Array.from({ length: 16 }, () => {
        const s = 10 + Math.random() * 22;
        return `<i style="left:${Math.random() * 100}%;--s:${s}px;--d:${9 + Math.random() * 10}s;--w:-${Math.random() * 18}s;--x:${(Math.random() - 0.5) * 160}px;--r:${(Math.random() - 0.5) * 120}deg;opacity:${0.3 + s / 60}">${icon('heart')}</i>`;
      }).join('');
    }
    const cta = $('.finale .btn-light');
    if (cta && fine && !calm) {
      const fin = $('.finale');
      fin.addEventListener('pointermove', (e) => {
        const r = cta.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy);
        if (d < 180) { const k = (1 - d / 180) * 0.35; cta.style.transform = `translate(${dx * k}px, ${dy * k}px) scale(${1 + k * 0.2})`; }
        else cta.style.transform = '';
      });
      fin.addEventListener('pointerleave', () => { cta.style.transform = ''; });
    }
  }
}
