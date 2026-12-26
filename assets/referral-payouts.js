(() => {
  const dashboard = document.querySelector("#referral-dashboard");
  if (!dashboard) return;

  const learner = document.createElement("section");
  learner.className = "referral-payout";
  learner.hidden = true;
  learner.innerHTML = `
    <div class="payout-heading">
      <div><h3>Referral payouts</h3><p id="payout-balance"></p></div>
      <button class="btn btn-primary" type="button" id="payout-open" aria-expanded="false" aria-controls="payout-form" hidden disabled>Request payout</button>
    </div>
    <p id="payout-feedback" role="status"></p>
    <form id="payout-form" hidden>
      <label>UPI ID or UPI number
        <input name="upi" maxlength="185" placeholder="Type your UPI ID or UPI number" autocomplete="off" autocapitalize="none" spellcheck="false" required>
      </label>
      <p>Your request covers the approved balance shown above. The owner reviews it and sends the transfer by UPI.</p>
      <button class="btn btn-primary" type="submit">Send payout request</button>
    </form>
    <ul class="payout-history" aria-label="Your payout requests"></ul>`;
  dashboard.querySelector(".referral-stats").after(learner);

  const ownerPanel = document.createElement("section");
  ownerPanel.className = "referral-payout";
  ownerPanel.hidden = true;
  ownerPanel.innerHTML = '<div class="payout-heading"><h3>Requests</h3><button type="button" class="btn btn-secondary">Refresh</button></div><p role="status"></p><div class="payout-queue"></div>';
  dashboard.after(ownerPanel);

  const form = learner.querySelector("form");
  const open = learner.querySelector("#payout-open");
  const history = learner.querySelector("ul");
  const feedback = learner.querySelector("#payout-feedback");
  const balance = learner.querySelector("#payout-balance");
  const queue = ownerPanel.querySelector(".payout-queue");
  const ownerFeedback = ownerPanel.querySelector('[role="status"]');
  const ownerTitle = ownerPanel.querySelector("h3");
  const nav = document.querySelector('.nav-item[data-page="referrals"]');
  const navAlert = document.createElement("span");
  navAlert.className = "payout-alert";
  navAlert.hidden = true;
  nav?.append(navAlert);
  const unread = new Set();
  const states = { requested: "Awaiting review", paid: "Paid", declined: "Declined" };
  const minimumPayoutPaise = 20000;
  let generation = 0;
  let context;

  function formVisibility(visible) {
    form.hidden = !visible;
    open.setAttribute("aria-expanded", String(visible));
    if (visible) form.elements.upi.focus();
  }

  function element(tag, text, className = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function updateNotification() {
    const count = unread.size;
    navAlert.textContent = count ? String(count) : "";
    navAlert.hidden = !count;
    nav?.setAttribute("aria-label", count ? `Refer & earn, ${count} unread request${count === 1 ? "" : "s"}` : "Refer & earn");
    ownerTitle.textContent = count ? `Requests (${count} new)` : "Requests";
  }

  function renderOwner(items) {
    unread.clear();
    for (const item of items) if (item.status === "requested" && !item.owner_seen_at) unread.add(item.id);
    updateNotification();
    queue.replaceChildren();
    if (!items.length) queue.append(element("p", "No requests yet."));
    for (const item of items) {
      const card = document.createElement("details");
      const interview = item.kind === "interview";
      const title = interview ? (item.requester_email || "Learner") + " · Awaiting contact"
        : `${item.promoter || "Referral partner"} · ${formatReferralMoney(item.amount_paise)} · ${states[item.status]}`;
      const summary = element("summary", title);
      summary.prepend(element("span", interview ? "Mock interview" : "Payout", "request-type"), " ");
      card.append(summary);
      if (unread.has(item.id)) {
        const badge = element("span", "New", "payout-alert");
        summary.append(" ", badge);
        card.addEventListener("toggle", async () => {
          if (!card.open || !unread.has(item.id)) return;
          const current = context;
          const rpc = interview ? "cyvanta_admin_update_interview" : "cyvanta_acknowledge_payout";
          const { error } = await current.client.rpc(rpc, { p_id: item.id });
          if (context !== current) return;
          if (error) { ownerFeedback.textContent = "Could not mark this request as seen."; return; }
          unread.delete(item.id);
          badge.remove();
          updateNotification();
        });
      }
      card.append(element("p", new Date(item.created_at).toLocaleString("en-IN")));
      if (interview) {
        card.append(element("p", "Contact the learner at their account email to arrange the session."));
        const handled = element("button", "Mark handled", "btn btn-secondary");
        handled.type = "button";
        handled.addEventListener("click", async () => {
          const current = context;
          handled.disabled = true;
          try {
            const { error } = await current.client.rpc("cyvanta_admin_update_interview", {p_id:item.id,p_handled:true});
            if (error) throw error;
            if (context === current) await refresh(current.client, current.account, true, current.active);
          } catch {
            if (context === current) ownerFeedback.textContent = "Could not update the interview request.";
          } finally {
            handled.disabled = false;
          }
        });
        card.append(handled);
        queue.append(card);
        continue;
      }
      if (item.promoter_email) card.append(element("p", item.promoter_email, "payout-destination"));
      if (item.referral_code) card.append(element("p", `Referral code · ${item.referral_code}`));
      if (item.upi_id) {
        if (!item.payable) {
          card.append(element("p", "The commission balance changed. Decline this request before sending a transfer."));
        } else {
          const label = item.upi_id.includes("@") ? "UPI ID" : "UPI number";
          card.append(element("p", `${label} · ${item.upi_id}`, "payout-destination"));
        }
        const controls = document.createElement("form");
        controls.className = "payout-owner-actions";
        if (item.payable) {
          const label = element("label", "Transfer reference");
          const reference = document.createElement("input");
          reference.name = "reference";
          reference.minLength = 3;
          reference.maxLength = 120;
          reference.required = true;
          label.append(reference);
          const paid = element("button", "Mark paid", "btn btn-primary");
          paid.type = "submit";
          controls.append(label, paid);
        }
        const decline = element("button", "Decline", "btn btn-secondary");
        decline.type = "button";
        decline.addEventListener("click", () => resolve(item.id, false, null, controls));
        controls.addEventListener("submit", event => {
          event.preventDefault();
          resolve(item.id, true, controls.elements.reference.value, controls);
        });
        controls.append(decline);
        card.append(controls);
      }
      queue.append(card);
    }
  }

  async function resolve(id, paid, reference, controls) {
    const current = context;
    for (const button of controls.querySelectorAll("button")) button.disabled = true;
    try {
      const { error } = await current.client.rpc("cyvanta_resolve_payout", { p_id: id, p_paid: paid, p_reference: reference });
      if (error) throw error;
      if (context !== current) return;
      await loadReferralDashboard();
      if (current.account === cyvantaUser?.id) ownerFeedback.textContent = paid ? "Payout marked paid." : "Request declined.";
    } catch (error) {
      if (context === current) ownerFeedback.textContent = error.message || "Could not update payout request.";
    } finally {
      for (const button of controls.querySelectorAll("button")) button.disabled = false;
    }
  }

  async function refresh(client, account, owner, active) {
    const ticket = ++generation;
    const changedAccount = context?.account !== account;
    if (changedAccount) {
      form.reset();
      formVisibility(false);
      feedback.textContent = "";
      ownerFeedback.textContent = "";
      queue.replaceChildren();
      history.replaceChildren();
    }
    context = { client, account, owner, active };
    if (changedAccount || !active) learner.hidden = true;
    ownerPanel.hidden = !owner;
    if (!owner) {
      queue.replaceChildren();
      unread.clear();
      updateNotification();
    }
    open.disabled = true;
    if (!client || !account) return;
    const calls = [];
    if (active) calls.push((async () => {
      const { data, error } = await client.rpc("cyvanta_payout_accounts");
      if (ticket !== generation) return;
      if (error) {
        learner.hidden = true;
        open.hidden = true;
        formVisibility(false);
        return;
      }
      balance.textContent = `${formatReferralMoney(data.available_paise)} available for payout`;
      const pending = data.requests.some(item => item.status === "requested");
      open.hidden = open.disabled = pending || Number(data.available_paise) < minimumPayoutPaise;
      if (open.disabled) formVisibility(false);
      history.replaceChildren(...data.requests.map(item =>
        element("li", `${new Date(item.created_at).toLocaleDateString("en-IN")} · ${formatReferralMoney(item.amount_paise)} · ${states[item.status]}`)));
      learner.hidden = false;
    })());
    if (owner) calls.push((async () => {
      const [payouts, interviews] = await Promise.allSettled([
        client.rpc("cyvanta_payout_accounts", { p_owner:true }),
        client.rpc("cyvanta_admin_interview_requests")
      ]);
      if (ticket !== generation) return;
      const payoutData = payouts.status === "fulfilled" && !payouts.value.error ? payouts.value.data : null;
      const interviewData = interviews.status === "fulfilled" && !interviews.value.error ? interviews.value.data : null;
      const items = [
        ...(payoutData?.requests || []),
        ...(interviewData || []).map(item => ({...item,kind:"interview",status:"requested"}))
      ].sort((a,b) => Number(b.status === "requested") - Number(a.status === "requested") ||
        Date.parse(b.created_at) - Date.parse(a.created_at));
      renderOwner(items);
      const failures = [!payoutData && "payout", !interviewData && "mock interview"].filter(Boolean);
      ownerFeedback.textContent = failures.length ? `Couldn’t load ${failures.join(" or ")} requests. Try refreshing.` : "";
    })());
    await Promise.all(calls);
  }

  open.addEventListener("click", () => formVisibility(form.hidden));
  ownerPanel.querySelector("button").addEventListener("click", () => {
    if (context) refresh(context.client, context.account, context.owner, context.active);
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const current = context;
    if (!current?.active || open.disabled) return;
    const fields = new FormData(form);
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    open.disabled = true;
    feedback.textContent = "Sending request…";
    try {
      const { error } = await current.client.rpc("cyvanta_submit_payout", {
        p_upi: fields.get("upi")
      });
      if (error) throw error;
      if (context !== current) return;
      form.reset();
      formVisibility(false);
      feedback.textContent = "Payout request sent for review.";
    } catch (error) {
      if (context === current) feedback.textContent = error.message || "Could not send the request.";
    } finally {
      submit.disabled = false;
      if (context === current) await refresh(current.client, current.account, current.owner, current.active);
    }
  });

  window.CyvantaPayouts = { refresh };
})();
