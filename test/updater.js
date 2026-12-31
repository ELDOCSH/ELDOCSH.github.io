// boot.js against good, forged, damaged, crashing and old updates
const http=require('http'),fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os'),zlib=require('zlib'),crypto=require('crypto');
const T=fs.mkdtempSync(os.tmpdir()+'/upd'),ok=(c,t)=>{console.log(c?'ok  ':'FAIL',t);if(!c)process.exitCode=1};
const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'}),pub=publicKey.export({type:'spki',format:'der'}).toString('base64');
fs.mkdirSync(T+'/app/node_modules/electron',{recursive:true});fs.mkdirSync(T+'/app/node_modules/koffi');fs.writeFileSync(T+'/app/node_modules/koffi/index.js','module.exports="lib"');
const src=fs.readFileSync(__dirname+'/../windows/boot.js','utf8').replace(/(BEGIN PUBLIC KEY-----\\n).*?(\\n-----END)/,(_, a,b)=>a+pub+b);fs.writeFileSync(T+'/app/boot.js',src);
fs.writeFileSync(T+'/app/package.json','{"version":"1.0.0"}');const main=(tag,x='')=>`${x};console.log('RUN ${tag} '+require('koffi'));if(process.env.DO==='check')global.live.check().then(r=>{console.log('CHECK',r);global.live.fine();process.exit()}).catch(e=>{console.log('ERR',e.message);process.exit()});else if(process.env.DO==='fine'){global.live.fine();process.exit()}else process.exit()`;
fs.writeFileSync(T+'/app/main.js',main('own'));
fs.writeFileSync(T+'/app/node_modules/electron/index.js',`module.exports={app:{isPackaged:true,requestSingleInstanceLock:()=>true,relaunch(){console.log('RELAUNCH')},exit(){process.exit()}}}`);
let served={};const pack=(v,body,o={})=>{const data=zlib.gzipSync(JSON.stringify({files:{'main.js':Buffer.from(body).toString('base64'),...o.files}})),m=JSON.stringify({version:v,shell:{windows:1,android:1},sha256:crypto.createHash('sha256').update(data).digest('hex')});served={'latest.json':m,'latest.sig':o.sig||crypto.sign('sha256',Buffer.from(m),privateKey).toString('base64'),['update-'+v+'.gz']:o.data||data}};
const s=http.createServer((q,r)=>{const f=served[path.basename(q.url.split('?')[0])];if(!f){r.writeHead(404);return r.end()}r.end(f)}).listen(0,async()=>{
 fs.mkdirSync(T+'/bin');fs.copyFileSync(process.execPath,T+'/bin/node');fs.chmodSync(T+'/bin/node',0o755);
 const run=(DO='')=>new Promise(d=>cp.execFile(T+'/bin/node',[T+'/app/boot.js'],{env:{DO,RB_UPDATES:`http://localhost:${s.address().port}/`,PATH:process.env.PATH}},(e,o,x)=>d(o+x)));
 pack('1.1.0',main('v1.1'));ok((await run('check')).includes('CHECK true'),'good update is fetched');let o=await run('fine');ok(o.includes('RUN v1.1 lib'),'and starts next time, with the built-in libraries');
 pack('1.2.0',main('evil'),{sig:crypto.sign('sha256',Buffer.from('x'),privateKey).toString('base64')});ok((await run('check')).includes('ERR bad signature'),'forged signature refused');
 pack('1.2.0',main('x'),{data:zlib.gzipSync('{"files":{}}')});ok((await run('check')).includes('ERR damaged'),'damaged file refused');
 pack('1.0.5',main('old'));ok((await run('check')).includes('CHECK false'),'older version refused');
 pack('1.3.0',main('broken','throw new Error("boom")'));await run('check');o=await run();ok(o.includes('RELAUNCH'),'a version that crashes is left');o=await run('check');ok(o.includes('RUN v1.1')&&o.includes('CHECK false'),'back to the last good one, broken one not tried again');
 pack('1.4.0',main('silent'));await run('check');await run();o=await run('fine');ok(o.includes('RUN v1.1'),'a version that never says it is fine is left');
 pack('1.5.0',main('v1.5'));await run('check');await run('fine');o=await run('fine');ok(o.includes('RUN v1.5'),'the next good update still arrives');
 const p=T+'/bin/live/1.5.0.pkg',k=JSON.parse(fs.readFileSync(p));k.data=zlib.gzipSync('{"files":{"main.js":""}}').toString('base64');fs.writeFileSync(p,JSON.stringify(k));o=await run('fine');ok(!o.includes('v1.5')&&o.includes('RUN'),'a stored update that was tampered with is not run');
 pack('1.6.0',main('x'),{files:{'../../evil.js':''}});await run('check');await run('fine');ok(!fs.existsSync(T+'/evil.js')&&!fs.existsSync(T+'/bin/evil.js'),'odd file names refused');process.exit()});
