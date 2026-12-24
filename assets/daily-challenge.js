/* Cash-round eligibility, answers and timing are decided by Supabase. */
(() => {
  const byId = id => document.getElementById(id);
  const game = byId('challenge-game');
  const status = byId('challenge-status');
  const boardDay = byId('challenge-board-day');
  const boardHistory = byId('challenge-board-history');
  const boardRefresh = byId('challenge-refresh');
  const adminDay = byId('challenge-admin-day');
  const carousel = byId('challenge-carousel-controls');
  const questionContent = byId('challenge-public-question');
  const previousQuestion = byId('challenge-question-prev');
  const nextQuestion = byId('challenge-question-next');
  const dateInIndia = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
  const samples = [
    ['What is the name for a deceptive email asking for your password?', 'Encryption', 'Phishing', 'Filtering', 'Patching'],
    ['Which tool is designed to store unique passwords securely?', 'File explorer', 'Media player', 'Password manager', 'Calculator'],
    ['What is a safe first step when you receive an unexpected payment request?', 'Verify it using a known phone number', 'Pay immediately', 'Forward it publicly', 'Reply with your password'],
    ['Which part of a web address shows that it uses an encrypted connection?', 'The file extension', 'A short page name', 'The page title', 'The https scheme'],
    ['What does a backup help you do?', 'Restore lost files', 'Block every unwanted email', 'Name a computer', 'Speed up a screen'],
    ['What should you do before leaving a shared computer?', 'Open a new tab', 'Sign out of your account', 'Turn down the sound', 'Rename the browser window'],
    ['What does a security update often fix?', 'The screen resolution', 'The account display name', 'A known software weakness', 'The local time zone'],
    ['Who should receive a report about a suspicious work email?', 'A random online forum', 'The suspected sender', 'Everyone in your address book', 'Your organisation’s security team'],
    ['What is an example of a second sign-in factor?', 'A code from an authenticator app', 'Typing the same password twice', 'A different username', 'A bookmark'],
    ['What does the padlock on an HTTPS connection tell you?', 'Everything on the page is accurate', 'The connection is encrypted', 'The sender is a coworker', 'The site can never be harmful']
  ].map(([prompt, ...options]) => ({ prompt, options }));
  const accessRequired = 'Purchase the course to participate.';
  const todayInIndia = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const buttons = (label, action) => `<button class="btn btn-primary" type="button" data-action="${action}">${label}</button>`;
  const html = value => String(value ?? '').replace(/[&<>"']/g, char => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
  ));
  const money = paise => (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  const seconds = ms => (ms / 1000).toFixed(2) + 's';
  const ist = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
  });
  let generation = 0;
  let activePage;
  let round;
  let timer;
  let rollover;
  let publicRollover;
  let busy = false;
  let boardRequest = 0;
  let boardTicker;
  let publicQuestions = [];
  let questionIndex = 0;

  async function rpc(action, args = {}) {
    if (!cyvantaSupabase || !cyvantaUser) throw new Error('Sign in to continue.');
    const { data, error } = await cyvantaSupabase.rpc('cyvanta_daily_challenge', { action, ...args });
    if (error) {
      if (error.code === 'PGRST202') throw new Error('The Daily Challenge is being prepared.');
      throw new Error(error.code === 'P0001' || error.code === '42501' ? error.message : 'The challenge could not load. Please retry.');
    }
    return data;
  }

  function dayOptions(select, count, selected) {
    select.replaceChildren(...Array.from({ length: count }, (_, index) => new Option(`Day ${index + 1}`, index + 1)));
    if (selected) select.value = String(selected);
  }

  function renderPublicQuestion() {
    const question = publicQuestions[questionIndex];
    const count = publicQuestions.length;
    carousel.hidden = count < 2;
    previousQuestion.disabled = questionIndex === 0;
    nextQuestion.disabled = questionIndex >= count - 1;
    byId('challenge-question-position').textContent = count ? `Question ${questionIndex + 1} of ${count}` : '';
    questionContent.innerHTML = question ? `<h3>${html(question.prompt)}</h3>${questionImage(question)}
      <ul class="challenge-options challenge-readonly-options" aria-label="Answer choices, read only">
        ${question.options.map((option, index) => `<li class="challenge-option"><span class="challenge-option-letter">${'ABCD'[index]}.</span><span>${html(option)}</span></li>`).join('')}
      </ul>` : '';
  }

  async function loadPublicQuestions() {
    const session = generation;
    const message = byId('challenge-public-status');
    const title = byId('challenge-public-title');
    title.textContent = `Today’s Challenge · ${dateInIndia.format(new Date())}`;
    try {
      if (!cyvantaSupabase) throw new Error('Challenge unavailable');
      const { data, error } = await cyvantaSupabase.rpc('cyvanta_daily_challenge_preview');
      if (error || !data) throw new Error('Challenge unavailable');
      if (session !== generation) return;
      title.textContent = `Today’s Challenge · ${dateInIndia.format(new Date(data.server_time))}`;
      questionIndex = 0;
      publicQuestions = data.status === 'open' ? data.questions : data.status === 'scheduled' ? samples : [];
      if (data.status === 'open') {
        message.textContent = 'Browse the questions and choices. Enter the timed round to submit answers.';
      } else if (data.status === 'closed') {
        message.textContent = 'This 30-day season is complete.';
      } else {
        message.textContent = data.next_at
          ? `The season opens ${ist.format(new Date(data.next_at))} IST. Browse a sample round below.`
          : 'The season hasn’t started yet. Browse a sample round below.';
      }
      renderPublicQuestion();
      const count = data.available_rounds || 0;
      dayOptions(boardDay, count, count);
      boardDay.disabled = count < 2;
      boardHistory.hidden = count < 2;
      boardRefresh.hidden = !count;
      if (count) {
        refreshBoard();
        boardTicker = setInterval(() => { if (!document.hidden) refreshBoard(); }, 30000);
      } else {
        byId('challenge-board').textContent = 'Standings appear here once the season opens.';
      }
      if (data.next_at) {
        const delay = Date.parse(data.next_at) - Date.parse(data.server_time);
        if (delay >= 0 && delay < 2147483000) publicRollover = setTimeout(() => route('challenge'), delay + 250);
      }
    } catch {
      if (session === generation) {
        message.textContent = 'Today’s questions are temporarily unavailable.';
        byId('challenge-board').textContent = 'Standings are temporarily unavailable.';
      }
    }
  }

  function renderBoard(data) {
    const list = byId('challenge-board');
    if (!data.leaderboard?.length) {
      list.textContent = 'No completed attempts yet.';
      return;
    }
    list.innerHTML = `<ol class="challenge-board-list">${data.leaderboard.map(row => `<li>
      <strong>#${row.rank} · ${row.is_you ? 'You' : 'Learner ' + html(row.alias.toUpperCase())}</strong>
      <strong>${row.score}/10 points</strong><small>Correct-answer time: ${seconds(row.time_ms)}</small>
      ${row.prize_paise ? `<small class="challenge-share">${money(row.prize_paise)} · ${row.paid ? 'Paid' : 'Prize share'}</small>` : ''}
    </li>`).join('')}</ol>`;
  }

  async function refreshBoard() {
    if (!cyvantaSupabase || !boardDay.value || activePage !== 'challenge') return;
    const request = ++boardRequest;
    const session = generation;
    try {
      const { data, error } = await cyvantaSupabase.rpc('cyvanta_daily_challenge_board', { round_day: Number(boardDay.value) });
      if (error || !data) throw new Error('Standings could not load. Please retry.');
      if (request === boardRequest && session === generation) renderBoard(data);
    } catch (error) {
      if (request === boardRequest && session === generation) byId('challenge-board').textContent = error.message;
    }
  }

  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const effect = byId('challenge-effect');
    const colors = ['#386293','#e0a94f','#438277','#b44962'];
    const pieces = Array.from({ length: 26 }, (_, i) => {
      const piece = document.createElement('i');
      piece.style.left = (Math.random() * 100) + '%';
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 160) + 'ms';
      piece.style.setProperty('--drift', (Math.random() * 100 - 50) + 'px');
      return piece;
    });
    effect.replaceChildren(...pieces);
    setTimeout(() => pieces.forEach(piece => piece.remove()), 1100);
  }

  function scheduleRollover(data) {
    clearTimeout(rollover);
    const stamp = data.closes_at || (data.start_date && data.status === 'scheduled' ? data.start_date + 'T00:00:00+05:30' : null);
    if (!stamp) return;
    const delay = Date.parse(stamp) - Date.now();
    if (delay >= 0 && delay < 2147483000) rollover = setTimeout(() => route('challenge'), delay + 250);
  }

  function questionImage(data) {
    if (!/^assets\/images\/challenge-[a-z0-9-]+[.]webp$/.test(data.illustration || '')) return '';
    return `<figure class="challenge-picture"><img src="${html(data.illustration)}" alt="${html(data.illustration_alt)}" width="640" height="427"><figcaption>${html(data.illustration_credit)} <a href="README-DAILY-CHALLENGE.md#photo-credit" target="_blank" rel="noopener">Photo credit</a></figcaption></figure>`;
  }

  function renderRound(data, revealed = false) {
    clearInterval(timer);
    round = data;
    byId('challenge-admin-link').hidden = !data.is_admin;
    status.textContent = '';
    game.innerHTML = '';
    scheduleRollover(data);
    if (data.closes_at) status.textContent = `Day ${data.day} of 30 · Closes ${ist.format(new Date(data.closes_at))} IST`;

    if (data.status === 'ineligible') {
      status.textContent = accessRequired;
      game.innerHTML = buttons('Participate', 'purchase');
      return;
    }
    if (data.status === 'scheduled') {
      status.textContent = data.start_date ? `The season opens ${ist.format(new Date(data.start_date + 'T00:00:00+05:30'))} IST.` : 'The next season is being prepared.';
      return;
    }
    if (data.status === 'ready') {
      game.innerHTML = buttons('Start today’s round', 'start');
      return;
    }
    if (data.status === 'finished' || data.status === 'closed') {
      if (data.status === 'finished') game.innerHTML = `<h3>Round complete · ${data.score}/10</h3><p>${seconds(data.time_ms)} total on correct answers. Winners are confirmed after the round closes.</p>`;
      else game.innerHTML = data.current_day > 30 ? '<p>The 30-day season is complete.</p>' : '<p>This round has closed.</p>';
      return;
    }
    if (data.status !== 'question' && data.status !== 'answered') return;

    const answered = data.status === 'answered';
    game.innerHTML = `<div class="challenge-question-meter"><span>Question ${data.number} of 10</span>
      <span class="challenge-clock" id="challenge-clock">${answered ? `${data.score}/10 points` : ''}</span></div>
      <p>${html(data.topic)}</p><h3>${html(data.prompt)}</h3>${questionImage(data)}
      <div class="challenge-options">${data.options.map((option, index) => `<button class="challenge-option${answered && index + 1 === data.correct_option ? ' correct' : ''}${answered && index + 1 === data.choice && !data.correct ? ' incorrect' : ''}"
        type="button" data-action="answer" data-choice="${index + 1}" ${answered ? 'disabled' : ''}><span class="challenge-option-letter" aria-hidden="true">${'ABCD'[index]}</span><span>${html(option)}</span></button>`).join('')}</div>
      ${answered ? `<div class="challenge-feed${data.correct ? '' : ' incorrect'}" role="status"><strong>${data.correct ? 'Correct' : data.choice === null ? 'Time’s up' : 'Not quite'}</strong><p>Answer: ${html(data.options[data.correct_option - 1])}. ${html(data.explanation)}</p></div>
      ${buttons(data.finished ? 'See result' : 'Next question', 'next')}` : ''}`;
    if (answered) {
      if (revealed && data.correct) confetti();
      if (data.finished) refreshBoard();
      return;
    }

    const end = performance.now() + data.remaining_ms;
    const clock = byId('challenge-clock');
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      clock.textContent = `${left}s left`;
      clock.classList.toggle('urgent', left <= 5);
      if (!left && !busy) {
        clearInterval(timer);
        update('answer', { selected_option: null, question_number: data.number });
      }
    };
    timer = setInterval(tick, 100);
    tick();
  }

  async function update(action, args = {}) {
    if (busy || activePage !== 'challenge') return;
    const session = generation;
    busy = true;
    game.querySelectorAll('button').forEach(button => { button.disabled = true; });
    try {
      const data = await rpc(action, args);
      if (session !== generation) return;
      busy = false;
      renderRound(data, action === 'answer');
    } catch (error) {
      if (session !== generation) return;
      busy = false;
      clearInterval(timer);
      status.textContent = error.message;
      game.innerHTML = buttons('Reload round', 'view');
    }
  }

  function adminWinners(rows) {
    if (!rows.length) return '<p>No settled prizes for this round.</p>';
    return rows.map(winner => `<div class="challenge-winner"><strong>${html(winner.email)}</strong>
      <p>${winner.score}/10 · ${seconds(winner.time_ms)} · ${money(winner.prize_paise)}</p>
      ${winner.paid_at ? `<p>Paid · ${html(winner.payout_reference)}</p>` :
        `<form data-winner="${html(winner.alias)}"><label>Transfer reference<input required maxlength="120" minlength="3" name="reference"></label>
        <button type="submit" class="btn btn-quiet">Record manual payout</button></form>`}</div>`).join('');
  }

  async function loadAdmin(action = 'admin', args = {}) {
    const session = ++generation;
    const message = byId('challenge-admin-status');
    message.textContent = 'Loading schedule…';
    try {
      if (action === 'activate') {
        const { error } = await cyvantaSupabase.rpc('cyvanta_schedule_daily_challenge', args);
        if (error) throw new Error(error.code === 'P0001' || error.code === '42501' ? error.message : 'The season could not be scheduled.');
        if (session === generation) await loadAdmin();
        return;
      }
      const data = await rpc(action, { round_day: Number(adminDay.value) || null, ...args });
      if (session !== generation) return;
      if (action === 'paid') { await loadAdmin(); return; }
      dayOptions(adminDay, 30, data.day);
      message.textContent = `${data.question_count}/300 questions · ${data.start_date ? 'Starts ' + data.start_date + ' IST' : 'Scheduling is inactive'}`;
      byId('challenge-admin-schedule').innerHTML = `${data.start_date ? '' : `<form id="challenge-launch">
        <label>First day (IST)<input type="date" name="start" min="${todayInIndia()}" value="${todayInIndia()}" required></label>
        <button type="submit" class="btn btn-primary" ${data.question_count !== 300 ? 'disabled' : ''}>Schedule prize season</button>
      </form>`}<ol class="challenge-key">${data.questions.map(q => `<li><details><summary>${q.number}. ${html(q.prompt)}</summary>${questionImage(q)}
        <ol type="A">${q.options.map((o, index) => `<li class="${index + 1 === q.correct ? 'correct' : ''}">${html(o)}${index + 1 === q.correct ? ' (Correct)' : ''}</li>`).join('')}</ol>
        <p>${html(q.explanation)}</p></details></li>`).join('')}</ol>`;
      byId('challenge-admin-winners').innerHTML = `<p>${data.attempts} started · ${data.finished} completed</p>${adminWinners(data.winners)}`;
    } catch (error) {
      if (session === generation) message.textContent = error.message;
    }
  }

  function route(name) {
    activePage = name;
    generation++;
    clearInterval(timer);
    clearTimeout(rollover);
    clearTimeout(publicRollover);
    clearInterval(boardTicker);
    busy = false;
    if (name === 'challenge-admin') {
      byId('challenge-admin-schedule').replaceChildren();
      byId('challenge-admin-winners').replaceChildren();
      loadAdmin();
    }
    if (name !== 'challenge') return;
    round = null;
    game.replaceChildren();
    byId('challenge-admin-link').hidden = true;
    boardDay.disabled = true;
    boardHistory.hidden = true;
    boardRefresh.hidden = true;
    byId('challenge-board').textContent = 'Loading standings…';
    byId('challenge-public-status').textContent = 'Loading today’s questions…';
    questionContent.replaceChildren();
    carousel.hidden = true;
    loadPublicQuestions();
    if (!cyvantaUser) {
      status.textContent = accessRequired;
      game.innerHTML = buttons('Participate', 'purchase');
    } else {
      status.textContent = 'Loading today’s round…';
      update('view');
    }
  }

  game.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    const { action, choice } = button.dataset;
    if (action === 'purchase') { openCyvantaUnlockModal(null, { dailyChallenge: true }); return; }
    if (action === 'answer' || action === 'next') {
      update(action, { round_day: round.day, question_number: round.number, ...(choice ? { selected_option: Number(choice) } : {}) });
    } else update(action);
  });
  previousQuestion.addEventListener('click', () => {
    if (questionIndex > 0) { questionIndex--; renderPublicQuestion(); }
  });
  nextQuestion.addEventListener('click', () => {
    if (questionIndex < publicQuestions.length - 1) { questionIndex++; renderPublicQuestion(); }
  });
  boardDay.addEventListener('change', refreshBoard);
  byId('challenge-refresh').addEventListener('click', refreshBoard);
  byId('challenge-admin-link').addEventListener('click', () => showPage('challenge-admin'));
  adminDay.addEventListener('change', () => loadAdmin());
  byId('challenge-admin-schedule').addEventListener('submit', event => {
    if (event.target.id !== 'challenge-launch') return;
    event.preventDefault();
    const date = new FormData(event.target).get('start');
    const start = date === todayInIndia() ? 'Start the cash-prize season now? Day 1 closes at midnight IST.' : `Schedule the cash-prize season to open on ${date} IST?`;
    if (confirm(`${start} The 30-day prize budget is up to ₹30,000.`)) {
      loadAdmin('activate', { launch_date: date });
    }
  });
  byId('challenge-admin-winners').addEventListener('submit', event => {
    if (!event.target.dataset.winner) return;
    event.preventDefault();
    const reference = new FormData(event.target).get('reference');
    if (confirm('Record this prize as paid? Use this only after making the transfer.')) {
      loadAdmin('paid', { winner_alias: event.target.dataset.winner, payment_reference: reference });
    }
  });
  window.CyvantaChallenge = {
    route, sessionChanged: () => route(activePage),
    refreshEligibility: () => { if (activePage === 'challenge') update('view'); }
  };
})();
