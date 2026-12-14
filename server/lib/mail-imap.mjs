import tls from 'node:tls'
import {once} from 'node:events'
import {config,iso} from './common.mjs'
function quote(v){
  if(/[\r\n\0]/.test(v))throw Error()
  return '"'+v.replace(/["\\]/g,'\\$&')+'"'
}
function decode(bytes,charset='utf8'){
  try{return new TextDecoder(/^gb/i.test(charset)?'gb18030':charset).decode(bytes)}
  catch{return bytes.toString()}
}
const qp=s=>Buffer.from(s.replace(/=\r?\n/g,'').replace(/=([a-f\d]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))),'latin1')
export function header(s){
  return s.replace(/\?=\s+=\?/g,'?==?').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,
    (_,cs,enc,value)=>decode(enc.toLowerCase()==='b'?Buffer.from(value,'base64'):qp(value.replaceAll('_',' ')),cs))
}
function headers(raw){
  const h={}
  for(const line of raw.replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/)){
    const i=line.indexOf(':')
    if(i>0)h[line.slice(0,i).toLowerCase()]=line.slice(i+1).trim()
  }
  return h
}
export function mime(h,body,depth=0){
  const type=h['content-type']||'text/plain'
  let hasAttachment=/attachment|filename=/i.test(h['content-disposition']||'')||/multipart\/mixed/i.test(type)
  const boundary=type.match(/boundary="?([^";\s]+)/i)?.[1]
  if(boundary&&depth<6){
    let snippet=''
    for(const part of body.split('--'+boundary).slice(1)){
      const i=part.indexOf('\r\n\r\n')
      if(i<0)continue
      const sub=mime(headers(part.slice(0,i)),part.slice(i+4),depth+1)
      hasAttachment||=sub.hasAttachment
      snippet||=sub.snippet
    }
    return {snippet,hasAttachment}
  }
  if(!/^text\/(plain|html)/i.test(type)||/^attachment/i.test(h['content-disposition']))return {snippet:'',hasAttachment:true}
  const enc=h['content-transfer-encoding']?.toLowerCase()
  const bytes=enc==='base64'?Buffer.from(body,'base64'):enc==='quoted-printable'?qp(body):Buffer.from(body,'latin1')
  let text=decode(bytes,type.match(/charset="?([^";\s]+)/i)?.[1])
  if(/^text\/html/i.test(type))text=text.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&')
  return {snippet:text.replace(/\s+/g,' ').trim().slice(0,120),hasAttachment}
}
// Keep IMAP literals separate from protocol lines, including embedded CRLF and tags.
async function* records(socket){
  let buf='',record={line:'',parts:[]},need=null
  for await(const chunk of socket){
    buf+=chunk.toString('latin1')
    while(true){
      if(need!==null){
        if(buf.length<need)break
        record.parts.push(buf.slice(0,need))
        buf=buf.slice(need);need=null
      }
      const i=buf.indexOf('\r\n')
      if(i<0){if(buf.length>8388608)throw Error();break}
      const line=buf.slice(0,i)
      buf=buf.slice(i+2)
      record.line+=line
      const lit=line.match(/\{(\d+)\}$/)
      if(lit){need=+lit[1];if(need>1048576)throw Error();continue}
      yield record
      record={line:'',parts:[]}
    }
  }
}
export default async function mail(){
  const {host,port=993,user,pass,mailbox='INBOX',limit=12}=config.mail
  if(!host||!user||!pass)return {ok:true,configured:false}
  const socket=tls.connect({host,port,servername:host})
  const timer=setTimeout(()=>socket.destroy(),30000)
  socket.on('error',()=>{})
  let seq=0
  const lines=records(socket)
  async function command(cmd){
    const tag='A'+(++seq),rows=[]
    socket.write(tag+' '+cmd+'\r\n')
    while(true){
      const {value:r}=await lines.next()
      if(!r)throw Error()
      if(r.line.startsWith(tag+' ')){
        if(!r.line.startsWith(tag+' OK'))throw Error()
        return rows
      }
      rows.push(r)
    }
  }
  try{
    await once(socket,'secureConnect')
    if(!/^\* OK/i.test((await lines.next()).value.line))throw Error()
    await command('LOGIN '+quote(user)+' '+quote(pass))
    if(/(?:^|\.)((qq|163|126)\.com)$/i.test(host))await command('ID ("name" "Desktop Work HUD" "version" "1")').catch(()=>{})
    const info=await command('EXAMINE '+quote(mailbox))
    const total=Number(info.find(x=>/ EXISTS$/i.test(x.line))?.line.split(' ')[1]||0)
    async function search(key){
      const rows=await command('UID SEARCH '+key)
      return rows.find(x=>x.line.startsWith('* SEARCH'))?.line.match(/\d+/g)??[]
    }
    const unread=(await search('UNSEEN')).length
    const ids=(await search('ALL')).slice(-Math.max(1,Math.min(100,limit)))
    const messages=[]
    if(ids.length){
      const rows=await command('UID FETCH '+ids.join(',')+' (UID FLAGS INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE CONTENT-TYPE CONTENT-TRANSFER-ENCODING CONTENT-DISPOSITION)] BODY.PEEK[TEXT]<0.2048>)')
      for(const {line,parts} of rows){
        const id=line.match(/\bUID (\d+)/)?.[1]
        if(!id||!parts.length)continue
        if(line.indexOf('BODY[TEXT]')<line.indexOf('BODY[HEADER')&&parts.length===2)parts.reverse()
        const h=headers(Buffer.from(parts[0],'latin1').toString())
        const from=header(h.from||''),addr=from.match(/<([^<>]+)>/)?.[1]??from
        const flags=line.match(/FLAGS \(([^)]*)\)/i)?.[1]??''
        const date=Date.parse(h.date)||Date.parse(line.match(/INTERNALDATE "([^"]+)"/)?.[1])
        messages.push({id,from:from.replace(/<[^<>]+>/,'').trim().replace(/^"|"$/g,'')||addr,fromAddr:addr,
          subject:header(h.subject||''),date:iso(date||0),unread:! /\\Seen/i.test(flags),flagged:/\\Flagged/i.test(flags),
          ...mime(h,parts[1]||'')})
      }
    }
    return {ok:true,configured:true,account:user,updated:iso(),unread,total,messages:messages.sort((a,b)=>b.id-a.id)}
  }finally{clearTimeout(timer);socket.end();socket.destroy()}
}
