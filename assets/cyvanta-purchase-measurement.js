/* Optional browser-side purchase measurement; payment and access never depend on it. */
(function (root) {
  'use strict';
  const origin = 'https://cyvanta-academy.pages.dev';
  const consentKey = 'cyvanta.optional-ad-measurement.v1';
  const sent = new Set();
  const initialized = new Set();
  const read = key => { try { return root.localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { root.localStorage.setItem(key, value); } catch {} };
  function status() { return read(consentKey); }
  function allow(value) {
    write(consentKey, value ? 'yes' : 'no');
    if (typeof root.fbq === 'function' && initialized.size) root.fbq('consent', value ? 'grant' : 'revoke');
  }
  function install(pixel) {
    if (typeof root.fbq !== 'function') {
      const fbq = function (...args) { fbq.callMethod ? fbq.callMethod.apply(fbq, args) : fbq.queue.push(args); };
      root.fbq = root._fbq = fbq;
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = '2.0';
      fbq.queue = [];
      const script = root.document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      root.document.head.appendChild(script);
    }
    if (!initialized.has(pixel)) {
      root.fbq('set', 'autoConfig', false, pixel);
      root.fbq('init', pixel);
      initialized.add(pixel);
    }
  }
  function record(result) {
    try {
      const details = result?.marketing_purchase;
      if (root.location.origin !== origin || status() !== 'yes' ||
          result?.verified !== true || result?.access_activated !== true ||
          !details || !/^[0-9]{10,25}$/.test(details.pixel_id) ||
          !/^cyvanta-purchase-[0-9a-f-]{36}$/i.test(details.event_id) ||
          details.currency !== 'INR' ||
          !Number.isSafeInteger(details.amount_paise) || details.amount_paise < 100) return false;
      const key = consentKey + '.' + details.event_id;
      if (sent.has(key) || read(key) === '1') return false;
      install(details.pixel_id);
      root.fbq('trackSingle', details.pixel_id, 'Purchase', {
        value: details.amount_paise / 100,
        currency: details.currency
      }, { eventID: details.event_id });
      sent.add(key);
      write(key, '1');
      return true;
    } catch {
      // Privacy tools, SDK failure, or unavailable storage must not affect checkout.
      return false;
    }
  }
  function mount() {
    if (root.location.origin !== origin) return;
    const pref = root.document.getElementById('cyvanta-ad-measurement-settings');
    const banner = root.document.getElementById('cyvanta-ad-measurement');
    if (!pref || !banner) return;
    pref.addEventListener('click', () => { banner.hidden = false; banner.querySelector('button')?.focus(); });
    banner.querySelectorAll('button').forEach(button => {
      button.addEventListener('click', () => {
        allow(button.value === 'allow');
        banner.hidden = true;
      });
    });
    banner.hidden = status() !== null;
  }
  root.CyvantaPurchaseMeasurement = { record, mount };
})(window);
