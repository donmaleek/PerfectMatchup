// Sub-page interactions: compatibility calculator, full Vibe check, FAQ search, features counters.
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = window.pmDraw;
  const appLink = () => $('[data-app]')?.href || '#';
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const IMP = [['A little', 1], ['Somewhat', 10], ['A lot', 50]];
  const IMP_WORD = { 1: 'a little', 10: 'somewhat', 50: 'a lot' };
  const reveal = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); } }), { threshold: 0.2 });
  $$('.drow, .compare').forEach((el) => reveal.observe(el));

  const countTo = (el, to, ms = 1200, suffix = '') => {
    if (calm || !to) { el.textContent = `${to}${suffix}`; return; }
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      el.textContent = `${Math.round(to * (1 - (1 - k) ** 3))}${suffix}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const burst = (host) => {
    if (calm) return;
    for (let i = 0; i < 16; i++) {
      const h = document.createElement('span');
      h.className = 'burst';
      h.innerHTML = '<svg><use href="#i-heart"/></svg>';
      const a = (i / 16) * Math.PI * 2, d = 140 + Math.random() * 120;
      h.style.setProperty('--x', `${Math.cos(a) * d}px`);
      h.style.setProperty('--y', `${Math.sin(a) * d}px`);
      h.style.setProperty('--r', `${Math.random() * 120 - 60}deg`);
      host.appendChild(h);
      setTimeout(() => h.remove(), 1600);
    }
  };
  const seg = (name, opts, on) => `<div class="seg" role="group" aria-label="${name}">${opts.map(([label, v]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(on)}">${label}</button>`).join('')}</div>`;

  /* ---------- How it works: the compatibility calculator ---------- */
  const calc = $('#calc');
  if (calc) {
    const CQ = [
      { q: 'Dogs or cats?', o: ['Dogs', 'Cats'], alex: 0, alexImp: 50 },
      { q: 'Ideal Sunday?', o: ['Out exploring', 'Staying in'], alex: 0, alexImp: 10 },
      { q: 'Texting style?', o: ['All day', 'Save it for dates'], alex: 1, alexImp: 1 },
    ];
    const me = [{ a: 0, imp: 50 }, { a: 1, imp: 10 }, { a: 0, imp: 1 }];
    const qs = $('#calc-qs');
    qs.innerHTML = CQ.map((c, i) => `<div class="cq" data-i="${i}"><h3>${c.q}<small>Alex: <b>${c.o[c.alex]}</b> · matters ${IMP_WORD[c.alexImp]}</small></h3>
      <div class="cq-row"><span>Your answer</span>${seg(`Your answer: ${c.q}`, c.o.map((o, j) => [o, j]), me[i].a)}</div>
      <div class="cq-row"><span>Matters to you</span>${seg(`How much it matters: ${c.q}`, IMP, me[i].imp)}</div></div>`).join('');
    const fg = $('.calc-ring .fg', calc);
    let shown = 0;
    const update = () => {
      let aw = 0, at = 0, bw = 0, bt = 0;
      CQ.forEach((c, i) => {
        const same = me[i].a === c.alex;
        at += me[i].imp; if (same) aw += me[i].imp;
        bt += c.alexImp; if (same) bw += c.alexImp;
        $(`.cq[data-i="${i}"]`, qs).className = `cq ${same ? 'ok' : 'bad'}`;
      });
      const a = aw / at, b = bw / bt, pct = Math.round(Math.sqrt(a * b) * 100);
      fg.style.strokeDashoffset = 100 - pct;
      $('#calc-a').style.width = `${a * 100}%`;
      $('#calc-b').style.width = `${b * 100}%`;
      $('#calc-a-n').textContent = `${Math.round(a * 100)}%`;
      $('#calc-b-n').textContent = `${Math.round(b * 100)}%`;
      const el = $('#calc-pct'), from = shown, t0 = performance.now();
      shown = pct;
      if (calm) { el.textContent = `${pct}%`; return; }
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 700);
        el.textContent = `${Math.round(from + (pct - from) * (1 - (1 - k) ** 3))}%`;
        if (k < 1 && shown === pct) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    qs.addEventListener('click', (e) => {
      const b = e.target.closest('.seg button');
      if (!b) return;
      const i = +b.closest('.cq').dataset.i, row = b.closest('.cq-row');
      $$('button', b.parentNode).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (row === row.parentNode.children[1]) me[i].a = +b.dataset.v; else me[i].imp = +b.dataset.v;
      update();
    });
    // Fill the ring when the calculator scrolls into view.
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { update(); o.disconnect(); } }, { threshold: 0.3 }).observe(calc);
  }

  /* ---------- Vibe check: 8 questions, ranked demo matches ---------- */
  const vc = $('#vc');
  if (vc) {
    const VQ = [
      ['Perfect first date?', ['Street food crawl', 'Candlelit dinner'], ['Loud, fun, spontaneous', 'Quiet, cosy, unhurried']],
      ['Weekend energy?', ['Sunrise hike', 'Sleep in, then brunch'], ['Out the door by 7', 'Nothing before 10']],
      ['Your Friday night?', ['Front row at a gig', 'Couch and a film'], ['The louder the better', 'Blanket required']],
      ['Dream trip?', ['Backpacking, no plan', 'One city, done properly'], ['Hostels and surprises', 'Good hotel, great dinners']],
      ['How do you text?', ['Texting all day', 'Save it for the date'], ['Memes at 2am', 'Quality over quantity']],
      ['Pick a pet', ['Dog', 'Cat'], ['Walks in the rain', 'Independent company']],
      ['Love language?', ['Doing things together', 'Words and little notes'], ['Adventures, shared', 'Said, and meant']],
      ['Sunday morning?', ['Farmers market run', 'Pancakes in bed'], ['Coffee to go', 'No alarm, no plans']],
    ];
    // Each demo profile: answers and how much each one matters to them.
    const PEOPLE = [
      { who: 'leo', scene: 'city', name: 'Leo', age: 30, a: [0, 0, 1, 0, 1, 0, 0, 0], imp: [10, 50, 1, 10, 1, 10, 50, 1] },
      { who: 'zoe', scene: 'concert', name: 'Zoe', age: 25, a: [0, 1, 0, 0, 0, 1, 0, 1], imp: [10, 1, 50, 10, 10, 1, 10, 1] },
      { who: 'hana', scene: 'mountain', name: 'Hana', age: 28, a: [1, 0, 1, 0, 1, 1, 0, 0], imp: [1, 50, 10, 10, 10, 1, 10, 10] },
      { who: 'malik', scene: 'concert', name: 'Malik', age: 29, a: [1, 1, 0, 1, 1, 0, 1, 1], imp: [50, 10, 10, 1, 1, 10, 10, 10] },
      { who: 'amara', scene: 'beach', name: 'Amara', age: 27, a: [0, 1, 0, 0, 0, 0, 1, 1], imp: [10, 10, 10, 50, 1, 1, 10, 1] },
      { who: 'priya', scene: 'beach', name: 'Priya', age: 28, a: [1, 1, 1, 1, 0, 1, 1, 1], imp: [10, 10, 50, 10, 1, 10, 10, 50] },
    ];
    const TYPES = [
      [7, 'Main character', 'You say yes first and work out the details later. Life with you is never boring.'],
      [5, 'The spark', 'Up for anything, as long as there is a good story at the end of it.'],
      [3, 'Best of both', 'Half adventure, half blanket. You can do a big night and a quiet one, and mean both.'],
      [0, 'The slow burn', 'Cosy, thoughtful and unhurried. The kind of person people fall for slowly, then completely.'],
    ];
    const intro = vc.innerHTML;
    let ans = [], cur = null, busy = false;

    const score = (p) => {
      // Your side: how many of their answers you'd be happy with, weighted by what matters to you.
      // Their side: the same, weighted by what matters to them. "A little" means either answer is fine.
      let aw = 0, at = 0, bw = 0, bt = 0, shared = [];
      ans.forEach((x, i) => {
        const same = p.a[i] === x.a;
        if (same) shared.push(VQ[i][1][x.a]);
        at += x.imp; if (same || x.imp === 1) aw += x.imp;
        bt += p.imp[i]; if (same || p.imp[i] === 1) bw += p.imp[i];
      });
      const pct = Math.round(Math.sqrt((aw / at) * (bw / bt)) * 100);
      return { p, pct: Math.max(38, Math.min(99, pct)), shared };
    };

    const ask = () => {
      const i = ans.length;
      if (i === VQ.length) return results();
      const [q, o, sub] = VQ[i];
      cur = { a: null, imp: null };
      vc.innerHTML = `<div class="vq">
        <div class="vq-top"><button type="button" class="vq-back">${i ? '← Back' : '← Intro'}</button><div class="vq-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${VQ.length}" aria-valuenow="${i}" aria-label="Progress"><i style="width:${(i / VQ.length) * 100}%"></i></div><span class="vq-n">${i + 1} of ${VQ.length}</span></div>
        <h2 tabindex="-1">${q}</h2>
        <div class="vq-opts">${o.map((t, j) => `<button type="button" class="vq-opt" data-j="${j}" aria-pressed="false"><kbd>${'AB'[j]}</kbd><b>${t}</b><small>${sub[j]}</small></button>`).join('')}</div>
        <div class="vq-imp" aria-hidden="true"><span>How much does it matter?</span>${seg('How much it matters', IMP.map(([l, v], k) => [`<kbd>${k + 1}</kbd> ${l}`, v]), null)}</div>
      </div>`;
      requestAnimationFrame(() => { $('.vq-bar i', vc).style.width = `${((i + 0.5) / VQ.length) * 100}%`; });
      $('h2', vc).focus({ preventScroll: true });
    };

    const pickA = (j) => {
      if (busy || !cur) return;
      cur.a = j;
      $$('.vq-opt', vc).forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.j === j)));
      $('.vq-opts', vc).classList.add('chosen');
      const imp = $('.vq-imp', vc);
      imp.classList.add('show');
      imp.removeAttribute('aria-hidden');
      if (cur.imp != null) next();
    };
    const pickImp = (v) => {
      if (busy || !cur || cur.a == null) return;
      cur.imp = v;
      $$('.vq-imp button', vc).forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === v)));
      next();
    };
    const next = () => {
      busy = true;
      setTimeout(() => { busy = false; ans.push(cur); ask(); }, calm ? 0 : 380);
    };

    const results = () => {
      cur = null;
      const ranked = PEOPLE.map(score).sort((a, b) => b.pct - a.pct);
      const top = ranked[0];
      const bold = ans.filter((x) => x.a === 0).length;
      const [, type, blurb] = TYPES.find(([min]) => bold >= min);
      const s = top.shared.slice(0, 3);
      const list = s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s[s.length - 1]}` : s[0];
      const sharedLine = s.length ? `You both picked ${list.toLowerCase()}.` : 'Opposites attract: you disagree on almost everything, and still click.';
      vc.innerHTML = `<div class="vres">
        <span class="vtype">Your vibe <b>${type}</b></span>
        <h2 tabindex="-1">You're <em>${top.p.name}'s</em> kind of person.</h2>
        <p>${blurb}</p>
        <div class="vtop"><div class="qring"><svg class="r" viewBox="0 0 120 120"><defs><linearGradient id="qgrad" x2="1" y2="1"><stop offset="0" stop-color="#ffc83d"/><stop offset="1" stop-color="#ff4d80"/></linearGradient></defs><circle class="bg" cx="60" cy="60" r="56"/><circle class="fg" cx="60" cy="60" r="56" pathLength="100"/></svg><div class="qav">${draw(top.p.who, top.p.scene)}</div></div>
          <div><div class="big">0%</div><h3>${top.p.name}, ${top.p.age}</h3><p>${sharedLine}</p></div></div>
        <span class="eyebrow-sm" style="margin-top:30px">Everyone else</span>
        <ul class="vlist">${ranked.slice(1).map((r, k) => `<li style="--i:${k}"><span class="av">${draw(r.p.who, r.p.scene)}</span><span><b>${r.p.name}</b><small>${r.pct}%</small></span></li>`).join('')}</ul>
        <div class="qactions"><a class="btn btn-glow" href="${appLink()}">Get my real matches</a><button type="button" class="btn btn-line" id="vshare">Share my vibe</button><button type="button" class="btn btn-line" id="vredo">Retake</button></div>
      </div>`;
      countTo($('.big', vc), top.pct, 1400, '%');
      requestAnimationFrame(() => requestAnimationFrame(() => { $('.qring .fg', vc).style.strokeDashoffset = 100 - top.pct; }));
      burst($('.vtop', vc));
      $('h2', vc).focus({ preventScroll: true });
      $('#vredo').onclick = () => { ans = []; ask(); };
      $('#vshare').onclick = async (e) => {
        const text = `My Perfect Matchup vibe: ${type}. My top demo match: ${top.p.name}, ${top.pct}%. What's yours?`;
        const url = `${location.origin}/vibe-check`;
        const btn = e.currentTarget;
        try {
          if (navigator.share) await navigator.share({ title: 'Perfect Matchup Vibe check', text, url });
          else { await navigator.clipboard.writeText(`${text} ${url}`); btn.textContent = 'Copied!'; setTimeout(() => (btn.textContent = 'Share my vibe'), 1800); }
        } catch { /* share sheet closed */ }
      };
    };

    const start = () => {
      ans = [];
      ask();
      vc.closest('.vibe-stage').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    };
    vc.addEventListener('click', (e) => {
      if (e.target.closest('.vc-start')) return start();
      if (e.target.closest('.vq-back')) {
        if (!ans.length) { vc.innerHTML = intro; cur = null; return; }
        ans.pop(); return ask();
      }
      const o = e.target.closest('.vq-opt');
      if (o) return pickA(+o.dataset.j);
      const m = e.target.closest('.vq-imp button');
      if (m) pickImp(+m.dataset.v);
    });
    addEventListener('keydown', (e) => {
      if (!cur || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const k = e.key.toUpperCase();
      if (k === 'A' || k === 'B') pickA('AB'.indexOf(k));
      else if ('123'.includes(k) && k.length === 1) pickImp(IMP[+k - 1][1]);
    });
  }

  /* ---------- Features: counters and the daily-picks clock ---------- */
  const counters = $$('[data-count]');
  if (counters.length) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { countTo(e.target, +e.target.dataset.count, 1400); io.unobserve(e.target); } }), { threshold: 0.5 });
    counters.forEach((c) => io.observe(c));
  }
  $$('[data-tick]').forEach((el) => {
    let s = el.textContent.split(':').reduce((t, n) => t * 60 + +n, 0);
    const pad = (n) => String(n).padStart(2, '0');
    setInterval(() => {
      s = s > 0 ? s - 1 : 86399;
      el.textContent = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    }, 1000);
  });

  /* ---------- FAQ: search and topic filter ---------- */
  const list = $('#faq-list');
  if (list && $('#fq')) {
    const input = $('#fq');
    const items = $$('details', list).map((d) => ({ d, s: $('summary', d), q: $('summary', d).textContent, text: d.textContent.toLowerCase() }));
    const empty = $('.fempty');
    let cat = 'all';
    const apply = () => {
      const term = input.value.trim().toLowerCase();
      let n = 0;
      items.forEach(({ d, s, q, text }) => {
        const show = (cat === 'all' || d.dataset.cat === cat) && (!term || text.includes(term));
        d.hidden = !show;
        if (show) n++;
        const at = term ? q.toLowerCase().indexOf(term) : -1;
        s.innerHTML = at < 0 ? esc(q) : `${esc(q.slice(0, at))}<mark>${esc(q.slice(at, at + term.length))}</mark>${esc(q.slice(at + term.length))}`;
        if (term && show && !d.open && at < 0) d.open = true; // the match is in the answer: show it
      });
      if (empty) empty.hidden = n > 0;
    };
    input.addEventListener('input', apply);
    $$('.fcats button').forEach((b) => b.addEventListener('click', () => {
      cat = b.dataset.cat;
      $$('.fcats button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      apply();
    }));
    addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== input && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); input.focus(); }
      else if (e.key === 'Escape' && document.activeElement === input) { input.value = ''; apply(); }
    });
    // Arrive with ?q= to land on a search.
    const q0 = new URLSearchParams(location.search).get('q');
    if (q0) { input.value = q0; apply(); }
  }
}

// Pricing currency: shillings in Kenya (M-Pesa or card), US dollars elsewhere. Remembered between pages.
{
  const root = document.documentElement;
  let cur = null;
  try { cur = localStorage.getItem('pm_cur'); } catch {}
  if (!cur) {
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
    cur = tz === 'Africa/Nairobi' || /-KE$/i.test(navigator.language || '') ? 'KES' : 'USD';
  }
  const set = (c) => {
    root.dataset.cur = c;
    for (const b of document.querySelectorAll('[data-cur]')) if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.cur === c));
  };
  set(cur);
  for (const b of document.querySelectorAll('button[data-cur]')) {
    b.addEventListener('click', () => { set(b.dataset.cur); try { localStorage.setItem('pm_cur', b.dataset.cur); } catch {} });
  }
}
