/* OnceWhile, clock edition: white paper by day, black at night, by the visitor's own clock.
   Reading the time needs no permission. A page left open changes over when the hour comes.
   To preview another time, end the address with #time-185945 or ?time=18:59:45: it holds for this tab,
   and #time-now or ?time=now clears it. The choice is written to data-mode, which outranks any data-theme. */
(() => {
  'use strict';

  const DAY = 7; // from 07:00, white paper
  const NIGHT = 19; // from 19:00, black
  const GROUND = { light: '#E6E7EC', dark: '#0E0F15' };
  const KEY = 'oncewhile-time-offset';

  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');

  const h = /^#time-(now|\d{2}(?:\d{2}){0,2})$/.exec(location.hash);
  const q = h ? h[1].replace(/^(\d\d)(\d\d)?(\d\d)?$/, (all, a, b, c) => [a, b, c].filter(Boolean).join(':'))
    : new URLSearchParams(location.search).get('time');
  const m = q && /^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?$/.exec(q);
  let asked = null;
  if (m) {
    const at = new Date();
    at.setHours(Number(m[1]) % 24, Number(m[2] || 0), Number(m[3] || 0), 0);
    asked = at.getTime() - Date.now();
  }
  let offset = 0;
  try {
    if (q === 'now') sessionStorage.removeItem(KEY);
    if (asked !== null) sessionStorage.setItem(KEY, String(asked));
    offset = Number(sessionStorage.getItem(KEY)) || 0;
  } catch (err) {
    // storage can be blocked; then a preview time lasts for this page only
  }
  if (asked !== null) offset = asked;
  else if (q === 'now') offset = 0;

  const now = () => new Date(Date.now() + offset);
  const themeAt = (d) => (d.getHours() >= DAY && d.getHours() < NIGHT ? 'light' : 'dark');

  function apply(theme) {
    root.dataset.mode = theme;
    if (meta) meta.content = GROUND[theme];
  }

  let lastScroll = 0;
  addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });

  function turn(theme, animate) {
    if (!animate || document.visibilityState !== 'visible' || !document.startViewTransition) {
      apply(theme);
      return;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) root.classList.add('vt-quick');
    const vt = document.startViewTransition(() => apply(theme));
    vt.finished.finally(() => root.classList.remove('vt-quick'));
  }

  let timer = 0;
  function check(animate) {
    clearTimeout(timer);
    const d = now();
    const want = themeAt(d);
    if (want !== root.dataset.mode) {
      // let a moving scroll come to rest before the page changes under it
      if (animate && performance.now() - lastScroll < 900) {
        timer = setTimeout(() => check(true), 1000);
        return;
      }
      turn(want, animate);
    }
    const next = new Date(d);
    const h = d.getHours();
    if (h < DAY) next.setHours(DAY, 0, 0, 0);
    else if (h < NIGHT) next.setHours(NIGHT, 0, 0, 0);
    else {
      next.setDate(next.getDate() + 1);
      next.setHours(DAY, 0, 0, 0);
    }
    // look again as the hour turns, and at least once a minute (sleep, travel, clock changes)
    timer = setTimeout(() => check(true), Math.min(next - d + 200, 60000));
  }

  apply(themeAt(now()));
  check(false);
  // coming back to a tab that was away: it is already right, no crossfade needed
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check(false);
  });
  addEventListener('pageshow', (e) => {
    if (e.persisted) check(false);
  });
})();
