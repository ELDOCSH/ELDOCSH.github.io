const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),cp=require('child_process');
const {WebSocketServer,createWebSocketStream}=require('ws');const S=process.argv[2];
const wait=ms=>new Promise(r=>setTimeout(r,ms));const ok=(c,t)=>{console.log(c?'ok  ':'FAIL',t);if(!c)process.exitCode=1};
const until=async(f,ms=15000)=>{const e=Date.now()+ms;for(;;){try{const v=await f();if(v)return v}catch{}if(Date.now()>e)return null;await wait(100)}};
(async()=>{
 const A=require('aedes');const br=A.Aedes.createBroker?await A.Aedes.createBroker():new A.Aedes();
 const wire=[];br.on('publish',p=>{if(p.topic.startsWith('rb1'))wire.push(p.payload.toString())});
 const srv=http.createServer((q,r)=>{const[,d,f]=q.url.split('?')[0].split('/');const p=path.join(__dirname,'..',d==='w'?'windows':'client',(q.url.includes('/w/client/')?'client/':'')+path.basename(q.url.split('?')[0]));if(!fs.existsSync(p)){r.writeHead(404);return r.end()}
  r.setHeader('content-type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2'})[path.extname(p)]||'image/png');r.end(fs.readFileSync(p))});
 const nos=new Set();new WebSocketServer({server:srv}).on('connection',(w,q)=>{if(q.url!=='/nostr')return br.handle(createWebSocketStream(w));w.f=null;nos.add(w);w.on('close',()=>nos.delete(w));w.on('message',d=>{const m=JSON.parse(d);if(m[0]==='REQ')w.f=m[2]['#x'];if(m[0]==='EVENT'){const e=m[1],c=require('crypto');const id=c.createHash('sha256').update(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content])).digest('hex');wire.push(e.content);if(id!==e.id||e.sig.length!==128)return console.log('FAIL bad nostr event');for(const o of nos)if(o.f?.includes(e.tags[0][1]))o.send(JSON.stringify(['EVENT','s',e]))}})});
 await new Promise(r=>srv.listen(8099,r));
 const Module=require('module'),ol=Module._load;let board='';const T0=fs.mkdtempSync(require('os').tmpdir()+'/rb');Module._load=(r,...a)=>r==='electron'?{app:{getPath:()=>T0},clipboard:{readText:async()=>board,writeText:async s=>{board=s},has:async()=>false}}:ol(r,...a);
 const X=require('../windows/extras');const big=require('crypto').randomBytes(3_000_000);fs.writeFileSync(T0+'/src.bin',big);let power=[];
 const init="window.RB_BROKERS=['ws://localhost:8099/mqtt'];window.RB_STUN=[];window.RB_NOSTR=[window.NOSTR_ONLY?'ws://localhost:8099/nostr':null].filter(Boolean);";
 // real input encoder with a recording SendInput
 const raw=[];const input=require('../windows/input').create(()=>({x:0,y:0,width:1920,height:1080}),{send:l=>raw.push(...l),metric:i=>({76:0,77:0,78:1920,79:1080,23:0})[i],scan:()=>0});
 const b1=await chromium.launch();const c1=await b1.newContext({viewport:{width:460,height:720}});const host=await c1.newPage();host.on('pageerror',e=>console.log('HOSTERR',e.message));host.on('console',m=>m.type()==='error'&&console.log('host:',m.text()));
 let cfg={devices:[]};const msgs=[];
 await c1.exposeFunction('_load',()=>({...cfg,name:'PC-AHMED'}));await c1.exposeFunction('_save',c=>{cfg=c});await c1.exposeFunction('_qr',t=>{global.code=t;return require('../windows/node_modules/qrcode').toDataURL(t,{margin:2,width:580})});
 await c1.exposeFunction('_input',m=>{msgs.push(m);input(m)});await c1.exposeFunction('_conn',n=>msgs.push({conn:n}));
 await c1.exposeFunction('_f',async(n,a)=>{if(n==='write')return X.file.write({id:a.id,d:Buffer.from(a.d,'base64')});if(n==='read'){const b=await X.file.read(a);return b&&Buffer.from(b).toString('base64')}if(n==='pick')return X.file.pick([T0+'/src.bin']);return X.file[n](a)});
 await c1.exposeFunction('_clip',s=>X.clip.set(s));await c1.exposeFunction('_power',v=>{power.push(v)});
 const HOSTINIT=init+`const B=b=>{let s='';b=new Uint8Array(b);for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};window.rb={version:async()=>'نسخة',fine(){},onbusy(){},log:s=>{(window.LOG=window.LOG||[]).push(s)},gdi:async()=>{},gdiNext(){},onframe(){},openPorts:async s=>s,macs:async()=>['aa:bb:cc:dd:ee:ff'],clip:_clip,power:_power,wakeSetup:async()=>'ok',noLock:async()=>true,onclip:f=>window.pcClip=f,
  fileOpen:n=>_f('open',n),fileWrite:(id,d)=>_f('write',{id,d:B(d)}),fileEnd:(id,ok)=>_f('end',{id,ok}),filePick:()=>_f('pick'),fileRead:async id=>{const r=await _f('read',id);return r&&Uint8Array.from(atob(r),c=>c.charCodeAt(0)).buffer},fileShut:id=>_f('shut',id),
  load:_load,save:_save,qr:_qr,turn:async()=>[],where:async()=>({x:.1,y:.1}),autostart:async()=>true,input:_input,connected:_conn,paired:async()=>true,viewer(){},onlock:f=>window.setLock=f,onwake(){},
  grab:async()=>{if(window.SLOW)await new Promise(r=>setTimeout(r,window.SLOW));const c=document.createElement('canvas');c.width=1920;c.height=1080;const g=c.getContext('2d');let i=0;setInterval(()=>{const w=g.createLinearGradient(0,0,1920,1080);w.addColorStop(0,'#2b5d7d');w.addColorStop(1,'#7fa99b');g.fillStyle=w;g.fillRect(0,0,1920,1080);g.fillStyle='#fff';g.fillRect(420,150,1080,700);g.fillStyle='#e8edf0';g.fillRect(420,150,1080,54);g.fillStyle='#333';g.font='26px sans-serif';g.fillText('Documents',450,186);for(let r=0;r<8;r++){g.fillStyle='#e9b949';g.fillRect(470,240+r*70,40,32);g.fillStyle='#333';g.fillText('Folder '+(r+1),530,266+r*70)}g.fillStyle='#16232bdd';g.fillRect(0,1030,1920,50);g.fillStyle='#fff';g.fillText('Start',30,1064);g.fillText(String(i++),1780,1064)},16);window.HOW&&0;window.grabbed=c.captureStream(60);if(window.FAILS){window.grabbed=null;if(window.FAILS-->0)return{err:'NotReadableError: x'}}return 2}};`;await host.addInitScript(HOSTINIT);
 await host.goto('http://localhost:8099/w/host.html');
 ok(await until(()=>host.evaluate(()=>document.getElementById('net').textContent.startsWith('جاهز'))),'host reaches relay');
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
 const t0=Date.now();const first=code;await p.tap('#bycode summary');await p.tap('#scan');
 ok(await until(()=>p.evaluate(()=>live&&video.videoWidth>0)),'scan QR -> live picture in '+(Date.now()-t0)+' ms');
 ok(await until(()=>p.evaluate(()=>!$('guide').hidden)),'guide on first open');await wait(600);await p.screenshot({path:S+'/u-guide.png'});await p.tap('#gok');
 ok(await until(()=>p.evaluate(()=>pcs().length===1&&pcs()[0].id[0]==='d')),'phone got its own key');ok(code!==first,'QR retired after use');
 await wait(1500);await p.screenshot({path:S+'/u-main.png'});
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
 msgs.length=0;await p.tap('#kbd');await wait(150);await p.keyboard.type('اهلا hi');await wait(300);ok(msgs.filter(m=>m.t==='x').map(m=>m.s).join('')==='اهلا hi','Arabic and English typing');
 msgs.length=0;await p.keyboard.press('Backspace');await wait(200);ok(msgs.some(m=>m.t==='k'&&m.c===8),'backspace');
 msgs.length=0;await p.tap('#keys [data-mod="17"]');await p.keyboard.type('c');await wait(300);ok(msgs.filter(m=>m.t==='k').map(m=>m.c+':'+m.d).join()==='17:1,67:1,67:0,17:0','Ctrl+C');
 await host.evaluate(()=>setLock(true));ok(await until(()=>p.evaluate(()=>note.textContent.includes('القفل'))),'lock screen notice');await host.evaluate(()=>setLock(false));
 // --- 1.1
 await p.tap('#nokbd');{const L=p.viewportSize();await p.setViewportSize({width:412,height:839});await wait(500);await p.screenshot({path:S+'/u-nopad.png'});ok(await p.evaluate(()=>(innerHeight-$('mid').offsetHeight)/innerHeight<.25),'mouse area and tools under a quarter');
 const s=await p.locator('#surface').boundingBox();msgs.length=0;await T('touchStart',[[s.x+80,s.y+80]]);for(let i=1;i<8;i++)await T('touchMove',[[s.x+80+i*9,s.y+80]]);await T('touchEnd',[]);await wait(200);ok(msgs.some(m=>m.t==='m')&&!msgs.some(m=>m.t==='b'),'trackpad surface moves');
 msgs.length=0;const l=await p.locator('#lb').boundingBox();await T('touchStart',[[l.x+40,l.y+30]]);await wait(100);await T('touchEnd',[]);await wait(100);ok(msgs.filter(m=>m.t==='b').map(m=>m.b+':'+m.d).join()==='0:1,0:0','trackpad left button');
await wait(700);
 await p.tap('#menu');await wait(300);if(await p.evaluate(()=>$('sheet').hidden)){await p.tap('#menu');await wait(300)}await p.screenshot({path:S+'/u-portrait.png'});await p.evaluate(()=>sheet(false));await p.evaluate(()=>guide());await wait(200);await p.screenshot({path:S+'/u-guidep.png'});await p.tap('#gok');await p.evaluate(()=>$('finger').click());await wait(200);ok(await p.evaluate(()=>!$('surface').offsetWidth&&!$('arrow').getBoundingClientRect().width),'finger mode hides the mouse');await p.screenshot({path:S+'/u-finger.png'});await p.evaluate(()=>$('finger').click());await p.setViewportSize(L);await wait(400)}
 const ck=(m)=>msgs.filter(x=>x.t===m);
 await p.tap('#menu');await wait(300);await p.screenshot({path:S+'/u-menu.png'});
 ok(await p.evaluate(()=>{const c=$('card');return c.scrollWidth<=c.clientWidth}),'menu fits');await p.evaluate(()=>$('card').scrollTo(0,230));await wait(150);await p.screenshot({path:S+'/u-menu2.png'});
 await p.evaluate(()=>{$('speed').value=2;$('speed').dispatchEvent(new Event('input'))});ok(await p.evaluate(()=>set.speed===2&&JSON.parse(localStorage.set).speed===2),'speed saved');
 const swipe=async()=>{await p.evaluate(()=>moveTo(.2,.5));await T('touchStart',[[300,150]]);for(let i=1;i<10;i++)await T('touchMove',[[300+i*8,150]]);await T('touchEnd',[]);return p.evaluate(()=>cx-.2)};
 await p.evaluate(()=>sheet(false));const fast=await swipe();await p.evaluate(()=>{set.speed=1});const slow=await swipe();ok(fast/slow>1.8,'speed doubles movement '+(fast/slow).toFixed(2));
 await wait(700);await p.tap('#menu');await p.evaluate(()=>$('finger').click());await p.evaluate(()=>sheet(false));
 const B=await p.evaluate(()=>{const r=video.getBoundingClientRect();return[r.left,r.top,r.width,r.height]});const pt=(x,y)=>[B[0]+B[2]*x,B[1]+B[3]*y];
 msgs.length=0;await T('touchStart',[pt(.7,.3)]);await T('touchEnd',[]);await wait(300);ok(ck('tap').length===1&&Math.abs(ck('tap')[0].x-.7)<.01&&Math.abs(ck('tap')[0].y-.3)<.01,'direct touch clicks under the finger');
 msgs.length=0;await wait(500);await T('touchStart',[pt(.4,.4)]);await wait(520);await T('touchEnd',[]);await wait(200);ok(ck('b').map(m=>m.b+':'+m.d).join()==='2:1,2:0','direct: long press = right click');
 msgs.length=0;await T('touchStart',[pt(.4,.4)]);await wait(520);for(let i=1;i<6;i++)await T('touchMove',[pt(.4+i*.04,.4)]);await T('touchEnd',[]);await wait(200);ok(ck('b').map(m=>m.b+':'+m.d).join()==='0:1,0:0'&&Math.abs(ck('b')[1].x-.6)<.01,'direct: hold and drag');
 msgs.length=0;await T('touchStart',[pt(.4,.6)]);for(let i=1;i<6;i++)await T('touchMove',[pt(.4,.6-i*.05)]);await T('touchEnd',[]);await wait(200);ok(ck('w').length&&!ck('b').length,'direct: swipe scrolls');
 await p.evaluate(()=>{zoom=2;px=-300;py=-150;draw()});msgs.length=0;{const a=await p.evaluate(()=>[px,py]);await T('touchStart',[[400,150]]);for(let i=1;i<6;i++)await T('touchMove',[[400-i*10,150-i*8]]);await T('touchEnd',[]);await wait(200);const b=await p.evaluate(()=>[px,py]);ok(Math.abs(b[0]-a[0]+40)<14&&Math.abs(b[1]-a[1]+32)<14&&!ck('w').length&&!ck('b').length&&!ck('tap').length,'enlarged: one finger slides the picture '+[b[0]-a[0],b[1]-a[1]].map(Math.round));
 msgs.length=0;for(let k=0;k<4;k++){await T('touchStart',[[400,280]]);for(let i=1;i<12;i++)await T('touchMove',[[400,280-i*20]]);await T('touchEnd',[]);await wait(60)}await wait(200);ok(ck('w').some(m=>m.dy>0),'and at its edge the page scrolls');
 msgs.length=0;const c=await p.evaluate(()=>[(400-px)/(W*scale*zoom),(150-stage.getBoundingClientRect().top-py)/(H*scale*zoom)]);await wait(500);await T('touchStart',[[400,150]]);await T('touchEnd',[]);await wait(200);ok(ck('tap').length===1&&Math.abs(ck('tap')[0].y-c[1])<.02,'tap while enlarged is exact');await p.evaluate(()=>{zoom=1;draw()})}
 msgs.length=0;for(let i=0;i<2;i++){await T('touchStart',[pt(.5+i*.01,.5)]);await T('touchEnd',[]);await wait(60)}await wait(200);ok(new Set(ck('tap').map(m=>m.x)).size===1&&ck('tap').length===2,'direct: double tap same spot');
 await p.evaluate(()=>$('finger').click());
 // hide / show bar
 await p.tap('#hide');ok(await p.evaluate(()=>!$('r1').offsetWidth&&!!$('fab').offsetWidth),'bar hides');await wait(300);await p.screenshot({path:S+'/u-hidden.png'});await p.tap('#fab');ok(await p.evaluate(()=>!!$('r1').offsetWidth&&!$('fab').offsetWidth),'bar returns');
 await p.tap('#kbd');await wait(200);ok(await p.evaluate(()=>!!$('keys').offsetWidth),'key row with keyboard');await p.screenshot({path:S+'/u-keys.png'});
 {const full=await p.evaluate(()=>plainScale);await p.setViewportSize({width:863,height:190});await wait(400);ok(await p.evaluate(f=>scale>=f&&typing,full),'keyboard does not shrink the picture');await p.evaluate(()=>{cy=.9;cx=.5;layout()});ok(await p.evaluate(()=>{const y=py+cy*H*scale*zoom;return y>0&&y<stage.clientHeight-covered()}),'typing spot stays visible');await p.screenshot({path:S+'/u-typing.png'});await p.setViewportSize({width:863,height:360});await wait(300);
 await p.tap('#towin');await wait(400);ok(await p.evaluate(()=>!$('wkb').hidden&&document.activeElement!==typer),'Windows keyboard opens');await p.evaluate(()=>{cy=.9;layout()});ok(await p.evaluate(()=>{const y=py+cy*H*scale*zoom;return y>0&&y<stage.clientHeight-covered()&&$('wkb').scrollWidth<=innerWidth}),'spot visible above it, all keys fit');await p.screenshot({path:S+'/u-win.png'});
 msgs.length=0;await p.tap('#wkb [data-w=m17]');await p.tap('#wkb [data-w="67"]');await wait(300);ok(msgs.filter(m=>m.t==='k').map(m=>m.c+':'+m.d).join()==='17:1,67:1,67:0,17:0','Windows keyboard Ctrl+C');
 await p.setViewportSize({width:412,height:839});await wait(400);await p.screenshot({path:S+'/u-winp.png'});await p.setViewportSize({width:863,height:360});await wait(300);await p.tap('#wkb [data-w=phone]');await wait(300);ok(await p.evaluate(()=>$('wkb').hidden&&document.activeElement===typer),'back to the phone keyboard')}
