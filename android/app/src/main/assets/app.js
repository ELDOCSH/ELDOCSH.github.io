'use strict';
const $ = id => document.getElementById(id), stage = $('stage'), video = $('view'), arrow = $('arrow'), typer = $('typer'), note = $('note');
const desktop = matchMedia('(pointer:fine)').matches && !window.Native;
const phoneName = () => { try { return Native.name(); } catch { return new URLSearchParams(location.search).get('name') || 'موبايل'; } };
if (desktop) { for (const i of ['tpsw', 'scan', 'kbd', 'drag', 'right', 'speedrow']) $(i).hidden = true; $('full').hidden = false; $('arrow').style.display = 'none'; $('code').placeholder = 'اكتب الكود هنا'; $('room').classList.add('desk'); }

/* ---------- home: saved computers and the QR scanner ---------- */
const pcs = () => { try { return JSON.parse(localStorage.pcs || '[]'); } catch { return []; } };
const uid = p => p.pc || p.room;     // several computers can share one account
const keep = l => { localStorage.pcs = JSON.stringify(l); };
/* a newer version is on the phone: start it as soon as the home page is idle */
let newer = false;
function renew() { if (newer && !$('home').hidden && !$('upass').value && !$('uname').value) { try { Native.reload(); } catch {} } }
function home(text) { look4(); paintHome(text); }
function paintHome(text) {
  $('ver').textContent = 'نسخة ' + VERSION; if (newer) setTimeout(renew, 1500);
  turnPhone(); const mine = acct(); $('login').hidden = !!mine; $('me').hidden = !mine; if (mine) $('me').firstChild.textContent = 'حساب ' + mine.name;
  $('room').hidden = $('cam').hidden = $('helper').hidden = true; $('behelper').hidden = !box || !pcs().some(p => p.macs?.length); $('home').hidden = false; $('msg').textContent = text || '';
  const l = pcs(); $('code').value = ''; $('scan').querySelector('span').textContent = l.length ? 'اربط كمبيوتر تاني' : 'صوّر الكود'; $('pcs').textContent = ''; $('pcs').classList.toggle('many', l.length > 1);
  const make = (cls, text, ic, fn) => { const b = document.createElement('button'), s = document.createElement('span'); b.className = cls; if (ic) b.innerHTML = icon(ic); s.textContent = text; b.append(s); b.onclick = fn; return b; };
  const screen = (big, act, ic, fn, note, pic) => { const b = make('set', act, ic, fn), s = document.createElement('strong'); s.textContent = big; if (note) { const e = document.createElement('em'); e.textContent = note; e.className = note === UP ? 'up' : ''; s.append(document.createElement('br'), e); } b.prepend(s); if (pic) { b.classList.add('pic'); b.style.backgroundImage = `linear-gradient(#2a133100 35%,#2a1331e0),url(${pic})`; } return b; };
  const foot = () => { const f = document.createElement('div'); f.className = 'foot'; return f; };
  if (!l.length) { const d = document.createElement('div'); d.className = 'pc'; d.append(mine ? screen('بدوّر على كمبيوترك', 'دوّر تاني', 'monitor', () => look4()) : screen('كمبيوترك بحسابك', 'سجل دخول', 'monitor', () => $('uname').focus()), foot()); $('pcs').append(d); }
  for (const p of l) {
    const d = document.createElement('div'); d.className = 'pc';
    const a = screen(p.name, 'افتحه', 'desk', () => { if (desktop && set.fs) goFull(); grow(a, () => enter(p)); }, p.pc ? (near.has(p.pc) ? UP : 'مش باين دلوقتي') : '', shots()[uid(p)]);
    const b = make('del', 'امسحه', 'trash', () => { if (b.dataset.sure) { keep(pcs().filter(x => uid(x) !== uid(p))); const all = shots(); delete all[uid(p)]; localStorage.shots = JSON.stringify(all); home(); } else { b.dataset.sure = 1; b.lastChild.textContent = 'متأكد؟'; } });
    d.append(a, foot()); if (p.macs?.length && p.wake) d.append(make('wake', 'شغّله لو مقفول', 'power', () => grow(a, () => wake(p)))); d.append(b); $('pcs').append(d);
  }
}
/* a small picture of each computer as it last looked, kept on this device only */
function shots() { try { return JSON.parse(localStorage.shots || '{}'); } catch { return {}; } }
function snap() {
  if (!live || !video.videoWidth || locked || !pcinfo) return; const c = document.createElement('canvas'); c.width = 560; c.height = Math.round(560 * video.videoHeight / video.videoWidth); c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  const all = shots(), known = pcs().map(uid); for (const k of Object.keys(all)) if (!known.includes(k)) delete all[k]; if (!known.includes(uid(pcinfo))) return; all[uid(pcinfo)] = c.toDataURL('image/jpeg', .6); try { localStorage.shots = JSON.stringify(all); } catch {}
}
setInterval(snap, 15000);
/* the monitor on the home page grows into the real picture */
function grow(el, go) {
  if (!document.startViewTransition) return go();
  $('mid').style.viewTransitionName = 'none'; el.style.viewTransitionName = 'pc';
  document.startViewTransition(() => { el.style.viewTransitionName = ''; $('mid').style.viewTransitionName = ''; go(); });
}
/* ---------- the account ---------- */
const UP = 'شغال دلوقتي', near = new Set(); let finder, findT, findN = 0, found = null, seek = null;
let dev = localStorage.dev; if (!dev) localStorage.dev = dev = rand(9);
function acct() { try { return JSON.parse(localStorage.acct || 'null'); } catch { return null; } }
function look4() {        // ask which computers with this account are on
  quiet(); near.clear(); const a = acct(); if (!a) { if (!want) { signal?.close(); signal = null; } return; }
  const me = rand(12), to = `rb1/${a.room}/h`; findN = 0;
  const ask = () => { if (!finder) return; finder.send(to, 'acct', { t: 'who', sid: me }); if (++findN === 5 && !near.size && !$('home').hidden) $('msg').textContent = finder.online() ? 'مفيش كمبيوتر شغال بالحساب ده. افتح البرنامج على الكمبيوتر، وراجع إن الاسم والباسورد زي بعض بالظبط.' : 'الجهاز ده مش واصل للنت.'; };
  found = m => {
    if (m.sid !== me) return;
    if (m.t !== 'here' || typeof m.pc !== 'string' || m.pc === new URLSearchParams(location.search).get('self') || near.has(m.pc)) return;
    near.add(m.pc); const l = pcs(), old = l.find(x => uid(x) === m.pc), p = { ...old, pc: m.pc, room: a.room, id: 'acct', key: a.key, name: String(m.name).slice(0, 60) };
    keep(old ? l.map(x => x === old ? p : x) : [...l, p]); if (!$('home').hidden) paintHome();
  };
  seek = ask; finder = line(); finder.relisten([`rb1/${a.room}/c-${me}`]); if (finder.online()) ask();
  findT = setInterval(ask, 3000);
}
function quiet() { clearInterval(findT); finder = found = seek = null; }
/* The relay sockets opened on the home page are kept for the session: opening a computer then needs no new handshakes. */
const line = () => signal ||= new Signal([], id => id === 'acct' && acct()?.key || id === pcinfo?.id && pcinfo.key, (_, m) => { found?.(m); inbox?.(m); }, on => { if (on) { seek?.(); inbox?.({ t: 'up' }); } });
$('see').onchange = e => { $('upass').type = e.target.checked ? 'text' : 'password'; };
$('login').onsubmit = async e => {
  e.preventDefault(); const n = $('uname').value, p = $('upass').value, bad = weak(n, p), b = $('login').querySelector('button'); if (bad) { $('msg').textContent = bad; return; }
  b.disabled = true; $('msg').textContent = 'لحظة…'; try { localStorage.acct = JSON.stringify(await account(n, p)); navigator.storage?.persist?.().catch(() => {}); } finally { b.disabled = false; } $('upass').value = ''; document.activeElement?.blur?.(); home();
};
$('logout').onclick = () => { delete localStorage.acct; keep(pcs().filter(p => !p.pc)); delete localStorage.shots; home(); };
let eye;
$('scan').onclick = async () => {
  try { eye = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); }
  catch { return home('اسمح للبرنامج بالكاميرا من إعدادات الموبايل وجرّب تاني.'); }
  $('home').hidden = true; $('cam').hidden = false; $('eye').srcObject = eye;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const look = () => {
    if (!eye) return; const v = $('eye');
    if (v.videoWidth) {
      const k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * k; c.height = v.videoHeight * k; g.drawImage(v, 0, 0, c.width, c.height);
      const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      if (r && r.data.startsWith('RB1.')) { shut(); return scanned(r.data); }
    }
    setTimeout(look, 90);
  }; look();
};
function shut() { eye?.getTracks().forEach(t => t.stop()); eye = null; $('cam').hidden = true; }
$('nocam').onclick = () => { shut(); home(); };
function scanned(code) {
  const [, room, id, key, name] = code.split('.');
  try { enter({ room, id, key, name: dec.decode(unb64(name)) }); } catch { home('الكود مش مظبوط. صوّره تاني.'); }
}
async function typedCode(text) {
  const code = cleanCode(text); if (code.length !== 12) return home('الكود ١٢ حرف ورقم. راجعه واكتبه تاني.');
  $('msg').textContent = 'لحظة…'; enter({ ...await fromCode(code), name: 'الكمبيوتر' });
}
$('typed').onsubmit = e => { e.preventDefault(); typedCode($('code').value); };
window.back = () => { if (eye) { shut(); home(); return true; } if (!$('room').hidden) { if (!$('sheet').hidden) sheet(false); else if (!$('wkb').hidden) winKb(false); else if (!$('guide').hidden) $('guide').hidden = true; else if (gaming) play(false); else leave(); return true; } return false; };

