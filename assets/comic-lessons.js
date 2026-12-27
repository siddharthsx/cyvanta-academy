(() => {
  const directory = "assets/images/lesson-comics/";
  const moduleCharacters = [
    "shield", "cables", "endpoint", "inspect", "timeline", "timeline",
    "inspect", "endpoint", "inspect", "mail", "checklist", "notes"
  ];
  const fundamentalsCharacters = ["shield", "timeline", "shield", "inspect", "checklist", "timeline", "cables"];

  function placeCharacter(paragraph, name, side) {
    if (!paragraph || paragraph.classList.contains("lesson-character-copy")) return;
    const character = document.createElement("img");
    character.src = `${directory}${name}.webp`;
    character.width = 320;
    character.height = 320;
    character.alt = "";
    character.loading = "lazy";
    character.decoding = "async";
    character.className = `lesson-character lesson-character-${side}`;
    paragraph.classList.add("lesson-character-copy");
    paragraph.prepend(character);
  }

  function prose(container, minimum = 150) {
    return [...(container?.querySelectorAll("p") || [])].find(paragraph =>
      paragraph.textContent.trim().length >= minimum &&
      !paragraph.closest("li, table, details, blockquote, .article-table-wrap")
    );
  }

  function illustrate(moduleIndex, lessonIndex) {
    const article = document.querySelector("#lesson-content .article-column");
    if (!article) return;

    const topic = moduleIndex === 0 ? fundamentalsCharacters[lessonIndex] : moduleCharacters[moduleIndex];
    const opening = article.querySelector(".article-lead, .lesson-opening, .lesson-foundation");
    placeCharacter(prose(opening), topic, "end");

    const sections = [...article.querySelectorAll("[id^='lesson-section-']")];
    const middle = Math.floor(sections.length / 2);
    const explanation = sections.slice(middle).map(section => prose(section)).find(Boolean);
    placeCharacter(explanation, topic === "inspect" ? "timeline" : "inspect", "start");

    const practice = article.querySelector("#lesson-practice, .worked-case");
    placeCharacter(prose(practice, 105), "notes", "end");
  }

  window.CyvantaComicLessons = { illustrate };
  if (location.hash === "#learning") showPage("learning", false);
})();
