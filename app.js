/* Video guestbook kiosk app. Plain JavaScript, no build step. */
(() => {
  'use strict';
  const C = window.GUESTBOOK_CONFIG;
  const THEMES = window.GUESTBOOK_THEMES;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const params = new URLSearchParams(location.search);
  const REMOTE = params.get('remote') === '1';
  const STORE_KEY = 'guestbook.settings.v3';

  // ---------- Settings ----------
  const base = Object.assign({}, C.defaults, {
    theme: THEMES[C.theme] ? C.theme : 'corporate', eventName: C.eventName, audience: C.audience || 'the hosts',
    subtitle: C.subtitle || '', eventDate: C.eventDate || '', accent: C.accent || '', logo: '', promptsText: (C.prompts || []).join('\n'),
    caller: (C.call || {}).caller || '', callColour: (C.call || {}).colour || 'jade', lang: (C.call || {}).language || 'en', ringSound: false,
  });
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) {}
  const S = Object.assign({}, base, REMOTE ? {} : saved);
  if (REMOTE) { S.kiosk = false; S.pickup = 'off'; } // guests on their own phone have no handset to pick up
  // A guest who scanned the code on a device running The Call gets that same call on their phone.
  if (REMOTE && params.get('t') === 'call') {
    const g = (k, d) => (params.get(k) || d || '').slice(0, 80);
    S.theme = 'call'; S.eventName = g('e', S.eventName); S.subtitle = g('s', ''); S.audience = g('a', S.audience); S.caller = g('w', ''); S.callColour = g('c', S.callColour); S.lang = g('l', S.lang);
  }
  if (!THEMES[S.theme]) S.theme = 'corporate';
  const CALL = window.GUESTBOOK_CALL;
  if (!CALL.colours[S.callColour]) S.callColour = 'jade';
  if (!CALL.strings[S.lang]) S.lang = 'en';
  const saveSettings = () => { if (REMOTE) return; try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { alert('Could not save settings — the logo may be too large.'); } };
  const T = () => THEMES[S.theme] || THEMES.corporate;
  const isCall = () => S.theme === 'call';
  const accent = () => isCall() ? CALL.colours[S.callColour].key : S.accent || T().accent;
  // Wording for The Call, in the guest's language. Other styles keep their own text.
  let lang = S.lang;
  const tr = (k, ...a) => { const v = CALL.strings[lang][k] || CALL.strings.en[k]; return typeof v === 'function' ? v(...a) : v; };
  const who = () => S.audience === 'the organisers' ? tr('hosts') : S.audience;

  const QUALITY = {
    saver: { long: 854, vbps: 1000000, label: 'Saver', sub: '≈6 MB/min' },
    standard: { long: 1280, vbps: 2500000, label: 'Standard', sub: '≈15 MB/min' },
    high: { long: 1920, vbps: 3500000, label: 'High', sub: '≈26 MB/min' },
  };
  const MAX_VIDEO_BYTES = 99 * 1024 * 1024; // Cloudinary free plan: 100 MB per video

  // ---------- Helpers ----------
  const fmt = (sec) => { const t = Math.max(0, Math.floor(sec)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  const uid = (n = 20) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map((x) => a[x % a.length]).join(''); };
  const sizeLabel = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const dateLabel = () => S.eventDate || new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const maxLabel = () => S.maxSeconds >= 60 ? (Math.round(S.maxSeconds / 6) / 10) + ' min' : S.maxSeconds + ' s';
  const todayKey = () => 'guestbook.count.' + new Date().toISOString().slice(0, 10);
  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const fill = (s) => String(s || '').replace(/\{audience\}/g, S.audience).replace(/\{Audience\}/g, cap(S.audience)).replace(/\{event\}/g, S.eventName);
  const fillHtml = (s) => String(s || '').replace(/\{audience\}/g, esc(S.audience)).replace(/\{Audience\}/g, esc(cap(S.audience)));
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const timers = {};
  const clearTimer = (k) => { if (timers[k]) { clearTimeout(timers[k]); clearInterval(timers[k]); timers[k] = null; } };
  const ctxEsc = (v) => String(v || '').replace(/([|=\\])/g, '\\$1').slice(0, 200);
  const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const qrInto = (el, text) => { try { const q = qrcode(0, 'M'); q.addData(text); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { el.textContent = ''; } };

  // ---------- Logo ----------
  let logoImg = null;
  function loadLogo() {
    logoImg = null;
    const src = S.logo || C.logoUrl;
    if (!src) return;
    const im = new Image();
    if (!src.startsWith('data:')) im.crossOrigin = 'anonymous';
    im.onload = () => { logoImg = im; };
    im.src = src;
  }

  // ---------- Offline queue (IndexedDB) ----------
  const Q = (() => {
    let dbp;
    const db = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('guestbook', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('queue', { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('queue', mode); const out = fn(t.objectStore('queue')); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
    return { put: (i) => tx('readwrite', (s) => s.put(i)), del: (id) => tx('readwrite', (s) => s.delete(id)), all: () => tx('readonly', (s) => s.getAll()).then((x) => x || []) };
  })();

  // ---------- Uploader ----------
  const listeners = new Set();
  const emit = (id, status, extra) => listeners.forEach((fn) => fn(id, status, extra));
  const U = {
    busy: false,
    async kick() {
      if (U.busy) return;
      if (!navigator.onLine) { (await Q.all()).forEach((i) => i.status !== 'failed' && emit(i.id, 'waiting')); renderStaff(); return; }
      U.busy = true;
      try {
        for (;;) {
          const items = (await Q.all()).filter((i) => i.status !== 'failed').sort((a, b) => a.createdAt - b.createdAt);
          if (!items.length) break;
          const it = items[0];
          try { await uploadOne(it); await Q.del(it.id); emit(it.id, 'done'); }
          catch (e) {
            if (e.permanent) { it.status = 'failed'; it.error = e.message; await Q.put(it); emit(it.id, 'failed', e.message); }
            else { (await Q.all()).forEach((i) => i.status !== 'failed' && emit(i.id, 'waiting')); break; }
          }
        }
      } finally { U.busy = false; renderStaff(); }
    },
  };
  function uploadOne(it) {
    return new Promise((resolve, reject) => {
      if (it.blob.size > MAX_VIDEO_BYTES) { const e = new Error('Video is larger than the upload limit (' + sizeLabel(MAX_VIDEO_BYTES) + ')'); e.permanent = true; return reject(e); }
      const fd = new FormData();
      fd.append('file', it.blob, it.id + '.' + it.ext);
      fd.append('upload_preset', C.uploadPreset);
      fd.append('public_id', it.id);
      fd.append('context', ['guest=' + ctxEsc(it.name), 'team=' + ctxEsc(it.team), 'kind=video', 'duration=' + Math.round(it.duration || 0), 'consent_share=' + (it.consent ? 'yes' : 'no'), 'event=' + ctxEsc(it.event), 'theme=' + it.theme].join('|'));
      const x = new XMLHttpRequest();
      x.open('POST', 'https://api.cloudinary.com/v1_1/' + encodeURIComponent(C.cloudName) + '/video/upload');
      x.upload.onprogress = (ev) => { if (ev.lengthComputable) emit(it.id, 'uploading', Math.round((ev.loaded / ev.total) * 100)); };
      x.onload = () => {
        if (x.status >= 200 && x.status < 300) return resolve();
        let msg = 'Upload failed (' + x.status + ')';
        try { msg = JSON.parse(x.responseText).error.message || msg; } catch (e) {}
        if (/already exists/i.test(msg)) return resolve();
        const e = new Error(msg); e.permanent = x.status >= 400 && x.status < 500 && x.status !== 408 && x.status !== 429; reject(e);
      };
      x.onerror = x.ontimeout = () => reject(new Error('No connection'));
      x.timeout = 10 * 60 * 1000;
      emit(it.id, 'uploading', 0);
      x.send(fd);
    });
  }
  window.addEventListener('online', () => { U.kick(); renderStaff(); });
  window.addEventListener('offline', () => { U.kick(); renderStaff(); });
  setInterval(() => U.kick(), 30000);

  // ---------- Sounds ----------
  let sfx = null;
  const sfxCtx = () => {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { if (!sfx || sfx.state === 'closed') sfx = new AC(); if (sfx.state === 'suspended') sfx.resume().catch(() => {}); } catch (e) { return null; }
    return sfx;
  };
  const tone = (freq, dur, delay = 0, vol = 0.2, type = 'sine') => {
    const ctx = sfxCtx(); if (!ctx) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05);
  };
  const play = (kind, force) => {
    if (!S.sounds && !force) return;
    if (kind === 'ring') [0, 0.5].forEach((d) => { tone(440, 0.34, d, 0.16); tone(480, 0.34, d, 0.16); });
    else if (kind === 'tick') tone(880, 0.14, 0, 0.22);
    else if (kind === 'go') { tone(1000, 0.6, 0, 0.6, 'sine'); tone(2000, 0.6, 0, 0.08, 'sine'); }
    else if (kind === 'warn') { tone(660, 0.18, 0, 0.2, 'triangle'); tone(880, 0.26, 0.2, 0.2, 'triangle'); }
    else if (kind === 'final') tone(990, 0.1, 0, 0.16, 'square');
    else if (kind === 'end') { tone(1320, 0.18, 0, 0.22); tone(990, 0.18, 0.18, 0.22); tone(660, 0.4, 0.36, 0.22); }
  };
  const clips = { beep: $('#clip-beep'), close: $('#clip-close') };
  const stopClips = () => { clearTimer('clip'); Object.values(clips).forEach((c) => { c.onended = c.onerror = null; c.pause(); }); };
  const playClip = (el, done) => {
    stopClips();
    if (!S.hostMessages || !el) { done && done(); return; }
    let fin = false; const end = () => { if (fin) return; fin = true; el.onended = el.onerror = null; clearTimer('clip'); done && done(); };
    el.onended = end; el.onerror = end; timers.clip = setTimeout(end, 20000);
    try { el.currentTime = 0; } catch (e) {}
    const p = el.play(); if (p && p.catch) p.catch(end);
  };

  // ---------- Media ----------
  const M = { stream: null, camId: '', micId: '', ac: null, raf: 0, heard: false, missing: [] };
  // Remembered devices (per device): { id, label }. Matched by id first, then by name, because some
  // browsers change device ids between visits.
  const matchSaved = (list, saved) => saved ? (list.find((d) => d.deviceId && d.deviceId === saved.id) || list.find((d) => d.label && d.label === saved.label) || null) : null;
  async function resolveSaved() {
    M.missing = [];
    if (!S.cam && !S.mic) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const cams = all.filter((d) => d.kind === 'videoinput'), mics = all.filter((d) => d.kind === 'audioinput');
      const c = matchSaved(cams, S.cam), m = matchSaved(mics, S.mic);
      if (S.cam) { if (c) M.camId = c.deviceId; else { M.camId = ''; M.missing.push('camera “' + (S.cam.label || 'saved') + '”'); } }
      if (S.mic) { if (m) M.micId = m.deviceId; else { M.micId = ''; M.missing.push('microphone “' + (S.mic.label || 'saved') + '”'); } }
    } catch (e) {}
  }
  const live = $('#live');
  $$('.meter').forEach((m) => { for (let i = 0; i < 20; i++) m.appendChild(document.createElement('i')); });

  function stopStream() {
    if (M.raf) cancelAnimationFrame(M.raf); M.raf = 0;
    if (M.ac) { M.ac.close().catch(() => {}); M.ac = null; }
    if (M.stream) M.stream.getTracks().forEach((t) => t.stop());
    M.stream = null; live.srcObject = null;
  }
  const streamOk = () => M.stream && M.stream.getTracks().every((t) => t.readyState === 'live') && M.stream.getVideoTracks().length && M.stream.getAudioTracks().length;

  async function ensureStream(force) {
    if (!force && streamOk()) { attach(); refresh(); return true; }
    stopStream();
    if (!window.isSecureContext) return fail('insecure');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail('unsupported');
    $('#busy').hidden = false; $('#errorLayer').hidden = true;
    await resolveSaved();
    const audio = Object.assign({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }, M.micId ? { deviceId: { exact: M.micId } } : {});
    const video = Object.assign({ width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, M.camId ? { deviceId: { exact: M.camId } } : { facingMode: 'user' });
    try {
      let s;
      try { s = await navigator.mediaDevices.getUserMedia({ audio, video }); }
      catch (e) {
        if ((e.name === 'NotFoundError' || e.name === 'OverconstrainedError') && (M.camId || M.micId)) { M.camId = ''; M.micId = ''; M.missing = ['saved camera or microphone']; s = await navigator.mediaDevices.getUserMedia({ audio: Object.assign({}, audio, { deviceId: undefined }), video: Object.assign({}, video, { deviceId: undefined, facingMode: 'user' }) }); }
        else throw e;
      }
      M.stream = s;
      const vt = s.getVideoTracks()[0], at = s.getAudioTracks()[0];
      if (vt && vt.getSettings) M.camId = vt.getSettings().deviceId || M.camId;
      if (at && at.getSettings) M.micId = at.getSettings().deviceId || M.micId;
      attach(); startMeter(); listDevices();
      $('#busy').hidden = true; refresh();
      return true;
    } catch (e) {
      $('#busy').hidden = true;
      const n = e && e.name;
      return fail(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' ? 'nodevice' : n === 'NotReadableError' ? 'inuse' : 'other');
    }
  }
  function attach() { if (M.stream && live.srcObject !== M.stream) { live.srcObject = M.stream; live.muted = true; live.play().catch(() => {}); } }

  const ERRS = {
    denied: ['Camera or mic blocked', 'Access was not allowed. Open your browser’s site settings, allow the camera and microphone for this page, then try again.'],
    nodevice: ['No camera or microphone', 'A camera and a microphone are both needed. Plug in a webcam or external mic — it will be picked up automatically.'],
    inuse: ['Device is busy', 'Another app is using the camera or microphone. Close it, then try again.'],
    insecure: ['Secure page needed', 'Recording only works on https:// pages. Open the guestbook from its https:// address.'],
    unsupported: ['Recording not supported', 'This browser cannot record video. Use a current version of Chrome, Edge, Safari or Firefox.'],
    other: ['Could not start', 'Something stopped the camera or microphone from starting. Try again or pick another device.'],
  };
  function fail(code) { const loc = isCall() && tr('errs'); const [t, x] = (loc && (loc[code] || loc.other)) || ERRS[code] || ERRS.other; $('#errTitle').textContent = t; $('#errText').textContent = x; M.error = code; refresh(); return false; }

  function startMeter() {
    if (!M.stream || !M.stream.getAudioTracks().length) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      M.ac = new AC();
      const src = M.ac.createMediaStreamSource(M.stream); const an = M.ac.createAnalyser(); an.fftSize = 1024; src.connect(an);
      const buf = new Uint8Array(an.fftSize); let last = 0, lvl = 0;
      const bars = $$('.meter').map((m) => [...m.children]);
      const tick = (t) => {
        an.getByteTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        lvl = Math.max(Math.min(1, Math.sqrt(sum / buf.length) * 4), lvl * 0.86);
        if (lvl > 0.22) M.heard = true;
        if (t - last > 70) {
          last = t; const lit = Math.round(lvl * 20);
          bars.forEach((b) => b.forEach((el, i) => { el.style.background = i < lit ? (i >= 16 ? '#F59E0B' : 'var(--accent)') : ''; }));
          if (!$('#checkLayer').hidden && M.heard) setCheck('mic', 'ok', (M.stream.getAudioTracks()[0].label || 'Microphone') + ' · picking up sound');
        }
        M.raf = requestAnimationFrame(tick);
      };
      M.raf = requestAnimationFrame(tick);
      if (M.ac.state === 'suspended') M.ac.resume().catch(() => {});
    } catch (e) {}
  }

  async function listDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return { cams: [], mics: [] };
    const all = await navigator.mediaDevices.enumerateDevices();
    const cams = all.filter((d) => d.kind === 'videoinput'), mics = all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications');
    const fillSel = (sel, list, label, saved) => {
      sel.innerHTML = '';
      const auto = document.createElement('option'); auto.value = ''; auto.textContent = 'Automatic (' + label.toLowerCase() + ' the device picks)'; sel.appendChild(auto);
      const hit = matchSaved(list, saved);
      list.filter((d) => d.deviceId).forEach((d, i) => { const o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || label + ' ' + (i + 1); if (hit && hit.deviceId === d.deviceId) o.selected = true; sel.appendChild(o); });
      if (saved && !hit) { const o = document.createElement('option'); o.value = '__missing'; o.textContent = (saved.label || label) + ' (not connected)'; o.selected = true; o.disabled = true; sel.appendChild(o); }
    };
    ['#camSel', '#staffCam'].forEach((s) => fillSel($(s), cams, 'Camera', S.cam));
    ['#micSel', '#staffMic'].forEach((s) => fillSel($(s), mics, 'Microphone', S.mic));
    const st = $('#devStatus');
    if (st) {
      const parts = [];
      parts.push(S.cam ? (matchSaved(cams, S.cam) ? 'Camera: ' + S.cam.label : 'Camera “' + S.cam.label + '” is not connected — using the default for now') : 'Camera: automatic');
      parts.push(S.mic ? (matchSaved(mics, S.mic) ? 'Microphone: ' + S.mic.label : 'Microphone “' + S.mic.label + '” is not connected — using the default for now') : 'Microphone: automatic');
      st.textContent = parts.join(' · ');
      st.className = 'notice ' + ((S.cam && !matchSaved(cams, S.cam)) || (S.mic && !matchSaved(mics, S.mic)) ? 'warn' : 'ok');
    }
    return { cams, mics };
  }
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', async () => {
      const { cams, mics } = await listDevices();
      if (state.screen === 'recording') return;
      const camGone = M.camId && !cams.some((c) => c.deviceId === M.camId), micGone = M.micId && !mics.some((m) => m.deviceId === M.micId);
      const wantCam = matchSaved(cams, S.cam), wantMic = matchSaved(mics, S.mic);
      const savedBack = (wantCam && wantCam.deviceId !== M.camId) || (wantMic && wantMic.deviceId !== M.micId);
      if (camGone) M.camId = ''; if (micGone) M.micId = '';
      if (camGone || micGone || savedBack || (!M.stream && ['ready', 'dial'].includes(state.screen))) ensureStream(true);
    });
  }
  function pickDevice(kind, sel) {
    const v = sel.value; if (v === '__missing') return;
    const label = v ? sel.options[sel.selectedIndex].textContent : '';
    if (kind === 'cam') { S.cam = v ? { id: v, label } : null; M.camId = v; } else { S.mic = v ? { id: v, label } : null; M.micId = v; }
    saveSettings(); ensureStream(true).then(() => listDevices());
  }
  ['#camSel', '#staffCam'].forEach((s) => $(s).addEventListener('change', (e) => pickDevice('cam', e.target)));
  ['#micSel', '#staffMic'].forEach((s) => $(s).addEventListener('change', (e) => pickDevice('mic', e.target)));

  // ---------- Screens ----------
  const state = { screen: 'welcome', blob: null, url: '', ext: 'webm', duration: 0, lastId: null, promptIdx: 0 };
  const STEP = { ready: 0, dial: 0, pickup: 1, countdown: 1, recording: 1, review: 2, thanks: 3 };
  const LIVE_SCREENS = ['ready', 'dial', 'pickup', 'countdown', 'recording'];

  function titleFor(sc) {
    const t = T();
    if (isCall()) return esc({ welcome: tr('head', cap(S.caller.trim() || who()), CALL.many(S.caller.trim() || who())), greet: tr('greetTitle'), dial: tr(callQs().length ? 'dialTitle' : 'dialSolo'), countdown: tr($('#cue').dataset.cue === 'beep' ? 'beep' : 'speak'), recording: state.question, review: tr('review'), thanks: tr('saved') }[sc] || '');
    return { welcome: t.title, ready: t.readyTitle, pickup: 'Pick up the phone', countdown: 'Listen for the beep', recording: t.recordingTitle, review: t.reviewTitle, thanks: fillHtml(t.thanksTitle) }[sc] || '';
  }
  function show(screen) {
    if (isCall() && screen === 'ready') screen = 'dial'; // The Call checks the picture while the guest dials
    state.spin = false; setTurn(0); setLamps(0);
    state.screen = screen;
    document.body.dataset.screen = screen;
    if (screen !== 'ready') $('.devices').open = false;
    refresh();
  }
  function refresh() {
    const sc = state.screen, t = T();
    const only = isCall() ? 'call' : 'std';
    $$('[data-show]').forEach((el) => { el.hidden = !el.dataset.show.split(' ').includes(sc) || (!!el.dataset.only && el.dataset.only !== only); });
    if (isCall()) refreshCall();
    $('#title').innerHTML = titleFor(sc);
    $$('#steps div').forEach((d, i) => { d.className = i === STEP[sc] ? 'on' : i < STEP[sc] ? 'done' : ''; });
    const hasVideo = !!(M.stream && M.stream.getVideoTracks().length);
    const liveScreen = LIVE_SCREENS.includes(sc);
    live.hidden = !(hasVideo && (liveScreen || (sc === 'welcome' && S.theme !== 'wedding' && !isCall())));
    $('#heroLayer').classList.toggle('live', !live.hidden);
    $('#playVideo').hidden = sc !== 'review';
    $('#chipReady').hidden = !(hasVideo && !isCall() && (sc === 'welcome' || sc === 'ready'));
    $('#errorLayer').hidden = !(M.error && liveScreen && !hasVideo);
    const showOv = S.overlay && !isCall() && (sc === 'ready' || sc === 'recording');
    $('#ovLower').hidden = !(showOv && t.overlay === 'lowerthird');
    $('#ovBanner').hidden = !(showOv && t.overlay === 'sticker');
    $('#ovNames').hidden = !(showOv && t.overlay === 'names');
    $('#recPill').hidden = sc !== 'recording' || isCall();
    $('#cue').hidden = isCall() || !['pickup', 'countdown'].includes(sc);
    $$('#callSteps li').forEach((li) => { const k = li.dataset.call; li.className = k === sc ? 'on' : k === 'pickup' && sc === 'countdown' ? 'done' : ''; if (k === 'pickup') li.hidden = !S.pickup || S.pickup === 'off'; });
    if (sc !== 'recording') { $('#warnBanner').hidden = true; $('#callWarn').hidden = true; $('#finalNum').hidden = true; }
    $('#promptCard').hidden = isCall() || sc !== 'recording' || !S.prompts || !prompts().length;
    $('#startBtn').disabled = !streamOk();
    $('#teamField').hidden = !t.teamField;
    const nm = ($('#guestName').value || '').trim();
    $('#caption').textContent = nm ? 'From ' + nm : 'A note for ' + S.audience;
    $('#limitHint').textContent = 'Up to ' + maxLabel();
    $('#ctaSub').textContent = 'Up to ' + maxLabel();
  }

  function applyTheme() {
    const t = T();
    document.body.dataset.theme = S.theme;
    document.documentElement.style.setProperty('--accent', accent());
    document.body.classList.toggle('kiosk', !!S.kiosk && !REMOTE);
    $$('[data-bind="eventName"]').forEach((el) => { el.textContent = S.eventName; });
    $$('[data-bind="subtitle"]').forEach((el) => { el.textContent = S.subtitle; el.hidden = !S.subtitle; });
    $$('[data-bind="audience"]').forEach((el) => { el.textContent = S.audience; });
    $$('[data-bind="date"]').forEach((el) => { el.textContent = dateLabel(); });
    document.title = 'Moments · ' + S.eventName;
    const logo = S.logo || C.logoUrl;
    $('#logoImg').hidden = !logo; if (logo) $('#logoImg').src = logo; else $('#logoImg').removeAttribute('src');
    $('#logoPh').hidden = true;
    $('#logoBox').hidden = !logo || S.theme === 'party';
    $('#ovLogo').hidden = !logo; if (logo) $('#ovLogo').src = logo;
    $('#badge').hidden = S.theme !== 'party'; $('#badge').textContent = S.eventName + (S.eventDate ? ' · ' + S.eventDate : '');
    $('#eventBox').hidden = S.theme === 'party' || isCall();
    $('#stageText').innerHTML = fillHtml(t.stageText);
    $('#heroArt').innerHTML = (window.GUESTBOOK_ART || {})[t.art] || '';
    $('#lead').textContent = fill(t.lead);
    $('#ctaText').textContent = t.cta;
    $('#chips').innerHTML = t.chips.map((c) => '<span>' + esc(c) + '</span>').join(''); $('#chips').hidden = !t.chips.length;
    $('#remoteTitle').textContent = t.remoteTitle; $('#remoteText').textContent = t.remoteText;
    $('#shareNote').textContent = 'Messages are shared with ' + S.audience + '. You choose about wider sharing before you send.';
    $('#consentText').textContent = fill(t.consent); $('#consentHint').textContent = fill(t.consentHint);
    $('#thanksStage').textContent = fill(t.thanksStage);
    $('#promptLab').textContent = S.theme === 'party' ? 'Stuck? Try this' : 'Need an idea?';
    $('#nextLabel').textContent = S.theme === 'party' ? 'Shuffle' : 'Next'; $('#nextIcon').setAttribute('href', S.theme === 'party' ? '#i-dice' : '#i-arrow');
    loadLogo();
    applyCall();
    refresh();
  }

  // ---------- "The Call" style ----------
  const hostVideo = $('#hostVideo');
  const G = { kind: '', url: '' }; // the hosts' greeting: '' | 'video' | 'image'
  const callQs = () => { if (!S.prompts) return []; const own = String(S.promptsText || '').trim(); return own ? own.split('\n').map((x) => fill(x.trim())).filter(Boolean).slice(0, 9) : tr('qs'); };
  const setTurn = (deg) => { $('.dial-plate').style.transform = 'rotate(' + deg + 'deg)'; };
  const setLamps = (n) => $$('.hole').forEach((h, i) => h.classList.toggle('lit', i < n)); // time passing, one lamp per tenth
  const phoneNear = () => !REMOTE && S.pickup && S.pickup !== 'off';

  function remoteLink() {
    const u = new URL(location.href); u.hash = '';
    u.search = isCall() ? '?' + new URLSearchParams({ remote: '1', t: 'call', c: S.callColour, l: lang, e: S.eventName, s: S.subtitle, a: S.audience, w: S.caller }) : '?remote=1';
    return u.toString();
  }
  function applyCall() {
    const on = isCall();
    document.body.dataset.colour = S.callColour;
    document.documentElement.lang = on ? { en: 'en', ms: 'ms', zh: 'zh-Hans' }[lang] : 'en';
    $('#dial').hidden = !on;
    // Shared buttons and labels: translated for The Call, put back for the other styles
    $$('[data-t]').forEach((el) => { if (el.dataset.std === undefined) el.dataset.std = el.textContent; el.textContent = on ? tr(el.dataset.t) : el.dataset.std; });
    $('#guestName').placeholder = on ? tr('namePh') : 'Optional';
    if (!REMOTE) qrInto($('#remoteQr'), remoteLink());
    if (!on) { hostVideo.pause(); return; }
    $('#lead').textContent = tr(phoneNear() ? 'subPhone' : 'sub');
    $('#remoteTitle').textContent = tr('remoteTitle'); $('#remoteText').textContent = tr('remoteText'); $('#shareNote').textContent = tr('share', who());
    $('#consentText').textContent = tr('consent'); $('#consentHint').textContent = tr('consentHint', who());
    $('#langs').innerHTML = Object.entries(CALL.langs).map(([k, l]) => '<button type="button" data-lang="' + k + '" aria-pressed="' + (k === lang) + '">' + l + '</button>').join('');
    drawQuestions(); drawHost();
  }
  function drawQuestions() {
    const qs = callQs();
    $('#qList').innerHTML = qs.map((q, i) => [String(i + 1), q]).concat([['0', tr('any')]]).map(([d, q]) => '<button type="button" data-digit="' + d + '"><i>' + d + '</i><span>' + esc(q) + '</span></button>').join('');
  }
  function refreshCall() {
    const dialing = state.screen === 'dial', n = callQs().length;
    $$('.hole').forEach((h) => { const d = +h.dataset.digit; h.classList.toggle('off', dialing && d > n); h.tabIndex = dialing && d <= n ? 0 : -1; h.setAttribute('aria-hidden', String(!dialing)); });
    $$('#qList button').forEach((b) => { b.disabled = !streamOk(); b.classList.toggle('picked', !!state.spin && b.dataset.digit === state.digit); });
    $('#callQ').textContent = state.question || '';
    if (state.screen === 'welcome') ringHost(); else if (state.screen !== 'greet') hostVideo.pause();
  }

  // Greeting: silent loop while ringing, then once with sound when the guest answers
  async function loadGreeting() {
    if (G.url.startsWith('blob:')) URL.revokeObjectURL(G.url);
    G.kind = ''; G.url = '';
    let blob = null; try { if (!REMOTE) blob = await CALL.greeting.get(); } catch (e) {}
    if (blob) { G.kind = blob.type.startsWith('image/') ? 'image' : 'video'; G.url = URL.createObjectURL(blob); }
    else if ((C.call || {}).greetingUrl) { G.url = C.call.greetingUrl; G.kind = /\.(png|jpe?g|webp|gif)$/i.test(G.url) ? 'image' : 'video'; }
    drawHost();
  }
  function drawHost() {
    $('#hostNone').toggleAttribute('hidden', !!G.kind);
    $('#hostImg').hidden = G.kind !== 'image'; if (G.kind === 'image') $('#hostImg').src = G.url;
    hostVideo.hidden = G.kind !== 'video';
    if (G.kind === 'video') { if (hostVideo.dataset.src !== G.url) { hostVideo.dataset.src = G.url; hostVideo.src = G.url; } if (state.screen === 'welcome') ringHost(); }
    else { hostVideo.removeAttribute('src'); hostVideo.dataset.src = ''; }
    $('#greetNone').hidden = !!G.kind; $('#greetVideo').hidden = G.kind !== 'video'; $('#greetImg').hidden = G.kind !== 'image'; $('#greetClear').hidden = !G.url.startsWith('blob:');
    if (G.kind === 'video') { if ($('#greetVideo').getAttribute('src') !== G.url) $('#greetVideo').src = G.url; } else $('#greetVideo').removeAttribute('src');
    if (G.kind === 'image') $('#greetImg').src = G.url;
  }
  function ringHost() { if (!isCall() || G.kind !== 'video') return; hostVideo.onended = hostVideo.onerror = null; hostVideo.muted = true; hostVideo.loop = true; if (hostVideo.paused) { const p = hostVideo.play(); if (p && p.catch) p.catch(() => {}); } }
  function toDial() { if (state.screen !== 'greet') return; hostVideo.onended = hostVideo.onerror = null; clearTimer('cd'); hostVideo.pause(); show('dial'); }
  // iPads only let sound start from a tap, so the clips that play later are unlocked here
  const unlockClips = () => Object.values(clips).forEach((c) => { c.muted = true; const p = c.play(); const off = () => { if (c.muted) { c.pause(); try { c.currentTime = 0; } catch (e) {} c.muted = false; } }; if (p && p.then) p.then(off, off); else off(); });
  $('#answerBtn').addEventListener('click', () => {
    sfxCtx(); unlockClips(); M.error = null;
    if (G.kind === 'video') {
      show('greet');
      hostVideo.loop = false; hostVideo.muted = false; try { hostVideo.currentTime = 0; } catch (e) {}
      hostVideo.onended = toDial; hostVideo.onerror = toDial;
      const p = hostVideo.play(); if (p && p.catch) p.catch(toDial);
      clearTimer('cd'); timers.cd = setTimeout(toDial, 120000);
    } else show('dial');
    ensureStream().then(refresh);
  });
  $('#skipGreet').addEventListener('click', toDial);
  $('#langs').addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
  function setLang(l) { if (!CALL.strings[l] || l === lang) return; lang = l; applyCall(); refresh(); const b = $('#langs [data-lang="' + l + '"]'); if (b && state.screen === 'welcome') b.focus({ preventScroll: true }); }
  function dialDigit(d) {
    if (state.screen === 'welcome') { $('#answerBtn').click(); return; }
    if (state.screen !== 'dial' || state.spin || !streamOk()) return;
    const qs = callQs(); if (d !== '0' && +d > qs.length) return;
    sfxCtx();
    state.question = d === '0' ? tr('any') : qs[+d - 1]; state.digit = d; state.spin = true; refresh();
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) setTurn(CALL.turn(d));
    clearTimer('cd');
    timers.cd = setTimeout(() => { setTurn(0); timers.cd = setTimeout(() => { if (state.screen === 'dial') beepThen(record); }, calm ? 100 : 750); }, calm ? 400 : 700);
  }
  $('#qList').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) dialDigit(b.dataset.digit); });
  CALL.buildDial($('#dial'), dialDigit);
  setInterval(() => { if (isCall() && S.ringSound && state.screen === 'welcome' && !document.hidden && $('#staffLayer').hidden && $('#pinLayer').hidden && sfx && sfx.state === 'running') play('ring', true); }, 20000);

  $('#ctaBtn').addEventListener('click', async () => { sfxCtx(); show('ready'); M.error = null; await ensureStream(); refresh(); });
  $('#retryBtn').addEventListener('click', () => { M.camId = ''; M.micId = ''; M.error = null; ensureStream(true); });
  $$('[data-act="reset"]').forEach((b) => b.addEventListener('click', () => reset()));
  $$('[data-act="cancel"]').forEach((b) => b.addEventListener('click', () => { clearTimer('cd'); stopClips(); show('ready'); }));
  $('#guestName').addEventListener('input', refresh);

  // ---------- Prompts ----------
  const prompts = () => (String(S.promptsText || '').trim() ? S.promptsText.split('\n') : T().prompts).map((s) => fill(s.trim())).filter(Boolean);
  function renderPrompt() {
    const list = prompts(); if (!list.length) return;
    state.promptIdx = ((state.promptIdx % list.length) + list.length) % list.length;
    $('#promptText').textContent = list[state.promptIdx];
    if (S.theme === 'corporate' || S.theme === 'custom') $('#promptLab').textContent = 'Question ' + (state.promptIdx + 1) + ' of ' + list.length;
  }
  $('#nextPrompt').addEventListener('click', () => { state.promptIdx += S.theme === 'party' ? 1 + Math.floor(Math.random() * Math.max(1, prompts().length - 1)) : 1; renderPrompt(); });

  // ---------- Countdown & host message ----------
  // "Please leave your message after the beep" → beep → recording starts once the beep has finished.
  const cue = (kind, text) => { $('#cue').dataset.cue = kind; $('#cueText').textContent = text; };
  function beepThen(then) {
    cue('listen', 'Speak after the beep');
    show('countdown');
    const beep = () => {
      if (state.screen !== 'countdown') return;
      cue('beep', 'Beep!'); if (isCall()) $('#title').textContent = tr('beep');
      $$('#callSteps li').forEach((li, i) => { li.className = i === 2 ? 'on' : 'done'; });
      play('go', true); // always play the beep, even if the other sounds are switched off
      clearTimer('cd'); timers.cd = setTimeout(() => { if (state.screen === 'countdown') then(); }, 650);
    };
    if (S.hostMessages) playClip(clips.beep, beep);
    else { clearTimer('cd'); timers.cd = setTimeout(beep, 900); }
  }
  // Optional first step for a handset (e.g. a Bluetooth phone): ask the guest to pick it up before
  // the message plays, either until they tap "I'm holding the phone" or for a few seconds.
  function pickupThen(then) {
    if (!S.pickup || S.pickup === 'off') { then(); return; }
    cue('pickup', 'Pick up the phone');
    show('pickup');
    const hint = $('#pickupHint');
    clearTimer('cd');
    if (S.pickup === 'tap') { hint.textContent = 'Tap the button when the phone is at your ear.'; return; }
    let left = +S.pickup || 3;
    const step = () => {
      if (state.screen !== 'pickup') return;
      if (left <= 0) { then(); return; }
      hint.textContent = 'The message starts in ' + left + ' s…';
      left -= 1; timers.cd = setTimeout(step, 1000);
    };
    step();
  }
  const startMessage = () => beepThen(record);
  $('#startBtn').addEventListener('click', () => {
    sfxCtx();
    if (!streamOk()) return;
    pickupThen(startMessage);
  });
  $('#pickupReady').addEventListener('click', () => {
    if (state.screen !== 'pickup') return;
    clearTimer('cd'); sfxCtx(); startMessage();
  });

  // ---------- Recording with the theme overlay drawn into the video ----------
  function pickType() {
    if (!window.MediaRecorder) return null;
    for (const t of ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4']) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    return '';
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawOverlay(ctx, w, h) {
    if (!S.overlay) return;
    const kind = T().overlay, u = Math.min(w, h) / 100, ac = accent();
    const back = isCall() ? CALL.colours[S.callColour].shell : 'rgba(15,23,42,0.86)', face = isCall() ? '"Unbounded", "Schibsted Grotesk", sans-serif' : '"Schibsted Grotesk", sans-serif';
    ctx.save(); ctx.textBaseline = 'middle';
    if (kind === 'lowerthird') {
      const titleFont = '700 ' + (u * (isCall() ? 3.7 : 4.4)).toFixed(1) + 'px ' + face, subFont = '500 ' + (u * 2.8).toFixed(1) + 'px "Schibsted Grotesk", sans-serif';
      ctx.font = titleFont; const tw = ctx.measureText(S.eventName).width;
      ctx.font = subFont; const sw = S.subtitle ? ctx.measureText(S.subtitle).width : 0;
      const lh = u * 9, lw = logoImg ? Math.min(u * 26, lh * (logoImg.width / logoImg.height || 1)) : 0;
      const pad = u * 3, gap = logoImg ? u * 2.5 : 0, bar = u * 1.2;
      const bw = bar + pad + lw + gap + Math.max(tw, sw) + pad, bh = u * 14;
      const x = u * 4, y = h - bh - u * 4;
      ctx.fillStyle = back; rr(ctx, x, y, bw, bh, u * 1.4); ctx.fill();
      ctx.fillStyle = ac; ctx.fillRect(x, y, bar, bh);
      if (logoImg) try { ctx.drawImage(logoImg, x + bar + pad, y + (bh - lh) / 2, lw, lh); } catch (e) {}
      const tx = x + bar + pad + lw + gap;
      ctx.fillStyle = '#FFFFFF'; ctx.font = titleFont; ctx.fillText(S.eventName, tx, y + bh * (S.subtitle ? 0.38 : 0.5));
      if (S.subtitle) { ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.font = subFont; ctx.fillText(S.subtitle, tx, y + bh * 0.7); }
    } else if (kind === 'sticker') {
      const f = '800 ' + (u * 5.6).toFixed(1) + 'px "Bricolage Grotesque", "DM Sans", sans-serif';
      ctx.font = f; const text = '★  ' + S.eventName + '  ★'; const tw = ctx.measureText(text).width;
      const bw = tw + u * 8, bh = u * 11;
      ctx.translate(w / 2, h - bh / 2 - u * 4); ctx.rotate(-2 * Math.PI / 180);
      ctx.fillStyle = '#1B1030'; rr(ctx, -bw / 2 + u * 0.9, -bh / 2 + u * 0.9, bw, bh, u * 2.4); ctx.fill();
      ctx.fillStyle = ac; rr(ctx, -bw / 2, -bh / 2, bw, bh, u * 2.4); ctx.fill();
      ctx.lineWidth = u * 0.6; ctx.strokeStyle = '#1B1030'; ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.fillText(text, 0, u * 0.3);
    } else {
      const nameFont = 'italic 600 ' + (u * 5.2).toFixed(1) + 'px "Cormorant Garamond", Georgia, serif', dateFont = '500 ' + (u * 2.6).toFixed(1) + 'px "DM Sans", sans-serif';
      ctx.font = nameFont; const nw = ctx.measureText(S.eventName).width;
      ctx.font = dateFont; const dl = dateLabel(); const dw = ctx.measureText(dl).width;
      const heart = u * 3, pad = u * 2.2, gap = u * 1.4, bw = pad + heart + gap + nw + gap + dw + pad, bh = u * 8.4, x = u * 3, y = h - bh - u * 3;
      rr(ctx, x, y, bw, bh, u * 1.6); ctx.fillStyle = 'rgba(44,22,32,0.62)'; ctx.fill();
      ctx.fillStyle = '#E9B872'; ctx.font = (heart * 1.25).toFixed(1) + 'px sans-serif'; ctx.fillText('♥', x + pad, y + bh / 2);
      ctx.fillStyle = '#FBF6F0'; ctx.font = nameFont; ctx.fillText(S.eventName, x + pad + heart + gap, y + bh / 2);
      ctx.fillStyle = 'rgba(251,246,240,0.9)'; ctx.font = dateFont; ctx.fillText(dl, x + pad + heart + gap + nw + gap, y + bh / 2 + u * 0.3);
    }
    ctx.restore();
  }
  function startCompositor() {
    const q = QUALITY[S.quality] || QUALITY.standard;
    const vw = live.videoWidth || 1280, vh = live.videoHeight || 720;
    const sc = Math.min(1, q.long / Math.max(vw, vh));
    const w = Math.round((vw * sc) / 2) * 2, h = Math.round((vh * sc) / 2) * 2;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    let on = true;
    const draw = () => { if (!on) return; try { ctx.drawImage(live, 0, 0, w, h); drawOverlay(ctx, w, h); } catch (e) {} };
    const loop = () => { draw(); if (on) M.compRaf = requestAnimationFrame(loop); };
    M.compRaf = requestAnimationFrame(loop);
    M.compInt = setInterval(() => { if (document.hidden) draw(); }, 66);
    let stream = null; try { stream = cv.captureStream ? cv.captureStream(30) : null; } catch (e) {}
    M.still = () => { try { return cv.toDataURL('image/jpeg', 0.8); } catch (e) { return ''; } };
    M.compStop = () => { on = false; cancelAnimationFrame(M.compRaf); clearInterval(M.compInt); if (stream) stream.getTracks().forEach((t) => t.stop()); };
    return stream;
  }
  function record() {
    const type = pickType();
    if (type === null || !streamOk()) { show('ready'); fail('unsupported'); return; }
    const cs = startCompositor();
    const rs = new MediaStream([...(cs ? cs.getVideoTracks() : M.stream.getVideoTracks()), ...M.stream.getAudioTracks()]);
    const q = QUALITY[S.quality] || QUALITY.standard;
    let rec;
    try { rec = new MediaRecorder(rs, Object.assign({ audioBitsPerSecond: 128000, videoBitsPerSecond: q.vbps }, type ? { mimeType: type } : {})); }
    catch (e) { if (M.compStop) M.compStop(); show('ready'); fail('unsupported'); return; }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (!state.still && M.still) state.still = M.still();
      if (M.compStop) { M.compStop(); M.compStop = null; }
      const mt = rec.mimeType || type || 'video/webm';
      state.blob = new Blob(chunks, { type: mt });
      state.ext = mt.includes('mp4') ? 'mp4' : 'webm';
      state.duration = (Date.now() - state.t0) / 1000;
      toReview();
    };
    M.rec = rec;
    rec.start(1000);
    state.t0 = Date.now(); state.warned = false; state.lastFinal = 0; state.still = '';
    state.promptIdx = S.theme === 'party' ? Math.floor(Math.random() * Math.max(1, prompts().length)) : 0; renderPrompt();
    show('recording');
    const max = S.maxSeconds;
    const ui = () => {
      const el = (Date.now() - state.t0) / 1000, left = Math.max(0, max - el), sec = Math.ceil(left);
      const warn = S.remindAt > 0 && S.remindAt < max && left <= S.remindAt;
      $('#timer').textContent = fmt(el); $('#recPillText').textContent = 'REC ' + fmt(el);
      $('#remaining').textContent = isCall() ? tr('left', fmt(left)) : fmt(left) + ' left';
      if (isCall()) { setLamps(Math.min(10, Math.floor((el / max) * 10) + 1)); $('#callWarn').hidden = !warn; $('#callWarn').textContent = tr('warn', sec); }
      $('#timer').classList.toggle('warn', warn); $('#remaining').classList.toggle('warn', warn); $('#progress').classList.toggle('warn', warn);
      $('#progress > div').style.width = Math.min(100, (el / max) * 100).toFixed(1) + '%';
      $('#warnBanner').hidden = !warn; $('#warnText').textContent = sec === 1 ? '1 second left' : sec + ' seconds left · wrap up';
      if (warn && !state.warned) { state.warned = true; if (S.remindAt > 3) play('warn'); }
      const fin = left > 0 && sec <= 3; $('#finalNum').hidden = !fin; $('#finalNum').textContent = sec;
      if (fin && sec !== state.lastFinal) { state.lastFinal = sec; play('final'); }
      if (!state.still && el > 1 && M.still) state.still = M.still(); // picture shown before the guest presses play
      if (el >= max) stopRec();
    };
    ui(); clearTimer('rec'); timers.rec = setInterval(ui, 200);
  }
  function stopRec() { clearTimer('rec'); if (M.rec && M.rec.state !== 'inactive') { M.rec.stop(); play('end'); } }
  $('#stopBtn').addEventListener('click', stopRec);

  // ---------- Review ----------
  function toReview() {
    if (state.url) URL.revokeObjectURL(state.url);
    state.url = URL.createObjectURL(state.blob);
    $('#playVideo').poster = state.still || '';
    $('#playVideo').src = state.url;
    $('#reviewMeta').textContent = '';
    drawPlay();
    show('review');
  }
  // Our own simple player: tap the picture to play or pause.
  const pv = $('#playVideo');
  function drawPlay() {
    const on = !pv.paused && !pv.ended, t = pv.ended ? 0 : pv.currentTime || 0;
    $('#playBtn').classList.toggle('playing', on); $('#playBtn').setAttribute('aria-label', isCall() ? tr(on ? 'pause' : 'play') : on ? 'Pause' : 'Play your message');
    if (isCall() && state.screen === 'review') setLamps(on || t ? Math.min(10, Math.floor((t / Math.max(0.1, state.duration)) * 10) + 1) : 0);
    $('#playBar').style.setProperty('--p', Math.min(100, (t / Math.max(0.1, state.duration)) * 100).toFixed(1));
    $('#playTime').textContent = fmt(t) + ' / ' + fmt(state.duration);
  }
  ['play', 'pause', 'ended', 'timeupdate'].forEach((ev) => pv.addEventListener(ev, drawPlay));
  $('#playBtn').addEventListener('click', () => { if (pv.paused || pv.ended) { const p = pv.play(); if (p && p.catch) p.catch(() => {}); } else pv.pause(); });
  $('#againBtn').addEventListener('click', async () => { $('#playVideo').pause(); show('ready'); await ensureStream(); refresh(); });

  // ---------- Send & thanks ----------
  $('#saveBtn').addEventListener('click', async () => {
    $('#playVideo').pause();
    const item = { id: uid(20), blob: state.blob, kind: 'video', rt: 'video', ext: state.ext, name: $('#guestName').value.trim(), team: T().teamField ? $('#guestTeam').value.trim() : '', consent: $('#consentShare').checked, duration: state.duration, createdAt: Date.now(), event: S.eventName, theme: S.theme };
    try { await Q.put(item); } catch (e) { download(item.blob, 'guestbook-' + item.id + '.' + item.ext); }
    try { localStorage.setItem(todayKey(), String((+localStorage.getItem(todayKey()) || 0) + 1)); } catch (e) {}
    state.lastId = item.id;
    const link = new URL('copy.html', location.href);
    link.search = new URLSearchParams(Object.assign({ i: item.id, r: 'video', f: item.ext, k: 'video', n: item.name }, isCall() ? { t: 'call', c: S.callColour, l: lang, e: S.eventName, a: S.audience } : {})).toString();
    qrInto($('#copyQr'), link.toString());
    setUpload(navigator.onLine ? 'uploading' : 'waiting', 0);
    if (!S.kiosk || REMOTE) stopStream();
    show('thanks');
    U.kick();
    let closingDone = !S.hostMessages;
    playClip(clips.close, () => { closingDone = true; });
    let left = S.thanksSeconds;
    const tick = () => { $('#backIn').textContent = isCall() ? tr('backIn', left) : 'Back to the start in ' + left + ' second' + (left === 1 ? '' : 's'); if (left <= 0 && closingDone) reset(); else left = Math.max(0, left - 1); };
    tick(); clearTimer('home'); timers.home = setInterval(tick, 1000);
  });
  function setUpload(status, extra) {
    const card = $('#uploadCard'), use = $('#uploadIcon');
    card.className = 'status-card';
    if (status === 'done') { card.classList.add('ok'); use.setAttribute('href', '#i-cloud'); $('#uploadTitle').textContent = 'Uploaded'; $('#uploadText').textContent = 'Your video is with ' + S.audience + '.'; }
    else if (status === 'waiting') { card.classList.add('warn'); use.setAttribute('href', '#i-wifioff'); $('#uploadTitle').textContent = 'Saved safely on this device'; $('#uploadText').textContent = 'No Wi-Fi right now. It uploads automatically when the connection is back — your QR code will work then.'; }
    else if (status === 'failed') { card.classList.add('warn'); use.setAttribute('href', '#i-alert'); $('#uploadTitle').textContent = 'Saved on this device'; $('#uploadText').textContent = 'It couldn’t be uploaded (' + (extra || 'error') + '). Staff can still save it from the staff panel.'; }
    else { use.setAttribute('href', '#i-up'); $('#uploadTitle').textContent = 'Uploading… ' + (extra || 0) + '%'; $('#uploadText').textContent = 'You can scan the code already — it opens once the upload finishes.'; }
    if (isCall()) { const k = { done: 'upDone', waiting: 'upWait', failed: 'upFail' }[status] || 'up'; $('#uploadTitle').textContent = tr(k, extra || 0); $('#uploadText').textContent = tr(k + 'X', who()); }
  }
  listeners.add((id, status, extra) => { if (id === state.lastId && state.screen === 'thanks') setUpload(status, extra); });

  function reset() {
    ['cd', 'rec', 'home'].forEach(clearTimer); stopClips();
    if (M.rec && M.rec.state !== 'inactive') { M.rec.onstop = null; M.rec.stop(); }
    if (M.compStop) { M.compStop(); M.compStop = null; }
    $('#playVideo').pause(); $('#playVideo').removeAttribute('src'); $('#playVideo').removeAttribute('poster');
    if (state.url) { URL.revokeObjectURL(state.url); state.url = ''; }
    state.blob = null; M.error = null;
    $('#guestName').value = ''; $('#guestTeam').value = ''; $('#consentShare').checked = false;
    if (!S.kiosk || REMOTE) stopStream();
    state.question = ''; state.digit = '';
    if (lang !== S.lang) { lang = S.lang; applyCall(); }
    show('welcome');
  }

  // ---------- Accessibility ----------
  $('#bigBtn').addEventListener('click', () => { const on = !document.body.classList.contains('big'); document.body.classList.toggle('big', on); $('#bigBtn').setAttribute('aria-pressed', String(on)); });

  // ---------- Kiosk behaviour ----------
  let lastTap = Date.now();
  document.addEventListener('pointerdown', () => { lastTap = Date.now(); }, true);
  document.addEventListener('keydown', () => { lastTap = Date.now(); }, true);
  document.addEventListener('click', () => {
    if (S.kiosk && !REMOTE && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    wake();
  }, true);
  setInterval(() => {
    if (!S.kiosk || REMOTE) return;
    if (['ready', 'dial', 'pickup', 'review'].includes(state.screen) && $('#staffLayer').hidden && Date.now() - lastTap > S.idleSeconds * 1000) reset();
  }, 5000);
  window.addEventListener('beforeunload', (e) => { if (S.kiosk && !REMOTE) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('contextmenu', (e) => { if (S.kiosk && !REMOTE) e.preventDefault(); });
  let lock = null;
  async function wake() { if (!S.kiosk || REMOTE || !navigator.wakeLock || lock) return; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  // ---------- Staff unlock ----------
  let pin = '';
  const corner = $('#staffCorner');
  if (REMOTE) corner.remove();
  else {
    const cancel = () => clearTimer('corner');
    corner.addEventListener('pointerdown', () => { clearTimer('corner'); timers.corner = setTimeout(openPin, 3000); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => corner.addEventListener(ev, cancel));
  }
  const staffBtn = $('#staffBtn');
  if (REMOTE) staffBtn.remove(); else staffBtn.addEventListener('click', () => openPin());
  function openPin() { if (state.screen === 'recording') return; pin = ''; drawPin(); $('#pinLayer').hidden = false; }
  function drawPin() { $$('#pinDots i').forEach((d, i) => d.classList.toggle('on', i < pin.length)); }
  $('#keypad').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.key === 'cancel') { $('#pinLayer').hidden = true; return; }
    if (b.dataset.key === 'del') { pin = pin.slice(0, -1); drawPin(); return; }
    if (pin.length < 4) pin += b.textContent.trim();
    drawPin();
    if (pin.length === 4) {
      if (pin === String(S.pin)) { $('#pinLayer').hidden = true; openStaff(); }
      else { const d = $('#pinDots'); d.classList.add('shake'); setTimeout(() => { d.classList.remove('shake'); pin = ''; drawPin(); }, 350); }
    }
  });

  // ---------- Staff panel ----------
  const SEGS = {
    callColour: Object.entries(CALL.colours).map(([k, c]) => [k, c.label]),
    lang: Object.entries(CALL.langs),
    maxSeconds: [[30, '30 s'], [60, '1 min'], [90, '1.5 min'], [120, '2 min'], [180, '3 min']],
    pickup: [['off', 'Off'], ['tap', 'Until they tap'], [3, '3 s'], [5, '5 s']],
    remindAt: [[0, 'Off'], [5, '5 s'], [10, '10 s'], [15, '15 s'], [30, '30 s']],
    quality: Object.entries(QUALITY).map(([k, q]) => [k, q.label + '<small style="display:block;font-weight:500;font-size:11px">' + q.sub + '</small>']),
    idleSeconds: [[45, '45 s'], [90, '1.5 min'], [180, '3 min']],
    thanksSeconds: [[15, '15 s'], [25, '25 s'], [40, '40 s']],
  };
  const SAMPLE = {
    corporate: 'background:#1E293B;color:#fff;font:700 24px "Schibsted Grotesk",sans-serif',
    party: 'background:#FFD23F;color:#1B1030;font:800 26px "Bricolage Grotesque",sans-serif',
    wedding: 'background:#EFD8DD;color:#4F1A2C;font:italic 600 28px "Cormorant Garamond",serif',
    call: 'background:#0F544D;color:#F6F5EC;font:700 21px "Unbounded",sans-serif',
    custom: 'background:#F1F5F9;color:#475569;font:700 24px "Schibsted Grotesk",sans-serif',
  };
  const COLOURS = ['#2459D6', '#0F766E', '#7C3AED', '#C2410C', '#D81B6A', '#7A2B45', '#0F172A'];
  function buildStaff() {
    $('#themeCards').innerHTML = Object.entries(THEMES).map(([k, t]) => '<button type="button" data-theme-pick="' + k + '"><span class="sw" style=\'' + SAMPLE[k] + '\'>' + esc(k === 'call' ? t.label : t.label.split(' ')[0]) + '</span><b>' + esc(t.label) + '</b><small>' + esc(t.blurb) + '</small></button>').join('');
    $('#themeCards').addEventListener('click', (e) => { const b = e.target.closest('[data-theme-pick]'); if (!b) return; S.theme = b.dataset.themePick; saveSettings(); applyTheme(); renderStaff(!String(S.promptsText || '').trim()); });
    $$('[data-seg]').forEach((el) => {
      const k = el.dataset.seg; el.setAttribute('role', 'group');
      el.innerHTML = SEGS[k].map(([v, l]) => '<button type="button" data-v="' + v + '">' + l + '</button>').join('');
      el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const v = b.dataset.v; S[k] = isNaN(+v) ? v : +v; if (k === 'lang') lang = v; saveSettings(); renderStaff(); applyTheme(); });
    });
    $('#swatches').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.accent = b.dataset.c; saveSettings(); applyTheme(); renderStaff(); });
    $('#swatches').addEventListener('input', (e) => { if (e.target.type === 'color') { S.accent = e.target.value; saveSettings(); applyTheme(); renderStaff(); } });
    $$('[data-set]').forEach((el) => el.addEventListener('input', () => { S[el.dataset.set] = el.value; saveSettings(); applyTheme(); }));
    $$('[data-toggle]').forEach((el) => el.addEventListener('click', () => { const k = el.dataset.toggle; S[k] = !S[k]; saveSettings(); applyTheme(); renderStaff(); }));
    $('#resetPrompts').addEventListener('click', () => { S.promptsText = ''; saveSettings(); renderStaff(true); });
    $('#logoFile').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        if (f.type === 'image/svg+xml') { S.logo = r.result; saveSettings(); applyTheme(); renderStaff(); return; }
        const im = new Image();
        im.onload = () => {
          const sc = Math.min(1, 600 / im.width, 200 / im.height); const cv = document.createElement('canvas');
          cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          S.logo = cv.toDataURL('image/png'); saveSettings(); applyTheme(); renderStaff();
        };
        im.src = r.result;
      };
      r.readAsDataURL(f); e.target.value = '';
    });
    $('#logoClear').addEventListener('click', () => { S.logo = ''; saveSettings(); applyTheme(); renderStaff(); });
    $('#savePin').addEventListener('click', () => { const v = $('#newPin').value; if (!/^\d{4}$/.test(v)) { $('#pinMsg').textContent = 'The PIN must be exactly 4 digits.'; return; } S.pin = v; saveSettings(); $('#newPin').value = ''; $('#pinMsg').textContent = 'PIN changed on this device.'; });
    $('#greetFile').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      const msg = $('#greetMsg');
      if (!/^(video|image)\//.test(f.type)) { msg.textContent = 'Please choose a video or a photo.'; return; }
      if (f.size > 200 * 1048576) { msg.textContent = 'That file is ' + sizeLabel(f.size) + '. Please choose one under 200 MB.'; return; }
      msg.textContent = 'Saving the greeting…';
      try { await CALL.greeting.set(new Blob([await f.arrayBuffer()], { type: f.type })); await loadGreeting(); msg.textContent = 'Greeting saved on this device. Press play to check it.'; }
      catch (err) { msg.textContent = 'The greeting could not be saved. Check the free storage on this device.'; }
    });
    $('#greetClear').addEventListener('click', async () => { try { await CALL.greeting.clear(); } catch (e) {} await loadGreeting(); $('#greetMsg').textContent = 'Greeting removed.'; });
    $('#uploadNow').addEventListener('click', async () => { for (const i of await Q.all()) if (i.status === 'failed') { i.status = ''; await Q.put(i); } U.kick(); });
    $('#closeStaff').addEventListener('click', () => { $('#staffLayer').hidden = true; $('#greetVideo').pause(); if (state.screen === 'welcome') show('welcome'); });
    $('#openCheck').addEventListener('click', openCheck);
  }
  function openStaff() { $('#staffLayer').hidden = false; renderStaff(true); listDevices().catch(() => {}); }
  async function renderStaff(fillPrompts) {
    if ($('#staffLayer').hidden) return;
    $('#callCard').hidden = !isCall(); $('#swatches').parentElement.hidden = isCall();
    $$('[data-theme-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themePick === S.theme)));
    $$('[data-seg]').forEach((el) => $$('button', el).forEach((b) => b.setAttribute('aria-pressed', String(String(S[el.dataset.seg]) === b.dataset.v))));
    const cols = [T().accent].concat(COLOURS.filter((c) => c.toLowerCase() !== T().accent.toLowerCase()));
    $('#swatches').innerHTML = cols.map((c, i) => '<button type="button" aria-label="' + (i === 0 ? 'Event type colour' : 'Colour ' + c) + '" data-c="' + (i === 0 ? '' : c) + '" aria-pressed="' + ((i === 0 && !S.accent) || c.toLowerCase() === String(S.accent).toLowerCase()) + '" style="background:' + c + '"></button>').join('') + '<input type="color" aria-label="Custom colour" value="' + accent() + '">';
    $$('[data-set]').forEach((el) => {
      if (document.activeElement === el) return;
      if (el.dataset.set === 'promptsText') { if (fillPrompts) el.value = S.promptsText || T().prompts.join('\n'); }
      else el.value = S[el.dataset.set] || '';
    });
    $$('[data-toggle]').forEach((el) => el.setAttribute('aria-pressed', String(!!S[el.dataset.toggle])));
    const logo = S.logo || C.logoUrl; $('#logoPreview').hidden = !logo; if (logo) $('#logoPreview').src = logo; $('#logoClear').hidden = !S.logo;
    $('#statToday').textContent = localStorage.getItem(todayKey()) || '0';
    const items = (await Q.all()).sort((a, b) => a.createdAt - b.createdAt);
    const failed = items.filter((i) => i.status === 'failed').length;
    $('#statQueue').textContent = String(items.length);
    $('#statQueueLabel').textContent = failed ? 'waiting · ' + failed + ' could not upload' : 'waiting to upload';
    $('#statQueueBox').classList.toggle('warn', items.length > 0);
    $('#statNet').textContent = navigator.onLine ? 'Online' : 'Offline';
    $('#statNetIcon').setAttribute('href', navigator.onLine ? '#i-cloud' : '#i-wifioff'); $('#statNetBox').classList.toggle('warn', !navigator.onLine);
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate(); const free = Math.max(0, (est.quota || 0) - (est.usage || 0));
      const q = QUALITY[S.quality] || QUALITY.standard; const minutes = free / ((q.vbps + 128000) / 8 * 60);
      $('#statStore').textContent = sizeLabel(free);
      $('#statStoreLabel').textContent = 'free · about ' + (minutes > 120 ? Math.round(minutes / 60) + ' h' : Math.round(minutes) + ' min') + ' of video';
      const low = free < 1024 * 1048576; $('#lowStorage').hidden = !low; $('#statStoreBox').classList.toggle('warn', low);
    }
    const ul = $('#queueList'); ul.innerHTML = '';
    if (!items.length) { ul.innerHTML = '<li><div>Nothing waiting — everything is uploaded.</div></li>'; return; }
    items.forEach((i) => {
      const li = document.createElement('li'); li.innerHTML = '<div><b></b><small></small></div>';
      li.querySelector('b').textContent = (i.name || 'Unnamed guest') + (i.team ? ' · ' + i.team : '');
      li.querySelector('small').textContent = new Date(i.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · ' + sizeLabel(i.blob.size) + ' · ' + (i.status === 'failed' ? 'could not upload: ' + i.error : navigator.onLine ? 'uploading soon' : 'waiting for Wi-Fi');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn secondary sm'; b.textContent = 'Save file';
      b.addEventListener('click', () => download(i.blob, 'guestbook-' + (i.name || 'guest').replace(/[^\w-]+/g, '-') + '-' + i.id.slice(0, 6) + '.' + i.ext));
      li.appendChild(b); ul.appendChild(li);
    });
  }

  // ---------- Device check ----------
  function setCheck(k, st, text) { const li = $('#ck-' + k); if (!li) return; li.className = st || ''; li.querySelector('.ic').textContent = st === 'ok' ? '✓' : st === 'warn' ? '!' : '·'; li.querySelector('small').textContent = text; summary(); }
  function summary() {
    const lis = $$('.checks li'); const ok = lis.filter((l) => l.className === 'ok').length, warn = lis.filter((l) => l.className === 'warn').length, todo = lis.length - ok - warn;
    const s = $('#checkSummary'); s.className = 'notice ' + (warn ? 'warn' : 'ok');
    s.textContent = (warn ? warn + ' warning' + (warn > 1 ? 's' : '') : 'Ready to record') + (todo ? ' · ' + todo + ' to check' : '') + (warn ? '' : ' ✓');
  }
  async function openCheck() { $('#checkLayer').hidden = false; await runCheck(); }
  async function runCheck() {
    ['camera', 'mic', 'speaker', 'storage', 'net', 'upload', 'rec'].forEach((k) => setCheck(k, '', k === 'speaker' ? 'Play your message and the beep, and check you can hear them' : k === 'upload' ? 'Sends a tiny test image (deleted after 24 hours)' : 'Checking…'));
    const t = pickType();
    setCheck('rec', t ? 'ok' : 'warn', t ? 'This browser can record video (' + t.split(';')[0] + ')' : 'This browser cannot record video. Use current Chrome, Edge, Safari or Firefox.');
    M.heard = false;
    const ok = await ensureStream(true);
    if (ok && M.stream) {
      const vt = M.stream.getVideoTracks()[0], at = M.stream.getAudioTracks()[0];
      const s = vt && vt.getSettings ? vt.getSettings() : {};
      setCheck('camera', vt ? 'ok' : 'warn', vt ? (vt.label || 'Camera') + (s.width ? ' · ' + s.width + '×' + s.height + (s.frameRate ? ' · ' + Math.round(s.frameRate) + ' fps' : '') : '') : 'No camera found');
      setCheck('mic', at ? '' : 'warn', at ? (at.label || 'Microphone') + ' · say something to test' : 'No microphone found');
    } else { setCheck('camera', 'warn', $('#errText').textContent || 'Could not start the camera'); setCheck('mic', 'warn', 'Could not start the microphone'); }
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate(); const free = Math.max(0, (est.quota || 0) - (est.usage || 0));
      const q = QUALITY[S.quality] || QUALITY.standard; const hours = free / ((q.vbps + 128000) / 8 * 3600);
      setCheck('storage', free < 1024 * 1048576 ? 'warn' : 'ok', sizeLabel(free) + ' free · about ' + (hours >= 1 ? Math.round(hours) + ' hours' : Math.round(hours * 60) + ' minutes') + ' of video at ' + q.label + ' quality');
      if (navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } else setCheck('storage', 'ok', 'Storage check not available in this browser');
    try {
      if (!navigator.onLine) throw new Error('offline');
      await fetch('https://res.cloudinary.com/' + encodeURIComponent(C.cloudName) + '/image/list/connection-check.json?t=' + Date.now(), { cache: 'no-store' });
      setCheck('net', 'ok', 'Online · can reach the upload service');
    } catch (e) { setCheck('net', 'warn', 'Offline · videos will be kept on this device and uploaded later'); }
  }
  $('#runCheck').addEventListener('click', runCheck);
  $('#closeCheck').addEventListener('click', () => { $('#checkLayer').hidden = true; refresh(); renderStaff(); });
  $('#playTest').addEventListener('click', () => { const c = clips.beep; stopClips(); try { c.currentTime = 0; } catch (e) {} c.play().then(() => { c.onended = () => play('go', true); }).catch(() => {}); setCheck('speaker', '', 'Playing “please leave your message after the beep” and the beep. Did you hear both clearly? Tap “I heard it”.'); });
  $('#heardYes').addEventListener('click', () => setCheck('speaker', 'ok', 'Speaker works'));
  $('#testUpload').addEventListener('click', async () => {
    setCheck('upload', '', 'Uploading a tiny test image…');
    try {
      const fd = new FormData();
      fd.append('file', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');
      fd.append('upload_preset', C.uploadPreset); fd.append('public_id', 'device-check-' + uid(8)); fd.append('context', 'kind=check');
      const r = await fetch('https://api.cloudinary.com/v1_1/' + encodeURIComponent(C.cloudName) + '/image/upload', { method: 'POST', body: fd });
      const j = await r.json();
      if (r.ok) setCheck('upload', 'ok', 'Upload works · test image saved (deleted after 24 hours)');
      else setCheck('upload', 'warn', 'Upload refused: ' + ((j.error && j.error.message) || r.status));
    } catch (e) { setCheck('upload', 'warn', 'Could not reach the upload service · check the internet'); }
  });

  // ---------- Start ----------
  function init() {
    // Load the fonts used by the overlay that is drawn into the videos
    if (document.fonts && document.fonts.load) ['700 20px "Schibsted Grotesk"', '500 20px "Schibsted Grotesk"', '800 20px "Bricolage Grotesque"', 'italic 600 20px "Cormorant Garamond"', '500 20px "DM Sans"', '700 20px "Unbounded"'].forEach((f) => document.fonts.load(f).catch(() => {}));
    applyTheme(); buildStaff();
    if (REMOTE) $('#remoteCard').hidden = true;
    loadGreeting();
    show('welcome');
    listDevices().catch(() => {});
    U.kick();
    if (S.kiosk && !REMOTE && navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'camera' }).then((p) => { if (p.state === 'granted') ensureStream(); }).catch(() => {});
    }
  }
  init();
})();