/* ---------- connection ---------- */
let pcinfo, want = false, signal, sid, pc, moves, ctl, live = false, tries = 0, timer, again, n = 0, locked = false, since = 0, failed = false;
const LOCK = 'الكمبيوتر على شاشة القفل. لازم حد يفتحه من البيت.';
function say(text, button, fn) { note.textContent = text || ''; note.hidden = !text; if (button) { const b = document.createElement('button'); b.textContent = button; b.onclick = fn; note.append(b); } }
let wasLive = false;
function enter(p) { quiet(); wasLive = false; pcinfo = p; want = true; tries = 0; since = Date.now(); $('home').hidden = true; $('room').hidden = false; turnPhone(); if (desktop) stage.focus(); layout(); say('بفتح ' + p.name + '…'); connect(); }
function leave(text) { if (desktop && document.fullscreenElement) document.exitFullscreen().catch(() => {}); soft = false; winKb(false); typer.blur(); snap(); play(false); sheet(false); want = false; waker?.close(); queue.length = 0; send({ t: 'up' }); const p = pc; pc = null; setTimeout(() => p?.close(), 80); drop(); inbox = null; stage1 = ''; video.srcObject = null; W = 16; H = 9; zoom = 1; home(text); }
function drop() {
  clearTimeout(timer); clearInterval(again); live = false; clearMods(); held.clear(); noDrag(); sid = null; twice = false; inSeq = 0;
  if (pc) { pc.onconnectionstatechange = null; pc.close(); } pc = moves = ctl = null;
}
function retry(quick) {
  drop(); if (!want) return;
  const long = Date.now() - since > 25000;
  if (since > Date.now()) {} else if (!wasLive && long) say(failed ? 'الكمبيوتر شغال ورد، بس شبكة الموبايل مانعة الاتصال المباشر. محتاج سيرفر وسيط: على الكمبيوتر افتح «التحكم من بره البيت» في ريموت البيت.' : signal && !signal.online() ? 'الموبايل نفسه مش واصل للسيرفرات. شوف النت أو اقفل الـ VPN.' : 'الموبايل واصل، بس الكمبيوتر مش بيرد. اتأكد إن البرنامج عليه مكتوب فيه «جاهز»، ولو الكود اتغير صوّره تاني.', 'رجوع', () => leave());
  else if (wasLive) say('النت قطع، برجّع الاتصال…');
  timer = setTimeout(connect, quick ? 50 : Math.min(4000, 400 * 2 ** tries++));
}
let stage1 = '';
function connect() {
  drop(); if (!want) return; const me = sid = rand(12), info = pcinfo, to = `rb1/${info.room}/h`;
  const hello = () => { if (me !== sid || pc) return; s.send(to, info.id, { t: 'hello', sid: me, name: phoneName(), v: 3, dev, pc: info.pc, soft, tr: 1 }); step(s.online() ? 'ask' : 'net'); };
  // The relays stay connected between attempts, so each attempt starts at once.
  const s = line(); early = [];
  inbox = m => {
    if (me !== sid) return; if (m.t === 'up') return hello();
    if (m.sid !== me) return; if (m.t === 'busy') { step('wait'); return; }
    if (m.t === 'ice') { for (const c of m.c) addIce(c); return; }
    if (m.t === 'offer' && !pc) { step('join'); accept(m, me, info, to).catch(() => { if (me === sid) retry(); }); }
  };
  s.relisten([`rb1/${info.room}/c-${me}`]); hello();
  again = setInterval(hello, 2500); timer = setTimeout(() => { if (me === sid) { failed = !!pc; retry(); } }, 20000);
}
let inbox = null;
/* where the connection stands, in words: this is what tells a network problem from a computer that is off */
const STEP = { net: 'بوصل الموبايل بالنت…', ask: 'بنادي على ', wait: 'الكمبيوتر رد، بيجهّز…', join: 'الكمبيوتر رد، بفتح الشاشة…' };
function step(k) { if (stage1 === k || live || wasLive || since > Date.now()) return; stage1 = k; if (Date.now() - since < 25000 || k !== 'ask' && k !== 'net') say(STEP[k] + (k === 'ask' ? pcinfo.name + '…' : '')); }
/* Android hides the phone's own Wi-Fi address behind a made-up ".local" name that Windows often
   cannot look up, so put the real address back. */
