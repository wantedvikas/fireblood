// Opens the studio in a hidden Chrome and lets a test press its buttons.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import http from 'node:http'
import { extname } from 'node:path'
export const wait=ms=>new Promise(r=>setTimeout(r,ms))
export async function drive(path,work,{size='1440,900',root=new URL('../docs',import.meta.url).pathname,saved}={}){
const types={'.js':'text/javascript','.html':'text/html','.wasm':'application/wasm','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'}
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0],f=root+(u==='/'?'/index.html':u);if(!existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':types[extname(f)]??'text/plain'});r.end(readFileSync(f))}).listen(0,'127.0.0.1')
await new Promise(r=>srv.on('listening',r))
const profile=mkdtempSync(tmpdir()+'/chrome-'),chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size='+size,'--no-first-run','--use-angle=metal','about:blank'],{stdio:'ignore'})
try{
 while(!existsSync(profile+'/DevToolsActivePort'))await wait(50);await wait(200)
 const port=readFileSync(profile+'/DevToolsActivePort','utf8').split('\n')[0]
 const page=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page'),ws=new WebSocket(page.webSocketDebuggerUrl),calls=new Map(),errors=[]
 await new Promise(r=>{ws.onopen=r});let id=0
 const send=(method,params={})=>new Promise((y,n)=>{calls.set(++id,[y,n]);ws.send(JSON.stringify({id,method,params}))})
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const[y,n]=calls.get(m.id);m.error?n(Error(m.error.message)):y(m.result)}else if(m.method==='Runtime.exceptionThrown'){const t=m.params.exceptionDetails.exception?.description;errors.push(t);console.log('ERR',t)}else if(m.method==='Runtime.consoleAPICalled')console.log('page:',m.params.args.map(a=>a.value).join(' '));else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'){errors.push(m.params.entry.text);console.log('LOG',m.params.entry.text,m.params.entry.url??'')}}
 const js=async t=>{const r=await send('Runtime.evaluate',{expression:`(async()=>{${t}})()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r.result.value}
 const shot=async f=>writeFileSync(f,Buffer.from((await send('Page.captureScreenshot')).data,'base64'))
 const until=async(t,ms=15000)=>{const a=Date.now();while(Date.now()-a<ms){if(await js('return '+t).catch(()=>0))return true;await wait(60)}throw Error('never: '+t)}
 await send('Runtime.enable');await send('Page.enable');await send('Log.enable')
 if(saved)await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:saved})
 await send('Page.navigate',{url:`http://127.0.0.1:${srv.address().port}${path}`})
 await work({send,js,shot,until,errors})
}finally{chrome.kill();srv.close();await wait(300);rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100})}}
