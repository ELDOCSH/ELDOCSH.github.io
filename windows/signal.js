'use strict';
/* The two apps find each other through public MQTT relays. Everything sent there is
   AES-256-GCM encrypted with a key that only ever travelled inside the QR code,
   so a relay sees random bytes. The picture and the clicks never pass through it. */
const BROKERS = window.RB_BROKERS || [
  'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const STUN = window.RB_STUN || [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rand = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const enc = new TextEncoder(), dec = new TextDecoder();

class Signal {
  /* keyOf(id) returns the shared key (base64) for a device id, or nothing if unknown */
  constructor(listen, keyOf, onmsg, onstate) {
    this.listen = [listen].flat(); this.keyOf = keyOf; this.seen = new Set(); this.cache = new Map();
    this.clients = BROKERS.map(url => {
      const c = mqtt.connect(url, { clientId: 'rb' + rand(9), keepalive: 25, reconnectPeriod: 3000, connectTimeout: 9000, clean: true, timerVariant: 'native' });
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
