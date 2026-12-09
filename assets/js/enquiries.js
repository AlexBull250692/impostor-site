/* Impostor Studios: enquiry form -> Google Sheet + notification email.
   Replaces Webflow's own form handling, which only works while the site is hosted on Webflow.
   The Sheet side is a small Google Apps Script web app (see Impostor_Enquiries_AppsScript.gs). */
(() => {
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbzOh0l2MakMFUGWo3mBHuXP55aG8OnZxfKUQ8Gur_9OByiYAuwjHcRAq0Qf9NmqRk_0/exec';   // Google Apps Script web app URL (ends in /exec)
  const forms = [...document.querySelectorAll('form[data-name]')].filter(f => f.querySelector('input[type=submit]'));
  if (!forms.length) return;
  const opened = Date.now();

  forms.forEach(f => {
    f.removeAttribute('data-turnstile-sitekey');
    // spam trap: a field people never see, which bots fill in
    const hp = document.createElement('div');
    hp.setAttribute('aria-hidden', 'true');
    hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden';
    hp.innerHTML = '<label>Leave this empty<input type="text" name="company_url" tabindex="-1" autocomplete="off"></label>';
    f.appendChild(hp);
    f.addEventListener('input', () => { const em = f.querySelector('input[type=email]'); if (em) em.setCustomValidity(''); });
  });

  const show = (f, ok) => {
    const wrap = f.parentElement, done = wrap.querySelector('.w-form-done'), fail = wrap.querySelector('.w-form-fail');
    if (ok) { f.style.display = 'none'; if (done) done.style.display = 'block'; if (fail) fail.style.display = 'none'; }
    else if (fail) fail.style.display = 'block';
  };

  // capture phase, so this runs instead of Webflow's handler
  document.addEventListener('submit', async e => {
    const f = e.target;
    if (!forms.includes(f)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (f.dataset.busy) return;

    const fields = {}, services = [];
    let hpValue = '';
    [...f.elements].forEach(el => {
      if (!el.name || el.type === 'submit') return;
      if (el.name === 'company_url') { hpValue = el.value; return; }
      const label = el.getAttribute('data-name') || el.name;
      if (el.type === 'checkbox') { if (el.checked) services.push(label); }
      else fields[label] = el.value.trim();
    });

    const em = f.querySelector('input[type=email]');
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.Email || '');
    if (em && !emailOk && !(fields.Phone || '').trim()) {
      em.setCustomValidity('Please add an email address or phone number so we can reply.');
      em.reportValidity();
      return;
    }

    // bots: filled the hidden field, or submitted faster than a person could type. Pretend it worked, save nothing.
    if (hpValue || Date.now() - opened < 3000) { show(f, true); return; }

    const btn = f.querySelector('input[type=submit]'), label = btn.value;
    f.dataset.busy = '1'; btn.disabled = true; btn.value = btn.getAttribute('data-wait') || 'Please wait...';
    try {
      if (!ENDPOINT) throw new Error('not connected');
      // text/plain keeps this a "simple" request, which Apps Script accepts from another site without extra setup
      const r = await fetch(ENDPOINT, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ form: f.getAttribute('data-name'), fields, services, page: location.href, hp: hpValue })
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || 'not saved');
      show(f, true);
    } catch (x) {
      show(f, false);
    } finally {
      delete f.dataset.busy; btn.disabled = false; btn.value = label;
    }
  }, true);
})();
