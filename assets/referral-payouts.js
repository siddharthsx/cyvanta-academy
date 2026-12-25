(() => {
  const dashboard = document.querySelector("#referral-dashboard");
  if (!dashboard) return;

  const learner = document.createElement("section");
  learner.className = "referral-payout";
  learner.innerHTML = `
    <div class="payout-heading">
      <div><h3>Referral payouts</h3><p id="payout-balance"></p></div>
      <button class="btn btn-primary" type="button" id="payout-open" aria-expanded="false" aria-controls="payout-form" disabled>Request payout</button>
    </div>
    <p id="payout-feedback" role="status"></p>
    <form id="payout-form" hidden>
      <label>Transfer method
        <select name="method"><option value="upi">UPI</option><option value="bank">Bank transfer</option></select>
      </label>
      <fieldset data-method="upi">
        <label>UPI ID<input name="upi" maxlength="185" placeholder="name@bank" autocomplete="off" required></label>
      </fieldset>
      <fieldset data-method="bank" hidden disabled>
        <label>Account holder<input name="holder" maxlength="100" autocomplete="off" required></label>
        <label>Account number<input name="account" inputmode="numeric" pattern="[0-9]{6,20}" autocomplete="off" required></label>
        <label>IFSC<input name="ifsc" maxlength="11" pattern="[A-Za-z]{4}0[A-Za-z0-9]{6}" autocomplete="off" required></label>
      </fieldset>
      <p>Your request covers the approved balance shown above. The owner reviews it and sends the transfer manually.</p>
      <button class="btn btn-primary" type="submit">Send payout request</button>
    </form>
    <ul class="payout-history" aria-label="Your payout requests"></ul>`;
  dashboard.querySelector(".referral-stats").after(learner);

  const ownerPanel = document.createElement("section");
  ownerPanel.className = "referral-payout";
  ownerPanel.hidden = true;
  ownerPanel.innerHTML = '<div class="payout-heading"><h3>Payout requests</h3><button type="button" class="btn btn-secondary">Refresh</button></div><p role="status"></p><div class="payout-queue"></div>';
  dashboard.after(ownerPanel);

  const form = learner.querySelector("form");
  const open = learner.querySelector("#payout-open");
  const history = learner.querySelector("ul");
  const feedback = learner.querySelector("#payout-feedback");
  const balance = learner.querySelector("#payout-balance");
  const queue = ownerPanel.querySelector(".payout-queue");
  const ownerFeedback = ownerPanel.querySelector('[role="status"]');
  const states = { requested: "Awaiting review", paid: "Paid", declined: "Declined" };
  let generation = 0;
  let context;

  function formVisibility(visible) {
    form.hidden = !visible;
    open.setAttribute("aria-expanded", String(visible));
    if (visible) form.elements.method.focus();
  }

  function updateFields() {
    for (const fields of form.querySelectorAll("fieldset")) {
      fields.disabled = fields.hidden = fields.dataset.method !== form.elements.method.value;
    }
  }

  function element(tag, text, className = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function renderOwner(items) {
    queue.replaceChildren();
    if (!items.length) queue.append(element("p", "No requests yet."));
    for (const item of items) {
      const card = document.createElement("details");
      card.append(element("summary", `${item.promoter || "Referral partner"} · ${formatReferralMoney(item.amount_paise)} · ${states[item.status]}`));
      card.append(element("p", new Date(item.created_at).toLocaleString("en-IN")));
      if (item.destination) {
        card.append(element("p", item.email_sent_at ? "Email notification sent" : "Email notification pending"));
        if (!item.payable) {
          card.append(element("p", "The commission balance changed. Decline this request before sending a transfer."));
        } else if (item.method === "upi") {
          card.append(element("p", `UPI ID · ${item.destination.upi}`, "payout-destination"));
        } else {
          for (const [label, value] of [["Account holder", item.destination.holder], ["Account number", item.destination.account], ["IFSC", item.destination.ifsc]]) {
            card.append(element("p", `${label} · ${value}`, "payout-destination"));
          }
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
      updateFields();
      formVisibility(false);
      feedback.textContent = "";
      ownerFeedback.textContent = "";
      queue.replaceChildren();
      history.replaceChildren();
    }
    context = { client, account, owner, active };
    learner.hidden = !active;
    ownerPanel.hidden = !owner;
    if (!owner) queue.replaceChildren();
    open.disabled = true;
    if (!client || !account) return;
    if (active) balance.textContent = "Checking available balance…";
    const calls = [];
    if (active) calls.push((async () => {
      const { data, error } = await client.rpc("cyvanta_payout_accounts");
      if (ticket !== generation) return;
      if (error) { balance.textContent = "Payout balance unavailable. Try reopening Refer & earn."; return; }
      balance.textContent = `${formatReferralMoney(data.available_paise)} available for payout`;
      const pending = data.requests.some(item => item.status === "requested");
      open.disabled = pending || Number(data.available_paise) <= 0;
      if (open.disabled) formVisibility(false);
      history.replaceChildren(...data.requests.map(item =>
        element("li", `${new Date(item.created_at).toLocaleDateString("en-IN")} · ${formatReferralMoney(item.amount_paise)} · ${states[item.status]}`)));
    })());
    if (owner) calls.push((async () => {
      const { data, error } = await client.rpc("cyvanta_payout_accounts", { p_owner: true });
      if (ticket !== generation) return;
      if (error) { queue.replaceChildren(); ownerFeedback.textContent = "Payout requests could not be loaded."; return; }
      ownerFeedback.textContent = "";
      renderOwner(data.requests);
    })());
    await Promise.all(calls);
  }

  open.addEventListener("click", () => formVisibility(form.hidden));
  form.elements.method.addEventListener("change", updateFields);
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
        p_method: fields.get("method"), p_upi: fields.get("upi"), p_holder: fields.get("holder"),
        p_account: fields.get("account"), p_ifsc: fields.get("ifsc")
      });
      if (error) throw error;
      if (context !== current) return;
      form.reset();
      updateFields();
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
