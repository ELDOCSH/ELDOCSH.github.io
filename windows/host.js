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
  $('auto').checked = await rb.autostart(); $('turnurl').value = cfg.turn?.url || cfg.turn?.id || ''; $('turnuser').value = cfg.turn?.user || '';
  devices(); me(); about(false); setTimeout(() => rb.fine(), 3000);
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

/* ---- capture: several ways to read the screen, best first. The one that works is remembered. ---- */
const SOUND = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, media = navigator.mediaDevices;
const HOW = {
  full: () => media.getDisplayMedia({ video: { frameRate: { ideal: 60, max: 60 }, cursor: 'never' }, audio: SOUND }),
  silent: () => media.getDisplayMedia({ video: { frameRate: { ideal: 60, max: 60 }, cursor: 'never' } }),
  sound: () => media.getDisplayMedia({ video: true, audio: SOUND }),
  gdi: null,
  old: id => media.getUserMedia({ video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxFrameRate: 60, maxWidth: 7680, maxHeight: 4320 } } }),
};
window.grab = async (how, id) => {     // main calls this with a user gesture, which Chromium insists on
  try { window.grabbed = await HOW[how](id); return ''; } catch (e) { return `${e.name}: ${e.message}`; }
};
/* frames read by gdi.js, turned into a video track */
let whole = null, gdiHeight = 1080, gdiTrack = null, gdiOut = null, gdiFirst = null;
async function plainCapture() {
  gdiTrack = new MediaStreamTrackGenerator({ kind: 'video' }); gdiOut = gdiTrack.writable.getWriter();
  const first = new Promise((ok, no) => { gdiFirst = { ok, no }; setTimeout(no, 6000, new Error('no frame')); }); await rb.gdi(true); await first; return new MediaStream([gdiTrack, ...await justSound()]);
}
/* Windows only hands out its sound together with a picture, so ask for our own little window and keep the sound. */
async function justSound() {
  try { window.grabbed = null; const r = await Promise.race([rb.grab(monitor, 'sound', true), new Promise(ok => setTimeout(ok, 5000, { err: 'timeout' }))]); if (r.err) throw new Error(r.err); window.grabbed.getVideoTracks().forEach(t => t.stop()); return window.grabbed.getAudioTracks(); }
  catch (e) { rb.log('no sound: ' + e.message); return []; }
}
rb.onframe(async f => {
  if (f.err) { gdiFirst?.no(new Error(f.err)); return; }
  gdiHeight = f.h; if (f.jump && active?.far) await Promise.race([leap(), new Promise(r => setTimeout(r, 60))]); try { if (gdiOut) {
    if (!whole || whole.length !== f.w * f.h * 4) whole = new Uint8Array(f.w * f.h * 4); whole.set(f.b, f.y * f.w * 4);
    const v = new VideoFrame(whole, { format: 'BGRX', codedWidth: f.w, codedHeight: f.h, timestamp: Math.round(performance.now() * 1000) }); gdiOut.write(v).catch(() => {}); gdiFirst?.ok(); } } catch (e) { gdiFirst?.no(e); }
  rb.gdiNext();
});
function letGoStream(s) { if (!s) return; s.getTracks().forEach(t => { t.onended = null; t.stop(); }); if (gdiTrack && s.getTracks().includes(gdiTrack)) { gdiTrack = gdiOut = null; rb.gdi(false); } }
// a picture that is reported as fine but never delivers a frame is no use either
const shows = s => new Promise((ok, no) => { const v = document.createElement('video'); v.muted = true; const t = setTimeout(() => { v.srcObject = null; no(new Error('no frame')); }, 5000); v.onloadeddata = () => { clearTimeout(t); v.srcObject = null; ok(s); }; v.srcObject = s; v.play().catch(() => {}); });
function capture() {
  return capturing ||= (async () => {
    const why = []; const order = [cfg.how, ...Object.keys(HOW)].filter((h, i, a) => h && h !== 'sound' && h in HOW && a.indexOf(h) === i);
    for (let round = 0; round < 3; round++) for (const how of order) {
      let s = null;
      try {
        if (how === 'gdi') { mons = await rb.grab(monitor, how, false); s = await plainCapture(); }
        else {
          window.grabbed = null; const r = await Promise.race([rb.grab(monitor, how, how === 'full'), new Promise((_, no) => setTimeout(no, 8000, new Error('timeout')))]);
          if (r.err) throw new Error(r.err); mons = r; s = await shows(window.grabbed);
        }
        const old = stream; stream = s; s.getVideoTracks()[0].onended = () => { if (stream === s) { stream = null; if (peers.size) swap(); } }; if (old !== s) old?.getTracks().forEach(t => { if (t !== gdiTrack) { t.onended = null; t.stop(); } });
        rb.log('screen: ' + how + (why.length ? ' after ' + why.join(' | ') : '')); if (cfg.how !== how) { cfg.how = how; save(); } return s;
      } catch (e) { why.push(how + ' ' + (e?.message || e)); letGoStream(s || window.grabbed); if (how === 'gdi') { gdiTrack = gdiOut = null; rb.gdi(false); } }
    }
    delete cfg.how; throw new Error(why.slice(0, 4).join(' | '));
  })().finally(() => { capturing = null; });
}
async function swap(have) {         // another monitor, or the picture ended (lock screen, resolution change)
  const s = have ? stream : await capture(); if (!s) return;
  for (const p of peers.values()) for (const t of s.getTracks()) { const x = p.senders[t.kind]; if (x) await x.replaceTrack(t); }
  if (active) { hint(active); tell(active, { t: 's', locked, mons }); }
}
async function hint(p, again) {
  const v = p.senders.video, t = v.track; if (!t) return;
  // "text" keeps every pixel: when the line or the computer is short of power, frames are dropped, never sharpness.
  t.contentHint = 'text';
  const c = v.getParameters(); if (!c.encodings?.length) return;
  c.degradationPreference = 'maintain-resolution';
  const h = t === gdiTrack ? gdiHeight : t.getSettings().height || 1080;
  Object.assign(c.encodings[0], { maxBitrate: (p.relayed ? { auto: 2.5e6, fast: 1.2e6, sharp: 6e6 } : { auto: 25e6, fast: 6e6, sharp: 50e6 })[p.q], active: !p.idle && !p.off, maxFramerate: p.relayed ? 24 : p.far ? 30 : p.q === 'sharp' ? 30 : 60, scaleResolutionDownBy: Math.max(1, h / (p.leap ? (p.line || 0) < 1.4e6 ? 450 : 600 : p.q === 'fast' ? (p.fit || 1) > 1.3 ? 540 : 720 : p.q === 'sharp' ? 9999 : 1080 / (p.fit || 1))), priority: 'high', networkPriority: 'high' });
  await v.setParameters(c).catch(async e => { if (!again) { await new Promise(r => setTimeout(r, 200)); return hint(p, true); } rb.log('quality ' + e.message); });
}
/* switching the picture off and on makes the encoder start over with a whole frame */
async function fresh(p) { if (p.idle || p.off) return; p.off = true; await hint(p); p.off = false; await hint(p); }
/* On the home network the line is wide, but the browser's estimate never climbs past where it began while the screen asks for less.
   So begin again from a high estimate; it still backs off by itself if the Wi-Fi turns out to be weak. */
