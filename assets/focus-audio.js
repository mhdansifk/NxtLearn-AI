/* NxtLearn AI — 15 Science-Backed Focus Sounds & Bottom Sheet Drawer
   - Visible & playable ONLY while Focus timer is actively running (body.is-focusing)
   - Automatically stops on Pause, Stop, Reset, or Break
   - Zero external audio files; works 100% offline via Web Audio API */
(function () {
  const TRACKS = [
    { id: 'gamma',   name: '40 Hz Gamma Beat',  tag: 'Binaural', desc: 'Memory & sharp concentration (use headphones)' },
    { id: 'beta',    name: '14 Hz Beta Alert',  tag: 'Binaural', desc: 'Active problem solving, coding & math' },
    { id: 'alpha',   name: '10 Hz Alpha Flow',  tag: 'Binaural', desc: 'Calm, relaxed focus for reading & revision' },
    { id: 'altheta', name: '8 Hz Alpha-Theta',  tag: 'Binaural', desc: 'Creative thinking & connecting new ideas' },
    { id: 'theta',   name: '6 Hz Theta Study',  tag: 'Binaural', desc: 'Deep memorization & concept absorption' },
    { id: 'delta',   name: '4 Hz Delta Calm',   tag: 'Binaural', desc: 'Ultra-calm low-stress study background' },
    { id: 'brown',   name: 'Brown Noise',       tag: 'Masking',  desc: 'Deep warm rumble that blocks chatter & traffic' },
    { id: 'pink',    name: 'Pink Noise',        tag: 'Steady',   desc: 'Balanced soft static for sustained focus' },
    { id: 'white',   name: 'Soft White Noise',  tag: 'Focus',    desc: 'Crisp gentle noise wall for distraction blocking' },
    { id: 'rain',    name: 'Gentle Rain',       tag: 'Ambient',  desc: 'Soft filtered rain with subtle breeze' },
    { id: 'storm',   name: 'Heavy Rain Shield', tag: 'Ambient',  desc: 'Dense deep rain to mute noisy surroundings' },
    { id: 'ocean',   name: 'Ocean Waves',       tag: 'Nature',   desc: 'Slow rhythmic waves for calm study endurance' },
    { id: 'wind',    name: 'Pine Wind Breeze',  tag: 'Nature',   desc: 'Airy drifting wind through distant trees' },
    { id: 'drone',   name: 'Warm Deep Pad',     tag: 'Harmony',  desc: 'Calm low chord hum for long deep work' },
    { id: 'library', name: 'Quiet Library Hum', tag: 'Space',    desc: 'Warm low room tone like a silent library' },
  ];

  const VOL_KEY = 'nxtlearn_focus_vol';
  const MASTER_BOOST = 2.4; // Higher loudness headroom safely protected by limiter

  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let activeNodes = [];
  let activeId = null;
  let volume = (() => {
    try {
      const v = Number(localStorage.getItem(VOL_KEY));
      return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.8;
    } catch (_) {
      return 0.8;
    }
  })();

  function isFocusing() {
    return document.body.classList.contains('is-focusing');
  }

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-6, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(volume * MASTER_BOOST, ctx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function makeNoiseBuffer(type) {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    if (type === 'white') {
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.45;
      }
    } else if (type === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        data[i] = (last + 0.02 * w) / 1.02;
        last = data[i];
        data[i] *= 3.8;
      }
    } else {
      // Pink noise (Paul Kellet filter)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.14;
        b6 = w * 0.115926;
      }
    }
    return buf;
  }

  function stopCurrent() {
    if (!ctx || !activeNodes.length) {
      activeId = null;
      return;
    }
    const now = ctx.currentTime;
    const old = activeNodes;
    activeNodes = [];
    activeId = null;
    old.forEach((entry) => {
      if (entry.gain) {
        try {
          entry.gain.gain.cancelScheduledValues(now);
          entry.gain.gain.setValueAtTime(entry.gain.gain.value, now);
          entry.gain.gain.linearRampToValueAtTime(0.0001, now + 0.24);
        } catch (_) {}
      }
      if (entry.src) {
        try { entry.src.stop(now + 0.28); } catch (_) {}
      }
    });
  }

  function createBinaural(baseHz, beatHz) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.linearRampToValueAtTime(0.42, ctx.currentTime + 0.38);
    out.connect(masterGain);

    const merger = ctx.createChannelMerger(2);
    merger.connect(out);

    const oscL = ctx.createOscillator();
    oscL.type = 'sine';
    oscL.frequency.value = baseHz;
    const gainL = ctx.createGain();
    gainL.gain.value = 0.78;
    oscL.connect(gainL);
    gainL.connect(merger, 0, 0);

    const oscR = ctx.createOscillator();
    oscR.type = 'sine';
    oscR.frequency.value = baseHz + beatHz;
    const gainR = ctx.createGain();
    gainR.gain.value = 0.78;
    oscR.connect(gainR);
    gainR.connect(merger, 0, 1);

    const pad = ctx.createOscillator();
    pad.type = 'sine';
    pad.frequency.value = baseHz / 2;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.18;
    pad.connect(padGain);
    padGain.connect(out);

    oscL.start();
    oscR.start();
    pad.start();
    activeNodes.push({ src: oscL, gain: out }, { src: oscR }, { src: pad });
  }

  function createNoise(type, filterType, freqHz, Q, level, lfoFreq, lfoDepth) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.38);
    out.connect(masterGain);

    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(type);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freqHz;
    filter.Q.value = Q;

    src.connect(filter);
    filter.connect(out);

    if (lfoFreq && lfoDepth) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = lfoFreq;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = lfoDepth;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      activeNodes.push({ src: lfo });
    }

    src.start();
    activeNodes.push({ src, gain: out });
  }

  function createDrone(freqs, level) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.55);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.connect(out);
    out.connect(masterGain);

    freqs.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.55 : 0.22;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      activeNodes.push({ src: osc, gain: i === 0 ? out : null });
    });
  }

  function playTrack(id) {
    // Only allowed during active Focus session
    if (!isFocusing()) {
      stopCurrent();
      syncUI();
      return;
    }
    ensureCtx();
    if (activeId === id) {
      stopCurrent();
      syncUI();
      return;
    }
    stopCurrent();
    activeId = id;

    switch (id) {
      case 'gamma':   createBinaural(200, 40); break;
      case 'beta':    createBinaural(210, 14); break;
      case 'alpha':   createBinaural(180, 10); break;
      case 'altheta': createBinaural(160, 8);  break;
      case 'theta':   createBinaural(150, 6);  break;
      case 'delta':   createBinaural(120, 4);  break;
      case 'brown':   createNoise('brown', 'lowpass', 480, 0.7, 0.62, 0, 0); break;
      case 'pink':    createNoise('pink',  'lowpass', 1200, 0.7, 0.54, 0, 0); break;
      case 'white':   createNoise('white', 'lowpass', 3000, 0.6, 0.42, 0, 0); break;
      case 'rain':    createNoise('pink',  'lowpass', 1500, 1.0, 0.5, 0.14, 380); break;
      case 'storm':   createNoise('brown', 'lowpass', 950,  0.9, 0.68, 0.11, 280); break;
      case 'ocean':   createNoise('brown', 'lowpass', 620,  1.2, 0.66, 0.09, 320); break;
      case 'wind':    createNoise('pink',  'bandpass', 520, 1.6, 0.62, 0.16, 260); break;
      case 'drone':   createDrone([108, 162, 216, 216.6], 0.34); break;
      case 'library': createNoise('brown', 'lowpass', 240,  0.6, 0.6, 0.07, 45); break;
      default:        stopCurrent(); break;
    }
    syncUI();
  }

  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .hdr-actions { display: inline-flex; align-items: center; gap: 8px; }
      .music-toggle-btn {
        display: none;
        align-items: center; gap: 6px;
        height: 32px; padding: 0 12px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(18, 18, 20, 0.56);
        backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
        color: rgba(255, 255, 255, 0.92);
        font-family: inherit; font-size: 12px; font-weight: 600;
        cursor: pointer; transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
      }
      body.is-focusing .music-toggle-btn {
        display: inline-flex;
      }
      .music-toggle-btn.playing {
        border-color: rgba(181, 252, 48, 0.55);
        background: rgba(181, 252, 48, 0.18);
        color: #B5FC30;
      }
      .music-eq { display: none; align-items: flex-end; gap: 2px; height: 11px; }
      .music-toggle-btn.playing .music-eq { display: inline-flex; }
      .music-toggle-btn.playing .music-ico { display: none; }
      .music-eq span {
        width: 2px; border-radius: 2px; background: #B5FC30;
        animation: eqBounce 0.8s ease-in-out infinite alternate;
      }
      .music-eq span:nth-child(1) { height: 5px; animation-delay: 0s; }
      .music-eq span:nth-child(2) { height: 10px; animation-delay: 0.2s; }
      .music-eq span:nth-child(3) { height: 7px; animation-delay: 0.4s; }
      @keyframes eqBounce { from { transform: scaleY(0.35); } to { transform: scaleY(1); } }

      .music-backdrop {
        position: fixed; inset: 0; z-index: 60;
        background: rgba(0, 0, 0, 0.52);
        backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
        opacity: 0; pointer-events: none; transition: opacity 0.25s ease;
        display: flex; align-items: flex-end; justify-content: center;
      }
      .music-backdrop.open { opacity: 1; pointer-events: auto; }
      .music-sheet {
        width: 100%; max-width: 460px;
        background: rgba(14, 18, 14, 0.94);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-bottom: none;
        border-radius: 26px 26px 0 0;
        padding: 10px 16px max(22px, env(safe-area-inset-bottom, 0px));
        backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
        transform: translateY(100%); transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
        color: #FFFFFF;
        max-height: 78svh; display: flex; flex-direction: column;
      }
      .music-backdrop.open .music-sheet { transform: translateY(0); }
      .music-handle {
        width: 38px; height: 4px; border-radius: 999px;
        background: rgba(255, 255, 255, 0.24); margin: 0 auto 12px;
      }
      .music-head {
        display: flex; align-items: center; justify-content: space-between;
        gap: 10px; margin-bottom: 4px;
      }
      .music-head h2 { font-size: 16.5px; font-weight: 700; letter-spacing: -0.02em; margin: 0; }
      .music-head-btns { display: inline-flex; align-items: center; gap: 6px; }
      .music-mini-btn {
        height: 28px; padding: 0 11px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.08); color: #FFFFFF;
        font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }
      .music-sub { font-size: 11.5px; color: rgba(255, 255, 255, 0.58); margin: 0 0 12px; }
      .music-list {
        display: flex; flex-direction: column; gap: 8px;
        overflow-y: auto; padding-right: 2px;
      }
      .track-row {
        width: 100%; padding: 10px 12px; border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.09);
        background: rgba(255, 255, 255, 0.04);
        color: #FFFFFF; text-align: left; font-family: inherit;
        display: flex; align-items: center; gap: 11px; cursor: pointer;
        transition: border-color 0.2s ease, background 0.2s ease;
      }
      .track-row.active {
        border-color: rgba(181, 252, 48, 0.5);
        background: rgba(181, 252, 48, 0.11);
      }
      .track-play {
        width: 34px; height: 34px; border-radius: 999px; flex-shrink: 0;
        background: rgba(255, 255, 255, 0.1); color: #FFFFFF;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .track-row.active .track-play { background: #B5FC30; color: #0A0A0A; }
      .track-info { flex: 1; min-width: 0; }
      .track-title-row { display: flex; align-items: center; gap: 7px; }
      .track-name { font-size: 13.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .track-tag {
        padding: 2px 7px; border-radius: 999px;
        background: rgba(255, 255, 255, 0.1); color: rgba(255, 255, 255, 0.72);
        font-size: 9.5px; font-weight: 700; letter-spacing: 0.03em; flex-shrink: 0;
      }
      .track-row.active .track-tag { background: rgba(181, 252, 48, 0.2); color: #B5FC30; }
      .track-desc { font-size: 11.5px; color: rgba(255, 255, 255, 0.56); margin-top: 2px; line-height: 1.35; }
      .vol-row {
        display: flex; align-items: center; gap: 10px;
        margin-top: 14px; padding-top: 12px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 11.5px; color: rgba(255, 255, 255, 0.72); font-weight: 600;
      }
      .vol-slider {
        -webkit-appearance: none; appearance: none; flex: 1; height: 5px;
        border-radius: 999px; background: rgba(255, 255, 255, 0.22); outline: none; cursor: pointer;
      }
      .vol-slider::-webkit-slider-thumb {
        -webkit-appearance: none; appearance: none; width: 17px; height: 17px;
        border-radius: 999px; background: #B5FC30; cursor: pointer;
      }
      .vol-slider::-moz-range-thumb {
        width: 17px; height: 17px; border: none;
        border-radius: 999px; background: #B5FC30; cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  let toggleBtn, backdrop, listEl, stopBtn, volValEl;

  function syncUI() {
    if (toggleBtn) toggleBtn.classList.toggle('playing', Boolean(activeId));
    if (stopBtn) stopBtn.style.display = activeId ? 'inline-flex' : 'none';
    if (!listEl) return;
    listEl.querySelectorAll('.track-row').forEach((row) => {
      const isAct = row.dataset.id === activeId;
      row.classList.toggle('active', isAct);
      const iconWrap = row.querySelector('.track-play');
      iconWrap.innerHTML = isAct
        ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.5" height="15" rx="1.4"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.4"/></svg>'
        : '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1.5px;"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>';
    });
  }

  function enforceFocusOnly() {
    if (!isFocusing()) {
      if (activeId) {
        stopCurrent();
        syncUI();
      }
      if (backdrop) backdrop.classList.remove('open');
    }
  }

  function mount() {
    injectStyles();
    const hdr = document.querySelector('.hdr');
    if (!hdr) return;

    const back = hdr.querySelector('.hdr-back');
    const actions = document.createElement('div');
    actions.className = 'hdr-actions';

    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'music-toggle-btn';
    toggleBtn.setAttribute('aria-label', 'Open focus sounds');
    toggleBtn.innerHTML =
      '<svg class="music-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>' +
      '<span class="music-eq" aria-hidden="true"><span></span><span></span><span></span></span>' +
      '<span>Music</span>';

    actions.appendChild(toggleBtn);
    if (back) {
      back.remove();
      actions.appendChild(back);
    }
    hdr.appendChild(actions);

    backdrop = document.createElement('div');
    backdrop.className = 'music-backdrop';
    backdrop.innerHTML =
      '<div class="music-sheet" role="dialog" aria-modal="true" aria-label="Focus Sounds">' +
        '<div class="music-handle"></div>' +
        '<div class="music-head">' +
          '<h2>Science Focus Sounds (15)</h2>' +
          '<div class="music-head-btns">' +
            '<button type="button" id="nxt-audio-stop" class="music-mini-btn" style="display:none;">Stop</button>' +
            '<button type="button" id="nxt-audio-close" class="music-mini-btn">Done</button>' +
          '</div>' +
        '</div>' +
        '<p class="music-sub">Active during Focus sessions only · Automatically stops on Pause or Break.</p>' +
        '<div class="music-list" id="nxt-audio-list"></div>' +
        '<div class="vol-row">' +
          '<span>Volume</span>' +
          '<input type="range" id="nxt-audio-vol" class="vol-slider" min="0" max="100" value="' + Math.round(volume * 100) + '" aria-label="Focus sound volume"/>' +
          '<span id="nxt-audio-vol-val" style="min-width:36px;text-align:right;font-variant-numeric:tabular-nums;">' + Math.round(volume * 100) + '%</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(backdrop);

    listEl = document.getElementById('nxt-audio-list');
    stopBtn = document.getElementById('nxt-audio-stop');
    volValEl = document.getElementById('nxt-audio-vol-val');

    listEl.innerHTML = TRACKS.map((t) =>
      '<button type="button" class="track-row" data-id="' + t.id + '">' +
        '<span class="track-play"></span>' +
        '<div class="track-info">' +
          '<div class="track-title-row"><span class="track-name">' + t.name + '</span><span class="track-tag">' + t.tag + '</span></div>' +
          '<div class="track-desc">' + t.desc + '</div>' +
        '</div>' +
      '</button>'
    ).join('');

    listEl.querySelectorAll('.track-row').forEach((row) => {
      row.addEventListener('click', () => playTrack(row.dataset.id));
    });

    toggleBtn.addEventListener('click', () => {
      if (!isFocusing()) return;
      backdrop.classList.add('open');
    });
    document.getElementById('nxt-audio-close').addEventListener('click', () => backdrop.classList.remove('open'));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('open');
    });
    stopBtn.addEventListener('click', () => {
      stopCurrent();
      syncUI();
    });

    document.getElementById('nxt-audio-vol').addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      volume = pct / 100;
      volValEl.textContent = pct + '%';
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(volume * MASTER_BOOST, ctx.currentTime, 0.04);
      }
      try { localStorage.setItem(VOL_KEY, String(volume)); } catch (_) {}
    });

    // Watch body.is-focusing so music ONLY works during active Focus time
    const obs = new MutationObserver(enforceFocusOnly);
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    syncUI();
    enforceFocusOnly();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
