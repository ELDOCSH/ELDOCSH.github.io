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
    console.log('SELFTEST PASS'); app.exit(0);
  } catch (e) { console.log('SELFTEST FAIL', e.message); app.exit(1); }
};