async function roomy(p) {
  try {
    if (p.wide || !p.answer) return; const s = await p.pc.getStats(); let pair; s.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
    const t = [pair?.localCandidateId, pair?.remoteCandidateId].map(i => s.get(i)?.candidateType); if (!pair || !(t[0] === 'host' && ['host', 'prflx'].includes(t[1]) || t[1] === 'host' && t[0] === 'prflx') || pair.currentRoundTripTime > .03) return;
    if (p.pc.signalingState !== 'stable') return; p.wide = true;
    await p.pc.setLocalDescription(await p.pc.createOffer());      // settled on this side only; nothing the other end needs to know changes
    await p.pc.setRemoteDescription({ type: 'answer', sdp: p.answer.replace(/^(a=fmtp:\d+ .*level-asymmetry-allowed.*)$/gm, '$1;x-google-start-bitrate=25000') }); rb.log('home network: high quality from the start');
  } catch (e) { rb.log('roomy ' + e.message); }
}
/* When a whole new page appears and the line is narrow, show it at once with fewer dots, and sharpen it as soon as the hand rests. */
async function leap() {
  const p = active; if (!p?.far || p.q === 'sharp') return; p.leapAt = Date.now(); if (p.leap) return; p.leap = true; p.leaps = (p.leaps || 0) + 1;
  const t = setInterval(() => { const now = Date.now(); if (peers.has(p.sid) && now - p.leapAt < 500 || now - (p.hand || 0) < 1100 && now - p.leapAt < 6000) return; clearInterval(t); p.leap = false; if (peers.has(p.sid)) hint(p); }, 100);
  await hint(p);
}
/* Away from home, every opened window has to squeeze through a narrow line. Fewer dots on a slow line show it in half the time;
   when the line gets better the full picture comes back. At home nothing changes. */
