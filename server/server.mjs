import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {Worker} from 'node:worker_threads'
import {config,iso,init,root,todoFile,safeTodo,localFile,reloadConfig} from './lib/common.mjs'
import {collectors} from './lib/collect.mjs'
import todo from './lib/todo.mjs'

init()
const web=path.resolve(root,'../web'),clients=new Set(),blocks={},maps={},kicks={}
const snapshot=()=>({ok:true,ts:iso(),version:1,...blocks})
const frame=(key,value)=>'event: '+key+'\ndata: '+JSON.stringify(value)+'\n\n'
function broadcast(msg){
  for(const res of clients)if(!res.write(msg))res.destroy()
}
function publish(key,block){
  if(key==='office'||key==='files'){
    maps[key]=block.handles??new Map()
    delete block.handles
  }
  if(key==='todo'&&JSON.stringify(blocks.todo)===JSON.stringify(block))return
  blocks[key]=block
  if(clients.size)broadcast(frame(key,block))
}
function schedule(key){
  blocks[key]={ok:false,error:'正在采集'}
  const period=Math.max(1,Number(config.intervals[key])||30)*1000
  let worker,busy=false
  const fail=()=>publish(key,{ok:false,error:'采集失败'})
  function tick(){
    if(key==='todo'){
      try{publish(key,todo())}catch{fail()}
      return
    }
    if(busy)return
    if(!worker){
      worker=new Worker(new URL('./lib/collect.mjs',import.meta.url),{workerData:key})
      worker.on('message',block=>{busy=false;publish(key,block)})
      worker.on('error',fail)
      worker.on('exit',()=>{worker=null;busy=false;fail()})
    }
    busy=true
    worker.postMessage(null)
  }
  kicks[key]=()=>{if(worker){const w=worker;worker=null;busy=false;w.removeAllListeners('exit');w.terminate()}tick()}
  tick()
  setInterval(tick,period)
}
function launch(exe,args){
  return new Promise((resolve,reject)=>{
    const p=spawn(path.join(process.env.SystemRoot,exe),args,{shell:false,detached:true,stdio:'ignore'})
    p.once('error',reject)
    p.once('spawn',()=>{p.unref();resolve()})
  })
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg',
  '.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.gif':'image/gif','.ico':'image/x-icon','.ttf':'font/ttf'}
const inside=(base,f)=>f.startsWith(base+path.sep)
const setupDir=path.join(root,'setup')
// 配置接口只给本机同源页面用：校验 Host 防 DNS 重绑定，校验 Origin 防其他网页跨站读写
function sameOrigin(req,needOrigin){
  const port=server.address().port,ok=['127.0.0.1:'+port,'localhost:'+port]
  if(!ok.includes(req.headers.host))return false
  const o=req.headers.origin
  return o?ok.some(h=>o==='http://'+h):!needOrigin
}
const pubCfg=()=>{const m=config.mail??{}
  return {mail:{host:m.host??'',port:m.port??993,user:m.user??'',mailbox:m.mailbox??'INBOX',limit:m.limit??12,hasPass:!!m.pass},
    calendar:config.calendar??[],weather:config.weather??{},watchDirs:config.watchDirs??[],dir:root}}
