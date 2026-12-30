'use strict';
const $ = id => document.getElementById(id), stage = $('stage'), video = $('view'), arrow = $('arrow'), typer = $('typer'), note = $('note');
const desktop = matchMedia('(pointer:fine)').matches && !window.Native;
const phoneName = () => { try { return Native.name(); } catch { return new URLSearchParams(location.search).get('name') || 'موبايل'; } };
if (desktop) { $('scan').hidden = $('kbd').hidden = $('drag').hidden = $('right').hidden = true; $('full').hidden = false; $('arrow').style.display = 'none'; $('bar').style.flexWrap = 'wrap'; $('bar').prepend($('out'), $('full'), $('qual'), $('snd'), $('mon')); }

/* ---------- home: saved computers and the QR scanner ---------- */
const pcs = () => { try { return JSON.parse(localStorage.pcs || '[]'); } catch { return []; } };
const keep = l => { localStorage.pcs = JSON.stringify(l); };
function home(text) {
  $('room').hidden = $('cam').hidden = true; $('home').hidden = false; $('msg').textContent = text || '';
  const l = pcs(); $('code').value = ''; $('tip').textContent = desktop && !l.length ? 'افتح «ريموت البيت» على الكمبيوتر التاني، واكتب هنا الكود اللي تحت الباركود.' : l.length ? 'دوس على الكمبيوتر عشان يفتح.' : 'افتح «ريموت البيت» على الكمبيوتر، وبعدين صوّر الكود اللي هيظهر.';
  $('scan').textContent = l.length ? 'اربط كمبيوتر تاني' : 'صوّر الكود'; $('pcs').textContent = '';
  for (const p of l) {
    const d = document.createElement('div'), a = document.createElement('button'), b = document.createElement('button'); d.className = 'pc';
    a.textContent = p.name; b.textContent = 'امسح'; a.onclick = () => enter(p);
    b.onclick = () => { if (b.dataset.sure) { keep(pcs().filter(x => x.room !== p.room)); home(); } else { b.dataset.sure = 1; b.textContent = 'متأكد؟'; } };
    d.append(a, b); $('pcs').append(d);
  }
}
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
window.back = () => { if (eye) { shut(); home(); return true; } if (!$('room').hidden) { leave(); return true; } return false; };