function realIp(sdp) { let ip; try { ip = window.Native?.ip(); } catch {} return ip ? sdp.replace(/(a=candidate:\S+ \d udp \d+ )\S+\.local /gi, '$1' + ip + ' ') : sdp; }
let early = [];      // addresses that overtook the offer
function addIce(c) { if (typeof c !== 'string') return; if (pc?.remoteDescription) pc.addIceCandidate({ candidate: c, sdpMLineIndex: 0 }).catch(() => {}); else early.push(c); }
async function accept(m, me, info, to) {
  const p = pc = new RTCPeerConnection({ iceServers: m.ice || STUN, iceTransportPolicy: window.RB_RELAY ? 'relay' : 'all' });
  p.ontrack = e => {
    try { e.receiver.jitterBufferTarget = 0; } catch {} try { e.receiver.playoutDelayHint = 0; } catch {}
    if (e.track.kind === 'video') { video.srcObject = new MediaStream([e.track]); video.play().catch(() => {}); } else { $('sound').srcObject = new MediaStream([e.track]); $('sound').play().catch(() => {}); }   // apart, so sound never holds the picture back
  };
  p.onconnectionstatechange = () => {
    if (p !== pc) return;
    if (p.connectionState === 'failed') { failed = true; retry(true); }
    if (p.connectionState === 'disconnected') setTimeout(() => { if (p === pc && p.connectionState === 'disconnected') retry(true); }, 1500);
  };
  p.ondatachannel = e => {
    if (e.channel.label.startsWith('down:')) return take(e.channel);
    if (e.channel.label === 'm') { moves = e.channel; return; }
    ctl = e.channel; ctl.onmessage = x => message(JSON.parse(x.data)); ctl.onclose = () => { if (p === pc) retry(true); };
    const up = () => { if (p !== pc) return; clearTimeout(timer); clearInterval(again); live = wasLive = true; tries = 0; failed = false; heard = Date.now(); stage1 = ''; send({ t: 'q', v: set.q }); send({ t: 'clipon', v: set.clip }); clipOut(); waker?.close(); if (!set.seen) guide(); };
    ctl.readyState === 'open' ? up() : ctl.onopen = up;
  };
  await p.setRemoteDescription({ type: 'offer', sdp: m.sdp }); for (const c of early.splice(0)) addIce(c);
  const more = trickle(p, c => signal?.send(to, info.id, { t: 'ice', sid: me, c: c.map(x => realIp('a=' + x + ' ').slice(2).trim()) }));
  await p.setLocalDescription(await p.createAnswer()); await (m.tr ? soon(p) : gathered(p, 2500));
  if (p === pc) signal?.send(to, info.id, { t: 'answer', sid: me, sdp: realIp(p.localDescription.sdp) }); if (m.tr) more();
}
/* The computer may be sending while the picture here stands still: the phone paused it, or its decoder
   got stuck. Compare what was sent, what was decoded and what was shown, and mend it step by step. */
let soft = false, sentThere = 0, shown = 0, eye2 = { sent: 0, dec: 0, shown: 0, bad: 0, fixes: 0 };
(function count() { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => { shown++; count(); }); })();
const freshEye = () => { eye2 = { sent: sentThere, dec: 0, shown, bad: 0, fixes: eye2.fixes }; };
setInterval(async () => {
  if (!live || document.hidden || locked || !video.videoWidth || !pc) return freshEye(); const p = pc; let v; (await p.getStats()).forEach(s => { if (s.type === 'inbound-rtp' && s.kind === 'video') v = s; }); if (p !== pc || !v) return;
  const more = sentThere - eye2.sent, dec = v.framesDecoded - eye2.dec, seen = shown - eye2.shown, first = !eye2.dec; eye2 = { ...eye2, sent: sentThere, dec: v.framesDecoded, shown };
  if (first || more < 2) return; if (dec > 0 && seen > 0 && !video.paused) { eye2.bad = 0; if (eye2.fixes && ++eye2.good > 20) eye2.fixes = 0; return; }
  eye2.good = 0; const k = ++eye2.bad; if (k < 2) return; eye2.fixes++;
  send({ t: 'stuck', dec, seen, paused: video.paused, k });
  if (k === 2) { video.play().catch(() => {}); send({ t: 'key' }); }
  else if (k === 4) { const o = video.srcObject; video.srcObject = null; video.srcObject = new MediaStream(o.getVideoTracks()); video.play().catch(() => {}); send({ t: 'key' }); }
  else if (k >= 6) { soft = true; retry(true); }            // give up on this decoder: reconnect with the plain one
}, 1000);
let heard = 0, before = {};
setInterval(async () => {
  if (!live || document.hidden || !pc) return; const p = pc; let v; (await p.getStats()).forEach(s => { if (s.type === 'inbound-rtp' && s.kind === 'video') v = s; }); if (!v || p !== pc) return;
  const d = k => (v[k] || 0) - (before[k] || 0), ms = (a, b) => Math.round(d(a) / Math.max(1, d(b)) * 1000);
  send({ t: 'sees', wait: ms('jitterBufferDelay', 'jitterBufferEmittedCount'), dec: ms('totalDecodeTime', 'framesDecoded'), lost: d('packetsLost'), stop: d('freezeCount'), drop: d('framesDropped'), rtt: lastPing, hevc: RTCRtpReceiver.getCapabilities('video').codecs.some(c => /h265/i.test(c.mimeType)) }); before = v;
}, 10000);
let lastPing = 0;
function message(m) {
  heard = Date.now();
  if (m.t === 's') { locked = m.locked; $('mon').hidden = m.mons < 2; say(locked ? LOCK : video.videoWidth ? '' : 'اتوصلنا، مستني صورة الشاشة…'); }
  else if (m.t === 'at') { if (!placed || m.f) moveLocal(m.x, m.y); placed = true; }
  else if (m.t === 'clip') clipIn(m.s);
  else if (m.t === 'info') { twice = !!m.sure; pcinfo = { ...pcinfo, macs: m.macs, wake: m.wake }; keep(pcs().map(x => uid(x) === uid(pcinfo) ? pcinfo : x)); }
  else if (m.t === 'nopic') say('الكمبيوتر متوصل، بس الويندوز رافض يدّي صورة الشاشة. اقفل البرنامج على الكمبيوتر وافتحه تاني.');
  else if (m.t === 'nofile') xfer('ما اخترتش ملف');
  else if (m.t === 'pong') { if (m.f != null) sentThere = m.f; lastPing = Math.round(performance.now() - m.at); $('ping').textContent = lastPing + ' ms'; }
  else if (m.t === 'paired' && !pcinfo.pc) { pcinfo = { room: m.room, name: m.name, id: m.id, key: m.key }; keep([pcinfo, ...pcs().filter(x => x.room !== pcinfo.room)]); }
  else if (m.t === 'replaced') { drop(); want = false; say('الكمبيوتر اتقفل من هناك أو اتفتح من موبايل تاني.', 'افتحه هنا', () => enter(pcinfo)); }
}
let placed = false;
/* On mobile data a lost packet costs the reliable channel half a second. So clicks and keys also go twice over the
   fast one; they are numbered, and the computer does each of them once and in order. */
let twice = false, inSeq = 0; const ACTS = new Set(['b', 'tap', 'k', 'w', 'x', 'up']);
const send = m => {
  if (!live || ctl?.readyState !== 'open') return; if (!twice || !ACTS.has(m.t)) return ctl.send(JSON.stringify(m));
  const s = JSON.stringify({ ...m, i: ++inSeq }), c = moves, go = () => { if (c === moves && c?.readyState === 'open' && c.bufferedAmount < 8000) c.send(s); }; if (s.length < 900) { go(); setTimeout(go, 35); } ctl.send(s);
};
setInterval(() => { if (!live) return; if (Date.now() - heard > 6000) return retry(true); send({ t: 'ping', at: performance.now() }); }, 1500);
document.addEventListener('visibilitychange', () => { if (document.hidden) { send({ t: 'idle', v: true }); send({ t: 'up' }); clearMods(); endHeld(); noDrag(); } else { heard = Date.now(); freshEye(); send({ t: 'idle', v: false }); if (video.srcObject) video.play().catch(() => {}); if (want && pc?.connectionState !== 'connected') { tries = 0; since = Date.now(); connect(); } } });
addEventListener('online', () => { if (want) { tries = 0; connect(); } });

