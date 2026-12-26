(() => {
  const caseId = "CYV-CASE-0213";
  const nextCaseId = "CYV-CASE-LOUD-PRINTER";
  const lab = document.getElementById("page-lab");
  const panel = document.getElementById("mission-guide");
  const read = name => document.getElementById(`mission-guide-${name}`);
  const heading = read("title");
  const instructions = read("instructions");
  const options = read("options");
  const answers = read("answers");
  const feedback = read("feedback");
  const action = read("action");
  const records = read("records");
  const exit = read("exit");
  const back = read("back");
  const host = "PAYROLL-LT-07";
  const clues = [
    {
      tool:"siem", label:"SIEM Search", title:"Check the approved work",
      task:"Read change record FIN-241. Compare its approved time and account with the alert in the briefing.",
      question:"Does FIN-241 cover the 02:13 sign-in?",
      choices:["Yes, the account and time match the change record.", "No, the sign-in is outside the approved window."],
      correct:0,
      hint:"Compare 02:13 UTC with the start and end times in FIN-241.",
      takeaway:"The change record covers the time and account. Verify the device before trusting the sign-in."
    },
    {
      tool:"edr", label:"EDR Explorer", title:"Identify the device",
      task:"Read the record for PAYROLL-LT-07. EDR is the tool that tells you what happened on a specific device.",
      question:"What does the endpoint record confirm?",
      choices:["The device has an unfamiliar certificate.", "The device has the same certificate previously linked to the analyst."],
      correct:1,
      hint:"Look for the certificate and whether the device meets the organisation’s security requirements.",
      takeaway:"The matching certificate and compliant posture support that this is the analyst’s usual managed device."
    },
    {
      tool:"windows", label:"Windows Events", title:"Read the sign-in event",
      task:"Find Event ID 4624 for PAYROLL-LT-07. The event ID means successful sign-in. Read the message to see how the user signed in.",
      question:"How did the analyst sign in?",
      choices:["Locally, at the workstation console.", "Remotely, from a different device."],
      correct:0,
      hint:"Look for the words interactive and remote in the event message.",
      takeaway:"This was an interactive sign-in at the workstation. Check the network as a final cross-check."
    },
    {
      tool:"network", label:"Network", title:"Check the network",
      task:"Compare the network record around 02:13 with the workstation’s usual network activity.",
      question:"Was the network activity expected?",
      choices:["Yes, it came from the approved payroll network.", "No, it came from an unfamiliar source."],
      correct:0,
      hint:"Read the message beside the source IP. The IP address is useful here because the record tells you what it usually belongs to.",
      takeaway:"The approved network agrees with the change record, endpoint and Windows event. Now decide what those sources support together."
    }
  ];

  let step = -1;
  let opened = false;
  let checked = false;
  const filters = ["siem-query", "windows-filter", "windows-event-filter", "network-search"]
    .map(id => document.getElementById(id));
  let priorFilters = [];

  function refresh() {
    const currentCase = attackScenarios[activeScenario]?.id === caseId && selectedAlert === caseId;
    panel.hidden = lab.inert || !lab.classList.contains("active") ||
      Boolean(selectedAlert && !currentCase);
    if (step >= 0 && !currentCase && !lab.inert) reset();
    const clue = clues[step];
    const assessment = step === clues.length;
    const complete = assessment && scenarioAttempt?.scenarioId === caseId;

    read("step").textContent = clue ? `Clue ${step + 1} of ${clues.length}`
      : complete ? "Guided case complete" : assessment ? "Final assessment" : "Guided case";
    heading.textContent = clue?.title ?? (complete ? `Case closed · ${scenarioAttempt.score}/100`
      : assessment ? "Make your own call" : "Your first investigation");
    instructions.textContent = clue ? (opened ? clue.task : step === 0
      ? "A finance account signed in at 02:13 UTC. Could it be part of the early payroll run? Open SIEM Search to check what work was approved."
      : `Open ${clue.label} to review the next clue.`)
      : complete ? "Read the feedback in your assessment, then investigate a new alert on your own."
      : assessment ? "Choose a classification and response. In your notes, cite at least two records and explain how they support your choice. Run the simulated response and submit to see your score."
      : "Work an after-hours sign-in with step-by-step coaching in the lab tools.";
    options.hidden = !clue || !opened;
    records.hidden = !clue || !opened;
    back.hidden = !clue || !opened;
    exit.hidden = step < 0 || Boolean(complete);
    action.hidden = assessment && !complete && lab.dataset.missionStage === "decision";
    action.textContent = clue ? (!opened ? `Open ${clue.label} →`
      : checked ? (step === clues.length - 1 ? "Go to assessment →" : "Next clue →") : "Check my answer")
      : complete ? "Try the printer case →" : assessment ? "Open assessment →" : "Start guided case →";
  }

  function reset() {
    priorFilters.forEach((value, index) => { filters[index].value = value; });
    priorFilters = [];
    step = -1;
    opened = false;
    checked = false;
    answers.replaceChildren();
    feedback.textContent = "";
  }

  function focusGuide() {
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:"start"});
  }

  function focusConsole(tool) {
    const target = document.querySelector(`#console-${tool} h3`);
    target.setAttribute("tabindex", "-1");
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"start"});
  }

  function showRecords(clue) {
    switch (clue.tool) {
      case "siem":
        document.getElementById("siem-query").value = `search source_console=SIEM host=${host} | table _time, host, user, message`;
        break;
      case "windows":
        document.getElementById("windows-filter").value = host;
        document.getElementById("windows-event-filter").value = "4624";
        break;
      case "network":
        document.getElementById("network-search").value = host;
        break;
    }
    activateConsole(clue.tool);
    if (clue.tool === "edr") {
      document.querySelector(`#endpoint-list [data-host="${host}"]`)?.click();
    }
  }

  function prepareQuestion(clue) {
    read("question").textContent = clue.question;
    answers.replaceChildren(...clue.choices.map((choice, index) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "guided-clue";
      input.value = String(index);
      label.append(input, choice);
      return label;
    }));
  }

  action.addEventListener("click", () => {
    if (lab.inert) return;
    const clue = clues[step];
    if (clue && !opened) {
      opened = true;
      prepareQuestion(clue);
      showRecords(clue);
      focusConsole(clue.tool);
      return;
    }
    if (clue && !checked) {
      const selected = answers.querySelector(":checked");
      if (!selected) {
        feedback.textContent = "Choose an answer after reading the record.";
        answers.querySelector("input").focus();
        return;
      }
      checked = Number(selected.value) === clue.correct;
      feedback.textContent = checked ? clue.takeaway : clue.hint;
      if (checked) {
        for (const input of answers.querySelectorAll("input")) input.disabled = true;
      }
      refresh();
      return;
    }
    if (step < 0) {
      window.CyvantaInvestigations.openCase(caseId, { guided:true });
      // The queued case stays behind the regular access check.
      return;
    }
    if (step === clues.length && scenarioAttempt?.scenarioId === caseId) {
      reset();
      window.CyvantaInvestigations.openCase(nextCaseId);
      return;
    }
    opened = false;
    checked = false;
    feedback.textContent = "";
    if (clue) step++;
    if (step === clues.length) activateConsole("scenario");
    refresh();
    focusGuide();
  });
  records.addEventListener("click", () => {
    const clue = clues[step];
    showRecords(clue);
    focusConsole(clue.tool);
  });
  back.addEventListener("click", focusGuide);
  exit.addEventListener("click", () => {
    reset();
    const tool = lab.querySelector(".console-tab.active")?.dataset.console;
    if (tool === "siem") runSiem();
    if (tool === "windows") renderWindows();
    if (tool === "network") renderNetwork();
    window.CyvantaLabMission.refresh();
    action.focus();
  });

  window.CyvantaFirstCase = {
    refresh,
    reset,
    isActive: () => step >= 0,
    start() {
      reset();
      priorFilters = filters.map(input => input.value);
      step = 0;
      refresh();
      focusGuide();
    },
    route(page) {
      if (page !== "lab") reset();
    }
  };
  refresh();
})();
