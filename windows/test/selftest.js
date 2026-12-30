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
    const input = require('../input').create(() => ({ x: 0, y: 0, width: b.width, height: b.height }));
    const { desktopCapturer } = require('electron'); const id = (await desktopCapturer.getSources({ types: ['screen'] }))[0].id;
    const D = 'navigator.mediaDevices.getDisplayMedia', U = 'navigator.mediaDevices.getUserMedia', M = `chromeMediaSource:'desktop',chromeMediaSourceId:'${id}'`;
    for (const [n, c] of Object.entries({
      plain: `${D}({video:true})`, never: `${D}({video:{cursor:'never'}})`, exact: `${D}({video:{cursor:{exact:'never'}}})`,
      apply: `${D}({video:true}).then(async s=>{await s.getVideoTracks()[0].applyConstraints({cursor:'never'});return s})`,
      gum: `${U}({video:{mandatory:{${M}}}})`, gumNever: `${U}({video:{cursor:'never',mandatory:{${M}}}})`, gumMand: `${U}({video:{mandatory:{${M},cursor:'never'}}})`, gumOpt: `${U}({video:{mandatory:{${M}},optional:[{googCursor:false},{cursor:'never'}]}})`,
    })) {
      try {
        await host.webContents.executeJavaScript(`(async()=>{window.T=await ${c};window.TV=document.createElement('video');TV.muted=true;TV.srcObject=T;await TV.play();window.shot=()=>{const k=document.createElement('canvas');k.width=60;k.height=60;const g=k.getContext('2d');g.drawImage(TV,TV.videoWidth/2-20,TV.videoHeight/2-20,60,60,0,0,60,60);return [...g.getImageData(0,0,60,60).data]}})()`, true);
        const at = async (x, y) => { input({ t: 'm', x, y }); await wait(900); return host.webContents.executeJavaScript('shot()'); };
        const off = await at(.9, .1), on = await at(.5, .5), off2 = await at(.9, .1); const df = (a, z) => a.reduce((s, v, i) => s + (Math.abs(v - z[i]) > 40), 0);
        console.log('CURSOR', n, 'setting', await host.webContents.executeJavaScript('T.getVideoTracks()[0].getSettings().cursor'), 'changed', df(off, on), 'noise', df(off, off2));
      } catch (e) { console.log('CURSOR', n, 'error', e.message); }
      await host.webContents.executeJavaScript('window.T&&T.getTracks().forEach(t=>t.stop());window.T=null');
    }
    console.log('SELFTEST PASS'); app.exit(0);
  } catch (e) { console.log('SELFTEST FAIL', e.message); app.exit(1); }
};