/* ---------- picture, zoom, and a cursor drawn on the phone so it never waits for the network ---------- */
let W = 16, H = 9, scale = 1, zoom = 1, px = 0, py = 0, cx = .5, cy = .5, dirty = false;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
video.addEventListener('resize', layout); video.addEventListener('playing', () => { video.classList.add('on'); if (live && !locked) say(''); }); video.addEventListener('emptied', () => { if (!video.srcObject) video.classList.remove('on'); }); new ResizeObserver(() => layout()).observe(stage);
let typing = false, plainScale = 0;
const covered = () => !typing ? 0 : $('wkb').hidden ? $('keys').offsetHeight : $('wkb').offsetHeight;
function layout() {
  if (video.videoWidth) { W = video.videoWidth; H = video.videoHeight; } const sw = stage.clientWidth, sh = stage.clientHeight;
  const fit = Math.min(sw / W, sh / H) || 1; if (!typing) plainScale = fit;
  scale = typing ? Math.max(fit, Math.min(sw / W, plainScale * 1.35)) : fit;     // a keyboard never makes the picture smaller
  video.style.width = W * scale + 'px'; video.style.height = H * scale + 'px'; if (typing) bring(); draw();
}
/* slide so that the spot being typed in sits in the free part above the keyboard */
function bring() { const vh = stage.clientHeight - covered(), h = H * scale * zoom, w = W * scale * zoom; py = vh * .5 - cy * h; if (w > stage.clientWidth) px = stage.clientWidth * .5 - cx * w; }
function draw() {
  const sw = stage.clientWidth, sh = stage.clientHeight - covered(), w = W * scale * zoom, h = H * scale * zoom;
  if ((zoom > 1 || typing) && set.touch === 'pad') { px = clamp(px, sw * .2 - cx * w, sw * .8 - cx * w); py = clamp(py, sh * .25 - cy * h, sh * .75 - cy * h); }
  px = w <= sw ? (sw - w) / 2 : clamp(px, sw - w, 0); py = h <= sh ? (sh - h) / 2 : clamp(py, sh - h, 0);
  const dot = v => Math.round(v * (devicePixelRatio || 1)) / (devicePixelRatio || 1);      // whole dots only, or letters blur
  video.style.transform = `translate(${dot(px)}px,${dot(py)}px) scale(${zoom})`; arrow.style.transform = `translate(${px + cx * w - 2}px,${py + cy * h - 2}px)`;
}
function moveLocal(x, y) { cx = clamp(x, 0, 1); cy = clamp(y, 0, 1); draw(); }
function moveTo(x, y) { cx = clamp(x, 0, 1); cy = clamp(y, 0, 1); placed = dirty = true; }
let settle = 0;
function loop() {
  // Moves may be dropped by the network, so the resting position is repeated a few times.
  if (dirty) { dirty = false; settle = 12; draw(); push(); } else if (settle && --settle % 4 === 0) push();
  pushTurn(); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
function push() { if (live && moves?.readyState === 'open' && moves.bufferedAmount < 2000) moves.send(JSON.stringify({ t: 'm', n: ++n, x: cx, y: cy })); }
function button(b, d) { dirty = false; settle = 0; draw(); send({ t: 'b', b, d, n: ++n, x: cx, y: cy }); }
/* a finger tap: the computer decides whether this spot needs one click or two to open */
function tapOpen() { if (typing) setTimeout(() => { bring(); draw(); }, 60); dirty = false; settle = 0; send({ t: 'tap', n: ++n, x: cx, y: cy }); clearMods(); }
function click(b) { button(b, 1); button(b, 0); clearMods(); }

/* ---------- a real mouse, when this runs on a laptop ---------- */
const at = e => { const r = stage.getBoundingClientRect(); moveTo((e.clientX - r.left - px) / (W * scale * zoom), (e.clientY - r.top - py) / (H * scale * zoom)); };
const down = new Set();
stage.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (gaming && desktop) turn(e.movementX, e.movementY); else at(e); });
stage.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' ) { stage.focus(); if (!gaming) stage.setPointerCapture(e.pointerId); } });
if (desktop) {
  stage.addEventListener('mousedown', e => { if (e.button > 2) return; e.preventDefault(); down.add(e.button); if (gaming) return press1('b' + e.button, true); at(e); button(e.button, 1); });
  addEventListener('mouseup', e => { if (!down.delete(e.button)) return; if (gaming) return press1('b' + e.button, false); at(e); button(e.button, 0); });
}
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaMode ? 40 : 1.2; wheel(e.deltaX * k, e.deltaY * k); }, { passive: false });

/* ---------- settings kept on this device ---------- */
const set = { touch: 'pad', speed: 1.2, clip: true, arrows: false, hidden: false, seen: false, fs: true, kb: 'phone', tpad: true, land: false, q: 'auto', fab: [.94, .8], helper: false };
try { Object.assign(set, JSON.parse(localStorage.set || '{}')); } catch {}
const keepSet = () => { localStorage.set = JSON.stringify(set); paint(); };

