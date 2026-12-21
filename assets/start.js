/* OnceWhile: the free report request. Business, city, what you do and email are required; phone is optional. */
(() => {
  'use strict';

  const form = document.getElementById('start-form');
  if (!form) return;
  form.noValidate = true; // the script shows its own messages

  const fields = ['business', 'city', 'trade', 'email', 'phone'].map((name) => form.elements[name]);
  const [business, city, trade, email, phone] = fields;
  const errors = Object.fromEntries(fields.map((f) => [f.name, document.getElementById(f.name + '-error')]));
  const button = form.querySelector('.btn');
  const label = button.querySelector('.btn__label');
  const status = form.querySelector('.form__status');
  const sent = document.getElementById('sent');
  const sentTitle = document.getElementById('sent-title');
  const sentLive = document.getElementById('sent-live');
  const sentPreview = document.getElementById('sent-preview');
  const again = document.getElementById('again');
  let tried = false;
  let busy = false;
  setTimeout(() => document.body.classList.add('is-settled'), 1300);

  // links from ads and outreach can fill in what we already know: ?business=&city=&trade=&email=
  const params = new URLSearchParams(location.search);
  for (const f of [business, city, trade, email]) {
    const v = params.get(f.name);
    if (v) f.value = v.slice(0, 120);
  }

  // with a mouse, the first empty field takes focus once the pages have opened
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    setTimeout(() => {
      if (document.activeElement !== document.body || form.hidden) return;
      const first = fields.find((f) => !f.value);
      if (first) first.focus({ preventScroll: true });
    }, 1200);
  }

  const checks = {
    business: (v) => (v ? '' : 'Enter your business name.'),
    city: (v) => (v ? '' : 'Enter the city you work in.'),
    trade: (v) => (v ? '' : 'Say what you do, like emergency plumbing or family dentistry.'),
    email(v) {
      if (!v) return 'Enter your email address.';
      if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return 'Enter a full email address, like you@yourbusiness.com.';
      return '';
    },
    phone(v) {
      if (!v) return '';
      if (/[^\d\s().+-]/.test(v)) return 'Use only digits, spaces and + ( ) - in the phone number.';
      if (v.lastIndexOf('+') > 0) return 'Put the + only at the start, before the country code.';
      const n = v.replace(/\D/g, '').length;
      if (n < 7 || n > 15) return 'Enter a phone number with 7 to 15 digits, or leave it empty.';
      return '';
    },
  };

  function show(input, message) {
    const el = errors[input.name];
    el.textContent = message;
    el.hidden = !message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    input.closest('.field').classList.toggle('is-invalid', Boolean(message));
  }

  function setBusy(on) {
    busy = on;
    button.setAttribute('aria-busy', String(on));
    button.setAttribute('aria-disabled', String(on));
    label.textContent = on ? 'Sending your details…' : 'Get my free report';
  }

  /* Connect this to wherever report requests should go (a form service, your CRM, or your own endpoint):
     send `details` ({ business, city, trade, email, phone }), resolve with { preview: false } when it
     succeeds, and throw when it fails. Until then it resolves as a preview, and the page says nothing was sent. */
  function requestReport(details) {
    void details;
    return new Promise((resolve) => setTimeout(() => resolve({ preview: true }), 900));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    tried = true;
    const values = Object.fromEntries(fields.map((f) => [f.name, f.value.trim()]));
    let firstBad = null;
    for (const f of fields) {
      const message = checks[f.name](values[f.name]);
      show(f, message);
      if (message && !firstBad) firstBad = f;
    }
    status.textContent = '';
    if (firstBad) {
      firstBad.focus();
      return;
    }
    setBusy(true);
    try {
      const result = await requestReport({ ...values, phone: values.phone || null });
      const preview = Boolean(result && result.preview);
      sent.querySelectorAll('.sent-email').forEach((el) => { el.textContent = values.email; });
      sent.querySelectorAll('.sent-biz').forEach((el) => { el.textContent = values.business; });
      sentTitle.textContent = preview ? 'Preview: nothing was sent' : 'We’re on it';
      sentLive.hidden = preview;
      sentPreview.hidden = !preview;
      form.hidden = true;
      sent.hidden = false;
      sent.focus();
    } catch (err) {
      status.textContent = 'Your details could not be sent. Check your connection and try again.';
    } finally {
      setBusy(false);
    }
  });

  for (const f of fields) {
    f.addEventListener('input', () => { if (tried) show(f, checks[f.name](f.value.trim())); });
    f.addEventListener('blur', () => { if (f.value.trim() || f === phone) show(f, checks[f.name](f.value.trim())); });
  }

  again.addEventListener('click', () => {
    sent.hidden = true;
    form.hidden = false;
    tried = false;
    business.focus();
  });
})();
