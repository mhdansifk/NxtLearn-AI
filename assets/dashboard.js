/* ==========================================================================
   NxtLearn AI — Student Dashboard "Home" Controller (Single Data Object)
   Modules: homeData, dottedGauge, pulseBackgroundGlow, calendarStrip,
            dayPlan, todoFLIP, weekAreaChart, subjectsList, dailyBoost,
            tiltParallax, mobileNotchNav.
   Replace SAMPLE_DATA / localStorage with Supabase fetch when backend is ready.
   Test empty new-student state via: dashboard.html?empty=1
   ========================================================================== */

(function () {
  'use strict';

  const DATA_KEY = 'nxtlearn_home_v2';
  const TODO_KEY = 'nxt_todos';
  const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE_POINTER = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ------------------------------------------------------------------------
     Date Helpers
     ------------------------------------------------------------------------ */
  function toDateKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDays(base, delta) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
    return d;
  }

  function formatShortDate(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function getTimePeriod() {
    const hr = new Date().getHours();
    if (hr >= 5 && hr < 12) return { id: 'morning', greet: 'Good morning', boost: 'Morning boost' };
    if (hr >= 12 && hr < 17) return { id: 'afternoon', greet: 'Good afternoon', boost: 'Afternoon boost' };
    if (hr >= 17 && hr < 22) return { id: 'evening', greet: 'Good evening', boost: 'Evening boost' };
    return { id: 'night', greet: 'Time to rest', boost: 'Late night calm' };
  }

  /* ------------------------------------------------------------------------
     10. SINGLE homeData OBJECT (clearly marked SAMPLE DATA)
     ------------------------------------------------------------------------ */
  const todayBase = new Date();
  const keyToday = toDateKey(todayBase);
  const keyYesterday = toDateKey(addDays(todayBase, -1));
  const keyTomorrow = toDateKey(addDays(todayBase, 1));
  const keyPlus2 = toDateKey(addDays(todayBase, 2));

  const SAMPLE_HOME_DATA = {
    name: 'Arjun',
    streak: 12,
    goalHours: 2,
    studiedHours: 1.3,
    week: [
      { day: 'Mon', hours: 1.6 },
      { day: 'Tue', hours: 2.2 },
      { day: 'Wed', hours: 1.4 },
      { day: 'Thu', hours: 3.2 },
      { day: 'Fri', hours: 2.1 },
      { day: 'Sat', hours: 1.8 },
      { day: 'Sun', hours: 1.3 }
    ],
    subjects: [
      { name: 'Microcontrollers', progress: 86, needsAttention: false },
      { name: 'Analog Circuits', progress: 74, needsAttention: false },
      { name: 'Digital Signal Processing', progress: 65, needsAttention: false },
      { name: 'Control Systems', progress: 58, needsAttention: false },
      { name: 'Signals & Systems', progress: 38, needsAttention: true },
      { name: 'Probability & Random', progress: 62, needsAttention: false },
      { name: 'Electromagnetics', progress: 51, needsAttention: false },
      { name: 'Network Theory', progress: 79, needsAttention: false }
    ],
    dayProgress: {
      [toDateKey(addDays(todayBase, -6))]: 0.9,
      [toDateKey(addDays(todayBase, -5))]: 1.0,
      [toDateKey(addDays(todayBase, -4))]: 0.65,
      [toDateKey(addDays(todayBase, -3))]: 0.85,
      [toDateKey(addDays(todayBase, -2))]: 1.0,
      [keyYesterday]: 0.78
    },
    plan: {
      [keyToday]: [
        { id: 'p1', time: '6:00 PM', subject: 'Signals & Systems', topic: 'Revise Laplace ROC', minutes: 25, done: false },
        { id: 'p2', time: '7:00 PM', subject: 'Microcontrollers', topic: 'Solve 15 8051 MCQs', minutes: 30, done: false },
        { id: 'p3', time: '8:15 PM', subject: 'Analog Circuits', topic: 'Op-Amp short notes', minutes: 20, done: true }
      ],
      [keyTomorrow]: [
        { id: 'p4', time: '5:30 PM', subject: 'Control Systems', topic: 'Bode plot stability', minutes: 35, done: false },
        { id: 'p5', time: '7:00 PM', subject: 'Signals & Systems', topic: 'Fourier transform drill', minutes: 25, done: false }
      ],
      [keyPlus2]: [
        { id: 'p6', time: '6:00 PM', subject: 'Probability & Random', topic: 'Bayes theorem practice', minutes: 30, done: false }
      ]
    },
    nextTask: { title: 'Revise Laplace ROC', minutes: 25 },
    quotes: [
      'Quiet consistency turns hard chapters into habit.',
      'One focused session beats hours of distraction.',
      'Small calm steps build lasting exam confidence.',
      'Clarity comes from practice, not rushing.',
      'Twenty-five focused minutes shift your momentum.',
      'Revise the hard idea while your mind is fresh.',
      'Steady effort always outlasts late-night panic.',
      'Rest well so today’s work actually sticks.'
    ]
  };

  const SAMPLE_TODOS = [
    { id: 'td1', text: 'Summarize Laplace ROC cases', done: false },
    { id: 'td2', text: 'Finish 8051 timer worksheet', done: false },
    { id: 'td3', text: 'Bookmark weak mock MCQs', done: true },
    { id: 'td4', text: 'Upload Analog PDF notes', done: true },
    { id: 'td5', text: 'Plan tomorrow’s revision slot', done: false }
  ];

  const EMPTY_HOME_DATA = {
    name: 'Student',
    streak: 0,
    goalHours: 2,
    studiedHours: 0,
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
    dayProgress: {},
    plan: {},
    nextTask: { title: 'Start your first session', minutes: 25 },
    quotes: SAMPLE_HOME_DATA.quotes
  };

  const isEmptyMode = new URLSearchParams(window.location.search).get('empty') === '1';

  function loadHomeData() {
    if (isEmptyMode) return structuredClone(EMPTY_HOME_DATA);
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.week)) {
          return parsed;
        }
      }
    } catch (_) { }
    return structuredClone(SAMPLE_HOME_DATA);
  }

  function saveHomeData() {
    if (isEmptyMode) return;
    try { localStorage.setItem(DATA_KEY, JSON.stringify(homeData)); } catch (_) { }
  }

  function loadTodos() {
    if (isEmptyMode) return [];
    try {
      const raw = localStorage.getItem(TODO_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) { }
    return structuredClone(SAMPLE_TODOS);
  }

  function saveTodos() {
    if (isEmptyMode) return;
    try { localStorage.setItem(TODO_KEY, JSON.stringify(todos)); } catch (_) { }
  }

  const homeData = loadHomeData();
  let todos = loadTodos();
  let lastKnownDateKey = toDateKey(new Date());
  let selectedDateKey = lastKnownDateKey;
  let burstPlayed = false;

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('db-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2200);
  }

  function countUp(el, target, formatter, duration) {
    if (!el) return;
    if (REDUCED_MOTION) {
      el.textContent = formatter(target);
      return;
    }
    const start = performance.now();
    function step(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatter(target * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function fmtH(val) {
    const rounded = Math.round(val * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
  }

  /* ------------------------------------------------------------------------
     Reusable Background Glow Ripple (pulseBackgroundGlow)
     ------------------------------------------------------------------------ */
  function pulseBackgroundGlow(x, y) {
    if (REDUCED_MOTION) return;
    const layer = document.getElementById('glow-ripple-layer');
    if (!layer) return;
    const ripple = document.createElement('span');
    ripple.className = 'db-bg-ripple';
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    layer.appendChild(ripple);
    setTimeout(() => ripple.remove(), 740);
  }
  window.pulseBackgroundGlow = pulseBackgroundGlow;

  /* ------------------------------------------------------------------------
     1. Greeting Module
     ------------------------------------------------------------------------ */
  function renderGreeting() {
    const period = getTimePeriod();
    const heading = document.getElementById('greet-heading');
    if (heading) {
      const text = `${period.greet}, ${homeData.name}`;
      heading.innerHTML = '';
      text.split(' ').forEach((word, idx) => {
        const span = document.createElement('span');
        span.className = 'db-word';
        span.style.setProperty('--w-delay', `${idx * 90}ms`);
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
      if (homeData.streak > 0) {
        streakText.textContent = `${homeData.streak} days`;
        streakChip.classList.remove('is-hidden');
      } else {
        streakChip.classList.add('is-hidden');
      }
    }

    const motiveEl = document.getElementById('greet-motivation');
    if (motiveEl && homeData.quotes.length) {
      const dayIdx = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
      motiveEl.textContent = homeData.quotes[dayIdx % homeData.quotes.length];
    }
  }

  /* ------------------------------------------------------------------------
     1b. Dotted Semicircle SVG Gauge (48 dots <768px, 64 dots >=768px)
     ------------------------------------------------------------------------ */
  function renderGoalGauge(animate) {
    const svg = document.getElementById('goal-gauge-svg');
    const numEl = document.getElementById('goal-numeral');
    const ofEl = document.getElementById('goal-of');
    const pillBtn = document.getElementById('goal-edit-btn');
    const lineEl = document.getElementById('goal-motivation');
    const studiedEl = document.getElementById('goal-studied');
    const leftEl = document.getElementById('goal-left');
    if (!svg) return;

    const goal = Math.max(0.5, Number(homeData.goalHours) || 2);
    const studied = Math.max(0, Number(homeData.studiedHours) || 0);
    const left = Math.max(0, goal - studied);
    const ratio = Math.min(1, studied / goal);
    const pct = ratio * 100;

    const dotCount = window.innerWidth < 768 ? 48 : 64;
    const cx = 160;
    const cy = 166;
    const r = 132;
    const startDeg = 170; // 200-degree arc spanning 170deg -> 370deg (left bottom to right bottom)
    const sweepDeg = 200;
    const litCount = Math.round(ratio * dotCount);

    svg.setAttribute('aria-label', `Today's study goal: ${fmtH(studied)} of ${fmtH(goal)} hours completed`);
    svg.innerHTML = '';

    let markerX = cx + r * Math.cos((startDeg * Math.PI) / 180);
    let markerY = cy + r * Math.sin((startDeg * Math.PI) / 180);

    for (let i = 0; i < dotCount; i++) {
      const deg = startDeg + (i / (dotCount - 1)) * sweepDeg;
      const rad = (deg * Math.PI) / 180;
      const x = cx + r * Math.cos(rad);
      const y = cy + r * Math.sin(rad);
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      dot.setAttribute('r', window.innerWidth < 768 ? '3.4' : '3');
      dot.setAttribute('class', `db-g-dot ${i < litCount ? 'is-lit' : 'is-dim'}`);
      dot.style.setProperty('--d-delay', `${i * 12}ms`);
      svg.appendChild(dot);

      if (i === Math.max(0, litCount - 1)) {
        markerX = x;
        markerY = y;
      }
    }

    if (litCount > 0) {
      const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      halo.setAttribute('cx', markerX.toFixed(1));
      halo.setAttribute('cy', markerY.toFixed(1));
      halo.setAttribute('r', '14');
      halo.setAttribute('class', 'db-g-marker-halo');
      svg.appendChild(halo);

      const core = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      core.setAttribute('cx', markerX.toFixed(1));
      core.setAttribute('cy', markerY.toFixed(1));
      core.setAttribute('r', '6');
      core.setAttribute('class', 'db-g-marker-core');
      svg.appendChild(core);
    }

    requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.add('is-in')));

    if (animate) {
      countUp(numEl, studied, (v) => fmtH(v), 900);
    } else if (numEl) {
      numEl.textContent = fmtH(studied);
    }

    if (ofEl) ofEl.textContent = `of ${fmtH(goal)} h`;
    if (pillBtn) pillBtn.textContent = `Goal ${fmtH(goal)} h`;
    if (studiedEl) studiedEl.textContent = `${fmtH(studied)} h`;
    if (leftEl) leftEl.textContent = `${fmtH(left)} h`;

    if (lineEl) {
      if (studied >= goal) lineEl.textContent = 'Daily goal complete. Well done.';
      else if (pct >= 75) lineEl.textContent = `${fmtH(left)} h left. Finish strong.`;
      else if (pct >= 25) lineEl.textContent = `${fmtH(left)} h to go. You've got this.`;
      else lineEl.textContent = studied === 0 ? 'Ready when you are.' : 'Great start. Keep your rhythm.';
    }

    const btn = document.getElementById('goal-play-btn');
    if (btn) {
      btn.textContent = studied >= goal ? 'Keep going' : 'Start Focus';
    }

    const burst = document.getElementById('gauge-burst');
    if (studied >= goal && burst && !burstPlayed && !REDUCED_MOTION) {
      burstPlayed = true;
      burst.classList.remove('is-bursting');
      setTimeout(() => burst.classList.add('is-bursting'), animate ? 900 : 120);
    }
  }

  /* ------------------------------------------------------------------------
     3. 14-Day Calendar Week Strip + Auto-Shift on Date Change
     ------------------------------------------------------------------------ */
  function renderCalendarStrip() {
    const strip = document.getElementById('cal-strip');
    if (!strip) return;
    const base = new Date();
    const todayKey = toDateKey(base);
    strip.innerHTML = '';

    const ringCirc = 2 * Math.PI * 21;

    for (let offset = -5; offset <= 8; offset++) {
      const dt = addDays(base, offset);
      const key = toDateKey(dt);
      const isToday = key === todayKey;
      const isSelected = key === selectedDateKey;
      const hasPlan = Array.isArray(homeData.plan[key]) && homeData.plan[key].length > 0;

      let pct = 0;
      if (isToday) {
        pct = Math.min(1, (homeData.studiedHours || 0) / Math.max(0.5, homeData.goalHours || 2));
      } else if (offset < 0) {
        pct = homeData.dayProgress[key] || 0;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `db-cal-day${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(isSelected));
      btn.setAttribute('aria-label', `${formatShortDate(key)}${isToday ? ' (Today)' : ''}`);
      btn.dataset.dateKey = key;
      btn.style.setProperty('--cd-delay', `${(offset + 5) * 35}ms`);

      const trackClass = offset > 0 && hasPlan ? 'db-cal-track is-dotted' : 'db-cal-track';
      const arcSvg =
        pct > 0
          ? `<circle class="db-cal-arc" cx="24" cy="24" r="21" stroke-dasharray="${ringCirc.toFixed(1)}" stroke-dashoffset="${(ringCirc * (1 - pct)).toFixed(1)}" />`
          : '';

      btn.innerHTML =
        `<span class="db-cal-ring-box">` +
        `<svg class="db-cal-ring-svg" viewBox="0 0 48 48" aria-hidden="true">` +
        `<circle class="${trackClass}" cx="24" cy="24" r="21" />${arcSvg}</svg>` +
        `<span class="db-cal-num">${dt.getDate()}</span>` +
        `</span>` +
        `<span class="db-cal-weekday">${dt.toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>` +
        (isToday ? '<span class="db-today-dot" aria-hidden="true"></span>' : '');

      btn.addEventListener('click', () => {
        if (selectedDateKey === key) return;
        selectedDateKey = key;
        strip.querySelectorAll('.db-cal-day').forEach((el) => {
          const active = el.dataset.dateKey === key;
          el.classList.toggle('is-selected', active);
          el.setAttribute('aria-selected', String(active));
        });
        renderDayPlan(true);
      });

      strip.appendChild(btn);
    }

    requestAnimationFrame(() => {
      strip.classList.add('is-in');
      const todayBtn = strip.querySelector('.db-cal-day.is-today');
      if (todayBtn) {
        const scrollLeft = todayBtn.offsetLeft - 72;
        strip.scrollTo({ left: Math.max(0, scrollLeft), behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
      }
    });
  }

  /* ------------------------------------------------------------------------
     3b. Plan for the Day Card
     ------------------------------------------------------------------------ */
  function renderDayPlan(animateSwitch) {
    const heading = document.getElementById('plan-card-heading');
    const list = document.getElementById('day-plan-list');
    if (!list) return;

    if (heading) heading.textContent = formatShortDate(selectedDateKey);

    const draw = () => {
      const items = homeData.plan[selectedDateKey] || [];
      list.innerHTML = '';

      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'db-day-empty';
        empty.innerHTML = '<span>Nothing planned</span>';
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'icon-btn db-card-plus';
        addBtn.setAttribute('aria-label', 'Add topic');
        addBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
        addBtn.addEventListener('click', () => openModal('plan-add-modal'));
        empty.appendChild(addBtn);
        list.appendChild(empty);
        return;
      }

      items.forEach((item) => {
        const row = document.createElement('div');
        row.className = `db-day-row${item.done ? ' is-done' : ''}`;

        const meta = document.createElement('div');
        meta.className = 'db-day-meta';
        meta.innerHTML = `<div class="db-day-topic">${item.topic}</div><div class="db-day-sub">${item.time} · ${item.subject} · ${item.minutes} min</div>`;

        const chk = document.createElement('button');
        chk.type = 'button';
        chk.className = 'icon-btn db-card-plus';
        chk.setAttribute('aria-pressed', String(item.done));
        chk.setAttribute('aria-label', `Mark ${item.topic} done`);
        chk.innerHTML = item.done
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="#b5fc30" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/></svg>';

        chk.addEventListener('click', () => {
          item.done = !item.done;
          if (selectedDateKey === toDateKey(new Date())) {
            const deltaHrs = (item.minutes || 25) / 60;
            homeData.studiedHours = Math.max(0, Math.round((homeData.studiedHours + (item.done ? deltaHrs : -deltaHrs)) * 10) / 10);
            renderGoalGauge(false);
            renderCalendarStrip();
          }
          saveHomeData();
          renderDayPlan(false);
        });

        row.appendChild(meta);
        row.appendChild(chk);
        list.appendChild(row);
      });
    };

    if (animateSwitch && !REDUCED_MOTION) {
      list.classList.add('is-switching');
      setTimeout(() => {
        draw();
        list.classList.remove('is-switching');
      }, 170);
    } else {
      draw();
    }
  }

  /* ------------------------------------------------------------------------
     4. To-do Card with Stroke Tick + FLIP Move-to-Bottom Animation
     ------------------------------------------------------------------------ */
  function renderTodos(withFlip) {
    const list = document.getElementById('todo-list');
    const counter = document.getElementById('todo-counter');
    const doneNote = document.getElementById('todo-all-done');
    if (!list) return;

    const firstRects = new Map();
    if (withFlip && !REDUCED_MOTION) {
      list.querySelectorAll('.db-todo-item').forEach((el) => {
        firstRects.set(el.dataset.id, el.getBoundingClientRect());
      });
    }

    const doneCount = todos.filter((t) => t.done).length;
    if (counter) counter.textContent = `${doneCount}/${todos.length}`;
    if (doneNote) {
      doneNote.classList.toggle('is-hidden', !(todos.length > 0 && doneCount === todos.length));
    }

    list.innerHTML = '';
    if (!todos.length) {
      const empty = document.createElement('p');
      empty.className = 'db-day-empty';
      empty.textContent = 'Add your first to-do';
      list.appendChild(empty);
      return;
    }

    todos.forEach((item) => {
      const row = document.createElement('div');
      row.className = `db-todo-item${item.done ? ' is-done' : ''}`;
      row.dataset.id = item.id;

      const label = document.createElement('label');
      label.className = 'db-todo-check-lbl';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.className = 'db-todo-check-input';
      input.checked = item.done;
      input.setAttribute('aria-label', item.text);

      const circle = document.createElement('span');
      circle.className = 'db-todo-circle';
      circle.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path class="db-todo-tick" d="M5 13l4 4L19 7"/></svg>';
      label.appendChild(input);
      label.appendChild(circle);

      const text = document.createElement('span');
      text.className = 'db-todo-text';
      text.textContent = item.text;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'db-todo-del';
      del.setAttribute('aria-label', `Delete ${item.text}`);
      del.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>';

      input.addEventListener('change', () => {
        item.done = input.checked;
        row.classList.toggle('is-done', item.done);
        saveTodos();
        const curDone = todos.filter((t) => t.done).length;
        if (counter) counter.textContent = `${curDone}/${todos.length}`;
        if (doneNote) doneNote.classList.toggle('is-hidden', !(todos.length > 0 && curDone === todos.length));

        setTimeout(() => {
          todos = [...todos.filter((t) => !t.done), ...todos.filter((t) => t.done)];
          saveTodos();
          renderTodos(true);
        }, 600);
      });

      del.addEventListener('click', () => {
        todos = todos.filter((t) => t.id !== item.id);
        saveTodos();
        renderTodos(true);
      });

      row.appendChild(label);
      row.appendChild(text);
      row.appendChild(del);
      list.appendChild(row);
    });

    // FLIP invert & play
    if (withFlip && !REDUCED_MOTION && firstRects.size > 0) {
      list.querySelectorAll('.db-todo-item').forEach((el) => {
        const first = firstRects.get(el.dataset.id);
        if (!first) return;
        const last = el.getBoundingClientRect();
        const dy = first.top - last.top;
        if (Math.abs(dy) < 1) return;
        el.style.transform = `translateY(${dy}px)`;
        el.style.transition = 'none';
        requestAnimationFrame(() => {
          el.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
          el.style.transform = 'translateY(0)';
        });
      });
    }
  }

  /* ------------------------------------------------------------------------
     5. This Week Smooth Monotone Cubic Area/Line SVG Graph
     ------------------------------------------------------------------------ */
  function buildMonotonePath(pts) {
    if (pts.length < 2) return '';
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const mx = (p0.x + p1.x) / 2;
      d += ` C ${mx.toFixed(1)} ${p0.y.toFixed(1)}, ${mx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  }

  function renderWeekGraph() {
    const svg = document.getElementById('week-graph-svg');
    const totalEl = document.getElementById('week-total');
    const tip = document.getElementById('week-tooltip');
    if (!svg) return;

    const total = homeData.week.reduce((sum, d) => sum + d.hours, 0);
    if (totalEl) totalEl.textContent = `${fmtH(total)} h`;

    const w = 420;
    const h = 180;
    const padL = 22;
    const padR = 22;
    const padT = 22;
    const padB = 34;
    const innerW = w - padL - padR;
    const innerH = h - padT - padB;
    const maxVal = Math.max(1, ...homeData.week.map((d) => d.hours));

    const pts = homeData.week.map((entry, i) => ({
      x: padL + (i / (homeData.week.length - 1)) * innerW,
      y: padT + innerH - (entry.hours / maxVal) * innerH,
      day: entry.day,
      hours: entry.hours
    }));

    const lineD = buildMonotonePath(pts);
    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

    const todayJs = new Date().getDay();
    const todayIdx = todayJs === 0 ? 6 : todayJs - 1;

    svg.innerHTML =
      `<defs><linearGradient id="wkAreaGrad" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0%" stop-color="#b5fc30" stop-opacity="0.3"/>` +
      `<stop offset="100%" stop-color="#b5fc30" stop-opacity="0"/></linearGradient></defs>` +
      `<line class="db-graph-guide" x1="${padL}" y1="${padT}" x2="${w - padR}" y2="${padT}" />` +
      `<line class="db-graph-guide" x1="${padL}" y1="${padT + innerH / 2}" x2="${w - padR}" y2="${padT + innerH / 2}" />` +
      `<line class="db-graph-guide" x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}" />` +
      `<path class="db-graph-area" d="${areaD}" fill="url(#wkAreaGrad)" />` +
      `<path id="wk-line-path" class="db-graph-line" d="${lineD}" />`;

    const linePath = svg.querySelector('#wk-line-path');
    if (linePath && typeof linePath.getTotalLength === 'function') {
      const len = Math.ceil(linePath.getTotalLength());
      linePath.style.setProperty('--line-len', String(len));
    }

    pts.forEach((p, idx) => {
      if (idx === todayIdx) {
        const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        halo.setAttribute('cx', p.x.toFixed(1));
        halo.setAttribute('cy', p.y.toFixed(1));
        halo.setAttribute('r', '12');
        halo.setAttribute('class', 'db-graph-dot-halo');
        svg.appendChild(halo);
      }

      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', p.x.toFixed(1));
      dot.setAttribute('cy', p.y.toFixed(1));
      dot.setAttribute('r', idx === todayIdx ? '5.5' : '4');
      dot.setAttribute('class', 'db-graph-dot');
      dot.setAttribute('tabindex', '0');
      dot.setAttribute('aria-label', `${p.day}: ${fmtH(p.hours)} hours`);

      const showTip = (e) => {
        e.stopPropagation();
        if (!tip) return;
        tip.textContent = `${p.day} · ${fmtH(p.hours)} h`;
        tip.classList.add('is-show');
      };
      dot.addEventListener('mouseenter', showTip);
      dot.addEventListener('focus', showTip);
      dot.addEventListener('click', showTip);
      svg.appendChild(dot);

      const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      lbl.setAttribute('x', p.x.toFixed(1));
      lbl.setAttribute('y', String(h - 8));
      lbl.setAttribute('class', 'db-graph-day');
      lbl.textContent = p.day;
      svg.appendChild(lbl);

      const valLbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      valLbl.setAttribute('x', p.x.toFixed(1));
      valLbl.setAttribute('y', String(Math.max(12, p.y - 10)));
      valLbl.setAttribute('class', 'db-graph-day');
      valLbl.textContent = fmtH(p.hours);
      svg.appendChild(valLbl);
    });

    document.addEventListener('click', () => tip?.classList.remove('is-show'));
  }

  /* ------------------------------------------------------------------------
     6. ALL Subjects List (6px glowing bar + fade mask when > 7)
     ------------------------------------------------------------------------ */
  function renderSubjects() {
    const list = document.getElementById('subjects-list');
    const countEl = document.getElementById('subjects-count');
    const scrollWrap = document.getElementById('subjects-scroll');
    if (!list) return;

    if (countEl) countEl.textContent = `${homeData.subjects.length} total`;
    if (scrollWrap) scrollWrap.classList.toggle('has-fade', homeData.subjects.length > 7);

    list.innerHTML = '';
    if (!homeData.subjects.length) {
      const empty = document.createElement('p');
      empty.className = 'db-day-empty';
      empty.textContent = 'Subjects appear once you start studying.';
      list.appendChild(empty);
      return;
    }

    homeData.subjects.forEach((subj, idx) => {
      const a = document.createElement('a');
      a.href = '#';
      a.className = 'db-subj-link';
      a.innerHTML =
        `<div class="db-subj-head">` +
        `<span class="db-subj-name">${subj.needsAttention ? '<span class="db-subj-dot" aria-label="Needs attention"></span>' : ''}${subj.name}</span>` +
        `<span class="db-subj-pct">${subj.progress}%</span></div>` +
        `<div class="db-subj-track"><div class="db-subj-fill" style="--sb-scale:${(subj.progress / 100).toFixed(2)}; --sb-delay:${idx * 55}ms"></div></div>`;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        showToast(`${subj.name}: ${subj.progress}%`);
      });
      list.appendChild(a);
    });
  }

  /* ------------------------------------------------------------------------
     7. Daily Boost Panel
     ------------------------------------------------------------------------ */
  function renderDailyBoost() {
    const period = getTimePeriod();
    const tag = document.getElementById('boost-time-lbl');
    const quote = document.getElementById('boost-quote');
    const nextTitle = document.getElementById('boost-next-title');

    if (tag) tag.textContent = period.boost;
    if (quote && homeData.quotes.length) {
      const idx = (new Date().getDate() + 2) % homeData.quotes.length;
      quote.textContent = homeData.quotes[idx];
    }
    if (nextTitle) {
      nextTitle.textContent = `${homeData.nextTask.title} · ${homeData.nextTask.minutes} min`;
    }
  }

  /* ------------------------------------------------------------------------
     Modals & Pomodoro
     ------------------------------------------------------------------------ */
  let pomoMode = 'focus';
  let pomoTotal = 1500;
  let pomoLeft = 1500;
  let pomoTimer = null;
  const POMO_CIRC = 2 * Math.PI * 82;

  function openModal(id) {
    document.getElementById(id)?.classList.add('is-open');
  }
  function closeModal(id) {
    document.getElementById(id)?.classList.remove('is-open');
  }

  function updatePomoUI() {
    const timeEl = document.getElementById('pomo-time');
    const ringEl = document.getElementById('pomo-ring-progress');
    const topicEl = document.getElementById('pomo-topic-label');
    if (timeEl) {
      const m = String(Math.floor(pomoLeft / 60)).padStart(2, '0');
      const s = String(pomoLeft % 60).padStart(2, '0');
      timeEl.textContent = `${m}:${s}`;
    }
    if (ringEl) {
      ringEl.setAttribute('stroke-dasharray', String(POMO_CIRC));
      ringEl.setAttribute('stroke-dashoffset', String(POMO_CIRC * (1 - pomoLeft / pomoTotal)));
    }
    if (topicEl) topicEl.textContent = homeData.nextTask.title;
  }

  function setPomoMode(mode) {
    clearInterval(pomoTimer);
    pomoTimer = null;
    pomoMode = mode;
    pomoTotal = mode === 'focus' ? 1500 : 300;
    pomoLeft = pomoTotal;
    document.getElementById('pomo-focus-mode')?.classList.toggle('is-active', mode === 'focus');
    document.getElementById('pomo-break-mode')?.classList.toggle('is-active', mode === 'break');
    const tBtn = document.getElementById('pomo-toggle-btn');
    if (tBtn) tBtn.textContent = 'Start';
    updatePomoUI();
  }

  /* ------------------------------------------------------------------------
     Event Wiring, Tilt, Parallax, Tab Pause & Mobile Concave Nav
     ------------------------------------------------------------------------ */
  function setupEvents() {
    // Open animation sequence
    requestAnimationFrame(() => {
      document.querySelectorAll('.db-card-enter').forEach((el) => el.classList.add('is-in'));
    });

    // Scroll reveals (blur-dissolve, graph draw, subject bars)
    const graphWrap = document.getElementById('week-graph-wrap');
    const subjList = document.getElementById('subjects-list');
    const blurEls = [...document.querySelectorAll('.reveal-blur')];
    blurEls.forEach((el, i) => el.style.setProperty('--rb-delay', `${Math.min(i, 4) * 60}ms`));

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
        { threshold: 0.14 }
      );
      if (graphWrap) obs.observe(graphWrap);
      if (subjList) obs.observe(subjList);
      blurEls.forEach((el) => obs.observe(el));
    } else {
      graphWrap?.classList.add('is-in');
      subjList?.classList.add('is-in');
      blurEls.forEach((el) => el.classList.add('is-in'));
    }

    // Quick-action ripple + 300ms delayed navigation
    document.querySelectorAll('.db-quick-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const rect = btn.getBoundingClientRect();
        const x = e.clientX || rect.left + rect.width / 2;
        const y = e.clientY || rect.top + rect.height / 2;
        pulseBackgroundGlow(x, y);

        const href = btn.getAttribute('href');
        if (!href || href === '#') {
          e.preventDefault();
          if (btn.dataset.toast) showToast(btn.dataset.toast);
          return;
        }
        e.preventDefault();
        setTimeout(() => { window.location.href = href; }, 300);
      });
    });

    // Goal edit modal
    document.getElementById('goal-edit-btn')?.addEventListener('click', () => {
      document.querySelectorAll('.db-goal-preset').forEach((b) => {
        b.classList.toggle('is-active', Number(b.dataset.goal) === Number(homeData.goalHours));
      });
      openModal('goal-modal');
    });
    document.getElementById('goal-close-btn')?.addEventListener('click', () => closeModal('goal-modal'));
    document.querySelectorAll('.db-goal-preset').forEach((b) => {
      b.addEventListener('click', () => {
        homeData.goalHours = Number(b.dataset.goal);
        burstPlayed = false;
        saveHomeData();
        renderGoalGauge(false);
        renderCalendarStrip();
        closeModal('goal-modal');
        showToast(`Goal set to ${homeData.goalHours} h`);
      });
    });

    // Play / Focus Pomodoro modal
    const openFocus = () => { setPomoMode('focus'); openModal('pomo-modal'); };
    // document.getElementById('goal-play-btn')?.addEventListener('click', openFocus);
    document.getElementById('boost-go-btn')?.addEventListener('click', openFocus);
    document.getElementById('pomo-close-btn')?.addEventListener('click', () => { clearInterval(pomoTimer); pomoTimer = null; closeModal('pomo-modal'); });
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
              homeData.studiedHours = Math.round((homeData.studiedHours + 25 / 60) * 10) / 10;
              saveHomeData();
              renderGoalGauge(false);
              renderCalendarStrip();
              showToast('Focus complete (+25 min)');
              setPomoMode('break');
            } else {
              showToast('Break complete');
              setPomoMode('focus');
            }
          }
        }, 1000);
      }
    });

    // Calendar arrows & mouse drag-to-scroll
    const calStrip = document.getElementById('cal-strip');
    document.getElementById('cal-prev-btn')?.addEventListener('click', () => calStrip?.scrollBy({ left: -220, behavior: 'smooth' }));
    document.getElementById('cal-next-btn')?.addEventListener('click', () => calStrip?.scrollBy({ left: 220, behavior: 'smooth' }));
    if (calStrip) {
      let down = false;
      let startX = 0;
      let startScroll = 0;
      calStrip.addEventListener('mousedown', (e) => { down = true; startX = e.pageX; startScroll = calStrip.scrollLeft; calStrip.classList.add('is-dragging'); });
      window.addEventListener('mouseup', () => { down = false; calStrip.classList.remove('is-dragging'); });
      calStrip.addEventListener('mousemove', (e) => { if (!down) return; e.preventDefault(); calStrip.scrollLeft = startScroll - (e.pageX - startX); });
    }

    // Add plan topic modal
    document.getElementById('plan-add-btn')?.addEventListener('click', () => openModal('plan-add-modal'));
    document.getElementById('plan-add-close')?.addEventListener('click', () => closeModal('plan-add-modal'));
    document.getElementById('plan-add-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const topic = document.getElementById('plan-topic-input').value.trim();
      const subject = document.getElementById('plan-subject-input').value.trim();
      const time = document.getElementById('plan-time-input').value.trim() || '6:00 PM';
      const minutes = Number(document.getElementById('plan-mins-input').value) || 30;
      if (!topic || !subject) return;
      if (!Array.isArray(homeData.plan[selectedDateKey])) homeData.plan[selectedDateKey] = [];
      homeData.plan[selectedDateKey].push({ id: `p${Date.now()}`, time, subject, topic, minutes, done: false });
      saveHomeData();
      renderCalendarStrip();
      renderDayPlan(false);
      e.target.reset();
      closeModal('plan-add-modal');
    });

    // Inline To-do input toggle & submit (scrollIntoView for mobile keyboard)
    const todoAddBtn = document.getElementById('todo-add-btn');
    const todoForm = document.getElementById('todo-input-form');
    const todoInput = document.getElementById('todo-input');
    todoAddBtn?.addEventListener('click', () => {
      const open = todoForm.classList.toggle('is-open');
      todoAddBtn.setAttribute('aria-expanded', String(open));
      todoForm.setAttribute('aria-hidden', String(!open));
      if (open && todoInput) {
        todoInput.focus();
        setTimeout(() => todoInput.scrollIntoView({ behavior: 'smooth', block: 'center' }), 180);
      }
    });
    todoInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        todoForm.classList.remove('is-open');
        todoAddBtn?.setAttribute('aria-expanded', 'false');
      }
    });
    todoForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = (todoInput?.value || '').trim();
      if (!text) return;
      todos.unshift({ id: `td${Date.now()}`, text, done: false });
      saveTodos();
      renderTodos(true);
      todoInput.value = '';
      todoForm.classList.remove('is-open');
      todoAddBtn?.setAttribute('aria-expanded', 'false');
    });

    // Popovers & Sidebar
    const notifPop = document.getElementById('notif-popover');
    const settingsPop = document.getElementById('settings-popover');
    const closePopovers = () => { notifPop?.classList.remove('is-open'); settingsPop?.classList.remove('is-open'); };
    document.getElementById('notif-btn')?.addEventListener('click', (e) => { e.stopPropagation(); settingsPop?.classList.remove('is-open'); notifPop?.classList.toggle('is-open'); });
    document.getElementById('settings-notif-btn')?.addEventListener('click', (e) => { e.stopPropagation(); settingsPop?.classList.remove('is-open'); notifPop?.classList.add('is-open'); });
    const toggleSettings = (e) => { e.stopPropagation(); notifPop?.classList.remove('is-open'); settingsPop?.classList.toggle('is-open'); };
    document.getElementById('settings-btn')?.addEventListener('click', toggleSettings);
    document.getElementById('sb-settings-btn')?.addEventListener('click', toggleSettings);
    document.getElementById('mark-read-btn')?.addEventListener('click', () => { document.getElementById('bell-dot')?.classList.add('is-hidden'); closePopovers(); showToast('All read'); });

    const themeBtn = document.getElementById('settings-theme-btn');
    const topThemeBtn = document.getElementById('theme-toggle-btn');
    const moonIco = document.getElementById('tb-icon-moon');
    const sunIco = document.getElementById('tb-icon-sun');
    const syncThemeLbl = () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      if (themeBtn) themeBtn.textContent = cur === 'dark' ? 'Switch to Light' : 'Switch to Dark';
      if (moonIco && sunIco) {
        moonIco.classList.toggle('is-hidden', cur === 'dark');
        sunIco.classList.toggle('is-hidden', cur !== 'dark');
      }
    };
    const flipTheme = () => {
      const next = (document.documentElement.getAttribute('data-theme') || 'dark') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      document.body.setAttribute('data-theme', next);
      try { localStorage.setItem('nxtlearn_theme', next); } catch (_) { }
      syncThemeLbl();
    };
    themeBtn?.addEventListener('click', flipTheme);
    topThemeBtn?.addEventListener('click', flipTheme);
    syncThemeLbl();

    const doLogout = () => {
      try {
        localStorage.setItem('nxtlearn_auth', 'guest');
        sessionStorage.removeItem('nxt-intro-seen');
      } catch (_) { }
      window.location.href = 'index.html';
    };
    document.getElementById('logout-btn')?.addEventListener('click', doLogout);
    document.getElementById('sb-logout-btn')?.addEventListener('click', doLogout);
    document.getElementById('sb-ai-btn')?.addEventListener('click', (e) => {
      const sub = document.getElementById('sb-ai-subnav');
      const closed = sub?.classList.toggle('is-closed');
      e.currentTarget.setAttribute('aria-expanded', String(!closed));
    });

    // Mobile & Tablet Concave-Notch Bottom Nav (< 1024px)
    const dockNav = document.getElementById('mobile-dock-nav');
    const dockList = document.getElementById('dock-list');
    const dockInd = document.getElementById('dock-indicator');
    const dockLinks = dockList ? [...dockList.querySelectorAll('.db-dock-link')] : [];

    function moveInd(target) {
      if (!dockInd || !dockNav || !target) return;
      const nr = dockNav.getBoundingClientRect();
      const lr = target.getBoundingClientRect();
      if (!nr.width) return;
      dockInd.style.setProperty('--ind-x', `${(lr.left - nr.left + (lr.width - 44) / 2).toFixed(1)}px`);
      dockInd.classList.add('is-ready');
    }
    const activeLink = dockList?.querySelector('[aria-current="page"]') || dockLinks[0];
    if (activeLink) requestAnimationFrame(() => moveInd(activeLink));
    dockLinks.forEach((l) => {
      l.addEventListener('click', (e) => {
        if (l.getAttribute('href') === '#settings-popover') { e.preventDefault(); toggleSettings(e); }
        dockLinks.forEach((x) => x.removeAttribute('aria-current'));
        l.setAttribute('aria-current', 'page');
        moveInd(l);
      });
    });

    // Radial AI quick-menu
    const aiBtn = document.getElementById('dock-ai-btn');
    const radMenu = document.getElementById('radial-menu');
    const radBg = document.getElementById('radial-backdrop');
    const setRadial = (open) => {
      radMenu?.classList.toggle('is-open', open);
      radBg?.classList.toggle('is-open', open);
      aiBtn?.setAttribute('aria-expanded', String(open));
      radMenu?.setAttribute('aria-hidden', String(!open));
      if (open) dockNav?.classList.remove('is-hidden-scroll');
    };
    aiBtn?.addEventListener('click', (e) => { e.stopPropagation(); closePopovers(); setRadial(!radMenu?.classList.contains('is-open')); });
    radBg?.addEventListener('click', () => setRadial(false));

    // Scroll hide/show bottom nav
    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
      if (!dockNav) return;
      const y = window.scrollY;
      if (y < 48 || radMenu?.classList.contains('is-open')) dockNav.classList.remove('is-hidden-scroll');
      else if (y > lastY + 10) dockNav.classList.add('is-hidden-scroll');
      else if (y < lastY - 8) dockNav.classList.remove('is-hidden-scroll');
      lastY = y;
    }, { passive: true });

    // Desktop 3D tilt on glass cards + subtle background parallax (pointer: fine only)
    if (FINE_POINTER && !REDUCED_MOTION) {
      document.querySelectorAll('.db-tilt').forEach((card) => {
        card.addEventListener('mousemove', (e) => {
          const r = card.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          card.style.setProperty('--rx', `${((0.5 - py) * 4).toFixed(2)}deg`);
          card.style.setProperty('--ry', `${((px - 0.5) * 4).toFixed(2)}deg`);
          card.style.setProperty('--hx', `${(px * 100).toFixed(1)}%`);
          card.style.setProperty('--hy', `${(py * 100).toFixed(1)}%`);
        });
        card.addEventListener('mouseleave', () => {
          card.style.setProperty('--rx', '0deg');
          card.style.setProperty('--ry', '0deg');
        });
      });

      const depthLayers = [...document.querySelectorAll('[data-depth]')];
      window.addEventListener('mousemove', (e) => {
        const cx = e.clientX / window.innerWidth - 0.5;
        const cy = e.clientY / window.innerHeight - 0.5;
        depthLayers.forEach((el) => {
          const d = Number(el.dataset.depth) * 1200;
          el.style.setProperty('--px', `${(cx * d).toFixed(1)}px`);
          el.style.setProperty('--py', `${(cy * d).toFixed(1)}px`);
        });
      }, { passive: true });
    }

    // Re-render gauge dot count smoothly across 768px threshold & sync dock indicator
    let lastIsMobile = window.innerWidth < 768;
    window.addEventListener('resize', () => {
      const isMobile = window.innerWidth < 768;
      if (isMobile !== lastIsMobile) {
        lastIsMobile = isMobile;
        renderGoalGauge(false);
      }
      const cur = dockList?.querySelector('[aria-current="page"]');
      if (cur) moveInd(cur);
    }, { passive: true });

    // Pause background animations when tab hidden + auto-shift calendar on new day
    document.addEventListener('visibilitychange', () => {
      document.body.classList.toggle('is-tab-hidden', document.hidden);
      if (!document.hidden) {
        const nowKey = toDateKey(new Date());
        if (nowKey !== lastKnownDateKey) {
          lastKnownDateKey = nowKey;
          selectedDateKey = nowKey;
          renderGreeting();
          renderCalendarStrip();
          renderDayPlan(true);
        }
      }
    });

    // Global closes
    document.addEventListener('click', closePopovers);
    notifPop?.addEventListener('click', (e) => e.stopPropagation());
    settingsPop?.addEventListener('click', (e) => e.stopPropagation());
    document.querySelectorAll('.db-modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) {
          if (bd.id === 'pomo-modal') { clearInterval(pomoTimer); pomoTimer = null; }
          bd.classList.remove('is-open');
        }
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closePopovers();
        setRadial(false);
        closeModal('goal-modal');
        closeModal('pomo-modal');
        closeModal('plan-add-modal');
      }
    });
    document.querySelectorAll('[data-toast]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (el.getAttribute('href') === '#') e.preventDefault();
        showToast(el.dataset.toast);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  window.addEventListener('DOMContentLoaded', () => {
    let savedTheme = null;
    try { savedTheme = localStorage.getItem('nxtlearn_theme'); } catch (_) { }
    const initialTheme = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'dark';
    document.documentElement.setAttribute('data-theme', initialTheme);
    document.body.setAttribute('data-theme', initialTheme);

    renderGreeting();
    renderGoalGauge(true);
    renderCalendarStrip();
    renderDayPlan(false);
    renderTodos(false);
    renderWeekGraph();
    renderSubjects();
    renderDailyBoost();
    setupEvents();

    // Sync top-bar moon/sun icon to initial theme
    const mI = document.getElementById('tb-icon-moon');
    const sI = document.getElementById('tb-icon-sun');
    if (mI && sI) {
      mI.classList.toggle('is-hidden', initialTheme === 'dark');
      sI.classList.toggle('is-hidden', initialTheme !== 'dark');
    }
  });
})();
