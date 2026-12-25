/* ==========================================================================
   NxtLearn AI — Cinematic Session Entry Intro Controller
   - Plays once per session (sessionStorage key: "nxt-intro-seen")
   - Replays when user logs in again (logout clears the flag)
   - Tap, click, or press Escape to skip immediately (300ms fade)
   - Disabled automatically under prefers-reduced-motion
   - Guarantees scroll unlock even if anything fails
   ========================================================================== */

(function () {
  'use strict';

  const SEEN_KEY = 'nxt-intro-seen';
  const DATA_KEY = 'nxtlearn_dashboard_v1';
  const root = document.documentElement;
  const overlay = document.getElementById('nxt-intro');

  function unlockScroll() {
    root.classList.remove('intro-lock');
    root.classList.remove('intro-pending');
  }

  // Only run if the <head> pre-paint check enabled intro-pending
  if (!overlay || !root.classList.contains('intro-pending')) {
    unlockScroll();
    return;
  }

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (_) {}
    unlockScroll();
    overlay.remove();
    return;
  }

  let done = false;
  let exitTimer = null;
  let cleanupTimer = null;

  function readUserName() {
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.name === 'string' && parsed.name.trim()) {
          return parsed.name.trim();
        }
      }
    } catch (_) {}
    return 'there';
  }

  function finish(isSkip) {
    if (done) return;
    done = true;
    clearTimeout(exitTimer);
    clearTimeout(cleanupTimer);
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (_) {}

    overlay.classList.add(isSkip ? 'is-skipping' : 'is-leaving');
    document.removeEventListener('keydown', onKey);
    overlay.removeEventListener('click', onSkip);

    const fadeMs = isSkip ? 320 : 520;
    cleanupTimer = setTimeout(() => {
      try {
        unlockScroll();
        overlay.remove();
      } catch (_) {
        unlockScroll();
      }
    }, fadeMs);
  }

  function onSkip() {
    finish(true);
  }

  function onKey(e) {
    if (e.key === 'Escape') finish(true);
  }

  try {
    root.classList.add('intro-lock');

    const hiEl = document.getElementById('nxt-intro-hi');
    if (hiEl) hiEl.textContent = `Hi, ${readUserName()}`;

    const headlineEl = document.getElementById('nxt-intro-headline');
    const words = ['How', 'can', 'I', 'help', 'you', 'today?'];
    if (headlineEl) {
      headlineEl.innerHTML = '';
      words.forEach((word, idx) => {
        const span = document.createElement('span');
        span.className = 'nxt-intro-word';
        span.style.setProperty('--iw-delay', `${500 + idx * 90}ms`);
        span.textContent = word;
        headlineEl.appendChild(span);
      });
    }

    // Start sequence on next frame
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        overlay.classList.add('is-playing');
      });
    });

    // Skip via click, tap, or Escape
    overlay.addEventListener('click', onSkip);
    document.addEventListener('keydown', onKey);

    // Total sequence ~3s: 0.5s delay + ~0.54s stagger + 0.6s last word + ~1s hold
    exitTimer = setTimeout(() => finish(false), 2650);
  } catch (_) {
    unlockScroll();
    overlay.remove();
  }
})();