/* ---------- touch: a trackpad, or straight on the screen ---------- */
const fingers = new Map(); let downAt = 0, moved = 0, most = 0, lastTap = 0, holding = false, locking = false, mode = '', gap = 0, mid, wx = 0, wy = 0, press, long = false, spot = null;
function wheel(dx, dy) { wx += dx; wy += dy; const a = Math.trunc(wx), b = Math.trunc(wy); if (a || b) { wx -= a; wy -= b; send({ t: 'w', dx: a, dy: b }); } }
const two = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
let touching = 'pad';
const onDown = (el, way) => el.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return; e.preventDefault(); el.setPointerCapture(e.pointerId); if (!fingers.size) touching = way(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 1) {
    downAt = Date.now(); moved = 0; most = 1; mode = '';
    if (touching === 'pad') { if (downAt - lastTap < 280 && !locking) { holding = true; button(0, 1); } return; }
    // A second tap close by lands exactly on the first, so it counts as a double click.
    const again = spot && downAt - lastTap < 400 && Math.hypot(e.clientX - spot.x, e.clientY - spot.y) < 34;
    if (!again) at(e); spot = { x: e.clientX, y: e.clientY }; long = false;
    if (locking) { holding = true; button(0, 1); }
    else press = setTimeout(() => { long = true; navigator.vibrate?.(25); }, 420);
  } else { clearTimeout(press); if (!holding) mode = ''; most = Math.max(most, fingers.size); if (fingers.size === 2) { mid = two(); gap = mid.d; } }
});
const onMove = e => {
  const f = fingers.get(e.pointerId); if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; moved += Math.hypot(dx, dy);
  if (fingers.size === 1 && most === 1) {
    if (touching === 'pad') { if (moved < 4) return; const k = set.speed * (1.25 + Math.min(2.6, Math.hypot(dx, dy) / 9)); return moveTo(cx + dx * k / (W * scale * zoom), cy + dy * k / (H * scale * zoom)); }
    if (moved < 10) return; clearTimeout(press);
    if (long && !holding) { holding = true; button(0, 1); }
    if (holding) at(e); else if (zoom > 1 || typing) {      // enlarged: one finger slides the picture, and past its edge scrolls the page
      const ox = px, oy = py; mode = 'pan'; px += dx; py += dy; draw(); wheel(-(dx - (px - ox)) * 3, -(dy - (py - oy)) * 3);
    } else { mode = 'scroll'; wheel(-dx * 3, -dy * 3); }
  } else if (fingers.size === 2 && !holding) {
    const t = two(); if (!mode) { if (Math.abs(t.d - gap) > 26) mode = 'zoom'; else if (Math.hypot(t.x - mid.x, t.y - mid.y) > 10) mode = touching === 'direct' && zoom > 1 ? 'zoom' : 'scroll'; }
    if (mode === 'zoom') { const r = stage.getBoundingClientRect(), z = clamp(zoom * t.d / gap, 1, 5), fx = t.x - r.left, fy = t.y - r.top; px = fx - (mid.x - r.left - px) * z / zoom; py = fy - (mid.y - r.top - py) * z / zoom; zoom = z; gap = t.d; draw(); }
    else if (mode === 'scroll') wheel((mid.x - t.x) * 3, (mid.y - t.y) * 3);
    if (mode) mid = t;
  }
};
function lift(e) {
  if (!fingers.delete(e.pointerId) || fingers.size) return; clearTimeout(press);
  const up = e.type === 'pointerup', tap = up && Date.now() - downAt < 260 && moved < 12;
  if (holding) { holding = false; button(0, 0); clearMods(); lastTap = 0; return; }
  if (mode) return;
  if (touching === 'direct') { if (up && most === 1 && moved < 10) { if (long) click(2); else { tapOpen(); lastTap = Date.now(); } } else if (tap && most === 2) click(2); return; }
  if (tap) { if (most === 2) click(2); else if (most === 1 && !locking) { click(0); lastTap = Date.now(); } }
}
onDown(stage, () => set.touch); onDown($('surface'), () => 'pad');
for (const el of [stage, $('surface')]) { el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift); }
/* the upright trackpad's own buttons and scroll strip */
for (const [id, b] of [['lb', 0], ['rb', 2]]) {
  const el = $(id); let on = false; const go = d => { if (on === d) return; on = d; el.classList.toggle('hit', d); button(b, +d); if (!d) clearMods(); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); go(true); }); for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => go(false));
}

$('drag').onclick = () => { locking = !locking; if (set.touch === 'pad') button(0, locking ? 1 : 0); $('drag').classList.toggle('on', locking); $('drag').setAttribute('aria-pressed', locking); };
function noDrag() { locking = holding = false; $('drag').classList.remove('on'); }
$('right').onclick = () => click(2);

/* ---------- games: a stick, buttons, and relative mouse movement ---------- */
const held = new Set(); let gaming = false, rx = 0, ry = 0, stick = null, lookId = null, look0, wasXY;
const press1 = (g, d) => { if (d === held.has(g)) return; d ? held.add(g) : held.delete(g); g[0] === 'k' ? send({ t: 'k', c: +g.slice(1), d: +d }) : send({ t: 'b', b: +g[1], d: +d }); };
function endHeld() { for (const g of [...held]) press1(g, false); document.querySelectorAll('.hit').forEach(b => b.classList.remove('hit')); stick = lookId = null; knob(0, 0); }
function play(on) {
  if (gaming === on) return; gaming = on; if (!on) { endHeld(); send({ t: 'where' }); }
  if (desktop) { if (on) stage.requestPointerLock()?.catch?.(() => play(false)); else if (document.pointerLockElement) document.exitPointerLock(); }
  else { $('pad').hidden = !on; if (on) { typer.blur(); winKb(false); } }
  arrow.style.visibility = on ? 'hidden' : ''; $('game').classList.toggle('on', on); paint();
}
$('game').onclick = () => { sheet(false); play(!gaming); }; $('nogame').onclick = () => play(false);
document.addEventListener('pointerlockchange', () => { if (desktop && gaming && !document.pointerLockElement) play(false); });
$('wasd').onclick = () => { set.arrows = !set.arrows; for (const g of ['k87', 'k65', 'k83', 'k68', 'k38', 'k37', 'k40', 'k39']) press1(g, false); keepSet(); };
document.querySelectorAll('[data-g]').forEach(b => {
  const go = d => { b.classList.toggle('hit', d); press1(b.dataset.g, d); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); go(true); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => go(false));
});
function knob(x, y) { $('stick').firstElementChild.style.transform = `translate(${x}px,${y}px)`; }
function steer(e) {
  const r = $('stick').getBoundingClientRect(), R = r.width / 2; let x = e.clientX - r.left - R, y = e.clientY - r.top - R; const d = Math.hypot(x, y), k = d > R ? R / d : 1; knob(x * k, y * k);
  const [u, l, dn, rt] = set.arrows ? ['k38', 'k37', 'k40', 'k39'] : ['k87', 'k65', 'k83', 'k68'], on = d > R * .28;
  press1(u, on && y < -d * .38); press1(dn, on && y > d * .38); press1(l, on && x < -d * .38); press1(rt, on && x > d * .38);
}
const letGo = e => { if (stick !== e.pointerId) return; stick = null; knob(0, 0); for (const g of ['k87', 'k65', 'k83', 'k68', 'k38', 'k37', 'k40', 'k39']) press1(g, false); };
$('stick').addEventListener('pointerdown', e => { e.preventDefault(); if (stick !== null) return; stick = e.pointerId; $('stick').setPointerCapture(stick); steer(e); });
$('stick').addEventListener('pointermove', e => { if (stick === e.pointerId) steer(e); }); $('stick').addEventListener('pointerup', letGo); $('stick').addEventListener('pointercancel', letGo);
$('look').addEventListener('pointerdown', e => { e.preventDefault(); if (lookId !== null) return; lookId = e.pointerId; $('look').setPointerCapture(lookId); wasXY = [e.clientX, e.clientY]; look0 = [Date.now(), 0]; });
$('look').addEventListener('pointermove', e => { if (lookId !== e.pointerId) return; const dx = e.clientX - wasXY[0], dy = e.clientY - wasXY[1]; wasXY = [e.clientX, e.clientY]; look0[1] += Math.hypot(dx, dy); turn(dx * 2.2 * set.speed, dy * 2.2 * set.speed); });
for (const t of ['pointerup', 'pointercancel']) $('look').addEventListener(t, e => { if (lookId !== e.pointerId) return; lookId = null; if (t === 'pointerup' && Date.now() - look0[0] < 200 && look0[1] < 8) { press1('b0', true); press1('b0', false); } });
function turn(dx, dy) { rx += dx; ry += dy; }
function pushTurn() { const x = Math.trunc(rx), y = Math.trunc(ry); if (!x && !y || !live || moves?.readyState !== 'open') return; rx -= x; ry -= y; moves.send(JSON.stringify({ t: 'r', dx: x, dy: y })); }

