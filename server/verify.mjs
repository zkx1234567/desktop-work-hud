import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {config,root} from './lib/common.mjs'
import {header,mime} from './lib/mail-imap.mjs'
import {parseICS} from './lib/calendar-ics.mjs'
import {replay} from './lib/agents.mjs'

assert.equal(header('=?GBK?B?1tDOxA==?='),'中文')
assert.equal(mime({'content-transfer-encoding':'quoted-printable'},'=E4=B8=AD').snippet,'中')
assert.equal(mime({'content-transfer-encoding':'base64'},'dGVzdA==').snippet,'test')
const plan=replay([],{items:[{content:'a',status:'in_progress'},{content:'b'}]})
assert.equal(replay(plan,{advance:true})[1].status,'in_progress')
for(const rule of ['DAILY','WEEKLY;BYDAY=MO,TU','MONTHLY']){
  const events=parseICS('BEGIN:VEVENT\nDTSTART;TZID=Asia/Shanghai:20261214T090000\nRRULE:FREQ='+rule+
    '\nEXDATE;TZID=Asia/Shanghai:20261215T090000\nEND:VEVENT','test',Date.UTC(2026,11,14),Date.UTC(2026,11,16))
  assert.equal(events.length,1)
  assert.equal(events[0].start,'2026-12-14T01:00:00.000Z')
}
const child=spawn(process.execPath,['server.mjs'],{cwd:root,stdio:['ignore','pipe','ignore'],windowsHide:true})
const exited=once(child,'exit')
const base='http://127.0.0.1:'+config.port+'/api/'
const request=(url,options={})=>fetch(base+url,{signal:AbortSignal.timeout(6000),...options})
try{
  await Promise.race([once(child.stdout,'data'),exited.then(()=>{throw Error('startup')})])
  const start=Date.now()
  let s
  do{
    await delay(200)
    const response=await request('snapshot')
    assert.equal(response.headers.get('access-control-allow-origin'),'*')
    s=await response.json()
  }while(Object.values(s).some(x=>x?.error==='正在采集')&&Date.now()-start<35000)
  assert.equal(s.version,1)
  for(const k of ['office','files','system','todo','agents','weather','calendar','mail']){
    assert.ok(s[k].ok,k)
    assert.ok(!('handles' in s[k]))
  }
  console.log('office',s.office.recent.length,'agents',s.agents.sessions.length,'system',s.system.disks.length);console.log('snapshot ok',Date.now()-start+'ms')
  const stream=await request('stream')
  const reader=stream.body.pipeThrough(new TextDecoderStream()).getReader()
  let msg=''
  while(!msg.includes('\n\n'))msg+=(await reader.read()).value
  assert.ok(msg.startsWith('event: snapshot\ndata: '))
  assert.equal(JSON.parse(msg.split('\n')[1].slice(6)).version,1)
  if(config.intervals.todo===2&&config.intervals.system===3){
    while(!/\n\nevent: (system|agents|office|files|calendar|weather|mail|todo)\n/.test(msg)){
      const chunk=await reader.read()
      assert.ok(!chunk.done)
      msg+=chunk.value
    }
  }
  await reader.cancel()
  console.log('stream ok')
  const pre=await request('todo/toggle',{method:'OPTIONS'})
  assert.equal(pre.status,204)
  for(const [k,v] of Object.entries({origin:'*','private-network':'true',methods:'GET,POST,OPTIONS',headers:'Content-Type'}))
    assert.equal(pre.headers.get('access-control-allow-'+k),v)
  console.log('OPTIONS ok')
  for(const url of ['open/invalid','reveal/invalid','files/thumb/invalid','office/thumb/invalid','../server/config.json']){
    const res=await request(url,{method:url.includes('invalid')&&!url.includes('thumb')?'POST':'GET'})
    assert.equal(res.status,404)
  }
  const shot=s.files.screenshots[0]
  if(shot){
    const res=await request(shot.thumb.slice(5))
    assert.match(res.headers.get('content-type'),/^image\//)
    await res.body.cancel()
  }
  assert.equal((await request('todo/toggle',{method:'POST',body:JSON.stringify({line:0})})).status,400)
  console.log('routes ok')
}finally{
  if(child.exitCode===null)child.kill()
  await exited
  console.log('stop ok')
}
