(() => {
  const storageKey = "cyvanta-review-invite";
  const hashMatch = /^#review-invite=([a-f0-9]{64})$/.exec(location.hash);
  let token = hashMatch?.[1] || sessionStorage.getItem(storageKey);
  if (hashMatch) {
    sessionStorage.setItem(storageKey, token);
    history.replaceState(history.state, "", location.pathname + location.search);
  }

  const banner = document.getElementById("review-invitation");
  const inviteMessage = document.getElementById("review-invitation-message");
  const ownerPanel = document.getElementById("review-invites-admin");
  const form = document.getElementById("review-invite-form");
  const ownerStatus = document.getElementById("review-invite-status");
  const list = document.getElementById("review-invite-list");
  const linkBox = document.getElementById("review-invite-result");
  const link = document.getElementById("review-invite-url");
  const signup = document.getElementById("review-invite-signup");
  const login = document.getElementById("review-invite-login");
  let context = {};
  let claiming = false;

  function setPendingMessage(text) {
    inviteMessage.textContent = text;
    banner.hidden = false;
  }

  function clearPendingToken() {
    token = null;
    sessionStorage.removeItem(storageKey);
  }

  async function claim(session) {
    if (!token || !session.user || claiming) return;
    claiming = true;
    try {
      const { data, error } = await session.client.rpc("cyvanta_accept_review_invite", { p_token: token });
      if (context !== session) return;
      if (error) throw error;
      clearPendingToken();
      const expiry = new Date(data).toLocaleDateString("en-IN", { dateStyle: "medium" });
      setPendingMessage(`Your course and SOC Lab access is available until ${expiry}. Open Refer & earn for your referral link.`);
      login.hidden = true;
      void refreshCyvantaEntitlement().catch(console.error);
      void loadReferralDashboard().catch(console.error);
    } catch (error) {
      if (context === session) setPendingMessage(error.message || "Could not accept the invite. Try signing in again.");
    } finally {
      claiming = false;
      if (context !== session) void claim(context);
    }
  }

  function sync(client, user, owner) {
    if (context.client === client && context.user?.id === user?.id && context.owner === owner) return;
    context = { client, user, owner };
    ownerPanel.hidden = !owner;
    list.replaceChildren();
    form.reset();
    ownerStatus.textContent = "";
    linkBox.hidden = true;
    link.value = "";

    if (owner && document.getElementById("page-referrals").classList.contains("active")) void refreshList();
    if (!token) {
      banner.hidden = true;
      return;
    }
    signup.hidden = !!user;
    login.hidden = false;
    login.textContent = user ? "Switch account" : "Sign in";
    setPendingMessage(user ? "Checking your invite…" :
      "Create an account using the email your invite was sent to. After verifying your email, reopen this link and sign in.");
    if (hashMatch && !user) openAuth("signup");
    const session = context;
    if (user) setTimeout(() => { if (context === session) void claim(session); }, 0);
  }

  async function refreshList() {
    const session = context;
    if (!session.owner) return;
    const { data, error } = await session.client.rpc("cyvanta_list_review_invites");
    if (context !== session) return;
    if (error) {
      ownerStatus.textContent = "Could not load reviewer invites.";
      return;
    }
    list.replaceChildren();
    for (const invite of data) {
      const row = document.createElement("li");
      const description = document.createElement("span");
      const date = invite.status === "Active" ? invite.access_until : invite.claim_by;
      const deadline = new Date(date).toLocaleDateString("en-IN", { dateStyle: "medium" });
      const suffix = { Active: ` · Access ends ${deadline}`, Pending: ` · Claim by ${deadline}` };
      description.textContent = `${invite.email} · ${invite.status}${suffix[invite.status] || ""}`;
      row.append(description);
      if (["Pending", "Active"].includes(invite.status)) {
        const revoke = document.createElement("button");
        revoke.className = "btn btn-outline";
        revoke.type = "button";
        revoke.textContent = "Revoke";
        revoke.addEventListener("click", async () => {
          revoke.disabled = true;
          const { error: revokeError } = await session.client.rpc("cyvanta_revoke_review_invite", { p_id: invite.id });
          if (context !== session) return;
          if (revokeError) {
            ownerStatus.textContent = revokeError.message;
            revoke.disabled = false;
          } else {
            linkBox.hidden = true;
            link.value = "";
            ownerStatus.textContent = "Invite access revoked.";
            void refreshList();
          }
        });
        row.append(revoke);
      }
      list.append(row);
    }
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const session = context;
    if (!session.owner) return;
    const submit = form.querySelector("button");
    submit.disabled = true;
    linkBox.hidden = true;
    link.value = "";
    ownerStatus.textContent = "";
    try {
      const { data, error } = await session.client.rpc("cyvanta_create_review_invite", { p_email: form.elements.email.value.trim() });
      if (context !== session) return;
      if (error) throw error;
      const url = new URL(location.pathname, location.origin);
      url.hash = `review-invite=${data}`;
      link.value = url.href;
      linkBox.hidden = false;
      ownerStatus.textContent = "Invite ready. Copy the link and send it to the recipient.";
      form.reset();
      await refreshList();
    } catch (error) {
      if (context === session) ownerStatus.textContent = error.message || "Could not create the invite.";
    } finally {
      submit.disabled = false;
    }
  });

  document.getElementById("review-invite-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      ownerStatus.textContent = "Invite link copied.";
    } catch {
      link.select();
      ownerStatus.textContent = "Copy the highlighted link.";
    }
  });
  signup.addEventListener("click", () => openAuth("signup"));
  login.addEventListener("click", async () => {
    if (context.user) {
      const { error } = await context.client.auth.signOut();
      if (error) {
        setPendingMessage("Could not sign out. Use your profile menu and try again.");
        return;
      }
    }
    openAuth("login");
  });
  document.querySelector('[data-page="referrals"]').addEventListener("click", () => void refreshList());
  window.CyvantaReviewInvites = { sync };
})();
