/* NxtLearn AI — Shared Theme & Auth State Sync (persists across all HTML pages) */
(function () {
  const THEME_KEY = 'nxtlearn_theme';
  const AUTH_KEY = 'nxtlearn_auth';

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    document.body.setAttribute('data-theme', t);
    const moon = document.getElementById('icon-moon');
    const sun = document.getElementById('icon-sun');
    if (moon && sun) {
      moon.classList.toggle('hidden', t === 'dark');
      sun.classList.toggle('hidden', t !== 'dark');
    }
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
  }

  function applyAuth(state) {
    document.body.setAttribute('data-auth', state);
    try { localStorage.setItem(AUTH_KEY, state); } catch (_) {}
  }

  // Expose helper for Sign Up / Login / Logout pages
  window.NxtAuth = {
    get: () => { try { return localStorage.getItem(AUTH_KEY) || 'guest'; } catch (_) { return 'guest'; } },
    login: () => applyAuth('in'),
    logout: () => applyAuth('guest'),
  };

  window.addEventListener('DOMContentLoaded', () => {
    const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY) || 'light'; } catch (_) { return 'light'; } })();
    applyTheme(savedTheme);
    applyAuth(window.NxtAuth.get());

    const tgl = document.getElementById('theme-toggle');
    if (tgl) {
      tgl.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') || 'light';
        applyTheme(cur === 'dark' ? 'light' : 'dark');
      });
    }

    document.querySelectorAll('.eye-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById(btn.dataset.eye);
        if (!inp) return;
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Hide' : 'Show';
      });
    });
  });
})();
