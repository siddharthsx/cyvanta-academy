(() => {
  const lab = document.getElementById("page-lab");
  const cover = document.getElementById("mission-case-cover");
  const title = document.getElementById("mission-title");
  const hint = document.getElementById("mission-hint");
  const progress = document.getElementById("mission-progress");
  const readout = document.getElementById("mission-readout");
  const phases = [...lab.querySelectorAll("[data-mission-step]")];
  let phase = "brief";

  const hints = {
    brief:"Read the briefing. Pick an alert from the queue or open a case file.",
    clues:"Check all four sources. Each one adds a piece of the story.",
    decision:"Make your call, run a simulated response, and submit your case."
  };

  function refresh() {
    const alert = alerts.find(item => item.id === selectedAlert);
    const linkedCase = alert?.scenarioId && alert.scenarioId === attackScenarios[activeScenario]?.id;
    const files = window.CyvantaInvestigations;
    const caseFile = linkedCase ? files?.findCase(alert.scenarioId) : null;
    lab.toggleAttribute("data-case-file", Boolean(caseFile));
    cover.hidden = !caseFile;
    if (caseFile) {
      const path = files.coverPath(caseFile);
      if (cover.getAttribute("src") !== path) cover.src = path;
    }
    const inspected = linkedCase ? scenarioDiscovered.length : 0;
    const submitted = linkedCase && scenarioAttempt?.scenarioId === alert.scenarioId;
    title.textContent = alert?.title || "Your next case awaits";
    hint.textContent = caseFile && phase === "brief" ? caseFile.summary : hints[phase];
    progress.value = inspected;
    readout.textContent = submitted
      ? `Case submitted · ${scenarioAttempt.score}/100`
      : `${inspected} of ${scenarioSources.length} clues checked`;

    lab.dataset.missionStage = phase;
    document.getElementById("lab-console-heading").textContent =
      phase === "decision" ? "Assessment" : "Investigation tools";
    for (const button of phases) {
      const current = button.dataset.missionStep === phase;
      if (current) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
      button.disabled = !linkedCase && button.dataset.missionStep !== "brief";
    }
    window.CyvantaFirstCase?.refresh();
    window.CyvantaCaseEvidence?.refresh(caseFile, phase);
  }

  function setPhase(next) {
    phase = next;
    refresh();
  }

  for (const button of phases) {
    button.addEventListener("click", () => {
      switch (button.dataset.missionStep) {
        case "brief": setPhase("brief"); break;
        case "clues": activateConsole("siem"); break;
        case "decision": activateConsole("scenario"); break;
      }
    });
  }

  window.CyvantaLabMission = {
    brief: () => setPhase("brief"),
    refresh,
    tool(name) { setPhase(name === "scenario" ? "decision" : "clues"); }
  };
  refresh();
})();
