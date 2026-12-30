'use strict';
const $ = id => document.getElementById(id);
let cfg, signal, pair, typed, active = null, stream = null, idle, capturing = null, locked = false, monitor = 0, mons = 1;
const peers = new Map();
const topic = who => `rb1/${cfg.room}/${who}`;
const keyOf = id => { const d = cfg.devices.find(d => d.id === id); if (d) return d.key; if (pair?.id === id) return pair.key; if (id === 'pcode') return typed?.key; if (id === 'acct') return cfg.acct?.key; };
const topics = () => [topic('h'), `rb1/${typed.room}/h`, ...(cfg.acct ? [`rb1/${cfg.acct.room}/h`] : [])];

async function boot() {
  cfg = await rb.load();
  if (!cfg.room) { cfg = { ...cfg, room: rand(16), devices: [] }; await save(); }
  await newPair();
  signal = new Signal(topics(), keyOf, hello, () => status());
  $('auto').checked = await rb.autostart(); $('turnid').value = cfg.turn?.id || '';
  devices(); me();
}
function me() { $('login').hidden = !!cfg.acct; $('me').hidden = !cfg.acct; if (cfg.acct) $('mename').textContent = cfg.acct.name; }
let statusT;
function status(text) {     // a passing event for a few seconds, then back to whether we can be reached
  clearTimeout(statusT); if (text) { rb.log(text); statusT = setTimeout(status, 12000); }
  $('net').textContent = text || (signal?.online() ? 'جاهز ومستني الموبايل' : 'بحاول أوصل للنت…');
}
const save = () => rb.save(cfg);
async function newPair() {
  const code = newCode(); typed = await fromCode(code); pair = { id: 'p' + rand(9), key: rand(32) };
  $('qr').src = await rb.qr(['RB1', cfg.room, pair.id, pair.key, b64(enc.encode(cfg.name))].join('.'));
  $('code').textContent = code.match(/.{4}/g).join('-'); signal?.relisten(topics());
}
function devices() {
  $('devs').hidden = !cfg.devices.length; const ul = $('list'); ul.textContent = '';
  for (const d of cfg.devices) {
    const li = document.createElement('li'), s = document.createElement('span'), b = document.createElement('button');
    s.textContent = d.name + (active?.id === d.id ? ' (فاتح دلوقتي)' : ''); b.textContent = 'امسحه';
    b.onclick = async () => { cfg.devices = cfg.devices.filter(x => x !== d); for (const p of peers.values()) if (p.id === d.id) end(p); await save(); devices(); };
    li.append(s, b); ul.append(li);
  }
}

/* ---- capture ---- */
window.grab = async () => {     // main calls this with a user gesture, which Chromium insists on
  const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 60, max: 60 }, cursor: 'never' }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  window.grabbed = s; return true;
};
function capture() {
  return capturing ||= (async () => {
    for (let i = 0; ; i++) {
      try {
        mons = await Promise.race([rb.grab(monitor, i < 2), new Promise((_, no) => setTimeout(no, 15000, new Error('timeout')))]); const s = window.grabbed, old = stream; stream = s;
        s.getVideoTracks()[0].onended = () => { if (stream === s) { stream = null; if (peers.size) swap(); } };
        old?.getTracks().forEach(t => { t.onended = null; t.stop(); });
        return s;
      } catch (e) { if (i > 20) throw e; await new Promise(r => setTimeout(r, 700)); }
    }
  })().finally(() => { capturing = null; });
}
async function swap(have) {         // another monitor, or the picture ended (lock screen, resolution change)
  const s = have ? stream : await capture(); if (!s) return;
  for (const p of peers.values()) for (const t of s.getTracks()) { const x = p.senders[t.kind]; if (x) await x.replaceTrack(t); }
  if (active) { hint(active); tell(active, { t: 's', locked, mons }); }
}
async function hint(p) {
  const v = p.senders.video, t = v.track; if (!t) return;
  t.contentHint = p.q === 'fast' ? 'motion' : 'detail';
  const c = v.getParameters(); if (!c.encodings?.length) return;
  c.degradationPreference = { auto: 'balanced', fast: 'maintain-framerate', sharp: 'maintain-resolution' }[p.q];
  const h = t.getSettings().height || 1080;
  Object.assign(c.encodings[0], { maxBitrate: { auto: 8e6, fast: 25e5, sharp: 15e6 }[p.q], maxFramerate: p.q === 'fast' ? 30 : 60, scaleResolutionDownBy: p.q === 'fast' ? Math.max(1, h / 720) : 1 });
  await v.setParameters(c).catch(() => {});
}

