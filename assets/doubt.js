/* ==========================================================================
   NxtLearn AI — Doubt Chat Controller (Gemini-Inspired UX)
   - Dynamic background states: idle / is-typing / is-thinking
   - First-time-only "How can I help you?" intro (persisted in localStorage)
   - Open-canvas AI replies + frosted glass user bubbles
   - Complete action row: Like, Dislike, Regenerate, Copy, Share
   - Share modal: Copy text, WhatsApp share, Native Web Share API
   - Attachments: PDF / Docs, Photos, Camera, Google Drive picker
   - Zero-dropdown Voice Input (backend STT auto-detect hook ready!)
   ========================================================================== */

(function () {
  'use strict';

  const INTRO_KEY = 'nxt_doubt_intro_seen';
  const CHATS_KEY = 'nxt_doubt_chats_v1';
  const THEME_KEY = 'nxtlearn_theme';
  const API_ENDPOINT = '/api/chat';
  const MAX_MESSAGE_LENGTH = 1000;
  const CHAT_HISTORY_LIMIT = 6;
  const CHAR_WARN_AT = 800;

  /* ------------------------------------------------------------------------
     Read Student Profile (only non-PII study fields leave the browser)
     ------------------------------------------------------------------------ */
  function readProfile() {
    let name = 'Student';
    let subjects = [];
    let hardest = '';
    let course = '';
    let semester = '';
    let ctxLabel = 'Doubt AI · Ready';
    try {
      const ob = JSON.parse(localStorage.getItem('nxtlearn_onboarding') || 'null');
      if (ob && typeof ob === 'object') {
        if (ob.name && ob.name.trim()) name = ob.name.trim().split(/\s+/)[0];
        if (Array.isArray(ob.subjects)) {
          subjects = ob.subjects
            .filter((s) => typeof s === 'string' && s.trim())
            .map((s) => s.trim())
            .slice(0, 15);
        }
        if (typeof ob.hardest === 'string' && ob.hardest.trim()) hardest = ob.hardest.trim();

        if (ob.level === 'school') {
          const cls = typeof ob.cls === 'string' ? ob.cls.trim() : '';
          const stream = typeof ob.stream === 'string' ? ob.stream.trim() : '';
          course = cls ? `Class ${cls}${stream ? ' (' + stream + ')' : ''}` : stream;
          semester = '';
          if (ob.board && cls) ctxLabel = `${ob.board} · Class ${cls}`;
        } else {
          course = typeof ob.course === 'string' ? ob.course.trim() : '';
          semester = typeof ob.sem === 'string' ? ob.sem.trim() : '';
          if (ob.uni && course) {
            ctxLabel = `${ob.uni} · ${course}${semester ? ' ' + semester : ''}`;
          }
        }
      } else {
        const d1 = JSON.parse(localStorage.getItem('nxtlearn_dashboard_v1') || 'null');
        if (d1 && d1.name && d1.name !== 'there') name = d1.name;
      }
    } catch (_) {}
    return { name, subjects, hardest, course, semester, ctxLabel };
  }

  function buildStudentContext() {
    // Strictly send only course, semester, and subjects — never email, phone, password, or name.
    return {
      course: profile.course || '',
      semester: profile.semester || '',
      subjects: Array.isArray(profile.subjects) ? profile.subjects.slice(0, 15) : []
    };
  }

  function buildChatHistory(chat, beforeIndex) {
    if (!chat || !Array.isArray(chat.messages)) return [];
    const slice = typeof beforeIndex === 'number'
      ? chat.messages.slice(0, beforeIndex)
      : chat.messages;
    return slice
      .filter((m) => m && !m.isError && (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string' && m.text.trim())
      .slice(-CHAT_HISTORY_LIMIT)
      .map((m) => ({
        role: m.role === 'ai' ? 'ai' : 'user',
        text: m.text.trim()
      }));
  }

  const profile = readProfile();

  /* ------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------ */
  const root = document.documentElement;
  const introEl = document.getElementById('doubt-intro');
  const sidebar = document.getElementById('dt-sidebar');
  const scrim = document.getElementById('sidebar-scrim');
  const recentListEl = document.getElementById('recent-chats-list');
  const searchWrap = document.getElementById('sb-search-wrap');
  const searchToggleBtn = document.getElementById('sb-search-toggle');
  const searchInput = document.getElementById('chat-search');
  const sortBtn = document.getElementById('sb-sort-btn');
  const allLabelEl = document.getElementById('sb-all-label');
  const settingsBtn = document.getElementById('sb-settings-btn');
  const settingsModal = document.getElementById('settings-modal');
  const settingsThemeBtn = document.getElementById('settings-theme-btn');
  const settingsClearBtn = document.getElementById('settings-clear-btn');
  const topShareBtn = document.getElementById('tb-share-chat');
  const chatScroll = document.getElementById('chat-scroll');
  const welcomeEl = document.getElementById('welcome-state');
  const welcomeHeading = document.getElementById('welcome-heading');
  const messagesEl = document.getElementById('messages-list');
  const composerBox = document.getElementById('composer-box');
  const chatInput = document.getElementById('chat-input');
  const sendBtn = document.getElementById('send-btn');
  const charCountEl = document.getElementById('char-count');
  const attachBtn = document.getElementById('attach-btn');
  const attachMenu = document.getElementById('attach-menu');
  const attachScrim = document.getElementById('attach-scrim');
  const attachHandle = document.getElementById('attach-sheet-handle');
  const attachStrip = document.getElementById('attach-strip');
  const micBtn = document.getElementById('mic-btn');
  const voiceBanner = document.getElementById('voice-banner');
  const voiceStatus = document.getElementById('voice-status');
  const shareModal = document.getElementById('share-modal');
  const sharePreview = document.getElementById('share-preview');
  const shareNativeBtn = document.getElementById('share-native-btn');
  const driveModal = document.getElementById('drive-modal');
  const driveListEl = document.getElementById('drive-files-list');
  const toastEl = document.getElementById('dt-toast');

  const inputPdf = document.getElementById('input-pdf');
  const inputPhoto = document.getElementById('input-photo');
  const inputCamera = document.getElementById('input-camera');

  /* Hydrate personal info */
  document.getElementById('sb-user-name').textContent = profile.name;
  document.getElementById('sb-user-avatar').textContent = (profile.name[0] || 'S').toUpperCase();
  document.getElementById('sb-user-sub').textContent = profile.ctxLabel;
  welcomeHeading.textContent = 'Ready when you are';
  if (profile.hardest) {
    document.getElementById('pc-explain-title').textContent = `Explain ${profile.hardest} simply`;
  }

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2300);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function copyText(text, okMsg = 'Copied to clipboard') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
    } else {
      fallbackCopy(text, okMsg);
    }
  }
  function fallbackCopy(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(okMsg); } catch (_) { showToast('Copy unavailable'); }
    ta.remove();
  }

  /* Sync theme saved from Settings */
  const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch (_) { return 'dark'; } })();
  root.setAttribute('data-theme', savedTheme === 'light' ? 'light' : 'dark');
  function syncThemeLabel() {
    if (!settingsThemeBtn) return;
    const isLight = root.getAttribute('data-theme') === 'light';
    settingsThemeBtn.textContent = isLight ? 'Light' : 'Dark';
  }
  syncThemeLabel();

  /* ------------------------------------------------------------------------
     First-Time-Only Intro ("How can I help you?")
     ------------------------------------------------------------------------ */
  (function runFirstVisitIntro() {
    if (!introEl || !root.classList.contains('doubt-intro-pending')) return;
    let closed = false;
    let autoTimer = null;

    document.getElementById('dt-intro-hi').textContent = `Hi, ${profile.name}`;
    const hEl = document.getElementById('dt-intro-headline');
    hEl.innerHTML = '';
    ['How', 'can', 'I', 'help', 'you?'].forEach((w, idx) => {
      const sp = document.createElement('span');
      sp.className = 'dt-intro-word';
      sp.style.setProperty('--d', `${520 + idx * 120}ms`);
      sp.textContent = w;
      hEl.appendChild(sp);
    });

    function closeIntro() {
      if (closed) return;
      closed = true;
      clearTimeout(autoTimer);
      try { localStorage.setItem(INTRO_KEY, '1'); } catch (_) {}
      introEl.classList.add('is-leaving');
      document.removeEventListener('keydown', onEsc);
      setTimeout(() => {
        root.classList.remove('doubt-intro-pending');
        introEl.remove();
      }, 660);
    }

    function onEsc(e) { if (e.key === 'Escape') closeIntro(); }
    introEl.addEventListener('click', closeIntro);
    document.addEventListener('keydown', onEsc);

    requestAnimationFrame(() => requestAnimationFrame(() => introEl.classList.add('is-playing')));
    autoTimer = setTimeout(closeIntro, 3300);
  })();

  /* ------------------------------------------------------------------------
     Sidebar Open / Close
     ------------------------------------------------------------------------ */
  const isDesktop = () => window.innerWidth >= 1024;
  function openSidebar() {
    if (isDesktop()) sidebar.classList.remove('collapsed');
    else { sidebar.classList.add('open'); scrim.classList.add('open'); }
  }
  function closeSidebar() {
    if (isDesktop()) sidebar.classList.add('collapsed');
    else { sidebar.classList.remove('open'); scrim.classList.remove('open'); }
  }
  document.getElementById('sb-open-btn').addEventListener('click', () => {
    if (isDesktop()) sidebar.classList.toggle('collapsed');
    else openSidebar();
  });
  document.getElementById('sb-close-btn').addEventListener('click', closeSidebar);
  scrim.addEventListener('click', closeSidebar);

  /* Drawer Search Toggle & Sort */
  let sortNewestFirst = true;
  function setSearchOpen(open) {
    if (!searchWrap || !searchToggleBtn) return;
    searchWrap.classList.toggle('hidden', !open);
    searchToggleBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      setTimeout(() => searchInput.focus(), 40);
    } else if (searchInput.value) {
      searchInput.value = '';
      renderRecentChats();
    }
  }
  searchToggleBtn?.addEventListener('click', () => {
    const isOpen = !searchWrap.classList.contains('hidden');
    setSearchOpen(!isOpen);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setSearchOpen(false);
  });
  sortBtn?.addEventListener('click', () => {
    sortNewestFirst = !sortNewestFirst;
    sortBtn.title = sortNewestFirst ? 'Newest first' : 'Oldest first';
    if (allLabelEl) allLabelEl.textContent = sortNewestFirst ? 'All' : 'Oldest';
    renderRecentChats();
    showToast(sortNewestFirst ? 'Sorted: Newest first' : 'Sorted: Oldest first');
  });

  /* Drawer Settings Modal */
  let clearArmed = false;
  let clearArmTimer = null;
  function resetClearConfirm() {
    clearArmed = false;
    clearTimeout(clearArmTimer);
    if (settingsClearBtn) settingsClearBtn.textContent = 'Clear';
  }
  settingsBtn?.addEventListener('click', () => {
    if (!isDesktop()) closeSidebar();
    resetClearConfirm();
    syncThemeLabel();
    settingsModal?.classList.add('open');
  });
  document.getElementById('settings-close-btn')?.addEventListener('click', () => {
    resetClearConfirm();
    settingsModal?.classList.remove('open');
  });
  settingsModal?.addEventListener('click', (e) => {
    if (e.target === settingsModal) {
      resetClearConfirm();
      settingsModal.classList.remove('open');
    }
  });
  settingsThemeBtn?.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
    syncThemeLabel();
  });
  settingsClearBtn?.addEventListener('click', () => {
    if (!clearArmed) {
      clearArmed = true;
      settingsClearBtn.textContent = 'Confirm?';
      clearArmTimer = setTimeout(resetClearConfirm, 3500);
      return;
    }
    chats = [];
    saveChats();
    startNewChat();
    resetClearConfirm();
    settingsModal?.classList.remove('open');
    showToast('Chat history cleared');
  });

  /* More ideas toggle */
  const moreBtn = document.getElementById('more-ideas-btn');
  const moreLbl = document.getElementById('more-ideas-lbl');
  moreBtn.addEventListener('click', () => {
    const isOpen = moreBtn.classList.toggle('open');
    document.querySelectorAll('.dt-extra-prompt').forEach((el) => el.classList.toggle('hidden', !isOpen));
    moreLbl.textContent = isOpen ? 'Fewer ideas' : 'More ideas';
  });

  /* ------------------------------------------------------------------------
     Chat Storage & Recent Chats
     ------------------------------------------------------------------------ */
  function loadChats() {
    try {
      const raw = localStorage.getItem(CHATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    const now = Date.now();
    const subj = profile.hardest || profile.subjects[0] || 'Physics';
    return [
      {
        id: 'seed-1',
        title: `${subj} quick revision`,
        updatedAt: now - 3600 * 1000 * 2,
        messages: [
          { role: 'user', text: `Give me a quick 3-point revision for ${subj}.`, files: [] },
          {
            role: 'ai',
            text: `Here is a crisp exam revision snapshot for **${subj}**:\n\n- **Core Concept:** Start by writing down the key definitions and governing equations.\n- **Most Asked Pattern:** Practice 2 previous-year numerical problems for every major theorem.\n- **Memory Anchor:** Draw one clean labeled diagram per module — diagrams earn easy partial marks.\n\nWant me to generate **3 quick MCQs** on ${subj}?`
          }
        ]
      },
      {
        id: 'seed-2',
        title: 'Evening 2-hour study plan',
        updatedAt: now - 86400 * 1000,
        messages: [
          { role: 'user', text: 'How do I split a 2-hour evening study slot?', files: [] },
          {
            role: 'ai',
            text: `Try the **50 / 10 / 45 / 15** rhythm:\n\n1. **50 min:** Tackle your toughest topic first while focus is highest.\n2. **10 min:** Step away from screens — hydrate & stretch.\n3. **45 min:** Solve 5 practice questions or summarize notes in your own words.\n4. **15 min:** Quick active recall without looking at the book.`
          }
        ]
      }
    ];
  }

  let chats = loadChats();
  let activeChatId = null;
  let pendingFiles = [];
  let isGenerating = false;
  let activeAbortCtrl = null;
  let thinkStepTimer = null;
  let currentShareText = '';

  function saveChats() {
    try { localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, 40))); } catch (_) {}
  }
  function getActiveChat() {
    return chats.find((c) => c.id === activeChatId) || null;
  }

  function renderRecentChats() {
    const q = (searchInput.value || '').trim().toLowerCase();
    const filtered = chats
      .filter((c) => !q || (c.title || '').toLowerCase().includes(q))
      .sort((a, b) => sortNewestFirst
        ? (b.updatedAt || 0) - (a.updatedAt || 0)
        : (a.updatedAt || 0) - (b.updatedAt || 0));

    recentListEl.innerHTML = '';
    if (!filtered.length) {
      recentListEl.innerHTML = `<div class="dt-recent-empty">${q ? 'No matching chats.' : 'Your conversations will appear here.'}</div>`;
      return;
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const msToday = startOfToday.getTime();
    const msYesterday = msToday - 86400000;

    const groups = sortNewestFirst
      ? { Recent: [], Yesterday: [], Earlier: [] }
      : { Earlier: [], Yesterday: [], Recent: [] };
    filtered.forEach((c) => {
      const t = c.updatedAt || 0;
      if (t >= msToday) groups.Recent.push(c);
      else if (t >= msYesterday) groups.Yesterday.push(c);
      else groups.Earlier.push(c);
    });

    Object.entries(groups).forEach(([label, list]) => {
      if (!list.length) return;
      if (label !== 'Recent') {
        const gLbl = document.createElement('div');
        gLbl.className = 'dt-recent-group-lbl';
        gLbl.textContent = label;
        recentListEl.appendChild(gLbl);
      }

      list.forEach((chat) => {
        const row = document.createElement('div');
        row.className = `dt-recent-item ${chat.id === activeChatId ? 'active' : ''}`;
        row.setAttribute('role', 'listitem');
        row.innerHTML = `
          <span class="dt-recent-title">${escapeHtml(chat.title || 'New doubt')}</span>
          <button type="button" class="dt-recent-del" title="Delete chat" aria-label="Delete chat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        `;
        row.addEventListener('click', (e) => {
          if (e.target.closest('.dt-recent-del')) return;
          openChat(chat.id);
          if (!isDesktop()) closeSidebar();
        });
        row.querySelector('.dt-recent-del').addEventListener('click', (e) => {
          e.stopPropagation();
          chats = chats.filter((c) => c.id !== chat.id);
          if (activeChatId === chat.id) startNewChat();
          saveChats();
          renderRecentChats();
          showToast('Chat deleted');
        });
        recentListEl.appendChild(row);
      });
    });
  }
  searchInput.addEventListener('input', renderRecentChats);

  /* ------------------------------------------------------------------------
     Open / New Chat & Top Share Button
     ------------------------------------------------------------------------ */
  function startNewChat() {
    stopGenerating();
    activeChatId = null;
    welcomeEl.classList.remove('hidden');
    messagesEl.classList.add('hidden');
    messagesEl.innerHTML = '';
    topShareBtn.classList.add('hidden');
    renderRecentChats();
    if (!isDesktop()) closeSidebar();
    chatInput.focus();
  }

  function openChat(id) {
    const chat = chats.find((c) => c.id === id);
    if (!chat) return;
    stopGenerating();
    activeChatId = chat.id;
    welcomeEl.classList.add('hidden');
    messagesEl.classList.remove('hidden');
    messagesEl.innerHTML = '';
    chat.messages.forEach((m, idx) => appendMessageDOM(m, idx === chat.messages.length - 1));
    topShareBtn.classList.toggle('hidden', !chat.messages.length);
    scrollToBottom();
    renderRecentChats();
  }

  document.getElementById('new-chat-btn').addEventListener('click', startNewChat);
  document.getElementById('tb-new-chat').addEventListener('click', startNewChat);

  /* Share Modal */
  function openShareModal(text, title = 'Share') {
    currentShareText = text.trim();
    if (!currentShareText) return;
    document.getElementById('share-modal-title').textContent = title;
    sharePreview.textContent = currentShareText.length > 420 ? currentShareText.slice(0, 420) + '…' : currentShareText;
    shareNativeBtn.classList.toggle('hidden', !navigator.share);
    shareModal.classList.add('open');
  }

  topShareBtn.addEventListener('click', () => {
    const chat = getActiveChat();
    if (!chat || !chat.messages.length) return;
    const transcript = chat.messages
      .map((m) => `${m.role === 'user' ? profile.name : 'NxtLearn AI'}: ${m.text || ''}`)
      .join('\n\n');
    openShareModal(`${chat.title}\n\n${transcript}`, 'Share chat');
  });

  document.getElementById('share-copy-btn').addEventListener('click', () => {
    copyText(currentShareText, 'Copied to clipboard');
    shareModal.classList.remove('open');
  });
  document.getElementById('share-wa-btn').addEventListener('click', () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(currentShareText)}`, '_blank', 'noopener');
    shareModal.classList.remove('open');
  });
  shareNativeBtn.addEventListener('click', () => {
    navigator.share?.({ title: 'NxtLearn AI', text: currentShareText }).catch(() => {});
    shareModal.classList.remove('open');
  });
  document.getElementById('share-close-btn').addEventListener('click', () => shareModal.classList.remove('open'));
  shareModal.addEventListener('click', (e) => { if (e.target === shareModal) shareModal.classList.remove('open'); });

  /* ------------------------------------------------------------------------
     Markdown-Lite Formatter (Safe: escapes HTML first, supports code blocks)
     ------------------------------------------------------------------------ */
  function formatRichText(raw) {
    const codeBlocks = [];
    const text = String(raw || '').replace(/\r\n/g, '\n');
    const parts = [];
    const fenceRe = /```([a-zA-Z0-9_+#.-]*)[ \t]*\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match;

    while ((match = fenceRe.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
      }
      parts.push({
        type: 'code',
        lang: (match[1] || '').trim(),
        code: match[2].replace(/\n$/, '')
      });
      lastIndex = fenceRe.lastIndex;
    }
    if (lastIndex < text.length) {
      parts.push({ type: 'text', value: text.slice(lastIndex) });
    }

    const formatInline = (escapedLine) => {
      const inlineCodes = [];
      const cleaned = escapedLine.replace(/\x00/g, '');
      const withTokens = cleaned.replace(/`([^`]+)`/g, (_, code) => {
        const idx = inlineCodes.push(`<code>${code}</code>`) - 1;
        return `\x00IC${idx}\x00`;
      });
      const withBold = withTokens.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      return withBold.replace(/\x00IC(\d+)\x00/g, (_, i) => inlineCodes[Number(i)] || '');
    };

    const formatTextBlock = (chunk) => {
      const lines = escapeHtml(chunk).split('\n');
      let html = '';
      let inUl = false;
      let inOl = false;
      let paraLines = [];

      const flushPara = () => {
        if (paraLines.length) {
          html += `<p>${paraLines.join('<br>')}</p>`;
          paraLines = [];
        }
      };
      const closeLists = () => {
        if (inUl) { html += '</ul>'; inUl = false; }
        if (inOl) { html += '</ol>'; inOl = false; }
      };

      lines.forEach((line) => {
        const trim = line.trim();
        if (!trim) {
          flushPara();
          closeLists();
          return;
        }
        if (trim.startsWith('- ') || trim.startsWith('• ')) {
          flushPara();
          if (inOl) { html += '</ol>'; inOl = false; }
          if (!inUl) { html += '<ul>'; inUl = true; }
          html += `<li>${formatInline(trim.slice(2))}</li>`;
        } else if (/^\d+\.\s+/.test(trim)) {
          flushPara();
          if (inUl) { html += '</ul>'; inUl = false; }
          if (!inOl) { html += '<ol>'; inOl = true; }
          html += `<li>${formatInline(trim.replace(/^\d+\.\s+/, ''))}</li>`;
        } else {
          closeLists();
          paraLines.push(formatInline(trim));
        }
      });

      flushPara();
      closeLists();
      return html;
    };

    const html = parts.map((part) => {
      if (part.type === 'code') {
        const idx = codeBlocks.push(part.code) - 1;
        const langLabel = part.lang ? escapeHtml(part.lang) : 'code';
        return `<div class="dt-code-block"><div class="dt-code-head"><span class="dt-code-lang">${langLabel}</span><button type="button" class="dt-code-copy" data-code-idx="${idx}" aria-label="Copy code">Copy</button></div><pre class="dt-code-pre"><code>${escapeHtml(part.code)}</code></pre></div>`;
      }
      return formatTextBlock(part.value);
    }).join('');

    return { html, codeBlocks };
  }

  /* ------------------------------------------------------------------------
     Append Message DOM (with Gemini-style full action row!)
     ------------------------------------------------------------------------ */
  function appendMessageDOM(msg, isLast) {
    const wrap = document.createElement('div');
    wrap.className = `dt-msg ${msg.role}`;

    const body = document.createElement('div');
    body.className = 'dt-msg-body';

    if (msg.files && msg.files.length) {
      const fRow = document.createElement('div');
      fRow.className = 'dt-msg-files';
      msg.files.forEach((f) => {
        if (f.kind === 'image' && f.dataUrl) {
          const img = document.createElement('img');
          img.src = f.dataUrl;
          img.alt = f.name;
          img.className = 'dt-msg-file-thumb';
          fRow.appendChild(img);
        } else {
          const chip = document.createElement('span');
          chip.className = 'dt-msg-file-chip';
          chip.innerHTML = `<span class="dt-att-badge" style="width:22px;height:22px;font-size:8.5px;">${escapeHtml((f.ext || f.kind || 'FILE').toUpperCase().slice(0, 4))}</span><span>${escapeHtml(f.name)}</span>`;
          fRow.appendChild(chip);
        }
      });
      body.appendChild(fRow);
    }

    if (msg.text) {
      const bubble = document.createElement('div');
      bubble.className = 'dt-bubble';
      if (msg.role === 'ai') {
        const formatted = formatRichText(msg.text);
        bubble.innerHTML = formatted.html;
        bubble.querySelectorAll('.dt-code-copy').forEach((btn) => {
          btn.addEventListener('click', () => {
            const code = formatted.codeBlocks[Number(btn.dataset.codeIdx)] || '';
            copyText(code, 'Copied code');
          });
        });
      } else {
        bubble.innerHTML = `<p>${escapeHtml(msg.text).replace(/\n/g, '<br>')}</p>`;
      }
      body.appendChild(bubble);
    }

    if (msg.role === 'ai' && msg.text) {
      const acts = document.createElement('div');
      acts.className = 'dt-msg-actions';

      const makeAct = (title, svg, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dt-act-btn';
        b.title = title;
        b.setAttribute('aria-label', title);
        b.innerHTML = svg;
        b.addEventListener('click', () => onClick(b));
        return b;
      };

      const retryLast = () => {
        const chat = getActiveChat();
        if (!chat || isGenerating) return;
        let lastUserIdx = -1;
        for (let i = chat.messages.length - 1; i >= 0; i--) {
          if (chat.messages[i].role === 'user') { lastUserIdx = i; break; }
        }
        if (lastUserIdx === -1) return;
        const lastUser = chat.messages[lastUserIdx];
        if (!msg.isError && chat.messages[chat.messages.length - 1] === msg) {
          chat.messages.pop();
          saveChats();
        }
        wrap.remove();
        const history = buildChatHistory(chat, lastUserIdx);
        generateReply(chat, lastUser.text, lastUser.files || [], history);
      };

      if (msg.isError) {
        if (isLast) {
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'dt-retry-btn';
          retryBtn.setAttribute('aria-label', 'Retry message');
          retryBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg><span>Retry</span>';
          retryBtn.addEventListener('click', retryLast);
          acts.appendChild(retryBtn);
        }
        body.appendChild(acts);
      } else {
        const likeBtn = makeAct('Good response', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>', (b) => {
          const on = b.classList.toggle('is-active');
          if (on) dislikeBtn.classList.remove('is-active');
          showToast(on ? 'Thanks for the feedback!' : 'Feedback removed');
        });
        const dislikeBtn = makeAct('Needs work', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>', (b) => {
          const on = b.classList.toggle('is-active');
          if (on) likeBtn.classList.remove('is-active');
          showToast(on ? 'Feedback noted' : 'Feedback removed');
        });
        acts.appendChild(likeBtn);
        acts.appendChild(dislikeBtn);

        if (isLast) {
          acts.appendChild(makeAct('Regenerate', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>', retryLast));
        }

        acts.appendChild(makeAct('Copy answer', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>', () => {
          copyText(msg.text, 'Copied answer');
        }));

        acts.appendChild(makeAct('Share answer', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v14"/></svg>', () => {
          openShareModal(msg.text, 'Share answer');
        }));

        body.appendChild(acts);

        if (isLast) {
          const disc = document.createElement('p');
          disc.className = 'dt-answer-note';
          disc.textContent = 'NxtLearn AI can make mistakes — verify key exam formulas.';
          body.appendChild(disc);
        }
      }
    }

    wrap.appendChild(body);
    messagesEl.appendChild(wrap);
    return wrap;
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      chatScroll.scrollTo({ top: chatScroll.scrollHeight, behavior: 'smooth' });
    });
  }

  /* ------------------------------------------------------------------------
     AI Reply via /api/chat (Gemini Serverless Function)
     ------------------------------------------------------------------------ */
  function updateCharCount() {
    if (!charCountEl) return;
    const len = chatInput.value.length;
    if (len < CHAR_WARN_AT) {
      charCountEl.classList.add('hidden');
      charCountEl.classList.remove('is-limit');
      return;
    }
    charCountEl.textContent = `${len} / ${MAX_MESSAGE_LENGTH}`;
    charCountEl.classList.remove('hidden');
    charCountEl.classList.toggle('is-limit', len >= MAX_MESSAGE_LENGTH);
  }

  function updateSendState() {
    sendBtn.classList.remove('is-stopping');
    sendBtn.querySelector('.i-send').classList.remove('hidden');
    sendBtn.querySelector('.i-stop').classList.add('hidden');
    if (isGenerating) {
      sendBtn.disabled = true;
      sendBtn.setAttribute('aria-busy', 'true');
      sendBtn.setAttribute('aria-label', 'Sending message…');
      return;
    }
    sendBtn.removeAttribute('aria-busy');
    sendBtn.setAttribute('aria-label', 'Send message');
    sendBtn.disabled = !chatInput.value.trim() && pendingFiles.length === 0;
  }

  function stopGenerating() {
    if (!isGenerating) return;
    isGenerating = false;
    clearTimeout(thinkStepTimer);
    if (activeAbortCtrl) {
      const ctrl = activeAbortCtrl;
      activeAbortCtrl = null;
      ctrl.abort();
    }
    document.body.classList.remove('is-thinking');
    document.getElementById('typing-node')?.remove();
    updateSendState();
  }

  function showErrorReply(errorText) {
    appendMessageDOM({ role: 'ai', text: errorText, isError: true }, true);
    scrollToBottom();
  }

  async function generateReply(chat, userText, files, history) {
    if (!userText && files && files.length) {
      showErrorReply('File and image reading is not connected yet. Type or paste your question text here and I will help explain it.');
      return;
    }
    if (files && files.length) {
      showToast('Note: attachments are not read yet — answering your text.');
    }

    isGenerating = true;
    const ctrl = new AbortController();
    activeAbortCtrl = ctrl;
    document.body.classList.remove('is-typing');
    document.body.classList.add('is-thinking');
    updateSendState();

    const typingWrap = document.createElement('div');
    typingWrap.id = 'typing-node';
    typingWrap.className = 'dt-msg ai';
    typingWrap.innerHTML = `
      <div class="dt-thinking-row">
        <span class="dt-spark-loader" aria-hidden="true"><span></span><span></span><span></span></span>
        <span id="thinking-label" class="dt-thinking-txt">Understanding your doubt…</span>
      </div>
    `;
    messagesEl.appendChild(typingWrap);
    scrollToBottom();

    thinkStepTimer = setTimeout(() => {
      const lbl = document.getElementById('thinking-label');
      if (lbl) lbl.textContent = 'Structuring a simple answer…';
    }, 1100);

    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: Array.isArray(history) ? history.slice(-CHAT_HISTORY_LIMIT) : [],
          student: buildStudentContext()
        }),
        signal: ctrl.signal
      });

      const data = await res.json().catch(() => null);
      if (activeAbortCtrl !== ctrl) return;

      if (!res.ok) {
        let errMsg = (data && typeof data.error === 'string' && data.error.trim())
          ? data.error.trim()
          : 'Sorry, something went wrong. Please try again.';
        if (res.status === 429 || (data && data.code === 'RATE_LIMIT')) {
          errMsg = 'The free AI limit has been reached right now. Please wait a minute and try again.';
          showToast('Free limit reached — try again soon');
        } else if (res.status === 404 && !data && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
          errMsg = 'The /api/chat server is not running here. Open http://localhost:3000/doubt.html (node dev-server.js) or run vercel.cmd dev.';
        }
        showErrorReply(errMsg);
        return;
      }

      const replyText = data && typeof data.reply === 'string' ? data.reply.trim() : '';
      if (!replyText) {
        showErrorReply('Sorry, I received an empty reply. Please try asking again.');
        return;
      }

      const reply = { role: 'ai', text: replyText };
      chat.messages.push(reply);
      chat.updatedAt = Date.now();
      saveChats();
      renderRecentChats();
      topShareBtn.classList.remove('hidden');
      typingWrap.remove();
      appendMessageDOM(reply, true);
      scrollToBottom();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (activeAbortCtrl !== ctrl) return;
      showErrorReply('Unable to reach the AI tutor right now. Please check your connection and try again.');
    } finally {
      clearTimeout(thinkStepTimer);
      if (activeAbortCtrl === ctrl) {
        activeAbortCtrl = null;
        isGenerating = false;
        typingWrap.remove();
        document.body.classList.remove('is-thinking');
        updateSendState();
      }
    }
  }

  /* ------------------------------------------------------------------------
     Send Message
     ------------------------------------------------------------------------ */
  function sendMessage(presetText) {
    if (isGenerating) return;
    const text = (typeof presetText === 'string' ? presetText : chatInput.value).trim();
    const files = pendingFiles.map((f) => ({ ...f }));
    if (!text && !files.length) return;
    if (text.length > MAX_MESSAGE_LENGTH) {
      showToast(`Please keep messages under ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }

    let chat = getActiveChat();
    if (!chat) {
      const titleSeed = text || (files[0] ? files[0].name : 'New doubt');
      chat = {
        id: 'c-' + Date.now(),
        title: titleSeed.length > 36 ? titleSeed.slice(0, 35) + '…' : titleSeed,
        updatedAt: Date.now(),
        messages: []
      };
      chats.unshift(chat);
      activeChatId = chat.id;
      welcomeEl.classList.add('hidden');
      messagesEl.classList.remove('hidden');
    }

    const history = buildChatHistory(chat);
    const userMsg = { role: 'user', text, files };
    chat.messages.push(userMsg);
    chat.updatedAt = Date.now();
    saveChats();
    renderRecentChats();

    chatInput.value = '';
    chatInput.style.height = 'auto';
    updateCharCount();
    composerBox.classList.remove('is-typing');
    document.body.classList.remove('is-typing');
    pendingFiles = [];
    renderAttachStrip();
    closeAttachMenu();
    appendMessageDOM(userMsg, false);
    scrollToBottom();

    generateReply(chat, text, files, history);
  }

  sendBtn.addEventListener('click', () => sendMessage());
  chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + 'px';
    const hasTxt = !!chatInput.value.trim();
    composerBox.classList.toggle('is-typing', hasTxt);
    if (!isGenerating) document.body.classList.toggle('is-typing', hasTxt || listening);
    updateCharCount();
    updateSendState();
  });
  chatInput.addEventListener('focus', () => {
    if (!isGenerating) document.body.classList.add('is-typing');
  });
  chatInput.addEventListener('blur', () => {
    if (!chatInput.value.trim() && !listening && !isGenerating) {
      document.body.classList.remove('is-typing');
      composerBox.classList.remove('is-typing');
    }
  });
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  /* Quick Prompt Rows */
  document.querySelectorAll('.dt-prompt-row').forEach((row) => {
    row.addEventListener('click', () => {
      const t = row.dataset.promptType;
      const subj = profile.hardest || profile.subjects[0] || 'Physics';
      if (t === 'explain') sendMessage(`Explain the key concepts of ${subj} simply with an example.`);
      else if (t === 'attach') toggleAttachMenu(true);
      else if (t === 'quiz') sendMessage(`Give me a 3-question practice MCQ quiz on ${subj}.`);
      else if (t === 'derive') sendMessage(`Show me a step-by-step derivation structure for ${subj}.`);
      else if (t === 'plan') sendMessage(`Plan a 2-hour focused study session for ${subj}.`);
    });
  });

  /* ------------------------------------------------------------------------
     Attachments Bottom Sheet (+ Photos, Camera, Files, Drive)
     ------------------------------------------------------------------------ */
  function toggleAttachMenu(forceOpen) {
    const willOpen = typeof forceOpen === 'boolean' ? forceOpen : !attachMenu.classList.contains('open');
    attachMenu.classList.toggle('open', willOpen);
    attachScrim?.classList.toggle('open', willOpen);
    attachBtn.setAttribute('aria-expanded', String(willOpen));
  }
  function closeAttachMenu() { toggleAttachMenu(false); }
  attachBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleAttachMenu(); });
  attachScrim?.addEventListener('click', closeAttachMenu);
  attachHandle?.addEventListener('click', closeAttachMenu);
  attachMenu.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (attachMenu.classList.contains('open')) closeAttachMenu();
      else if (settingsModal?.classList.contains('open')) {
        resetClearConfirm();
        settingsModal.classList.remove('open');
      } else if (!isDesktop() && sidebar.classList.contains('open')) {
        closeSidebar();
      }
    }
  });

  document.querySelectorAll('[data-attach]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.attach;
      closeAttachMenu();
      if (kind === 'pdf') inputPdf.click();
      else if (kind === 'photo') inputPhoto.click();
      else if (kind === 'camera') inputCamera.click();
      else if (kind === 'drive') openDriveModal();
    });
  });

  function formatSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }

  function handleSelectedFiles(fileList) {
    if (!fileList || !fileList.length) return;
    Array.from(fileList).forEach((file) => {
      const isImg = file.type.startsWith('image/');
      const ext = (file.name.split('.').pop() || '').toUpperCase().slice(0, 4) || 'FILE';
      const item = {
        id: 'f-' + Math.random().toString(36).slice(2, 8),
        name: file.name, size: formatSize(file.size),
        kind: isImg ? 'image' : 'doc', ext, dataUrl: null
      };
      if (isImg) {
        const reader = new FileReader();
        reader.onload = () => { item.dataUrl = reader.result; renderAttachStrip(); };
        reader.readAsDataURL(file);
      }
      pendingFiles.push(item);
    });
    renderAttachStrip();
    updateSendState();
    chatInput.focus();
  }
  inputPdf.addEventListener('change', () => { handleSelectedFiles(inputPdf.files); inputPdf.value = ''; });
  inputPhoto.addEventListener('change', () => { handleSelectedFiles(inputPhoto.files); inputPhoto.value = ''; });
  inputCamera.addEventListener('change', () => { handleSelectedFiles(inputCamera.files); inputCamera.value = ''; });

  function renderAttachStrip() {
    attachStrip.innerHTML = '';
    if (!pendingFiles.length) { attachStrip.classList.add('hidden'); return; }
    attachStrip.classList.remove('hidden');
    pendingFiles.forEach((f) => {
      const chip = document.createElement('div');
      chip.className = 'dt-att-chip';
      chip.innerHTML = f.kind === 'image' && f.dataUrl
        ? `<img src="${f.dataUrl}" class="dt-att-thumb" alt="${escapeHtml(f.name)}" />`
        : `<span class="dt-att-badge">${escapeHtml(f.ext || 'FILE')}</span>`;
      chip.innerHTML += `<span class="dt-att-name">${escapeHtml(f.name)}</span>
        <button type="button" class="dt-att-rm" aria-label="Remove attachment">×</button>`;
      chip.querySelector('.dt-att-rm').addEventListener('click', () => {
        pendingFiles = pendingFiles.filter((x) => x.id !== f.id);
        renderAttachStrip();
        updateSendState();
      });
      attachStrip.appendChild(chip);
    });
  }

  /* Google Drive Picker */
  const SAMPLE_DRIVE_FILES = [
    { name: 'KTU_Module3_Summary.pdf', ext: 'PDF', size: '1.8 MB' },
    { name: 'Solved_Previous_Year_Paper.pdf', ext: 'PDF', size: '2.4 MB' },
    { name: 'Formula_Cheat_Sheet.pdf', ext: 'PDF', size: '640 KB' }
  ];
  function openDriveModal() {
    driveListEl.innerHTML = '';
    SAMPLE_DRIVE_FILES.forEach((df) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dt-drive-item';
      b.innerHTML = `<div><strong>${escapeHtml(df.name)}</strong><small>Google Drive · ${df.size}</small></div><span class="dt-att-badge">${df.ext}</span>`;
      b.addEventListener('click', () => {
        pendingFiles.push({ id: 'd-' + Math.random().toString(36).slice(2, 8), name: df.name, size: df.size, kind: 'drive', ext: df.ext });
        renderAttachStrip();
        updateSendState();
        driveModal.classList.remove('open');
        showToast(`Attached ${df.name}`);
      });
      driveListEl.appendChild(b);
    });
    driveModal.classList.add('open');
  }
  document.getElementById('drive-close-btn').addEventListener('click', () => driveModal.classList.remove('open'));
  driveModal.addEventListener('click', (e) => { if (e.target === driveModal) driveModal.classList.remove('open'); });

  /* ------------------------------------------------------------------------
     Voice Input (Zero-dropdown; ready for Whisper/Gemini STT backend)
     ------------------------------------------------------------------------ */
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let listening = false;

  function setListeningUI(on, labelText) {
    listening = on;
    micBtn.classList.toggle('is-listening', on);
    composerBox.classList.toggle('is-listening', on);
    if (!isGenerating) document.body.classList.toggle('is-typing', on || !!chatInput.value.trim());
    voiceBanner.classList.toggle('hidden', !on);
    if (labelText) voiceStatus.textContent = labelText;
  }

  function stopVoice() {
    setListeningUI(false);
    if (recognition) { try { recognition.stop(); } catch (_) {} recognition = null; }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') { try { mediaRecorder.stop(); } catch (_) {} }
  }

  async function startAudioEndpointVoice() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      setListeningUI(true, 'Listening (Auto-detect)…');
      mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size) audioChunks.push(e.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (!audioChunks.length) return;
        const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        showToast('Transcribing audio…');
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'doubt.webm');
          const res = await fetch(window.NXT_STT_ENDPOINT, { method: 'POST', body: fd });
          const data = await res.json();
          if (data && data.text) {
            chatInput.value = (chatInput.value ? chatInput.value.trimEnd() + ' ' : '') + data.text.trim();
            chatInput.dispatchEvent(new Event('input'));
          }
        } catch (_) { showToast('Transcription failed'); }
      };
      mediaRecorder.start();
    } catch (_) { stopVoice(); showToast('Allow microphone permission'); }
  }

  function startVoice() {
    if (listening) { stopVoice(); return; }
    if (window.NXT_STT_ENDPOINT && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
      startAudioEndpointVoice();
      return;
    }
    if (!SpeechRec) { showToast('Voice input is not supported in this browser'); return; }
    try {
      recognition = new SpeechRec();
      recognition.interimResults = true;
      recognition.continuous = true;
      const baseText = chatInput.value ? chatInput.value.trimEnd() + ' ' : '';
      recognition.onstart = () => setListeningUI(true, 'Listening…');
      recognition.onresult = (event) => {
        let interim = '';
        let finalStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalStr += t + ' ';
          else interim += t;
        }
        chatInput.value = (baseText + finalStr + interim).trimStart().slice(0, MAX_MESSAGE_LENGTH);
        chatInput.style.height = 'auto';
        chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + 'px';
        composerBox.classList.toggle('is-typing', !!chatInput.value.trim());
        updateCharCount();
        updateSendState();
      };
      recognition.onerror = (err) => {
        if (err && err.error === 'no-speech') return;
        stopVoice();
        showToast(err && err.error === 'not-allowed' ? 'Allow microphone permission' : 'Could not access microphone');
      };
      recognition.onend = () => stopVoice();
      recognition.start();
    } catch (_) { stopVoice(); showToast('Microphone unavailable'); }
  }

  micBtn.addEventListener('click', startVoice);
  document.getElementById('voice-stop-inline').addEventListener('click', stopVoice);

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  renderRecentChats();
  updateCharCount();
  updateSendState();
})();
