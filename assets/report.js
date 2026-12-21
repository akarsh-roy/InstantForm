/* OnceWhile: the free report. Every number on the page is counted from one file of raw answers,
   reports/<id>.json, where <id> comes from the address (report.html?r=<id>). Without one, it shows the sample. */
(() => {
  'use strict';

  const main = document.getElementById('report');
  if (!main) return;

  const asked = new URLSearchParams(location.search).get('r') || 'sample';
  const id = /^[a-z0-9-]{1,64}$/i.test(asked) ? asked.toLowerCase() : 'sample';

  /* ---------- small helpers ---------- */
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else n.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return n;
  }
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const word = (n) => NUM[n] || String(n);
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  const ordinal = (n) => ORD[n - 1] || `number ${n}`;
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${word(n)} times`);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const quote = (s) => `“${s}”`;
  const and = (items) =>
    items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

  let folio = 0;
  function sheet(id, labelId, left, right, extra) {
    return h('article', { class: 'sheet' + (extra ? ' ' + extra : ''), id, 'aria-labelledby': labelId },
      h('section', { class: 'sheet__page' }, left, h('p', { class: 'folio', 'aria-hidden': 'true', text: String(++folio) })),
      h('div', { class: 'sheet__page' }, right, h('p', { class: 'folio', 'aria-hidden': 'true', text: String(++folio) })));
  }

  /* ---------- counting ---------- */
  function count(d) {
    const you = d.business.name;
    const answers = d.answers;
    const total = answers.length;
    const has = (a, n) => a.named.includes(n);
    const tally = new Map();
    for (const a of answers) for (const n of new Set(a.named)) tally.set(n, (tally.get(n) || 0) + 1);
    const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!tally.has(you)) ranked.push([you, 0]);
    const lead = ranked.find(([n]) => n !== you) || ['another business', 0];
    const perEngine = d.engines.map((name, e) => {
      const list = answers.filter((a) => a.e === e).sort((a, b) => a.q - b.q || a.try - b.try);
      return {
        name,
        list,
        you: list.filter((a) => has(a, you)).length,
        lead: list.filter((a) => has(a, lead[0])).length,
      };
    });
    const perQ = d.questions.map((q, i) => {
      const list = answers.filter((a) => a.q === i);
      const firsts = new Map();
      for (const a of list) if (a.named[0]) firsts.set(a.named[0], (firsts.get(a.named[0]) || 0) + 1);
      const top = [...firsts.entries()].sort((a, b) => b[1] - a[1])[0];
      return { ...q, i, n: list.length, you: list.filter((a) => has(a, you)).length, first: top ? top[0] : 'Nobody' };
    });
    return {
      you, total, has, ranked, lead, perEngine, perQ,
      youN: tally.get(you) || 0,
      rank: ranked.findIndex(([n]) => n === you) + 1,
    };
  }

  /* ---------- 1. the answer, with the client missing from it ---------- */
  function answerSheet(d, s) {
    const snap = d.snapshot;
    const engine = d.engines[snap.e];
    const question = d.questions[snap.q].text;
    const a = d.answers.find((x) => x.e === snap.e && x.q === snap.q && x.try === snap.try) || { named: [] };
    const at = new Date(snap.at);
    let when = '';
    if (!Number.isNaN(at.getTime())) {
      const opts = { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' };
      if (snap.tz) opts.timeZone = snap.tz;
      try { when = new Intl.DateTimeFormat('en-US', opts).format(at); } catch (err) { when = at.toDateString(); }
    }
    const pos = a.named.indexOf(s.you) + 1;
    const verdict = pos
      ? `${engine} named you ${ordinal(pos)} of ${word(a.named.length)}.`
      : `${engine} named ${word(a.named.length)} ${d.business.kind}. ${s.you} wasn’t one of them.`;
    const neverNamed = s.perEngine.filter((x) => x.you === 0).length;
    const row = (label, n, of, weight) =>
      h('tr', null,
        h('th', { scope: 'row', text: label }),
        h('td', null, h('span', { class: `n ${weight}`, text: String(n) }), h('span', { class: 'of', text: ` of ${of}` })));
    const missing = pos ? null : h('p', { class: 'missing' }, s.you, h('span', { text: 'Not named' }));

    const left = [
      d.sample ? h('p', { class: 'note', text: 'Sample report. Every business in it is made up.' }) : null,
      h('p', { class: 'asked' },
        h('span', { class: 'asked__q', text: quote(question) }),
        h('span', { class: 'asked__meta', text: `Asked on ${engine}${when ? `, ${when}` : ''}, from ${d.run.from}` })),
      h('h1', { class: 'verdict', id: 'verdict', text: verdict }),
      h('p', { class: 'context' },
        (d.context || []).map((c, i) => [
          i ? ' ' : '',
          c.text.replace(/\.$/, ''),
          ' (',
          h('a', { href: c.url, target: '_blank', rel: 'noopener', text: c.source }),
          ').',
        ])),
      h('table', { class: 'recap' },
        h('caption', { class: 'vh', text: 'Your numbers at a glance' }),
        h('tbody', null,
          row('Answers that named you', s.youN, s.total, 'n1'),
          row('AI engines that never named you', neverNamed, d.engines.length, 'n2'),
          row(`${s.lead[0]}, named most`, s.lead[1], s.total, 'n3'))),
    ];

    const right = snap.image
      ? h('figure', { class: 'shot' },
          h('img', { src: snap.image, alt: snap.imageAlt || `Screenshot of ${engine}’s answer to ${quote(question)}` }),
          missing,
          h('figcaption', { text: `Screenshot of ${engine}’s answer${when ? `, ${when}` : ''}, asked from ${d.run.from}.` }))
      : h('figure', { class: 'answer' },
          snap.excerpt ? h('blockquote', { class: 'answer__text' }, h('p', { text: snap.excerpt })) : null,
          h('ol', { class: 'answer__names' },
            a.named.map((n, i) =>
              h('li', { class: n === s.you ? 'is-you' : null },
                h('span', { class: 'answer__n', text: String(i + 1) }),
                h('span', { text: n })))),
          missing,
          h('figcaption', { text: `${engine}’s answer${when ? `, ${when}` : ''}, asked from ${d.run.from}. Recorded as text; the full answer is longer.` }));

    return sheet('answer', 'verdict', left, right, 'sheet--first');
  }

  /* ---------- 2. how often each business was named ---------- */
  function rankSheet(d, s) {
    const max = Math.max(1, ...s.ranked.map(([, c]) => c));
    const item = (r, n, c) => {
      const isYou = n === s.you;
      return h('li', { class: isYou ? 'is-you' : null, 'data-tip': `${n}: named in ${c} of ${s.total} answers` },
        h('span', { class: 'rank__n', text: String(r) }),
        h('span', { class: 'rank__name', text: isYou ? `${n} (you)` : n }),
        h('span', { class: 'rank__val', text: `${pct(c, s.total)}%` }),
        h('span', { class: 'rank__bar', 'aria-hidden': 'true' }, h('i', { style: `width:${((100 * c) / max).toFixed(2)}%` })));
    };
    const top = s.ranked.slice(0, 5).map(([n, c], i) => item(i + 1, n, c));
    if (s.rank > 5) {
      const between = s.rank - 6;
      if (between > 0) {
        top.push(h('li', { class: 'rank__gap', text: `${cap(word(between))} more ${between === 1 ? 'business' : d.business.kind} in between` }));
      }
      top.push(item(s.rank, s.you, s.youN));
    }
    const named = s.ranked.filter(([n, c]) => n !== s.you && c > 0).length;
    const left = [
      h('h2', { id: 'rank-title', text: s.youN
        ? `AI named you in ${s.youN} of ${s.total} answers. ${s.lead[0]} got ${s.lead[1]}.`
        : `AI didn’t name you in any of ${s.total} answers.` }),
      h('p', { class: 'copy', text: `We asked ${word(d.questions.length)} questions your customers ask, on ${word(d.engines.length)} AI engines, ${word(d.run.tries)} times each.` }),
      h('p', { class: 'copy', text: s.youN
        ? `That puts you ${ordinal(s.rank)} of the ${word(named + 1)} ${d.business.kind} AI named.`
        : `AI named ${word(named)} other ${d.business.kind} instead.` }),
    ];
    const right = h('ol', { class: 'rank', 'aria-label': 'Share of answers that named each business' }, top);
    return sheet('named', 'rank-title', left, right);
  }

  /* ---------- 3. each engine, one dot per answer ---------- */
  function engineSheet(d, s) {
    const never = s.perEngine.filter((x) => x.you === 0).map((x) => x.name);
    const title = never.length === d.engines.length
      ? 'No AI engine named you.'
      : never.length === 0 ? 'Every AI engine named you at least once.' : `${and(never)} never named you.`;
    const best = [...s.perEngine].sort((a, b) => b.you - a.you)[0];
    let bestLine = '';
    if (best && best.you > 0) {
      const hitQs = [...new Set(best.list.filter((a) => s.has(a, s.you)).map((a) => d.questions[a.q].text))];
      bestLine = `${best.name} named you ${times(best.you)}`;
      if (hitQs.length === 1) bestLine += `${best.you === 2 ? ', both times' : best.you > 2 ? ', every time' : ''} for ${quote(hitQs[0])}`;
      bestLine += '.';
    }
    const shortLead = s.lead[0];
    const dot = (cls, tip) => h('span', { class: `dot-mark${cls ? ' ' + cls : ''}`, 'data-tip': tip });
    const strip = (x, who, cls, label) => {
      const groups = d.questions.map((q, qi) =>
        h('span', { class: 'strip__q' },
          x.list.filter((a) => a.q === qi).map((a) => {
            const hit = s.has(a, who);
            return dot(hit ? cls : '', `${quote(q.text)}, try ${a.try}: ${hit ? `named ${who === s.you ? 'you' : who}` : `did not name ${who === s.you ? 'you' : who}`}`);
          })));
      const n = x.list.filter((a) => s.has(a, who)).length;
      return h('div', { class: 'strip-row' },
        h('div', { class: 'strip', role: 'img', 'aria-label': `${x.name}: ${label} in ${n} of ${x.list.length} answers` }, groups),
        h('span', { class: 'strip__count' }, h('b', { text: String(n) }), ` of ${x.list.length}`));
    };
    const left = [
      h('h2', { id: 'engines-title', text: title }),
      bestLine ? h('p', { class: 'copy', text: bestLine }) : null,
      h('p', { class: 'copy', text: `Each dot is one answer: ${word(d.questions.length)} questions, ${word(d.run.tries)} tries each, on every engine.` }),
      h('ul', { class: 'legend' },
        h('li', null, dot('you', ''), 'Named you'),
        h('li', null, dot('other', ''), `Named ${shortLead}`),
        h('li', null, dot('', ''), 'Not named')),
    ];
    const right = h('div', { class: 'engines' },
      s.perEngine.map((x) =>
        h('section', { class: 'engine', 'aria-label': x.name },
          h('h3', { class: 'engine__name', text: x.name }),
          strip(x, s.you, 'you', 'named you'),
          strip(x, s.lead[0], 'other', `named ${s.lead[0]}`))));
    // the legend's dots are pictures of the key, not answers
    left[3].querySelectorAll('[data-tip]').forEach((n) => n.removeAttribute('data-tip'));
    return sheet('engines', 'engines-title', left, right);
  }

  /* ---------- 4. the questions ---------- */
  function questionSheet(d, s) {
    const short = d.questions.find((q) => q.kind === 'short');
    const long = d.questions.find((q) => q.kind === 'long');
    const longHits = s.perQ.filter((q) => q.kind === 'long').reduce((sum, q) => sum + q.you, 0);
    let tail = '';
    if (s.youN > 0 && longHits * 2 >= s.youN) tail = ` ${cap(word(longHits))} of your ${word(s.youN)} mentions came from full questions.`;
    else if (s.youN > 0) tail = ' Most of your mentions came from short searches.';
    const left = [
      h('h2', { id: 'questions-title', text: 'People ask AI the way they’d ask a neighbor.' }),
      h('p', { class: 'copy', text: `We asked short searches${short ? `, like ${quote(short.text)},` : ''} and full questions${long ? `, like ${quote(long.text)}` : ''}.${tail}` }),
    ];
    const right = h('div', { class: 'table-wrap' },
      h('table', { class: 'qtable' },
        h('caption', { class: 'vh', text: 'The questions we asked, who AI named first, and how often it named you' }),
        h('thead', null, h('tr', null,
          h('th', { scope: 'col', text: 'Question' }),
          h('th', { scope: 'col', text: 'Named first most often' }),
          h('th', { scope: 'col', class: 'num', text: 'You' }))),
        h('tbody', null, s.perQ.map((q) =>
          h('tr', null,
            h('th', { scope: 'row' }, quote(q.text), h('span', { class: 'kind', text: q.kind === 'long' ? 'Full question' : 'Short search' })),
            h('td', { text: q.first }),
            h('td', { class: 'num' + (q.you ? ' hit' : ''), text: `${q.you} of ${q.n}` }))))));
    return sheet('questions', 'questions-title', left, right);
  }

  /* ---------- 5. why the others are named ---------- */
  function compareSheet(d, s) {
    const c = d.compare;
    const left = [
      h('h2', { id: 'compare-title', text: `Why AI picks ${s.lead[0]}` }),
      h('p', { class: 'copy', text: `AI names the businesses it can read the most about, in the most places, recently. Here is where the most-named ${d.business.kind} are ahead of you.` }),
    ];
    const right = h('div', { class: 'table-wrap' },
      h('table', { class: 'compare' },
        h('caption', { class: 'vh', text: `How ${s.you} compares with the most-named ${d.business.kind}` }),
        h('thead', null, h('tr', null,
          h('th', { scope: 'col', text: 'What we checked' }),
          c.columns.map((name, i) => h('th', { scope: 'col', class: 'num' + (i === 0 ? ' you' : ''), text: i === 0 ? 'You' : name })))),
        h('tbody', null, c.rows.map((r) =>
          h('tr', null,
            h('th', { scope: 'row', text: r.label }),
            r.values.map((v, i) => h('td', { class: 'num' + (i === 0 ? ' you' : ''), text: String(v) })))))));
    return sheet('compare', 'compare-title', left, right);
  }

  /* ---------- 6. what to fix, in order ---------- */
  function fixSheet(d) {
    const left = [
      h('h2', { id: 'fixes-title', text: 'Fix these first' }),
      h('p', { class: 'copy', text: 'In order of how much each should move your number, for the effort it takes.' }),
    ];
    const right = h('ol', { class: 'fixes' },
      d.fixes.map((f) =>
        h('li', null,
          h('h3', { text: f.title }),
          h('p', { text: f.why }),
          h('p', { class: 'effort', text: `Effort: ${f.effort}` }))));
    return sheet('fixes', 'fixes-title', left, right);
  }

  /* ---------- 7. the close ---------- */
  function closeSheet(d, s) {
    const ct = d.contact || {};
    const booking = ct.booking && /^https:\/\//.test(ct.booking) ? ct.booking : null;
    const mail = ct.email ? `mailto:${ct.email}?subject=${encodeURIComponent(`${ct.subject || 'My AI report'}: ${s.you}`)}` : null;
    const left = [
      h('h2', { id: 'call-title', text: 'We can do all of this for you.' }),
      h('p', { class: 'copy', text: `We make the changes, then ask the same ${word(d.questions.length)} questions on all ${word(d.engines.length)} engines every month, so you can watch your number move.` }),
      h('p', { class: 'copy', text: 'This report is free, and so is the call.' }),
    ];
    const right = [
      h('div', { class: 'call' },
        booking
          ? h('a', { class: 'btn', href: booking, target: '_blank', rel: 'noopener', text: 'Book a 15-minute call' })
          : mail ? h('a', { class: 'btn', href: mail, text: 'Email us to book a call' }) : null,
        h('p', { class: 'call__alt', text: ct.email
          ? `Or write to ${ct.email}, or reply to the email this report came in.`
          : 'Or reply to the email this report came in.' })),
      h('div', { class: 'method' },
        h('h3', { text: 'How we made this report' }),
        h('p', { text: `We asked ${word(d.questions.length)} questions on ${word(d.engines.length)} AI engines, ${word(d.run.tries)} times each, from ${d.run.from}, on ${d.run.dates}. AI answers change from one try to the next, so we count how often each business is named instead of trusting a single answer.` }),
        (d.sources || []).length
          ? [h('h3', { class: 'method__sources', text: 'Sources' }),
             h('ol', { class: 'sources' }, d.sources.map((x) => h('li', null, h('a', { href: x.url, target: '_blank', rel: 'noopener', text: x.text }))))]
          : null),
    ];
    return sheet('call', 'call-title', left, right);
  }

  /* ---------- tooltips for the bars and dots ---------- */
  function wireTips() {
    const tip = h('div', { class: 'tip', role: 'tooltip', hidden: true });
    document.body.append(tip);
    let cur = null;
    const hide = () => { cur = null; tip.hidden = true; };
    main.addEventListener('pointerover', (e) => {
      const t = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
      if (!t || t === cur || !t.getAttribute('data-tip')) return;
      cur = t;
      tip.textContent = t.getAttribute('data-tip');
      tip.hidden = false;
      const r = t.getBoundingClientRect();
      const w = tip.offsetWidth;
      const th = tip.offsetHeight;
      const x = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 12));
      let y = r.top - th - 8;
      if (y < 8) y = r.bottom + 8;
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    });
    main.addEventListener('pointerout', (e) => {
      const t = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
      if (t && !(e.relatedTarget instanceof Node && t.contains(e.relatedTarget))) hide();
    });
    addEventListener('scroll', () => { if (cur) hide(); }, { passive: true });
  }

  /* ---------- load ---------- */
  function render(d) {
    const s = count(d);
    document.title = `${d.sample ? 'Sample AI report' : `AI report for ${s.you}`} | OnceWhile`;
    main.replaceChildren(
      answerSheet(d, s),
      rankSheet(d, s),
      engineSheet(d, s),
      questionSheet(d, s),
      compareSheet(d, s),
      fixSheet(d, s),
      closeSheet(d, s));
    main.setAttribute('aria-busy', 'false');
    wireTips();
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView();
    }
  }

  function fail() {
    main.setAttribute('aria-busy', 'false');
    main.replaceChildren(
      h('div', { class: 'sheet sheet--first' },
        h('section', { class: 'sheet__page' },
          h('h1', { class: 'verdict', text: 'This report didn’t load.' }),
          h('p', { class: 'copy', text: 'The link may be mistyped or out of date. Check the address, or reply to the email it came in and we’ll send a fresh one.' }),
          h('p', { class: 'copy' }, h('a', { href: 'report.html', text: 'See the sample report' }))),
        h('div', { class: 'sheet__page', 'aria-hidden': 'true' })));
  }

  fetch(`reports/${id}.json`, { cache: 'no-cache' })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then(render)
    .catch((err) => {
      console.error(err);
      fail();
    });
})();