/* ---- a phone calls ---- */
async function hello(id, m, at) {
  if (typeof m.sid !== 'string' || !/^[\w-]{8,40}$/.test(m.sid)) return;
  let p = peers.get(m.sid); const to = at.replace(/h$/, 'c-' + m.sid);
  if (m.t === 'who') { if (id === 'acct') signal.send(to, id, { t: 'here', sid: m.sid, pc: cfg.room, name: cfg.name }); return; }
  if (m.t === 'hello' && m.pc && m.pc !== cfg.room) return;
  if (m.t === 'answer') { if (p && p.id === id && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => end(p)); return; }
  if (m.t !== 'hello') return;
  if (p) { if (p.offer && p.id === id) signal.send(to, id, p.offer); return; }
  for (const o of peers.values()) if (o !== active && o.id === id && o.dev === m.dev) end(o);
  p = { sid: m.sid, id, dev: String(m.dev || id).slice(0, 40), name: String(m.name || 'موبايل').slice(0, 40), key: keyOf(id), senders: {}, q: 'auto' }; peers.set(m.sid, p);
  clearTimeout(idle); p.timer = setTimeout(() => end(p), 25000);
  status('موبايل بينادي: ' + p.name + '…');
  try {
    // Answer straight away; the picture joins as soon as Windows hands it over.
    const ice = [...STUN, ...await rb.turn()], s = stream; if (!s) capture().then(() => swap(true)).catch(e => { status('الويندوز رفض تصوير الشاشة: ' + e.message); });
    if (!peers.has(p.sid)) return;
    const pc = p.pc = new RTCPeerConnection({ iceServers: ice });
    const ms = new MediaStream(); for (const k of ['video', 'audio']) p.senders[k] = pc.addTransceiver(s?.getTracks().find(t => t.kind === k) || k, { direction: 'sendonly', streams: [ms] }).sender;
    pc.onconnectionstatechange = () => { rb.log(p.name + ' ' + pc.connectionState); if (pc.connectionState === 'failed') status('الموبايل نادى، بس الشبكة منعت الاتصال'); if (['failed', 'closed'].includes(pc.connectionState)) end(p); };
    const moves = pc.createDataChannel('m', { ordered: false, maxRetransmits: 0 }); p.ctl = pc.createDataChannel('c');
    p.seq = -1; moves.onmessage = p.ctl.onmessage = e => message(p, e.data);
    pc.ondatachannel = e => receive(p, e.channel);
    p.ctl.onclose = () => end(p); p.ctl.onopen = () => opened(p);
    await pc.setLocalDescription(await pc.createOffer()); await gathered(pc, 2500);
    p.offer = { t: 'offer', sid: p.sid, sdp: await rb.openPorts(pc.localDescription.sdp), ice };
    signal.send(to, id, p.offer);
  } catch (e) { rb.log('offer failed ' + e.message); end(p); }
}
async function opened(p) {
  clearTimeout(p.timer); const old = active; active = p;
  if (old && old !== p) { if (old.dev !== p.dev) tell(old, { t: 'replaced' }); setTimeout(() => end(old), 200); }
  rb.input({ t: 'up' });
  if (p.id[0] === 'p') {        // first scan: give this phone its own key and retire the code
    if (keyOf(p.id) !== p.key) return end(p);
    const d = { id: 'd' + rand(9), key: rand(32), name: p.name };
    cfg.devices.push(d); await save(); tell(p, { t: 'paired', id: d.id, key: d.key, room: cfg.room, name: cfg.name }); p.id = d.id; await newPair(); rb.paired().then(v => { $('auto').checked = v; });
  }
  if (p.id === 'acct') rb.paired().then(v => { $('auto').checked = v; });
  if (!cfg.wake) { cfg.wake = rand(32); await save(); }
  tell(p, { t: 'info', macs: await rb.macs(), wake: cfg.wake });
  hint(p); tell(p, { t: 's', locked, mons }); tell(p, { t: 'at', ...await rb.where() });
  rb.connected(p.name); $('who').textContent = p.name + ' متحكم في الكمبيوتر دلوقتي'; $('live').hidden = false; devices();
}
const tell = (p, m) => { if (p.ctl?.readyState === 'open') p.ctl.send(JSON.stringify(m)); };
function message(p, raw) {
  if (p !== active || raw.length > 320000) return;
  let m; try { m = JSON.parse(raw); } catch { return; }
  if ('n' in m) { if (!(m.n > p.seq)) return void (m.t === 'b' && rb.input({ t: 'b', b: m.b, d: m.d })); p.seq = m.n; }
  if (m.t === 'q' && ['auto', 'fast', 'sharp'].includes(m.v)) { p.q = m.v; hint(p); }
  else if (m.t === 'ping') tell(p, { t: 'pong', at: m.at });
  else if (m.t === 'mon') { monitor = (monitor + 1) % mons; swap(); }
  else if (m.t === 'where') rb.where().then(w => tell(p, { t: 'at', f: 1, ...w }));
  else if (m.t === 'clipon') { p.clip = !!m.v; }
  else if (m.t === 'clip') { if (p.clip && typeof m.s === 'string' && m.s.length <= 50000) rb.clip(m.s); }
  else if (m.t === 'getfile') offer(p);
  else if (m.t === 'power') rb.power(m.v);
  else rb.input(m);
}

