'use strict';
/* Makes the direct link likelier to work: a Windows firewall rule for this program's own ports, and the
   same few UDP ports opened on the home router through UPnP when the router allows it. Everything that
   arrives there must still pass the encrypted WebRTC handshake with keys from the QR code. */
const dgram = require('dgram'), os = require('os'), { execFile } = require('child_process');
const PORTS = { min: 47810, max: 47825 };
let wan = null;    // { ip } once the router has opened the ports

function firewall(exe) {
  const run = a => new Promise(ok => execFile('netsh.exe', ['advfirewall', 'firewall', ...a], { windowsHide: true }, e => ok(!e))), name = 'Remote ElBeit';
  return run(['delete', 'rule', 'name=' + name]).then(() => run(['add', 'rule', 'name=' + name, 'dir=in', 'action=allow', 'protocol=UDP', `localport=${PORTS.min}-${PORTS.max + 4}`, 'program=' + exe, 'profile=any']));
}
function gateways(target) {
  return new Promise(done => {
    const found = new Map(), socks = Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map((a, i) => {
      const s = dgram.createSocket('udp4'); s.on('error', () => {});
      s.on('message', (m, r) => { const u = /^location:\s*(\S+)/im.exec(m)?.[1]; try { if (new URL(u).hostname === r.address) found.set(u, a.address); } catch {} });
      const ask = [target || { host: '239.255.255.250', port: 1900 }, ...(target ? [] : [1, 254].map(n => ({ host: a.address.replace(/\d+$/, n), port: 1900 })))];     // some routers only answer when asked directly
      s.bind(i < 4 && !target ? PORTS.max + 1 + i : 0, a.address, () => { for (const to of ask) for (const st of ['urn:schemas-upnp-org:device:InternetGatewayDevice:1', 'urn:schemas-upnp-org:device:InternetGatewayDevice:2']) s.send(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`, to.port, to.host, () => {}); });
      return s;
    });
    setTimeout(() => { for (const s of socks) try { s.close(); } catch {} done([...found]); }, 3000);
  });
}
async function soap(url, type, action, args = {}) {
  const body = `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${type}">${Object.entries(args).map(([k, v]) => `<${k}>${v}</${k}>`).join('')}</u:${action}></s:Body></s:Envelope>`;
  const r = await fetch(url, { method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(4000), headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `"${type}#${action}"` } });
  const t = await r.text(); if (!r.ok) throw new Error(/<errorCode>(\d+)/.exec(t)?.[1] || r.status); return t;
}
const isPublic = ip => /^\d+\.\d+\.\d+\.\d+$/.test(ip || '') && !/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(ip);
async function router(log = () => {}, target) {
  const all = await gateways(target); if (!all.length) log('router does not offer UPnP');
  for (const [loc, mine] of all) try {
    const xml = await (await fetch(loc, { redirect: 'error', signal: AbortSignal.timeout(4000) })).text();
    for (const [, s] of xml.matchAll(/<service>([\s\S]*?)<\/service>/g)) {
      const type = /<serviceType>\s*(urn:schemas-upnp-org:service:WAN(?:IP|PPP)Connection:\d)\s*</.exec(s)?.[1], ctl = /<controlURL>\s*([^<\s]+)/.exec(s)?.[1]; if (!type || !ctl) continue;
      const url = new URL(ctl, loc); if (url.hostname !== new URL(loc).hostname) continue;
      try {
        const ip = /<NewExternalIPAddress>\s*([\d.]+)/.exec(await soap(url, type, 'GetExternalIPAddress'))?.[1]; if (!isPublic(ip)) { log('router has no public address: ' + ip); continue; }
        let n = 0;
        for (let port = PORTS.min; port <= PORTS.max; port++) {
          const a = { NewRemoteHost: '', NewExternalPort: port, NewProtocol: 'UDP', NewInternalPort: port, NewInternalClient: mine, NewEnabled: 1, NewPortMappingDescription: 'Remote ElBeit', NewLeaseDuration: 7200 };
          try { await soap(url, type, 'AddPortMapping', a); n++; } catch (e) { if (e.message !== '725') { if (!n) throw e; continue; } await soap(url, type, 'AddPortMapping', { ...a, NewLeaseDuration: 0 }); n++; }
        }
        log(`router opened ${n} ports`); wan = { ip, mine }; return wan;
      } catch (e) { log('router refused: ' + e.message); }
    }
  } catch (e) { log('router: ' + e.message); }
  wan = null; return null;
}

/* tell the phone about the ports the router opened */
function addPorts(sdp, w = wan) {
  if (!w) return sdp;
  return sdp.split(/(?=^m=)/m).map(part => {
    const extra = []; for (const m of part.matchAll(/^a=candidate:(\S+) 1 udp \d+ (\S+) (\d+) typ host(.*)$/gm)) if (m[2] === w.mine && +m[3] >= PORTS.min && +m[3] <= PORTS.max) extra.push(`a=candidate:9${extra.length}71 1 udp 1690000000 ${w.ip} ${m[3]} typ srflx raddr ${m[2]} rport ${m[3]}${m[4].replace(/ tcptype \S+/, '')}`);
    return extra.length ? part.replace(/^a=candidate:/m, () => extra.join('\r\n') + '\r\na=candidate:') : part;
  }).join('');
}
module.exports = { PORTS, firewall, router, addPorts, isPublic };
