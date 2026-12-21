/* OnceWhile: the scroll film, local edition.
   A fixed stage plays a short film whose clock (tau) is the scroll position, measured in
   viewport heights. Every frame is a pure function of tau, so scrolling back rewinds it.
   The story: in 2025, 6% of Americans asked AI for a local business; in 2026, 45%.
   Then the number gives way to a question: does ChatGPT know you? */
(() => {
  'use strict';

  const root = document.documentElement;
  const stage = document.querySelector('.stage');
  const canvas = stage ? stage.querySelector('.world') : null;
  const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
  if (!stage || !ctx) return;

  /* ---------- film timeline, in viewport heights of scroll ---------- */
  const T = {
    toAI: [0.45, 1.45],      // 2025 -> 2026: camera pulls back x3.16, count 6% -> 45%
    toAgents: [1.9, 2.9],    // 2026 -> "Does ChatGPT know you ?": again, as the line floods
    flood: [2.3, 2.98],      // the line widens until it is the whole screen
    fin: 3.4,                // the archive collapses into the dot, the line into the "!"
    finLen: 1.5,
    end: 5.25,
  };
  /* self-playing editions: <html data-play="flow"> glides through at reading pace;
     data-play="reel" moves faster and holds on each line, like cuts in a film */
  const PLAY = /^(flow|reel)$/.test(root.dataset.play || '') ? root.dataset.play : '';
  const FLOW = { speed: 0.34, beat: 0.8, rampIn: 1, rampOut: 1.6 }; // film-heights per second; seconds
  // <html data-hold="0.9"> gives a reel the same pause on every line, in seconds
  const HOLD = parseFloat(root.dataset.hold);
  const REEL = {
    speed: 0.7, // average speed of a move between holds
    stops: [
      { at: 0, hold: 1.4 }, // In 2025, 6% of Americans asked AI for a local business
      { at: 1.6, hold: 1.7 }, // In 2026, 45%
      { at: 3.1, hold: 1.9 }, // Does ChatGPT know you ?
      { at: T.end, hold: 0 }, // Know more, or else your competitor might!
    ].map((s) => (HOLD >= 0 && s.at < T.end ? { at: s.at, hold: HOLD } : s)),
  };
  const INTRO_MS = 2600;
  const LEAVE_MS = 700;
  const SMOOTH = 0.11;       // seconds; how heavily the film trails the scrollbar
  const DRIFT = 0.02;        // slow push-out while a stage holds

  /* ---------- easing ---------- */
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const outCubic = (t) => 1 - (1 - t) ** 3;
  const inCubic = (t) => t * t * t;
  const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const odd = (n) => (n % 2 ? n : n + 1);

  /* ---------- what the pages say: one AI answer to a local question, readable at the opening ---------- */
  const ESSAY = `
Who is the best emergency plumber in Austin? I need someone who can come today.

Here are three well-reviewed emergency plumbers in Austin that can usually come the same day. All three are licensed in Texas, answer the phone around the clock and cover most of the city.

Lakeview Rooter Co. is the name that comes up most often. It is open 24 hours, covers central and south Austin, and customers keep mentioning the same three things: a technician at the door within the hour, a price before any work starts, and a clean kitchen afterwards. It has more than 380 Google reviews with an average of 4.9 stars, and new ones arrive every week.

Bluebonnet Pipe & Drain is a strong choice for burst pipes, water heaters and slab leaks. Its website lists prices for common jobs and has a page for each neighborhood it serves, from Mueller to Circle C. Reviewers on Yelp praise its weekend availability and its habit of explaining the problem before fixing it.

Sixth Street Plumbing is a family business that has worked in East Austin since 1998. It appears in several local guides to the city’s best plumbers, offers free estimates for planned work, and is known for patient help with older houses and cast-iron drains.

If water is coming in right now, turn off the main shut-off valve before you call. In most Austin homes it sits near the front of the house, close to the street, or in the garage beside the water heater. Then switch off the water heater, open a tap at the lowest point of the house to drain the lines, and move anything valuable away from the leak.

When you call, describe what you see, when it started and whether the water is clean or dirty. Ask whether there is a call-out fee, whether the price is per hour or per job, and when the technician will arrive. A good emergency plumber gives you a time window and calls ahead.

Plumbers usually charge more at night and on weekends, so if the leak is under control, a morning visit can cost noticeably less. Ask for the price in writing before work begins, and keep photos of the damage for your insurer.

To check a plumber yourself, look for a current Texas license number on their website, recent reviews that describe jobs like yours, and clear opening hours. Businesses that publish their prices, service areas and emergency availability are easier to compare, and easier to recommend.

These suggestions are based on what the businesses publish on their own websites, on review sites and in local guides. Hours and response times change, so confirm them when you call.`;

  const PARAS = ESSAY.trim().split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim());
  const WORDS = PARAS.join(' ').split(' ');

  /* ---------- world geometry, in page units (an A-series page is 100 x 141.42) ---------- */
  const PW = 100;
  const PH = 141.42;
  const GUT = 3;                 // gutter inside a spread; the line runs down its middle
  const SW = PW * 2 + GUT;       // spread width
  const CW = SW + 14;            // grid cell
  const CH = PH + 13;
  const BOX = { x0: 10.5, x1: 89.5, y0: 12.5, y1: PH - 13 };
  const FONT = '"Mona Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const L1W = 440;               // texture widths, device px
  const L2W = 150;
  const L3W = 50;

  /* ---------- typesetting the pages ---------- */
  const measure = document.createElement('canvas').getContext('2d');
  let widths = new Map();
  function tw(text, size, weight) {
    const key = weight + ' ' + text;
    let w = widths.get(key);
    if (w === undefined) {
      measure.font = `${weight} 100px ${FONT}`;
      w = measure.measureText(text).width / 100;
      widths.set(key, w);
    }
    return w * size;
  }
  const take = (from, n) => {
    const out = [];
    for (let k = 0; k < n; k++) out.push(WORDS[(from + k) % WORDS.length]);
    return out;
  };

  // Sets words into lines inside a box; stops when the box is full.
  function flow(page, words, from, box, y, size, lead, weight, indent = 0) {
    const space = tw(' ', size, weight);
    let i = from;
    let line = '';
    let width = 0;
    let first = true;
    const push = () => {
      page.lines.push({ t: line, x: box.x0 + (first ? indent : 0), y, s: size, w: weight });
      y += lead;
      line = '';
      width = 0;
      first = false;
    };
    while (i < words.length) {
      if (y > box.y1) return { i, y, full: true };
      const word = words[i];
      const ww = tw(word, size, weight);
      const room = box.x1 - box.x0 - (first ? indent : 0);
      if (line && width + space + ww > room) {
        push();
        continue;
      }
      width = line ? width + space + ww : ww;
      line = line ? line + ' ' + word : word;
      i++;
    }
    if (line) push();
    return { i, y, full: false };
  }

  function layoutSpread(size) {
    const lead = size * 1.52;
    const pages = [{ lines: [], rects: [] }, { lines: [], rects: [] }];
    let p = 0;
    let y = BOX.y0 + size;
    for (let k = 0; k < PARAS.length; k++) {
      const words = PARAS[k].split(' ');
      let i = 0;
      let indent = k ? size * 2.2 : 0;
      while (i < words.length) {
        if (y > BOX.y1) {
          if (++p > 1) return null;
          y = BOX.y0 + size;
        }
        const r = flow(pages[p], words, i, BOX, y, size, lead, k ? 400 : 620, indent);
        if (r.i > i) indent = 0;
        i = r.i;
        y = r.y;
        if (r.full) {
          if (++p > 1) return null;
          y = BOX.y0 + size;
        }
      }
    }
    return pages;
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function layoutDoc(size, seed) {
    const r = rng(seed);
    const pg = { lines: [], rects: [] };
    const lead = size * 1.52;
    let at = (r() * WORDS.length) | 0;
    const ts = size * 1.9;
    let y = flow(pg, take(at, 5 + ((r() * 4) | 0)), 0, { ...BOX, x1: BOX.x1 - 14 }, BOX.y0 + ts, ts, ts * 1.12, 640).y;
    at += 12;
    y += lead * 0.3;
    pg.lines.push({ t: take(at, 3).join(' '), x: BOX.x0, y, s: size * 0.9, w: 520 });
    at += 3;
    y += lead * 1.7;
    while (y <= BOX.y1) {
      const n = 28 + ((r() * 46) | 0);
      const res = flow(pg, take(at, n), 0, BOX, y, size, lead, 400);
      at += n;
      y = res.y + lead * 0.5;
      if (res.full) break;
    }
    return pg;
  }

  function layoutList(size, seed) {
    const r = rng(seed);
    const pg = { lines: [], rects: [] };
    const lead = size * 1.52;
    let at = (r() * WORDS.length) | 0;
    const hs = size * 1.35;
    let y = BOX.y0 + hs;
    pg.lines.push({ t: take(at, 4).join(' '), x: BOX.x0, y, s: hs, w: 640 });
    at += 4;
    y += lead * 1.5;
    const ind = size * 1.7;
    while (y <= BOX.y1) {
      const n = 7 + ((r() * 16) | 0);
      pg.rects.push({ x: BOX.x0 + size * 0.15, y: y - size * 0.55, w: size * 0.42, h: size * 0.42 });
      const res = flow(pg, take(at, n), 0, { ...BOX, x0: BOX.x0 + ind }, y, size, lead, 400);
      at += n;
      y = res.y + lead * 0.4;
      if (res.full) break;
    }
    return pg;
  }

  function layoutTable(size, seed) {
    const r = rng(seed);
    const pg = { lines: [], rects: [] };
    const lead = size * 1.52;
    let at = (r() * WORDS.length) | 0;
    const hs = size * 1.35;
    let y = BOX.y0 + hs;
    pg.lines.push({ t: take(at, 5).join(' '), x: BOX.x0, y, s: hs, w: 640 });
    at += 5;
    y += lead * 1.1;
    const intro = flow(pg, take(at, 24), 0, BOX, y, size, lead, 400);
    at += 24;
    y = intro.y + lead * 0.9;
    const cols = [BOX.x0, BOX.x0 + 31, BOX.x0 + 47, BOX.x0 + 63, BOX.x1];
    const cell = (txt, c, weight) => {
      const x = c === 4 ? cols[4] - tw(txt, size, weight) : cols[c];
      pg.lines.push({ t: txt, x, y, s: size, w: weight });
    };
    ['Business', 'Rating', 'Reviews', 'Miles', 'Open'].forEach((h, c) => cell(h, c, 620));
    pg.rects.push({ x: BOX.x0, y: y + size * 0.6, w: BOX.x1 - BOX.x0, h: 0.24 });
    y += lead * 1.3;
    while (y <= BOX.y1) {
      cell(take(at, 1 + ((r() * 2) | 0)).join(' '), 0, 400);
      at += 2;
      cell((r() * 0.9 + 4.1).toFixed(1), 1, 400);
      cell(String(Math.round(r() * 860 + 12)), 2, 400);
      cell((r() * 9 + 0.4).toFixed(1), 3, 400);
      cell(r() < 0.45 ? '24 h' : r() < 0.5 ? '7–7' : '8–6', 4, 400);
      pg.rects.push({ x: BOX.x0, y: y + size * 0.62, w: BOX.x1 - BOX.x0, h: 0.1 });
      y += lead * 1.14;
    }
    return pg;
  }

  function layoutChat(size, seed) {
    const r = rng(seed);
    const pg = { lines: [], rects: [] };
    const lead = size * 1.52;
    let at = (r() * WORDS.length) | 0;
    let y = BOX.y0 + size;
    let you = true;
    while (y <= BOX.y1) {
      pg.lines.push({ t: you ? 'You' : 'AI', x: BOX.x0, y, s: size, w: 620 });
      y += lead;
      const n = you ? 7 + ((r() * 9) | 0) : 34 + ((r() * 48) | 0);
      const res = flow(pg, take(at, n), 0, BOX, y, size, lead, 400);
      at += n;
      y = res.y + lead * 0.9;
      you = !you;
      if (res.full) break;
    }
    return pg;
  }

  function layoutColumns(size, seed) {
    const r = rng(seed);
    const pg = { lines: [], rects: [] };
    const lead = size * 1.52;
    let at = (r() * WORDS.length) | 0;
    const hs = size * 1.6;
    const y = flow(pg, take(at, 7), 0, BOX, BOX.y0 + hs, hs, hs * 1.15, 640).y + lead * 0.8;
    at += 7;
    const mid = (BOX.x0 + BOX.x1) / 2;
    for (const b of [{ ...BOX, x1: mid - 2.2 }, { ...BOX, x0: mid + 2.2 }]) {
      let yy = y;
      while (yy <= b.y1) {
        const n = 26 + ((r() * 36) | 0);
        const res = flow(pg, take(at, n), 0, b, yy, size, lead, 400, size * 1.6);
        at += n;
        yy = res.y;
        if (res.full) break;
      }
    }
    return pg;
  }

  let LAYOUTS = [];
  function buildLayouts() {
    widths = new Map();
    let size = 1.5;
    let spread = null;
    for (let s = 2.7; s > 1.5; s -= 0.02) {
      spread = layoutSpread(s);
      if (spread) { size = s; break; }
    }
    if (!spread) spread = layoutSpread(1.5) || [{ lines: [], rects: [] }, { lines: [], rects: [] }];
    LAYOUTS = [
      spread[0], spread[1],
      layoutDoc(size, 11), layoutList(size, 23), layoutTable(size, 37),
      layoutChat(size, 41), layoutColumns(size, 53), layoutDoc(size, 67),
    ];
  }

  // which page sits where; the spread in the middle is the answer the film opens on
  function kindOf(i, j, side) {
    if (i === 0 && j === 0) return side;
    let h = Math.imul((i * 73856093) ^ (j * 19349663) ^ (side * 83492791), 0x9e3779b1);
    h ^= h >>> 15;
    return 2 + ((h >>> 0) % 6);
  }

  /* ---------- page textures, three sizes per document ---------- */
  function shrink(src, w) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.round((w * PH) / PW);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  function bakeSet(color) {
    return LAYOUTS.map((lay) => {
      const a = document.createElement('canvas');
      a.width = L1W;
      a.height = Math.round((L1W * PH) / PW);
      const g = a.getContext('2d');
      const k = L1W / PW;
      g.fillStyle = color;
      let font = '';
      for (const ln of lay.lines) {
        const f = `${ln.w} ${(ln.s * k).toFixed(2)}px ${FONT}`;
        if (f !== font) { g.font = f; font = f; }
        g.fillText(ln.t, ln.x * k, ln.y * k);
      }
      for (const rc of lay.rects) g.fillRect(rc.x * k, rc.y * k, Math.max(0.8, rc.w * k), Math.max(0.8, rc.h * k));
      const b = shrink(a, L2W);
      return [a, b, shrink(b, L3W)];
    });
  }
  let SETS = { ink: [], light: [] };
  function bakeSets() {
    const cs = getComputedStyle(root);
    SETS = {
      ink: bakeSet(cs.getPropertyValue('--tex-ink').trim() || '#0D0F1F'),
      light: bakeSet(cs.getPropertyValue('--tex-light').trim() || '#FFFFFF'),
    };
  }

  /* ---------- palette from the CSS tokens ---------- */
  const rgb = (hex) => {
    let h = String(hex).trim().replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mixRGB = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  let palA = null;
  let palB = null;
  let setA = [];
  let setB = [];
  let lineA = '#1F2EFF';
  let lineB = '#FFFFFF';
  function readPalette() {
    const cs = getComputedStyle(root);
    const v = (n) => cs.getPropertyValue(n).trim();
    const dark = v('--dark') === '1';
    const make = (ground, page, text, ta) => ({
      ground, page, text, ta,
      groundRGB: rgb(ground),
      pageRGB: rgb(page),
      tone: `rgb(${mixRGB(rgb(page), rgb(text), ta * 0.13).join(',')})`,
    });
    palA = make(v('--ground'), v('--paper'), dark ? v('--tex-light') : v('--tex-ink'), parseFloat(v('--page-alpha')) || 0.3);
    palB = make(v('--blue'), v('--blue-paper'), v('--tex-light'), parseFloat(v('--flood-alpha')) || 0.22);
    setA = dark ? SETS.light : SETS.ink;
    setB = SETS.light;
    lineA = v('--blue');
    lineB = v('--on-blue');
  }

  /* ---------- DOM ---------- */
  const spacer = document.querySelector('.film-spacer');
  const filmText = document.querySelector('.film-text');
  const topBar = document.querySelector('.top');
  const lockup = stage.querySelector('.lockup');
  const paper = stage.querySelector('.paper');
  const fin = stage.querySelector('.fin');
  const finLine = stage.querySelector('.fin__line');
  const bang = stage.querySelector('.bang');
  const spine = stage.querySelector('.spine');
  const dot = stage.querySelector('.dot');
  const cta = document.getElementById('cta');
  const srcEl = document.querySelector('.film-text__src');
  const skip = document.querySelector('.skip');
  const headerItems = [...document.querySelectorAll('.top .mark, .top .top__link, .play')].map((el) => ({ el, cx: 0, on: null }));

  let labels = [];
  let verbs = [[], []];
  let nouns = [[], []];
  let counts = [];
  let slots = [];
  let reels = [];
  let pcts = [];
  let qs = [];
  let qMarks = [];
  let finWords = [];

  function buildCount() {
    const el = lockup.querySelector('.lk-count');
    el.textContent = '';
    for (const k of [1, 0]) {
      const slot = document.createElement('span');
      slot.className = 'slot';
      slot.dataset.k = String(k);
      // an invisible in-flow digit gives the slot its baseline; the reel rolls above it
      const ghost = document.createElement('span');
      ghost.className = 'ghost';
      ghost.textContent = '0';
      slot.append(ghost);
      const reel = document.createElement('span');
      reel.className = 'reel';
      for (const d of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
        const s = document.createElement('span');
        s.textContent = String(d);
        reel.append(s);
      }
      slot.append(reel);
      el.append(slot);
    }
    const pct = document.createElement('span');
    pct.className = 'pct';
    pct.textContent = '%';
    el.append(pct);
    // the number gives way to the one nobody has counted for this business yet
    const q = document.createElement('span');
    q.className = 'q';
    const mark = document.createElement('span');
    mark.textContent = '?';
    q.append(mark);
    el.append(q);
  }

  function collect() {
    const copy = lockup.cloneNode(true);
    copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    paper.append(copy);
    const both = (sel) => [...lockup.querySelectorAll(sel), ...copy.querySelectorAll(sel)];
    labels = [0, 1, 2].map((i) => both(`.lk-word[data-i="${i}"]`));
    verbs = [0, 1].map((i) => both(`.lk-verb > span[data-s="${i}"]`));
    nouns = [0, 1].map((i) => both(`.lk-noun > span[data-s="${i}"]`));
    counts = both('.lk-count');
    slots = [0, 1].map((k) => both(`.slot[data-k="${k}"]`));
    reels = slots.map((list) => list.map((s) => s.querySelector('.reel')));
    pcts = both('.pct');
    qs = both('.q');
    qMarks = qs.map((q) => q.firstElementChild);
    finWords = [...fin.querySelectorAll('.fw > span:first-child')];
  }

  // write a style only when it changes
  const memo = new WeakMap();
  function css(el, prop, val) {
    let m = memo.get(el);
    if (!m) memo.set(el, (m = {}));
    if (m[prop] !== val) {
      m[prop] = val;
      el.style[prop] = val;
    }
  }
  const vars = {};
  function stageVar(name, val) {
    if (vars[name] !== val) {
      vars[name] = val;
      stage.style.setProperty(name, val);
    }
  }

  /* ---------- measurements ---------- */
  let vw = 0;
  let vh = 0;
  let W = 1;
  let H = 1;
  let dpr = 1;
  let layoutH = 0;
  let lineW = 1.5;
  let s1 = 1;
  let cols = 13;
  let rows = 11;
  let capRatio = 0.72;
  let lockupCY = 0;
  let lockupHH = 0;
  let zDot = -3;
  let stem = { x: 0, w: 8, dot: 9, base: 0, top: 0, bottom: 0 };
  let digits = { d340: 0.62, d780: 0.68, p340: 0.82, p780: 0.92, q340: 0.5, q780: 0.58 };

  function measureType() {
    const at = (w) => {
      measure.font = `${w} 100px ${FONT}`;
      let d = 0;
      for (const c of '0123456789') d = Math.max(d, measure.measureText(c).width);
      return {
        d: (d / 100) * 1.04,
        p: (measure.measureText('%').width / 100) * 1.04,
        q: (measure.measureText('?').width / 100) * 1.1,
      };
    };
    const a = at(340);
    const b = at(780);
    digits = { d340: a.d, d780: b.d, p340: a.p, p780: b.p, q340: a.q, q780: b.q };
    measure.font = `620 100px ${FONT}`;
    const m = measure.measureText('H');
    capRatio = m.actualBoundingBoxAscent ? m.actualBoundingBoxAscent / 100 : 0.72;
  }

  function measureFinale() {
    const r = bang.getBoundingClientRect();
    const fs = parseFloat(getComputedStyle(finLine).fontSize) || 64;
    const snap = (v) => Math.round(v * dpr) / dpr;
    const w = Math.max(2, snap(fs * 0.1));
    const d = Math.max(w, snap(r.width));
    const x = snap(r.left + r.width / 2);
    const base = snap(r.bottom);
    stem = { x, w, dot: d, base, top: base - fs * capRatio, bottom: base - d - fs * 0.085 };
    zDot = Math.log10((d * 1.4) / (cols * CW) / s1);
  }

  function layout() {
    const nw = window.innerWidth;
    const nh = window.innerHeight;
    if (!layoutH || nw !== vw || Math.abs(nh - layoutH) > 140) layoutH = nh;
    vw = nw;
    vh = nh;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(vw * dpr));
    H = Math.max(1, Math.round(vh * dpr));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    lineW = Math.max(1, Math.round(1.5 * dpr)) / dpr;
    // one spread fills about one screen, so each 10x in words is 10x in area
    s1 = Math.sqrt((vw * layoutH) / (CW * CH)) * (vw >= 720 ? 0.93 : 1);
    const s3 = s1 * 10 ** (-1 - DRIFT * T.fin);
    cols = odd(Math.ceil(vw / (CW * s3)) + 2);
    rows = odd(Math.ceil(vh / (CH * s3)) + 2);
    spacer.style.height = Math.round(T.end * layoutH + vh) + 'px';
    for (const h of headerItems) {
      const r = h.el.getBoundingClientRect();
      h.cx = r.left + r.width / 2;
      h.on = null;
    }
    const lr = lockup.getBoundingClientRect();
    lockupCY = lr.top + lr.height / 2;
    lockupHH = lr.height + 40;
    measureFinale();
  }

  /* ---------- the film, as functions of tau ---------- */
  const stageP = (t) => smoother(seg(t, T.toAI[0], T.toAI[1])) + smoother(seg(t, T.toAgents[0], T.toAgents[1]));
  const finU = (t) => seg(t, T.fin, T.fin + T.finLen);

  function camera(t, sp, u) {
    let ze;
    let ax = vw / 2;
    let ay = vh / 2;
    if (t < 0) ze = reduce ? 0 : Math.log10(4.2) * (1 - outCubic(seg(t, -1, 0)));
    else if (reduce) ze = -0.5 * Math.round(sp);
    else ze = -0.5 * sp - DRIFT * Math.min(t, T.fin);
    if (u > 0 && !reduce) {
      const k = inOutCubic(seg(u, 0.02, 0.78));
      ze = lerp(-1 - DRIFT * T.fin, zDot, k);
      const a = smoother(seg(u, 0.1, 0.78));
      ax = lerp(ax, stem.x, a);
      ay = lerp(ay, stem.base - stem.dot / 2, a);
    }
    return { s: s1 * 10 ** ze, ax, ay };
  }

  // mechanical counter for a share: the ones reel spins, the tens digit opens as it passes 9
  function countState(v) {
    const ones = v < 0 ? v : v - 10 * Math.floor(v / 10);
    let tens = -1;
    let open = 0;
    if (v >= 10) {
      const n = Math.floor(v / 10);
      tens = n + smooth(clamp(v - 10 * n - 9));
      open = 1;
    } else if (v > 9) {
      open = smooth(clamp(v - 9));
      tens = lerp(-1, 1, open);
    }
    return { ones, tens, open };
  }

  // v: the share on the dial; q: how far the question mark has taken its place
  function setCount(v, q, weight) {
    const st = countState(v);
    const k = clamp((weight - 340) / 440);
    const dw = lerp(digits.d340, digits.d780, k);
    const pw = lerp(digits.p340, digits.p780, k);
    const qw = lerp(digits.q340, digits.q780, k);
    const fw = String(Math.round(weight));
    for (const el of counts) css(el, 'fontWeight', fw);
    const keep = 1 - q;
    // the digits lift and fade as the question mark rises into the same place
    const lift = `translate3d(0,${(-q * 0.42).toFixed(4)}em,0)`;
    const op = keep.toFixed(3);
    const pos = [st.ones, st.tens];
    const open = [keep, st.open * keep];
    for (let d = 0; d < 2; d++) {
      const wv = (open[d] * dw).toFixed(4) + 'em';
      const tv = `translate3d(0,${(-pos[d] * 1.2).toFixed(4)}em,0)`;
      for (const s of slots[d]) {
        css(s, 'width', wv);
        css(s, 'transform', lift);
        css(s, 'opacity', op);
      }
      for (const r of reels[d]) css(r, 'transform', tv);
    }
    const pv = (keep * pw).toFixed(4) + 'em';
    for (const p of pcts) {
      css(p, 'width', pv);
      css(p, 'transform', lift);
      css(p, 'opacity', op);
    }
    const qv = (q * qw).toFixed(4) + 'em';
    const qt = `translate3d(0,${((1 - q) * 1.2).toFixed(4)}em,0)`;
    for (const s of qs) css(s, 'width', qv);
    for (const m of qMarks) css(m, 'transform', qt);
  }

  // words rise out of a slot, and drift up as they leave
  function roll(els, enter, exit, fade) {
    let y;
    let o;
    if (reduce) {
      // out, then in: two words never share the slot
      y = 0;
      o = smooth(seg(enter, 0.5, 1)) * (1 - smooth(seg(exit, 0, 0.5)));
    } else {
      y = (1 - outCubic(enter)) * 105 - inCubic(exit) * 60;
      o = clamp(enter * 1.5) * (1 - smooth(exit));
    }
    o *= fade;
    const tf = `translate3d(0,${y.toFixed(2)}%,0)`;
    const op = o.toFixed(3);
    const vis = o < 0.002 ? 'hidden' : 'visible';
    for (const el of els) {
      css(el, 'transform', tf);
      css(el, 'opacity', op);
      css(el, 'visibility', vis);
    }
  }

  function lineState(t, u, band, fw, lv) {
    let x = vw / 2;
    let y0 = 0;
    let y1 = vh;
    let w = lineW;
    let o = 1;
    const onBlue = reduce ? fw > 0.5 : band > lineW;
    if (t < 0 && !reduce) y1 = vh * smoother(seg(t, -0.98, -0.4));
    if (u > 0) {
      if (reduce) {
        if (u < 0.5) o = 1 - smooth(seg(u, 0.2, 0.45));
        else {
          x = stem.x;
          y0 = stem.top;
          y1 = stem.bottom;
          w = stem.w;
          o = smooth(seg(u, 0.55, 0.8));
        }
      } else {
        // the top retracts first so the line is clear of the words as they arrive
        y0 = lerp(0, stem.top, smoother(seg(u, 0.04, 0.42)));
        y1 = lerp(vh, stem.bottom, smoother(seg(u, 0.1, 0.64)));
        x = lerp(x, stem.x, smoother(seg(u, 0.2, 0.6)));
        w = lerp(lineW, stem.w, smoother(seg(u, 0.5, 0.78)));
      }
    }
    if (lv > 0) {
      x = lerp(x, vw / 2, lv);
      y0 = lerp(y0, 0, lv);
      y1 = lerp(y1, vh, lv);
      w = lerp(w, lineW, lv);
      o = lerp(o, 1, lv);
    }
    return { x, y0, y1, w, o, c: onBlue ? lineB : lineA };
  }

  /* ---------- drawing ---------- */
  function drawVector(lay, X, Y, S) {
    let font = '';
    for (const ln of lay.lines) {
      const y = Y + ln.y * S;
      const sz = ln.s * S;
      if (y < -sz || y - sz > H) continue;
      const f = `${ln.w} ${sz.toFixed(2)}px ${FONT}`;
      if (f !== font) { ctx.font = f; font = f; }
      ctx.fillText(ln.t, X + ln.x * S, y);
    }
    for (const rc of lay.rects) ctx.fillRect(X + rc.x * S, Y + rc.y * S, Math.max(1, rc.w * S), Math.max(1, rc.h * S));
  }

  function drawPages(pal, set, cam, alpha, ra, clear) {
    const s = cam.s;
    const S = s * dpr;
    const hc = (cols - 1) / 2;
    const hr = (rows - 1) / 2;
    const i0 = Math.max(-hc, Math.floor((-cam.ax / s - SW / 2) / CW));
    const i1 = Math.min(hc, Math.ceil(((vw - cam.ax) / s + SW / 2) / CW));
    const j0 = Math.max(-hr, Math.floor((-cam.ay / s - PH / 2) / CH));
    const j1 = Math.min(hr, Math.ceil(((vh - cam.ay) / s + PH / 2) / CH));
    if (i0 > i1 || j0 > j1 || alpha <= 0.002) return;
    const pw = PW * S;
    const ph = PH * S;
    const lod = pw > L1W * 1.1 ? 0 : pw > L2W * 1.25 ? 1 : pw > L3W * 1.3 ? 2 : pw > 5 ? 3 : 4;
    const AX = cam.ax * dpr;
    const AY = cam.ay * dpr;
    const leftOf = (GUT / 2 + PW) * S;
    const rightOf = (GUT / 2) * S;

    ctx.globalAlpha = ra * alpha;
    ctx.fillStyle = lod === 4 ? pal.tone : pal.page;
    for (let j = j0; j <= j1; j++) {
      const Y = AY + (j * CH - PH / 2) * S;
      for (let i = i0; i <= i1; i++) {
        const X = AX + i * CW * S;
        ctx.fillRect(X - leftOf, Y, pw, ph);
        ctx.fillRect(X + rightOf, Y, pw, ph);
      }
    }
    if (lod === 4) return;
    const ta = ra * alpha * pal.ta;
    if (ta < 0.004) return;
    ctx.globalAlpha = ta;
    if (lod === 0) ctx.fillStyle = pal.text;
    for (let j = j0; j <= j1; j++) {
      const Y = AY + (j * CH - PH / 2) * S;
      if (Y > H || Y + ph < 0) continue;
      for (let i = i0; i <= i1; i++) {
        const X = AX + i * CW * S;
        for (let side = 0; side < 2; side++) {
          const px = side ? X + rightOf : X - leftOf;
          if (px > W || px + pw < 0) continue;
          const kind = kindOf(i, j, side);
          if (lod === 0) drawVector(LAYOUTS[kind], px, Y, S);
          else ctx.drawImage(set[kind][lod - 1], px, Y, pw, ph);
        }
      }
    }

    // a clearing in the print behind the title: page colour, painted on the pages only
    if (clear <= 0.002) return;
    const cy = lockupCY * dpr;
    const hh = lockupHH * dpr;
    ctx.save();
    ctx.beginPath();
    for (let j = j0; j <= j1; j++) {
      const Y = AY + (j * CH - PH / 2) * S;
      if (Y > cy + hh || Y + ph < cy - hh) continue;
      for (let i = i0; i <= i1; i++) {
        const X = AX + i * CW * S;
        ctx.rect(X - leftOf, Y, pw, ph);
        ctx.rect(X + rightOf, Y, pw, ph);
      }
    }
    ctx.clip();
    const g = ctx.createLinearGradient(0, cy - hh, 0, cy + hh);
    const pc = pal.pageRGB;
    g.addColorStop(0, rgba(pc, 0));
    g.addColorStop(0.22, rgba(pc, 0.9));
    g.addColorStop(0.78, rgba(pc, 0.9));
    g.addColorStop(1, rgba(pc, 0));
    ctx.globalAlpha = ra * alpha * clear;
    ctx.fillStyle = g;
    ctx.fillRect(0, cy - hh, W, hh * 2);
    ctx.restore();
  }

  function drawRegion(pal, set, cam, alpha, ra, band, clear) {
    ctx.save();
    if (band >= 0) {
      ctx.beginPath();
      ctx.rect(Math.floor((vw / 2 - band) * dpr), 0, Math.ceil(band * 2 * dpr), H);
      ctx.clip();
    }
    ctx.globalAlpha = ra;
    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, 0, W, H);
    drawPages(pal, set, cam, alpha, ra, clear);
    // a soft vignette keeps the eye on the spine
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    g.addColorStop(0, rgba(pal.groundRGB, 0));
    g.addColorStop(1, rgba(pal.groundRGB, 0.62));
    ctx.globalAlpha = ra;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /* ---------- one frame ---------- */
  let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tau = 0;
  let introStart = null;
  let introOff = 0;
  let introDone = true;
  let leave = 0;
  let leaveStart = 0;
  let leaveHref = null;
  let cueState = null;

  function render(t) {
    const lv = leave > 0 ? inOutCubic(leave) : 0;
    const sp = t <= 0 ? 0 : stageP(t);
    const u = finU(t);
    const out = seg(t, T.fin, T.fin + T.finLen * 0.16);
    const fade = 1 - lv;

    // the flood: the line widens until it is the whole screen
    const fw = smoother(seg(t, T.flood[0], T.flood[1])) * fade;
    const full = vw / 2 + 1;
    const band = fw > 0 ? lerp(lineW * 0.5, full + 1, fw ** 1.7) : 0;

    // in reduced motion, stage changes are cuts hidden inside a quick dip
    const dip = reduce && t > 0 && sp > 0 && sp < 2 ? smooth(clamp(Math.abs((sp % 1) - 0.5) / 0.22)) : 1;

    // canvas
    const cam = camera(t, sp, u);
    let wa = fade * dip;
    wa *= reduce ? 1 - smooth(seg(u, 0.05, 0.4)) : 1 - smooth(seg(u, 0.8, 0.92));
    const clear = (t < 0 ? smooth(seg(t, -0.7, -0.15)) : 1) * (1 - smooth(out));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (reduce) {
      drawRegion(palA, setA, cam, wa, 1, -1, clear);
      if (fw > 0) drawRegion(palB, setB, cam, wa, fw, -1, clear);
    } else {
      if (band < full) drawRegion(palA, setA, cam, wa, 1, -1, clear);
      if (band > 0) drawRegion(palB, setB, cam, wa, 1, band >= full ? -1 : band, clear);
    }

    // DOM copies of the lockup are split by the same band
    stageVar('--band', (reduce ? 0 : Math.min(band, vw)).toFixed(2) + 'px');
    stageVar('--flood', fw.toFixed(3));
    for (const h of headerItems) {
      const on = reduce ? fw > 0.5 : band > Math.abs(h.cx - vw / 2);
      if (on !== h.on) {
        h.on = on;
        h.el.classList.toggle('on-blue', on);
      }
    }
    const chrome = t < 0 ? smooth(seg(t, -0.45, -0.05)).toFixed(3) : '1';
    css(topBar, 'opacity', chrome);
    if (playBtn) css(playBtn, 'opacity', chrome);

    // the lockup: year | share, then: Does ChatGPT know you | ?
    const intro = (k) => (t < 0 ? k : 1);
    roll(labels[0], intro(seg(t, -0.62, -0.18)), seg(sp, 0.38, 0.62), fade);
    roll(labels[1], seg(sp, 0.38, 0.62), seg(sp, 1.38, 1.62), fade);
    roll(labels[2], seg(sp, 1.38, 1.62), out, fade);
    roll(verbs[0], intro(seg(t, -0.5, -0.1)), seg(sp, 1.3, 1.54), fade);
    // the closing question has no small words; spans with data-s="1" would give it some
    roll(verbs[1], seg(sp, 1.42, 1.66), out, fade);
    roll(nouns[0], intro(seg(t, -0.42, -0.04)), seg(sp, 1.34, 1.58), fade);
    roll(nouns[1], seg(sp, 1.46, 1.7), seg(t, T.fin + 0.05, T.fin + 0.05 + T.finLen * 0.16), fade);
    roll(counts, intro(seg(t, -0.86, -0.56)), seg(t, T.fin + 0.02, T.fin + 0.02 + T.finLen * 0.16), fade * dip);

    let v;
    let q;
    if (t < 0) {
      v = lerp(-1, 6, reduce ? 1 : outCubic(seg(t, -0.78, -0.12)));
      q = 0;
    } else if (reduce) {
      v = sp < 0.5 ? 6 : 45;
      q = sp < 1.5 ? 0 : 1;
    } else {
      v = 6 + 39 * clamp(sp);
      q = smoother(seg(sp, 1.3, 1.72));
    }
    const weight = 340 + 220 * clamp(sp) + 220 * clamp(sp - 1);
    setCount(v, q, weight);

    // the survey behind the two numbers, while they are on screen
    if (srcEl && srcEl.parentNode === stage) {
      const so = (t < 0 ? smooth(seg(t, -0.4, -0.05)) : 1) * (1 - smooth(seg(sp, 1.15, 1.4))) * fade;
      css(srcEl, 'opacity', so.toFixed(3));
      css(srcEl, 'visibility', so < 0.01 ? 'hidden' : 'visible');
      css(srcEl, 'pointerEvents', so > 0.6 ? 'auto' : 'none');
    }

    // the line
    const ln = lineState(t, u, band, fw, lv);
    const left = Math.abs(ln.x - vw / 2) < 0.01 ? Math.round((ln.x - ln.w / 2) * dpr) / dpr : ln.x - ln.w / 2;
    css(spine, 'transform', `translate3d(${left.toFixed(2)}px,${ln.y0.toFixed(2)}px,0) scale(${ln.w.toFixed(3)},${Math.max(0, ln.y1 - ln.y0).toFixed(2)})`);
    css(spine, 'background', ln.c);
    css(spine, 'opacity', ln.o.toFixed(3));

    // the dot under the "!" is the archive, compressed
    const dotO = (reduce ? smooth(seg(u, 0.55, 0.8)) : smooth(seg(u, 0.8, 0.9))) * fade;
    css(dot, 'opacity', dotO.toFixed(3));
    css(dot, 'transform', `translate3d(${(stem.x - stem.dot / 2).toFixed(2)}px,${(stem.base - stem.dot).toFixed(2)}px,0) scale(${stem.dot.toFixed(2)})`);

    // closing sentence and the action
    for (let j = 0; j < finWords.length; j++) {
      const a = 0.24 + j * 0.04;
      roll([finWords[j]], seg(u, a, a + 0.17), 0, fade);
    }
    const ce = seg(u, 0.86, 0.98);
    const co = (reduce ? smooth(ce) : outCubic(ce)) * fade;
    css(cta, 'opacity', co.toFixed(3));
    css(cta, 'transform', reduce ? 'none' : `translate3d(0,${((1 - outCubic(ce)) * 16).toFixed(2)}px,0)`);
    css(cta, 'pointerEvents', co > 0.6 ? 'auto' : 'none');

    // scroll cue on the opening frame only
    const cueOn = !PLAY && introDone && !leaveHref && t < 0.05 && window.scrollY < 4;
    if (cueOn !== cueState) {
      cueState = cueOn;
      stage.classList.toggle('cue-on', cueOn);
    }
  }

  /* ---------- clock ---------- */
  let raf = 0;
  let last = 0;
  function kick() {
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(0.064, (now - last) / 1000) : 1 / 60;
    last = now;
    if (introStart !== null) {
      const k = clamp((now - introStart) / INTRO_MS);
      introOff = k - 1;
      if (k >= 1) {
        introStart = null;
        introDone = true;
        caretRest(450);
        if (playWanted) playStart(PLAY === 'reel' ? REEL.stops[0].hold : FLOW.beat);
      }
    }
    if (leaveHref) leave = clamp((now - leaveStart) / (reduce ? 240 : LEAVE_MS));
    if (playing) playStep(dt);
    const target = introOff + window.scrollY / layoutH;
    if (reduce) tau = target;
    else {
      tau += (target - tau) * (1 - Math.exp(-dt / SMOOTH));
      if (Math.abs(target - tau) < 1e-4) tau = target;
    }
    render(tau);
    if (leaveHref && leave >= 1) {
      location.assign(leaveHref);
      return;
    }
    if (tau !== target || introStart !== null || (leaveHref && leave < 1) || playing) kick();
    else last = 0;
  }

  function startIntro() {
    if (reduce || window.scrollY > 8) {
      introOff = 0;
      introDone = true;
      return;
    }
    introStart = performance.now();
    introOff = -1;
    introDone = false;
  }

  /* ---------- boot ---------- */
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const want = Promise.all([
      document.fonts.load('400 24px "Mona Sans"'),
      document.fonts.load('700 24px "Mona Sans"'),
    ]).catch(() => {});
    return Promise.race([want, new Promise((r) => setTimeout(r, 2500))]);
  }

  let fontWasReady = false;
  async function boot() {
    await fontsReady();
    try {
      fontWasReady = !!(document.fonts && document.fonts.check('400 16px "Mona Sans"'));
      buildCount();
      collect();
      fin.append(cta);
      if (srcEl) {
        srcEl.classList.add('src');
        stage.append(srcEl);
      }
      buildLayouts();
      bakeSets();
      readPalette();
      measureType();
      root.classList.add('film-on');
      root.classList.toggle('reduce', reduce);
      if (playBtn) {
        playBtn.hidden = false;
        window.scrollTo(0, 0);
      }
      layout();
      startIntro();
      if (PLAY && !introDone) playWanted = true; // not under reduced motion: there the button starts it
      if (introDone) caretRest(450);
      setPlayLabel();
      tau = introOff + window.scrollY / layoutH;
      render(tau);
      kick();
    } catch (err) {
      root.classList.remove('film-on');
      root.classList.add('film-off');
      if (srcEl && filmText) {
        srcEl.classList.remove('src');
        filmText.append(srcEl);
      }
      if (filmText && cta) filmText.append(cta);
      console.error(err);
    }
  }

  /* ---------- the caret after "Free report" ----------
     Like a text caret: solid while the page moves, a few soft blinks once it rests,
     then still again. It stays solid from the closing line on, where the big button speaks. */
  const caret = document.querySelector('.top__caret');
  let blink = null;
  let restTimer = 0;
  function caretStill() {
    clearTimeout(restTimer);
    if (blink) {
      blink.cancel();
      blink = null;
    }
  }
  function caretRest(delay = 700) {
    caretStill();
    if (!caret || !caret.animate || reduce) return;
    restTimer = setTimeout(() => {
      if (leaveHref || !introDone || playing || playWanted || tau > T.fin - 0.3) return;
      const soft = 'cubic-bezier(0.4, 0, 0.6, 1)';
      blink = caret.animate(
        [
          { opacity: 1, offset: 0 },
          { opacity: 1, offset: 0.44, easing: soft },
          { opacity: 0, offset: 0.58 },
          { opacity: 0, offset: 0.88, easing: soft },
          { opacity: 1, offset: 1 },
        ],
        { duration: 1150, iterations: 7 },
      );
    }, delay);
  }

  /* ---------- autoplay ----------
     The page really scrolls itself, so the scrollbar, rewinding and taking over all still work.
     Any scroll, swipe or scroll key hands the film back to the visitor; the button resumes it. */
  const playBtn = PLAY ? document.querySelector('.play') : null;
  const playLabel = playBtn ? playBtn.querySelector('.play__label') : null;
  let playing = false;
  let playWanted = false; // starts by itself once the opening has played
  let playTau = 0;
  let playMove = null; // { from, to, t, d, ease, stop }
  let playHold = 0;
  let expectY = null; // where autoplay last put the page; anywhere else means the visitor scrolled

  const atEnd = () => layoutH > 0 && window.scrollY / layoutH >= T.end - 0.02;
  function setPlayLabel() {
    if (!playLabel) return;
    const text = playing || playWanted ? 'Pause' : atEnd() ? 'Replay' : 'Play';
    if (playLabel.textContent !== text) playLabel.textContent = text;
  }

  // a steady glide with soft ends: speeds up over rampIn seconds, cruises, settles over rampOut
  function glide(dist) {
    const d = dist / FLOW.speed + (FLOW.rampIn + FLOW.rampOut) / 2;
    const a = FLOW.rampIn / d;
    const b = FLOW.rampOut / d;
    const v = 1 / (1 - a / 2 - b / 2);
    const ease = (x) => (x < a ? (v * x * x) / (2 * a) : x > 1 - b ? 1 - (v * (1 - x) ** 2) / (2 * b) : v * (x - a / 2));
    return { d, ease };
  }

  function planMove(from) {
    if (PLAY === 'flow') {
      const dist = T.end - from;
      if (dist < 0.01) return null;
      if (dist / FLOW.speed < FLOW.rampIn + FLOW.rampOut) {
        return { from, to: T.end, t: 0, d: Math.max(0.8, (1.6 * dist) / FLOW.speed), ease: smoother, stop: null };
      }
      return { from, to: T.end, t: 0, ...glide(dist), stop: null };
    }
    const stop = REEL.stops.find((s) => s.at > from + 0.02);
    if (!stop) return null;
    return { from, to: stop.at, t: 0, d: Math.max(1.1, (stop.at - from) / REEL.speed), ease: smoother, stop };
  }

  function setScroll(t) {
    window.scrollTo(0, t * layoutH);
    expectY = window.scrollY;
  }

  function playStart(beat) {
    if (!playBtn || leaveHref) return;
    playWanted = false;
    playTau = clamp(window.scrollY / layoutH, 0, T.end);
    if (playTau >= T.end - 0.02) {
      // replay: the film rewinds to its first line, then plays again
      playTau = 0;
      window.scrollTo(0, 0);
      beat = Math.max(beat, PLAY === 'reel' ? REEL.stops[0].hold + 0.7 : FLOW.beat + 0.5); // the rewind takes ~0.7 s
    }
    playMove = null;
    playHold = beat;
    playing = true;
    expectY = window.scrollY;
    caretStill();
    setPlayLabel();
    last = 0;
    kick();
  }

  function playStop() {
    if (!playing && !playWanted) return;
    playing = false;
    playWanted = false;
    playMove = null;
    playHold = 0;
    expectY = null;
    setPlayLabel();
    if (!leaveHref) caretRest();
  }

  function playStep(dt) {
    if (expectY !== null && Math.abs(window.scrollY - expectY) > 2) {
      playStop(); // the visitor scrolled: the film is theirs now
      return;
    }
    if (playHold > 0) {
      playHold -= dt;
      return;
    }
    if (!playMove) playMove = planMove(playTau);
    if (!playMove) {
      playStop();
      return;
    }
    playMove.t += dt;
    const x = clamp(playMove.t / playMove.d);
    playTau = lerp(playMove.from, playMove.to, playMove.ease(x));
    setScroll(playTau);
    if (x >= 1) {
      playHold = playMove.stop ? playMove.stop.hold : 0;
      playMove = null;
      if (playTau >= T.end - 0.001) playStop();
    }
  }

  if (playBtn) {
    const takeOver = (e) => {
      if (e && e.type !== 'wheel' && e.target instanceof Node && playBtn.contains(e.target)) return;
      playStop();
    };
    addEventListener('wheel', takeOver, { passive: true });
    addEventListener('touchstart', takeOver, { passive: true });
    addEventListener('keydown', (e) => {
      if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| |Spacebar)$/.test(e.key)) takeOver(e);
    });
    playBtn.addEventListener('click', () => {
      if (playing || playWanted) playStop();
      else playStart(0.3);
    });
  }

  /* ---------- events ---------- */
  addEventListener('scroll', kick, { passive: true });
  addEventListener('scroll', () => {
    caretRest();
    if (playBtn && !playing) setPlayLabel();
  }, { passive: true });
  addEventListener('resize', () => {
    if (!root.classList.contains('film-on')) return;
    expectY = null; // the page may shift as it resizes; that is not the visitor scrolling
    layout();
    kick();
  });

  const onTheme = () => {
    if (!palA) return;
    readPalette();
    render(tau); // draw the new colours now, so a crossfade captures them
    kick();
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onTheme);
  new MutationObserver(onTheme).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-mode'] });

  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  mqReduce.addEventListener('change', () => {
    reduce = mqReduce.matches;
    root.classList.toggle('reduce', reduce);
    if (reduce) {
      introStart = null;
      introOff = 0;
      introDone = true;
      caretStill();
      playStop();
    } else caretRest();
    kick();
  });

  if (document.fonts) {
    document.fonts.addEventListener('loadingdone', () => {
      if (fontWasReady || !root.classList.contains('film-on')) return;
      if (!document.fonts.check('400 16px "Mona Sans"')) return;
      fontWasReady = true;
      buildLayouts();
      bakeSets();
      readPalette();
      measureType();
      layout();
      kick();
    });
  }

  // leaving for the report request: the flood drains back into the line first
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin || !url.pathname.endsWith('start.html')) return;
    if (!root.classList.contains('film-on')) return;
    e.preventDefault();
    if (leaveHref) return;
    caretStill();
    leaveHref = url.href;
    playStop();
    leaveStart = performance.now();
    last = 0;
    kick();
  });

  addEventListener('pageshow', (e) => {
    if (!e.persisted || !leaveHref) return;
    leaveHref = null;
    leave = 0;
    last = 0;
    caretRest();
    setPlayLabel();
    kick();
  });

  // keyboard: reaching the report button plays the film to its end
  if (cta) {
    cta.addEventListener('focus', () => {
      if (!root.classList.contains('film-on')) return;
      const endY = Math.round(T.end * layoutH);
      if (window.scrollY < endY - 4) window.scrollTo(0, endY);
    });
  }
  if (skip) {
    skip.addEventListener('click', (e) => {
      if (!root.classList.contains('film-on') || !cta) return;
      e.preventDefault();
      cta.focus();
    });
  }

  boot();
})();
