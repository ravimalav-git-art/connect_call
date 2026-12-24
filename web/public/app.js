/* eslint-env browser */
(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const isMobileViewport = window.innerWidth <= 560 && window.self === window.top;
  const isEmbed = params.get('embed') === '1' || isMobileViewport;
  const slot = params.get('slot') || (isMobileViewport ? 'mobile' : '1');
  const root = document.getElementById('root');

  if ('serviceWorker' in navigator && isEmbed) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  const ICONS = {
    phone: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
    phoneOff: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/></svg>`,
    video: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>`,
    mic: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`,
    micOff: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`,
    volume: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
    volumeOff: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`,
    search: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    home: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
    users: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    clock: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
    settings: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    userPlus: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>`,
    back: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
    shield: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    trash: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    check: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    logout: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
    smartphone: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`,
    chat: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
    send: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
    smile: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>`,
    screenShare: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><polyline points="8 10 12 6 16 10"/><line x1="12" y1="6" x2="12" y2="14"/></svg>`,
    videoOff: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  };

  const EMOJI_GROUPS = {
    Smileys: ['😀', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎', '🤩', '🥳', '😜', '🤗', '🤔', '😴', '😭', '😡'],
    Gestures: ['👍', '👎', '👌', '✌️', '🤞', '🙏', '👏', '🙌', '💪', '🤝', '👋', '🫡', '🫶', '❤️', '🔥', '💯'],
    Fun: ['🎉', '🎊', '✨', '🌟', '⚡', '🎶', '📞', '📹', '💬', '🚀', '☕', '🍕', '🇮🇳', '✅', '👀', '🙈'],
  };

  function isEmojiOnlyText(text) {
    const clean = String(text || '').trim();
    if (!clean || clean.length > 16) return false;
    return !/[a-zA-Z0-9]/.test(clean) && /\p{Extended_Pictographic}/u.test(clean);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatPhone(phone) {
    if (!phone) return '';
    const clean = String(phone).trim();
    if (clean.length > 10 && clean.startsWith('+')) {
      const ccLen = clean.length - 10;
      return `${clean.slice(0, ccLen)} ${clean.slice(ccLen, ccLen + 5)} ${clean.slice(ccLen + 5)}`;
    }
    return clean;
  }

  function formatDuration(seconds) {
    const safe = Math.max(0, Math.floor(seconds || 0));
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    const pad = n => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  function formatLastSeen(epochMs) {
    if (!epochMs) return 'Offline';
    const diffMins = Math.floor((Date.now() - epochMs) / 60000);
    if (diffMins < 1) return 'Last seen just now';
    if (diffMins < 60) return `Last seen ${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `Last seen ${diffHrs}h ago`;
    return `Last seen ${new Date(epochMs).toLocaleDateString()}`;
  }

  function normalizePhone(raw, cc = '+91') {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    const hasPlus = trimmed.startsWith('+');
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return '';
    if (hasPlus) return `+${digits}`;
    if (digits.startsWith('00')) return `+${digits.slice(2)}`;
    const local = digits.replace(/^0+/, '');
    const prefix = cc.startsWith('+') ? cc : `+${cc}`;
    return `${prefix}${local}`;
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.code = data.code;
      err.data = data;
      throw err;
    }
    return data;
  }

  // ==================== OUTER WORKSPACE SHELL ====================
  if (!isEmbed) {
    let dualMode = params.get('dual') === '1';

    function renderShell() {
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      root.innerHTML = `
        <div class="shell-root">
          <header class="shell-topbar">
            <div class="shell-brand">
              <div class="shell-logo">${ICONS.phone}</div>
              <div>
                <div class="shell-title">ConnectCall</div>
                <div class="shell-sub">Dynamic WebRTC Audio &amp; Video Calling App</div>
              </div>
            </div>
            <div class="shell-controls">
              <a class="shell-btn" href="/download/apk" download="ConnectCall.apk" style="text-decoration:none;">
                ${ICONS.smartphone} Download APK
              </a>
              <span class="pill-badge" id="shell-phone-url" title="Open this link on your phone (same Wi-Fi)">
                ${ICONS.smartphone} <span id="shell-lan-text">Phone Link: Loading...</span>
              </span>
              <span class="pill-badge" id="shell-online-pill">
                <span class="pill-dot"></span>
                <span id="shell-online-count">Live Server Ready</span>
              </span>
              <button class="shell-btn ${!dualMode ? 'active' : ''}" id="btn-single-mode">
                ${ICONS.smartphone} Single Phone
              </button>
              <button class="shell-btn ${dualMode ? 'active' : ''}" id="btn-dual-mode">
                ${ICONS.users} Dual Phone Test (Same Page)
              </button>
            </div>
          </header>

          <main class="shell-stage">
            <div class="device-wrap">
              <div class="device-label">${ICONS.smartphone} Phone 1 (Caller / Primary)</div>
              <div class="phone-frame">
                <div class="phone-screen">
                  <div class="phone-statusbar">
                    <span>${nowTime}</span>
                    <div class="phone-camera"></div>
                    <span>5G • 100%</span>
                  </div>
                  <iframe
                    id="iframe-phone-1"
                    class="phone-iframe"
                    src="/?embed=1&slot=1"
                    allow="microphone; camera; autoplay"
                  ></iframe>
                  <div class="phone-navbar"><div class="phone-gesture-bar"></div></div>
                </div>
              </div>
            </div>

            ${
              dualMode
                ? `
              <div class="device-wrap">
                <div class="device-label">${ICONS.smartphone} Phone 2 (Receiver / 2nd Number)</div>
                <div class="phone-frame">
                  <div class="phone-screen">
                    <div class="phone-statusbar">
                      <span>${nowTime}</span>
                      <div class="phone-camera"></div>
                      <span>5G • 98%</span>
                    </div>
                    <iframe
                      id="iframe-phone-2"
                      class="phone-iframe"
                      src="/?embed=1&slot=2"
                      allow="microphone; camera; autoplay"
                    ></iframe>
                    <div class="phone-navbar"><div class="phone-gesture-bar"></div></div>
                  </div>
                </div>
              </div>`
                : ''
            }
          </main>
        </div>
      `;

      document.getElementById('btn-single-mode').onclick = () => {
        dualMode = false;
        renderShell();
      };
      document.getElementById('btn-dual-mode').onclick = () => {
        dualMode = true;
        renderShell();
      };
    }

    async function refreshShellStats() {
      try {
        const [health, net] = await Promise.all([
          api('/api/health'),
          api('/api/network-info').catch(() => ({ urls: [] })),
        ]);
        const el = document.getElementById('shell-online-count');
        if (el) {
          el.textContent = `${health.onlineUsers} Online`;
        }
        const lanEl = document.getElementById('shell-lan-text');
        if (lanEl && net.urls && net.urls.length > 0) {
          lanEl.textContent = `Phone Link: ${net.urls[0]}`;
        }
      } catch {
        // Ignore transient poll errors
      }
    }

    window.addEventListener('message', event => {
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'LAUNCH_SECOND_PHONE') {
        const targetPhone = event.data.phoneNumber;
        if (!dualMode) {
          dualMode = true;
          renderShell();
        }
        setTimeout(() => {
          const frame2 = document.getElementById('iframe-phone-2');
          if (frame2 && frame2.contentWindow) {
            frame2.contentWindow.postMessage(
              { type: 'AUTO_LOGIN', phoneNumber: targetPhone },
              '*',
            );
          }
        }, 450);
      }
    });

    renderShell();
    refreshShellStats();
    setInterval(refreshShellStats, 4000);
    return;
  }

  // ==================== EMBEDDED CONNECTCALL MOBILE APP ====================
  const STORAGE_UID_KEY = `connectcall_uid_slot_${slot}`;
  const STORAGE_SETTINGS_KEY = `connectcall_settings_slot_${slot}`;

  const state = {
    user: null,
    tab: 'home', // 'home' | 'chats' | 'contacts' | 'recent' | 'settings'
    subScreen: null, // null | 'search' | 'chat'
    contacts: [],
    directory: [],
    history: [],
    chats: [],
    activeChatPeer: null,
    chatMessages: [],
    chatDraft: '',
    showEmojiPicker: false,
    emojiCategory: 'Smileys',
    typingPeers: {}, // uid -> timeoutId
    searchQuery: '',
    searchResults: [],
    searching: false,
    hasSearched: false,
    quickDial: '',
    contactFilter: '',
    incomingCall: null,
    activeCall: null, // { callId, peerUid, peerName, peerPhone, callType, isCaller, status, elapsedSeconds, isMuted, isSpeakerOn, warning }
    toast: null,
    settings: (() => {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_SETTINGS_KEY) || '{}');
      } catch {
        return {};
      }
    })(),
  };

  if (typeof state.settings.ringtoneEnabled !== 'boolean') {
    state.settings.ringtoneEnabled = true;
  }

  let eventSource = null;
  let ringTimer = null;
  let callTickTimer = null;
  let ringtoneInterval = null;
  let audioCtx = null;

  // WebRTC state
  let pc = null;
  let localStream = null;
  let screenStream = null;
  let remoteStream = null;
  let pendingIceCandidates = [];
  let pendingSignals = [];
  let offerSentForCallId = null;
  let remoteAudioEl = null;

  function saveSettings() {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(state.settings));
  }

  function showToast(message, options = {}) {
    state.toast = {
      message,
      isError: Boolean(options.isError),
      actionLabel: options.actionLabel || null,
      onAction: options.onAction || null,
    };
    renderApp();
    if (!options.sticky) {
      setTimeout(() => {
        if (state.toast && state.toast.message === message) {
          state.toast = null;
          renderApp();
        }
      }, 4500);
    }
  }

  // Synthesized ringtone / ringback via Web Audio API
  function stopTone() {
    if (ringtoneInterval) {
      clearInterval(ringtoneInterval);
      ringtoneInterval = null;
    }
  }

  function startTone(kind) {
    stopTone();
    if (!state.settings.ringtoneEnabled) return;
    const playBeep = () => {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = kind === 'incoming' ? 660 : 440;
        gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.08, audioCtx.currentTime + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.48);
      } catch {
        // Ignore browser autoplay block prior to gesture
      }
    };
    playBeep();
    ringtoneInterval = setInterval(playBeep, kind === 'incoming' ? 1400 : 2200);
  }

  function ensureRemoteAudioEl() {
    if (!remoteAudioEl) {
      remoteAudioEl = document.createElement('audio');
      remoteAudioEl.autoplay = true;
      remoteAudioEl.playsInline = true;
      remoteAudioEl.controls = false;
      remoteAudioEl.style.display = 'none';
      document.body.appendChild(remoteAudioEl);
    }
    return remoteAudioEl;
  }

  function unlockAudioOutput() {
    try {
      const audioEl = ensureRemoteAudioEl();
      audioEl.muted = false;
      audioEl.volume = state.activeCall?.isSpeakerOn === false ? 0.45 : 1.0;
      const p = audioEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
      }
    } catch {
      // Ignore unlock errors
    }
  }

  function createSilentFallbackStream(withVideo) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = Ctx ? new Ctx() : null;
      const stream = ctx ? ctx.createMediaStreamDestination().stream : new MediaStream();
      if (withVideo) {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 240;
        const c2d = canvas.getContext('2d');
        c2d.fillStyle = '#0b141a';
        c2d.fillRect(0, 0, 320, 240);
        const vStream = canvas.captureStream(5);
        vStream.getVideoTracks().forEach(t => stream.addTrack(t));
      }
      return stream;
    } catch {
      return new MediaStream();
    }
  }

  async function acquireMedia(callType) {
    const wantVideo = callType === 'video';
    const audioConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('MediaDevices unavailable');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: wantVideo,
      });
      return { stream, warning: null, hasMic: stream.getAudioTracks().length > 0 };
    } catch {
      if (wantVideo) {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
          });
          return {
            stream: audioOnly,
            warning: 'Camera unavailable — audio-only mode',
            hasMic: audioOnly.getAudioTracks().length > 0,
          };
        } catch {
          // Fall through to silent track
        }
      }
      return {
        stream: createSilentFallbackStream(wantVideo),
        warning: 'Mic unavailable — listen-only mode (check mic permission/device)',
        hasMic: false,
      };
    }
  }

  function cleanupWebRTC() {
    stopTone();
    if (ringTimer) {
      clearTimeout(ringTimer);
      ringTimer = null;
    }
    if (callTickTimer) {
      clearInterval(callTickTimer);
      callTickTimer = null;
    }
    pendingIceCandidates = [];
    pendingSignals = [];
    offerSentForCallId = null;
    attachedAudioTrackIds = '';
    attachedVideoTrackIds = '';
    if (localStream) {
      localStream.getTracks().forEach(t => t.stop());
      localStream = null;
    }
    if (screenStream) {
      screenStream.getTracks().forEach(t => t.stop());
      screenStream = null;
    }
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
      } catch {
        // Ignore
      }
      pc = null;
    }
    remoteStream = null;
    if (remoteAudioEl) {
      remoteAudioEl.srcObject = null;
    }
  }

  let attachedAudioTrackIds = '';
  let attachedVideoTrackIds = '';

  function attachStreamsToDom() {
    const localVideoEl = document.getElementById('local-video-el');
    const previewStream = screenStream || localStream;
    if (localVideoEl && previewStream) {
      if (localVideoEl.srcObject !== previewStream) {
        localVideoEl.srcObject = previewStream;
      }
      localVideoEl.muted = true;
      localVideoEl.play().catch(() => {});
    }

    const remoteVideoEl = document.getElementById('remote-video-el');
    if (remoteVideoEl && remoteStream) {
      const videoTracks = remoteStream.getVideoTracks();
      const videoKey = videoTracks.map(t => t.id).join(',');
      if (videoTracks.length > 0 && (attachedVideoTrackIds !== videoKey || !remoteVideoEl.srcObject)) {
        attachedVideoTrackIds = videoKey;
        remoteVideoEl.srcObject = new MediaStream(videoTracks);
      }
      remoteVideoEl.muted = true;
      remoteVideoEl.play().catch(() => {});
    }

    if (remoteStream) {
      const audioTracks = remoteStream.getAudioTracks();
      const audioKey = audioTracks.map(t => t.id).join(',');
      if (audioTracks.length > 0) {
        const audioEl = ensureRemoteAudioEl();
        if (attachedAudioTrackIds !== audioKey || !audioEl.srcObject) {
          attachedAudioTrackIds = audioKey;
          audioEl.srcObject = new MediaStream(audioTracks);
        }
        audioEl.muted = false;
        audioEl.volume = state.activeCall?.isSpeakerOn === false ? 0.45 : 1.0;
        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (state.activeCall && state.activeCall.audioBlocked) {
                state.activeCall.audioBlocked = false;
                syncCallOverlayStatus();
              }
            })
            .catch(() => {
              if (state.activeCall && !state.activeCall.audioBlocked) {
                state.activeCall.audioBlocked = true;
                syncCallOverlayStatus();
              }
            });
        }
      }
    }
  }

  function getCallStatusLabel(c) {
    if (!c) return '';
    if (c.status === 'ringing') return 'Ringing...';
    if (c.status === 'accepted') return 'Connecting audio...';
    if (c.status === 'connected') return formatDuration(c.elapsedSeconds);
    if (c.status === 'rejected') return 'Call declined';
    if (c.status === 'busy') return 'User is busy';
    if (c.status === 'missed') return 'No answer';
    return 'Call ended';
  }

  function syncCallOverlayStatus() {
    const c = state.activeCall;
    if (!c) return;
    const timerEl = document.getElementById('active-call-timer');
    if (timerEl) {
      timerEl.textContent = getCallStatusLabel(c);
    } else {
      renderApp();
      return;
    }
    const pulseEl = document.querySelector('.call-overlay .pulse-wrap');
    if (pulseEl) {
      pulseEl.classList.toggle('active', c.status === 'ringing');
    }
    const warnEl = document.getElementById('active-call-warning');
    if (warnEl) {
      warnEl.textContent = c.warning || '';
      warnEl.style.display = c.warning ? 'block' : 'none';
    }
    const enableSoundBtn = document.getElementById('btn-enable-sound');
    if (enableSoundBtn) {
      enableSoundBtn.style.display = c.audioBlocked ? 'inline-flex' : 'none';
    }
    const audioDiagEl = document.getElementById('active-audio-diag');
    if (audioDiagEl) {
      const remoteCount = remoteStream ? remoteStream.getAudioTracks().length : 0;
      const micLabel = c.isMuted ? 'Mic Muted' : c.hasMic ? 'Mic Live' : 'No Mic';
      const rxLabel = remoteCount > 0 ? 'Voice Connected' : 'Waiting Voice';
      audioDiagEl.textContent = `${micLabel} • ${rxLabel}`;
    }
  }

  async function sendOfferIfNeeded() {
    const c = state.activeCall;
    if (!c || !c.isCaller || !pc || !state.user) return;
    if (c.status !== 'accepted' && c.status !== 'connected') return;
    if (offerSentForCallId === c.callId) return;
    offerSentForCallId = c.callId;
    stopTone();

    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: c.callType === 'video',
    });
    await pc.setLocalDescription(offer);
    await api('/api/calls/signal', {
      method: 'POST',
      body: JSON.stringify({
        callId: c.callId,
        fromUid: state.user.uid,
        toUid: c.peerUid,
        signalType: 'offer',
        payload: offer,
      }),
    });
  }

  async function setupPeerConnection(callMeta) {
    cleanupWebRTC();

    const { stream, warning, hasMic } = await acquireMedia(callMeta.callType);
    if (!state.activeCall || state.activeCall.callId !== callMeta.callId) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    localStream = stream;
    state.activeCall.hasMic = hasMic;
    if (warning) {
      state.activeCall.warning = warning;
    }

    pc = new RTCPeerConnection({
      iceServers: [
        {
          urls: [
            'stun:stun.l.google.com:19302',
            'stun:stun1.l.google.com:19302',
            'stun:stun2.l.google.com:19302',
            'stun:stun3.l.google.com:19302',
          ],
        },
      ],
    });

    remoteStream = new MediaStream();
    localStream.getTracks().forEach(track => {
      pc.addTrack(track, localStream);
    });

    pc.ontrack = event => {
      const addTrackSafe = t => {
        if (!remoteStream.getTracks().some(existing => existing.id === t.id)) {
          remoteStream.addTrack(t);
          t.onunmute = () => {
            attachStreamsToDom();
            syncCallOverlayStatus();
          };
        }
      };
      if (event.streams && event.streams.length > 0) {
        event.streams.forEach(s => s.getTracks().forEach(addTrackSafe));
      } else if (event.track) {
        addTrackSafe(event.track);
      }
      attachStreamsToDom();
      syncCallOverlayStatus();
    };

    pc.onicecandidate = event => {
      if (event.candidate && state.activeCall && state.user) {
        api('/api/calls/signal', {
          method: 'POST',
          body: JSON.stringify({
            callId: state.activeCall.callId,
            fromUid: state.user.uid,
            toUid: state.activeCall.peerUid,
            signalType: 'ice',
            payload: event.candidate.toJSON(),
          }),
        }).catch(() => {});
      }
    };

    const handleConnectionChange = () => {
      if (!pc || !state.activeCall) return;
      const conn = pc.connectionState;
      const ice = pc.iceConnectionState;
      if (conn === 'connected' || ice === 'connected' || ice === 'completed') {
        markCallConnected();
      } else if (conn === 'failed' || ice === 'failed') {
        state.activeCall.warning =
          'Direct P2P connection failed — keep Phone & PC on the same Wi-Fi (or check Windows Firewall).';
        syncCallOverlayStatus();
      }
    };

    pc.onconnectionstatechange = handleConnectionChange;
    pc.oniceconnectionstatechange = handleConnectionChange;

    attachStreamsToDom();
    syncCallOverlayStatus();

    while (pendingSignals.length > 0) {
      const queued = pendingSignals.shift();
      await handleSignalMessage(queued);
    }

    if (callMeta.isCaller) {
      if (state.activeCall.status === 'ringing') {
        startTone('outgoing');
      } else if (state.activeCall.status === 'accepted') {
        await sendOfferIfNeeded();
      }
    }
  }

  function markCallConnected() {
    if (!state.activeCall) return;
    stopTone();
    if (ringTimer) {
      clearTimeout(ringTimer);
      ringTimer = null;
    }
    if (state.activeCall.status !== 'connected') {
      state.activeCall.status = 'connected';
      state.activeCall.warning = null;
      if (!callTickTimer) {
        callTickTimer = setInterval(() => {
          if (state.activeCall && state.activeCall.status === 'connected') {
            state.activeCall.elapsedSeconds += 1;
            const timerEl = document.getElementById('active-call-timer');
            if (timerEl) {
              timerEl.textContent = formatDuration(state.activeCall.elapsedSeconds);
            }
          }
        }, 1000);
      }
      if (state.user) {
        api('/api/calls/status', {
          method: 'POST',
          body: JSON.stringify({
            callId: state.activeCall.callId,
            uid: state.user.uid,
            status: 'connected',
          }),
        }).catch(() => {});
      }
      syncCallOverlayStatus();
    }
  }

  async function handleSignalMessage(msg) {
    if (!state.activeCall || msg.callId !== state.activeCall.callId) return;
    if (!pc) {
      pendingSignals.push(msg);
      return;
    }
    try {
      if (msg.signalType === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
        for (const cand of pendingIceCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingIceCandidates = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await api('/api/calls/signal', {
          method: 'POST',
          body: JSON.stringify({
            callId: state.activeCall.callId,
            fromUid: state.user.uid,
            toUid: state.activeCall.peerUid,
            signalType: 'answer',
            payload: answer,
          }),
        });
      } else if (msg.signalType === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
        for (const cand of pendingIceCandidates) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingIceCandidates = [];
      } else if (msg.signalType === 'ice') {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.payload)).catch(() => {});
        } else {
          pendingIceCandidates.push(msg.payload);
        }
      }
    } catch (err) {
      console.warn('[WebRTC signal error]', err);
    }
  }

  async function loadUserData() {
    if (!state.user) return;
    try {
      const [cRes, dRes, hRes, chRes] = await Promise.all([
        api(`/api/contacts?uid=${encodeURIComponent(state.user.uid)}`),
        api(`/api/users/online?excludeUid=${encodeURIComponent(state.user.uid)}`),
        api(`/api/calls/history?uid=${encodeURIComponent(state.user.uid)}`),
        api(`/api/chats?uid=${encodeURIComponent(state.user.uid)}`),
      ]);
      state.contacts = cRes.contacts || [];
      state.directory = dRes.users || [];
      state.history = hRes.history || [];
      state.chats = chRes.chats || [];
      if (state.activeChatPeer) {
        const fresh = state.directory.find(u => u.uid === state.activeChatPeer.uid);
        if (fresh) state.activeChatPeer = fresh;
      }
      if (state.subScreen !== 'chat') {
        renderApp();
      } else {
        updateChatHeaderInPlace();
      }
    } catch {
      // Ignore transient load failures
    }
  }

  let typingThrottleTimer = null;

  function updateChatHeaderInPlace() {
    const subEl = document.getElementById('chat-header-sub');
    if (!subEl || !state.activeChatPeer) return;
    const isTyping = Boolean(state.typingPeers[state.activeChatPeer.uid]);
    subEl.className = `chat-header-sub ${isTyping ? 'typing' : ''}`;
    if (isTyping) {
      subEl.textContent = 'typing...';
    } else if (state.activeChatPeer.isOnline) {
      subEl.textContent = 'Online';
    } else {
      subEl.textContent = formatLastSeen(state.activeChatPeer.lastSeen);
    }
  }

  function appendMessageInPlace(msg) {
    const listEl = document.getElementById('chat-messages-list');
    if (!listEl) {
      renderApp();
      return;
    }
    const emptyEl = listEl.querySelector('.empty-state');
    if (emptyEl) emptyEl.remove();

    const isMe = msg.fromUid === state.user?.uid;
    const timeStr = new Date(msg.createdAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const row = document.createElement('div');
    row.className = `msg-row ${isMe ? 'me' : 'peer'}`;
    row.setAttribute('data-msg-id', msg.id);
    const emojiClass = isEmojiOnlyText(msg.text) ? 'emoji-only' : '';
    row.innerHTML = `<div class="msg-bubble ${isMe ? 'me' : 'peer'} ${emojiClass}"><div class="msg-text">${esc(msg.text)}</div><div class="msg-meta"><span>${esc(timeStr)}</span>${isMe ? `<span class="msg-ticks ${msg.readAt ? 'read' : ''}">${msg.readAt ? '✓✓' : '✓'}</span>` : ''}</div></div>`;
    listEl.appendChild(row);
    listEl.scrollTop = listEl.scrollHeight;
  }

  async function stopScreenShare() {
    if (screenStream) {
      screenStream.getTracks().forEach(t => t.stop());
      screenStream = null;
    }
    if (state.activeCall) {
      state.activeCall.isScreenSharing = false;
    }
    if (pc && localStream) {
      const camTrack = localStream.getVideoTracks()[0] || null;
      const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video') ||
        pc.getSenders().find(s => !s.track || s.track.kind === 'video');
      if (sender && camTrack) {
        await sender.replaceTrack(camTrack).catch(() => {});
      }
    }
    attachStreamsToDom();
    if (state.activeCall) renderApp();
  }

  async function toggleScreenShare() {
    if (!state.activeCall || state.activeCall.callType !== 'video') return;
    if (state.activeCall.isScreenSharing) {
      await stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      showToast('Screen share is supported on desktop browsers (Chrome/Edge).', { isError: true });
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStream = displayStream;
      state.activeCall.isScreenSharing = true;

      if (pc) {
        const videoSender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, displayStream);
        }
      }

      screenTrack.onended = () => {
        stopScreenShare().catch(() => {});
      };

      renderApp();
      attachStreamsToDom();
    } catch (err) {
      if (err && err.name !== 'AbortError' && err.name !== 'NotAllowedError') {
        showToast('Could not start screen sharing.', { isError: true });
      }
    }
  }

  async function openChat(peer) {
    if (!state.user || !peer) return;
    state.activeChatPeer = peer;
    state.subScreen = 'chat';
    state.chatMessages = [];
    renderApp();
    try {
      const res = await api(
        `/api/chats/messages?uid=${encodeURIComponent(state.user.uid)}&peerUid=${encodeURIComponent(peer.uid)}`,
      );
      state.activeChatPeer = res.peer || peer;
      state.chatMessages = res.messages || [];
      loadUserData();
      renderApp();
      const listEl = document.getElementById('chat-messages-list');
      if (listEl) listEl.scrollTop = listEl.scrollHeight;
    } catch (err) {
      showToast(err.message || 'Unable to load chat.', { isError: true });
    }
  }

  async function sendChatMessage(text) {
    if (!state.user || !state.activeChatPeer) return;
    const clean = String(text || '').trim();
    if (!clean) return;
    state.chatDraft = '';
    const inputEl = document.getElementById('chat-compose-input');
    if (inputEl) inputEl.value = '';
    try {
      await api('/api/chats/send', {
        method: 'POST',
        body: JSON.stringify({
          fromUid: state.user.uid,
          toUid: state.activeChatPeer.uid,
          text: clean,
        }),
      });
      api('/api/chats/typing', {
        method: 'POST',
        body: JSON.stringify({
          fromUid: state.user.uid,
          toUid: state.activeChatPeer.uid,
          isTyping: false,
        }),
      }).catch(() => {});
    } catch (err) {
      showToast(err.message || 'Failed to send message.', { isError: true });
    }
  }

  function notifyTyping() {
    if (!state.user || !state.activeChatPeer || typingThrottleTimer) return;
    api('/api/chats/typing', {
      method: 'POST',
      body: JSON.stringify({
        fromUid: state.user.uid,
        toUid: state.activeChatPeer.uid,
        isTyping: true,
      }),
    }).catch(() => {});
    typingThrottleTimer = setTimeout(() => {
      typingThrottleTimer = null;
    }, 1500);
  }

  function connectSse() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (!state.user) return;

    eventSource = new EventSource(`/api/events?uid=${encodeURIComponent(state.user.uid)}`);

    eventSource.addEventListener('presence', () => {
      loadUserData();
    });

    eventSource.addEventListener('history_updated', () => {
      loadUserData();
    });

    eventSource.addEventListener('incoming_call', event => {
      const payload = JSON.parse(event.data);
      if (state.activeCall) {
        api('/api/calls/status', {
          method: 'POST',
          body: JSON.stringify({
            callId: payload.callId,
            uid: state.user.uid,
            status: 'busy',
          }),
        }).catch(() => {});
        return;
      }
      state.incomingCall = payload;
      startTone('incoming');
      renderApp();
    });

    eventSource.addEventListener('call_status', event => {
      const data = JSON.parse(event.data);
      if (state.incomingCall && state.incomingCall.callId === data.callId) {
        if (data.status !== 'ringing') {
          stopTone();
          state.incomingCall = null;
          renderApp();
        }
      }
      if (state.activeCall && state.activeCall.callId === data.callId) {
        if (state.activeCall.status !== 'connected' || data.status !== 'accepted') {
          state.activeCall.status = data.status;
        }
        if (
          data.status === 'rejected' ||
          data.status === 'busy' ||
          data.status === 'missed' ||
          data.status === 'ended' ||
          data.status === 'cancelled' ||
          data.status === 'failed'
        ) {
          cleanupWebRTC();
          renderApp();
          setTimeout(() => {
            if (state.activeCall && state.activeCall.callId === data.callId) {
              state.activeCall = null;
              loadUserData();
              renderApp();
            }
          }, 900);
        } else if (data.status === 'accepted') {
          stopTone();
          syncCallOverlayStatus();
          sendOfferIfNeeded().catch(err => console.warn('[sendOfferIfNeeded]', err));
        } else {
          syncCallOverlayStatus();
        }
      }
    });

    eventSource.addEventListener('webrtc_signal', event => {
      const msg = JSON.parse(event.data);
      handleSignalMessage(msg);
    });

    eventSource.addEventListener('chat_message', event => {
      const msg = JSON.parse(event.data);
      const isActiveChat =
        state.subScreen === 'chat' &&
        state.activeChatPeer &&
        (msg.fromUid === state.activeChatPeer.uid || msg.toUid === state.activeChatPeer.uid);

      if (isActiveChat) {
        if (!state.chatMessages.some(m => m.id === msg.id)) {
          state.chatMessages.push(msg);
          appendMessageInPlace(msg);
        }
        if (msg.toUid === state.user.uid) {
          api('/api/chats/read', {
            method: 'POST',
            body: JSON.stringify({ uid: state.user.uid, peerUid: state.activeChatPeer.uid }),
          }).catch(() => {});
        }
      } else if (msg.toUid === state.user.uid) {
        showToast(`${msg.fromName || 'New message'}: ${msg.text}`, {
          actionLabel: 'Reply',
          onAction: () => {
            state.toast = null;
            const peer =
              state.directory.find(u => u.uid === msg.fromUid) ||
              state.contacts.find(u => u.uid === msg.fromUid) || {
                uid: msg.fromUid,
                displayName: msg.fromName || 'User',
                phoneNumber: msg.fromPhone || '',
                isOnline: true,
              };
            openChat(peer);
          },
        });
      }
      loadUserData();
    });

    eventSource.addEventListener('chat_typing', event => {
      const data = JSON.parse(event.data);
      if (state.typingPeers[data.fromUid]) {
        clearTimeout(state.typingPeers[data.fromUid]);
        delete state.typingPeers[data.fromUid];
      }
      if (data.isTyping) {
        state.typingPeers[data.fromUid] = setTimeout(() => {
          delete state.typingPeers[data.fromUid];
          updateChatHeaderInPlace();
        }, 2800);
      }
      updateChatHeaderInPlace();
    });

    eventSource.addEventListener('messages_read', event => {
      const data = JSON.parse(event.data);
      if (state.subScreen === 'chat' && state.activeChatPeer && data.byUid === state.activeChatPeer.uid) {
        state.chatMessages.forEach(m => {
          if (m.fromUid === state.user.uid && !m.readAt) {
            m.readAt = data.readAt;
          }
        });
        document.querySelectorAll('#chat-messages-list .msg-ticks').forEach(el => {
          el.classList.add('read');
          el.textContent = '✓✓';
        });
      }
      loadUserData();
    });
  }

  async function loginWithPhone(phoneRaw, displayName = '') {
    const normalized = normalizePhone(phoneRaw);
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        phoneNumber: normalized,
        displayName,
      }),
    });
    state.user = res.user;
    sessionStorage.setItem(STORAGE_UID_KEY, state.user.uid);
    connectSse();
    await loadUserData();
    renderApp();
  }

  async function startCall({ calleeUid, calleePhone, peerName, peerPhone, callType = 'audio' }) {
    if (!state.user) return;
    if (state.activeCall) {
      showToast('End your current call before starting a new one.', { isError: true });
      return;
    }
    unlockAudioOutput();

    try {
      const res = await api('/api/calls/initiate', {
        method: 'POST',
        body: JSON.stringify({
          callerUid: state.user.uid,
          calleeUid,
          calleePhone,
          callType,
        }),
      });

      if (res.status === 'busy') {
        showToast(`${res.callee.displayName} is busy on another call.`, { isError: true });
        return;
      }

      const meta = {
        callId: res.callId,
        peerUid: res.callee.uid,
        peerName: res.callee.displayName || peerName,
        peerPhone: res.callee.phoneNumber || peerPhone,
        callType,
        isCaller: true,
        status: 'ringing',
        elapsedSeconds: 0,
        isMuted: false,
        isSpeakerOn: true,
        warning: null,
      };
      state.activeCall = meta;
      renderApp();

      await setupPeerConnection(meta);

      ringTimer = setTimeout(() => {
        if (state.activeCall && state.activeCall.callId === meta.callId && state.activeCall.status === 'ringing') {
          endActiveCall('missed');
        }
      }, 45000);
    } catch (err) {
      const targetNumber = calleePhone || peerPhone;
      if ((err.code === 'not-found' || err.code === 'offline') && targetNumber && window.parent !== window) {
        showToast(err.message, {
          isError: true,
          sticky: true,
          actionLabel: `Open ${formatPhone(targetNumber)} in 2nd Phone`,
          onAction: () => {
            state.toast = null;
            renderApp();
            window.parent.postMessage(
              { type: 'LAUNCH_SECOND_PHONE', phoneNumber: targetNumber },
              '*',
            );
          },
        });
      } else {
        showToast(err.message || 'Unable to start call.', { isError: true });
      }
    }
  }

  async function acceptIncomingCall() {
    const incoming = state.incomingCall;
    if (!incoming || !state.user) return;
    unlockAudioOutput();
    stopTone();
    state.incomingCall = null;

    const meta = {
      callId: incoming.callId,
      peerUid: incoming.callerId,
      peerName: incoming.callerName,
      peerPhone: incoming.callerPhone,
      callType: incoming.callType || 'audio',
      isCaller: false,
      status: 'accepted',
      elapsedSeconds: 0,
      isMuted: false,
      isSpeakerOn: true,
      warning: null,
    };
    state.activeCall = meta;
    renderApp();

    await setupPeerConnection(meta);
    await api('/api/calls/status', {
      method: 'POST',
      body: JSON.stringify({
        callId: meta.callId,
        uid: state.user.uid,
        status: 'accepted',
      }),
    }).catch(() => {});
  }

  async function rejectIncomingCall() {
    const incoming = state.incomingCall;
    if (!incoming || !state.user) return;
    stopTone();
    state.incomingCall = null;
    renderApp();
    await api('/api/calls/status', {
      method: 'POST',
      body: JSON.stringify({
        callId: incoming.callId,
        uid: state.user.uid,
        status: 'rejected',
      }),
    }).catch(() => {});
    loadUserData();
  }

  async function endActiveCall(forcedStatus) {
    const current = state.activeCall;
    if (!current || !state.user) return;
    const status =
      forcedStatus ||
      (current.isCaller && current.status === 'ringing' ? 'cancelled' : 'ended');
    cleanupWebRTC();
    state.activeCall = null;
    renderApp();
    await api('/api/calls/status', {
      method: 'POST',
      body: JSON.stringify({
        callId: current.callId,
        uid: state.user.uid,
        status,
      }),
    }).catch(() => {});
    loadUserData();
  }

  function renderAvatar(name, size, isOnline, showDot = false) {
    return `
      <div class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px;">
        ${esc(getInitials(name))}
        ${showDot ? `<span class="avatar-dot ${isOnline ? 'online' : ''}"></span>` : ''}
      </div>
    `;
  }

  function renderLoginScreen() {
    const defaultPhone = slot === '2' ? '9876543211' : '9876543210';
    const defaultName = slot === '2' ? 'Receiver Phone' : 'My Phone';
    return `
      <div class="app-root">
        <div class="login-wrap">
          <div class="login-header">
            <div class="icon-circle">${ICONS.phone}</div>
            <div class="login-title">ConnectCall</div>
            <div class="login-sub">
              Sign in with any mobile number to place real-time HD audio &amp; video calls.
            </div>
          </div>

          <form class="card" id="login-form">
            <label class="field-label">Mobile Number</label>
            <div class="phone-row">
              <input id="login-cc" class="input input-cc" value="+91" maxlength="5" />
              <input
                id="login-phone"
                class="input"
                type="tel"
                placeholder="98765 43210"
                value="${defaultPhone}"
                required
              />
            </div>

            <label class="field-label">Display Name</label>
            <input
              id="login-name"
              class="input"
              style="margin-bottom:14px;"
              placeholder="Your name"
              value="${defaultName}"
            />

            <button class="btn-primary" type="submit" id="login-submit">
              Continue to ConnectCall
            </button>
            <div class="helper-note">
              Dynamic session for Phone ${esc(slot)}. You can log in with any number and call any active number live.
            </div>
          </form>
        </div>
        ${renderToast()}
      </div>
    `;
  }

  function renderUserRow(u, opts = {}) {
    const isOnline = Boolean(u.isOnline);
    return `
      <div class="user-card">
        ${renderAvatar(u.displayName, 44, isOnline, true)}
        <div class="user-info">
          <div class="user-name">${esc(u.displayName)}</div>
          <div class="user-phone">${esc(formatPhone(u.phoneNumber))}</div>
          <div class="user-status ${isOnline ? 'online' : ''}">
            ${isOnline ? 'Online now' : esc(formatLastSeen(u.lastSeen))}
          </div>
        </div>
        <div class="card-actions">
          ${
            opts.showAdd
              ? `<button class="mini-btn subtle" data-add-uid="${esc(u.uid)}" title="Add to Contacts">
                  ${opts.isAdded ? ICONS.check : ICONS.userPlus}
                 </button>`
              : ''
          }
          ${
            opts.showRemove
              ? `<button class="mini-btn danger" data-remove-uid="${esc(u.uid)}" title="Remove Contact">${ICONS.trash}</button>`
              : ''
          }
          <button class="mini-btn subtle" data-chat-uid="${esc(u.uid)}" title="Message / Chat">${ICONS.chat}</button>
          <button class="mini-btn" data-call-audio="${esc(u.uid)}" title="Audio Call">${ICONS.phone}</button>
          <button class="mini-btn subtle" data-call-video="${esc(u.uid)}" title="Video Call">${ICONS.video}</button>
        </div>
      </div>
    `;
  }

  function renderHomeTab() {
    const onlineContactsCount = state.contacts.filter(c => c.isOnline).length;
    const contactSet = new Set(state.contacts.map(c => c.uid));

    return `
      <div class="scroll-area">
        <div class="quick-card">
          <div class="quick-header">${ICONS.shield} Instant Call by Mobile Number</div>
          <div class="quick-row">
            <input
              id="quick-dial-input"
              class="input"
              type="tel"
              placeholder="+91 98765 43211"
              value="${esc(state.quickDial)}"
            />
            <button class="call-pill" id="btn-quick-audio" title="Audio Call">${ICONS.phone}</button>
            <button class="call-pill video" id="btn-quick-video" title="Video Call">${ICONS.video}</button>
          </div>
        </div>

        <div class="stats-row">
          <div class="stat-box">
            <div class="stat-val">${state.contacts.length}</div>
            <div class="stat-lbl">Contacts</div>
          </div>
          <div class="stat-box">
            <div class="stat-val">${onlineContactsCount}</div>
            <div class="stat-lbl">Online Now</div>
          </div>
          <div class="stat-box">
            <div class="stat-val">${state.history.length}</div>
            <div class="stat-lbl">Recent</div>
          </div>
        </div>

        <div class="section-header">
          <span class="section-title">Quick Contacts</span>
          <button class="section-link" id="link-find-users">+ Find Users</button>
        </div>

        ${
          state.contacts.length
            ? state.contacts.map(c => renderUserRow(c)).join('')
            : `<div class="empty-state">No saved contacts yet. Dial any number above or tap <b>+ Find Users</b>.</div>`
        }

        <div class="section-header" style="margin-top:18px;">
          <span class="section-title">Active ConnectCall Directory</span>
          <span class="section-link" style="color:var(--text-secondary);font-weight:500;">${state.directory.filter(u => u.isOnline).length} online</span>
        </div>

        ${
          state.directory.length
            ? state.directory
                .map(u =>
                  renderUserRow(u, {
                    showAdd: true,
                    isAdded: contactSet.has(u.uid),
                  }),
                )
                .join('')
            : `<div class="empty-state">No other numbers signed in yet. Click <b>Dual Phone Test</b> above to sign in a 2nd number and call it live!</div>`
        }
      </div>
    `;
  }

  function renderChatsTab() {
    return `
      <div class="scroll-area">
        <div class="section-header" style="margin-top:0;">
          <span class="section-title">Chats</span>
          <button class="section-link" id="btn-chats-find">+ New Chat</button>
        </div>

        ${
          state.chats.length
            ? state.chats
                .map(thread => {
                  const p = thread.peer;
                  const last = thread.lastMessage;
                  const timeStr = last
                    ? new Date(last.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';
                  const prefix = last && last.fromUid === state.user.uid ? 'You: ' : '';
                  return `
                    <button class="chat-thread" data-open-chat="${esc(p.uid)}">
                      ${renderAvatar(p.displayName, 46, Boolean(p.isOnline), true)}
                      <div class="user-info">
                        <div class="chat-preview-row">
                          <span class="user-name">${esc(p.displayName)}</span>
                          <span class="chat-time">${esc(timeStr)}</span>
                        </div>
                        <div class="chat-preview-row">
                          <span class="chat-last-msg">${esc(prefix + (last?.text || ''))}</span>
                          ${
                            thread.unreadCount > 0
                              ? `<span class="chat-unread-pill">${thread.unreadCount}</span>`
                              : ''
                          }
                        </div>
                      </div>
                    </button>
                  `;
                })
                .join('')
            : `<div class="empty-state">No conversations yet. Tap the chat icon on any contact or active user to start chatting!</div>`
        }

        ${
          state.directory.length
            ? `
              <div class="section-header" style="margin-top:16px;">
                <span class="section-title">Start Chat With Active Users</span>
              </div>
              ${state.directory.map(u => renderUserRow(u)).join('')}
            `
            : ''
        }
      </div>
    `;
  }

  function renderChatScreen() {
    const peer = state.activeChatPeer;
    if (!peer) return '';
    const isTyping = Boolean(state.typingPeers[peer.uid]);
    const subText = isTyping
      ? 'typing...'
      : peer.isOnline
        ? 'Online'
        : formatLastSeen(peer.lastSeen);

    return `
      <div class="app-root">
        <div class="sub-header">
          <button class="icon-btn" id="btn-chat-back">${ICONS.back}</button>
          ${renderAvatar(peer.displayName, 36, Boolean(peer.isOnline), true)}
          <div class="chat-header-info">
            <div class="chat-header-name">${esc(peer.displayName)}</div>
            <div class="chat-header-sub ${isTyping ? 'typing' : ''}" id="chat-header-sub">${esc(subText)}</div>
          </div>
          <button class="mini-btn" id="btn-chat-audio" title="Audio Call">${ICONS.phone}</button>
          <button class="mini-btn subtle" id="btn-chat-video" title="Video Call">${ICONS.video}</button>
        </div>

        <div class="chat-messages" id="chat-messages-list">
          ${
            state.chatMessages.length
              ? state.chatMessages
                  .map(m => {
                    const isMe = m.fromUid === state.user.uid;
                    const timeStr = new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    const emojiClass = isEmojiOnlyText(m.text) ? 'emoji-only' : '';
                    return `<div class="msg-row ${isMe ? 'me' : 'peer'}" data-msg-id="${esc(m.id)}"><div class="msg-bubble ${isMe ? 'me' : 'peer'} ${emojiClass}"><div class="msg-text">${esc(m.text)}</div><div class="msg-meta"><span>${esc(timeStr)}</span>${isMe ? `<span class="msg-ticks ${m.readAt ? 'read' : ''}">${m.readAt ? '✓✓' : '✓'}</span>` : ''}</div></div></div>`;
                  })
                  .join('')
              : `<div class="empty-state" style="margin:auto 12px;">Say hi to ${esc(peer.displayName)}! Messages sync in real time.</div>`
          }
        </div>

        ${
          state.showEmojiPicker
            ? `
            <div class="emoji-drawer">
              <div class="emoji-cats">
                ${Object.keys(EMOJI_GROUPS)
                  .map(
                    cat =>
                      `<button type="button" class="emoji-cat-btn ${state.emojiCategory === cat ? 'active' : ''}" data-emoji-cat="${esc(cat)}">${esc(cat)}</button>`,
                  )
                  .join('')}
              </div>
              <div class="emoji-grid">
                ${(EMOJI_GROUPS[state.emojiCategory] || [])
                  .map(em => `<button type="button" class="emoji-item" data-emoji-pick="${esc(em)}">${em}</button>`)
                  .join('')}
              </div>
            </div>`
            : ''
        }

        <form class="chat-composer" id="chat-compose-form">
          <div class="chat-input-wrap">
            <button
              type="button"
              class="emoji-toggle-btn ${state.showEmojiPicker ? 'active' : ''}"
              id="btn-toggle-emoji"
              title="Emoji"
            >
              ${ICONS.smile}
            </button>
            <input
              id="chat-compose-input"
              class="chat-input"
              placeholder="Message"
              value="${esc(state.chatDraft)}"
              autocomplete="off"
            />
          </div>
          <button class="chat-send-btn" type="submit" title="Send">${ICONS.send}</button>
        </form>

        ${renderIncomingOverlay()}
        ${renderActiveCallOverlay()}
        ${renderToast()}
      </div>
    `;
  }

  function renderContactsTab() {
    const q = state.contactFilter.trim().toLowerCase();
    const list = state.contacts.filter(
      c => !q || c.displayName.toLowerCase().includes(q) || c.phoneNumber.toLowerCase().includes(q),
    );
    return `
      <div class="scroll-area">
        <div class="quick-row" style="margin-bottom:12px;">
          <input
            id="contact-filter-input"
            class="input"
            placeholder="Filter contacts by name or phone..."
            value="${esc(state.contactFilter)}"
          />
          <button class="call-pill" id="btn-open-search" title="Search Registered Users">${ICONS.userPlus}</button>
        </div>
        ${
          list.length
            ? list.map(c => renderUserRow(c, { showRemove: true })).join('')
            : `<div class="empty-state">${state.contacts.length ? 'No contacts match your filter.' : 'Your contact list is empty. Tap + to search registered numbers.'}</div>`
        }
      </div>
    `;
  }

  function renderRecentTab() {
    return `
      <div class="scroll-area">
        <div class="section-header" style="margin-top:0;">
          <span class="section-title">Recent Calls</span>
          <span class="section-link" style="color:var(--text-secondary);">${state.history.length} calls</span>
        </div>
        ${
          state.history.length
            ? state.history
                .map(h => {
                  const statusColor =
                    h.status === 'missed' || h.status === 'rejected'
                      ? 'color:var(--danger);'
                      : 'color:var(--primary-light);';
                  const timeStr = new Date(h.startedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  const durStr = h.durationSeconds > 0 ? ` • ${formatDuration(h.durationSeconds)}` : '';
                  return `
                    <div class="user-card">
                      ${renderAvatar(h.peerName, 44, false, false)}
                      <div class="user-info">
                        <div class="user-name">${esc(h.peerName)}</div>
                        <div class="user-phone">${esc(formatPhone(h.peerPhone))}</div>
                        <div class="user-status" style="${statusColor}">
                          ${h.direction === 'outgoing' ? 'Outgoing' : 'Incoming'} • ${esc(h.status)}${durStr} • ${timeStr}
                        </div>
                      </div>
                      <div class="card-actions">
                        <button class="mini-btn danger" data-del-history="${esc(h.callId)}" title="Delete">${ICONS.trash}</button>
                        <button class="mini-btn" data-callback-id="${esc(h.callId)}" title="Call Back">
                          ${h.type === 'video' ? ICONS.video : ICONS.phone}
                        </button>
                      </div>
                    </div>
                  `;
                })
                .join('')
            : `<div class="empty-state">No recent calls yet. Your outgoing, incoming, and missed calls appear here automatically.</div>`
        }
      </div>
    `;
  }

  function renderSettingsTab() {
    return `
      <div class="scroll-area">
        <div class="card" style="margin-bottom:14px;display:flex;align-items:center;gap:12px;">
          ${renderAvatar(state.user.displayName, 54, true, true)}
          <div class="user-info">
            <div class="user-name" style="font-size:16px;">${esc(state.user.displayName)}</div>
            <div class="user-phone">${esc(formatPhone(state.user.phoneNumber))}</div>
            <div class="user-status online">${esc(state.user.about)}</div>
          </div>
        </div>

        <form class="card" id="profile-form" style="margin-bottom:14px;">
          <label class="field-label">Display Name</label>
          <input id="set-name" class="input" style="margin-bottom:12px;" value="${esc(state.user.displayName)}" />
          <label class="field-label">About</label>
          <input id="set-about" class="input" style="margin-bottom:14px;" value="${esc(state.user.about)}" />
          <button class="btn-primary" type="submit">Save Profile</button>
        </form>

        <div class="card" style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div style="font-size:14px;font-weight:600;">Ringtone &amp; Dial Tone</div>
            <div style="font-size:12px;color:var(--text-secondary);">Play audio tone during calls</div>
          </div>
          <button class="shell-btn ${state.settings.ringtoneEnabled ? 'active' : ''}" id="btn-toggle-ringtone">
            ${state.settings.ringtoneEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <button class="btn-primary" style="background:var(--danger-muted);color:var(--danger);" id="btn-logout">
          ${ICONS.logout} Switch / Sign Out Number
        </button>
      </div>
    `;
  }

  function renderSearchScreen() {
    const contactSet = new Set(state.contacts.map(c => c.uid));
    return `
      <div class="app-root">
        <div class="sub-header">
          <button class="icon-btn" id="btn-search-back">${ICONS.back}</button>
          <div class="sub-title">Search by Mobile Number</div>
        </div>
        <div class="scroll-area">
          <form class="quick-row" id="search-form" style="margin-bottom:14px;">
            <input
              id="search-query-input"
              class="input"
              placeholder="Enter number or name..."
              value="${esc(state.searchQuery)}"
            />
            <button class="call-pill" type="submit">${ICONS.search}</button>
          </form>
          ${
            state.searching
              ? `<div class="empty-state">Searching...</div>`
              : state.searchResults.length
                ? state.searchResults
                    .map(u =>
                      renderUserRow(u, {
                        showAdd: true,
                        isAdded: contactSet.has(u.uid),
                      }),
                    )
                    .join('')
                : `<div class="empty-state">${
                    state.hasSearched
                      ? 'No registered ConnectCall user matched that search.'
                      : 'Enter a registered user’s mobile number or name to find and call them.'
                  }</div>`
          }
        </div>
        ${renderIncomingOverlay()}
        ${renderActiveCallOverlay()}
        ${renderToast()}
      </div>
    `;
  }

  function renderIncomingOverlay() {
    const inc = state.incomingCall;
    if (!inc) return '';
    return `
      <div class="call-overlay">
        <div class="call-top">
          <span class="call-tag">
            ${inc.callType === 'video' ? ICONS.video : ICONS.phone}
            Incoming ConnectCall ${inc.callType === 'video' ? 'Video' : 'Audio'}
          </span>
        </div>

        <div class="call-center">
          <div class="pulse-wrap active">
            <div class="pulse-ring"></div>
            <div class="pulse-ring delay"></div>
            ${renderAvatar(inc.callerName, 126, true, false)}
          </div>
          <div class="call-peer-name">${esc(inc.callerName)}</div>
          <div class="call-peer-phone">${esc(formatPhone(inc.callerPhone))}</div>
        </div>

        <div class="call-controls" style="gap:54px;">
          <div class="ctrl-group">
            <button class="ctrl-btn end" id="btn-reject-call">${ICONS.phoneOff}</button>
            <span class="ctrl-label">Decline</span>
          </div>
          <div class="ctrl-group">
            <button class="ctrl-btn accept" id="btn-accept-call">
              ${inc.callType === 'video' ? ICONS.video : ICONS.phone}
            </button>
            <span class="ctrl-label">Accept</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderActiveCallOverlay() {
    const c = state.activeCall;
    if (!c) return '';
    const statusText = getCallStatusLabel(c);
    const isVideo = c.callType === 'video';

    return `
      <div class="call-overlay">
        <div class="call-top">
          <span class="call-tag">ConnectCall ${isVideo ? 'Video' : 'Audio'}</span>
          <div class="call-timer" id="active-call-timer">${esc(statusText)}</div>
        </div>

        ${
          isVideo
            ? `
            <div class="video-stage">
              ${c.isScreenSharing ? `<div class="screen-badge">${ICONS.screenShare} Sharing screen</div>` : ''}
              <video id="remote-video-el" class="remote-video ${c.fitContain ? 'contain' : ''}" autoplay playsinline muted title="Tap to toggle Fit/Fill"></video>
              <video id="local-video-el" class="local-video" autoplay playsinline muted></video>
            </div>
            <div style="text-align:center;margin-bottom:8px;">
              <div class="call-peer-name" style="font-size:18px;">${esc(c.peerName)}</div>
              <div class="call-peer-phone">${esc(formatPhone(c.peerPhone))}</div>
              <div id="active-audio-diag" style="font-size:11px;color:var(--text-secondary);margin-top:4px;"></div>
              <button class="toast-action" id="btn-enable-sound" style="margin:8px auto 0;display:${c.audioBlocked ? 'inline-flex' : 'none'}">Tap to Enable Sound</button>
              <div class="call-warning" id="active-call-warning" style="display:${c.warning ? 'block' : 'none'}">${esc(c.warning || '')}</div>
            </div>`
            : `
            <div class="call-center">
              <div class="pulse-wrap ${c.status === 'ringing' ? 'active' : ''}">
                <div class="pulse-ring"></div>
                <div class="pulse-ring delay"></div>
                ${renderAvatar(c.peerName, 128, false, false)}
              </div>
              <div class="call-peer-name">${esc(c.peerName)}</div>
              <div class="call-peer-phone">${esc(formatPhone(c.peerPhone))}</div>
              <div id="active-audio-diag" style="font-size:11px;color:var(--text-secondary);margin-top:6px;"></div>
              <button class="toast-action" id="btn-enable-sound" style="margin-top:8px;display:${c.audioBlocked ? 'inline-flex' : 'none'}">Tap to Enable Sound</button>
              <div class="call-warning" id="active-call-warning" style="display:${c.warning ? 'block' : 'none'}">${esc(c.warning || '')}</div>
            </div>`
        }

        <div class="call-controls ${isVideo ? 'video-controls' : ''}">
          <div class="ctrl-group">
            <button class="ctrl-btn ${c.isMuted ? 'active' : ''}" id="btn-mute-call">
              ${c.isMuted ? ICONS.micOff : ICONS.mic}
            </button>
            <span class="ctrl-label">${c.isMuted ? 'Unmute' : 'Mute'}</span>
          </div>

          ${
            isVideo
              ? `
              <div class="ctrl-group">
                <button class="ctrl-btn ${c.isCameraOff ? 'active' : ''}" id="btn-camera-call">
                  ${c.isCameraOff ? ICONS.videoOff : ICONS.video}
                </button>
                <span class="ctrl-label">${c.isCameraOff ? 'Cam Off' : 'Video'}</span>
              </div>

              <div class="ctrl-group">
                <button class="ctrl-btn ${c.isScreenSharing ? 'sharing' : ''}" id="btn-screenshare-call">
                  ${ICONS.screenShare}
                </button>
                <span class="ctrl-label">${c.isScreenSharing ? 'Stop' : 'Share'}</span>
              </div>`
              : ''
          }

          <div class="ctrl-group">
            <button class="ctrl-btn ${c.isSpeakerOn ? 'active' : ''}" id="btn-speaker-call">
              ${c.isSpeakerOn ? ICONS.volume : ICONS.volumeOff}
            </button>
            <span class="ctrl-label">Speaker</span>
          </div>

          <div class="ctrl-group">
            <button class="ctrl-btn end" id="btn-end-call">${ICONS.phoneOff}</button>
            <span class="ctrl-label">End</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderToast() {
    if (!state.toast) return '';
    return `
      <div class="toast ${state.toast.isError ? 'error' : ''}">
        <div>${esc(state.toast.message)}</div>
        ${
          state.toast.actionLabel
            ? `<button class="toast-action" id="btn-toast-action">${esc(state.toast.actionLabel)}</button>`
            : ''
        }
      </div>
    `;
  }

  function bindOverlayEvents() {
    const acceptBtn = document.getElementById('btn-accept-call');
    if (acceptBtn) acceptBtn.onclick = acceptIncomingCall;

    const rejectBtn = document.getElementById('btn-reject-call');
    if (rejectBtn) rejectBtn.onclick = rejectIncomingCall;

    const endBtn = document.getElementById('btn-end-call');
    if (endBtn) endBtn.onclick = () => endActiveCall();

    const muteBtn = document.getElementById('btn-mute-call');
    if (muteBtn && state.activeCall) {
      muteBtn.onclick = () => {
        state.activeCall.isMuted = !state.activeCall.isMuted;
        if (localStream) {
          localStream.getAudioTracks().forEach(t => {
            t.enabled = !state.activeCall.isMuted;
          });
        }
        renderApp();
      };
    }

    const speakerBtn = document.getElementById('btn-speaker-call');
    if (speakerBtn && state.activeCall) {
      speakerBtn.onclick = () => {
        state.activeCall.isSpeakerOn = !state.activeCall.isSpeakerOn;
        unlockAudioOutput();
        attachStreamsToDom();
        renderApp();
      };
    }

    const camBtn = document.getElementById('btn-camera-call');
    if (camBtn && state.activeCall) {
      camBtn.onclick = () => {
        state.activeCall.isCameraOff = !state.activeCall.isCameraOff;
        if (localStream) {
          localStream.getVideoTracks().forEach(t => {
            t.enabled = !state.activeCall.isCameraOff;
          });
        }
        renderApp();
      };
    }

    const shareBtn = document.getElementById('btn-screenshare-call');
    if (shareBtn && state.activeCall) {
      shareBtn.onclick = toggleScreenShare;
    }

    const remoteVideoEl = document.getElementById('remote-video-el');
    if (remoteVideoEl && state.activeCall) {
      remoteVideoEl.onclick = () => {
        state.activeCall.fitContain = !state.activeCall.fitContain;
        remoteVideoEl.classList.toggle('contain', state.activeCall.fitContain);
      };
    }

    const enableSoundBtn = document.getElementById('btn-enable-sound');
    if (enableSoundBtn && state.activeCall) {
      enableSoundBtn.onclick = () => {
        state.activeCall.audioBlocked = false;
        unlockAudioOutput();
        attachedAudioTrackIds = '';
        attachStreamsToDom();
        syncCallOverlayStatus();
      };
    }

    const toastAction = document.getElementById('btn-toast-action');
    if (toastAction && state.toast?.onAction) {
      toastAction.onclick = state.toast.onAction;
    }

    attachStreamsToDom();
  }

  function bindUserListActions() {
    root.querySelectorAll('[data-chat-uid]').forEach(btn => {
      btn.onclick = () => {
        const uid = btn.getAttribute('data-chat-uid');
        const target =
          state.contacts.find(u => u.uid === uid) ||
          state.directory.find(u => u.uid === uid) ||
          state.searchResults.find(u => u.uid === uid);
        if (target) openChat(target);
      };
    });

    root.querySelectorAll('[data-open-chat]').forEach(btn => {
      btn.onclick = () => {
        const uid = btn.getAttribute('data-open-chat');
        const thread = state.chats.find(c => c.peer.uid === uid);
        if (thread) openChat(thread.peer);
      };
    });

    root.querySelectorAll('[data-call-audio]').forEach(btn => {
      btn.onclick = () => {
        const uid = btn.getAttribute('data-call-audio');
        const target =
          state.contacts.find(u => u.uid === uid) ||
          state.directory.find(u => u.uid === uid) ||
          state.searchResults.find(u => u.uid === uid);
        if (target) {
          startCall({
            calleeUid: target.uid,
            peerName: target.displayName,
            peerPhone: target.phoneNumber,
            callType: 'audio',
          });
        }
      };
    });

    root.querySelectorAll('[data-call-video]').forEach(btn => {
      btn.onclick = () => {
        const uid = btn.getAttribute('data-call-video');
        const target =
          state.contacts.find(u => u.uid === uid) ||
          state.directory.find(u => u.uid === uid) ||
          state.searchResults.find(u => u.uid === uid);
        if (target) {
          startCall({
            calleeUid: target.uid,
            peerName: target.displayName,
            peerPhone: target.phoneNumber,
            callType: 'video',
          });
        }
      };
    });

    root.querySelectorAll('[data-add-uid]').forEach(btn => {
      btn.onclick = async () => {
        const targetUid = btn.getAttribute('data-add-uid');
        try {
          await api('/api/contacts', {
            method: 'POST',
            body: JSON.stringify({ uid: state.user.uid, targetUid }),
          });
          await loadUserData();
          showToast('Added to contacts.');
        } catch (err) {
          showToast(err.message, { isError: true });
        }
      };
    });

    root.querySelectorAll('[data-remove-uid]').forEach(btn => {
      btn.onclick = async () => {
        const contactUid = btn.getAttribute('data-remove-uid');
        await api('/api/contacts', {
          method: 'DELETE',
          body: JSON.stringify({ uid: state.user.uid, contactUid }),
        }).catch(() => {});
        await loadUserData();
      };
    });

    root.querySelectorAll('[data-del-history]').forEach(btn => {
      btn.onclick = async () => {
        const callId = btn.getAttribute('data-del-history');
        await api(`/api/calls/history/${encodeURIComponent(callId)}?uid=${encodeURIComponent(state.user.uid)}`, {
          method: 'DELETE',
        }).catch(() => {});
        await loadUserData();
      };
    });

    root.querySelectorAll('[data-callback-id]').forEach(btn => {
      btn.onclick = () => {
        const callId = btn.getAttribute('data-callback-id');
        const h = state.history.find(item => item.callId === callId);
        if (h) {
          startCall({
            calleeUid: h.peerUid,
            peerName: h.peerName,
            peerPhone: h.peerPhone,
            callType: h.type,
          });
        }
      };
    });
  }

  function renderApp() {
    if (!state.user) {
      root.innerHTML = renderLoginScreen();
      const form = document.getElementById('login-form');
      form.onsubmit = async e => {
        e.preventDefault();
        const cc = document.getElementById('login-cc').value.trim() || '+91';
        const phone = document.getElementById('login-phone').value.trim();
        const name = document.getElementById('login-name').value.trim();
        const btn = document.getElementById('login-submit');
        btn.disabled = true;
        btn.textContent = 'Connecting...';
        try {
          await loginWithPhone(phone.startsWith('+') ? phone : `${cc}${phone}`, name);
        } catch (err) {
          showToast(err.message, { isError: true });
          btn.disabled = false;
          btn.textContent = 'Continue to ConnectCall';
        }
      };
      bindOverlayEvents();
      return;
    }

    if (state.subScreen === 'search') {
      root.innerHTML = renderSearchScreen();
      document.getElementById('btn-search-back').onclick = () => {
        state.subScreen = null;
        renderApp();
      };
      const searchInput = document.getElementById('search-query-input');
      searchInput.oninput = e => {
        state.searchQuery = e.target.value;
      };
      document.getElementById('search-form').onsubmit = async e => {
        e.preventDefault();
        if (!state.searchQuery.trim()) return;
        state.searching = true;
        state.hasSearched = true;
        renderApp();
        try {
          const res = await api(
            `/api/users/search?q=${encodeURIComponent(state.searchQuery)}&excludeUid=${encodeURIComponent(state.user.uid)}`,
          );
          state.searchResults = res.users || [];
        } catch (err) {
          showToast(err.message, { isError: true });
        } finally {
          state.searching = false;
          renderApp();
        }
      };
      bindUserListActions();
      bindOverlayEvents();
      return;
    }

    if (state.subScreen === 'chat' && state.activeChatPeer) {
      root.innerHTML = renderChatScreen();
      document.getElementById('btn-chat-back').onclick = () => {
        state.subScreen = null;
        state.activeChatPeer = null;
        state.tab = 'chats';
        renderApp();
      };
      document.getElementById('btn-chat-audio').onclick = () => {
        startCall({
          calleeUid: state.activeChatPeer.uid,
          peerName: state.activeChatPeer.displayName,
          peerPhone: state.activeChatPeer.phoneNumber,
          callType: 'audio',
        });
      };
      document.getElementById('btn-chat-video').onclick = () => {
        startCall({
          calleeUid: state.activeChatPeer.uid,
          peerName: state.activeChatPeer.displayName,
          peerPhone: state.activeChatPeer.phoneNumber,
          callType: 'video',
        });
      };
      const chatInput = document.getElementById('chat-compose-input');
      chatInput.oninput = e => {
        state.chatDraft = e.target.value;
        notifyTyping();
      };
      const emojiToggle = document.getElementById('btn-toggle-emoji');
      if (emojiToggle) {
        emojiToggle.onclick = () => {
          state.showEmojiPicker = !state.showEmojiPicker;
          renderApp();
          const el = document.getElementById('chat-compose-input');
          if (el) el.focus();
        };
      }
      root.querySelectorAll('[data-emoji-cat]').forEach(btn => {
        btn.onclick = () => {
          state.emojiCategory = btn.getAttribute('data-emoji-cat');
          renderApp();
        };
      });
      root.querySelectorAll('[data-emoji-pick]').forEach(btn => {
        btn.onclick = () => {
          const emoji = btn.getAttribute('data-emoji-pick') || '';
          const input = document.getElementById('chat-compose-input');
          if (input) {
            const start = input.selectionStart ?? state.chatDraft.length;
            const end = input.selectionEnd ?? state.chatDraft.length;
            state.chatDraft =
              state.chatDraft.slice(0, start) + emoji + state.chatDraft.slice(end);
            input.value = state.chatDraft;
            input.focus();
            const pos = start + emoji.length;
            input.setSelectionRange(pos, pos);
          } else {
            state.chatDraft += emoji;
          }
          notifyTyping();
        };
      });
      document.getElementById('chat-compose-form').onsubmit = e => {
        e.preventDefault();
        state.showEmojiPicker = false;
        sendChatMessage(state.chatDraft);
      };
      const listEl = document.getElementById('chat-messages-list');
      if (listEl) listEl.scrollTop = listEl.scrollHeight;
      bindOverlayEvents();
      return;
    }

    const totalUnread = state.chats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);

    let bodyHtml = '';
    if (state.tab === 'home') bodyHtml = renderHomeTab();
    else if (state.tab === 'chats') bodyHtml = renderChatsTab();
    else if (state.tab === 'contacts') bodyHtml = renderContactsTab();
    else if (state.tab === 'recent') bodyHtml = renderRecentTab();
    else bodyHtml = renderSettingsTab();

    root.innerHTML = `
      <div class="app-root">
        <header class="app-topbar">
          <div>
            <div class="brand-name">ConnectCall</div>
            <div class="brand-sub">${esc(formatPhone(state.user.phoneNumber))} • Online</div>
          </div>
          <div class="topbar-actions">
            <button class="icon-btn" id="btn-top-search" title="Search Users">${ICONS.search}</button>
            <button id="btn-top-avatar" title="Profile & Settings">
              ${renderAvatar(state.user.displayName, 36, true, true)}
            </button>
          </div>
        </header>

        ${bodyHtml}

        <nav class="tab-bar">
          <button class="tab-btn ${state.tab === 'home' ? 'active' : ''}" data-tab="home">
            ${ICONS.home}<span>Home</span>
          </button>
          <button class="tab-btn ${state.tab === 'chats' ? 'active' : ''}" data-tab="chats">
            ${ICONS.chat}<span>Chats</span>
            ${totalUnread > 0 ? `<span class="tab-badge">${totalUnread}</span>` : ''}
          </button>
          <button class="tab-btn ${state.tab === 'contacts' ? 'active' : ''}" data-tab="contacts">
            ${ICONS.users}<span>Contacts</span>
          </button>
          <button class="tab-btn ${state.tab === 'recent' ? 'active' : ''}" data-tab="recent">
            ${ICONS.clock}<span>Recent</span>
          </button>
          <button class="tab-btn ${state.tab === 'settings' ? 'active' : ''}" data-tab="settings">
            ${ICONS.settings}<span>Settings</span>
          </button>
        </nav>

        ${renderIncomingOverlay()}
        ${renderActiveCallOverlay()}
        ${renderToast()}
      </div>
    `;

    document.getElementById('btn-top-search').onclick = () => {
      state.subScreen = 'search';
      renderApp();
    };
    document.getElementById('btn-top-avatar').onclick = () => {
      state.tab = 'settings';
      renderApp();
    };

    root.querySelectorAll('[data-tab]').forEach(btn => {
      btn.onclick = () => {
        state.tab = btn.getAttribute('data-tab');
        renderApp();
      };
    });

    if (state.tab === 'chats') {
      const btnNew = document.getElementById('btn-chats-find');
      if (btnNew) {
        btnNew.onclick = () => {
          state.subScreen = 'search';
          renderApp();
        };
      }
    }

    if (state.tab === 'home') {
      const qInput = document.getElementById('quick-dial-input');
      qInput.oninput = e => {
        state.quickDial = e.target.value;
      };
      const triggerQuick = type => {
        const normalized = normalizePhone(state.quickDial);
        if (!/^\+[1-9]\d{6,14}$/.test(normalized)) {
          showToast('Enter a valid mobile number (e.g. +919876543211).', { isError: true });
          return;
        }
        startCall({
          calleePhone: normalized,
          peerName: normalized,
          peerPhone: normalized,
          callType: type,
        });
      };
      document.getElementById('btn-quick-audio').onclick = () => triggerQuick('audio');
      document.getElementById('btn-quick-video').onclick = () => triggerQuick('video');
      document.getElementById('link-find-users').onclick = () => {
        state.subScreen = 'search';
        renderApp();
      };
    }

    if (state.tab === 'contacts') {
      const filterInput = document.getElementById('contact-filter-input');
      filterInput.oninput = e => {
        state.contactFilter = e.target.value;
        renderApp();
        const el = document.getElementById('contact-filter-input');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      };
      document.getElementById('btn-open-search').onclick = () => {
        state.subScreen = 'search';
        renderApp();
      };
    }

    if (state.tab === 'settings') {
      document.getElementById('profile-form').onsubmit = async e => {
        e.preventDefault();
        const displayName = document.getElementById('set-name').value.trim();
        const about = document.getElementById('set-about').value.trim();
        try {
          const res = await api('/api/users/profile', {
            method: 'POST',
            body: JSON.stringify({ uid: state.user.uid, displayName, about }),
          });
          state.user = res.user;
          showToast('Profile updated.');
          renderApp();
        } catch (err) {
          showToast(err.message, { isError: true });
        }
      };
      document.getElementById('btn-toggle-ringtone').onclick = () => {
        state.settings.ringtoneEnabled = !state.settings.ringtoneEnabled;
        saveSettings();
        renderApp();
      };
      document.getElementById('btn-logout').onclick = () => {
        cleanupWebRTC();
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        sessionStorage.removeItem(STORAGE_UID_KEY);
        state.user = null;
        state.contacts = [];
        state.history = [];
        renderApp();
      };
    }

    bindUserListActions();
    bindOverlayEvents();
  }

  window.addEventListener('message', event => {
    if (!event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'AUTO_LOGIN' && event.data.phoneNumber) {
      loginWithPhone(event.data.phoneNumber).catch(err => {
        showToast(err.message, { isError: true });
      });
    }
  });

  async function bootstrap() {
    const savedUid = sessionStorage.getItem(STORAGE_UID_KEY);
    if (savedUid) {
      try {
        const res = await api(`/api/users/${encodeURIComponent(savedUid)}`);
        state.user = res.user;
        connectSse();
        await loadUserData();
      } catch {
        sessionStorage.removeItem(STORAGE_UID_KEY);
      }
    }
    renderApp();
  }

  bootstrap();
})();