/* ---------- the bar, the menu and the guide ---------- */
function sheet(on) { if (on) { typer.blur(); winKb(false); } $('sheet').hidden = !on; $('menu').setAttribute('aria-expanded', on); $('menu').classList.toggle('on', on); unsure(); }
$('menu').onclick = () => sheet($('sheet').hidden); $('sheet').onclick = e => { if (e.target === $('sheet')) sheet(false); };
function showBar(on) { set.hidden = !on; keepSet(); if (!on) { sheet(false); typer.blur(); winKb(false); } }
$('hide').onclick = () => showBar(false);
function paint() {
  const c = $('room').classList, was2 = typing; typing = !desktop && !gaming && (document.activeElement === typer || !$('wkb').hidden); c.toggle('gaming', gaming); c.toggle('typing', typing); if (was2 !== typing) layout(); c.toggle('tp', set.tpad); $('tpsw').setAttribute('aria-checked', set.tpad); c.toggle('fing', set.touch === 'direct' && !desktop); $('finger').classList.toggle('on', set.touch === 'direct'); $('finger').setAttribute('aria-pressed', set.touch === 'direct'); c.toggle('bare', set.hidden && !typing && !gaming);
  $('fab').style.left = `clamp(6px,calc(${set.fab[0] * 100}% - 24px),calc(100% - 54px))`; $('fab').style.top = `clamp(6px,calc(${set.fab[1] * 100}% - 24px),calc(100% - 54px))`;
  for (const [id, v] of [['qual', set.q]]) for (const b of $(id).children) { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-pressed', b.dataset.v === v); } $('speed').value = set.speed; $('speedv').textContent = '×' + (+set.speed).toFixed(1);
  $('clip').setAttribute('aria-checked', set.clip); $('snd').setAttribute('aria-checked', !$('sound').muted); $('wasd').textContent = set.arrows ? 'الأسهم' : 'WASD';
}
let fabAt = null;
$('fab').addEventListener('pointerdown', e => { fabAt = [e.clientX, e.clientY, false]; $('fab').setPointerCapture(e.pointerId); });
$('fab').addEventListener('pointermove', e => { if (!fabAt) return; if (Math.hypot(e.clientX - fabAt[0], e.clientY - fabAt[1]) > 10) fabAt[2] = true; if (fabAt[2]) { const r = $('mid').getBoundingClientRect(); set.fab = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; paint(); } });
let fabDragged = false;
$('fab').addEventListener('pointerup', () => { fabDragged = !!fabAt?.[2]; fabAt = null; if (fabDragged) keepSet(); });
$('fab').onclick = () => { if (!fabDragged) showBar(true); fabDragged = false; };
$('finger').onclick = () => { if (locking) { if (set.touch === 'pad') button(0, 0); noDrag(); } set.touch = set.touch === 'pad' ? 'direct' : 'pad'; keepSet(); draw(); };
$('speed').oninput = e => { set.speed = +e.target.value; keepSet(); };
$('tpsw').onclick = () => { set.tpad = !set.tpad; keepSet(); }; $('turn').onclick = () => { set.land = !matchMedia('(orientation:landscape)').matches; keepSet(); turnPhone(); }; $('game2').onclick = () => $('game').click();
function turnPhone() { try { window.Native?.land(!!set.land && !$('room').hidden); } catch {} }
$('winkey').onclick = () => { tapKey(91); sheet(false); };
/* each gesture is drawn: a filled dot is a finger, a ring is a tap, a line is where it travels */
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="currentColor"/>`, ring = (x, y, r = 16) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="2.6"/>`;
const go = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), h = k => `${x2 - 9 * Math.cos(a + k)} ${y2 - 9 * Math.sin(a + k)}`; return `<path d="M${x1} ${y1}L${x2} ${y2}M${h(.6)}L${x2} ${y2}L${h(-.6)}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`; };
const G = { move: dot(18, 40) + go(32, 34, 66, 16), tap: dot(38, 30) + ring(38, 30), twice: dot(38, 30) + ring(38, 30) + ring(38, 30, 24), hold: dot(20, 32) + ring(20, 32) + go(42, 32, 70, 32), two: dot(26, 30) + ring(26, 30) + dot(56, 30) + ring(56, 30), scroll: dot(26, 40) + dot(50, 40) + go(38, 26, 38, 2), zoom: dot(30, 36) + dot(46, 22) + go(20, 45, 6, 57) + go(56, 13, 70, 1), press: dot(38, 30) + ring(38, 30) + `<path d="M38 6v-6M62 30h6M8 30h6M38 54v6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`, swipe: dot(38, 44) + go(38, 30, 38, 4) };
function guide() {
  typer.blur();
  const l = desktop ? [['', 'تبعت ملف', 'اسحبه وارميه على الشاشة'], ['', 'نسخ ولصق', 'انسخ من هنا والصق هناك، والعكس'], ['', 'الأدوات', 'وقّف الماوس على آخر حرف الشاشة من فوق'], ['', 'ألعاب', 'الماوس بيتمسك جوه اللعبة، وEsc بيسيبه']]
    : set.touch === 'pad' ? [['move', 'حرّك السهم', 'صباع واحد في أي مكان'], ['tap', 'كليك', 'لمسة'], ['twice', 'دبل كليك', 'لمستين ورا بعض'], ['two', 'كليك يمين', 'لمسة بصباعين'], ['hold', 'سحب وتحديد', 'لمسة وبعدها سحب'], ['scroll', 'تمرير', 'صباعين فوق أو تحت'], ['zoom', 'تكبير', 'ابعد صباعينك']]
    : [['tap', 'افتح', 'لمسة على أي حاجة'], ['press', 'كليك يمين', 'ضغطة طويلة'], ['hold', 'سحب وتحديد', 'ضغطة طويلة وسحب'], ['swipe', 'تمرير', 'صباع واحد، ولو مكبّر يحرّك الشاشة'], ['zoom', 'تكبير', 'ابعد صباعينك']];
  $('gtitle').textContent = desktop ? 'قبل ما تبدأ' : 'صوابعك هي الماوس'; $('glist').textContent = ''; $('glist').classList.toggle('text', desktop); $('glist').style.setProperty('--n', l.length);
  for (const [g, a, b] of l) { const li = document.createElement('li'), t = document.createElement('strong'); if (g) li.innerHTML = `<svg viewBox="0 0 76 58" aria-hidden="true">${G[g]}</svg>`; t.textContent = a; li.append(t, b); $('glist').append(li); }
  $('guide').hidden = false;
}
$('help').onclick = () => { sheet(false); guide(); }; $('gok').onclick = () => { $('guide').hidden = true; set.seen = true; keepSet(); if (desktop) stage.focus(); };

/* ---------- power ---------- */
let sure = null, sureT;
function unsure() { clearTimeout(sureT); if (sure) sure.classList.remove('on'); sure = null; $('pwarn').textContent = ''; }
const WARN = { lock: 'بعد القفل لازم حد يفتح الشاشة من البيت. دوس تاني للتأكيد.', sleep: 'مش هتوصل للكمبيوتر غير لما يصحى. دوس تاني للتأكيد.', restart: 'أي شغل مش محفوظ هيضيع، ولازم حد يدخل على الويندوز بعدها. دوس تاني للتأكيد.', shutdown: 'أي شغل مش محفوظ هيضيع. دوس تاني للتأكيد.' };
document.querySelectorAll('[data-power]').forEach(b => b.onclick = () => {
  if (sure !== b) { unsure(); sure = b; b.classList.add('on'); $('pwarn').textContent = WARN[b.dataset.power]; sureT = setTimeout(unsure, 6000); return; }
  const v = b.dataset.power; send({ t: 'power', v }); sheet(false); if (v !== 'lock') setTimeout(() => leave({ sleep: 'الكمبيوتر دخل سليب.', restart: 'الكمبيوتر بيعمل ريستارت.', shutdown: 'الكمبيوتر بيقفل.' }[v]), 700);
});

