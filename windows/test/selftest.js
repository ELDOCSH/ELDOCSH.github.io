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
    for (const how of ['silent', 'gdi', 'old']) {
      const r = await host.webContents.executeJavaScript(`(async()=>{const keep=HOW;cfg.how='${how}';const s=await capture();await swap(true);return cfg.how+' '+s.getVideoTracks()[0].getSettings().width})()`); await wait(2500);
      const fps = await js(`(async()=>{const g=async()=>{let r;(await pc.getStats()).forEach(s=>{if(s.type==='inbound-rtp'&&s.kind==='video')r=s});return r};for(let i=0;i<20;i++){send({t:'m',n:++n,x:Math.random(),y:.5})}const a=await g();await new Promise(r=>setTimeout(r,3000));const b=await g();const c=document.createElement('canvas');c.width=64;c.height=48;const x=c.getContext('2d');x.drawImage(video,0,0,64,48);const d=x.getImageData(0,0,64,48).data;let k=new Set();for(let i=0;i<d.length;i+=4)k.add(d[i]+','+d[i+1]+','+d[i+2]);return (b.framesDecoded-a.framesDecoded)/3+' fps, '+k.size+' colours, '+video.videoWidth}
)()`);
      console.log('picture by', how, '->', r, fps); if (!r.startsWith(how) && how === 'gdi') throw new Error('gdi did not work');
    }
    await js('soft=true;retry(true)'); await until(() => js("live&&pc?.connectionState==='connected'&&video.videoWidth>0"), 30000, 'plain decoder'); await wait(3000);
    console.log('picture with the plain decoder', await js("(async()=>{let c='';const s=await pc.getStats();s.forEach(r=>{if(r.type==='inbound-rtp'&&r.kind==='video')c=s.get(r.codecId)?.mimeType+' '+r.framesDecoded});return c})()")); await js('soft=false;retry(true)'); await until(() => js("live&&pc?.connectionState==='connected'&&video.videoWidth>0"), 30000, 'back');
    { // a busy screen full of small text: size must hold, letters must stay letters
      const m = new (require('electron').BrowserWindow)({ x: 0, y: 0, width: 1024, height: 768, frame: false, alwaysOnTop: true }); m.setBounds({ x: 0, y: 0, width: b.width, height: b.height });
      await m.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;background:#fff;font:13px Segoe UI;overflow:hidden"><div id=t style="width:60%;height:100%;overflow:hidden"></div><canvas id=c width=400 height=700 style="position:fixed;right:0;top:0"></canvas><script>t.textContent="The quick brown fox jumps over the lazy dog 0123456789 ".repeat(120);let i=0,g=c.getContext("2d");(function f(){i++;for(let k=0;k<60;k++){g.fillStyle="hsl("+(i*7+k*30)+" 80% 50%)";g.fillRect((k*53+i*9)%400,(k*97+i*5)%700,60,60)}requestAnimationFrame(f)})()</script>'));
      for (const how of ['silent', 'gdi']) {
        await host.webContents.executeJavaScript(`(async()=>{cfg.how='${how}';await capture();await swap(true)})()`); await wait(7000);
        const edge = `(d,w,h)=>{let e=0,n=0;for(let y=10;y<h-10;y++)for(let x=10;x<w-10;x++){const i=(y*w+x)*4;e+=Math.abs(d[i+1]-d[i+5]);n++}return e/n}`;
        const got = await js(`(async()=>{const g=async()=>{let r;(await pc.getStats()).forEach(s=>{if(s.type==='inbound-rtp'&&s.kind==='video')r=s});return r};const a=await g();await new Promise(r=>setTimeout(r,4000));const z=await g();const c=document.createElement('canvas');c.width=500;c.height=400;const x=c.getContext('2d');x.drawImage(video,0,0,500*video.videoWidth/${b.width},400*video.videoWidth/${b.width},0,0,500,400);return {w:video.videoWidth,fps:(z.framesDecoded-a.framesDecoded)/4,mbit:(z.bytesReceived-a.bytesReceived)*8/4e6,sharp:(${edge})(x.getImageData(0,0,500,400).data,500,400)}})()`);
        const im = (await require('electron').desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: b.width, height: b.height } }))[0].thumbnail.crop({ x: 0, y: 0, width: 500, height: 400 }), d = im.toBitmap(), real = eval(edge)(d, 500, 400);
        console.log('QUALITY', how, got.w + ' wide,', got.fps.toFixed(0), 'fps,', got.mbit.toFixed(1), 'Mbit/s, sharpness', (got.sharp / real * 100).toFixed(0) + '% of the real screen'); if (got.w !== b.width || got.sharp / real < .8) throw new Error('soft picture');
      }
      m.destroy();
    }
    { // one tap on a folder inside a real Explorer window must open it
      const dir = path.join(app.getPath('temp'), 'rb-tap'); fs.mkdirSync(path.join(dir, 'inner'), { recursive: true }); const cp = require('child_process'); cp.spawn('explorer.exe', [dir]); await wait(6000);
      const koffi = require('koffi'), u = koffi.load('user32.dll'), find = u.func('void* __stdcall FindWindowW(str16 c, str16 t)'), pos = u.func('bool __stdcall SetWindowPos(void* w, void* a, int x, int y, int cx, int cy, uint32_t f)'); const w = find('CabinetWClass', null); console.log('explorer window', !!w);
      if (w) { pos(w, null, 0, 0, 1000, 700, 0x40); await wait(1500); const seen = []; const I = require('../input').create(() => ({ x: 0, y: 0, width: b.width, height: b.height }));
        const title = () => { const t = Buffer.alloc(400); const n = u.func('int __stdcall GetWindowTextW(void* w, void* b, int n)')(w, t, 200); return t.toString('utf16le', 0, n * 2); };
        const o = require('../input').win32(); for (const y of [150, 180, 210, 240, 300]) { o.files.seen.length = 0; const f = o.files(420, y); console.log('TAP at', y, f, o.files.seen.join(' < ')); }
        fs.writeFileSync('tap0.png', (await require('electron').desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1024, height: 768 } }))[0].thumbnail.toPNG());
        for (let y = 130; y < 420 && !title().startsWith('inner'); y += 12) { I({ t: 'tap', x: 420 / b.width, y: y / b.height }); await wait(1000); if (title().startsWith('inner')) console.log('TAP hit at', y); } console.log('TAP OPEN', title()); fs.writeFileSync('tap.png', (await require('electron').desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1024, height: 768 } }))[0].thumbnail.toPNG()); }
    }
    console.log('delay', await js(`(async()=>{const g=async()=>{let r;(await pc.getStats()).forEach(s=>{if(s.type==='inbound-rtp'&&s.kind==='video')r=s});return r};const a=await g();for(let i=0;i<60;i++){send({t:'k',c:91,d:1});send({t:'k',c:91,d:0});await new Promise(r=>setTimeout(r,60))}const b=await g(),f=b.framesDecoded-a.framesDecoded;let codec='';(await pc.getStats()).forEach(s=>{if(s.id===b.codecId)codec=s.mimeType});return codec+' '+b.decoderImplementation+' jitter '+((b.jitterBufferDelay-a.jitterBufferDelay)/(b.jitterBufferEmittedCount-a.jitterBufferEmittedCount)*1000|0)+' ms, decode '+((b.totalDecodeTime-a.totalDecodeTime)/f*1000|0)+' ms, frames '+f})()`), await host.webContents.executeJavaScript("(async()=>{let o='';(await active.pc.getStats()).forEach(s=>{if(s.type==='outbound-rtp'&&s.kind==='video')o='encoder '+s.encoderImplementation+' '+(s.totalEncodeTime/s.framesEncoded*1000|0)+' ms '+s.frameWidth});return o})()"));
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
