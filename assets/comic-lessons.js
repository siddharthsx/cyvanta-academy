(() => {
  // The artwork is decorative. Every lesson still comes from its existing renderer.
  const moduleScenes = [
    "connected-world", "network-streets", "operating-systems", "threat-board",
    "log-timeline", "siem-desk", "triage", "endpoint", "intelligence",
    "phishing", "response", "interview"
  ];
  const fundamentalsScenes = [
    moduleScenes[0], "soc-shift", "cia-triad", "attack-surface",
    "risk-scale", "events-to-incidents", "defence-in-depth"
  ];
  const portraits = ["raccoon", "fox", "frog", "owl"];
  const directory = "assets/images/lesson-comics/";

  function image(name, size, className) {
    const art = document.createElement("img");
    art.src = `${directory}${name}.webp`;
    art.width = size[0];
    art.height = size[1];
    art.className = className;
    art.alt = "";
    art.loading = "lazy";
    art.decoding = "async";
    return art;
  }

  function illustrate(moduleIndex, lessonIndex) {
    const article = document.querySelector("#lesson-content .article-column");
    if (!article) return;

    const opening = article.querySelector(".article-lead, .lesson-opening, .lesson-foundation");
    const scene = moduleIndex === 0 ? fundamentalsScenes[lessonIndex] : moduleScenes[moduleIndex];
    const panel = document.createElement("div");
    panel.className = "lesson-comic-scene";
    panel.setAttribute("aria-hidden", "true");
    const squarePanel = moduleIndex === 0 && lessonIndex > 0;
    panel.classList.toggle("lesson-comic-scene-square", squarePanel);
    panel.append(image(scene, squarePanel ? [512,512] : [720,480], "lesson-comic-image"));
    const earlyParagraph = opening?.querySelector("p");
    (earlyParagraph || opening || article.querySelector(".lesson-head")).after(panel);

    const sections = article.querySelectorAll("[id^='lesson-section-']");
    const midway = sections[Math.floor(sections.length / 2)];
    if (midway) {
      midway.prepend(image(portraits[(moduleIndex + lessonIndex + 1) % portraits.length],
        [224,224], "lesson-comic-avatar lesson-comic-margin"));
    }

    const note = article.querySelector(".article-note, .foundation-note, .mentor-tip");
    const checkpoint = article.querySelector("#lesson-practice") || article.querySelector("#lesson-check");
    if (note) {
      note.classList.add("lesson-comic-note");
      note.prepend(image(portraits[(moduleIndex + lessonIndex) % portraits.length], [224,224], "lesson-comic-avatar"));
    }
    if (checkpoint) {
      checkpoint.classList.add("lesson-comic-checkpoint");
      checkpoint.prepend(image(portraits[(moduleIndex + lessonIndex + 2) % portraits.length], [224,224], "lesson-comic-avatar"));
    }
  }

  window.CyvantaComicLessons = { illustrate };
  if (location.hash === "#learning") showPage("learning", false);
})();
