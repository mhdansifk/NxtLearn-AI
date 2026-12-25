/* ==========================================================================
   NxtLearn AI — Student Dashboard (Home) Logic & Single Data Source
   Replace SAMPLE_DATA / localStorage loader with Supabase when backend is ready.
   Test empty state via: dashboard.html?empty=1
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'nxtlearn_dashboard_v1';
  const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RING_CIRC = 2 * Math.PI * 102;
  const POMO_CIRC = 2 * Math.PI * 82;

  /* ------------------------------------------------------------------------
     SINGLE DATA OBJECT (swap with Supabase fetch later)
     ------------------------------------------------------------------------ */
  const SAMPLE_DATA = {
    name: 'Arjun',
    streak: 12,
    goalMinutes: 120,
    doneMinutes: 90,
    week: [
      { day: 'Mon', hours: 1.5 },
      { day: 'Tue', hours: 2.0 },
      { day: 'Wed', hours: 1.2 },
      { day: 'Thu', hours: 2.5 },
      { day: 'Fri', hours: 1.8 },
      { day: 'Sat', hours: 2.0 },
      { day: 'Sun', hours: 1.5 }
    ],
    subjects: [
      { name: 'Microcontrollers', progress: 84, needsAttention: false },
      { name: 'Analog Circuits', progress: 68, needsAttention: false },
      { name: 'Signals & Systems', progress: 42, needsAttention: true }
    ],
    nextTask: {
      title: 'Revise Laplace ROC',
      minutes: 25
    },
    weakTopics: ['Laplace ROC'],
    todayPlan: [
      { id: 't1', title: 'Revise Laplace ROC', time: '6:00 PM', minutes: 25, done: false },
      { id: 't2', title: 'Solve 15 8051 MCQs', time: '7:00 PM', minutes: 20, done: false },
      { id: 't3', title: 'Op-Amp short notes', time: '8:15 PM', minutes: 15, done: true }
    ],
    insight: 'You focus best between 6 and 9 PM.'
  };

  const EMPTY_DATA = {
    name: 'Student',
    streak: 0,
    goalMinutes: 120,
    doneMinutes: 0,
    week: [
      { day: 'Mon', hours: 0 },
      { day: 'Tue', hours: 0 },
      { day: 'Wed', hours: 0 },
      { day: 'Thu', hours: 0 },
      { day: 'Fri', hours: 0 },
      { day: 'Sat', hours: 0 },
      { day: 'Sun', hours: 0 }
    ],
    subjects: [],
    nextTask: { title: 'Start your first session', minutes: 25 },
    weakTopics: [],
    todayPlan: [],
    insight: 'Finish one short session to unlock daily insights.'
  };

  /* 30 daily motivation lines (max 8 words each) */
  const DAILY_LINES = [
    'Small calm steps build lasting exam confidence.',
    'One focused session beats hours of distraction.',
    'Show up gently and trust your rhythm.',
    'Clear one hard concept before moving ahead.',
    'Quiet consistency turns tough chapters into habit.',
    'Progress grows every time you begin.',
    'Focus on understanding, not rushing the page.',
    'Today is a good day to learn.',
    'Twenty-five calm minutes can shift everything.',
    'Breathe deeply and take the next step.',
    'Every question answered sharpens your thinking.',
    'Keep it simple and finish one task.',
    'You only need to start right now.',
    'Mastery is built one honest session daily.',
    'Clarity comes from practice, not perfection.',
    'Give this next block your full attention.',
    'Momentum begins the moment you sit down.',
    'Revise what feels hard while you are fresh.',
    'Your future self appreciates today’s calm effort.',
    'Stay curious and let answers click naturally.',
    'Steady effort always outlasts late-night panic.',
    'One chapter closer than you were yesterday.',
    'Pause when tired, return when ready.',
    'Learn slowly enough to remember clearly.',
    'Good focus feels light, not rushed.',
    'Make today count in one quiet hour.',
    'Practice builds speed without adding stress.',
    'Celebrate progress, no matter how small.',
    'Trust the plan you already started.',
    'Rest well so learning actually sticks.'
  ];

  const MILESTONE_LINES = {
    7: 'Seven days strong. You built real momentum.',
    30: 'Thirty days steady. Quiet discipline pays off.'
  };

  function loadState() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('empty') === '1') {
      return structuredClone(EMPTY_DATA);
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.week)) {
          return parsed;
        }
      }
    } catch (_) { }
    return structuredClone(SAMPLE_DATA);
  }

  function saveState() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('empty') === '1') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) { }
  }

  const state = loadState();
  const isEmptyStudent =
    state.doneMinutes === 0 &&
    state.streak === 0 &&
    state.subjects.length === 0 &&
    state.todayPlan.length === 0;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function getTimePeriod() {
    const hr = new Date().getHours();
    if (hr >= 5 && hr < 12) return { id: 'morning', label: 'Good morning', scene: 'Morning' };
    if (hr >= 12 && hr < 17) return { id: 'afternoon', label: 'Good afternoon', scene: 'Afternoon' };
    if (hr >= 17 && hr < 22) return { id: 'evening', label: 'Good evening', scene: 'Evening' };
    return { id: 'night', label: 'Time to rest', scene: 'Late night' };
  }

  function getTodayIndex() {
    // Convert JS Sunday=0..Saturday=6 into Mon=0..Sun=6
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
  }

  function formatHours(mins) {
    const h = mins / 60;
    return Number.isInteger(h) ? String(h) : h.toFixed(1).replace(/\.0$/, '');
  }

  function countUp(el, target, formatter, duration) {
    if (!el) return;
    if (REDUCED_MOTION) {
      el.textContent = formatter(target);
      return;
    }
    const start = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatter(target * eased);
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('db-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-show'), 2200);
  }

  /* ------------------------------------------------------------------------
     Render Functions
     ------------------------------------------------------------------------ */
  function renderGreeting() {
    const period = getTimePeriod();
    const glow = document.getElementById('ambient-glow');
    if (glow) glow.setAttribute('data-period', period.id);

    // Time-of-day ambient bottom glow intensity (single CSS variable)
    const glowConfig = {
      morning: { intensity: '0.36', shiftY: '0%' },
      afternoon: { intensity: '0.26', shiftY: '2%' },
      evening: { intensity: '0.34', shiftY: '0%' },
      night: { intensity: '0.18', shiftY: '8%' }
    };
    const cfg = glowConfig[period.id] || glowConfig.evening;
    document.documentElement.style.setProperty('--glow-intensity', cfg.intensity);
    document.documentElement.style.setProperty('--glow-shift-y', cfg.shiftY);

    const heading = document.getElementById('greet-heading');
    if (heading) {
      const text = `${period.label}, ${state.name}`;
      heading.innerHTML = '';
      text.split(' ').forEach((word, idx) => {
        const span = document.createElement('span');
        span.className = 'db-word';
        span.style.setProperty('--w-delay', `${idx * 70}ms`);
        span.textContent = word;
        heading.appendChild(span);
        requestAnimationFrame(() => requestAnimationFrame(() => span.classList.add('is-in')));
      });
    }

    const dateEl = document.getElementById('greet-date');
    if (dateEl) {
      dateEl.textContent = new Date().toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      });
    }

    const streakChip = document.getElementById('streak-chip');
    const streakText = document.getElementById('streak-text');
    if (streakChip && streakText) {
      if (state.streak > 0) {
        streakText.textContent = `${state.streak} days`;
        streakChip.classList.remove('is-hidden');
        streakChip.classList.add('is-popped');
      } else {
        streakChip.classList.add('is-hidden');
      }
    }

    const motiveEl = document.getElementById('greet-motivation');
    if (motiveEl) {
      const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
      const line = MILESTONE_LINES[state.streak] || DAILY_LINES[dayOfYear % DAILY_LINES.length];
      motiveEl.textContent = line;
    }
  }

  function renderFocusRing(animateNumbers) {
    const ringEl = document.getElementById('focus-ring-progress');
    const ringSvg = document.getElementById('focus-ring-svg');
    const valEl = document.getElementById('focus-ring-value');
    const nextEl = document.getElementById('next-task-line');
    const startBtn = document.getElementById('start-focus-btn');

    const goal = Math.max(1, state.goalMinutes || 120);
    const ratio = Math.max(0, Math.min(1, state.doneMinutes / goal));
    const offset = RING_CIRC * (1 - ratio);
    const goalHrs = formatHours(goal);

    if (ringEl) {
      ringEl.setAttribute('stroke-dasharray', String(RING_CIRC));
      if (animateNumbers && !REDUCED_MOTION) {
        ringEl.setAttribute('stroke-dashoffset', String(RING_CIRC));
        requestAnimationFrame(() => requestAnimationFrame(() => {
          ringEl.setAttribute('stroke-dashoffset', String(offset));
        }));
      } else {
        ringEl.setAttribute('stroke-dashoffset', String(offset));
      }
    }

    if (ringSvg) {
      ringSvg.setAttribute(
        'aria-label',
        `Daily study goal progress: ${formatHours(state.doneMinutes)} of ${goalHrs} hours completed`
      );
    }

    const formatVal = (mins) => `${formatHours(Math.round(mins / 6) * 6)} / ${goalHrs} h`;
    if (animateNumbers) {
      countUp(valEl, state.doneMinutes, formatVal, 800);
    } else if (valEl) {
      valEl.textContent = `${formatHours(state.doneMinutes)} / ${goalHrs} h`;
    }

    if (nextEl) {
      if (isEmptyStudent) {
        nextEl.textContent = 'Start your first session';
      } else {
        nextEl.textContent = `Next: ${state.nextTask.title} · ${state.nextTask.minutes} min`;
      }
    }

    if (startBtn) {
      const doneGoal = state.doneMinutes >= goal;
      startBtn.textContent = doneGoal ? 'Keep going' : 'Start Focus';
      startBtn.classList.toggle('is-pulsing', !doneGoal);
    }
  }

  function renderWeeklyChart() {
    const chart = document.getElementById('week-chart');
    const totalEl = document.getElementById('week-total');
    if (!chart) return;

    const todayIdx = getTodayIndex();
    const maxHrs = Math.max(1, ...state.week.map((d) => d.hours));
    const totalHrs = state.week.reduce((sum, d) => sum + d.hours, 0);

    if (totalEl) totalEl.textContent = `${totalHrs.toFixed(1).replace(/\.0$/, '')} h`;
    chart.setAttribute('aria-label', `Weekly study chart totaling ${totalHrs.toFixed(1)} hours`);
    chart.innerHTML = '';

    state.week.forEach((entry, idx) => {
      const col = document.createElement('button');
      col.type = 'button';
      col.className = `db-bar-col${idx === todayIdx ? ' is-today' : ''}`;
      col.setAttribute('aria-label', `${entry.day}: ${entry.hours} hours`);

      const pct = entry.hours > 0 ? Math.max(12, Math.round((entry.hours / maxHrs) * 100)) : 8;
      const tip = document.createElement('span');
      tip.className = 'db-bar-tip';
      tip.textContent = `${entry.hours} h`;

      const track = document.createElement('span');
      track.className = 'db-bar-track';

      const fill = document.createElement('span');
      fill.className = 'db-bar-fill';
      fill.style.setProperty('--bar-h', `${pct}%`);
      fill.style.setProperty('--bar-delay', `${idx * 45}ms`);

      const label = document.createElement('span');
      label.className = 'db-bar-day';
      label.textContent = entry.day;

      track.appendChild(fill);
      col.appendChild(tip);
      col.appendChild(track);
      col.appendChild(label);

      col.addEventListener('click', () => {
        const wasOpen = col.classList.contains('is-tip-open');
        chart.querySelectorAll('.db-bar-col').forEach((b) => b.classList.remove('is-tip-open'));
        if (!wasOpen) col.classList.add('is-tip-open');
      });

      chart.appendChild(col);
    });
  }

  function renderSubjects() {
    const list = document.getElementById('subjects-list');
    if (!list) return;
    list.innerHTML = '';

    if (!state.subjects.length) {
      const empty = document.createElement('p');
      empty.className = 'db-empty-note';
      empty.textContent = 'Subjects appear after your first session.';
      list.appendChild(empty);
      return;
    }

    state.subjects.slice(0, 3).forEach((subj) => {
      const row = document.createElement('div');
      row.className = 'db-subject-row';

      const head = document.createElement('div');
      head.className = 'db-subject-head';

      const name = document.createElement('span');
      name.className = 'db-subject-name';
      name.textContent = subj.name;
      if (subj.needsAttention) {
        const dot = document.createElement('span');
        dot.className = 'db-status-dot';
        dot.setAttribute('aria-label', 'Needs attention');
        name.prepend(dot);
      }

      const pct = document.createElement('span');
      pct.className = 'db-subject-pct';
      pct.textContent = `${subj.progress}%`;

      const track = document.createElement('div');
      track.className = 'db-subject-track';

      const fill = document.createElement('div');
      fill.className = 'db-subject-fill';
      fill.style.setProperty('--subj-scale', String(Math.max(0, Math.min(1, subj.progress / 100))));

      head.appendChild(name);
      head.appendChild(pct);
      track.appendChild(fill);
      row.appendChild(head);
      row.appendChild(track);
      list.appendChild(row);
    });
  }

  function renderTodayPlan() {
    const list = document.getElementById('plan-list');
    if (!list) return;
    list.innerHTML = '';

    if (!state.todayPlan.length) {
      const empty = document.createElement('p');
      empty.className = 'db-empty-note';
      empty.textContent = 'No tasks scheduled yet.';
      list.appendChild(empty);
      return;
    }

    state.todayPlan.slice(0, 3).forEach((item) => {
      const row = document.createElement('div');
      row.className = `db-plan-row${item.done ? ' is-done' : ''}`;

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'db-check-btn';
      checkBtn.setAttribute('aria-pressed', String(item.done));
      checkBtn.setAttribute('aria-label', `Mark ${item.title} as ${item.done ? 'incomplete' : 'complete'}`);
      checkBtn.innerHTML =
        '<span class="db-check-circle"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg></span>';

      const main = document.createElement('div');
      main.className = 'db-plan-main';
      const title = document.createElement('span');
      title.className = 'db-plan-title';
      title.textContent = item.title;
      main.appendChild(title);

      const time = document.createElement('span');
      time.className = 'db-plan-time';
      time.textContent = item.time;

      checkBtn.addEventListener('click', () => {
        item.done = !item.done;
        const delta = item.minutes || 20;
        state.doneMinutes = Math.max(0, state.doneMinutes + (item.done ? delta : -delta));
        row.classList.toggle('is-done', item.done);
        checkBtn.setAttribute('aria-pressed', String(item.done));
        renderFocusRing(false);
        saveState();
      });

      row.appendChild(checkBtn);
      row.appendChild(main);
      row.appendChild(time);
      list.appendChild(row);
    });
  }

  function renderInsight() {
    const insightEl = document.getElementById('insight-text');
    const weakRow = document.getElementById('weak-topic-row');
    const weakEl = document.getElementById('weak-topic-text');

    if (insightEl) insightEl.textContent = state.insight;
    if (weakRow && weakEl) {
      if (state.weakTopics.length > 0) {
        weakEl.textContent = `Weak topic: ${state.weakTopics[0]}`;
        weakRow.classList.remove('is-hidden');
      } else {
        weakRow.classList.add('is-hidden');
      }
    }
  }

  function renderMotivationVisual() {
    const period = getTimePeriod();
    const art = document.getElementById('motive-art');
    const quote = document.getElementById('motive-quote');
    const tag = document.getElementById('motive-tag');
    if (!art) return;

    const scenes = {
      morning: {
        quote: 'Quiet mornings shape sharp minds.',
        svg:
          '<svg viewBox="0 0 800 320" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Minimal sunrise over rising steps">' +
          '<defs><linearGradient id="gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1d1e20"/><stop offset="65%" stop-color="#121314"/><stop offset="100%" stop-color="#070708"/></linearGradient>' +
          '<radialGradient id="sm" cx="50%" cy="68%" r="42%"><stop offset="0%" stop-color="#b5fc30" stop-opacity="0.26"/><stop offset="100%" stop-color="#b5fc30" stop-opacity="0"/></radialGradient></defs>' +
          '<rect width="800" height="320" fill="url(#gm)"/><rect width="800" height="320" fill="url(#sm)"/>' +
          '<circle cx="400" cy="212" r="54" fill="#f5f5f7" opacity="0.14"/>' +
          '<path d="M0 245 H220 V215 H360 V185 H510 V155 H800 V320 H0 Z" fill="#09090b" opacity="0.92"/>' +
          '<path d="M220 215 H360 M360 185 H510 M510 155 H800" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>' +
          '</svg>'
      },
      afternoon: {
        quote: 'Steady focus turns effort into calm.',
        svg:
          '<svg viewBox="0 0 800 320" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Minimal geometric sun and open horizon">' +
          '<defs><linearGradient id="ga" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1b1c1f"/><stop offset="100%" stop-color="#09090b"/></linearGradient>' +
          '<radialGradient id="sa" cx="72%" cy="32%" r="46%"><stop offset="0%" stop-color="#f5f5f7" stop-opacity="0.2"/><stop offset="100%" stop-color="#f5f5f7" stop-opacity="0"/></radialGradient></defs>' +
          '<rect width="800" height="320" fill="url(#ga)"/><rect width="800" height="320" fill="url(#sa)"/>' +
          '<circle cx="576" cy="108" r="38" fill="#f5f5f7" opacity="0.18"/>' +
          '<circle cx="576" cy="108" r="76" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>' +
          '<path d="M0 210 Q240 165 460 220 T800 185 V320 H0 Z" fill="#050506"/>' +
          '</svg>'
      },
      evening: {
        quote: 'One focused hour closes the day well.',
        svg:
          '<svg viewBox="0 0 800 320" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Minimal evening horizon with subtle glow">' +
          '<defs><linearGradient id="ge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#141418"/><stop offset="100%" stop-color="#050506"/></linearGradient>' +
          '<radialGradient id="se" cx="30%" cy="62%" r="45%"><stop offset="0%" stop-color="#b5fc30" stop-opacity="0.16"/><stop offset="100%" stop-color="#b5fc30" stop-opacity="0"/></radialGradient></defs>' +
          '<rect width="800" height="320" fill="url(#ge)"/><rect width="800" height="320" fill="url(#se)"/>' +
          '<circle cx="630" cy="84" r="1.8" fill="#f5f5f7" opacity="0.55"/><circle cx="690" cy="112" r="1.3" fill="#f5f5f7" opacity="0.4"/><circle cx="545" cy="64" r="1.2" fill="#f5f5f7" opacity="0.35"/>' +
          '<path d="M0 228 Q260 178 520 222 T800 198 V320 H0 Z" fill="#08080a"/>' +
          '<line x1="0" y1="228" x2="800" y2="205" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>' +
          '</svg>'
      },
      night: {
        quote: 'Rest deeply so today’s work stays.',
        svg:
          '<svg viewBox="0 0 800 320" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Calm moon and night sky">' +
          '<defs><linearGradient id="gn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0e0f13"/><stop offset="100%" stop-color="#030304"/></linearGradient></defs>' +
          '<rect width="800" height="320" fill="url(#gn)"/>' +
          '<circle cx="610" cy="96" r="28" fill="#f5f5f7" opacity="0.82"/><circle cx="622" cy="88" r="26" fill="#0d0e12"/>' +
          '<circle cx="180" cy="70" r="1.4" fill="#f5f5f7" opacity="0.5"/><circle cx="290" cy="106" r="1.1" fill="#f5f5f7" opacity="0.35"/><circle cx="420" cy="58" r="1.6" fill="#f5f5f7" opacity="0.45"/><circle cx="490" cy="128" r="1.2" fill="#f5f5f7" opacity="0.3"/><circle cx="710" cy="72" r="1.4" fill="#f5f5f7" opacity="0.5"/>' +
          '<path d="M0 240 Q280 205 560 242 T800 226 V320 H0 Z" fill="#08080a"/>' +
          '</svg>'
      }
    };

    const chosen = scenes[period.id] || scenes.morning;
    art.innerHTML = chosen.svg;
    if (quote) quote.textContent = chosen.quote;
    if (tag) tag.textContent = period.scene;
  }

  /* ------------------------------------------------------------------------
     Pomodoro Modal & Topic Picker
     ------------------------------------------------------------------------ */
  let pomoMode = 'focus';
  let pomoTotal = 1500;
  let pomoLeft = 1500;
  let pomoTimer = null;

  function updatePomoUI() {
    const timeEl = document.getElementById('pomo-time');
    const ringEl = document.getElementById('pomo-ring-progress');
    const topicEl = document.getElementById('pomo-topic-label');
    const toggleBtn = document.getElementById('pomo-toggle-btn');

    if (timeEl) {
      const m = String(Math.floor(pomoLeft / 60)).padStart(2, '0');
      const s = String(pomoLeft % 60).padStart(2, '0');
      timeEl.textContent = `${m}:${s}`;
    }
    if (ringEl) {
      ringEl.setAttribute('stroke-dasharray', String(POMO_CIRC));
      ringEl.setAttribute('stroke-dashoffset', String(POMO_CIRC * (1 - pomoLeft / pomoTotal)));
    }
    if (topicEl) topicEl.textContent = state.nextTask.title;
    if (toggleBtn && !pomoTimer) toggleBtn.textContent = pomoLeft === pomoTotal ? 'Start' : 'Resume';
  }

  function setPomoMode(mode) {
    clearInterval(pomoTimer);
    pomoTimer = null;
    pomoMode = mode;
    pomoTotal = mode === 'focus' ? 1500 : 300;
    pomoLeft = pomoTotal;
    document.getElementById('pomo-focus-mode')?.classList.toggle('is-active', mode === 'focus');
    document.getElementById('pomo-break-mode')?.classList.toggle('is-active', mode === 'break');
    updatePomoUI();
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('is-open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('is-open');
  }

  function setupTopicPicker() {
    const list = document.getElementById('topic-picker-list');
    if (!list) return;
    const options = [
      ...state.todayPlan.map((t) => ({ title: t.title, minutes: t.minutes || 25 })),
      ...state.weakTopics.map((w) => ({ title: `Revise ${w}`, minutes: 25 })),
      { title: 'Free Focus Session', minutes: 25 }
    ];
    const seen = new Set();
    list.innerHTML = '';
    options.forEach((opt) => {
      if (seen.has(opt.title)) return;
      seen.add(opt.title);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'db-topic-option';
      btn.innerHTML = `<span>${opt.title}</span><span class="db-section-meta">${opt.minutes} min</span>`;
      btn.addEventListener('click', () => {
        state.nextTask = { title: opt.title, minutes: opt.minutes };
        renderFocusRing(false);
        updatePomoUI();
        saveState();
        closeModal('topic-modal');
        showToast(`Selected: ${opt.title}`);
      });
      list.appendChild(btn);
    });
  }

  /* ------------------------------------------------------------------------
     Interactions, Popovers, Radial AI Menu & Scroll Observers
     ------------------------------------------------------------------------ */
  function setupEvents() {
    // Load reveal stagger
    requestAnimationFrame(() => {
      document.querySelectorAll('.db-reveal').forEach((el) => el.classList.add('is-in'));
    });

    // Scroll reveal for weekly bars, subjects & blur-dissolve sections (60ms stagger)
    const chartEl = document.getElementById('week-chart');
    const subjEl = document.getElementById('subjects-list');
    const blurEls = [...document.querySelectorAll('.reveal-blur')];
    blurEls.forEach((el, idx) => el.style.setProperty('--rb-delay', `${Math.min(idx, 5) * 60}ms`));

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              obs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.16 }
      );
      if (chartEl) obs.observe(chartEl);
      if (subjEl) obs.observe(subjEl);
      blurEls.forEach((el) => obs.observe(el));
    } else {
      chartEl?.classList.add('is-in');
      subjEl?.classList.add('is-in');
      blurEls.forEach((el) => el.classList.add('is-in'));
    }

    // Subtle scroll parallax on motivation visual
    const motiveArt = document.getElementById('motive-art');
    if (motiveArt && !REDUCED_MOTION) {
      window.addEventListener(
        'scroll',
        () => {
          const rect = motiveArt.parentElement.getBoundingClientRect();
          const progress = (window.innerHeight - rect.top) / (window.innerHeight + rect.height);
          const offset = Math.max(-14, Math.min(14, (progress - 0.5) * 28));
          motiveArt.style.setProperty('--db-parallax', `${offset.toFixed(1)}px`);
        },
        { passive: true }
      );
    }

    // Popovers (Notifications & Settings)
    const notifPop = document.getElementById('notif-popover');
    const settingsPop = document.getElementById('settings-popover');
    const closePopovers = () => {
      notifPop?.classList.remove('is-open');
      settingsPop?.classList.remove('is-open');
    };

    document.getElementById('notif-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      settingsPop?.classList.remove('is-open');
      notifPop?.classList.toggle('is-open');
    });

    const toggleSettings = (e) => {
      e.stopPropagation();
      notifPop?.classList.remove('is-open');
      settingsPop?.classList.toggle('is-open');
    };
    document.getElementById('settings-btn')?.addEventListener('click', toggleSettings);
    document.getElementById('sb-settings-btn')?.addEventListener('click', toggleSettings);

    document.getElementById('mark-read-btn')?.addEventListener('click', () => {
      document.getElementById('bell-dot')?.classList.add('is-hidden');
      closePopovers();
      showToast('All read');
    });

    // Theme toggle inside Settings popover (keeps top bar strictly clean)
    const themeSwitchBtn = document.getElementById('settings-theme-btn');
    const updateThemeBtnLabel = () => {
      if (!themeSwitchBtn) return;
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      themeSwitchBtn.textContent = cur === 'dark' ? 'Switch to Light' : 'Switch to Dark';
    };
    themeSwitchBtn?.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      document.body.setAttribute('data-theme', next);
      try { localStorage.setItem('nxtlearn_theme', next); } catch (_) { }
      updateThemeBtnLabel();
    });
    updateThemeBtnLabel();

    // Logout (clears intro flag so cinematic welcome replays on next login)
    const doLogout = () => {
      try {
        localStorage.setItem('nxtlearn_auth', 'guest');
        sessionStorage.removeItem('nxt-intro-seen');
      } catch (_) { }
      window.location.href = 'index.html';
    };
    document.getElementById('logout-btn')?.addEventListener('click', doLogout);
    document.getElementById('sb-logout-btn')?.addEventListener('click', doLogout);

    // Desktop Sidebar expandable AI links
    document.getElementById('sb-ai-btn')?.addEventListener('click', (e) => {
      const sub = document.getElementById('sb-ai-subnav');
      if (!sub) return;
      const closed = sub.classList.toggle('is-closed');
      e.currentTarget.setAttribute('aria-expanded', String(!closed));
    });

    // Start Focus & Choose Topic Modals
    document.getElementById('start-focus-btn')?.addEventListener('click', () => {
      setPomoMode('focus');
      openModal('pomo-modal');
    });
    document.getElementById('choose-topic-btn')?.addEventListener('click', () => {
      setupTopicPicker();
      openModal('topic-modal');
    });
    document.getElementById('pomo-close-btn')?.addEventListener('click', () => {
      clearInterval(pomoTimer);
      pomoTimer = null;
      closeModal('pomo-modal');
    });
    document.getElementById('topic-close-btn')?.addEventListener('click', () => closeModal('topic-modal'));
    document.getElementById('pomo-focus-mode')?.addEventListener('click', () => setPomoMode('focus'));
    document.getElementById('pomo-break-mode')?.addEventListener('click', () => setPomoMode('break'));
    document.getElementById('pomo-reset-btn')?.addEventListener('click', () => setPomoMode(pomoMode));

    document.getElementById('pomo-toggle-btn')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (pomoTimer) {
        clearInterval(pomoTimer);
        pomoTimer = null;
        btn.textContent = 'Resume';
      } else {
        btn.textContent = 'Pause';
        pomoTimer = setInterval(() => {
          if (pomoLeft > 0) {
            pomoLeft -= 1;
            updatePomoUI();
          } else {
            clearInterval(pomoTimer);
            pomoTimer = null;
            if (pomoMode === 'focus') {
              state.doneMinutes += 25;
              const idx = getTodayIndex();
              state.week[idx].hours = Number((state.week[idx].hours + 25 / 60).toFixed(1));
              renderFocusRing(false);
              renderWeeklyChart();
              chartEl?.classList.add('is-in');
              saveState();
              showToast('Focus session complete (+25 min)');
              setPomoMode('break');
            } else {
              showToast('Break finished — ready to focus');
              setPomoMode('focus');
            }
          }
        }, 1000);
      }
    });

    // Close modals on backdrop click
    document.querySelectorAll('.db-modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) {
          if (bd.id === 'pomo-modal') {
            clearInterval(pomoTimer);
            pomoTimer = null;
          }
          bd.classList.remove('is-open');
        }
      });
    });

    // Mobile Concave-Notch Dock — Sliding 44px Active Indicator (250ms) & Scroll Auto-Hide
    const dockNav = document.getElementById('mobile-dock-nav');
    const dockList = document.getElementById('dock-list');
    const dockIndicator = document.getElementById('dock-indicator');
    const dockLinks = dockList ? [...dockList.querySelectorAll('.db-dock-link')] : [];

    function moveDockIndicator(targetLink) {
      if (!dockIndicator || !dockNav || !targetLink) return;
      const navRect = dockNav.getBoundingClientRect();
      const linkRect = targetLink.getBoundingClientRect();
      if (!navRect.width || !linkRect.width) return;
      const x = linkRect.left - navRect.left + (linkRect.width - 44) / 2;
      dockIndicator.style.setProperty('--ind-x', `${x.toFixed(1)}px`);
      dockIndicator.classList.add('is-ready');
    }

    const activeDockLink = dockList?.querySelector('.db-dock-link[aria-current="page"]') || dockLinks[0];
    if (activeDockLink) {
      requestAnimationFrame(() => moveDockIndicator(activeDockLink));
      window.addEventListener('resize', () => {
        const cur = dockList?.querySelector('.db-dock-link[aria-current="page"]');
        if (cur) moveDockIndicator(cur);
      }, { passive: true });
    }

    dockLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        if (link.getAttribute('href')?.startsWith('#')) e.preventDefault();
        dockLinks.forEach((l) => l.removeAttribute('aria-current'));
        link.setAttribute('aria-current', 'page');
        moveDockIndicator(link);
      });
    });

    // Mobile Radial AI Quick-Menu (3 buttons: Doubt / Planner / Mental Board)
    const aiBtn = document.getElementById('dock-ai-btn');
    const radialMenu = document.getElementById('radial-menu');
    const radialBackdrop = document.getElementById('radial-backdrop');

    const setRadialOpen = (open) => {
      if (!aiBtn || !radialMenu || !radialBackdrop) return;
      radialMenu.classList.toggle('is-open', open);
      radialBackdrop.classList.toggle('is-open', open);
      aiBtn.setAttribute('aria-expanded', String(open));
      radialMenu.setAttribute('aria-hidden', String(!open));
      if (open && dockNav) dockNav.classList.remove('is-hidden-scroll');
    };

    aiBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closePopovers();
      setRadialOpen(!radialMenu.classList.contains('is-open'));
    });
    radialBackdrop?.addEventListener('click', () => setRadialOpen(false));

    // Scroll auto-hide (hide down, show up, always visible at top & when radial menu open)
    let lastScrollY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        if (!dockNav) return;
        const curY = window.scrollY;
        if (curY < 48 || radialMenu?.classList.contains('is-open')) {
          dockNav.classList.remove('is-hidden-scroll');
        } else if (curY > lastScrollY + 10) {
          dockNav.classList.add('is-hidden-scroll');
        } else if (curY < lastScrollY - 8) {
          dockNav.classList.remove('is-hidden-scroll');
        }
        lastScrollY = curY;
      },
      { passive: true }
    );

    // Close transient layers on outside click or Escape
    document.addEventListener('click', closePopovers);
    notifPop?.addEventListener('click', (e) => e.stopPropagation());
    settingsPop?.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closePopovers();
        setRadialOpen(false);
        closeModal('pomo-modal');
        closeModal('topic-modal');
      }
    });

    // Placeholder page link toast (only for links marked with data-toast)
    document.querySelectorAll('[data-toast]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (el.getAttribute('href') === '#') e.preventDefault();
        showToast(el.dataset.toast);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Init (default to dark mode for Dashboard Home if user hasn't picked one)
     ------------------------------------------------------------------------ */
  window.addEventListener('DOMContentLoaded', () => {
    let savedTheme = null;
    try { savedTheme = localStorage.getItem('nxtlearn_theme'); } catch (_) { }
    const initialTheme = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'dark';
    document.documentElement.setAttribute('data-theme', initialTheme);
    document.body.setAttribute('data-theme', initialTheme);

    renderGreeting();
    renderFocusRing(true);
    renderWeeklyChart();
    renderSubjects();
    renderTodayPlan();
    renderInsight();
    renderMotivationVisual();
    setupEvents();
  });
})();