setInterval(async () => {
  const p = active; if (!p?.pc || p.idle || p.off) return; let o, pair; const s = await p.pc.getStats(); s.forEach(r => { if (r.type === 'outbound-rtp' && r.kind === 'video') o = r; if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; }); if (!o || !pair) return;
  const k = [pair.localCandidateId, pair.remoteCandidateId].map(i => s.get(i)?.candidateType), relayed = k.includes('relay'), far = !p.wide && (pair.currentRoundTripTime || 0) > .03; let fit = p.fit || 1;
  p.line = p.line ? p.line * .8 + (o.targetBitrate || 0) * .2 : o.targetBitrate || 0; const now = Date.now(), b = p.line / 1e6, held = now - (p.fitAt || 0);
  const want = !far ? 1 : b < 1 ? 1.5 : b < 1.6 ? 1.2 : 1;
  if (want > fit && held > 4000 || want < fit && held > 15000 && (!far || b > (fit > 1.3 ? 1.2 : 1.9)) || !p.fitAt && far) { fit = p.fitAt ? want : 1.2; p.fitAt = now; }
  if (fit !== (p.fit || 1) || far !== !!p.far || relayed !== !!p.relayed) { p.fit = fit; p.far = far; p.relayed = relayed; hint(p); }
}, 1000);
/* one line in the log now and then, enough to see why a picture is slow or soft */
setInterval(async () => {
  if (!active?.pc) return; const p = active; let o, codec, pair; const s = await p.pc.getStats(); s.forEach(r => { if (r.type === 'outbound-rtp' && r.kind === 'video') o = r; if (r.type === 'candidate-pair' && r.nominated) pair = r; }); if (!o) return; codec = s.get(o.codecId)?.mimeType;
  const b = Math.round((o.bytesSent - (p.sent || 0)) * 8 / 10000 / 1000 * 10) / 10; p.sent = o.bytesSent;
  rb.log(`video ${o.frameWidth}x${o.frameHeight} ${o.framesPerSecond || 0} fps ${b} Mbit/s ${codec} ${o.encoderImplementation} ${o.powerEfficientEncoder ? 'gpu' : 'cpu'} encode ${Math.round(o.totalEncodeTime / o.framesEncoded * 1000)} ms limit ${o.qualityLimitationReason} aim ${Math.round((o.targetBitrate || 0) / 1e5) / 10} blur ${Math.round(((o.qpSum || 0) - (p.qp || 0)) / Math.max(1, o.framesEncoded - (p.enc || 0)))} via ${s.get(pair?.localCandidateId)?.candidateType}/${s.get(pair?.remoteCandidateId)?.candidateType} rtt ${Math.round((pair?.currentRoundTripTime || 0) * 1000)} ms`);
  const d = k => (o[k] || 0) - (p.o?.[k] || 0); rb.log(`line: whole frames ${d('keyFramesEncoded')}, asked ${d('pliCount')}, resent ${d('retransmittedPacketsSent')} of ${d('packetsSent')}, jumps ${p.leaps || 0}, queue ${Math.round(d('totalPacketSendDelay') / Math.max(1, d('packetsSent')) * 1000)} ms, room ${Math.round((pair?.availableOutgoingBitrate || 0) / 1e5) / 10}`); p.o = o;
  p.qp = o.qpSum || 0; p.enc = o.framesEncoded;
}, 10000);

