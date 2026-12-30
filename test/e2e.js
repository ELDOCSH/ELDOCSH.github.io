const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),cp=require('child_process');
const {WebSocketServer,createWebSocketStream}=require('ws');const S=process.argv[2];
const wait=ms=>new Promise(r=>setTimeout(r,ms));const ok=(c,t)=>{console.log(c?'ok  ':'FAIL',t);if(!c)process.exitCode=1};
const until=async(f,ms=15000)=>{const e=Date.now()+ms;for(;;){try{const v=await f();if(v)return v}catch{}if(Date.now()>e)return null;await wait(100)}};
(async()=>{
 const A=require('aedes');const br=A.Aedes.createBroker?await A.Aedes.createBroker():new A.Aedes();
 const wire=[];br.on('publish',p=>{if(p.topic.startsWith('rb1'))wire.push(p.payload.toString())});
 const srv=http.createServer((q,r)=>{const[,d,f]=q.url.split('?')[0].split('/');const p=path.join(__dirname,'..',d==='w'?'windows':'client',path.basename(f||''));if(!fs.existsSync(p)){r.writeHead(404);return r.end()}
  r.setHeader('content-type',f.endsWith('.js')?'text/javascript':f.endsWith('.html')?'text/html':'image/png');r.end(fs.readFileSync(p))});
 new WebSocketServer({server:srv,handleProtocols:()=>'mqtt'}).on('connection',w=>br.handle(createWebSocketStream(w)));
 await new Promise(r=>srv.listen(8099,r));
 const init="window.RB_BROKERS=['ws://localhost:8099/mqtt'];window.RB_STUN=[];";
 // real input encoder with a recording SendInput
 const raw=[];const input=require('../windows/input').create(()=>({x:0,y:0,width:1920,height:1080}),{send:l=>raw.push(...l),metric:i=>({76:0,77:0,78:1920,79:1080,23:0})[i],scan:()=>0});
 const b1=await chromium.launch();const c1=await b1.newContext({viewport:{width:460,height:720}});const host=await c1.newPage();host.on('pageerror',e=>console.log('HOSTERR',e.message));host.on('console',m=>m.type()==='error'&&console.log('host:',m.text()));
 let cfg={devices:[]};const msgs=[];
 await c1.exposeFunction('_load',()=>({...cfg,name:'PC-AHMED'}));await c1.exposeFunction('_save',c=>{cfg=c});await c1.exposeFunction('_qr',t=>{global.code=t;return require('../windows/node_modules/qrcode').toDataURL(t,{margin:2,width:580})});
 await c1.exposeFunction('_input',m=>{msgs.push(m);input(m)});await c1.exposeFunction('_conn',n=>msgs.push({conn:n}));
 await host.addInitScript(init+`window.rb={load:_load,save:_save,qr:_qr,turn:async()=>[],where:async()=>({x:.1,y:.1}),autostart:async()=>true,input:_input,connected:_conn,paired:async()=>true,viewer(){},onlock:f=>window.setLock=f,onwake(){},
  grab:async()=>{const c=document.createElement('canvas');c.width=1920;c.height=1080;const g=c.getContext('2d');let i=0;setInterval(()=>{g.fillStyle='#246';g.fillRect(0,0,1920,1080);g.fillStyle='#fff';g.font='60px sans-serif';g.fillText('frame '+i++,100,200)},16);window.grabbed=c.captureStream(60);return 2}};`);
 await host.goto('http://localhost:8099/w/host.html');
 ok(await until(()=>host.evaluate(()=>document.getElementById('net').className==='ok')),'host reaches relay');
 await host.screenshot({path:S+'/host.png'});
 // phone with a camera that sees the QR on screen
 fs.writeFileSync(S+'/qr.png',Buffer.from((await host.evaluate(()=>document.getElementById('qr').src)).split(',')[1],'base64'));
 cp.execSync(`python3 -c "
from PIL import Image
q=Image.open('${S}/qr.png').convert('RGB').resize((400,400)).rotate(7,fillcolor='#223',expand=True);b=Image.new('RGB',(1280,720),'#223');b.paste(q,(400,130));b.save('${S}/cam.jpg',quality=80)"`);
 fs.copyFileSync(S+'/cam.jpg',S+'/cam.mjpeg');
 const b2=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+S+'/cam.mjpeg']});
 const ph={...devices['Pixel 7 landscape']};delete ph.defaultBrowserType;const c2=await b2.newContext(ph);await c2.grantPermissions(['camera'],{origin:'http://localhost:8099'});const p=await c2.newPage();p.on('pageerror',e=>console.log('PHONEERR',e.message));p.on('console',m=>m.type()==='error'&&console.log('phone:',m.text()));
 await p.addInitScript(init);await p.goto('http://localhost:8099/c/index.html');
 const t0=Date.now();const first=code;await p.tap('#scan');
 ok(await until(()=>p.evaluate(()=>live&&video.videoWidth>0)),'scan QR -> live picture in '+(Date.now()-t0)+' ms');
 ok(await until(()=>p.evaluate(()=>pcs().length===1&&pcs()[0].id[0]==='d')),'phone got its own key');ok(code!==first,'QR retired after use');
 await wait(1500);await p.screenshot({path:S+'/phone.png'});
 for(const q of ['auto','fast','sharp']){await p.evaluate(v=>send({t:'q',v}),q);await wait(q==='auto'?1:6000);
 const st=await p.evaluate(async()=>{let a,b;const g=async()=>{let r;(await pc.getStats()).forEach(s=>{if(s.type==='inbound-rtp'&&s.kind==='video')r=s});return r};a=await g();await new Promise(r=>setTimeout(r,3000));b=await g();return{fps:(b.framesDecoded-a.framesDecoded)/3,w:video.videoWidth,cpu:'',jb:(b.jitterBufferDelay-a.jitterBufferDelay)/(b.jitterBufferEmittedCount-a.jitterBufferEmittedCount)*1000}});console.log('     ',q,JSON.stringify(st));ok(st.fps>14,'smooth '+q)}
 await p.evaluate(()=>send({t:'q',v:'auto'}));
 raw.length=0;await p.evaluate(()=>moveTo(.5,.5));await wait(300);
 ok(raw.length&&Math.abs(raw.at(-1).readInt32LE(8)-32768)<60&&raw.at(-1).readUInt32LE(20)===0xC001,'mouse move lands at centre');
 const cdp=await c2.newCDPSession(p);const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 msgs.length=0;await T('touchStart',[[300,150]]);for(let i=1;i<10;i++)await T('touchMove',[[300+i*8,150]]);await T('touchEnd',[]);await wait(300);
 ok(await p.evaluate(()=>cx>.55)&&msgs.some(m=>m.t==='m'),'one finger moves cursor');ok(!msgs.some(m=>m.t==='b'),'swipe does not click');
 msgs.length=0;await T('touchStart',[[300,150]]);await T('touchEnd',[]);await wait(400);ok(msgs.filter(m=>m.t==='b'&&m.b===0).map(m=>m.d).join()==='1,0','tap = left click');
 msgs.length=0;await T('touchStart',[[300,150],[380,150]]);await T('touchEnd',[]);await wait(400);ok(msgs.filter(m=>m.t==='b'&&m.b===2).length===2,'two-finger tap = right click');
 msgs.length=0;await T('touchStart',[[300,200],[380,200]]);for(let i=1;i<10;i++)await T('touchMove',[[300,200-i*8],[380,200-i*8]]);await T('touchEnd',[]);await wait(300);ok(msgs.some(m=>m.t==='w'&&m.dy>0)&&!msgs.some(m=>m.t==='b'),'two fingers scroll');
 await T('touchStart',[[300,150],[380,150]]);for(let i=1;i<10;i++)await T('touchMove',[[300-i*8,150],[380+i*8,150]]);await T('touchEnd',[]);ok(await p.evaluate(()=>zoom>1.5),'pinch zooms');await p.evaluate(()=>{zoom=1;draw()});
 msgs.length=0;await p.tap('#kbd');await p.keyboard.type('اهلا hi');await wait(300);ok(msgs.filter(m=>m.t==='x').map(m=>m.s).join('')==='اهلا hi','Arabic and English typing');
 msgs.length=0;await p.keyboard.press('Backspace');await wait(200);ok(msgs.some(m=>m.t==='k'&&m.c===8),'backspace');
 msgs.length=0;await p.tap('[data-mod="17"]');await p.keyboard.type('c');await wait(300);ok(msgs.filter(m=>m.t==='k').map(m=>m.c+':'+m.d).join()==='17:1,67:1,67:0,17:0','Ctrl+C');
 await host.evaluate(()=>setLock(true));ok(await until(()=>p.evaluate(()=>note.textContent.includes('القفل'))),'lock screen notice');await host.evaluate(()=>setLock(false));
 // held key, then the line dies
 msgs.length=0;await p.evaluate(()=>{send({t:'k',c:17,d:1})});await wait(200);raw.length=0;const t1=Date.now();await p.evaluate(()=>{window.L=[];const T=performance.now();const o=connect;const a=accept;accept=async(...x)=>{L.push('offer '+(performance.now()-T|0));return a(...x)}});await host.evaluate(()=>end(active));
 ok(raw.some(b=>b.readUInt32LE(0)===1&&b.readUInt16LE(8)===17&&b.readUInt32LE(12)===2)||await until(()=>raw.some(b=>b.readUInt32LE(0)===1&&b.readUInt16LE(8)===17&&b.readUInt32LE(12)===2),1000),'stuck key released on drop');
 ok(await until(()=>p.evaluate(()=>live&&pc?.connectionState==='connected')),'timing '+await p.evaluate(()=>L.join())+' auto reconnect in '+(Date.now()-t1)+' ms');
 // reopen app without scanning
 await p.reload();await p.tap('.pc button');ok(await until(()=>p.evaluate(()=>live&&video.videoWidth>0)),'reopen without a scan');
 // laptop: types the short code, real mouse and keyboard
 const shortc=await host.evaluate(()=>document.getElementById('code').textContent);
 const cl=await b2.newContext({viewport:{width:1180,height:760}});const L=await cl.newPage();L.on('pageerror',e=>console.log('LAPERR',e.message));await L.addInitScript(init);await L.goto('http://localhost:8099/c/index.html?name=LAPTOP');await L.screenshot({path:S+'/laphome.png'});
 await L.fill('#code',shortc.toLowerCase().replace(/-/g,' '));await L.click('#typed button');ok(await until(()=>L.evaluate(()=>live&&video.videoWidth>0&&pcs().length===1)),'laptop: short code -> live');
 ok(await until(()=>p.evaluate(()=>note.textContent.includes('موبايل تاني'))),'phone told it was replaced');
 await wait(500);const bx=await L.evaluate(()=>{const r=video.getBoundingClientRect();return[r.left,r.top,r.width,r.height]});msgs.length=0;
 await L.mouse.move(bx[0]+bx[2]*.3,bx[1]+bx[3]*.6);await L.mouse.down();await L.mouse.move(bx[0]+bx[2]*.4,bx[1]+bx[3]*.6);await wait(100);await L.mouse.up();await wait(300);
 const bs=msgs.filter(m=>m.t==='b');ok(bs.length===2&&Math.abs(bs[0].x-.3)<.01&&Math.abs(bs[1].x-.4)<.01&&Math.abs(bs[0].y-.6)<.01,'laptop: mouse and drag exact');
 msgs.length=0;await L.mouse.click(bx[0]+99,bx[1]+99,{button:'right'});await L.keyboard.press('Control+KeyA');await L.mouse.wheel(0,100);await wait(300);
 ok(msgs.filter(m=>m.b===2).length===2,'laptop: right click');ok(msgs.filter(m=>m.t==='k').map(m=>m.c+':'+m.d).join()==='162:1,65:1,65:0,162:0','laptop: Ctrl+A');ok(msgs.some(m=>m.t==='w'&&m.dy>0),'laptop: wheel');
 await L.screenshot({path:S+'/lap.png'});ok(shortc!==await host.evaluate(()=>document.getElementById('code').textContent),'short code retired');
 await L.evaluate(c=>{leave();localStorage.clear();return typedCode(c)},shortc);await wait(4000);ok(!await L.evaluate(()=>live),'old short code useless');await L.close();
 // strangers
 const q=await c2.browser().newContext();const x=await q.newPage();await x.addInitScript(init);await x.goto('http://localhost:8099/c/index.html');await x.evaluate(c=>scanned(c),first);await wait(5000);ok(!await x.evaluate(()=>live),'old QR photo is useless');
 await x.evaluate(c=>{leave();const a=c.split('.');a[3]=rand(32);scanned(a.join('.'))},code);await wait(4000);ok(!await x.evaluate(()=>live),'wrong key refused');
 await host.evaluate(()=>document.querySelectorAll('#list button').forEach(b=>b.click()));await wait(5000);await p.evaluate(()=>enter(pcs()[0]));await wait(5000);ok(!await p.evaluate(()=>live),'deleted phone locked out');
 ok(wire.length&&!wire.some(w=>/fingerprint|candidate|hello/.test(w)),'relay sees only encrypted data');
 await p.evaluate(()=>leave());await wait(200);await p.setViewportSize({width:412,height:839});await p.screenshot({path:S+'/home.png'});
 process.exit();
})().catch(e=>{console.log('CRASH',e);process.exit(1)});
