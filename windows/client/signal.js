'use strict';
/* The two apps find each other through public relays (MQTT, and Nostr on the ordinary web port 443). Everything sent there is
   AES-256-GCM encrypted with a key that only ever travelled inside the QR code,
   so a relay sees random bytes. The picture and the clicks never pass through it. */
const BROKERS = window.RB_BROKERS || [
  'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const NOSTR = window.RB_NOSTR || ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.snort.social', 'wss://nostr.mom'];
const STUN = window.RB_STUN || [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rand = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const enc = new TextEncoder(), dec = new TextDecoder();

/* One Nostr relay, with the few methods of an mqtt.js client that Signal uses. Messages are
   "ephemeral" events: passed on to whoever is listening, never stored. */
const KIND = 21837, hex = u => Array.from(u, x => x.toString(16).padStart(2, '0')).join('');
const nostrKey = crypto.getRandomValues(new Uint8Array(32)); let nostrPub;
class Nostr {
  constructor(url) { this.url = url; this.h = {}; this.topics = new Set(); this.wait = 2000; this.connected = false; this.dial(); }
  on(e, f) { this.h[e] = f; }
  dial() {
    if (this.dead) return; clearTimeout(this.t); const w = this.ws = new WebSocket(this.url);
    this.t = setTimeout(() => w.close(), 9000);
    w.onopen = () => { clearTimeout(this.t); if (this.dead) return w.close(); this.connected = true; this.wait = 2000; this.h.connect?.(); clearInterval(this.beat); this.beat = setInterval(() => this.ask(), 50000); };
    w.onclose = () => { if (w !== this.ws) return; clearTimeout(this.t); clearInterval(this.beat); this.connected = false; if (this.dead) return; this.h.close?.(); this.t = setTimeout(() => this.dial(), this.wait); this.wait = Math.min(30000, this.wait * 2); };
    w.onmessage = m => { try { const [t, , e] = JSON.parse(m.data); if (t !== 'EVENT' || e.kind !== KIND) return; const topic = e.tags.find(x => x[0] === 'x')?.[1]; if (this.topics.has(topic)) this.h.message?.(topic, enc.encode(e.content)); } catch {} };
  }
  ask() { if (this.connected) this.ws.send(JSON.stringify(['REQ', 's', { kinds: [KIND], '#x': [...this.topics], since: Math.floor(Date.now() / 1000) - 30 }])); }
  subscribe(t, _, done) { for (const x of [t].flat()) this.topics.add(x); this.ask(); done?.(); }
  unsubscribe(t) { for (const x of [t].flat()) this.topics.delete(x); this.ask(); }
  async publish(topic, content) {
    nostrPub ||= hex(schnorr.getPublicKey(nostrKey)); const at = Math.floor(Date.now() / 1000), tags = [['x', topic]];
    const id = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify([0, nostrPub, at, KIND, tags, content]))));
    const e = { id: hex(id), pubkey: nostrPub, created_at: at, kind: KIND, tags, content, sig: hex(schnorr.sign(id, nostrKey)) };
    if (this.connected) this.ws.send(JSON.stringify(['EVENT', e]));
  }
  reconnect() { this.wait = 2000; this.ws.onclose = null; this.ws.close(); this.dial(); }
  end() { this.dead = true; this.connected = false; clearTimeout(this.t); clearInterval(this.beat); this.ws.close(); }
}

