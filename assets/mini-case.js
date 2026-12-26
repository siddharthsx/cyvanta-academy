(() => {
  const clues = [
    {
      label: "Inbox · 9:01 a.m.",
      evidence: [
        ["From", "Finance Team <finance@sproutwork-payments.example>"],
        ["Office directory", "Finance Team <finance@sproutworks.example>"],
        ["Message", "Urgent! Pay the snack supplier today. Use this new payment link."]
      ],
      question: "Which clue makes you pause?",
      options: ["The addresses use different domains.", "The message arrived in the morning.", "The sender mentioned snacks."],
      answer: 0,
      hit: "Nice catch. Same display name, different domain. The pretzel budget lives to see another day.",
      miss: "The snack obsession is real, but it proves nothing. Compare the addresses after the @."
    },
    {
      label: "Team chat · 9:03 a.m.",
      evidence: [
        ["Office manager", "Finance updates supplier details in our internal directory."],
        ["Finance policy", "Confirm unexpected payment changes using a contact you already trust."]
      ],
      question: "How do you verify the request?",
      options: ["Open the payment link and look for a logo.", "Reply to the message and ask whether it’s real.", "Call Finance using the internal directory."],
      answer: 2,
      hit: "Right. You checked through a contact you found independently. A convincing logo doesn’t get a vote.",
      miss: "A reply or a link keeps you in the sender’s hands. Find a trusted way to contact Finance separately."
    },
    {
      label: "Verified call · 9:06 a.m.",
      evidence: [
        ["Finance", "We didn’t send this. Two other people received the same message."],
        ["Help desk", "Use Report phishing so we can investigate the original message."]
      ],
      question: "What should you do with the email?",
      options: ["Delete it and assume the problem is solved.", "Report the original email as phishing.", "Forward the payment link to the team."],
      answer: 1,
      hit: "Case closed. The help desk has the original evidence and can check who else received it.",
      miss: "The team needs the original evidence. Use the reporting tool so the help desk can review it."
    }
  ];

  const scene = document.getElementById("mini-case-scene");
  const feedback = document.getElementById("mini-case-feedback");
  const next = document.getElementById("mini-case-next");
  const counter = document.getElementById("mini-case-progress");
  const points = document.getElementById("mini-case-points");
  const bar = document.getElementById("mini-case-bar");
  let step = 0;
  let score = 0;
  let missed = false;
  let solved = false;
  let started = false;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function render(focusHeading = false) {
    feedback.textContent = "";
    feedback.removeAttribute("data-result");
    next.hidden = true;
    points.textContent = `${score} points`;
    bar.value = step;

    if (step === clues.length) {
      counter.textContent = "Case closed";
      const title = element("h2", "Snack fund saved.");
      title.tabIndex = -1;
      const summary = element("p", `You solved 3 clues and earned ${score} of 300 points. Finance gets its biscuits after all.`);
      const replay = element("button", "Replay mini-case", "dispatch-secondary");
      replay.type = "button";
      replay.addEventListener("click", () => {
        step = 0;
        score = 0;
        missed = false;
        solved = false;
        render(true);
      });
      const catalog = element("button", "Browse case files →", "dispatch-button");
      catalog.type = "button";
      catalog.addEventListener("click", () => showPage("investigations"));
      const actions = element("div", "", "dispatch-actions mini-actions");
      actions.append(catalog, replay);
      scene.replaceChildren(title, summary, actions);
      if (focusHeading) title.focus({preventScroll:true});
      return;
    }

    const clue = clues[step];
    counter.textContent = `Clue ${step + 1} of ${clues.length}`;
    const evidence = element("dl", "", "mini-evidence");
    for (const [label, text] of clue.evidence) {
      const row = document.createElement("div");
      row.append(element("dt", label), element("dd", text));
      evidence.append(row);
    }
    const heading = element("h2", clue.question);
    heading.tabIndex = -1;
    const options = element("div", "", "mini-options");
    clue.options.forEach((label, index) => {
      const button = element("button", label);
      button.type = "button";
      button.addEventListener("click", () => {
        if (solved) return;
        if (index !== clue.answer) {
          missed = true;
          button.disabled = true;
          button.dataset.choice = "miss";
          feedback.dataset.result = "retry";
          feedback.textContent = clue.miss;
          options.querySelector("button:not(:disabled)")?.focus();
          return;
        }
        solved = true;
        score += missed ? 60 : 100;
        points.textContent = `${score} points`;
        bar.value = step + 1;
        for (const option of options.querySelectorAll("button")) option.disabled = true;
        button.dataset.choice = "hit";
        feedback.dataset.result = "correct";
        feedback.textContent = clue.hit;
        next.textContent = step + 1 === clues.length ? "See your result →" : "Next clue →";
        next.hidden = false;
        next.focus();
      });
      options.append(button);
    });
    scene.replaceChildren(element("p", clue.label, "mini-evidence-label"), evidence, heading, options);
    if (focusHeading) heading.focus({preventScroll:true});
  }

  next.addEventListener("click", () => {
    if (!solved) return;
    step++;
    solved = false;
    missed = false;
    render(true);
  });

  window.CyvantaMiniCase = {
    route(page) {
      if (page !== "quickcase" || started) return;
      started = true;
      render();
    }
  };
  if (location.hash === "#play") showPage("quickcase");
})();