const str=(v,n=300)=>typeof v==='string'&&v.length<=n?v.trim():''
function saveCfg(b){
  let cur={};try{cur=JSON.parse(fs.readFileSync(localFile,'utf8').replace(/^\uFEFF/,''))}catch{}
  const m=b.mail??{},out={...cur}
  if(str(m.host)){
    let pass=m.clearPass?'':(typeof m.pass==='string'&&m.pass.trim()?m.pass.trim().slice(0,300):(cur.mail?.pass??''))
    if(/^([a-z]{4} ){3}[a-z]{4}$/i.test(pass))pass=pass.replace(/ /g,'') // Gmail 应用专用密码显示为 4 组，去掉空格
    out.mail={type:'imap',host:str(m.host),port:Math.min(65535,Math.max(1,parseInt(m.port)||993)),user:str(m.user),pass,
      mailbox:str(m.mailbox)||'INBOX',limit:Math.min(30,Math.max(3,parseInt(m.limit)||12))}
  }else out.mail={}
  out.calendar=(Array.isArray(b.calendar)?b.calendar:[]).slice(0,10).map(c=>({name:str(c?.name,60)||'日历',ics:str(c?.ics,2000)}))
    .filter(c=>/^(https?|webcal):\/\//i.test(c.ics)).map(c=>({...c,ics:c.ics.replace(/^webcal:/i,'https:')}))
  const w=b.weather??{},num=v=>v===null||v===''||v===undefined?NaN:Number(v),lat=num(w.latitude),lon=num(w.longitude)
  out.weather=Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180?{city:str(w.city,60),latitude:lat,longitude:lon}:{}
  if(Array.isArray(b.watchDirs))out.watchDirs=b.watchDirs.map(d=>str(d,400)).filter(Boolean).slice(0,12)
  fs.writeFileSync(localFile+'.tmp',JSON.stringify(out,null,2))
  fs.renameSync(localFile+'.tmp',localFile)
  reloadConfig()
  for(const k of ['mail','calendar','weather','office'])kicks[k]?.()
}
async function route(req,res){
  const url0=new URL(req.url,'http://localhost').pathname
  if(url0==='/setup'||url0.startsWith('/setup/')||url0==='/api/config'){
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const j=(v,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v))}
    try{
      if(!sameOrigin(req,req.method!=='GET'))return j({ok:false,error:'仅限本机配置页'},403)
      if(url0==='/api/config'){
        if(req.method==='GET')return j({ok:true,...pubCfg()})
        if(req.method==='POST'){
          if(!/^application\/json/.test(req.headers['content-type']??''))return j({ok:false},415)
          const bufs=[];let n=0;for await(const b of req){n+=b.length;if(n>32768)throw Error();bufs.push(b)}const raw=Buffer.concat(bufs).toString('utf8')
          saveCfg(JSON.parse(raw));return j({ok:true,...pubCfg()})
        }
        return j({ok:false},405)
      }
      const name=url0==='/setup'||url0==='/setup/'?'index.html':url0.slice(7)
      if(!/^[\w.-]+$/.test(name))return j({ok:false},404)
      const f=path.join(setupDir,name)
      if(!fs.existsSync(f))return j({ok:false},404)
      res.writeHead(200,{'Content-Type':types[path.extname(f)]||'text/plain','Content-Security-Policy':"default-src 'self'; connect-src 'self' https://geocoding-api.open-meteo.com; style-src 'self' 'unsafe-inline'"})
      return fs.createReadStream(f).pipe(res)
    }catch{return j({ok:false,error:'保存失败，请检查填写内容'},400)}
  }
  res.setHeader('Access-Control-Allow-Origin','*')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  const json=(v,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v))}
  const missing=()=>json({ok:false,error:'未找到'},404)
  function send(f){
    if(!fs.lstatSync(f).isFile())return missing()
    res.setHeader('Content-Type',types[path.extname(f).toLowerCase()]||'application/octet-stream')
    const stream=fs.createReadStream(f)
    stream.on('error',()=>res.destroy()).pipe(res)
    res.on('close',()=>stream.destroy())
  }
  try{
    if(req.method==='OPTIONS'){
      res.writeHead(204,{'Access-Control-Allow-Private-Network':'true','Access-Control-Allow-Methods':'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers':'Content-Type'})
      return res.end()
    }
    const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    if(req.method==='GET'){
      if(url==='/api/snapshot')return json(snapshot())
      if(url==='/api/stream'){
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8',Connection:'keep-alive'})
        res.write(frame('snapshot',snapshot()))
        clients.add(res)
        res.on('close',()=>clients.delete(res))
        return
      }
      const m=url.match(/^\/api\/(office|files)\/thumb\/([a-f0-9]{8})$/)
      if(m){
        const item=maps[m[1]]?.get(m[2])
        if(item?.shot)return send(item.f)
        if(!item?.thumb)return missing()
        res.setHeader('Content-Type','image/jpeg')
        return res.end(item.thumb)
      }
      if(url.startsWith('/api/')||/[\\:\0]/.test(url))return missing()
      const f=path.resolve(web,'.'+(url==='/'?'/index.html':url))
      if(!inside(web,f)||!fs.existsSync(f)||!inside(fs.realpathSync(web),fs.realpathSync(f)))return missing()
      return send(f)
    }
    if(req.method==='POST'){
      const m=url.match(/^\/api\/(open|reveal)\/([a-f0-9]{8})$/)
      if(m){
        const items=[maps.files?.get(m[2]),maps.office?.get(m[2])].filter(Boolean)
        if(items.length!==1)return missing()
        const {f}=items[0]
        if(!fs.lstatSync(f).isFile())return missing()
        await launch('explorer.exe',m[1]==='open'?[f]:['/select,',f])
        return json({ok:true})
      }
      if(url==='/api/todo/edit'){
        safeTodo()
        await launch('System32/notepad.exe',[todoFile])
        return json({ok:true})
      }
      if(url==='/api/todo/toggle'){
        let raw=''
        for await(const b of req){raw+=b;if(raw.length>1024)throw Error()}
        const {line}=JSON.parse(raw)
        if(!Number.isSafeInteger(line)||line<1)throw Error()
        const block=todo(line)
        publish('todo',block)
        return json(block)
      }
    }
    return missing()
  }catch{if(!res.headersSent)json({ok:false,error:'请求无效或文件不可用'},400);else res.destroy()}
}
const server=http.createServer(route)
server.on('error',()=>{console.error('服务启动失败，请检查端口');process.exit(1)})
server.listen(config.port,'127.0.0.1',()=>{
  for(const key of Object.keys(collectors))schedule(key)
  setInterval(()=>broadcast(': ping\n\n'),20000)
  console.log('Desktop Work HUD http://127.0.0.1:'+server.address().port)
})
