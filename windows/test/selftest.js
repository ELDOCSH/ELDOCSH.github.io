// Runs on a real Windows machine: pairs the phone page with this host over the real relays.
const { app, screen } = require('electron');
const wait = ms => new Promise(r => setTimeout(r, ms));
module.exports = async (host, openViewer) => {
  const until = async (f, ms, what) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error('timeout: ' + what); await wait(300); } };
  try {
    host.webContents.on('console-message', e => console.log('host:', e.message));
    await until(() => host.webContents.executeJavaScript("typeof signal==='object'&&signal.online()"), 40000, 'relay');
    console.log('relays online:', await host.webContents.executeJavaScript('signal.clients.map(c=>c.connected)'));
    const code = await host.webContents.executeJavaScript("document.getElementById('code').textContent");
    const phone = openViewer(false);
    phone.webContents.on('console-message', e => console.log('phone:', e.message));
    await new Promise(r => phone.webContents.once('did-finish-load', r));
    const js = s => phone.webContents.executeJavaScript(s);
    await js(`typedCode(${JSON.stringify(code)})`);
    await until(() => js('live&&video.videoWidth>0'), 40000, 'picture');
    console.log('picture:', await js('video.videoWidth+"x"+video.videoHeight'), 'paired:', await js('pcs().length'));
    console.log('capture settings', await host.webContents.executeJavaScript('JSON.stringify(stream.getVideoTracks()[0].getSettings())'));
    await js('moveTo(.25,.75)'); await wait(1000);
    const p = screen.getCursorScreenPoint(), b = screen.getPrimaryDisplay().bounds, fx = p.x / b.width, fy = p.y / b.height;
    console.log('cursor at', fx.toFixed(3), fy.toFixed(3)); if (Math.abs(fx - .25) > .01 || Math.abs(fy - .75) > .01) throw new Error('cursor did not follow');
    console.log('relays later:', await host.webContents.executeJavaScript('signal.clients.map(c=>c.connected)'), 'audio tracks', await host.webContents.executeJavaScript('stream.getAudioTracks().length'));
    // 1.1: clipboard, files and relative movement on real Windows
    const { clipboard } = require('electron'), fs = require('fs'), path = require('path'), X = require('../extras');
    const looks = "document.fonts.load('700 20px Alexandria','كمبيوتر').then(f=>f.length>0)"; if (!await js(looks) || !await host.webContents.executeJavaScript(looks) || await js("getComputedStyle($('home')).backgroundColor") !== 'rgb(255, 181, 49)') throw new Error('design did not load'); console.log('files both: design loads');
    require('fs').writeFileSync('host-shot.png', (await host.webContents.capturePage()).toPNG());
    await js("$('gok').click();set.seen=true"); phone.webContents.session.on('will-download', (_, i) => { const f = path.join(app.getPath('temp'), 'rb-down.bin'); i.setSavePath(f); i.once('done', (_, st) => { global.down = st === 'completed' && f; }); });
    await wait(1200); await clipboard.writeText('نسخة من ويندوز'); await until(() => js("clipLast==='نسخة من ويندوز'"), 8000, 'clipboard from PC');
    await js("send({t:'clip',s:'from phone'})"); await until(async () => await clipboard.readText() === 'from phone', 5000, 'clipboard to PC'); console.log('clipboard both ways ok');
    app.setPath('downloads', path.join(app.getPath('temp'), 'rb-dl')); await js("give([new File([new Uint8Array(3e6).fill(7)],'تجربة.bin')])");
    const got = path.join(app.getPath('downloads'), 'تجربة.bin'); await until(() => fs.existsSync(got), 20000, 'file to PC'); if (fs.statSync(got).size !== 3e6) throw new Error('file size');
    await js("send({t:'getfile'})"); await until(() => global.down, 20000, 'file from PC'); if (!fs.readFileSync(global.down).equals(fs.readFileSync(process.env.RB_TESTFILE))) throw new Error('file differs'); console.log('files both ways ok');
    await js('moveTo(.5,.5)'); await wait(600); const q0 = screen.getCursorScreenPoint(); await js('turn(60,-40)'); await wait(600); let q1 = screen.getCursorScreenPoint(); for (let i = 0; i < 4 && (q1.x <= q0.x || q1.y >= q0.y); i++) { await js('turn(60,-40)'); await wait(700); q1 = screen.getCursorScreenPoint(); } console.log('relative move', q1.x - q0.x, q1.y - q0.y); if (!process.env.RB_MEET && (q1.x <= q0.x || q1.y >= q0.y)) throw new Error('relative move');
    const parse = s => new Promise(ok => require('child_process').execFile('powershell.exe', ['-NoProfile', '-Command', '$e=$null;[void][System.Management.Automation.Language.Parser]::ParseInput([Console]::In.ReadToEnd(),[ref]$null,[ref]$e);$e.Count'], (e, o) => ok(o.trim())).stdin.end(s));
    console.log('scripts parse errors', await parse(X.WAKE), await parse(X.NOLOCK), 'macs', X.macs().length); X.wol(JSON.stringify(X.macs())); await wait(1500);
    console.log('candidates', [...(await host.webContents.executeJavaScript("(async()=>{const p=new RTCPeerConnection({iceServers:STUN});p.createDataChannel('x');await p.setLocalDescription(await p.createOffer());await gathered(p,3000);return p.localDescription.sdp})()")).matchAll(/udp \d+ \S+ (\d+) typ (\S+)/g)].map(m => m[2] + ':' + m[1]).join(' '), 'mdns', (await host.webContents.executeJavaScript("(async()=>{const p=new RTCPeerConnection();p.createDataChannel('x');await p.setLocalDescription(await p.createOffer());await gathered(p,2000);return p.localDescription.sdp})()")).includes('.local'));
    if (process.env.RB_MEET) {
      await js('leave()'); await wait(1500);
      await host.webContents.executeJavaScript(`(async()=>{typed=await fromCode(${JSON.stringify(process.env.RB_MEET)});cfg.acct=await account('tester',${JSON.stringify('meet-' + process.env.RB_MEET)});signal.relisten(topics())})()`);
      console.log('waiting for the phone'); 
      const met = await until(() => host.webContents.executeJavaScript("active?.id==='acct'"), 900000, 'phone').catch(() => false);
      console.log('REAL PHONE', met ? 'CONNECTED' : 'did not connect', met ? await host.webContents.executeJavaScript("(async()=>{let o='';const s=await active.pc.getStats();s.forEach(r=>{if(r.type==='candidate-pair'&&r.nominated)o=s.get(r.localCandidateId)?.candidateType+' '+s.get(r.remoteCandidateId)?.candidateType});return o})()") : ''); await wait(20000);
    }
    console.log('SELFTEST PASS'); app.exit(0);
  } catch (e) { console.log('SELFTEST FAIL', e.message); app.exit(1); }
};
