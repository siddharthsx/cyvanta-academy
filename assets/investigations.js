(() => {
  const signInCase = {
    id: "CYV-CASE-0213",
    catalogOnly: true,
    title: "The 02:13 sign-in",
    difficulty: "BEGINNER",
    brief: "At 02:13 UTC the SOC receives an after-hours sign-in alert for a finance account. The employee is slated for an early payroll run. Compare the audit trail with the approved activity before deciding how to classify the alert.",
    host: "PAYROLL-LT-07",
    user: "payroll.analyst",
    sourceIp: "192.0.2.42",
    expected: "False Positive",
    response: "Monitor only; no containment",
    events: [
      {time:"02:00:00",source:"SIEM",title:"Approved payroll window",detail:"Change record FIN-241 authorises payroll.analyst to work from 02:00 to 03:00 UTC."},
      {time:"02:12:48",source:"EDR",title:"Known managed device",detail:"PAYROLL-LT-07 reports the same device certificate previously associated with the analyst. Endpoint posture is compliant."},
      {time:"02:13:00",source:"Windows",title:"Event ID 4624 — successful logon",detail:"The analyst signs in at the console of PAYROLL-LT-07. The session is interactive and not remote."},
      {time:"02:13:04",source:"Network",title:"Usual office network",detail:"The workstation traffic uses the approved payroll network. The source IP matches its regular address."},
      {time:"02:14:19",source:"SIEM",title:"Expected payroll application activity",detail:"The account opens the payroll application and performs a read-only check listed in FIN-241."}
    ],
    objectives: [
      {id:"window",label:"The approved change record covers the alert time and account.",weight:10},
      {id:"device",label:"The endpoint is a known, managed device.",weight:10},
      {id:"sign-in",label:"Windows logged a local interactive sign-in.",weight:10},
      {id:"network",label:"The network address matches the usual payroll workstation.",weight:10},
      {id:"application",label:"The application action matches the approved payroll run.",weight:10},
      {id:"unmanaged",label:"An unmanaged device opened the payroll application.",supported:false},
      {id:"remote",label:"Windows recorded a remote logon from an unfamiliar network.",supported:false}
    ],
    explain:"The after-hours rule fired as configured. The approved window, familiar device, local sign-in, regular network, and expected application action support closing the incident as a false positive. Record the evidence and continue routine monitoring."
  };

  attackScenarios.push(signInCase);

  const cases = [
    {scenarioId:signInCase.id, area:"Identity triage", cover:"identity", summary:"A finance account signs in after hours. Is it suspicious activity or expected work?"},
    {scenarioId:"CYV-RANGE-004", area:"Account security", cover:"account", summary:"An employee reports MFA prompts they didn’t initiate. Trace the sign-in and what happened next."},
    {scenarioId:"CYV-RANGE-006", area:"Network investigation", cover:"network", summary:"A workstation sends a burst of unusual DNS traffic. Investigate whether the pattern warrants escalation."}
  ].map(item => ({...item, scenario:attackScenarios.find(scenario => scenario.id === item.scenarioId)}));

  const catalog = document.getElementById("case-catalog");
  const briefing = document.getElementById("case-briefing");
  const filters = [...document.querySelectorAll("[data-case-level]")];
  let level = "all";
  let selectedCase;
  let queuedCase;

  function element(tag, text, className = "") {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function refresh() {
    const attempts = scenarioStore().filter(row => cases.some(item => item.scenarioId === row.scenarioId));
    const scores = new Map();
    for (const row of attempts) {
      const score = Number(row.score);
      if (Number.isFinite(score)) scores.set(row.scenarioId, Math.max(scores.get(row.scenarioId) ?? 0, score));
    }
    document.getElementById("case-completed").textContent = `${scores.size} / ${cases.length}`;
    document.getElementById("case-best").textContent = scores.size ? `${Math.max(...scores.values())} / 100` : "—";
    const cards = cases.filter(item => level === "all" || item.scenario.difficulty === level).map(item => {
      const card = element("article", "", "case-card");
      const image = element("div", "", `case-image case-image-${item.cover}`);
      image.setAttribute("aria-hidden", "true");
      const content = element("div", "", "case-card-body");
      const top = element("p", `${item.scenario.difficulty.toLowerCase()} · ${item.area}`, "dispatch-kicker");
      const title = element("h3", item.scenario.title);
      const summary = element("p", item.summary, "case-summary");
      const footer = element("div", "", "case-card-footer");
      const open = element("button", "Read briefing →", "case-open");
      open.type = "button";
      open.dataset.caseId = item.scenarioId;
      open.setAttribute("aria-label", `Read briefing for ${item.scenario.title}`);
      const score = scores.get(item.scenarioId);
      footer.append(open);
      if (score !== undefined) footer.append(element("span", `Best ${score}/100`, "case-score"));
      content.append(top, title, summary, footer);
      card.append(image, content);
      return card;
    });
    catalog.replaceChildren(...cards);
  }

  function openQueuedCase() {
    if (!queuedCase) return false;
    const { scenario } = queuedCase;
    queuedCase = null;
    const id = scenario.id;
    if (!alerts.some(alert => alert.id === id)) {
      alerts.unshift({
        id, scenarioId:scenario.id, title:scenario.title,
        severity:({BEGINNER:"MEDIUM", INTERMEDIATE:"HIGH", ADVANCED:"CRITICAL"})[scenario.difficulty],
        source:scenario.events[0].source, host:scenario.host, user:scenario.user || "training.user",
        ip:scenario.sourceIp || "192.0.2.42", time:scenario.events[0].time,
        events:[...new Set(scenario.events.map(event => event.source))].join(" + "),
        mitre:"Validate during investigation", summary:scenario.brief, evidence:[],
        hint:"Check all four consoles before classifying the alert. Run the simulated response and submit your assessment in SOAR & Assessment."
      });
    }
    alertFilter = "ALL";
    document.getElementById("filter-alerts").textContent = "ALL ▾";
    selectAlert(id);
    activateConsole("scenario");
    return true;
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-case-id]");
    if (!button) return;
    const item = cases.find(entry => entry.scenarioId === button.dataset.caseId);
    if (!item) return;
    if (!document.getElementById("page-investigations").classList.contains("active")) showPage("investigations");
    selectedCase = item;
    document.getElementById("case-briefing-level").textContent = `${item.scenario.difficulty.toLowerCase()} · ${item.area}`;
    document.getElementById("case-briefing-title").textContent = item.scenario.title;
    document.getElementById("case-briefing-context").textContent = item.scenario.brief;
    briefing.showModal();
  });
  briefing.querySelector(".case-close").addEventListener("click", () => briefing.close());
  document.getElementById("case-launch").addEventListener("click", () => {
    if (!selectedCase) return;
    queuedCase = selectedCase;
    briefing.close();
    showPage("lab");
  });
  for (const button of filters) {
    button.addEventListener("click", () => {
      level = button.dataset.caseLevel;
      for (const filter of filters) filter.setAttribute("aria-pressed", String(filter === button));
      refresh();
    });
  }

  window.CyvantaInvestigations = {
    openQueuedCase,
    refresh,
    route(page) {
      if (page !== "lab") queuedCase = null;
      if (page === "investigations") refresh();
    }
  };
  if (location.hash === "#investigations") showPage("investigations");
})();