/* ---------- connection ---------- */
let pcinfo, want = false, signal, sid, pc, moves, ctl, live = false, tries = 0, timer, again, n = 0, locked = false, since = 0, failed = false;
const LOCK = 'الكمبيوتر على شاشة القفل. لازم حد يفتحه من البيت.';
function say(text, button, fn) { note.textContent = text || ''; note.hidden = !text; if (button) { const b = document.createElement('button'); b.textContent = button; b.onclick = fn; note.append(b); } }
function enter(p) { pcinfo = p; want = true; tries = 0; since = Date.now(); $('home').hidden = true; $('room').hidden = false; if (desktop) stage.focus(); layout(); say('بفتح ' + p.name + '…'); connect(); }
function leave(text) { want = false; send({ t: 'up' }); const p = pc; pc = null; setTimeout(() => p?.close(), 80); drop(); video.srcObject = null; W = 16; H = 9; zoom = 1; home(text); }
function drop() {
  clearTimeout(timer); clearInterval(again); live = false; clearMods(); signal?.close(); signal = null;
  if (pc) { pc.onconnectionstatechange = null; pc.close(); } pc = moves = ctl = null;
}
function retry(quick) {
  drop(); if (!want) return;
  const long = Date.now() - since > 25000;
  if (!video.srcObject && long) say(failed ? 'الكمبيوتر رد، بس الشبكة مانعة الاتصال المباشر. جرّب واي فاي، أو فعّل TURN من البرنامج على الكمبيوتر.' : 'الكمبيوتر مش بيرد. اتأكد إنه مفتوح وعليه نت.', 'رجوع', () => leave());
  else if (video.srcObject) say('النت قطع، برجّع الاتصال…');
  timer = setTimeout(connect, quick ? 50 : Math.min(4000, 400 * 2 ** tries++));
}
function connect() {
  drop(); if (!want) return; const me = sid = rand(12), info = pcinfo, to = `rb1/${info.room}/h`;
  const hello = () => { if (me === sid && !pc) s.send(to, info.id, { t: 'hello', sid: me, name: phoneName() }); };
  const s = signal = new Signal(`rb1/${info.room}/c-${me}`, id => id === info.id && info.key, (_, m) => { if (me === sid && m.t === 'offer' && !pc) accept(m, me, info, to).catch(() => { if (me === sid) retry(); }); }, on => { if (on) hello(); });
  again = setInterval(hello, 3000); timer = setTimeout(() => { if (me === sid) { failed = !!pc; retry(); } }, 16000);
}
async function accept(m, me, info, to) {
  const p = pc = new RTCPeerConnection({ iceServers: m.ice || STUN });
  p.ontrack = e => {
    try { e.receiver.jitterBufferTarget = 0; } catch {} try { e.receiver.playoutDelayHint = 0; } catch {}
    if (e.track.kind === 'video') { video.srcObject = e.streams[0]; video.play().catch(() => {}); }
  };
  p.onconnectionstatechange = () => {
    if (p !== pc) return;
    if (p.connectionState === 'failed') { failed = true; retry(true); }
    if (p.connectionState === 'disconnected') setTimeout(() => { if (p === pc && p.connectionState === 'disconnected') retry(true); }, 1500);
  };
  p.ondatachannel = e => {
    if (e.channel.label === 'm') { moves = e.channel; return; }
    ctl = e.channel; ctl.onmessage = x => message(JSON.parse(x.data)); ctl.onclose = () => { if (p === pc) retry(true); };
    const go = () => { if (p !== pc) return; clearTimeout(timer); clearInterval(again); live = true; tries = 0; failed = false; heard = Date.now(); signal?.close(); signal = null; send({ t: 'q', v: QUAL[pick][1] }); };
    ctl.readyState === 'open' ? go() : ctl.onopen = go;
  };
  await p.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await p.setLocalDescription(await p.createAnswer()); await gathered(p, 2500);
  if (p === pc) signal?.send(to, info.id, { t: 'answer', sid: me, sdp: p.localDescription.sdp });
}
let heard = 0;
function message(m) {
  heard = Date.now();
  if (m.t === 's') { locked = m.locked; $('mon').hidden = m.mons < 2; say(locked ? LOCK : ''); }
  else if (m.t === 'at') { if (!placed) moveLocal(m.x, m.y); placed = true; }
  else if (m.t === 'pong') $('ping').textContent = Math.round(performance.now() - m.at) + ' ms';
  else if (m.t === 'paired') { pcinfo = { room: m.room, name: m.name, id: m.id, key: m.key }; keep([pcinfo, ...pcs().filter(x => x.room !== pcinfo.room)]); }
  else if (m.t === 'replaced') { drop(); want = false; say('الكمبيوتر اتقفل من هناك أو اتفتح من موبايل تاني.', 'افتحه هنا', () => enter(pcinfo)); }
}
let placed = false;
const send = m => { if (live && ctl?.readyState === 'open') ctl.send(JSON.stringify(m)); };
setInterval(() => { if (!live) return; if (Date.now() - heard > 6000) return retry(true); send({ t: 'ping', at: performance.now() }); }, 1500);
document.addEventListener('visibilitychange', () => { if (document.hidden) { send({ t: 'up' }); clearMods(); } else { heard = Date.now(); if (want && pc?.connectionState !== 'connected') { tries = 0; since = Date.now(); connect(); } } });
addEventListener('online', () => { if (want) { tries = 0; connect(); } });

