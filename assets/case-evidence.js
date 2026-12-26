(() => {
  const desk = document.getElementById("evidence-desk");
  const help = document.getElementById("evidence-desk-help");
  const records = document.getElementById("evidence-desk-records");
  const count = document.getElementById("evidence-pin-count");
  const sources = {
    siem: {name:"SIEM", label:"Alert records"},
    edr: {name:"EDR", label:"Device records"},
    windows: {name:"Windows", label:"Windows records"},
    network: {name:"Network", label:"Network records"}
  };
  const notebook = new Map();
  let lastView = "";

  function makeRecord(event, { pins, index, canPin }) {
    const row = document.createElement("li");
    const content = document.createElement("div");
    const timestamp = document.createElement("small");
    timestamp.textContent = `${event.time} UTC · ${event.source}`;
    const title = document.createElement("h3");
    title.textContent = event.title;
    const detail = document.createElement("p");
    detail.textContent = event.detail;
    content.append(timestamp, title, detail);
    row.append(content);

    if (canPin) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "console-btn evidence-pin";
      const update = () => {
        const pinned = pins.has(index);
        button.setAttribute("aria-label", `Pin clue: ${event.title}`);
        button.setAttribute("aria-pressed", String(pinned));
        button.textContent = pinned ? "Pinned ✓" : "Pin clue";
      };
      update();
      button.addEventListener("click", () => {
        if (pins.has(index)) pins.delete(index);
        else pins.add(index);
        update();
        updateCount(pins);
      });
      row.append(button);
    }
    return row;
  }

  function updateCount(pins) {
    count.textContent = `${pins.size} pinned`;
  }

  function refresh(item, phase) {
    const scenario = item?.scenario;
    const tool = document.querySelector(".console-tab.active")?.dataset.console;
    const source = sources[tool];
    const canPin = phase === "clues" && source && scenarioDiscovered.includes(source.name);
    const review = phase === "decision";
    desk.hidden = !scenario || window.CyvantaFirstCase?.isActive() || !(canPin || review);
    if (desk.hidden) {
      lastView = "";
      return;
    }

    const pins = notebook.get(scenario.id) || new Set();
    notebook.set(scenario.id, pins);
    const view = `${scenario.id}:${phase}:${tool}`;
    if (view === lastView) return;
    lastView = view;

    updateCount(pins);
    help.textContent = canPin ? `${source.label} · Pin the records that support your theory.`
      : pins.size ? "Use your pinned records to explain your decision below."
      : "No clues pinned yet. You can review the evidence below or return to the tools to pin a record.";
    const matching = scenario.events.flatMap((event, index) => {
      const relevant = canPin ? event.source === source.name : pins.has(index);
      return relevant ? [makeRecord(event, {pins,index,canPin})] : [];
    });
    records.replaceChildren(...matching);
  }

  window.CyvantaCaseEvidence = { refresh };
})();