class Signal {
  /* keyOf(id) returns the shared key (base64) for a device id, or nothing if unknown */
  constructor(listen, keyOf, onmsg, onstate) {
    this.listen = [listen].flat(); this.keyOf = keyOf; this.seen = new Set(); this.cache = new Map();
    this.clients = [...BROKERS.map(u => [u]), ...NOSTR.map(u => [u, 1])].map(([url, nostr]) => {
      const c = nostr ? new Nostr(url) : mqtt.connect(url, { clientId: 'rb' + rand(9), keepalive: 25, reconnectPeriod: 3000, connectTimeout: 9000, clean: true, timerVariant: 'native' });
      const state = () => onstate && onstate(this.clients ? this.online() : c.connected);
      c.on('connect', () => { c.subscribe(this.listen, { qos: 0 }, state); });
      c.on('close', state); c.on('error', () => {});
      c.on('message', (topic, data) => this.open(topic, data).then(m => m && onmsg(m.id, m.body, topic)).catch(() => {}));
      return c;
    });
  }
  relisten(topics) {
    const gone = this.listen.filter(t => !topics.includes(t)), fresh = topics.filter(t => !this.listen.includes(t)); this.listen = topics;
    for (const c of this.clients) if (c.connected) { if (fresh.length) c.subscribe(fresh); if (gone.length) c.unsubscribe(gone); }
  }
  count() { return this.clients.filter(c => c.connected).length; }
  online() { return this.clients.some(c => c.connected); }
  async key(id) {
    const raw = this.keyOf(id); if (!raw) return null;
    if (!this.cache.has(raw)) this.cache.set(raw, await crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']));
    return this.cache.get(raw);
  }
  async open(topic, data) {
    if (data.length > 60000) return null;
    const e = JSON.parse(dec.decode(data));
    if (this.seen.has(e.v)) return null;            // the same message through another relay
    const key = await this.key(e.i); if (!key) return null;
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.v), additionalData: enc.encode(topic + '|' + e.i) }, key, unb64(e.d));
    if (this.seen.has(e.v)) return null;
    this.seen.add(e.v); if (this.seen.size > 5000) this.seen.delete(this.seen.values().next().value);
    return { id: e.i, body: JSON.parse(dec.decode(plain)) };
  }
  async send(topic, id, body) {
    const key = await this.key(id); if (!key) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(topic + '|' + id) }, key, enc.encode(JSON.stringify(body))));
    let s = ''; for (const x of d) s += String.fromCharCode(x);
    const text = JSON.stringify({ i: id, v: b64(iv), d: btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '') });
    for (const c of this.clients) if (c.connected) c.publish(topic, text, { qos: 0 });
    return this.count();
  }
  kick() { for (const c of this.clients) if (!c.connected) c.reconnect(); }
  close() { this.closed = true; for (const c of this.clients) c.end(true); }
}
/* The short code for a laptop, which cannot photograph the screen. 60 random bits, stretched
   so that nobody watching a relay can guess it before it is retired. */
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => LETTERS[x & 31]).join('');
const cleanCode = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
async function fromCode(code) {
  const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('remote-elbeit-pair-1'), iterations: 600000 }, k, 384));
  return { room: b64(b.slice(0, 16)), id: 'pcode', key: b64(b.slice(16)) };
}

/* The account. There is no server and nothing is registered anywhere: the same name and password give the
   same secret on every device, and only devices holding it can find or read each other. */
const plain = s => s.normalize('NFKC').trim();
async function account(name, password) {
  const k = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('remote-elbeit-account-1|' + plain(name).toLowerCase()), iterations: 1500000 }, k, 384));
  return { name: plain(name), room: b64(b.slice(0, 16)), key: b64(b.slice(16)) };
}
function weak(name, p) {
  if (plain(name).length < 3) return 'الاسم ٣ حروف على الأقل.';
  if (p.length < 10) return 'الباسورد ١٠ حروف على الأقل.';
  if (/^\d+$/.test(p) || new Set(p).size < 6 || p.toLowerCase().includes(plain(name).toLowerCase()) || /^(password|qwerty|123456|abc123)/i.test(p)) return 'الباسورد ده سهل. حط فيه كلمتين وأرقام، ومن غير اسمك.';
  return '';
}

/* Just long enough for this device's own addresses; the public ones follow by themselves as they are found. */
const soon = pc => new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); setTimeout(ok, 400); pc.addEventListener('icecandidate', () => setTimeout(ok, 40)); });
function trickle(pc, send) {
  let all = [], out = [], t, on = false; const go = () => { t = null; if (on && out.length) send(out.splice(0)); };
  pc.addEventListener('icecandidate', e => { if (!e.candidate?.candidate) return; all.push(e.candidate.candidate); out.push(e.candidate.candidate); t ||= setTimeout(go, 30); });
  return again => { on = true; if (again) out = [...all]; go(); };
}
/* Wait for our public address, but not for slow or unreachable STUN/TURN servers. */
const gathered = (pc, ms) => new Promise(ok => {
  if (pc.iceGatheringState === 'complete') return ok();
  setTimeout(ok, ms);
  pc.addEventListener('icecandidate', e => {
    if (!e.candidate) return ok();
    const turn = pc.getConfiguration().iceServers.some(s => [s.urls].flat().some(u => u.startsWith('turn')));
    if (e.candidate.type === (turn ? 'relay' : 'srflx')) setTimeout(ok, 120);
  });
});
