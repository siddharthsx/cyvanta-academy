(() => {
  if (new URLSearchParams(location.search).get('membership_preview') !== 'test') return;

  const panel = document.createElement('section');
  panel.className = 'cyvanta-membership';
  const style = document.createElement('style');
  style.textContent = '.cyvanta-membership [hidden]{display:none!important}';
  document.head.append(style);
  panel.style.cssText = 'position:static;margin:16px 0;padding:20px;border:1px solid var(--line);border-radius:12px;background:var(--panel)';
  panel.innerHTML = `
    <h2>Subscribe for ₹1</h2>
    <p><strong>₹1 will be charged today. Unless you cancel within 24 hours of confirmed signup, ₹499 will be charged on the first scheduled debit date, then ₹499 every month until you cancel.</strong></p>
    <p>Your ₹1 signup includes 24 hours of access. Each successful ₹499 monthly payment gives you access for the paid billing period. If a renewal fails, access ends when your current access expires.</p>
    <p>Cancel future payments here at any time. Cancellation preserves access until the end of your current trial or paid period.</p>
    <p role="status">Sign in to view or manage your membership.</p>
    <button type="button" class="btn">Check membership</button>
    <button type="button" class="btn" hidden>Subscribe for ₹1</button>
    <button type="button" class="btn" hidden>Pay ₹1 &amp; authorize autopay</button>
    <button type="button" class="btn" hidden>Cancel future payments</button>
    <p class="fine-print">Test Mode preview: no live billing is enabled. Use Razorpay test payment details only. Your exact first debit date and mandate duration appear before authorization. Trial expiry and scheduled debit can be up to five minutes apart.</p>
  `;
  const [check, prepare, pay, cancel] = panel.querySelectorAll('button');
  const status = panel.querySelector('[role=status]');
  let checkoutDetails;
  const format = (value) => new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
  }).format(new Date(value)) + ' IST';

  async function refresh() {
    const { enabled, membership } = await invokeCyvantaFunction('membership', { action: 'status' });
    const pending = membership && !membership.cancelled && !membership.trial_until &&
      membership.provider_id && Date.parse(membership.checkout_expires_at) > Date.now();
    prepare.hidden = !enabled || Boolean(membership && !pending);
    cancel.hidden = !enabled || !membership?.provider_id || membership.cancelled;
    if (!enabled) status.textContent = 'Razorpay Test Mode setup is pending.';
    else if (!membership) status.textContent = 'No membership yet.';
    else if (membership.cancelled) {
      const until = Math.max(...[membership.trial_until, membership.paid_until]
        .map((value) => Date.parse(value || '')).filter(Number.isFinite));
      status.textContent = 'Future payments cancelled.' +
        (until > Date.now() ? ' Access remains available through ' + format(until) + '.' : '');
    }
    else if (membership.paid_until) status.textContent = 'Paid access through ' + format(membership.paid_until) + '.';
    else if (membership.trial_until) status.textContent = 'Trial access and cancellation window end ' +
      format(membership.trial_until) + '. First scheduled debit ' + format(membership.first_charge_at) + '.';
    else status.textContent = pending ? 'Checkout awaiting authorization.' :
      'Checkout is being reconciled or has expired. Contact support before retrying.';
    await refreshCyvantaEntitlement();
    return membership;
  }

  function on(button, task) {
    button.addEventListener('click', async () => {
      for (const control of [check, prepare, pay, cancel]) control.disabled = true;
      try {
        await task();
      } catch (error) {
        status.textContent = 'Could not complete this step. Sign in and check membership status before retrying.';
        console.error('Membership preview', error);
      } finally {
        for (const control of [check, prepare, pay, cancel]) control.disabled = false;
      }
    });
  }
  on(check, async () => {
    await invokeCyvantaFunction('membership', { action: 'reconcile' });
    await refresh();
  });
  on(prepare, async () => {
    pay.hidden = true;
    checkoutDetails = await invokeCyvantaFunction('membership', { action: 'start' });
    status.textContent = '₹1 signup. ₹499/month for up to 1,200 payments, starting ' +
      format(checkoutDetails.first_charge_at) + '. Review and authorize in Razorpay.';
    pay.hidden = false;
  });
  on(pay, async () => {
    if (!checkoutDetails) throw new Error('Checkout unavailable');
    await loadRazorpaySdk();
    new Razorpay({
      key: checkoutDetails.key, subscription_id: checkoutDetails.subscription_id,
      name: 'Cyvanta Academy', description: 'Membership test signup',
      handler: async () => {
        pay.hidden = true;
        status.textContent = 'Confirming your payment and access…';
        try {
          await invokeCyvantaFunction('membership', { action: 'reconcile' });
          for (let attempt = 0; attempt < 12; attempt++) {
            const membership = await refresh();
            if (membership?.trial_until || membership?.paid_until) {
              document.querySelector('[data-page="home"]')?.click();
              toast('Membership verified. Your dashboard is ready.');
              return;
            }
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
          status.textContent = 'Payment confirmation is pending. Check membership again shortly.';
        } catch (error) {
          status.textContent = 'Payment verification is pending. Check membership before paying again.';
          console.error('Membership confirmation', error);
        }
      },
    }).open();
  });
  on(cancel, async () => {
    if (!window.confirm('Cancel future Cyvanta membership payments?')) return;
    await invokeCyvantaFunction('membership', { action: 'cancel' });
    checkoutDetails = null;
    pay.hidden = true;
    await refresh();
  });
  const paymentPage = document.querySelector('#page-pricing .info-wrap');
  if (!paymentPage) return;
  paymentPage.innerHTML = `<button class="info-back" type="button" onclick="goBack()" aria-label="Go back to previous page">← Back</button>
    <div class="eyebrow">ACCOUNT & BILLING</div><h1>Payment <span>settings.</span></h1>
    <p class="info-lead">Subscribe, check your access, and manage future payments in one place.</p>`;
  paymentPage.append(panel);
  // Learning Path stays focused on lessons; all billing controls live here.
  document.querySelector('#page-learning .learning-layout > .premium-card')?.remove();
  const learningLayout = document.querySelector('#page-learning .learning-layout');
  if (learningLayout) learningLayout.style.gridTemplateColumns = 'minmax(0, 1fr)';
  const navigation = document.querySelector('.main-nav');
  if (navigation) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'nav-item';
    button.dataset.page = 'pricing';
    button.textContent = 'Payment settings';
    button.addEventListener('click', () => showPage('pricing'));
    navigation.append(button);
  }
  document.querySelectorAll('[data-page="pricing"]').forEach((button) => {
    button.textContent = 'Payment settings';
    button.addEventListener('click', async () => {
      if (!cyvantaUser) return;
      try { await refresh(); } catch { status.textContent = 'Could not load membership. Use Check membership to retry.'; }
    });
  });
})();