/* ---------- picture, zoom, and a cursor drawn on the phone so it never waits for the network ---------- */
let W = 16, H = 9, scale = 1, zoom = 1, px = 0, py = 0, cx = .5, cy = .5, dirty = false;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
video.addEventListener('resize', layout); new ResizeObserver(() => layout()).observe(stage);
function layout() { if (video.videoWidth) { W = video.videoWidth; H = video.videoHeight; } scale = Math.min(stage.clientWidth / W, stage.clientHeight / H) || 1; video.style.width = W * scale + 'px'; video.style.height = H * scale + 'px'; draw(); }
function draw() {
  const sw = stage.clientWidth, sh = stage.clientHeight, w = W * scale * zoom, h = H * scale * zoom;
  if (zoom > 1) { px = clamp(px, sw * .2 - cx * w, sw * .8 - cx * w); py = clamp(py, sh * .2 - cy * h, sh * .8 - cy * h); }
  px = w <= sw ? (sw - w) / 2 : clamp(px, sw - w, 0); py = h <= sh ? (sh - h) / 2 : clamp(py, sh - h, 0);
  video.style.transform = `translate(${px}px,${py}px) scale(${zoom})`; arrow.style.transform = `translate(${px + cx * w - 2}px,${py + cy * h - 2}px)`;
}
function moveLocal(x, y) { cx = clamp(x, 0, 1); cy = clamp(y, 0, 1); draw(); }
function moveTo(x, y) { cx = clamp(x, 0, 1); cy = clamp(y, 0, 1); placed = dirty = true; }
let settle = 0;
(function loop() {
  // Moves may be dropped by the network, so the resting position is repeated a few times.
  if (dirty) { dirty = false; settle = 12; draw(); push(); } else if (settle && --settle % 4 === 0) push();
  requestAnimationFrame(loop);
})();
function push() { if (live && moves?.readyState === 'open' && moves.bufferedAmount < 2000) moves.send(JSON.stringify({ t: 'm', n: ++n, x: cx, y: cy })); }
function button(b, d) { dirty = false; settle = 0; draw(); send({ t: 'b', b, d, n: ++n, x: cx, y: cy }); }
function click(b) { button(b, 1); button(b, 0); clearMods(); }

/* ---------- a real mouse, when this runs on a laptop ---------- */
const at = e => { const r = stage.getBoundingClientRect(); moveTo((e.clientX - r.left - px) / (W * scale * zoom), (e.clientY - r.top - py) / (H * scale * zoom)); };
const down = new Set();
stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') at(e); });
stage.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.target.closest('#note')) { stage.focus(); stage.setPointerCapture(e.pointerId); } });
if (desktop) {
  stage.addEventListener('mousedown', e => { if (e.button > 2 || e.target.closest('#note')) return; e.preventDefault(); at(e); down.add(e.button); button(e.button, 1); });
  addEventListener('mouseup', e => { if (!down.delete(e.button)) return; at(e); button(e.button, 0); });
}
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaMode ? 40 : 1.2; wheel(e.deltaX * k, e.deltaY * k); }, { passive: false });

/* ---------- touch: the phone is a trackpad ---------- */
const fingers = new Map(); let downAt = 0, moved = 0, most = 0, lastTap = 0, holding = false, locking = false, mode = '', gap = 0, mid, wx = 0, wy = 0;
function wheel(dx, dy) { wx += dx; wy += dy; const a = Math.trunc(wx), b = Math.trunc(wy); if (a || b) { wx -= a; wy -= b; send({ t: 'w', dx: a, dy: b }); } }
const two = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
stage.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || e.target.closest('#note')) return; e.preventDefault(); stage.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 1) { downAt = Date.now(); moved = 0; most = 1; mode = ''; if (downAt - lastTap < 280 && !locking) { holding = true; button(0, 1); } }
  else { most = Math.max(most, fingers.size); if (fingers.size === 2) { mid = two(); gap = mid.d; } }
});
stage.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; moved += Math.hypot(dx, dy);
  if (fingers.size === 1 && most === 1) { if (moved < 4) return; const k = 1.1 + Math.min(1.6, Math.hypot(dx, dy) / 12); moveTo(cx + dx * k / (W * scale * zoom), cy + dy * k / (H * scale * zoom)); }
  else if (fingers.size === 2) {
    const t = two(); if (!mode) { if (Math.abs(t.d - gap) > 26) mode = 'zoom'; else if (Math.hypot(t.x - mid.x, t.y - mid.y) > 10) mode = 'scroll'; }
    if (mode === 'zoom') { const r = stage.getBoundingClientRect(), z = clamp(zoom * t.d / gap, 1, 5), fx = t.x - r.left, fy = t.y - r.top; px = fx - (fx - px) * z / zoom; py = fy - (fy - py) * z / zoom; zoom = z; gap = t.d; draw(); }
    else if (mode === 'scroll') wheel((mid.x - t.x) * 3, (mid.y - t.y) * 3);
    if (mode) mid = t;
  }
});
function lift(e) {
  if (!fingers.delete(e.pointerId) || fingers.size) return;
  const tap = e.type === 'pointerup' && Date.now() - downAt < 260 && moved < 12;
  if (holding) { holding = false; button(0, 0); clearMods(); lastTap = 0; return; }
  if (tap && !mode) { if (most === 2) click(2); else if (most === 1 && !locking) { click(0); lastTap = Date.now(); } }
}
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
$('drag').onclick = () => { locking = !locking; button(0, locking ? 1 : 0); $('drag').classList.toggle('on', locking); };
$('right').onclick = () => click(2);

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
typer.addEventListener('focus', () => { resetTyper(); $('kbd').classList.add('on'); }); typer.addEventListener('blur', () => $('kbd').classList.remove('on'));
$('bar').addEventListener('mousedown', e => e.preventDefault());   // the phone keyboard stays open
$('kbd').onclick = () => document.activeElement === typer ? typer.blur() : typer.focus({ preventScroll: true });
const mods = new Set(), modButtons = document.querySelectorAll('[data-mod]');
modButtons.forEach(b => b.onclick = () => { const c = +b.dataset.mod, on = !mods.has(c); on ? mods.add(c) : mods.delete(c); b.classList.toggle('on', on); send({ t: 'k', c, d: on ? 1 : 0 }); });
function clearMods() { if (!mods.size) return; for (const c of mods) send({ t: 'k', c, d: 0 }); mods.clear(); modButtons.forEach(b => b.classList.remove('on')); }
document.querySelectorAll('[data-key]').forEach(b => b.onclick = () => { tapKey(+b.dataset.key); clearMods(); });
document.querySelectorAll('[data-combo]').forEach(b => b.onclick = () => { const k = b.dataset.combo.split(',').map(Number); k.forEach(c => send({ t: 'k', c, d: 1 })); k.reverse().forEach(c => send({ t: 'k', c, d: 0 })); clearMods(); });