/* ---- a phone calls ---- */
async function hello(id, m, at) {
  if (typeof m.sid !== 'string' || !/^[\w-]{8,40}$/.test(m.sid)) return;
  let p = peers.get(m.sid); const to = at.replace(/h$/, 'c-' + m.sid);
  if (m.t === 'who') { if (id === 'acct') signal.send(to, id, { t: 'here', sid: m.sid, pc: cfg.room, name: cfg.name }); return; }
  if (m.t === 'hello' && m.pc && m.pc !== cfg.room) return;
  if (m.t === 'ice') { if (p && p.id === id && Array.isArray(m.c)) for (const c of m.c.slice(0, 40)) if (typeof c === 'string') { if (p.pc?.remoteDescription) p.pc.addIceCandidate({ candidate: c, sdpMLineIndex: 0 }).catch(() => {}); else (p.early ||= []).push(c); } return; }
  if (m.t === 'answer') { if (p && p.id === id && p.pc.signalingState === 'have-local-offer') { p.answer = m.sdp; await p.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp.replace(/^(a=fmtp:\d+ .*level-asymmetry-allowed.*)$/gm, '$1;x-google-start-bitrate=3000') }).then(() => { for (const c of p.early?.splice(0) || []) p.pc.addIceCandidate({ candidate: c, sdpMLineIndex: 0 }).catch(() => {}); }).catch(() => end(p)); } return; }
  if (m.t !== 'hello') return;
  if (p) { if (p.offer && p.id === id) { signal.send(to, id, p.offer); p.more?.(true); } return; }
  for (const o of peers.values()) if (o !== active && o.id === id && o.dev === m.dev) end(o);
  p = { sid: m.sid, id, dev: String(m.dev || id).slice(0, 40), name: String(m.name || 'موبايل').slice(0, 40), soft: !!m.soft, key: keyOf(id), senders: {}, q: 'auto' }; peers.set(m.sid, p);
  clearTimeout(idle); p.timer = setTimeout(() => end(p), 25000);
  status('موبايل بينادي: ' + p.name + '…');
  try {
    // Answer straight away; the picture joins as soon as Windows hands it over.
    const ice = [...STUN, ...await relays(cfg.turn)], s = stream; if (!s) capture().then(() => swap(true)).catch(e => { rb.log('screen failed ' + e.message); status('الويندوز رفض تصوير الشاشة'); tell(p, { t: 'nopic' }); });
    if (!peers.has(p.sid)) return;
    const pc = p.pc = new RTCPeerConnection({ iceServers: ice, iceTransportPolicy: window.RB_RELAY ? 'relay' : 'all' });
    for (const k of ['video', 'audio']) {     // separate streams: the picture must not wait for the sound
      const x = pc.addTransceiver(s?.getTracks().find(t => t.kind === k) || k, { direction: 'sendonly', streams: [new MediaStream()] }); p.senders[k] = x.sender;
      if (k === 'video') { const c = RTCRtpSender.getCapabilities('video').codecs, h = p.soft ? [] : c.filter(o => /h264/i.test(o.mimeType) && /packetization-mode=1/.test(o.sdpFmtpLine)); try { x.setCodecPreferences([...h, ...c.filter(o => !h.includes(o) && !(p.soft ? /av1|vp9|h264/i : /av1|vp9/i).test(o.mimeType))]); } catch {} }   // H.264 runs on the graphics card
    }
    pc.onconnectionstatechange = () => { rb.log(p.name + ' ' + pc.connectionState); if (pc.connectionState === 'failed') { status('الموبايل نادى، بس الشبكة منعت الاتصال'); if (!cfg.turn) { $('outside').open = true; $('needturn').hidden = false; } const k = t => [...new Set((t || '').match(/typ \w+/g))].join(' '); rb.log('blocked: here ' + k(pc.localDescription?.sdp) + ', there ' + k(pc.remoteDescription?.sdp)); } if (['failed', 'closed'].includes(pc.connectionState)) end(p); };
    const moves = pc.createDataChannel('m', { ordered: false, maxRetransmits: 0 }); p.ctl = pc.createDataChannel('c');
    p.seq = -1; moves.onmessage = p.ctl.onmessage = e => message(p, e.data);
    pc.ondatachannel = e => receive(p, e.channel);
    p.ctl.onclose = () => end(p); p.ctl.onopen = () => opened(p);
    const more = trickle(pc, c => signal.send(to, id, { t: 'ice', sid: p.sid, c }));
    await pc.setLocalDescription(await pc.createOffer()); await (m.tr ? soon(pc) : gathered(pc, 2500));
    p.offer = { t: 'offer', sid: p.sid, sdp: await rb.openPorts(pc.localDescription.sdp), ice, tr: m.tr ? 1 : 0 };
    await signal.send(to, id, p.offer); if (m.tr) { p.more = more; more(); }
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
  tell(p, { t: 'info', sure: 1, macs: await rb.macs(), wake: cfg.wake });
  hint(p); setTimeout(() => roomy(p), 500); tell(p, { t: 's', locked, mons }); tell(p, { t: 'at', ...await rb.where() });
  rb.connected(p.name); $('who').textContent = p.name + ' متحكم في الكمبيوتر دلوقتي'; $('live').hidden = false; devices();
}
const tell = (p, m) => { if (p.ctl?.readyState === 'open') p.ctl.send(JSON.stringify(m)); };
function message(p, raw) {
  if (p !== active || raw.length > 320000) return;
  let m; try { m = JSON.parse(raw); } catch { return; }
  if (!Number.isInteger(m?.i)) return act(p, m);
  if (m.i <= (p.did ||= 0) || m.i > p.did + 500) return; (p.todo ||= new Map()).set(m.i, m);      // each click once, in order, whichever copy came first
  while ((m = p.todo.get(p.did + 1))) { p.todo.delete(++p.did); act(p, m); }
}
function act(p, m) {
  if (['b', 'tap', 'k', 'w', 'x'].includes(m.t)) p.hand = Date.now();
  if ('n' in m) { if (!(m.n > p.seq)) return void (m.t === 'b' && rb.input({ t: 'b', b: m.b, d: m.d })); p.seq = m.n; }
  if (m.t === 'q' && ['auto', 'fast', 'sharp'].includes(m.v)) { p.q = m.v; hint(p); }
  else if (m.t === 'ping') { tell(p, { t: 'pong', at: m.at, f: p.frames || 0 }); p.pc.getStats(p.senders.video.track).then(s => s.forEach(r => { if (r.type === 'outbound-rtp' && r.kind === 'video') p.frames = r.framesSent; })).catch(() => {}); }
  else if (m.t === 'stuck') rb.log('picture stood still on the phone: decoded ' + (m.dec | 0) + ' shown ' + (m.seen | 0) + ' paused ' + !!m.paused + ' try ' + (m.k | 0));
  else if (m.t === 'sees') rb.log(`there: waits ${m.wait | 0} ms, decodes ${m.dec | 0} ms, lost ${m.lost | 0}, stops ${m.stop | 0}, dropped ${m.drop | 0}, answer ${m.rtt | 0} ms, hevc here ${+RTCRtpSender.getCapabilities('video').codecs.some(c => /h265/i.test(c.mimeType))} there ${+!!m.hevc}`);
  else if (m.t === 'idle') { p.idle = !!m.v; hint(p); }              // nobody is looking: send nothing
  else if (m.t === 'key') fresh(p);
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
  if (!peers.size) { clearTimeout(idle); idle = setTimeout(() => { letGoStream(stream); stream = null; }, 20000); }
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
/* the go-between for networks that forbid a direct link. It carries the picture still encrypted. */
const relays = async t => t?.url ? [{ urls: ['udp', 'tcp'].map(x => `turn:${t.url}?transport=${x}`), username: t.user, credential: t.pass }] : rb.turn();
$('turn').onsubmit = async e => {
  e.preventDefault(); const url = $('turnurl').value.trim().replace(/^turns?:(\/\/)?/i, '').replace(/[?/].*$/, ''), user = $('turnuser').value.trim(), pass = $('turnpass').value.trim() || cfg.turn?.pass || cfg.turn?.token || '', b = $('turn').querySelector('button');
  if (!url) { cfg.turn = null; await save(); $('turnmsg').textContent = 'اتشال.'; return; }
  // a name with a dot is a server; anything else is a Cloudflare key id
  const t = url.includes('.') ? { url: /:\d+$/.test(url) ? url : url + ':3478', user, pass } : { id: url, token: pass };
  b.disabled = true; $('turnmsg').textContent = 'بجرّبه…'; const before = cfg.turn; cfg.turn = t; await save();
  const ice = await relays(t), ok = ice.length && await relayWorks(ice); b.disabled = false; rb.log('relay test ' + !!ok);
  if (!ok) { cfg.turn = before || null; await save(); $('turnmsg').textContent = 'ما اشتغلش. راجع العنوان والاسم والباسورد، وانسخهم زي ما هما.'; return; }
  $('turnpass').value = ''; $('needturn').hidden = true; $('turnmsg').textContent = 'شغال. دلوقتي جرّب من نت الشريحة.';
};
function relayWorks(ice) {
  return new Promise(ok => {
    const p = new RTCPeerConnection({ iceServers: ice, iceTransportPolicy: 'relay' }), done = v => { clearTimeout(t); p.close(); ok(v); }, t = setTimeout(done, 9000, false);
    p.onicecandidate = e => { if (e.candidate?.type === 'relay') done(true); }; p.createDataChannel('x'); p.createOffer().then(o => p.setLocalDescription(o)).catch(() => done(false));
  });
}
$('wakeset').onclick = async () => { $('wakeset').disabled = true; $('wakemsg').textContent = 'لحظة…'; $('wakemsg').textContent = await rb.wakeSetup(); $('wakeset').disabled = false; };
$('nolock').onclick = async () => { $('wakemsg').textContent = await rb.noLock() ? 'تمام. مش هيطلب باسورد لما يصحى من السليب.' : 'الويندوز رفض التغيير.'; };
const about = async ask => { const v = await rb.version(ask); $('version').textContent = v; };
$('update').onclick = async () => { $('update').disabled = true; $('version').textContent = 'بشوف…'; await about(true); $('update').disabled = false; };
rb.onbusy(() => peers.size > 0); setInterval(about, 60000, false);
$('other').onclick = () => rb.viewer();
boot();
