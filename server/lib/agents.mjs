import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {home,iso,win,stat} from './common.mjs'

let running={claude:false,codex:false,agy:false},checked=0,cache=new Map()
const clean=(s,n)=>String(s??'').replace(/\s+/g,' ').trim().slice(0,n)
function user(s,text){
  if(s.agent!=='agy')text=String(text??'')
    .replace(/# AGENTS\.md instructions[^\n]*\s*<INSTRUCTIONS>[\s\S]*?<\/INSTRUCTIONS>/gi,'')
    .replace(/<(environment_context|system-reminder|permissions|turn_aborted|task-notification|local-command-stdout|local-command-caveat)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
    .replace(/<\/?pasted_content\b[^>]*>/gi,'').trim()
  if(!text||/^\s*<(environment_context|system-reminder|local-command|command-name|task-notification|permissions instructions|turn_aborted)|^# AGENTS.md instructions/.test(text))return
  s.title||=clean(s.agent==='codex'?text.split(/(?<=[。！？!?])|(?<=\.)\s|\r?\n/)[0]:text,60)
  s.lastUser=clean(text,80)
  s.turns++
  s.state='idle'
}
function assistant(s,text){
  if(!text)return
  s.lastText=clean(text,140)
  s.state=/[?？]\s*$|等待.{0,8}(授权|确认)|awaiting approval/i.test(text)?'waiting':'idle'
}
export function replay(plan,input){
  const items=input.plan??input.todos??input.items
  if(Array.isArray(items))return items.map(x=>({content:clean(x.content??x.step??x,200),status:x.status??'pending'}))
  if(input.advance){
    const active=plan.findIndex(x=>x.status==='in_progress')
    if(active>=0)plan[active].status='completed'
    const next=plan.find((x,i)=>i>active&&x.status==='pending')
    if(next)next.status='in_progress'
  }
  for(const [key,status] of [['done','completed'],['start','in_progress']]){
    for(const n of [input[key]].flat())if(Number.isInteger(n)&&plan[n-1])plan[n-1].status=status
  }
  return plan
}
function tool(s,name,input={}){
  s.toolCalls++
  s.state=/AskUserQuestion|ExitPlanMode|request_user_input/.test(name)?'waiting':'idle'
  if(typeof input==='string')try{input=JSON.parse(input)}catch{
    // Custom exec contains JavaScript. Extract literal arguments without executing it.
    const cmd=name==='exec'&&input.match(/\b(?:cmd|command)["']?\s*:\s*(["'\x60])((?:\\.|(?!\1)[^\\])*)\1/s)?.[2]
    input={cmd:cmd||(name==='exec'?input:undefined)}
  }
  input??={}
  const arg=input.cmd??input.command??input.file_path??input.path??input.query??input.pattern??input.title
  if(s.agent==='codex'&&name==='exec_command')name='exec'
  s.lastTool=clean(name+(arg?': '+arg:''),s.agent==='codex'?80:100)
  if(/update_plan|TodoWrite/.test(name))s.plan=replay(s.plan,input)
}
function jsonl(f,initial,consume){
  const fd=fs.openSync(f,'r')
  try{
    const st=fs.fstatSync(fd,{bigint:true}),size=Number(st.size)
    const identity=[st.dev,st.ino,st.birthtimeNs].join(':')
    let entry=cache.get(f)
    if(!entry||entry.identity!==identity||size<entry.offset||
       (size===entry.offset&&entry.mtime!==st.mtimeNs)){
      entry={identity,offset:0,parts:[],state:initial()}
    }
    // Keep raw fragments until LF, including any split UTF-8 character.
    while(entry.offset<size){
      const b=Buffer.allocUnsafe(Math.min(1024*1024,size-entry.offset))
      const n=fs.readSync(fd,b,0,b.length,entry.offset)
      if(!n)throw Error('Short JSONL read')
      const chunk=b.subarray(0,n)
      let start=0,end
      while((end=chunk.indexOf(10,start))!==-1){
        const tail=chunk.subarray(start,end)
        const line=entry.parts.length?Buffer.concat([...entry.parts,tail]):tail
        entry.parts=[]
        start=end+1
        let j
        try{j=JSON.parse(line.toString())}catch{continue}
        if(j&&typeof j==='object')consume(entry.state,j)
      }
      if(start<n)entry.parts.push(Buffer.from(chunk.subarray(start)))
      entry.offset+=n
    }
    entry.mtime=st.mtimeNs
    cache.set(f,entry)
    return entry.state
  }catch(err){
    cache.delete(f)
    throw err
  }finally{fs.closeSync(fd)}
}
function event(s,j){
  if(!s.startedAt&&Date.parse(j.timestamp)){s.startedAt=iso(j.timestamp)}
  const p=j.payload??j.message??{}
  if(s.agent==='claude'){
    if(j.cwd)s.cwd=j.cwd
    if(j.type==='assistant'){
      s.model=p.model??s.model
      if(p.usage)s.tokens=(s.tokens??0)+(p.usage.input_tokens||0)+(p.usage.output_tokens||0)
      for(const c of Array.isArray(p.content)?p.content:[]){
        if(c.type==='text')assistant(s,c.text)
        if(c.type==='tool_use')tool(s,c.name,c.input)
      }
      if(j.isApiErrorMessage||p.stop_reason==='error')s.state='error'
    }else if(j.type==='user'){
      if(j.isMeta||p.isMeta||j.isCompactSummary)return
      if(typeof p.content==='string')user(s,p.content)
      else if(Array.isArray(p.content)){
        if(!p.content.some(c=>c.type==='tool_result'))user(s,p.content.filter(c=>c.type==='text').map(c=>c.text).join(' '))
        for(const c of p.content)if(c.type==='tool_result')s.state=c.is_error?'error':'idle'
      }
    }else if(j.type==='system'&&j.level==='error')s.state='error'
  }else{
    if(j.type==='session_meta'||j.type==='turn_context'){
      s.cwd=p.cwd??s.cwd;s.model=p.model??s.model
      if(j.type==='session_meta')s.id=p.id??s.id
    }
    if(j.type==='token_usage_record'){
      s.model=p.model??s.model
      s.tokens=p.thread_token_usage?.total_tokens??s.tokens
    }
    if(j.type==='event_msg'){
      if(p.type==='thread_settings_applied')s.model=p.model??p.thread_settings?.model??p.settings?.model??s.model
      if(p.type==='token_count')s.tokens=p.info?.total_token_usage?.total_tokens??s.tokens
      if(p.type==='error')s.state='error'
      if(p.type==='task_complete')assistant(s,p.last_agent_message)
    }
    if(j.type!=='response_item')return
    if(p.type==='message'){
      const text=typeof p.content==='string'?p.content:p.content?.map(c=>c.text)
        .filter(t=>t&&!/^\s*(?:<\/?image\b|Codex could not read the local image)/i.test(t)).join('\n')
      if(p.role==='user')user(s,text)
      if(p.role==='assistant')assistant(s,text)
    }
    if(['function_call','custom_tool_call'].includes(p.type))tool(s,p.name,p.arguments??p.input)
    if(p.type==='function_call_output')s.state=/Exit code: [1-9]|"exit_code":\s*[1-9]/.test(p.output)?'error':'idle'
  }
}

/* agy protobuf wire types 0, 1, 2 and 5. Skip fixed-width fields. */
function fields(b){
let i=0,out=[]
function num(){let n=0;for(let k=0;k<70&&i<b.length;k+=7){let x=b[i++];n+=(x&127)*2**k;if(x<128)return n}throw Error()}
while(i<b.length){let tag=num(),t=tag%8,key=Math.floor(tag/8)
if(t===2){let len=num();if(i+len>b.length)throw Error();out.push([key,b.subarray(i,i+=len)])}
else if(!t)out.push([key,num()])
else if(t===1||t===5)i+=t===1?8:4
else throw Error()}
return out}
function field(b,...keys){
  for(const k of keys){
    if(!b?.length)return
    b=fields(b).find(x=>x[0]===k)?.[1]
  }
  return b
}
const str=b=>b?.length?Buffer.from(b).toString():''
function agy(s,f){
  const wal=fs.existsSync(f+'-wal')
  if(fs.existsSync(f+'-journal'))throw Error()
  if(wal&&!fs.existsSync(f+'-shm'))throw Error()
  const db=new DatabaseSync(pathToFileURL(f).href+'?mode=ro'+(wal?'':'&immutable=1'),{readOnly:true,timeout:0})
  try{
    db.exec('PRAGMA query_only=ON')
    const rows=db.prepare('SELECT idx,step_type kind,length(step_payload) n FROM steps ORDER BY idx').all()
    if(!rows.length)throw Error()
    s.steps=rows.length
    const get=db.prepare('SELECT step_payload b,error_details err FROM steps WHERE idx=?')
    let head=0,tail=0
    const chosen=new Set()
    for(const r of rows)if((head+=r.n)<=65536)chosen.add(r)
    for(const r of rows.toReversed())if((tail+=r.n)<=524288)chosen.add(r)
    for(const r of rows){
      if(r.kind===14)s.turns++
      if(!chosen.has(r))continue
      const {b,err}=get.get(r.idx)
      if(r===rows[0]){
        const t=field(b,5,1,1)
        if(t)s.startedAt=iso(t*1000)
      }
      if(r.kind===14){
        const cwd=str(field(b,19,12,12))
        if(cwd)s.cwd=cwd.startsWith('file:')?fileURLToPath(cwd):cwd
        s.turns--
        user(s,str(field(b,19,2))||str(field(b,19,3,1)))
      }
      if(r.kind===15){
        s.model=str(field(b,20,6))||s.model
        assistant(s,str(field(b,20,1))||str(field(b,20,2)))
        const call=field(b,20,7)
        if(call)tool(s,str(field(call,2)),str(field(call,3)))
      }
      if(err?.length)s.state='error'
    }
  }finally{db.close()}
  const plan=path.join(home,'.gemini/antigravity-cli/brain',s.id,'task.md')
  if(stat(plan)?.size<=524288)s.plan=[...fs.readFileSync(plan,'utf8').matchAll(/^\s*[-*] \[([ xX/])\]\s+(.+)$/gm)]
    .map(([,v,content])=>({content,status:v===' '?'pending':v==='/'?'in_progress':'completed'}))
}
const indexFile=path.join(home,'.codex/session_index.jsonl')
function codexIndex(){
  try{
    return jsonl(indexFile,()=>new Map(),(titles,{id,thread_name})=>{
      if(id)titles.set(id,clean(thread_name,60))
    })
  }catch{return new Map()}
}
export default async function agents(){
  const titles=codexIndex()
  if(Date.now()-checked>=10000){
    let names=''
    try{names=(await win('tasklist.exe',['/fo','csv','/nh'])).toString().toLowerCase()}
    catch{
      const p=await win('WindowsPowerShell\\v1.0\\powershell.exe',['-NoProfile','-Command','[Diagnostics.Process]::GetProcesses().ProcessName']).catch(()=>null)
      if(p)names=p.toString().toLowerCase().split(/\r?\n/).map(n=>'"'+n+'.exe"').join(',')
    }
    for(const k of Object.keys(running))running[k]=names.includes('"'+k+'.exe"')
    checked=Date.now()
  }
  const candidates=[],sessions=[],active=new Set([indexFile])
  for(const [agent,pattern] of Object.entries({claude:'.claude/projects/*/*.jsonl',codex:'.codex/sessions/*/*/*/rollout-*.jsonl',agy:'.gemini/antigravity-cli/conversations/*.db'})){
    for(const rel of fs.globSync(pattern,{cwd:home})){
      const f=path.join(home,rel),st=stat(f)
      if(st&&Date.now()-st.mtimeMs<72*3600000)candidates.push({agent,f,st})
    }
  }
  for(const {agent,f,st} of candidates.sort((a,b)=>b.st.mtime-a.st.mtime)){
    try{
      const initial=()=>({agent,id:path.parse(f).name,cwd:'',title:'',lastUser:'',lastText:'',lastTool:'',toolCalls:0,turns:0,
        model:'',startedAt:null,state:'idle',plan:[],tokens:null})
      active.add(f)
      const s=agent==='agy'?initial():structuredClone(jsonl(f,initial,event))
      if(agent==='agy')agy(s,f)
      s.startedAt??=iso(st.birthtime)
      s.updatedAt=iso(st.mtime)
      if(agent==='codex')s.title||=titles.get(s.id)||''
      s.project=path.basename(s.cwd)||s.title
      s.title||=s.project
      if(!s.turns&&!s.lastText&&!s.toolCalls&&!s.title)continue
      sessions.push({...s,state:s.state==='idle'&&running[agent]&&Date.now()-st.mtimeMs<90000?'working':s.state})
      if(sessions.length===18)break
    }catch{}
  }
  for(const f of cache.keys())if(!active.has(f))cache.delete(f)
  return {ok:true,updated:iso(),running,sessions}
}