/* ---------- shared clipboard (text) ---------- */
let clipLast = '';
async function clipOut() {
  if (!live || !set.clip || document.hidden) return; let s;
  try { s = window.Native ? Native.clipGet() : await navigator.clipboard.readText(); } catch { return; }
  if (!s || s === clipLast || s.length > 50000) return; clipLast = s; send({ t: 'clip', s });
}
window.clipChanged = clipOut; addEventListener('focus', () => setTimeout(clipOut, 60));
function clipIn(s) { if (!set.clip || typeof s !== 'string' || s === clipLast) return; clipLast = s; try { window.Native ? Native.clipSet(s) : navigator.clipboard.writeText(s).catch(() => {}); } catch {} }
$('clip').onclick = () => { set.clip = !set.clip; keepSet(); send({ t: 'clipon', v: set.clip }); clipOut(); };

/* ---------- files ---------- */
const queue = []; let sending = null, xt;
function xfer(name, part, stop) { clearTimeout(xt); $('xfer').hidden = false; $('xname').textContent = name; $('xbar').hidden = part == null; if (part != null) $('xbar').value = part; $('xstop').hidden = !stop; $('xstop').onclick = stop || null; if (!stop) xt = setTimeout(() => { $('xfer').hidden = true; }, 5000); }
$('up').onclick = () => { sheet(false); $('file').click(); }; $('file').onchange = () => { give($('file').files); $('file').value = ''; };
function give(list) { queue.push(...list); nextFile(); }
stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); give(e.dataTransfer.files); });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => e.preventDefault());
async function nextFile() {
  if (sending || !queue.length) return; if (!live) { setTimeout(nextFile, 1000); return; }
  const f = sending = queue.shift(), c = pc.createDataChannel('up:' + JSON.stringify({ name: f.name, size: f.size })); let stopped = false;
  c.binaryType = 'arraybuffer'; c.bufferedAmountLowThreshold = 128 << 10;
  const answer = new Promise(ok => { c.onmessage = e => ok(JSON.parse(e.data)); c.onclose = () => ok({ err: 'cut' }); });
  try {
    await new Promise((ok, no) => { c.onopen = ok; setTimeout(no, 8000); });
    for (let o = 0; o < f.size && !stopped && c.readyState === 'open';) {
      const b = await f.slice(o, o + (64 << 10)).arrayBuffer(); if (stopped || c.readyState !== 'open') break; c.send(b); o += b.byteLength;
      xfer('ببعت ' + f.name, o / f.size, () => { stopped = true; c.close(); });
      if (c.bufferedAmount > 512 << 10) await new Promise(ok => { c.onbufferedamountlow = ok; c.addEventListener('close', ok); });
    }
    if (!stopped && c.readyState === 'open') c.send('end');
    const r = stopped ? { err: 'stop' } : await answer;
    xfer(r.ok ? f.name + ' وصل في Downloads' : r.err === 'stop' ? 'اتلغى' : r.err === 'disk' ? 'الكمبيوتر معرفش يحفظ ' + f.name : 'النت قطع قبل ما ' + f.name + ' يوصل. ابعته تاني.');
  } catch { xfer('معرفتش أبعت ' + f.name); }
  c.close(); sending = null; nextFile();
}
$('get').onclick = () => { sheet(false); send({ t: 'getfile' }); xfer('اختار الملف من النافذة اللي فتحت على الكمبيوتر'); };
function take(c) {
  let h; try { h = JSON.parse(c.label.slice(5)); } catch { return c.close(); }
  c.binaryType = 'arraybuffer'; let got = 0, id = null, parts = [], done = false;
  const fail = () => { if (done) return; done = true; if (id) Native.fileEnd(id, false); xfer('الملف ما كملش. جرّب تاني.'); };
  if (window.Native) { id = Native.fileOpen(h.name, h.size); if (!id) { done = true; xfer('مفيش مكان يكفي على الموبايل'); return c.close(); } }
  c.onclose = fail;
  c.onmessage = e => {
    if (done) return;
    if (typeof e.data === 'string') {
      if (got !== h.size) return fail(); done = true; c.send('ok');
      if (window.Native) return xfer(Native.fileEnd(id, true) ? h.name + ' اتحفظ في Downloads' : 'معرفتش أحفظ ' + h.name);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts)); a.download = h.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return xfer(h.name + ' وصل');
    }
    got += e.data.byteLength;
    if (window.Native) { const u = new Uint8Array(e.data); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); if (!Native.fileWrite(id, btoa(s))) { c.close(); return fail(); } } else parts.push(e.data);
    xfer('بجيب ' + h.name, h.size ? got / h.size : 1, () => { c.close(); fail(); });
  };
}

/* ---------- switching the computer on ---------- */
const box = window.Native || window.Desk, wid = p => 'w-' + uid(p); let waker, wakeT;
function relay(list, onmsg, onstate) { return new Signal(list.map(p => `rb1/${p.room}/w`), id => list.find(p => wid(p) === id)?.wake, (id, m) => onmsg(list.find(p => wid(p) === id), m), onstate); }
const tellW = (s, p, m) => s.send(`rb1/${p.room}/w`, wid(p), { ...m, at: Date.now() });
function wake(p) {
  try { box?.wake(JSON.stringify(p.macs)); } catch {}   // works by itself on the home Wi-Fi
  waker?.close(); clearTimeout(wakeT); const s = waker = relay([p], (_, m) => { if (m.t === 'woke' && want) say('الجهاز المساعد بعت أمر التشغيل. مستني الكمبيوتر يفتح…', 'رجوع', () => leave()); }, on => { if (on) tellW(s, p, { t: 'wake' }); });
  wakeT = setTimeout(() => s.close(), 30000); enter(p); since = Date.now() + 95000; say('بشغّل ' + p.name + '…', 'رجوع', () => leave());
}
function helper(on) {
  const l = pcs().filter(p => p.macs?.length && p.wake); if (on && !l.length) on = false;
  set.helper = on; keepSet(); waker?.close(); waker = null; try { window.Native?.dim(on); } catch {}
  if (!on) { $('helper').hidden = true; return home(); }
  $('home').hidden = true; $('helper').hidden = false; $('helplog').textContent = 'بوصل…';
  const s = waker = relay(l, (p, m) => {
    if (m.t !== 'wake' || !p || Math.abs(Date.now() - m.at) > 300000) return;
    box.wake(JSON.stringify(p.macs)); tellW(s, p, { t: 'woke' }); $('helplog').textContent = 'آخر تشغيل لـ ' + p.name + ' الساعة ' + new Date().toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
  }, up => { if (!up) $('helplog').textContent = 'النت مقطوع، بحاول تاني…'; else if (!$('helplog').textContent.startsWith('آخر')) $('helplog').textContent = 'جاهز.'; });
}
$('behelper').onclick = () => helper(true); $('nohelp').onclick = () => helper(false);

