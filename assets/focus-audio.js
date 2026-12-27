/* NxtLearn AI — Focus Music Drawer (Default Science Sounds + Optional Spotify Embed)
   - Shared by pomodoro.html & infinity.html
   - Source choice ("Default music" | "Spotify") & selection persisted in localStorage
   - Uses ONLY the official Spotify Embed iframe & iFrame API (no Web API, login, client ID or secret)
   - Default music & Spotify never play together
   - Timer keeps running and the Spotify player never reloads on timer ticks */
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

  /* Verified via Spotify oEmbed (HTTP 200) */
  const SPOTIFY_PRESETS = [
    { type: 'playlist', id: '37i9dQZF1DWZeKCadgRdKQ', label: 'Deep Focus' },
    { type: 'playlist', id: '37i9dQZF1DWWQRwui0ExPn', label: 'lofi beats' },
    { type: 'playlist', id: '37i9dQZF1DX9sIqqvKsjG8', label: 'Instrumental Study' },
  ];

  const VOL_KEY = 'nxtlearn_focus_vol';
  const SOURCE_KEY = 'nxtlearn_music_source';
  const SPOTIFY_ITEM_KEY = 'nxtlearn_spotify_item';
  const SPOTIFY_CUSTOM_KEY = 'nxtlearn_spotify_custom_url';
  const SPOTIFY_API_SRC = 'https://open.spotify.com/embed/iframe-api/v1';
  const MASTER_BOOST = 2.4;

  /* ------------------------------------------------------------------------
     Safe Storage & Spotify URL Validation Helpers
     ------------------------------------------------------------------------ */
  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }
  function writeStorage(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  }

  function parseSpotifyUrl(raw) {
    if (typeof raw !== 'string') return null;
    let trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^open\.spotify\.com\//i.test(trimmed)) {
      trimmed = 'https://' + trimmed;
    }
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_) {
      return null;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.hostname.toLowerCase() !== 'open.spotify.com') return null;
    if (parsed.username || parsed.password || parsed.port) return null;

    // Allow optional locale prefix such as /intl-en/playlist/<id>
    const match = parsed.pathname.match(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|album|track)\/([A-Za-z0-9]{15,30})\/?$/i);
    if (!match) return null;

    const type = match[1].toLowerCase();
    const id = match[2];
    return {
      type,
      id,
      uri: `spotify:${type}:${id}`,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
    };
  }

  function loadInitialSpotifyItem() {
    try {
      const saved = JSON.parse(readStorage(SPOTIFY_ITEM_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        const check = parseSpotifyUrl(`https://open.spotify.com/${saved.type}/${saved.id}`);
        if (check) {
          return {
            type: check.type,
            id: check.id,
            label: typeof saved.label === 'string' && saved.label.trim() ? saved.label.trim().slice(0, 60) : 'Custom Spotify',
          };
        }
      }
    } catch (_) {}
    return { ...SPOTIFY_PRESETS[0] };
  }

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let activeNodes = [];
  let activeId = null;
  let wasFocusing = false;
  let source = readStorage(SOURCE_KEY) === 'spotify' ? 'spotify' : 'default';
  let spotifyItem = loadInitialSpotifyItem();
  let customUrlVal = readStorage(SPOTIFY_CUSTOM_KEY) || '';
  let volume = (() => {
    const v = Number(readStorage(VOL_KEY));
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.8;
  })();

  /* Spotify Embed / iFrame API State */
  let spotifyApi = null;
  let spotifyApiRequested = false;
  let spotifyApiFailed = false;
  let spotifyApiWaiters = [];
  let spotifyApiTimer = null;
  let spotifyController = null;
  let mountedSpotifyKey = null;
  let spotifyFrameWrap = null;
  let spotifyFallbackActive = false;

  function isFocusing() {
    return document.body.classList.contains('is-focusing');
  }

  /* ------------------------------------------------------------------------
     Default Offline Web Audio Engine
     ------------------------------------------------------------------------ */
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

  function stopCurrent(immediate) {
    if (!ctx || !activeNodes.length) {
      activeId = null;
      return;
    }
    const now = ctx.currentTime;
    const fadeSec = immediate ? 0.04 : 0.24;
    const stopSec = immediate ? 0.06 : 0.28;
    const old = activeNodes;
    activeNodes = [];
    activeId = null;
    old.forEach((entry) => {
      if (entry.gain) {
        try {
          entry.gain.gain.cancelScheduledValues(now);
          entry.gain.gain.setValueAtTime(entry.gain.gain.value, now);
          entry.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        } catch (_) {}
      }
      if (entry.src) {
        try { entry.src.stop(now + stopSec); } catch (_) {}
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
    // Never allow default Web Audio while Spotify is selected or outside Focus mode
    if (source !== 'default') return;
    if (!isFocusing()) {
      stopCurrent();
      showDefaultHint('Start the Focus timer first to play default science sounds.');
      syncUI();
      return;
    }
    showDefaultHint('');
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

  /* ------------------------------------------------------------------------
     Spotify Embed Controller (official iFrame API + direct iframe fallback)
     ------------------------------------------------------------------------ */
  function flushSpotifyWaiters(apiObj) {
    clearTimeout(spotifyApiTimer);
    const waiters = spotifyApiWaiters;
    spotifyApiWaiters = [];
    waiters.forEach((fn) => fn(apiObj));
  }

  function loadSpotifyApi(cb) {
    if (spotifyApi) { cb(spotifyApi); return; }
    if (spotifyApiFailed) { cb(null); return; }
    spotifyApiWaiters.push(cb);
    if (spotifyApiRequested) return;
    spotifyApiRequested = true;

    const prevReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (IFrameAPI) => {
      if (typeof prevReady === 'function') {
        try { prevReady(IFrameAPI); } catch (_) {}
      }
      spotifyApi = IFrameAPI;
      flushSpotifyWaiters(IFrameAPI);
    };

    const script = document.createElement('script');
    script.src = SPOTIFY_API_SRC;
    script.async = true;
    script.onerror = () => {
      spotifyApiFailed = true;
      flushSpotifyWaiters(null);
    };
    document.head.appendChild(script);

    // Fallback to plain embed iframe if API script is blocked or slow
    spotifyApiTimer = setTimeout(() => {
      if (!spotifyApi) {
        spotifyApiFailed = true;
        flushSpotifyWaiters(null);
      }
    }, 2800);
  }

  function spotifyEmbedHeight(type) {
    return type === 'track' ? 152 : 352;
  }

  function renderPlainIframe(info, height) {
    if (!spotifyFrameWrap) return;
    spotifyFrameWrap.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.className = 'sp-embed-iframe';
    iframe.title = 'Spotify Player';
    iframe.src = info.embedUrl;
    iframe.width = '100%';
    iframe.height = String(height);
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('allow', 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
    iframe.setAttribute('loading', 'lazy');
    spotifyFrameWrap.appendChild(iframe);
    spotifyFallbackActive = true;
    mountedSpotifyKey = info.uri;
  }

  function ensureSpotifyLoaded(forceItem) {
    if (source !== 'spotify' || !spotifyFrameWrap) return;
    const item = forceItem || spotifyItem;
    const info = parseSpotifyUrl(`https://open.spotify.com/${item.type}/${item.id}`);
    if (!info) return;

    const height = spotifyEmbedHeight(info.type);
    spotifyFrameWrap.style.height = height + 'px';

    // Never reload the same item (especially never on timer ticks!)
    if (mountedSpotifyKey === info.uri) return;

    // If controller already exists, switch URI cleanly via official API
    if (spotifyController) {
      try {
        spotifyController.loadUri(info.uri);
        mountedSpotifyKey = info.uri;
        return;
      } catch (_) {}
    }

    // If plain fallback iframe is already active and user chose a new item, swap src explicitly
    if (spotifyFallbackActive) {
      renderPlainIframe(info, height);
      return;
    }

    const requestUri = info.uri;
    spotifyFrameWrap.innerHTML = '<div class="sp-loading">Loading Spotify player…</div>';

    loadSpotifyApi((IFrameAPI) => {
      // Bail if user switched back to Default music or chose another item while loading
      if (source !== 'spotify') return;
      const latestInfo = parseSpotifyUrl(`https://open.spotify.com/${spotifyItem.type}/${spotifyItem.id}`);
      if (!latestInfo || latestInfo.uri !== requestUri) return;

      if (!IFrameAPI) {
        renderPlainIframe(latestInfo, spotifyEmbedHeight(latestInfo.type));
        return;
      }

      spotifyFrameWrap.innerHTML = '';
      const mountTarget = document.createElement('div');
      spotifyFrameWrap.appendChild(mountTarget);

      try {
        IFrameAPI.createController(
          mountTarget,
          { width: '100%', height: spotifyEmbedHeight(latestInfo.type), uri: latestInfo.uri },
          (EmbedController) => {
            if (source !== 'spotify') {
              try { EmbedController.pause(); } catch (_) {}
              return;
            }
            spotifyController = EmbedController;
            mountedSpotifyKey = latestInfo.uri;
            // Ensure default music is stopped if user hits play inside Spotify
            if (typeof EmbedController.addListener === 'function') {
              EmbedController.addListener('playback_update', (e) => {
                if (e && e.data && e.data.isPaused === false && activeId) {
                  stopCurrent(true);
                  syncUI();
                }
              });
            }
          }
        );
      } catch (_) {
        renderPlainIframe(latestInfo, spotifyEmbedHeight(latestInfo.type));
      }
    });
  }

  function pauseSpotify() {
    if (spotifyController) {
      try { spotifyController.pause(); } catch (_) {}
    }
  }

  function unloadSpotify() {
    pauseSpotify();
    spotifyController = null;
    spotifyFallbackActive = false;
    mountedSpotifyKey = null;
    if (spotifyFrameWrap) {
      spotifyFrameWrap.innerHTML = '';
      spotifyFrameWrap.style.height = 'auto';
    }
  }

  function setSource(next) {
    const clean = next === 'spotify' ? 'spotify' : 'default';
    if (source === clean) {
      if (clean === 'spotify') ensureSpotifyLoaded();
      syncUI();
      return;
    }
    source = clean;
    writeStorage(SOURCE_KEY, source);

    if (source === 'spotify') {
      // Stop default music immediately — never play together
      stopCurrent(true);
      showDefaultHint('');
      ensureSpotifyLoaded();
    } else {
      // Pause and unmount Spotify so audio definitely stops even without iFrame API
      unloadSpotify();
    }
    syncUI();
  }

  function selectSpotifyItem(item, customUrl) {
    const info = parseSpotifyUrl(`https://open.spotify.com/${item.type}/${item.id}`);
    if (!info) return;
    spotifyItem = { type: info.type, id: info.id, label: item.label || 'Custom Spotify' };
    writeStorage(SPOTIFY_ITEM_KEY, JSON.stringify(spotifyItem));
    if (typeof customUrl === 'string') {
      customUrlVal = customUrl;
      writeStorage(SPOTIFY_CUSTOM_KEY, customUrlVal);
    }
    stopCurrent(true);
    if (source === 'spotify') {
      ensureSpotifyLoaded(spotifyItem);
    }
    syncUI();
  }

  /* ------------------------------------------------------------------------
     Styles (Matches existing NxtLearn dark + #B5FC30 glass sheet)
     ------------------------------------------------------------------------ */
  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .hdr-actions { display: inline-flex; align-items: center; gap: 8px; }
      .music-toggle-btn {
        display: inline-flex;
        align-items: center; gap: 6px;
        height: 32px; padding: 0 12px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(18, 18, 20, 0.56);
        backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
        color: rgba(255, 255, 255, 0.92);
        font-family: inherit; font-size: 12px; font-weight: 600;
        white-space: nowrap; flex-shrink: 0;
        cursor: pointer; transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
      }
      .hdr-actions .hdr-back { white-space: nowrap; flex-shrink: 0; }
      .music-toggle-btn.playing,
      .music-toggle-btn.is-spotify {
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
        background: rgba(14, 18, 14, 0.96);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-bottom: none;
        border-radius: 26px 26px 0 0;
        padding: 10px 16px max(22px, env(safe-area-inset-bottom, 0px));
        backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
        transform: translateY(100%); transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
        color: #FFFFFF;
        max-height: 84svh; display: flex; flex-direction: column;
      }
      .music-backdrop.open .music-sheet { transform: translateY(0); }
      .music-handle {
        width: 38px; height: 4px; border-radius: 999px;
        background: rgba(255, 255, 255, 0.24); margin: 0 auto 12px; flex-shrink: 0;
      }
      .music-head {
        display: flex; align-items: center; justify-content: space-between;
        gap: 10px; margin-bottom: 10px; flex-shrink: 0;
      }
      .music-head h2 { font-size: 16.5px; font-weight: 700; letter-spacing: -0.02em; margin: 0; }
      .music-head-btns { display: inline-flex; align-items: center; gap: 6px; }
      .music-mini-btn {
        height: 28px; padding: 0 11px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(255, 255, 255, 0.08); color: #FFFFFF;
        font-family: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer;
      }

      /* Segmented switch: Default music | Spotify */
      .music-source-seg {
        display: grid; grid-template-columns: 1fr 1fr; gap: 4px;
        padding: 4px; border-radius: 999px; margin-bottom: 10px; flex-shrink: 0;
        background: rgba(255, 255, 255, 0.07);
        border: 1px solid rgba(255, 255, 255, 0.11);
      }
      .music-src-btn {
        height: 32px; border-radius: 999px; border: none;
        background: transparent; color: rgba(255, 255, 255, 0.72);
        font-family: inherit; font-size: 12px; font-weight: 600;
        cursor: pointer; transition: background 0.2s ease, color 0.2s ease;
      }
      .music-src-btn.active {
        background: #B5FC30; color: #0A0A0A; font-weight: 700;
      }

      .music-pane {
        display: flex; flex-direction: column; min-height: 0; flex: 1;
      }
      .music-pane.hidden { display: none; }

      .music-sub { font-size: 11.5px; color: rgba(255, 255, 255, 0.58); margin: 0 0 10px; line-height: 1.4; flex-shrink: 0; }
      .music-hint {
        margin: 0 0 10px; padding: 8px 11px; border-radius: 12px;
        background: rgba(181, 252, 48, 0.12); border: 1px solid rgba(181, 252, 48, 0.3);
        color: #B5FC30; font-size: 11.5px; font-weight: 600; line-height: 1.35; flex-shrink: 0;
      }
      .music-hint.hidden { display: none; }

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
        margin-top: 12px; padding-top: 12px; flex-shrink: 0;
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

      /* Spotify Pane */
      .sp-scroll {
        overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 2px;
      }
      .sp-presets {
        display: flex; flex-wrap: wrap; gap: 7px;
      }
      .sp-preset-btn {
        height: 32px; padding: 0 12px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.06);
        color: rgba(255, 255, 255, 0.88);
        font-family: inherit; font-size: 12px; font-weight: 600;
        cursor: pointer; transition: border-color 0.18s ease, background 0.18s ease, color 0.18s ease;
      }
      .sp-preset-btn:hover { background: rgba(255, 255, 255, 0.11); }
      .sp-preset-btn.active {
        border-color: rgba(181, 252, 48, 0.65);
        background: rgba(181, 252, 48, 0.18);
        color: #B5FC30;
      }
      .sp-form {
        display: flex; gap: 7px; align-items: center;
      }
      .sp-input {
        flex: 1; min-width: 0; height: 38px; padding: 0 12px;
        border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.06); color: #FFFFFF;
        font-family: inherit; font-size: 12.5px; outline: none;
      }
      .sp-input:focus { border-color: #B5FC30; }
      .sp-input::placeholder { color: rgba(255, 255, 255, 0.42); }
      .sp-load-btn {
        height: 38px; padding: 0 14px; border-radius: 12px; border: none;
        background: #B5FC30; color: #0A0A0A;
        font-family: inherit; font-size: 12.5px; font-weight: 700;
        cursor: pointer; flex-shrink: 0;
      }
      .sp-error {
        margin: -2px 0 0; font-size: 11.5px; color: #FF8A7A; line-height: 1.35;
      }
      .sp-error.hidden { display: none; }
      .sp-frame-wrap {
        width: 100%; border-radius: 14px; overflow: hidden;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.09);
        min-height: 152px;
        flex-shrink: 0;
      }
      .sp-embed-iframe,
      .sp-frame-wrap iframe {
        display: block; width: 100% !important; height: 100% !important; border: 0; border-radius: 12px;
      }
      .sp-loading {
        height: 152px; display: flex; align-items: center; justify-content: center;
        font-size: 12.5px; color: rgba(255, 255, 255, 0.6);
      }
      .sp-note {
        margin: 0; font-size: 11px; color: rgba(255, 255, 255, 0.48); line-height: 1.4;
      }
    `;
    document.head.appendChild(style);
  }

  /* ------------------------------------------------------------------------
     DOM & UI Sync
     ------------------------------------------------------------------------ */
  let toggleBtn, toggleLbl, backdrop, sheetTitle, listEl, stopBtn, volValEl;
  let srcDefaultBtn, srcSpotifyBtn, defaultPane, spotifyPane, defaultHintEl;
  let presetBtns, spForm, spInput, spErrorEl;

  function showDefaultHint(msg) {
    if (!defaultHintEl) return;
    if (!msg) {
      defaultHintEl.classList.add('hidden');
      defaultHintEl.textContent = '';
      return;
    }
    defaultHintEl.textContent = msg;
    defaultHintEl.classList.remove('hidden');
  }

  function showSpotifyError(msg) {
    if (!spErrorEl) return;
    if (!msg) {
      spErrorEl.classList.add('hidden');
      spErrorEl.textContent = '';
      return;
    }
    spErrorEl.textContent = msg;
    spErrorEl.classList.remove('hidden');
  }

  function syncUI() {
    const isSpotify = source === 'spotify';
    if (toggleBtn) {
      toggleBtn.classList.toggle('playing', !isSpotify && Boolean(activeId));
      toggleBtn.classList.toggle('is-spotify', isSpotify);
    }
    if (toggleLbl) toggleLbl.textContent = isSpotify ? 'Spotify' : 'Music';
    if (sheetTitle) sheetTitle.textContent = isSpotify ? 'Spotify Focus Player' : 'Focus Music';
    if (stopBtn) stopBtn.style.display = !isSpotify && activeId ? 'inline-flex' : 'none';

    if (srcDefaultBtn) {
      srcDefaultBtn.classList.toggle('active', !isSpotify);
      srcDefaultBtn.setAttribute('aria-selected', String(!isSpotify));
    }
    if (srcSpotifyBtn) {
      srcSpotifyBtn.classList.toggle('active', isSpotify);
      srcSpotifyBtn.setAttribute('aria-selected', String(isSpotify));
    }
    if (defaultPane) defaultPane.classList.toggle('hidden', isSpotify);
    if (spotifyPane) spotifyPane.classList.toggle('hidden', !isSpotify);

    if (listEl) {
      listEl.querySelectorAll('.track-row').forEach((row) => {
        const isAct = !isSpotify && row.dataset.id === activeId;
        row.classList.toggle('active', isAct);
        const iconWrap = row.querySelector('.track-play');
        iconWrap.innerHTML = isAct
          ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.5" height="15" rx="1.4"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.4"/></svg>'
          : '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="margin-left:1.5px;"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11-6.86a1 1 0 0 0 0-1.7l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>';
      });
    }

    if (presetBtns) {
      presetBtns.forEach((btn) => {
        const act = btn.dataset.type === spotifyItem.type && btn.dataset.id === spotifyItem.id;
        btn.classList.toggle('active', act);
      });
    }
  }

  function onFocusStateChange() {
    const focusing = isFocusing();
    if (focusing === wasFocusing) return;
    wasFocusing = focusing;

    if (!focusing) {
      if (activeId) {
        stopCurrent();
        syncUI();
      }
      // Pause Spotify gracefully on Pause / Stop / Break without reloading the iframe
      if (source === 'spotify') {
        pauseSpotify();
      }
    } else {
      showDefaultHint('');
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
    toggleBtn.setAttribute('aria-label', 'Open focus music options');
    toggleBtn.innerHTML =
      '<svg class="music-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>' +
      '<span class="music-eq" aria-hidden="true"><span></span><span></span><span></span></span>' +
      '<span id="nxt-music-btn-lbl">Music</span>';

    actions.appendChild(toggleBtn);
    if (back) {
      back.remove();
      actions.appendChild(back);
    }
    hdr.appendChild(actions);
    toggleLbl = document.getElementById('nxt-music-btn-lbl');

    backdrop = document.createElement('div');
    backdrop.className = 'music-backdrop';
    backdrop.innerHTML =
      '<div class="music-sheet" role="dialog" aria-modal="true" aria-label="Focus Music">' +
        '<div class="music-handle"></div>' +
        '<div class="music-head">' +
          '<h2 id="nxt-music-title">Focus Music</h2>' +
          '<div class="music-head-btns">' +
            '<button type="button" id="nxt-audio-stop" class="music-mini-btn" style="display:none;">Stop</button>' +
            '<button type="button" id="nxt-audio-close" class="music-mini-btn">Done</button>' +
          '</div>' +
        '</div>' +
        '<div class="music-source-seg" role="tablist" aria-label="Music source">' +
          '<button type="button" id="nxt-src-default" class="music-src-btn" role="tab" aria-selected="true">Default music</button>' +
          '<button type="button" id="nxt-src-spotify" class="music-src-btn" role="tab" aria-selected="false">Spotify</button>' +
        '</div>' +

        '<!-- Default Web Audio Pane -->' +
        '<div id="nxt-pane-default" class="music-pane">' +
          '<p class="music-sub">15 offline focus sounds · Plays during active Focus only and stops on Pause or Break.</p>' +
          '<div id="nxt-default-hint" class="music-hint hidden" role="status"></div>' +
          '<div class="music-list" id="nxt-audio-list"></div>' +
          '<div class="vol-row">' +
            '<span>Volume</span>' +
            '<input type="range" id="nxt-audio-vol" class="vol-slider" min="0" max="100" value="' + Math.round(volume * 100) + '" aria-label="Focus sound volume"/>' +
            '<span id="nxt-audio-vol-val" style="min-width:36px;text-align:right;font-variant-numeric:tabular-nums;">' + Math.round(volume * 100) + '%</span>' +
          '</div>' +
        '</div>' +

        '<!-- Spotify Embed Pane -->' +
        '<div id="nxt-pane-spotify" class="music-pane hidden">' +
          '<div class="sp-scroll">' +
            '<p class="music-sub" style="margin-bottom:0;">Pick a focus playlist or paste your own Spotify playlist, album, or track link. Default music stops automatically.</p>' +
            '<div class="sp-presets" id="nxt-sp-presets">' +
              SPOTIFY_PRESETS.map((p) =>
                '<button type="button" class="sp-preset-btn" data-type="' + p.type + '" data-id="' + p.id + '">' + p.label + '</button>'
              ).join('') +
            '</div>' +
            '<form id="nxt-sp-form" class="sp-form" novalidate>' +
              '<input id="nxt-sp-input" class="sp-input" type="url" placeholder="Paste open.spotify.com link…" aria-label="Spotify playlist, album, or track URL" autocomplete="off" />' +
              '<button type="submit" class="sp-load-btn">Load</button>' +
            '</form>' +
            '<p id="nxt-sp-error" class="sp-error hidden" role="alert"></p>' +
            '<div id="nxt-sp-frame-wrap" class="sp-frame-wrap"></div>' +
            '<p class="sp-note">Uses the official Spotify Embed player (no login needed in NxtLearn). Free Spotify accounts may play 30-second previews unless signed in to Spotify in this browser.</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(backdrop);

    sheetTitle = document.getElementById('nxt-music-title');
    listEl = document.getElementById('nxt-audio-list');
    stopBtn = document.getElementById('nxt-audio-stop');
    volValEl = document.getElementById('nxt-audio-vol-val');
    srcDefaultBtn = document.getElementById('nxt-src-default');
    srcSpotifyBtn = document.getElementById('nxt-src-spotify');
    defaultPane = document.getElementById('nxt-pane-default');
    spotifyPane = document.getElementById('nxt-pane-spotify');
    defaultHintEl = document.getElementById('nxt-default-hint');
    presetBtns = Array.from(document.querySelectorAll('#nxt-sp-presets .sp-preset-btn'));
    spForm = document.getElementById('nxt-sp-form');
    spInput = document.getElementById('nxt-sp-input');
    spErrorEl = document.getElementById('nxt-sp-error');
    spotifyFrameWrap = document.getElementById('nxt-sp-frame-wrap');

    if (customUrlVal) spInput.value = customUrlVal;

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

    srcDefaultBtn.addEventListener('click', () => setSource('default'));
    srcSpotifyBtn.addEventListener('click', () => setSource('spotify'));

    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        showSpotifyError('');
        const match = SPOTIFY_PRESETS.find((p) => p.type === btn.dataset.type && p.id === btn.dataset.id);
        if (match) selectSpotifyItem(match);
      });
    });

    spForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = spInput.value.trim();
      const info = parseSpotifyUrl(raw);
      if (!info) {
        showSpotifyError('Enter a valid open.spotify.com playlist, album, or track link.');
        return;
      }
      showSpotifyError('');
      selectSpotifyItem({ type: info.type, id: info.id, label: 'Custom Spotify' }, raw);
    });

    toggleBtn.addEventListener('click', () => {
      if (source === 'spotify') ensureSpotifyLoaded();
      backdrop.classList.add('open');
    });
    document.getElementById('nxt-audio-close').addEventListener('click', () => backdrop.classList.remove('open'));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('open');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) {
        backdrop.classList.remove('open');
      }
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
      writeStorage(VOL_KEY, String(volume));
    });

    // Only react to actual body.is-focusing transitions — never every timer tick
    wasFocusing = isFocusing();
    const obs = new MutationObserver(onFocusStateChange);
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // If user previously chose Spotify, prepare player cleanly once on load
    if (source === 'spotify') {
      ensureSpotifyLoaded();
    }
    syncUI();
  }

  // Expose pure URL parser for local automated verification without exposing secrets
  window.NxtFocusAudio = { parseSpotifyUrl };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
