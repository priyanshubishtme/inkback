// This page keeps its progress in this browser. It does not send practice data to a server.
(() => {
  const plan = window.InkbackPlan;
  const personal = window.InkbackPersonal;
  let transfer = personal.incoming();
  let activeFocus;
  const stateKey = 'inkback.journey.v1';
  const mediaPrefix = 'inkback:journey:v1';
  const todayKey = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };

  const courses = window.InkbackCourses;
  const totalDays = courses.neater.lessons.length;
  let course, themes, lessons;

  const defaultState = {
    setupComplete: false,
    goal: '',
    minutes: 10,
    completedDays: [],
    completedStops: [],
    checks: {},
    notes: {},
    lastPracticeDate: '',
    streak: 0,
    practiceDates: [],
    latestPhotoKey: '',
    latestPhotoDate: ''
  };

  let state = { ...defaultState };
  let localStorageWorks = true;
  let mediaMode = 'checking';
  let selectedDay = 1;
  let strokeAnimationFrame = 0;
  let selectedImageLoad = 0;
  const sessionPhotos = new Map();
  const objectUrls = new Map();

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const dateBefore = (date, days) => {
    const [year, month, day] = date.split('-').map(Number);
    const result = new Date(year, month - 1, day);
    result.setDate(result.getDate() - days);
    return `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, '0')}-${String(result.getDate()).padStart(2, '0')}`;
  };

  function isDateKey(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function readState() {
    try {
      const saved = localStorage.getItem(stateKey);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== 'object') return;

      const completedByDay = new Map();
      if (Array.isArray(parsed.completedDays)) {
        parsed.completedDays.forEach(entry => {
          const day = Number(typeof entry === 'object' && entry ? entry.day : entry);
          if (!Number.isInteger(day) || day < 1 || day > totalDays) return;
          const date = typeof entry === 'object' && entry && isDateKey(entry.date) ? entry.date : '';
          completedByDay.set(day, { day, date });
        });
      } else if (Array.isArray(parsed.completedStops)) {
        // Carry the old seven-stop progress forward as one completed intro session per skill.
        parsed.completedStops.forEach(stopId => {
          const day = [1, 5, 10, 14, 18, 22, 27][Number(stopId) - 1];
          if (day) completedByDay.set(day, { day, date: '' });
        });
      }

      const practiceDates = Array.isArray(parsed.practiceDates)
        ? parsed.practiceDates.filter(isDateKey)
        : [];
      if (isDateKey(parsed.lastPracticeDate)) practiceDates.push(parsed.lastPracticeDate);
      const notes = {};
      if (parsed.notes && typeof parsed.notes === 'object' && !Array.isArray(parsed.notes)) {
        Object.entries(parsed.notes).forEach(([key, note]) => {
          const day = Number(key);
          if (Number.isInteger(day) && day >= 1 && day <= totalDays && typeof note === 'string') notes[String(day)] = note.slice(0, 500);
        });
      }
      state = {
        ...defaultState,
        ...parsed,
        completedDays: [...completedByDay.values()].sort((a, b) => a.day - b.day),
        completedStops: Array.isArray(parsed.completedStops) ? parsed.completedStops.filter(id => Number(id) >= 1 && Number(id) <= 7).map(Number) : [],
        checks: parsed.checks && typeof parsed.checks === 'object' && !Array.isArray(parsed.checks) ? parsed.checks : {},
        notes,
        practiceDates: [...new Set(practiceDates)].sort()
      };
      state.setupComplete = Boolean(state.setupComplete && ['neater', 'cursive', 'faster'].includes(state.goal));
      state.minutes = [5, 10, 20].includes(Number(state.minutes)) ? Number(state.minutes) : 10;
      state.lastPracticeDate = isDateKey(state.lastPracticeDate) ? state.lastPracticeDate : '';
      state.streak = Number.isFinite(Number(state.streak)) ? Math.max(0, Number(state.streak)) : 0;
    } catch (error) {
      // A blocked or damaged local store should not prevent the lessons from working.
      localStorageWorks = false;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(stateKey, JSON.stringify(state));
      document.dispatchEvent(new Event('journey:progress'));
      localStorageWorks = true;
    } catch (error) {
      localStorageWorks = false;
    }
    renderStorageNote();
  }

  function renderStorageNote() {
    const note = $('#storage-note');
    if (!note) return;
    note.textContent = !localStorageWorks ? 'Progress is available only for this visit.'
      : mediaMode === 'unavailable' ? 'Photo storage is unavailable for this visit.' : '';
  }

  readState();
  state.reviews = personal.clean(state.reviews);
  if (!Object.hasOwn(plan.hands, state.hand)) state.hand = state.goal === 'cursive' ? 'cursive' : 'print';
  if (!Object.hasOwn(plan.scales, state.scale)) state.scale = 'normal';
  if (!['neater', 'faster'].includes(state.goal)) state.goal = 'neater';

  const validCount = n => Number.isInteger(n) && n >= 0 && n <= 300;
  state.counts = Object.fromEntries(Object.entries(state.counts || {}).filter(([key, n]) =>
    /^[1-9][0-9]?$/.test(key) && Number(key) <= totalDays && validCount(n)));

  function useCourse() {
    course = courses[state.goal];
    ({ themes, lessons } = course);
    $('#journey-days').replaceChildren();
    $('#sample-sentence').textContent = lessons[0].en;
    $('#journey-title').textContent = course.name;
    $('.journey-hero .hero-description').textContent = state.goal === 'neater'
      ? 'Compare your first and final lines for changes in letter height, spacing and alignment.'
      : 'Count readable words in one minute. Compare the same passage on Day 1 and Day 30.';
  }
  useCourse();

  const mediaReady = (async () => {
    const store = window.InkbackMedia;
    if (!store || typeof store.list !== 'function' || typeof store.save !== 'function' || typeof store.load !== 'function' || typeof store.remove !== 'function') {
      mediaMode = 'unavailable';
      renderStorageNote();
      return false;
    }
    try {
      await store.list();
      mediaMode = 'ready';
      renderStorageNote();
      return true;
    } catch (error) {
      mediaMode = 'unavailable';
      renderStorageNote();
      return false;
    }
  })();

  function photoKey(kind, dayId) {
    return kind === 'day1'
      ? `${mediaPrefix}:photo:day1`
      : `${mediaPrefix}:photo:lesson:${dayId}`;
  }

  async function loadPhoto(key) {
    if (!key) return null;
    if (sessionPhotos.has(key)) return sessionPhotos.get(key);
    if (!await mediaReady) return null;
    try {
      const blob = await window.InkbackMedia.load(key);
      return blob instanceof Blob ? blob : null;
    } catch (error) {
      return null;
    }
  }

  function showPhoto(imageId, blob, alt) {
    const image = document.getElementById(imageId);
    if (!image) return;
    const frame = image.closest('.image-frame');
    const oldUrl = objectUrls.get(imageId);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    objectUrls.delete(imageId);
    image.removeAttribute('src');
    image.hidden = true;
    if (!blob || !frame) {
      frame?.classList.remove('has-image');
      return;
    }
    const url = URL.createObjectURL(blob);
    objectUrls.set(imageId, url);
    image.src = url;
    image.alt = alt;
    image.hidden = false;
    frame.classList.add('has-image');
  }

  function currentStreak() {
    const dates = new Set(state.practiceDates);
    const today = todayKey();
    let cursor = dates.has(today) ? today : dateBefore(today, 1);
    if (!dates.has(cursor)) return 0;
    let streak = 0;
    while (dates.has(cursor)) {
      streak += 1;
      cursor = dateBefore(cursor, 1);
    }
    return streak;
  }

  function completedDay(day) {
    return state.completedDays.find(entry => entry.day === day);
  }

  function nextPracticeDay() {
    return lessons.find(lesson => !completedDay(lesson.id)) || lessons[lessons.length - 1];
  }

  function formatDate(date) {
    if (!isDateKey(date)) return '';
    const [year, month, day] = date.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function nextFocus(next) {
    const focus = personal.focus(state, next.id);
    return focus ? next.focus + '  ·  ' + focus.title : next.focus;
  }

  function renderDailyPrompt() {
    const today = todayKey();
    const [year, month, day] = today.split('-').map(Number);
    const next = nextPracticeDay();
    const isComplete = state.completedDays.length >= totalDays;
    const practicedToday = state.practiceDates.includes(today);
    const streak = currentStreak();
    $('#today-date').textContent = new Date(year, month - 1, day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    $('#daily-title').textContent = isComplete ? 'Thirty days, well practised.' : `Up next · Day ${String(next.id).padStart(2, '0')}`;
    $('#daily-prompt').textContent = isComplete
      ? 'You’ve completed all 30 sessions. Revisit a favourite practice or keep writing in the way that feels like you.'
      : nextFocus(next);
    if (isComplete) {
      $('#daily-nudge').textContent = 'Your completed days and dates stay in your record. Take a look back whenever you like.';
    } else if (practicedToday) {
      $('#daily-nudge').textContent = 'You made time to practise today. The next session will be here when you’re ready.';
    } else if (streak > 0) {
      $('#daily-nudge').textContent = 'A few minutes is plenty. If you miss a day, your completed sessions will still be here.';
    } else if (state.practiceDates.length) {
      $('#daily-nudge').textContent = 'Welcome back. Continue with the next uncompleted session—there’s no catch-up to do.';
    } else {
      $('#daily-nudge').textContent = 'This is a 30-session path, not a calendar deadline. Missed days never erase your progress.';
    }
    $('#streak-count').textContent = String(streak);
    $('#streak-note').textContent = streak > 0
      ? (practicedToday ? 'You made time for yourself today.' : 'Your recent rhythm is still here.')
      : (state.practiceDates.length ? 'A pause never clears your progress.' : 'Begin whenever you’re ready.');
  }

  function renderProfile() {
    $('#setup-form').elements.hand.value = state.hand;
    $('#practice-scale').value = state.scale;
    $('#goal-summary').textContent = state.setupComplete
      ? `${plan.hands[state.hand][0]} · ${state.minutes} minutes a day · ${course.name.toLowerCase()}`
      : 'Choose a focus whenever you’re ready.';
    $('#sample-sentence').style.fontFamily = plan.hands[state.hand][1];
    if (state.goal) {
      const selectedGoal = $(`input[name="goal"][value="${state.goal}"]`);
      if (selectedGoal) selectedGoal.checked = true;
    }
    const selectedMinutes = $(`input[name="minutes"][value="${state.minutes}"]`);
    if (selectedMinutes) selectedMinutes.checked = true;
    plan.lockSetup(state.setupComplete);
  }

  function renderUpcoming(next) {
    const remaining = lessons.filter(lesson => !completedDay(lesson.id)).slice(0, 3);
    const focus = personal.focus(state, next.id);
    $('.plan-window').hidden = !remaining.length;
    $('#plan-source').textContent = focus
      ? 'Based on Day ' + focus.source + ' · ' + plan.hands[state.hand][0] + ' · ' + state.minutes +
        ' minutes per session. A new page in Photos updates these drills.'
      : 'Follow your course or add a handwriting sample in Photos to tailor your drills.';
    $('#plan-upcoming').replaceChildren(...remaining.map(lesson => {
      const item = personal.focus(state, lesson.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.innerHTML = '<small></small><strong></strong><span></span>';
      card.children[0].textContent = 'Day ' + lesson.id + ' · ' +
        (item ? ['Trace', 'Apply', 'Recall'][item.stage] : lesson.themeName);
      card.children[1].textContent = item?.title || lesson.title;
      card.children[2].textContent = item ? item.model : lesson.en;
      card.children[2].style.fontFamily = plan.hands[state.hand][1];
      card.addEventListener('click', () => selectLesson(lesson.id));
      return card;
    }));
  }

  function renderJourneyMap() {
    const container = $('#journey-days');
    const next = nextPracticeDay();
    const complete = state.completedDays.length === totalDays;
    renderUpcoming(next);
    $('#chapter-label').textContent = course.name + ' · ' + state.completedDays.length + ' / 30 complete';
    $('#resume').textContent = complete ? 'Revisit Day 30 →' : 'Start Day ' + next.id + ' →';
    if (!container.children.length) {
      for (const theme of themes) {
        const group = document.createElement('details');
        group.className = 'chapter';
        group.innerHTML = '<summary><span class="unit"></span><strong></strong><span class="unit-count"></span></summary>';
        $('.unit', group).textContent = String(theme.id).padStart(2, '0');
        $('strong', group).textContent = theme.name;
        for (const lesson of lessons.filter(item => item.themeId === theme.id)) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'journey-stop';
          button.dataset.dayId = lesson.id;
          button.innerHTML = '<span class="number"></span><span class="topic"></span><span class="status"></span>';
          $('.number', button).textContent = 'Day ' + lesson.id;
          $('.topic', button).textContent = lesson.title;
          group.append(button);
        }
        container.append(group);
      }
    }
    for (const [index, group] of $$('.chapter').entries()) {
      const days = $$('.journey-stop', group);
      let count = 0;
      for (const button of days) {
        const day = Number(button.dataset.dayId);
        const done = Boolean(completedDay(day));
        const current = !done && next.id === day;
        const focus = personal.focus(state, day);
        const topic = $('.topic', button);
        topic.textContent = lessons[day - 1].title;
        if (focus) {
          const hint = document.createElement('small');
          hint.textContent = focus.title;
          topic.append(hint);
        }
        if (done) count++;
        button.classList.toggle('is-complete', done);
        button.setAttribute('aria-current', current ? 'step' : 'false');
        $('.status', button).textContent = done ? '✓ Done' : current ? 'Up next →' : '→';
      }
      $('.unit-count', group).textContent = count + ' / ' + days.length;
      if (index + 1 === next.themeId) group.open = true;
    }
  }

  function renderPracticeRecord() {
    const records = [...state.completedDays].sort((a, b) => a.day - b.day);
    const list = $('#practice-record-list');
    list.replaceChildren();
    $('#record-summary').textContent = records.length >= totalDays
      ? 'All 30 sessions completed. Your full practice record and dates are saved here.'
      : records.length
        ? `${records.length} of ${totalDays} sessions completed. Your next practice is Day ${String(nextPracticeDay().id).padStart(2, '0')}.`
        : 'No sessions completed yet. Each finished practice stays on your record.';
    records.forEach(record => {
      const lesson = lessons[record.day - 1];
      const item = document.createElement('li');
      const detail = document.createElement('span');
      detail.className = 'record-day';
      const title = document.createElement('strong');
      title.textContent = `Day ${String(record.day).padStart(2, '0')} · ${lesson.title}`;
      const theme = document.createElement('small');
      theme.textContent = lesson.themeName;
      detail.append(title, theme);
      if (validCount(state.counts[record.day])) {
        theme.textContent += ' · ' + state.counts[record.day] + ' readable words/min';
      }
      const note = (state.notes[String(record.day)] || '').trim();
      if (note) {
        const reflection = document.createElement('small');
        reflection.className = 'record-note';
        reflection.textContent = `Your note: ${note}`;
        detail.append(reflection);
      }
      item.append(detail);
      if (record.date) {
        const date = document.createElement('time');
        date.dateTime = record.date;
        date.textContent = formatDate(record.date);
        item.append(date);
      } else {
        const carried = document.createElement('span');
        carried.className = 'record-carried';
        carried.textContent = 'From earlier journey';
        item.append(carried);
      }
      list.append(item);
    });
  }

  function renderProgress() {
    const count = state.completedDays.length;
    const next = nextPracticeDay();
    const complete = count >= totalDays;
    $('#progress-count').textContent = String(count);
    $('#day-completion').textContent = count + ' / 30 complete ↗';
    $('#progress-bar').setAttribute('aria-valuenow', String(count));
    $('#progress-fill').style.width = `${(count / totalDays) * 100}%`;
    $('#next-day-label').textContent = complete ? 'ALL 30 DAYS COMPLETE' : `UP NEXT · DAY ${String(next.id).padStart(2, '0')}`;
    $('#next-day-title').textContent = complete ? 'Choose a favourite session to revisit' : next.title;
    $('#next-day-detail').textContent = complete ? 'Your full practice record is saved above.' : nextFocus(next);
    $('#next-practice-button').textContent = complete ? 'Revisit Day 30' : `Start Day ${next.id} practice`;
    renderJourneyMap();
    renderPracticeRecord();
    personal.renderHistory(state);
    renderPace();
    renderDailyPrompt();
  }

  function animateStroke() {
    const path = $('#stroke-demo-path');
    if (!path) return;
    if (strokeAnimationFrame) cancelAnimationFrame(strokeAnimationFrame);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let length = 0;
    try { length = path.getTotalLength(); } catch (error) { length = 0; }
    if (!length || reducedMotion) {
      path.style.strokeDasharray = '';
      path.style.strokeDashoffset = '0';
      path.style.animation = 'none';
      return;
    }
    path.style.animation = 'none';
    path.style.strokeDasharray = `${length} ${length}`;
    path.style.strokeDashoffset = String(length);
    strokeAnimationFrame = requestAnimationFrame(() => {
      path.style.animation = 'journey-stroke-draw 1.8s ease-out forwards';
    });
  }

  function renderCopyTask(day) {
    const exercise = lessons[day - 1];
    activeFocus = personal.focus(state, day);
    personal.renderFocus(state, day, activeFocus);
    const practice = activeFocus;
    $('.print-prompt').textContent = practice
      ? practice.title + ' · ' + practice.test
      : 'Review your first attempt, then try again.';
    const language = 'en';
    const font = plan.hands[state.hand][1];
    for (const sample of [$('#copy-example'), $('#print-example')]) {
      sample.lang = language;
      sample.textContent = exercise[language];
      sample.style.fontFamily = '"' + font + '", cursive';
      sample.dataset.font = font;
    }
    const renderRows = () => {
      if (practice !== activeFocus || exercise !== lessons[selectedDay - 1] || day !== selectedDay || $('#copy-example').dataset.font !== font) return;
      const layout = window.InkbackTracing.layout(font, 26);
      const prompts = layout.wrap(exercise[language]);
      if (practice) {
        const extra = layout.wrap(practice.model);
        if (day === 1 || day === totalDays) prompts.push(...extra);
        else prompts.unshift(...extra);
      }
      $$('.print-lines > span').forEach((row, index) => {
        row.style.fontFamily = '"' + font + '", cursive';
        row.lang = language;
        layout.fill(row, prompts[index % prompts.length]);
      });
    };
    renderRows();
    document.fonts.load('26px "' + font + '"', exercise[language]).then(renderRows, renderRows);
    $('#copy-cue').textContent = exercise.cue;
    $('#print-cue').textContent = exercise.cue;
    $('#copy-status').textContent = '';
  }

  function openTracingSheet() {
    const example = $('#copy-example');
    try {
      window.InkbackDrafts.send('workbook', {
        source: 'journey',
        message: activeFocus ? (selectedDay === 1 || selectedDay === totalDays
          ? [example.textContent, activeFocus.model] : [activeFocus.model, example.textContent]).join('\n') : example.textContent,
        focusTitle: activeFocus?.title,
        independent: activeFocus?.stage === 2,
        font: example.dataset.font,
        ...plan.scales[state.scale],
        goal: state.goal,
        day: selectedDay
      });
    } catch {
      $('#copy-status').textContent = 'Storage is unavailable. Copy this example into Workbooks to practise it.';
    }
  }

  const timeLabel = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  let countdown, deadline, remaining, audio;
  // A short cue lets writers keep their eyes on the paper.
  function chime() {
    if (audio?.state !== 'running') return;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = 660;
    gain.gain.value = .08;
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .55);
    tone.connect(gain).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + .56);
  }

  function resetTimer() {
    clearInterval(countdown);
    countdown = null;
    const timed = state.goal === 'faster';
    remaining = timed ? 60 : state.minutes * 60;
    $('#round-label').textContent = timed ? 'One-minute round · ' + state.minutes + ' min session' : 'Practice timer';
    $('#clock').textContent = timeLabel(remaining);
    $('#timer-toggle').textContent = 'Start';
    $('#timer-status').textContent = '';
  }

  function tick() {
    remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    $('#clock').textContent = timeLabel(remaining);
    if (remaining) return;
    clearInterval(countdown);
    countdown = null;
    chime();
    $('#timer-toggle').textContent = 'Again';
    $('#timer-status').textContent = state.goal === 'faster'
      ? 'Time’s up. Count only complete words you can read correctly.'
      : 'Time’s up. Compare your first and last lines.';
  }

  $('#timer-toggle').addEventListener('click', () => {
    if (countdown) {
      tick();
      if (!remaining) return;
      clearInterval(countdown);
      countdown = null;
      $('#timer-toggle').textContent = 'Resume';
    } else {
      if (!remaining) resetTimer();
      try {
        audio ??= new AudioContext();
        audio.resume().catch(() => {});
      } catch { /* Keep the visual timer available. */ }
      deadline = Date.now() + remaining * 1000;
      countdown = setInterval(tick, 200);
      $('#timer-toggle').textContent = 'Pause';
    }
  });
  $('#timer-reset').addEventListener('click', resetTimer);

  function renderPace() {
    const summary = $('#pace-summary');
    summary.hidden = state.goal !== 'faster';
    if (summary.hidden) return;
    const first = state.counts[1];
    const last = state.counts[30];
    const change = last - first;
    summary.textContent = 'Readable words per minute · Day 1  ' + (first ?? '—') + '  /  Day 30  ' + (last ?? '—')
      + (Number.isFinite(change) ? '  (' + (change > 0 ? '+' : '') + change + ')' : '');
    $('#pace-tip').textContent = validCount(state.counts[selectedDay])
      ? (localStorageWorks ? 'Recorded for Day ' + selectedDay + '.' : 'Recorded for this visit.')
      : 'Count complete, correct words only. Skip this for untimed drills.';
  }

  $('#word-count').addEventListener('input', event => {
    const input = event.target;
    if (state.goal !== 'faster') return;
    if (!input.validity.valid) {
      $('#pace-tip').textContent = 'Enter a whole number from 0 to 300.';
      return;
    }
    if (!input.value) delete state.counts[selectedDay];
    else state.counts[selectedDay] = input.valueAsNumber;
    saveState();
    renderPace();
    renderPracticeRecord();
  });

  function renderContinue() {
    const button = $('#continue-lesson');
    button.hidden = !completedDay(selectedDay);
    button.textContent = state.completedDays.length === totalDays
      ? 'Review all lessons ↑'
      : 'Continue to Day ' + nextPracticeDay().id + ' →';
  }

  function selectLesson(day) {
    plan.show('lesson');
    selectedDay = day;
    renderLesson();
    renderJourneyMap();
    $('#lesson-title').focus({ preventScroll: true });

  }

  function renderLesson() {
    $('#day-select').value = String(selectedDay);
    $('#day-back').disabled = selectedDay === 1;
    $('#day-forward').disabled = selectedDay === totalDays;
    renderCopyTask(selectedDay);
    renderContinue();
    $('#practice-feedback').textContent = '';
    const lesson = lessons.find(item => item.id === selectedDay) || lessons[0];
    choosePhotoDay(lesson.id);
    $('#lesson-title').textContent = lesson.title;
    $('#lesson-overview').textContent = lesson.overview;
    $('#lesson-step').textContent = 'DAY ' + String(lesson.id).padStart(2, '0') + ' / 30';
    $('#lesson-course').textContent = '← ' + course.name + ' · ' + lesson.themeName;
    $('#lesson-focus').textContent = lesson.focus;
    const [video, seconds, channel, topic] = lesson.video;
    $('#video-link').href = 'https://www.youtube.com/watch?v=' + video + '&t=' + seconds + 's';
    $('#video-name').textContent = topic;
    $('#video-credit').textContent = channel + ' · YouTube' + (seconds ? ' · ' + timeLabel(seconds) : '');
    $('#copy-title').textContent = state.goal === 'faster' && selectedDay >= 26 && selectedDay < 30
      ? 'Writing prompt' : 'Your practice line';
    $('.practice-extra').open = false;
    resetTimer();
    $('#speed-record').hidden = state.goal !== 'faster';
    $('#word-count').value = state.counts[selectedDay] ?? '';
    renderPace();
    const labels = state.goal === 'faster'
      ? ['I could read every word', 'My pace stayed steady', 'I kept letters distinct', 'I left gaps between words']
      : ['Letter sizes match', 'My slant is steady', 'Words sit on the line', 'Word spaces are clear'];
    $$('.check-row span:last-child').forEach((span, index) => { span.textContent = labels[index]; });
    $('#practice-done-label').textContent = completedDay(lesson.id)
      ? `Practise Day ${lesson.id} again`
      : `Finish Day ${lesson.id}’s practice`;

    const savedNote = state.notes[String(lesson.id)] || '';
    $('.practice-note-card').open = true;
    $('#practice-note').value = savedNote;
    $('#practice-note-status').textContent = savedNote.trim()
      ? `Saved for Day ${lesson.id} in this browser.`
      : 'Your note will stay with this practice day.';
    const checks = state.checks[String(lesson.id)] || {};
    $$('[data-check]').forEach(input => { input.checked = Boolean(checks[input.dataset.check]); });

    $('#print-stop').textContent = `DAY ${String(lesson.id).padStart(2, '0')} / 30`;
    $('#print-title').textContent = lesson.title;
    $('#print-overview').textContent = lesson.overview;
    $('#print-focus-text').textContent = lesson.focus;
  }

  function setupSelectionForm() {
    const form = $('#setup-form');
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (state.setupComplete) return;
      const data = new FormData(form);
      const goal = data.get('goal');
      const minutes = Number(data.get('minutes'));
      if (!Object.hasOwn(courses, goal) || ![5, 10, 20].includes(minutes)) return;
      const sample = $('#sample-file').files[0];
      if (sample && state.reviews[1] && !window.confirm('Replace the Day 1 photo and analysis with this sample?')) return;
      if (transfer && !sample) state.reviews[1] = { ...transfer, fromCard: true, date: todayKey() };
      transfer = null;
      $('#setup-review').hidden = true;
      clearSample();
      state.hand = data.get('hand');
      state.scale = data.get('scale');
      state.setupComplete = true;
      state.goal = goal;
      state.minutes = minutes;
      useCourse();
      renderProgress();
      saveState();
      renderProfile();
      selectLesson(nextPracticeDay().id);
      if (sample) readPage(1, sample);
      renderDailyPrompt();
    });
    $('#edit-goal').addEventListener('click', () => {
      if (!window.confirm('Start a new path with a different handwriting style or goal? Your 30-day progress, analyses, word counts, notes and self-checks will reset. Saved photos will stay in Photos.')) return;
      state.completedDays = [];
      state.completedStops = [];
      state.counts = {};
      state.reviews = {};
      jobs.clear();
      readings.clear();
      messages.clear();
      clearSample();
      state.practiceDates = [];
      state.streak = 0;
      state.lastPracticeDate = null;
      state.notes = {};
      state.checks = {};
      state.goal = 'neater';
      state.hand = 'print';
      state.minutes = 10;
      state.scale = 'normal';
      state.setupComplete = false;
      selectedDay = 1;
      useCourse();
      renderLesson();
      saveState();
      renderProgress();
      renderProfile();
      plan.show('welcome-setup');
      $('#setup-title').focus({ preventScroll: true });
      $('#welcome-setup').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function handleDaySelection(event) {
    const button = event.target.closest('.journey-stop');
    if (!button) return;
    selectLesson(Number(button.dataset.dayId));
  }

  function handleSelfCheck(event) {
    const input = event.target.closest('[data-check]');
    if (!input) return;
    const id = String(selectedDay);
    state.checks[id] = state.checks[id] || {};
    state.checks[id][input.dataset.check] = input.checked;
    saveState();
  }

  function markPractice() {
    const today = todayKey();
    const alreadyPractised = state.practiceDates.includes(today);
    const alreadyCompleted = Boolean(completedDay(selectedDay));
    const lesson = lessons[selectedDay - 1];
    if (!alreadyCompleted) {
      state.completedDays.push({ day: selectedDay, date: today });
      state.completedDays.sort((a, b) => a.day - b.day);
    }
    if (!alreadyPractised) state.practiceDates = [...new Set([...state.practiceDates, today])].sort();
    state.lastPracticeDate = today;
    state.streak = currentStreak();
    saveState();
    renderProgress();
    renderContinue();
    if (!localStorageWorks) {
      $('#practice-feedback').textContent = 'Practice recorded for this visit only. Browser storage is unavailable.';
    } else if (alreadyCompleted) {
      $('#practice-feedback').textContent = alreadyPractised
        ? `Day ${selectedDay} was already on your record. Today’s practice is noted too.`
        : `You revisited Day ${selectedDay}. Your completed-day record stays unchanged.`;
    } else {
      $('#practice-feedback').textContent = alreadyPractised
        ? `Day ${selectedDay} is now on your 30-day record. Today’s practice was already counted.`
        : `Lovely work. Day ${selectedDay} is saved in your progress.`;
    }
    $('#practice-done-label').textContent = `Practise Day ${selectedDay} again`;
  }

  function loadImageElement(file) {
    const image = new Image();
    const url = URL.createObjectURL(file);
    return new Promise((resolve, reject) => {
      image.onload = () => resolve({ image, url });
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('This image could not be opened by your browser.'));
      };
      image.src = url;
    });
  }

  // Downsize photos on this device before handing a small JPEG to the optional backup store.
  async function compressImage(file) {
    let source;
    let closeSource = () => {};
    if (typeof createImageBitmap === 'function') {
      try {
        source = await createImageBitmap(file, { imageOrientation: 'from-image' });
        closeSource = () => source.close?.();
      } catch (error) {
        source = null;
      }
    }
    if (!source) {
      const decoded = await loadImageElement(file);
      source = decoded.image;
      closeSource = () => URL.revokeObjectURL(decoded.url);
    }

    try {
      const longestSide = 1400;
      const ratio = Math.min(1, longestSide / Math.max(source.width, source.height));
      const width = Math.max(1, Math.round(source.width * ratio));
      const height = Math.max(1, Math.round(source.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not prepare this image. Please try another photo.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.drawImage(source, 0, 0, width, height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.78));
      if (!blob) throw new Error('Your browser could not compress this image. Please try another photo.');
      return blob;
    } finally {
      closeSource();
    }
  }

  let photoDay = 1;
  let activeBlob;
  const jobs = new Map();
  const messages = new Map();
  const readings = new Map();
  let selectedMark;
  const viewer = InkbackHighlights.viewer($('#day1-preview'), $('#day-marks'), $('#day-crop'), item => {
    selectedMark = item;
    $('#practise-mark').textContent = 'Practise “' + item.wanted + '” today →';
    $('#day-observation').textContent = InkbackHighlights.describe(item);
    $('#day-model').textContent = item.sample;
    $('#day-model').style.fontFamily = plan.hands[state.hand][1];
    $('#day-how').textContent = item.how;
    $('#day-check').textContent = item.test;
  });
  let shown;
  const keyForDay = day => photoKey(day === 1 ? 'day1' : 'lesson', day);
  const fileInput = $('#day1-upload');

  function displayReview() {
    const day = photoDay;
    const record = state.reviews[day];
    const busy = jobs.has(day);
    $('#analysis-title').textContent = 'Day ' + day + ' · Handwriting check';
    $('#analysis-status').textContent = messages.get(day) || (record
      ? (record.fromCard ? (record.source === 'scan' ? 'From Scan' : 'From your Home scorecard') : 'From this day’s photo') + ' · ' + record.steps.map(personal.describe).join(' / ')
      : 'A clear page will update your daily practice and workbook.');
    $('#analysis-result').textContent = record ?
      'Reading ' + record.values[0] + ' · Shapes ' + (record.values[1] ?? '—') + ' · Alignment ' + record.values[2] +
      (record.match == null ? '' : ' · Sentence match ' + record.match + '%') : '';
    const reading = activeBlob && readings.get(day);
    if (shown !== reading) {
      shown = reading;
      $('#day-guide').hidden = !reading;
      $('#day-correction').hidden = !reading?.marks.length;
      viewer.set(reading?.marks || []);
    }
    $('#photo-text').textContent = reading?.transcript || '';
    $('#reader-note').hidden = !reading;
    $('#read-saved').hidden = !activeBlob || busy;
    $('#read-saved').textContent = reading ? 'Recheck photo' : record && !record.fromCard ? 'Show letter highlights' : 'Analyse saved photo';
    $('#practise-mark').disabled = busy;
    $('#forget-review').hidden = !record || busy;
    $('#apply-day').textContent = 'Practise Day ' + day + ' →';
    $('#remove-day1-photo').hidden = !activeBlob;
    $('#remove-day1-photo').textContent = record && !record.fromCard ? 'Remove photo and analysis' : 'Remove photo';
    $('#remove-day1-photo').disabled = busy;
    fileInput.disabled = busy;
    $('#photo-label').textContent = busy ? 'Reading page…' : activeBlob ? 'Replace photo' : 'Choose a photo';
    $('#photo-label').classList.toggle('busy', busy);
    const pending = [...jobs.keys()].some(n => n <= selectedDay);
    $('#copy-workbook').disabled = pending;
    $('#print-sheet-button').disabled = pending;
    $('#lesson-reading').textContent = pending ? 'Checking this page to personalise your practice…'
      : messages.get(selectedDay) || '';
  }

  async function choosePhotoDay(day) {
    photoDay = day;
    $('#photo-day').value = String(day);
    $('#upload-day').textContent = 'Day ' + day + ' · ' + lessons[day - 1].title;
    fileInput.dataset.uploadKind = day === 1 ? 'day1' : 'lesson';
    $('#reader-note').open = false;
    const request = ++selectedImageLoad;
    activeBlob = null;
    showPhoto('day1-preview', null, '');
    $('#lesson-photo-status').textContent = '';
    displayReview();
    const blob = await loadPhoto(keyForDay(day));
    if (request !== selectedImageLoad) return;
    activeBlob = blob;
    showPhoto('day1-preview', blob, 'Your Day ' + day + ' handwriting');
    $('#lesson-photo-status').textContent = blob
      ? (mediaMode === 'ready' ? 'Saved on this device.' : 'Available for this visit.') : '';
    displayReview();
  }

  function updateReview(day, record) {
    if (record) state.reviews[day] = { ...record, date: todayKey() };
    else delete state.reviews[day];
    saveState();
    renderProgress();
    if (record) personal.showDay(state, day);
    renderCopyTask(selectedDay);
    displayReview();
  }

  async function readPage(day, file, existing = false) {
    if (!file || jobs.has(day)) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.size > 25 * 1024 * 1024) {
      messages.set(day, 'Use a photo under 25 MB, such as JPG or PNG.');
      displayReview();
      return;
    }
    const job = {};
    const current = () => jobs.get(day) === job;
    jobs.set(day, job);
    messages.set(day, 'Preparing your page…');
    displayReview();
    let prepared = false;
    try {
      const blob = existing ? file : await compressImage(file);
      if (!current()) return;
      const key = keyForDay(day);
      if (!existing) {
        sessionPhotos.set(key, blob);
        if (await mediaReady) {
          if (!current()) return;
          try {
            await window.InkbackMedia.save(key, blob);
            if (!current()) return;
            if (day !== 1) {
              state.latestPhotoKey = key;
              state.latestPhotoDate = todayKey();
            }
          } catch {
            mediaMode = 'unavailable';
            renderStorageNote();
          }
        }
        if (!current()) return;
        readings.delete(day);
        updateReview(day, null);
        if (day === photoDay) await choosePhotoDay(day);
      }
      prepared = true;
      messages.set(day, 'Loading the handwriting reader…');
      displayReview();
      const result = await personal.analyse(blob, lessons[0].en, index => {
        if (!current()) throw new Error('Cancelled');
        messages.set(day, 'Reading line ' + index + '…');
        displayReview();
      });
      if (!current()) return;
      const reopening = existing && !readings.has(day);
      readings.set(day, result);
      messages.delete(day);
      if (reopening && state.reviews[day] && !state.reviews[day].fromCard) {
        // Reopening highlights should preserve the original date and selected drill.
        displayReview();
      } else updateReview(day, result.record);
    } catch (error) {
      if (!current()) return;
      const reason = /^(Too few|I couldn|Use a larger|This photo|Choose a|The reader)/.test(error.message)
        ? error.message : 'Try a clearer photo or check your connection and retry.';
      messages.set(day, (prepared ? 'Photo available. Analysis incomplete. ' : '') + reason);
    } finally {
      if (current()) {
        jobs.delete(day);
        displayReview();
      }
    }
  }

  async function removePhoto() {
    const day = photoDay;
    const key = keyForDay(day);
    if (jobs.has(day)) return;
    jobs.set(day, {});
    displayReview();
    try {
      if (await mediaReady) await window.InkbackMedia.remove(key);
      sessionPhotos.delete(key);
      if (state.latestPhotoKey === key) {
        state.latestPhotoKey = '';
        state.latestPhotoDate = '';
      }
      messages.delete(day);
      readings.delete(day);
      if (!state.reviews[day]?.fromCard) updateReview(day, null);
      else saveState();
      if (photoDay === day) {
        await choosePhotoDay(day);
        if (photoDay === day) $('#lesson-photo-status').textContent = 'Photo removed.';
      }
    } catch {
      messages.set(day, 'Could not remove this photo. Please try again.');
    } finally {
      jobs.delete(day);
      displayReview();
    }
  }

  function clearSample() {
    $('#sample-file').value = '';
    $('#sample-feedback').textContent = '';
    $('#clear-sample').hidden = true;
  }

  function bindPhotos() {
    for (let day = 1; day <= totalDays; day++) $('#photo-day').add(new Option('Day ' + day, String(day)));
    $('#photo-day').addEventListener('change', event => choosePhotoDay(Number(event.target.value)));
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      readPage(photoDay, file);
    });
    $('#clear-sample').addEventListener('click', clearSample);
    $('#read-saved').addEventListener('click', () => readPage(photoDay, activeBlob, true));
    $('#practise-mark').addEventListener('click', () => {
      const record = state.reviews[photoDay];
      if (!record || !selectedMark) return;
      state.reviews[photoDay] = InkbackCoach.prioritise(record, selectedMark);
      saveState();
      renderProgress();
      selectLesson(photoDay);
    });
    $('#forget-review').addEventListener('click', () => {
      messages.delete(photoDay);
      readings.delete(photoDay);
      updateReview(photoDay, null);
    });
    $('#remove-day1-photo').addEventListener('click', removePhoto);
    $('#photo-link').addEventListener('click', () => choosePhotoDay(selectedDay));
    $('#apply-day').addEventListener('click', () => selectLesson(photoDay));
    $('#review-days').addEventListener('click', event => {
      const button = event.target.closest('[data-review-day]');
      if (button) personal.showDay(state, Number(button.dataset.reviewDay));
    });
    $('#review-open').addEventListener('click', event => {
      choosePhotoDay(Number(event.currentTarget.dataset.day));
      plan.show('photos');
    });
  }

  function bindInteractions() {
    bindPhotos();
    for (let day = 1; day <= totalDays; day++) $('#day-select').add(new Option('Day ' + day, String(day)));
    $('#day-select').addEventListener('change', event => selectLesson(Number(event.target.value)));
    $('#day-back').addEventListener('click', () => selectLesson(selectedDay - 1));
    $('#day-forward').addEventListener('click', () => selectLesson(selectedDay + 1));
    setupSelectionForm();
    $('.map-board').addEventListener('click', handleDaySelection);
    document.addEventListener('change', event => {
      if (event.target.matches('[data-check]')) handleSelfCheck(event);
    });
    $('#practice-note').addEventListener('input', event => {
      const day = String(selectedDay);
      const note = event.currentTarget.value.slice(0, 500);
      if (note.trim()) state.notes[day] = note;
      else delete state.notes[day];
      saveState();
      $('#practice-note-status').textContent = !localStorageWorks
        ? 'This note is available for this visit only.'
        : note.trim()
        ? `Saved for Day ${selectedDay} in this browser.`
        : 'Your note will stay with this practice day.';
    });
    $('#practice-done').addEventListener('click', markPractice);
    $('#next-practice-button').addEventListener('click', () => {
      selectLesson(nextPracticeDay().id);
    });
    $('#copy-workbook').addEventListener('click', openTracingSheet);
    $('#continue-lesson').addEventListener('click', () => {
      if (state.completedDays.length < totalDays) selectLesson(nextPracticeDay().id);
      else plan.show('the-journey');
    });
    $('#resume').addEventListener('click', () => selectLesson(nextPracticeDay().id));
    $('.practice-extra').addEventListener('toggle', event => {
      if (event.target.open) animateStroke();
    });
    $('#replay-stroke').addEventListener('click', animateStroke);
    $('#print-sheet-button').addEventListener('click', () => window.print());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) renderDailyPrompt();
    });
  }

  function start() {
    selectedDay = nextPracticeDay().id;
    if (transfer && (state.setupComplete || state.completedDays.length)) {
      if (!state.reviews[selectedDay] || window.confirm('Replace the Day ' + selectedDay + ' analysis with the new review? Your photo will stay.')) {
        state.reviews[selectedDay] = { ...transfer, fromCard: true, date: todayKey() };
        saveState();
      }
      transfer = null;
    } else if (transfer) {
      $('#setup-review').hidden = false;
      $('#setup-review').textContent = 'Day 1 will use your ' + (transfer.source === 'scan' ? 'scan' : 'Home scorecard') + ' · ' + personal.describe(transfer.steps[0]) + '.';
    }
    bindInteractions();
    renderProfile();
    renderProgress();
    renderLesson();
    plan.start(state.setupComplete || state.completedDays.length ? 'lesson' : 'welcome-setup');
    renderStorageNote();
  }

  start();
})();