/* ---- files: each one travels on its own channel, so clicks are never stuck behind it ---- */
function receive(p, c) {
  c.binaryType = 'arraybuffer'; let h; try { h = JSON.parse(c.label.slice(3)); } catch {}
  if (p !== active || !c.label.startsWith('up:') || typeof h?.name !== 'string' || !(h.size >= 0)) return c.close();
  let got = 0, bad = false, done = false; const id = rb.fileOpen(h.name).catch(() => null); let last = id;
  const say = r => { if (c.readyState === 'open') c.send(JSON.stringify(r)); };
  c.onmessage = e => {
    if (done) return;
    if (typeof e.data === 'string') { done = true; last = last.then(async () => { const ok = await rb.fileEnd(await id, !bad && got === h.size); say(ok ? { ok: 1 } : { err: 'disk' }); }).catch(() => say({ err: 'disk' })); return; }
    got += e.data.byteLength; if (got > h.size) { bad = true; return c.close(); }
    last = last.then(async () => { if (!bad && !(await rb.fileWrite(await id, e.data))) { bad = true; done = true; rb.fileEnd(await id, false); say({ err: 'disk' }); } });
  };
  c.onclose = () => { if (!done) { done = true; last.then(async () => rb.fileEnd(await id, false)); } };
}
async function offer(p) {
  const files = await rb.filePick(); if (!files.length) return tell(p, { t: 'nofile' });
  for (const f of files) {
    if (p !== active) { rb.fileShut(f.id); continue; }
    const c = p.pc.createDataChannel('down:' + JSON.stringify({ name: f.name, size: f.size })); c.bufferedAmountLowThreshold = 128 << 10; c.binaryType = 'arraybuffer';
    const over = new Promise(ok => { c.onmessage = ok; c.onclose = ok; });
    try {
      await new Promise((ok, no) => { c.onopen = ok; setTimeout(no, 8000); });
      for (let o = 0; o < f.size && c.readyState === 'open';) {
        const b = await rb.fileRead(f.id); if (!b?.byteLength) break;
        for (let i = 0; i < b.byteLength && c.readyState === 'open'; i += 64 << 10) c.send(b.slice(i, i + (64 << 10))); o += b.byteLength;
        if (c.bufferedAmount > 512 << 10) await new Promise(ok => { c.onbufferedamountlow = ok; c.addEventListener('close', ok); });
      }
      if (c.readyState === 'open') { c.send('end'); await over; }
    } catch {}
    c.close(); rb.fileShut(f.id);
  }
}
function end(p) {
  if (!peers.delete(p.sid)) return;
  clearTimeout(p.timer); p.pc?.close();
  if (p === active) { active = null; rb.input({ t: 'up' }); rb.connected(null); $('live').hidden = true; devices(); }
  if (!peers.size) { clearTimeout(idle); idle = setTimeout(() => { stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null; }, 20000); }
}
rb.onlock(l => { locked = l; if (active) tell(active, { t: 's', locked, mons }); if (!l && peers.size) swap(); });
rb.onclip(s => { if (active?.clip) tell(active, { t: 'clip', s }); });
rb.onwake(() => signal?.kick());
addEventListener('online', () => signal?.kick());
$('see').onchange = e => { $('upass').type = e.target.checked ? 'text' : 'password'; };
$('login').onsubmit = async e => {
  e.preventDefault(); const n = $('uname').value, w = $('upass').value, bad = weak(n, w), b = $('login').querySelector('button'); if (bad) { $('amsg').textContent = bad; return; }
  b.disabled = true; $('amsg').textContent = 'لحظة…'; try { cfg.acct = await account(n, w); await save(); signal.relisten(topics()); } finally { b.disabled = false; } $('upass').value = $('amsg').textContent = ''; me();
};
$('logout').onclick = async () => { cfg.acct = null; for (const p of [...peers.values()]) if (p.id === 'acct') { tell(p, { t: 'replaced' }); setTimeout(() => end(p), 200); } await save(); signal.relisten(topics()); me(); };
$('stop').onclick = () => { if (active) { tell(active, { t: 'replaced' }); const a = active; setTimeout(() => end(a), 200); } };
$('auto').onchange = async e => { e.target.disabled = true; e.target.checked = await rb.autostart(e.target.checked); e.target.disabled = false; };
$('turn').onsubmit = async e => {
  e.preventDefault(); const id = $('turnid').value.trim(), token = $('turntok').value.trim();
  cfg.turn = id ? { id, token: token || cfg.turn?.token || '' } : null; await save();
  $('turnmsg').textContent = !id ? 'اتشال.' : (await rb.turn()).length ? 'شغال.' : 'البيانات مش مظبوطة. راجعها.';
};
$('wakeset').onclick = async () => { $('wakeset').disabled = true; $('wakemsg').textContent = 'لحظة…'; $('wakemsg').textContent = await rb.wakeSetup(); $('wakeset').disabled = false; };
$('nolock').onclick = async () => { $('wakemsg').textContent = await rb.noLock() ? 'تمام. مش هيطلب باسورد لما يصحى من السليب.' : 'الويندوز رفض التغيير.'; };
$('other').onclick = () => rb.viewer();
boot();
