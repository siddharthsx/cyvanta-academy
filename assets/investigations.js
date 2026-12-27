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

  attackScenarios.push(signInCase, ...cyvantaExtraCaseFiles.map(item => item.scenario));

  const originalCases = [
    {scenarioId:signInCase.id, area:"Identity triage", cover:"identity", summary:"A finance account signs in after hours. Is it suspicious activity or expected work?"},
    {scenarioId:"CYV-RANGE-004", area:"Account security", cover:"account", summary:"An employee reports MFA prompts they didn’t initiate. Trace the sign-in and what happened next."},
    {scenarioId:"CYV-RANGE-006", area:"Network investigation", cover:"network", summary:"A workstation sends a burst of unusual DNS traffic. Investigate whether the pattern warrants escalation."}
  ].map(item => ({...item, scenario:attackScenarios.find(scenario => scenario.id === item.scenarioId)}));
  const cases = [...originalCases, ...cyvantaExtraCaseFiles];

  const findCase = id => cases.find(entry => entry.scenario.id === id);
  const coverPath = item => `assets/images/european-comic/${item.cover}.webp`;

  const catalog = document.getElementById("case-catalog");
  const journal = document.getElementById("case-journal");
  const journalTools = [...journal.querySelectorAll("[data-case-tool]")];
  const filters = [...document.querySelectorAll("[data-case-level]")];
  let level = "all";
  let queuedCase;

  function element(tag, text, className = "") {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function refresh() {
    const attempts = scenarioStore().filter(row => cases.some(item => item.scenario.id === row.scenarioId));
    const scores = new Map();
    for (const row of attempts) {
      const score = Number(row.score);
      if (Number.isFinite(score)) scores.set(row.scenarioId, Math.max(scores.get(row.scenarioId) ?? 0, score));
    }
    document.getElementById("case-completed").textContent = `${scores.size} / ${cases.length}`;
    document.getElementById("case-best").textContent = scores.size ? `${Math.max(...scores.values())} / 100` : "—";
    const cards = cases.filter(item => level === "all" || item.scenario.difficulty === level).map(item => {
      const card = element("article", "", "case-card");
      card.dataset.caseId = item.scenario.id;
      const image = element("img", "", "case-image");
      image.src = coverPath(item);
      image.alt = "";
      image.width = 768;
      image.height = 512;
      image.loading = "lazy";
      image.decoding = "async";
      const content = element("div", "", "case-card-body");
      const top = element("p", `${item.scenario.difficulty.toLowerCase()} · ${item.area}`, "dispatch-kicker");
      const title = element("h3", item.scenario.title);
      const summary = element("p", item.summary, "case-summary");
      const footer = element("div", "", "case-card-footer");
      const open = element("button", "Investigate →", "case-open");
      open.type = "button";
      open.setAttribute("aria-label", `Investigate ${item.scenario.title}`);
      const score = scores.get(item.scenario.id);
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
    const { scenario, guided } = queuedCase;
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
    if (window.CyvantaLabMission) window.CyvantaLabMission.brief();
    else activateConsole("scenario");
    document.getElementById("scenario-level-help").textContent =
      "Start with any clue. Check all four sources before making your final call.";
    refreshJournal();
    if (guided) window.CyvantaFirstCase?.start();
    return true;
  }

  function refreshJournal() {
    const lab = document.getElementById("page-lab");
    const item = cases.find(entry => entry.scenario.id === selectedAlert && entry.scenario.id === attackScenarios[activeScenario]?.id);
    journal.hidden = !item || lab.inert || !lab.classList.contains("active");
    if (journal.hidden) return;

    document.getElementById("case-journal-title").textContent = item.scenario.title;
    document.getElementById("case-journal-summary").textContent = item.scenario.brief;
    document.getElementById("case-journal-quip").textContent = item.quip || "The clues are in the records. What do they tell you?";
    const reviewed = scenarioDiscovered.length;
    const total = scenarioSources.length;
    document.getElementById("case-journal-bar").value = reviewed;
    document.getElementById("case-journal-progress").textContent = scenarioAttempt?.scenarioId === item.scenario.id
      ? `Assessment submitted · ${scenarioAttempt.score}/100`
      : `${reviewed} of ${total} evidence sources checked`;
    for (const tool of journalTools) {
      if (tool.dataset.caseSource) tool.classList.toggle("clue-checked", scenarioDiscovered.includes(tool.dataset.caseSource));
    }
  }

  function openCase(id, { guided = false } = {}) {
    const item = findCase(id);
    if (!item) return;
    queuedCase = { ...item, guided };
    showPage("lab");
  }

  document.addEventListener("click", event => {
    const card = event.target.closest("[data-case-id]");
    if (card) openCase(card.dataset.caseId);
  });
  for (const tool of journalTools) {
    tool.addEventListener("click", () => {
      const tab = document.getElementById(`tool-tab-${tool.dataset.caseTool}`);
      if (!tab) return;
      tab.click();
      tab.focus({preventScroll:true});
      tab.scrollIntoView({block:"center"});
    });
  }

  for (const button of filters) {
    button.addEventListener("click", () => {
      level = button.dataset.caseLevel;
      for (const filter of filters) filter.setAttribute("aria-pressed", String(filter === button));
      refresh();
    });
  }

  window.CyvantaInvestigations = {
    findCase,
    coverPath,
    openCase,
    openQueuedCase,
    hasQueuedCase: () => Boolean(queuedCase),
    refresh,
    refreshJournal,
    route(page) {
      if (page !== "lab") {
        queuedCase = null;
        journal.hidden = true;
      }
      if (page === "investigations") refresh();
    }
  };
  if (location.hash === "#investigations") showPage("investigations");
})();