/* ---------- keyboard ---------- */
const tapKey = c => { send({ t: 'k', c, d: 1 }); send({ t: 'k', c, d: 0 }); };
// Phone keyboards do not report real keys, so compare the text before and after.
const PAD = '\u200b'.repeat(8); let was = PAD;
function resetTyper() { typer.value = was = PAD; typer.setSelectionRange(PAD.length, PAD.length); }
typer.addEventListener('input', e => {
  const now = typer.value; let i = 0; while (i < was.length && i < now.length && was[i] === now[i]) i++;
  const add = now.slice(i).replace(/\u200b/g, ''); for (let k = was.length - i; k > 0; k--) tapKey(8); was = now;
  if (add) { const c = add.toUpperCase().charCodeAt(0); if (mods.size && add.length === 1 && (c >= 65 && c <= 90 || c >= 48 && c <= 57)) tapKey(c); else send({ t: 'x', s: add }); clearMods(); }
  if (!e.isComposing && (now.length > 200 || now.length < 4 || add.includes('\n'))) resetTyper();
});
typer.addEventListener('focus', () => { resetTyper(); paint(); }); typer.addEventListener('blur', () => { setTimeout(paint); });
for (const i of ['r1', 'keys']) $(i).addEventListener('mousedown', e => e.preventDefault());   // the phone keyboard stays open
$('nokbd').onclick = () => typer.blur();
const phoneKb = () => typer.focus({ preventScroll: true });
$('kbd').onclick = () => { if (set.kb === 'win') winKb(true); else phoneKb(); };
$('towin').onclick = () => { set.kb = 'win'; keepSet(); typer.blur(); winKb(true); };
function winKb(on) { const k = $('wkb'); if (k.hidden === !on) return; k.hidden = !on; if (!on) clearMods(); paint(); layout(); }
for (const row of WKB) {
  const line = document.createElement('div'); $('wkb').append(line);
  for (const [label, code, width = 1, ar] of row) {
    const b = document.createElement('button'); b.style.flex = width + ' 1 0'; b.textContent = label; b.dataset.w = code; if (!label) b.setAttribute('aria-label', 'مسافة'); if (ar) { const s = document.createElement('small'); s.textContent = ar; b.append(s); } line.append(b);
    if (typeof code === 'string') {
      if (code[0] === 'm') b.dataset.mod = code.slice(1);
      else b.onclick = { close: () => winKb(false), phone: () => { set.kb = 'phone'; keepSet(); winKb(false); phoneKb(); }, lang: () => { for (const [c, d] of [[18, 1], [16, 1], [16, 0], [18, 0]]) send({ t: 'k', c, d }); } }[code];
      continue;
    }
    let rep; const up = () => { if (!b.classList.contains('hit')) return; clearTimeout(rep); clearInterval(rep); b.classList.remove('hit'); send({ t: 'k', c: code, d: 0 }); clearMods(); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('hit'); send({ t: 'k', c: code, d: 1 }); rep = setTimeout(() => { rep = setInterval(() => send({ t: 'k', c: code, d: 1 }), 45); }, 420); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
  }
}
const mods = new Set(), modButtons = document.querySelectorAll('[data-mod]');
modButtons.forEach(b => b.onclick = () => { const c = +b.dataset.mod, on = !mods.has(c); on ? mods.add(c) : mods.delete(c); modButtons.forEach(x => { if (+x.dataset.mod === c) x.classList.toggle('on', on); }); send({ t: 'k', c, d: on ? 1 : 0 }); });
function clearMods() { if (!mods.size) return; for (const c of mods) send({ t: 'k', c, d: 0 }); mods.clear(); modButtons.forEach(b => b.classList.remove('on')); }
document.querySelectorAll('[data-key]').forEach(b => b.onclick = () => { tapKey(+b.dataset.key); clearMods(); });
document.querySelectorAll('[data-combo]').forEach(b => b.onclick = () => { const k = b.dataset.combo.split(',').map(Number); k.forEach(c => send({ t: 'k', c, d: 1 })); k.reverse().forEach(c => send({ t: 'k', c, d: 0 })); clearMods(); sheet(false); });

// A real keyboard: send the physical key, so the layout chosen on the far computer decides the letter.
const VK = { Escape: 27, Tab: 9, Enter: 13, NumpadEnter: 13, Backspace: 8, Space: 32, CapsLock: 20, ShiftLeft: 160, ShiftRight: 161, ControlLeft: 162, ControlRight: 163, AltLeft: 164, AltRight: 165, MetaLeft: 91, MetaRight: 92, ContextMenu: 93, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, PrintScreen: 44, Insert: 45, Delete: 46, NumLock: 144, ScrollLock: 145, Pause: 19, Semicolon: 186, Equal: 187, Comma: 188, Minus: 189, Period: 190, Slash: 191, Backquote: 192, BracketLeft: 219, Backslash: 220, BracketRight: 221, Quote: 222, IntlBackslash: 226, NumpadMultiply: 106, NumpadAdd: 107, NumpadSubtract: 109, NumpadDecimal: 110, NumpadDivide: 111 };
for (let i = 0; i < 26; i++) VK['Key' + String.fromCharCode(65 + i)] = 65 + i;
for (let i = 0; i < 10; i++) { VK['Digit' + i] = 48 + i; VK['Numpad' + i] = 96 + i; }
for (let i = 1; i < 25; i++) VK['F' + i] = 111 + i;
for (const [ev, d] of [['keydown', 1], ['keyup', 0]]) stage.addEventListener(ev, e => { if (e.target !== stage || !VK[e.code]) return; e.preventDefault(); send({ t: 'k', c: VK[e.code], d }); });
addEventListener('blur', () => { if (desktop) { down.clear(); send({ t: 'up' }); clearMods(); } });
/* On a laptop the picture takes the whole screen, dot for dot, which is what keeps letters crisp.
   The tools slide down when the mouse rests on the very top edge. */
async function goFull() { if (document.fullscreenElement) return; try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { return; } navigator.keyboard?.lock?.().catch(() => {}); }
$('full').onclick = async () => { if (document.fullscreenElement) { set.fs = false; await document.exitFullscreen(); } else { set.fs = true; await goFull(); } keepSet(); stage.focus(); };
let peekT = null; const peek = on => { clearTimeout(peekT); peekT = null; $('room').classList.toggle('peek', on); };
document.addEventListener('fullscreenchange', () => { const on = desktop && !!document.fullscreenElement; $('room').classList.toggle('imm', on); $('full').querySelector('span').textContent = on ? 'نافذة عادية' : 'ملء الشاشة'; peek(false); layout(); });
if (desktop) addEventListener('pointermove', e => {
  const c = $('room').classList; if (!c.contains('imm') || gaming) return;
  if (c.contains('peek')) { if (e.clientY > 84 && $('sheet').hidden) peek(false); } else if (e.clientY > 1) { clearTimeout(peekT); peekT = null; } else peekT ||= setTimeout(() => peek(true), 300);
}, true);

$('qual').onclick = e => { const v = e.target.dataset.v; if (!v) return; set.q = v; keepSet(); send({ t: 'q', v }); };
$('snd').onclick = () => { $('sound').muted = !$('sound').muted; paint(); };
$('mon').onclick = () => send({ t: 'mon' }); $('out').onclick = () => leave();
// The program's own account wins; one typed in this window stays until its owner signs out.
if (window.Desk?.account) { const a = Desk.account(); if (a) { localStorage.acct = JSON.stringify(a); localStorage.lent = 1; } else if (localStorage.lent) { delete localStorage.lent; delete localStorage.acct; keep(pcs().filter(p => !p.pc)); } if (a) $('logout').style.display = 'none'; }
setTimeout(() => { try { window.Native?.fine?.(); } catch {} }, 1500);      // tells the updater that this version starts
window.updated = () => { newer = true; renew(); };
paint(); set.helper ? helper(true) : home();
