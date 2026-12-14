import fs from 'node:fs'
import path from 'node:path'
import {iso,data,config} from './common.mjs'
const day=86400000,weekdays=['SU','MO','TU','WE','TH','FR','SA']
function date(value,zone){
  const m=value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?)?(Z)?$/)
  if(!m)throw Error()
  const args=[+m[1],m[2]-1,+m[3],+m[4]||0,+m[5]||0,+m[6]||0]
  const wall=Date.UTC(...args)
  if(m[7]||zone==='UTC')return wall
  if(zone==='Asia/Shanghai'||zone==='China Standard Time')return wall-8*3600000
  return +new Date(...args)
}
const unescapeText=s=>s.replace(/\\([nN,;\\])/g,(_,c)=>/[nN]/.test(c)?'\n':c)
export function parseICS(text,source,lo,hi){
  const events=[]
  for(const [,body] of text.replace(/\r?\n[ \t]/g,'').matchAll(/BEGIN:VEVENT\s*([\s\S]*?)END:VEVENT/g)){
    const props={},exceptions=[]
    for(const l of body.replace(/BEGIN:VALARM[\s\S]*?END:VALARM/g,'').split(/\r?\n/)){
      const i=l.indexOf(':')
      if(i<0)continue
      const key=l.slice(0,i).split(';')[0].toUpperCase(),v=l.slice(i+1)
      const zone=l.slice(0,i).match(/;TZID="?([^";]+)/i)?.[1]
      if(key==='EXDATE')exceptions.push(...v.split(',').map(x=>[x,zone]))
      else {props[key]=v;if(zone)props[key+'Zone']=zone}
    }
    if(!props.DTSTART||props.STATUS==='CANCELLED')continue
    const zone=props.DTSTARTZone,allDay=props.DTSTART.length===8
    const start=date(props.DTSTART,zone)
    const duration=props.DTEND?date(props.DTEND,props.DTENDZone??zone)-start:allDay?day:3600000
    const skip=new Set(exceptions.map(([v,z])=>date(v,z??zone)))
    const rule=Object.fromEntries((props.RRULE||'').split(';').map(x=>x.split('=')))
    const interval=Math.max(1,+rule.INTERVAL||1),until=rule.UNTIL?date(rule.UNTIL,zone):Infinity
    const base=new Date(date(props.DTSTART,'UTC')),wd=(base.getUTCDay()+6)%7
    const days=rule.BYDAY?.split(',')??[weekdays[base.getUTCDay()]]
    let count=0
    for(let i=0;i<200000;i++){
      const t=start+i*day
      if(t>=hi||t>until||count>=+rule.COUNT)break
      if(i){
        if(!rule.FREQ)break
        const d=new Date(+base+i*day)
        const months=(d.getUTCFullYear()-base.getUTCFullYear())*12+d.getUTCMonth()-base.getUTCMonth()
        if(rule.FREQ==='DAILY'){if(i%interval)continue}
        else if(rule.FREQ==='WEEKLY'){
          if(Math.floor((wd+i)/7)%interval||!days.includes(weekdays[d.getUTCDay()]))continue
        }else if(rule.FREQ==='MONTHLY'){
          if(months%interval||d.getUTCDate()!==+(rule.BYMONTHDAY||base.getUTCDate()))continue
        }else break
      }
      count++
      if(t+duration<=lo||skip.has(t))continue
      events.push({title:unescapeText(props.SUMMARY??''),start:iso(t),end:iso(t+duration),allDay,
        location:unescapeText(props.LOCATION??''),source})
    }
  }
  return events
}
export default async function calendar(){
  const today=new Date(),lo=today.setHours(0,0,0,0),hi=today.setDate(today.getDate()+2)
  const file=path.join(data,'agenda.json')
  const local=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')):[]
  const events=(local.events??local).filter(e=>Date.parse(e.start)<hi&&Date.parse(e.end)>lo)
    .map(e=>({allDay:false,location:'',source:'本地',...e,start:iso(e.start),end:iso(e.end)}))
  const feeds=await Promise.all(config.calendar.map(async ({name,ics})=>{
    const res=await fetch(ics,{signal:AbortSignal.timeout(15000)})
    if(!res.ok)throw Error()
    return parseICS(await res.text(),name,lo,hi)
  }))
  return {ok:true,updated:iso(),events:events.concat(...feeds).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))}
}
