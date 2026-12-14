import path from 'node:path'
import {config,list,expand,stat,idOf,iso,win} from './common.mjs'
import {link} from './lnk.mjs'
import {preview} from './ooxml.mjs'
const kinds={doc:'word',docx:'word',xls:'excel',xlsx:'excel',csv:'excel',ppt:'ppt',pptx:'ppt',pdf:'pdf',md:'other',txt:'other'}
let cache=new Map()
export default async function office(){
  const found=new Map(),next=new Map(),handles=new Map()
  function add(f,time=0,watch=false){
    if(!/^[a-z]:[\\/]/i.test(f)||/[\x00-\x1f]/.test(f))return
    f=path.normalize(f)
    const ext=path.extname(f).slice(1).toLowerCase()
    if(!Object.hasOwn(kinds,ext)||path.basename(f).startsWith('~$'))return
    const key=f.toLowerCase(),s=stat(f)
    if(s&&!s.isFile()||watch&&(!s||s.mtimeMs<Date.now()-14*86400000))return
    const accessed=Math.max(time,found.get(key)?.accessed||0,s?.atimeMs||0)
    found.set(key,{f,s,ext,accessed,rank:Math.max(accessed,s?.mtimeMs||0)})
  }
  const mru=Promise.all(['Word','Excel','PowerPoint'].map(async app=>{
    try{
      const b=await win('reg.exe',['query','HKCU\\Software\\Microsoft\\Office\\16.0\\'+app+'\\User MRU','/s'])
      const txt=new TextDecoder(b.toString().includes('�')?'gb18030':'utf8').decode(b)
      for(const block of txt.split(/^HKEY_/m)){
        if(!/\\File MRU\s*$/im.test(block.split('\n')[0]))continue
        for(const [,ticks,f] of block.matchAll(/REG_SZ\s+.*?\[T([\da-f]+)\].*?\*([^\r\n]+)/gi)){
          const t=Number(BigInt('0x'+ticks)/10000n)-11644473600000
          add(f.trim(),t>0&&t<=Date.now()?t:0)
        }
      }
    }catch{}
  }))
  for(const e of list(path.join(process.env.APPDATA,'Microsoft/Windows/Recent'))){
    if(!e.isFile()||!e.name.toLowerCase().endsWith('.lnk'))continue
    const f=path.join(e.parentPath,e.name)
    try{add(link(f),stat(f)?.mtimeMs)}catch{}
  }
  function walk(dir,depth){
    for(const e of list(dir)){
      const f=path.join(dir,e.name)
      if(e.isFile())add(f,0,true)
      else if(depth&&e.isDirectory()&&!e.isSymbolicLink())walk(f,depth-1)
    }
  }
  for(const dir of config.watchDirs)walk(expand(dir),2)
  await mru
  const recent=[...found.values()].sort((a,b)=>b.rank-a.rank).slice(0,16).map(({f,s,ext,accessed})=>{
    const id=idOf(f),key=JSON.stringify([f,s?.mtimeMs,s?.size])
    let parsed=cache.get(key)
    if(s&&!parsed)try{parsed=preview(f,ext,id);next.set(key,parsed)}catch{}
    else if(parsed)next.set(key,parsed)
    if(s)handles.set(id,{f,thumb:parsed?.thumb})
    return {id,name:path.basename(f),dir:path.dirname(f),ext,kind:kinds[ext],modified:iso(s?.mtime??accessed),
      accessed:iso(accessed),size:s?.size??0,exists:!!s,preview:parsed?.preview??null}
  })
  cache=next
  return {ok:true,updated:iso(),recent,handles}
}
