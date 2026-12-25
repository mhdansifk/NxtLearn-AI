/* ==========================================================================
   NxtLearn AI — Doubt Chatbot Controller
   - First-time-only "How can I help you?" intro (persisted in localStorage)
   - Recent chats history (persisted, searchable, grouped, deletable)
   - File attachments: PDF / Docs, Photos, Camera, Google Drive picker
   - Live Voice Input (Web Speech API with graceful fallback)
   - Smart formatted local demo replies using student's onboarding subjects
   ========================================================================== */

(function () {
  'use strict';

  const INTRO_KEY = 'nxt_doubt_intro_seen';
  const CHATS_KEY = 'nxt_doubt_chats_v1';
  const THEME_KEY = 'nxtlearn_theme';

  /* ------------------------------------------------------------------------
     Read Student Profile from Onboarding / Dashboard
     ------------------------------------------------------------------------ */
  function readProfile() {
    let name = 'Student';
    let subjects = [];
    let hardest = '';
    let ctxLabel = 'Doubt AI · Ready';
    try {
      const ob = JSON.parse(localStorage.getItem('nxtlearn_onboarding') || 'null');
      if (ob && typeof ob === 'object') {
        if (ob.name && ob.name.trim()) name = ob.name.trim().split(/\s+/)[0];
        if (Array.isArray(ob.subjects)) subjects = ob.subjects;
        if (ob.hardest) hardest = ob.hardest;
        if (ob.level === 'college' && ob.uni && ob.course) {
          ctxLabel = `${ob.uni} · ${ob.course}${ob.sem ? ' ' + ob.sem : ''}`;
        } else if (ob.board && ob.cls) {
          ctxLabel = `${ob.board} · Class ${ob.cls}`;
        }
      } else {
        const d1 = JSON.parse(localStorage.getItem('nxtlearn_dashboard_v1') || 'null');
        if (d1 && d1.name && d1.name !== 'there') name = d1.name;
      }
    } catch (_) {}
    return { name, subjects, hardest, ctxLabel };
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
  const searchInput = document.getElementById('chat-search');
  const topTitleEl = document.getElementById('topbar-chat-title');
  const composerBox = document.getElementById('composer-box');
  const chatScroll = document.getElementById('chat-scroll');
  const welcomeEl = document.getElementById('welcome-state');
  const welcomeHeading = document.getElementById('welcome-heading');
  const messagesEl = document.getElementById('messages-list');
  const chatInput = document.getElementById('chat-input');
  const sendBtn = document.getElementById('send-btn');
  const attachBtn = document.getElementById('attach-btn');
  const attachMenu = document.getElementById('attach-menu');
  const attachStrip = document.getElementById('attach-strip');
  const micBtn = document.getElementById('mic-btn');
  const voiceBanner = document.getElementById('voice-banner');
  const voiceStatus = document.getElementById('voice-status');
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
  welcomeHeading.innerHTML = `Hello, <span class="dt-accent-grad">${escapeHtml(profile.name)}</span>`;
  if (profile.hardest) {
    document.getElementById('pc-explain-title').textContent = `Explain ${profile.hardest}`;
  }

  /* ------------------------------------------------------------------------
     Toast Helper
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

  /* ------------------------------------------------------------------------
     Theme Toggle (Synced across all pages)
     ------------------------------------------------------------------------ */
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    const dark = t === 'dark';
    document.querySelectorAll('.i-moon').forEach((el) => el.classList.toggle('hidden', dark));
    document.querySelectorAll('.i-sun').forEach((el) => el.classList.toggle('hidden', !dark));
    try { localStorage.setItem(THEME_KEY, t); } catch (_) {}
  }
  applyTheme(root.getAttribute('data-theme') || 'dark');
  const flipTheme = () => applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  document.getElementById('tb-theme-btn')?.addEventListener('click', flipTheme);
  document.getElementById('sb-theme-btn')?.addEventListener('click', flipTheme);

  /* ------------------------------------------------------------------------
     First-Time-Only Intro ("How can I help you?")
     Persisted permanently in localStorage so it only ever plays once!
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
     Sidebar Open / Close (Desktop collapse + Mobile drawer)
     ------------------------------------------------------------------------ */
  const isDesktop = () => window.innerWidth >= 1024;
  function openSidebar() {
    if (isDesktop()) {
      sidebar.classList.remove('collapsed');
    } else {
      sidebar.classList.add('open');
      scrim.classList.add('open');
    }
  }
  function closeSidebar() {
    if (isDesktop()) {
      sidebar.classList.add('collapsed');
    } else {
      sidebar.classList.remove('open');
      scrim.classList.remove('open');
    }
  }
  document.getElementById('sb-open-btn').addEventListener('click', () => {
    if (isDesktop()) sidebar.classList.toggle('collapsed');
    else openSidebar();
  });
  document.getElementById('sb-close-btn').addEventListener('click', closeSidebar);
  scrim.addEventListener('click', closeSidebar);

  /* ------------------------------------------------------------------------
     Chat Storage & Seeded Sample History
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
    const subj = profile.hardest || profile.subjects[0] || 'Signals & Systems';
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
        title: 'Time management before exams',
        updatedAt: now - 86400 * 1000 * 1,
        messages: [
          { role: 'user', text: 'How do I split a 2-hour evening study slot?', files: [] },
          {
            role: 'ai',
            text: `Try the **50 / 10 / 45 / 15** rhythm:\n\n1. **50 min:** Tackle your toughest topic first while focus is highest.\n2. **10 min:** Walk away from screens — hydrate & stretch.\n3. **45 min:** Solve 5 practice questions or summarize notes in your own words.\n4. **15 min:** Quick active recall without looking at the textbook.`
          }
        ]
      }
    ];
  }

  let chats = loadChats();
  let activeChatId = null;
  let pendingFiles = []; // { id, name, size, kind: 'image'|'pdf'|'doc'|'drive', dataUrl? }
  let isGenerating = false;
  let genTimer = null;

  function saveChats() {
    try { localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, 40))); } catch (_) {}
  }

  function getActiveChat() {
    return chats.find((c) => c.id === activeChatId) || null;
  }

  /* ------------------------------------------------------------------------
     Render Recent Chats Sidebar (Grouped: Today / Yesterday / Earlier)
     ------------------------------------------------------------------------ */
  function renderRecentChats() {
    const q = (searchInput.value || '').trim().toLowerCase();
    const filtered = chats
      .filter((c) => !q || (c.title || '').toLowerCase().includes(q))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    recentListEl.innerHTML = '';
    if (!filtered.length) {
      recentListEl.innerHTML = `<div class="dt-recent-empty">${q ? 'No matching chats.' : 'Your conversations will appear here.'}</div>`;
      return;
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const msToday = startOfToday.getTime();
    const msYesterday = msToday - 86400000;

    const groups = { Today: [], Yesterday: [], Earlier: [] };
    filtered.forEach((c) => {
      const t = c.updatedAt || 0;
      if (t >= msToday) groups.Today.push(c);
      else if (t >= msYesterday) groups.Yesterday.push(c);
      else groups.Earlier.push(c);
    });

    Object.entries(groups).forEach(([label, list]) => {
      if (!list.length) return;
      const gLbl = document.createElement('div');
      gLbl.className = 'dt-recent-group-lbl';
      gLbl.textContent = label;
      recentListEl.appendChild(gLbl);

      list.forEach((chat) => {
        const row = document.createElement('div');
        row.className = `dt-recent-item ${chat.id === activeChatId ? 'active' : ''}`;
        row.setAttribute('role', 'listitem');
        row.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" style="flex-shrink:0;opacity:.6;"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span class="dt-recent-title">${escapeHtml(chat.title || 'New doubt')}</span>
          <button type="button" class="dt-recent-del" title="Delete chat" aria-label="Delete chat">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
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
     Open / Start New Chat
     ------------------------------------------------------------------------ */
  function startNewChat() {
    stopGenerating();
    activeChatId = null;
    if (topTitleEl) topTitleEl.textContent = 'Doubt AI';
    welcomeEl.classList.remove('hidden');
    messagesEl.classList.add('hidden');
    messagesEl.innerHTML = '';
    renderRecentChats();
    if (!isDesktop()) closeSidebar();
    chatInput.focus();
  }

  function openChat(id) {
    const chat = chats.find((c) => c.id === id);
    if (!chat) return;
    stopGenerating();
    activeChatId = chat.id;
    if (topTitleEl) topTitleEl.textContent = chat.title || 'Doubt AI';
    welcomeEl.classList.add('hidden');
    messagesEl.classList.remove('hidden');
    messagesEl.innerHTML = '';
    chat.messages.forEach((m, idx) => appendMessageDOM(m, idx === chat.messages.length - 1));
    scrollToBottom();
    renderRecentChats();
  }

  document.getElementById('new-chat-btn').addEventListener('click', startNewChat);
  document.getElementById('tb-new-chat').addEventListener('click', startNewChat);

  /* ------------------------------------------------------------------------
     Markdown-Lite Formatter for AI Responses
     ------------------------------------------------------------------------ */
  function formatRichText(raw) {
    const escaped = escapeHtml(raw);
    const lines = escaped.split('\n');
    let html = '';
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    };
    const inlineFmt = (str) => str
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

    lines.forEach((line) => {
      const trim = line.trim();
      if (!trim) { closeLists(); return; }
      if (trim.startsWith('- ') || trim.startsWith('• ')) {
        if (inOl) { html += '</ol>'; inOl = false; }
        if (!inUl) { html += '<ul>'; inUl = true; }
        html += `<li>${inlineFmt(trim.slice(2))}</li>`;
      } else if (/^\d+\.\s+/.test(trim)) {
        if (inUl) { html += '</ul>'; inUl = false; }
        if (!inOl) { html += '<ol>'; inOl = true; }
        html += `<li>${inlineFmt(trim.replace(/^\d+\.\s+/, ''))}</li>`;
      } else {
        closeLists();
        html += `<p>${inlineFmt(trim)}</p>`;
      }
    });
    closeLists();
    return html;
  }

  function appendMessageDOM(msg, isLast) {
    const wrap = document.createElement('div');
    wrap.className = `dt-msg ${msg.role}`;

    if (msg.role === 'ai') {
      const av = document.createElement('div');
      av.className = 'dt-msg-avatar';
      av.innerHTML = `<svg width="20" height="17" viewBox="0 0 64 52" fill="none"><circle cx="14.5" cy="16.5" r="7.2" fill="#B5FC30"/><path d="M5 42.5V36C5 32.134 8.134 29 12 29H17.5C20.538 29 23 26.538 23 23.5V22C23 18.134 26.134 15 30 15H35.5C38.538 15 41 12.538 41 9.5V8.5C41 4.91 43.91 2 47.5 2H52.5C56.09 2 59 4.91 59 8.5V42.5C59 46.642 55.642 50 51.5 50H12.5C8.358 50 5 46.642 5 42.5Z" fill="currentColor"/></svg>`;
      wrap.appendChild(av);
    }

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
      bubble.innerHTML = msg.role === 'ai' ? formatRichText(msg.text) : `<p>${escapeHtml(msg.text).replace(/\n/g, '<br>')}</p>`;
      body.appendChild(bubble);
    }

    if (msg.role === 'ai' && msg.text) {
      const acts = document.createElement('div');
      acts.className = 'dt-msg-actions';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'dt-act-btn';
      copyBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Copy</span>`;
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(msg.text).then(() => showToast('Copied answer')).catch(() => showToast('Copied'));
      });
      acts.appendChild(copyBtn);

      if (isLast) {
        const regenBtn = document.createElement('button');
        regenBtn.type = 'button';
        regenBtn.className = 'dt-act-btn';
        regenBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg><span>Regenerate</span>`;
        regenBtn.addEventListener('click', () => {
          const chat = getActiveChat();
          if (!chat || isGenerating) return;
          const lastUser = [...chat.messages].reverse().find((m) => m.role === 'user');
          if (!lastUser) return;
          chat.messages.pop();
          wrap.remove();
          generateReply(chat, lastUser.text, lastUser.files || []);
        });
        acts.appendChild(regenBtn);
      }
      body.appendChild(acts);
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
     Context-Aware Local Demo Response Builder (Ready for AI API backend!)
     ------------------------------------------------------------------------ */
  function buildReplyText(prompt, files) {
    const p = prompt.toLowerCase();
    const subj = profile.hardest || profile.subjects[0] || 'your subject';

    if (files && files.length) {
      const names = files.map((f) => `**${f.name}**`).join(', ');
      return `Got ${names}! I've indexed your attachment for this session.\n\n- **Quick approach:** Break the problem into **Given → Formula → Step-by-step substitution → Final unit check**.\n- **Exam tip:** Highlight the key equations and draw a neat block diagram if asked for 7+ marks.\n\nTell me which **question number or topic** inside the file you want me to solve first!`;
    }
    if (p.includes('quiz') || p.includes('mcq')) {
      return `Here are **3 quick practice MCQs** for **${subj}**:\n\n1. Which principle forms the foundation of solving typical ${subj} problems?\n   - A) First-principles decomposition  B) Random guessing  C) Skipping units\n2. During revision, what improves recall the fastest?\n   - A) Passive re-reading  B) Active recall & short self-tests  C) Highlighting every line\n3. Before submitting a numerical answer, always double-check:\n   - A) Sign & units  B) Page margin  C) Ink color\n\nReply with your answers (like \`1-A, 2-B, 3-A\`) and I'll score you!`;
    }
    if (p.includes('deriv')) {
      return `Here's a clean **step-by-step derivation template** you can use in exams for **${subj}**:\n\n1. **State Assumptions:** Write 2 crisp lines defining the system and boundary conditions.\n2. **Starting Law:** Begin with the fundamental equation and label every variable.\n3. **Algebraic Steps:** Show each transition clearly on a separate line (markers award step marks!).\n4. **Box the Final Result:** Verify dimensions and mention one special case.\n\nSend me the exact equation or theorem name and I'll write out the full derivation.`;
    }
    if (p.includes('explain') || p.includes('what is') || p.includes('how')) {
      return `Let's break down **"${prompt.slice(0, 72)}"** simply:\n\n- **Core Idea:** Focus on *why* it works before memorizing formulas.\n- **Visual Analogy:** Picture it as input → transformation → output so you can recall it under exam pressure.\n- **Common Trap:** Students often drop boundary conditions or signs — double check those first.\n\nWould you like a **worked numerical example**, **short 5-mark note**, or **3 MCQs** on this?`;
    }
    return `Great question, **${profile.name}**! Here's how I'd approach **"${prompt.slice(0, 80)}"**:\n\n1. Identify the core concept and write down the exact rule or formula.\n2. Connect it to a small worked example so the idea locks in.\n3. Practice 1–2 past exam questions to build speed and confidence.\n\nWant a **shorter exam-ready summary**, a **step-by-step solution**, or **practice MCQs**? *(Live AI API connects in the backend phase.)*`;
  }

  function updateSendState() {
    if (isGenerating) {
      sendBtn.disabled = false;
      sendBtn.querySelector('.i-send').classList.add('hidden');
      sendBtn.querySelector('.i-stop').classList.remove('hidden');
      sendBtn.setAttribute('aria-label', 'Stop generating');
      return;
    }
    sendBtn.querySelector('.i-send').classList.remove('hidden');
    sendBtn.querySelector('.i-stop').classList.add('hidden');
    sendBtn.setAttribute('aria-label', 'Send message');
    sendBtn.disabled = !chatInput.value.trim() && pendingFiles.length === 0;
  }

  function stopGenerating() {
    if (!isGenerating) return;
    isGenerating = false;
    clearTimeout(genTimer);
    document.getElementById('typing-node')?.remove();
    updateSendState();
  }

  function generateReply(chat, userText, files) {
    isGenerating = true;
    updateSendState();

    const typingWrap = document.createElement('div');
    typingWrap.id = 'typing-node';
    typingWrap.className = 'dt-msg ai';
    typingWrap.innerHTML = `
      <div class="dt-msg-avatar">
        <svg width="20" height="17" viewBox="0 0 64 52" fill="none"><circle cx="14.5" cy="16.5" r="7.2" fill="#B5FC30"/><path d="M5 42.5V36C5 32.134 8.134 29 12 29H17.5C20.538 29 23 26.538 23 23.5V22C23 18.134 26.134 15 30 15H35.5C38.538 15 41 12.538 41 9.5V8.5C41 4.91 43.91 2 47.5 2H52.5C56.09 2 59 4.91 59 8.5V42.5C59 46.642 55.642 50 51.5 50H12.5C8.358 50 5 46.642 5 42.5Z" fill="currentColor"/></svg>
      </div>
      <div class="dt-msg-body"><div class="dt-bubble"><div class="dt-typing"><span></span><span></span><span></span></div></div></div>
    `;
    messagesEl.appendChild(typingWrap);
    scrollToBottom();

    genTimer = setTimeout(() => {
      typingWrap.remove();
      const reply = { role: 'ai', text: buildReplyText(userText, files) };
      chat.messages.push(reply);
      chat.updatedAt = Date.now();
      saveChats();
      renderRecentChats();
      isGenerating = false;
      appendMessageDOM(reply, true);
      updateSendState();
      scrollToBottom();
    }, 950);
  }

  /* ------------------------------------------------------------------------
     Send Message
     ------------------------------------------------------------------------ */
  function sendMessage(presetText) {
    if (isGenerating) { stopGenerating(); return; }
    const text = (typeof presetText === 'string' ? presetText : chatInput.value).trim();
    const files = pendingFiles.map((f) => ({ ...f }));
    if (!text && !files.length) return;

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
      if (topTitleEl) topTitleEl.textContent = chat.title;
      welcomeEl.classList.add('hidden');
      messagesEl.classList.remove('hidden');
    }

    const userMsg = { role: 'user', text, files };
    chat.messages.push(userMsg);
    chat.updatedAt = Date.now();
    saveChats();
    renderRecentChats();

    chatInput.value = '';
    chatInput.style.height = 'auto';
    composerBox?.classList.remove('is-typing');
    document.body.classList.remove('is-composer-active');
    pendingFiles = [];
    renderAttachStrip();
    closeAttachMenu();
    appendMessageDOM(userMsg, false);
    scrollToBottom();

    generateReply(chat, text, files);
  }

  sendBtn.addEventListener('click', () => sendMessage());
  let typingPulseTimer = null;
  chatInput.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + 'px';
    const hasTxt = !!chatInput.value.trim();
    composerBox?.classList.toggle('is-typing', hasTxt);
    document.body.classList.toggle('is-composer-active', hasTxt || listening);
    clearTimeout(typingPulseTimer);
    if (!hasTxt && !listening) composerBox?.classList.remove('is-typing');
    updateSendState();
  });
  chatInput.addEventListener('focus', () => {
    document.body.classList.add('is-composer-active');
  });
  chatInput.addEventListener('blur', () => {
    if (!chatInput.value.trim() && !listening) {
      document.body.classList.remove('is-composer-active');
      composerBox?.classList.remove('is-typing');
    }
  });
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  /* Quick Prompt Cards */
  document.querySelectorAll('.dt-prompt-card').forEach((card) => {
    card.addEventListener('click', () => {
      const t = card.dataset.promptType;
      const subj = profile.hardest || profile.subjects[0] || 'Signals & Systems';
      if (t === 'explain') sendMessage(`Explain the key concepts of ${subj} simply with an example.`);
      else if (t === 'attach') { toggleAttachMenu(true); }
      else if (t === 'quiz') sendMessage(`Give me a 3-question practice MCQ quiz on ${subj}.`);
      else if (t === 'derive') sendMessage(`Show me a step-by-step derivation structure for ${subj}.`);
    });
  });

  /* ------------------------------------------------------------------------
     Attachments Menu (+ PDF, Photos, Camera, Google Drive)
     ------------------------------------------------------------------------ */
  function toggleAttachMenu(forceOpen) {
    const willOpen = typeof forceOpen === 'boolean' ? forceOpen : !attachMenu.classList.contains('open');
    attachMenu.classList.toggle('open', willOpen);
    attachBtn.setAttribute('aria-expanded', String(willOpen));
  }
  function closeAttachMenu() { toggleAttachMenu(false); }

  attachBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleAttachMenu(); });
  attachMenu.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', closeAttachMenu);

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
        name: file.name,
        size: formatSize(file.size),
        kind: isImg ? 'image' : 'doc',
        ext,
        dataUrl: null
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

  /* Google Drive Quick Picker Modal */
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
        pendingFiles.push({
          id: 'd-' + Math.random().toString(36).slice(2, 8),
          name: df.name,
          size: df.size,
          kind: 'drive',
          ext: df.ext
        });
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
     Voice Input — Zero-Dropdown Architecture (Auto-Detect Ready!)
     - Plug window.NXT_STT_ENDPOINT (e.g. Whisper / Gemini Audio backend API)
       to record via MediaRecorder and auto-detect ANY language automatically
       (Malayalam, English, Hindi, Arabic, Tamil, etc.) — just like ChatGPT!
     - In local browser-only preview (no backend endpoint yet), uses the
       browser's Web Speech API with the user's device/system locale (no manual
       dropdown clutter).
     ------------------------------------------------------------------------ */
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let listening = false;

  function setListeningUI(on, labelText) {
    listening = on;
    micBtn.classList.toggle('is-listening', on);
    composerBox?.classList.toggle('is-listening', on);
    document.body.classList.toggle('is-composer-active', on || !!chatInput.value.trim());
    voiceBanner.classList.toggle('hidden', !on);
    if (labelText && voiceStatus) voiceStatus.textContent = labelText;
  }

  function stopVoice() {
    setListeningUI(false);
    if (recognition) { try { recognition.stop(); } catch (_) {} recognition = null; }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch (_) {}
    }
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
        } catch (_) {
          showToast('Transcription failed — check STT endpoint');
        }
      };
      mediaRecorder.start();
    } catch (_) {
      stopVoice();
      showToast('Allow microphone permission');
    }
  }

  function startVoice() {
    if (listening) { stopVoice(); return; }

    /* True multi-language auto-detect when AI audio API endpoint is configured */
    if (window.NXT_STT_ENDPOINT && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) {
      startAudioEndpointVoice();
      return;
    }

    /* Browser local preview fallback: zero dropdown, uses OS/browser locale */
    if (!SpeechRec) {
      showToast('Voice input is not supported in this browser');
      return;
    }
    try {
      recognition = new SpeechRec();
      recognition.interimResults = true;
      recognition.continuous = true;
      // Leave lang unset so Chromium uses the user's primary system/browser locale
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
        chatInput.value = (baseText + finalStr + interim).trimStart();
        chatInput.style.height = 'auto';
        chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + 'px';
        composerBox?.classList.toggle('is-typing', !!chatInput.value.trim());
        updateSendState();
      };
      recognition.onerror = (err) => {
        if (err && err.error === 'no-speech') return;
        stopVoice();
        showToast(err && err.error === 'not-allowed' ? 'Allow microphone permission' : 'Could not access microphone');
      };
      recognition.onend = () => stopVoice();
      recognition.start();
    } catch (_) {
      stopVoice();
      showToast('Microphone unavailable');
    }
  }

  micBtn.addEventListener('click', startVoice);
  document.getElementById('voice-stop-inline').addEventListener('click', stopVoice);

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  renderRecentChats();
  updateSendState();
})();