// A real keyboard: send the physical key, so the layout chosen on the far computer decides the letter.
const VK = { Escape: 27, Tab: 9, Enter: 13, NumpadEnter: 13, Backspace: 8, Space: 32, CapsLock: 20, ShiftLeft: 160, ShiftRight: 161, ControlLeft: 162, ControlRight: 163, AltLeft: 164, AltRight: 165, MetaLeft: 91, MetaRight: 92, ContextMenu: 93, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, PrintScreen: 44, Insert: 45, Delete: 46, NumLock: 144, ScrollLock: 145, Pause: 19, Semicolon: 186, Equal: 187, Comma: 188, Minus: 189, Period: 190, Slash: 191, Backquote: 192, BracketLeft: 219, Backslash: 220, BracketRight: 221, Quote: 222, IntlBackslash: 226, NumpadMultiply: 106, NumpadAdd: 107, NumpadSubtract: 109, NumpadDecimal: 110, NumpadDivide: 111 };
for (let i = 0; i < 26; i++) VK['Key' + String.fromCharCode(65 + i)] = 65 + i;
for (let i = 0; i < 10; i++) { VK['Digit' + i] = 48 + i; VK['Numpad' + i] = 96 + i; }
for (let i = 1; i < 25; i++) VK['F' + i] = 111 + i;
for (const [ev, d] of [['keydown', 1], ['keyup', 0]]) stage.addEventListener(ev, e => { if (e.target !== stage || !VK[e.code]) return; e.preventDefault(); send({ t: 'k', c: VK[e.code], d }); });
addEventListener('blur', () => { if (desktop) { down.clear(); send({ t: 'up' }); clearMods(); } });
$('full').onclick = async () => { if (document.fullscreenElement) return document.exitFullscreen(); try { await document.documentElement.requestFullscreen(); await navigator.keyboard.lock(); } catch {} stage.focus(); };

const QUAL = [['تلقائي', 'auto'], ['سريع', 'fast'], ['أوضح حاجة', 'sharp']]; let pick = 0;
$('qual').onclick = () => { pick = (pick + 1) % 3; $('qual').textContent = 'الجودة: ' + QUAL[pick][0]; send({ t: 'q', v: QUAL[pick][1] }); };
$('snd').onclick = () => { video.muted = !video.muted; $('snd').textContent = video.muted ? 'الصوت مقفول' : 'الصوت شغال'; };
$('mon').onclick = () => send({ t: 'mon' }); $('out').onclick = () => leave();
home();