await p.tap('#nokbd');
 // games
 await p.tap('#game');await wait(300);await p.screenshot({path:S+'/u-game.png'});msgs.length=0;raw.length=0;
 const sb=await p.locator('#stick').boundingBox(),sx=sb.x+sb.width/2,sy=sb.y+sb.height/2;await T('touchStart',[[sx,sy]]);await T('touchMove',[[sx,sy-50]]);await wait(100);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy-50,id:0},{x:430,y:150,id:1}]});for(let i=1;i<6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:sx,y:sy-50,id:0},{x:430+i*10,y:150,id:1}]});await wait(200);
 ok(ck('k').some(m=>m.c===87&&m.d===1)&&ck('r').reduce((a,m)=>a+m.dx,0)>80,'game: walk and look together');ok(raw.some(b=>b.readUInt32LE(0)===0&&b.readUInt32LE(20)===1&&b.readInt32LE(8)>0),'game: relative mouse input');
 await T('touchEnd',[]);await wait(200);ok(ck('k').some(m=>m.c===87&&m.d===0),'game: stick release');
 msgs.length=0;await p.tap('.big');await wait(200);ok(ck('b').map(m=>m.d).join()==='1,0','game: fire');await p.tap('#nogame');ok(await p.evaluate(()=>$('pad').hidden&&!!$('r1').offsetWidth),'game exit');
 // clipboard
 await p.evaluate(()=>{window.Native={name:()=>'x',clipGet:()=>window.CB||null,clipSet:s=>{window.CB=s}};CB='من الموبايل';clipChanged()});ok(await until(()=>board==='من الموبايل'),'copy on phone -> PC');
 await host.evaluate(()=>pcClip('from pc'));ok(await until(()=>p.evaluate(()=>CB==='from pc')),'copy on PC -> phone');await p.evaluate(()=>{$('clip').onclick();CB='secret';clipChanged()});await wait(300);await host.evaluate(()=>pcClip('nope'));await wait(300);ok(board!=='secret'&&await p.evaluate(()=>CB==='secret'),'clipboard off means off');await p.evaluate(()=>{$('clip').onclick();delete window.Native});
 // files
 const big2=require('crypto').randomBytes(5_000_000);await p.setInputFiles('#file',[{name:'../صورة: 1.jpg',mimeType:'image/jpeg',buffer:big2},{name:'empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)}]);
 const fT=Date.now();ok(await until(()=>fs.existsSync(T0+'/صورة_ 1.jpg')&&fs.existsSync(T0+'/empty.txt'),30000),'files phone -> PC in '+(Date.now()-fT)+' ms');ok(fs.readFileSync(T0+'/صورة_ 1.jpg').equals(big2),'file identical, name cleaned');
 const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>$('get').onclick())]);ok(fs.readFileSync(await dl.path()).equals(big),'file PC -> device identical');
 await p.evaluate(()=>{window.Native={parts:[],fileOpen:()=>'1',fileWrite(i,b){this.parts.push(atob(b).length);return true},fileEnd(i,o){window.saved=o;return o}};$('get').onclick()});ok(await until(()=>p.evaluate(()=>window.saved===true&&Native.parts.reduce((a,b)=>a+b)===3000000)),'file PC -> Android bridge');await p.evaluate(()=>{delete window.Native});
 ok(!fs.readdirSync(T0).some(f=>f.endsWith('.part')),'no leftovers');
 // power needs two taps
 await p.tap('#menu');await p.locator('[data-power=lock]').scrollIntoViewIfNeeded();await p.tap('[data-power=lock]');await wait(200);ok(!power.length,'power asks first');await p.screenshot({path:S+'/u-power.png'});await p.tap('[data-power=lock]');await wait(300);ok(power.join()==='lock','power second tap');
 // wake through a helper
 ok(await until(()=>p.evaluate(()=>pcs()[0].macs?.length===1&&!!pcs()[0].wake)),'phone knows how to wake the PC');
 {const st=await p.evaluate(()=>localStorage.pcs);const ch=await b2.newContext(ph);const h=await ch.newPage();h.on('pageerror',e=>console.log('HELPERR',e.message));await h.addInitScript(init+`localStorage.pcs=${JSON.stringify(st)};window.Desk={wake:m=>window.woke=m}`);await h.goto('http://localhost:8099/c/index.html');await h.tap('#behelper');ok(await until(()=>h.evaluate(()=>$('helplog').textContent==='جاهز.')),'helper ready');await h.screenshot({path:S+'/u-helper.png'});
 await p.evaluate(()=>{leave();document.querySelector('.wake').click()});ok(await until(()=>h.evaluate(()=>window.woke==='["aa:bb:cc:dd:ee:ff"]')),'wake order reaches the helper');ok(await until(()=>p.evaluate(()=>live)),'and the PC opens by itself');await h.close()}
 ok(X.magic('aa:bb:cc:dd:ee:ff').length===102,'magic packet size');
 // the picture freezes here while the computer keeps sending
 await wait(4000);await p.evaluate(()=>{shown=0;video.pause()});ok(await until(()=>p.evaluate(()=>!video.paused&&shown>5),9000),'paused picture starts again by itself');
 {const n=await host.evaluate(()=>(window.LOG||[]).filter(x=>x.includes('stood still')).length);ok(n>=1,'and it is written in the log')}
 await p.evaluate(()=>send({t:'idle',v:true}));await wait(1500);const f0=await p.evaluate(()=>shown);await wait(1500);ok(await p.evaluate(f=>shown-f<4,f0),'nothing is sent while nobody looks');await p.evaluate(()=>send({t:'idle',v:false}));ok(await until(()=>p.evaluate(f=>shown-f>20,f0),6000),'picture returns at once');
 // held key, then the line dies
 msgs.length=0;await p.evaluate(()=>{send({t:'k',c:17,d:1})});await wait(200);raw.length=0;const t1=Date.now();await p.evaluate(()=>{window.L=[];const T=performance.now();const o=connect;const a=accept;accept=async(...x)=>{L.push('offer '+(performance.now()-T|0));return a(...x)}});await host.evaluate(()=>end(active));
 ok(raw.some(b=>b.readUInt32LE(0)===1&&b.readUInt16LE(8)===17&&b.readUInt32LE(12)===2)||await until(()=>raw.some(b=>b.readUInt32LE(0)===1&&b.readUInt16LE(8)===17&&b.readUInt32LE(12)===2),1000),'stuck key released on drop');
 ok(await until(()=>p.evaluate(()=>live&&pc?.connectionState==='connected')),'timing '+await p.evaluate(()=>L.join())+' auto reconnect in '+(Date.now()-t1)+' ms');
 // reopen app without scanning
 await p.evaluate(()=>snap());await p.reload();await p.setViewportSize({width:412,height:839});await wait(300);await p.screenshot({path:S+'/u-home2.png'});await p.tap('.pc .set');ok(await until(()=>p.evaluate(()=>live&&video.videoWidth>0)),'reopen without a scan');
 // laptop: types the short code, real mouse and keyboard
 const shortc=await host.evaluate(()=>document.getElementById('code').textContent);
 const cl=await b2.newContext({viewport:{width:1180,height:760}});const L=await cl.newPage();L.on('pageerror',e=>console.log('LAPERR',e.message));await L.addInitScript(init);await L.goto('http://localhost:8099/c/index.html?name=LAPTOP');await L.screenshot({path:S+'/laphome.png'});await L.evaluate(()=>{set.seen=true});
 await L.click('#bycode summary');await L.fill('#code',shortc.toLowerCase().replace(/-/g,' '));await L.click('#typed button');ok(await until(()=>L.evaluate(()=>live&&video.videoWidth>0&&pcs().length===1)),'laptop: short code -> live');
 ok(await until(()=>p.evaluate(()=>note.textContent.includes('موبايل تاني'))),'phone told it was replaced');
 await wait(500);const bx=await L.evaluate(()=>{const r=video.getBoundingClientRect();return[r.left,r.top,r.width,r.height]});msgs.length=0;
 await L.mouse.move(bx[0]+bx[2]*.3,bx[1]+bx[3]*.6);await L.mouse.down();await L.mouse.move(bx[0]+bx[2]*.4,bx[1]+bx[3]*.6);await wait(100);await L.mouse.up();await wait(300);
 const bs=msgs.filter(m=>m.t==='b');ok(bs.length===2&&Math.abs(bs[0].x-.3)<.01&&Math.abs(bs[1].x-.4)<.01&&Math.abs(bs[0].y-.6)<.01,'laptop: mouse and drag exact');
 msgs.length=0;await L.mouse.click(bx[0]+99,bx[1]+99,{button:'right'});await L.keyboard.press('Control+KeyA');await L.mouse.wheel(0,100);await wait(300);
 ok(msgs.filter(m=>m.b===2).length===2,'laptop: right click');ok(msgs.filter(m=>m.t==='k').map(m=>m.c+':'+m.d).join()==='162:1,65:1,65:0,162:0','laptop: Ctrl+A');ok(msgs.some(m=>m.t==='w'&&m.dy>0),'laptop: wheel');
 await L.click('#menu');await wait(300);await L.screenshot({path:S+'/u-lapmenu.png'});await L.click('#menu');await L.screenshot({path:S+'/lap.png'});ok(shortc!==await host.evaluate(()=>document.getElementById('code').textContent),'short code retired');
 await L.evaluate(c=>{leave();localStorage.clear();return typedCode(c)},shortc);await wait(4000);ok(!await L.evaluate(()=>live),'old short code useless');await L.close();
 // only the web-port relay, and a computer whose screen capture is slow
 {const u=await b2.newContext(ph),z=await u.newPage(),h2=await (await b1.newContext()).newPage();let c2f={devices:[]};
 for(const [k,f] of Object.entries({_load:()=>({...c2f,name:'PC2'}),_save:c=>{c2f=c},_qr:t=>{global.code2=t;return ''},_input(){},_conn(){},_f(){},_clip(){},_power(){}}))await h2.exposeFunction(k,f);
 const src=HOSTINIT;await h2.addInitScript('window.NOSTR_ONLY=1;window.SLOW=7000;'+src+';window.RB_BROKERS=[]');await z.addInitScript('window.NOSTR_ONLY=1;'+init+';window.RB_BROKERS=[]');await h2.goto('http://localhost:8099/w/host.html');await z.goto('http://localhost:8099/c/index.html');await until(()=>h2.evaluate(()=>signal.online()));
 const n0=Date.now();await z.evaluate(c=>scanned(c),code2);ok(await until(()=>z.evaluate(()=>live),6000),'web-port relay: linked before the picture exists, '+(Date.now()-n0)+' ms');ok(await until(()=>z.evaluate(()=>video.videoWidth>0)),'slow picture still arrives '+(Date.now()-n0)+' ms');await u.close();await h2.close()}
 // account: same name and password on both sides
 await host.fill('#uname','Ahmed');await host.fill('#upass','1234567890');await host.click('#login button');ok((await host.textContent('#amsg')).includes('سهل'),'weak password refused');
 await host.fill('#upass','ship lemon 77');await host.screenshot({path:S+'/hostlogin.png'});await host.click('#login button');ok(await until(()=>host.evaluate(()=>!!cfg.acct&&!document.getElementById('me').hidden)),'PC signed in');await host.screenshot({path:S+'/host.png'});ok(!JSON.stringify(cfg).includes('lemon'),'password is not stored');
 {const u=await b2.newContext(ph),z=await u.newPage();z.on('pageerror',e=>console.log('ACCERR',e.message));await z.addInitScript(init);await z.goto('http://localhost:8099/c/index.html');await z.setViewportSize({width:412,height:839});await z.screenshot({path:S+'/acc0.png'});
 await z.fill('#uname',' ahmed ');await z.fill('#upass','ship lemon 78');await z.tap('#login button');await wait(5000);ok(await z.evaluate(()=>!pcs().length),'wrong password finds nothing');await z.tap('#logout');
 await z.fill('#uname',' ahmed ');await z.fill('#upass','ship lemon 77');await z.tap('#login button');ok(await until(()=>z.evaluate(()=>near.size===1)),'phone finds the PC by account');await wait(200);await z.screenshot({path:S+'/acc1.png'});
 await z.tap('.pc .set');ok(await until(()=>z.evaluate(()=>live&&video.videoWidth>0)),'opens with the account');await wait(500);
 const q=await b2.newContext({viewport:{width:1180,height:760}}),y=await q.newPage();await y.addInitScript(init);await y.goto('http://localhost:8099/c/index.html');await y.fill('#uname','AHMED');await y.fill('#upass','ship lemon 77');await y.click('#login button');await until(()=>y.evaluate(()=>near.size===1));await y.screenshot({path:S+'/laphome.png'});await y.click('.set');ok(await until(()=>y.evaluate(()=>live)),'laptop opens with the same account');ok(await until(()=>z.evaluate(()=>note.textContent.includes('موبايل تاني')&&!live)),'phone steps aside, no fighting');await wait(3500);ok(await y.evaluate(()=>live),'laptop stays connected');
 await host.click('#logout');ok(await until(()=>y.evaluate(()=>!live)),'sign-out on the PC cuts everyone');await u.close();await q.close()}
 // through a go-between only, as on a phone line that forbids direct links
 {const N=require('node-turn'),ip=Object.values(require('os').networkInterfaces()).flat().find(a=>a.family==='IPv4'&&!a.internal).address;const srv2=new N({authMech:'long-term',credentials:{ahmed:'pass1'},listeningIps:[ip],relayIps:[ip],listeningPort:3478,minPort:50000,maxPort:50100,debugLevel:'OFF'});srv2.start();
 await host.evaluate(()=>{document.getElementById('outside').open=true;window.RB_RELAY=1});
 await host.fill('#turnurl',ip);await host.fill('#turnuser','ahmed');await host.fill('#turnpass','wrong');await host.click('#turn button');ok(await until(()=>host.evaluate(()=>document.getElementById('turnmsg').textContent.includes('ما اشتغلش')&&!cfg.turn)),'wrong relay password is caught');
 await host.fill('#turnpass','pass1');await host.click('#turn button');ok(await until(()=>host.evaluate(()=>document.getElementById('turnmsg').textContent.includes('شغال'))),'relay test passes');await host.evaluate(()=>window.scrollTo(0,600));await host.screenshot({path:S+'/host-turn.png'});
 const u=await b2.newContext(ph),z=await u.newPage();await z.addInitScript(init+'window.RB_RELAY=1;');await z.goto('http://localhost:8099/c/index.html');await z.evaluate(c=>scanned(c),code);ok(await until(()=>z.evaluate(()=>live&&video.videoWidth>0),25000),'phone opens the PC through the relay');
 ok(await z.evaluate(async()=>{let k='';const s=await pc.getStats();s.forEach(r=>{if(r.type==='candidate-pair'&&r.nominated)k=s.get(r.localCandidateId).candidateType});return k==='relay'}),'and nothing went direct');await u.close();await host.evaluate(()=>{window.RB_RELAY=0});srv2.stop()}
 // strangers
 const q=await c2.browser().newContext();const x=await q.newPage();await x.addInitScript(init);await x.goto('http://localhost:8099/c/index.html');await x.evaluate(c=>scanned(c),first);await wait(5000);ok(!await x.evaluate(()=>live),'old QR photo is useless');
 await x.evaluate(c=>{leave();const a=c.split('.');a[3]=rand(32);scanned(a.join('.'))},code);await wait(4000);ok(!await x.evaluate(()=>live),'wrong key refused');
 await host.evaluate(()=>document.querySelectorAll('#list button').forEach(b=>b.click()));await wait(5000);await p.evaluate(()=>enter(pcs()[0]));await wait(5000);ok(!await p.evaluate(()=>live),'deleted phone locked out');
 ok(wire.length&&!wire.some(w=>/fingerprint|candidate|hello/.test(w)),'relay sees only encrypted data');
 await p.evaluate(()=>leave());await wait(200);await p.setViewportSize({width:412,height:839});await p.screenshot({path:S+'/u-home.png'});await p.evaluate(()=>enter(pcinfo));await p.evaluate(()=>{note.hidden=true;pc=null});for(const w of [360,412]){await p.setViewportSize({width:w,height:780});ok(await p.evaluate(()=>{return [...document.querySelectorAll('nav button')].every(b=>{const r=b.getBoundingClientRect(),s=b.querySelector('span').getBoundingClientRect();return !r.width||r.left>=0&&r.right<=innerWidth&&s.width<=r.width+1})}),'bar fits at '+w)}
 process.exit();
})().catch(e=>{console.log('CRASH',e);process.exit(1)});
