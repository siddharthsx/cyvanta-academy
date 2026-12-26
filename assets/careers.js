(() => {
  const page = document.getElementById("page-interview");
  const request = document.getElementById("career-request");
  const requestStatus = document.getElementById("career-interview-status");
  const heading = document.getElementById("career-jobs-title");
  const jobsStatus = document.getElementById("career-jobs-status");
  const retry = document.getElementById("career-jobs-retry");
  const list = document.getElementById("career-jobs-list");
  const pagination = document.getElementById("career-jobs-pagination");
  const indicator = document.getElementById("career-jobs-page");
  const previous = document.getElementById("career-jobs-prev");
  const next = document.getElementById("career-jobs-next");

  let generation = 0;
  let requestGeneration = 0;
  let selectedPage = 1;
  const dateFormat = new Intl.DateTimeFormat("en-IN", {dateStyle:"medium",timeZone:"Asia/Kolkata"});

  function showRequest(pending) {
    request.disabled = pending;
    request.textContent = pending ? "Session requested" : "Request a one-on-one session →";
    requestStatus.textContent = pending ? "Your request is in. We’ll contact you to arrange a time." : "";
  }

  async function sessionChanged() {
    const run = ++requestGeneration;
    showRequest(false);
    if (!page.classList.contains("active") || !cyvantaUser || !cyvantaSupabase) return;
    request.disabled = true;
    try {
      const {data, error} = await cyvantaSupabase.rpc("cyvanta_my_interview_request");
      if (run !== requestGeneration) return;
      if (error) throw error;
      showRequest(Boolean(data));
    } catch {
      if (run === requestGeneration) request.disabled = false;
    }
  }

  request.addEventListener("click", async () => {
    if (!cyvantaUser) { openAuth(); return; }
    if (!cyvantaSupabase) return;
    const run = ++requestGeneration;
    request.disabled = true;
    requestStatus.textContent = "Sending your request…";
    try {
      const {data, error} = await cyvantaSupabase.rpc("cyvanta_request_interview");
      if (run !== requestGeneration) return;
      if (error || !data) throw error;
      showRequest(true);
      if (cyvantaIsOwner) void loadReferralDashboard().catch(console.error);
    } catch (error) {
      if (run !== requestGeneration) return;
      request.disabled = false;
      requestStatus.textContent = error?.code === "42501"
        ? "Verify your account email before requesting a session."
        : "Couldn’t send your request. Please try again.";
    }
  });

  async function apply(id, button) {
    if (!cyvantaUser) { openCyvantaUnlockModal(null, {jobBoard:true}); return; }
    if (!cyvantaSupabase) return;
    const account = cyvantaUser.id;
    button.disabled = true;
    jobsStatus.textContent = "";
    try {
      const {data, error} = await cyvantaSupabase.rpc("cyvanta_career_apply", {p_id:id});
      if (cyvantaUser?.id !== account || !button.isConnected || !page.classList.contains("active")) return;
      if (error || !data) throw error;
      if (!data.allowed) { openCyvantaUnlockModal(null, {jobBoard:true}); return; }
      if (!data.url) {
        jobsStatus.textContent = "This listing is no longer available. Choose another opening.";
        return;
      }
      const url = new URL(data.url);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid application link");
      location.assign(url.href);
    } catch {
      if (cyvantaUser?.id === account && button.isConnected) {
        jobsStatus.textContent = "Couldn’t open the application. Please try again.";
      }
    } finally {
      button.disabled = false;
    }
  }

  function jobCard(job) {
    const row = document.createElement("li");
    const copy = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = job.title;
    const metadata = document.createElement("p");
    metadata.textContent = `${job.location} · ${job.experience} · Posted ${dateFormat.format(new Date(job.posted_on))}`;
    const description = document.createElement("p");
    description.textContent = job.description;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "case-open";
    button.textContent = "Apply →";
    button.setAttribute("aria-label", `Apply for ${job.title}`);
    button.addEventListener("click", () => apply(job.id, button));
    copy.append(title, metadata, description);
    row.append(copy, button);
    return row;
  }

  async function loadJobs(target = 1, focus = false) {
    const run = ++generation;
    jobsStatus.textContent = "Loading job openings…";
    retry.hidden = true;
    previous.disabled = next.disabled = true;
    try {
      if (!cyvantaSupabase) throw new Error("Job board connection unavailable");
      const {data, error} = await cyvantaSupabase.rpc("cyvanta_career_jobs", {p_page:target});
      if (run !== generation) return;
      if (error || !data) throw error;
      selectedPage = data.page;
      const totalPages = Math.max(1, Math.ceil(data.total / data.page_size));
      list.replaceChildren(...data.jobs.map(jobCard));
      jobsStatus.textContent = data.jobs.length ? "" : "No verified openings in the current 30-day window.";
      indicator.textContent = `Page ${selectedPage} of ${totalPages}`;
      pagination.hidden = totalPages < 2;
      previous.disabled = selectedPage <= 1;
      next.disabled = selectedPage >= totalPages;
      if (focus) {
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:"start"});
      }
    } catch {
      if (run !== generation) return;
      jobsStatus.textContent = "Couldn’t load the job board. Please try again.";
      retry.hidden = false;
      pagination.hidden = true;
    }
  }

  previous.addEventListener("click", () => loadJobs(selectedPage - 1, true));
  next.addEventListener("click", () => loadJobs(selectedPage + 1, true));
  retry.addEventListener("click", () => loadJobs(selectedPage));
  window.CyvantaCareers = {
    sessionChanged() {
      requestGeneration++;
      showRequest(false);
      // Supabase requires network calls to run outside its auth-state callback.
      setTimeout(() => {
        if (!page.classList.contains("active")) return;
        void sessionChanged();
        if (!list.children.length) void loadJobs(selectedPage);
      }, 0);
    },
    route(name) {
      if (name === "interview") {
        void sessionChanged();
        void loadJobs(selectedPage);
      } else {
        generation++;
        requestGeneration++;
      }
    }
  };
  if (location.hash === "#interview") showPage("interview");
})();
